import { useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Icon } from '@astryxdesign/core/Icon'
import {
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { VStack } from '@astryxdesign/core/VStack'
import { SERIES_SLOTS, SweepChart } from './charts'
import type { ChartSeries } from './charts'
import type { AlignedConfiguration, ComparisonResponse, ConfigurationKey } from './comparisons'
import type { PerformanceRecord } from './workbooks'
import { DataTable, decimal, SectionHeader, SelectField, whole } from './ui'

function configurationLabel(configuration: AlignedConfiguration) {
  const { input_length, output_length, cache_percentage, batch_size } = configuration.key
  return `${decimal.format(input_length)} input · ${decimal.format(output_length)} output · ${decimal.format(cache_percentage * 100)}% cached · batch ${batch_size}`
}

interface ComparisonViewProps {
  data: ComparisonResponse
  selectedWorkbookIndex: number
  onSelectWorkbook: (index: number) => void
}

function ModelTable({
  label,
  models,
  selected,
  columns,
}: {
  label: string
  models: string[]
  selected: AlignedConfiguration
  columns: { header: string; value: (record: PerformanceRecord) => number }[]
}) {
  return (
    <DataTable label={label}>
      <TableHeader>
        <TableRow isHeaderRow>
          <TableHeaderCell scope="col">Model</TableHeaderCell>
          {columns.map((column) => (
            <TableHeaderCell scope="col" className="is-numeric" key={column.header}>
              {column.header}
            </TableHeaderCell>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {models.map((model) => {
          const member = selected.members.find((item) => item.model_name === model)
          return (
            <TableRow key={model}>
              <TableHeaderCell scope="row">{model}</TableHeaderCell>
              {columns.map((column) => (
                <TableCell className="is-numeric" key={column.header}>
                  {member ? decimal.format(column.value(member.record)) : 'No projection'}
                </TableCell>
              ))}
            </TableRow>
          )
        })}
      </TableBody>
    </DataTable>
  )
}

/** One line per model: the chosen workload at every batch size its workbook projects. */
function sweepSeries(
  data: ComparisonResponse,
  key: ConfigurationKey,
  pick: (record: PerformanceRecord) => number,
): ChartSeries[] {
  return data.models.slice(0, SERIES_SLOTS).flatMap((model, slot) => {
    const points = new Map<number, number>()
    for (const workbook of data.workbooks) {
      if (workbook.model_name !== model || workbook.profile_id !== key.profile_id) continue
      for (const record of workbook.records) {
        const sameWorkload =
          record.input_length === key.input_length &&
          record.output_length === key.output_length &&
          record.cache_percentage === key.cache_percentage
        if (sameWorkload && !points.has(record.batch_size)) {
          points.set(record.batch_size, pick(record))
        }
      }
    }
    if (points.size === 0) return []
    return [
      {
        name: model,
        slot,
        points: [...points].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, y })),
      },
    ]
  })
}

const sweepMetrics = [
  {
    title: 'Total capacity',
    unit: 'tok/s',
    pick: (record: PerformanceRecord) => record.throughput,
    format: (value: number) => whole.format(value),
  },
  {
    title: 'Generation speed per user',
    unit: 'tok/s/user',
    pick: (record: PerformanceRecord) => record.gen_speed,
    format: (value: number) => decimal.format(value),
  },
  {
    title: 'Time to first token',
    unit: 'ms',
    pick: (record: PerformanceRecord) => record.ttft_ms,
    format: (value: number) => whole.format(value),
  },
]

function SweepCharts({
  data,
  selected,
}: {
  data: ComparisonResponse
  selected: AlignedConfiguration
}) {
  const charts = sweepMetrics.map((metric) => ({
    metric,
    series: sweepSeries(data, selected.key, metric.pick),
  }))
  const hasSweep = charts.some(({ series }) => series.some((item) => item.points.length > 1))
  if (!hasSweep) return null
  const dropped = data.models.length - SERIES_SLOTS
  return (
    <VStack gap={3}>
      <VStack gap={2}>
        <Heading level={3}>Across batch sizes</Heading>
        <Text color="secondary" as="p">
          The same profile, input, output and cache share at every batch size each workbook
          projects. Capacity usually rises with batch size while each user waits longer.
        </Text>
      </VStack>
      <Card padding={5}>
        <Grid columns={{ minWidth: 280, max: 3 }} gap={6}>
          {charts.map(({ metric, series }) => (
            <SweepChart
              key={metric.title}
              title={metric.title}
              unit={metric.unit}
              xLabel="Batch size"
              series={series}
              format={metric.format}
              markX={selected.key.batch_size}
            />
          ))}
        </Grid>
      </Card>
      {dropped > 0 && (
        <Text type="supporting" color="secondary" as="p">
          The charts show the first {SERIES_SLOTS} models. The tables below include all{' '}
          {data.models.length}.
        </Text>
      )}
    </VStack>
  )
}

export default function ComparisonView({
  data,
  selectedWorkbookIndex,
  onSelectWorkbook,
}: ComparisonViewProps) {
  const profiles = [...new Set(data.configurations.map((item) => item.key.profile_id))].sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  )
  const [profile, setProfile] = useState(profiles[0] ?? '')
  const [configurationIndex, setConfigurationIndex] = useState(0)
  const configurations = data.configurations.filter((item) => item.key.profile_id === profile)
  const selected = configurations[configurationIndex] ?? configurations[0]
  const comparableCount = data.configurations.filter((item) => item.is_comparable).length

  return (
    <VStack as="section" gap={6} aria-labelledby="comparison-title">
      <SectionHeader
        id="comparison-title"
        title="Compare the same workload"
        description="Rows align only when profile, input and output length, cache share and batch size all match. Missing projections stay visible."
        meta={`${data.models.length} ${data.models.length === 1 ? 'model' : 'models'} · ${comparableCount} shared configurations`}
      />

      {data.diagnostics.length > 0 && (
        <Banner
          status="warning"
          role="region"
          aria-label="Upload diagnostics"
          title="Upload notes"
          collapsible={false}
        >
          <VStack as="ul" gap={1} className="plain-list">
            {data.diagnostics.map((diagnostic, index) => (
              <VStack as="li" key={`${diagnostic.code}-${diagnostic.filename ?? ''}-${index}`}>
                <Text>
                  <Text weight="medium">
                    {diagnostic.filename ?? diagnostic.model_name ?? diagnostic.code}:
                  </Text>{' '}
                  {diagnostic.message}
                </Text>
              </VStack>
            ))}
          </VStack>
        </Banner>
      )}

      {data.models.length === 1 && (
        <Text color="secondary" as="p">
          One model is loaded. Add another workbook to compare projected configurations.
        </Text>
      )}

      <Grid columns={{ minWidth: 240, max: 2 }} gap={4}>
        <SelectField
          label="Traffic profile"
          value={profile}
          onChange={(event) => {
            setProfile(event.target.value)
            setConfigurationIndex(0)
          }}
        >
          {profiles.map((id) => (
            <option key={id} value={id}>
              Profile {id}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Projected configuration"
          value={configurationIndex}
          onChange={(event) => setConfigurationIndex(Number(event.target.value))}
        >
          {configurations.map((configuration, index) => (
            <option key={index} value={index}>
              {configurationLabel(configuration)}
            </option>
          ))}
        </SelectField>
      </Grid>

      {selected && (
        <>
          <HStack gap={2} align="center" wrap="wrap">
            <Icon
              icon={selected.is_comparable ? 'check' : 'warning'}
              color={selected.is_comparable ? 'success' : 'warning'}
              size="sm"
            />
            <Text weight="medium">
              {selected.is_comparable ? 'Direct comparison available' : 'No direct comparison'}
            </Text>
            <Text color="secondary">
              {selected.members.length} of {data.models.length} uploaded models have this exact
              configuration.
            </Text>
          </HStack>
          {selected.missing_models.length > 0 && (
            <Text color="secondary" as="p">
              No matching projection: {selected.missing_models.join(', ')}.
            </Text>
          )}

          <SweepCharts data={data} selected={selected} />

          <VStack gap={2}>
            <Heading level={3}>Customer view</Heading>
            <Text color="secondary" as="p">
              Projections for one matched configuration. Not a go or no-go decision, and not
              measured production performance.
            </Text>
          </VStack>
          <ModelTable
            label="Customer model comparison"
            models={data.models}
            selected={selected}
            columns={[
              { header: 'Total capacity, tok/s', value: (record) => record.throughput },
              { header: 'Generation speed, tok/s/user', value: (record) => record.gen_speed },
              { header: 'Time to first token, ms', value: (record) => record.ttft_ms },
            ]}
          />

          <VStack gap={2}>
            <Heading level={3}>Engineering view</Heading>
            <Text color="secondary" as="p">
              Per-box capacity and cache-sensitive throughput help check deployment assumptions.
            </Text>
          </VStack>
          <ModelTable
            label="Engineering model comparison"
            models={data.models}
            selected={selected}
            columns={[
              { header: 'Per box, tok/s', value: (record) => record.throughput_per_box },
              { header: 'Cached, tok/s', value: (record) => record.cached_throughput },
              { header: 'Uncached, tok/s', value: (record) => record.uncached_throughput },
              { header: 'Requests/min', value: (record) => record.rpm },
            ]}
          />
        </>
      )}

      {data.workbooks.length > 1 && (
        <VStack maxWidth="32rem">
          <SelectField
            id="selected-workbook"
            label="Inspect one sweep and test customer targets"
            description="Sets the workbook used by the customer decision and the summary below."
            value={selectedWorkbookIndex}
            onChange={(event) => onSelectWorkbook(Number(event.target.value))}
          >
            {data.workbooks.map((workbook, index) => (
              <option key={`${workbook.model_name}-${workbook.profile_id}-${index}`} value={index}>
                {workbook.model_name} · Profile {workbook.profile_id}
              </option>
            ))}
          </SelectField>
        </VStack>
      )}
    </VStack>
  )
}
