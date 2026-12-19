import { useEffect, useState } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Link } from '@astryxdesign/core/Link'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { Spinner } from '@astryxdesign/core/Spinner'
import {
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { VStack } from '@astryxdesign/core/VStack'
import { analyzeEngineering } from './engineering'
import type {
  AnomalyFlag,
  ConfigurationDiagnostic,
  EngineeringAnalysisResponse,
  EngineeringMetric,
  SourceReference,
} from './engineering'
import type { NormalizedWorkbook } from './workbooks'
import { DataTable, SectionHeader, SelectField } from './ui'

const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

function sourceKey(source: SourceReference) {
  return `${source.workbook_index}:${source.record_index}`
}

function sourceLabel(source: SourceReference) {
  return `${source.model_name} · Profile ${source.profile_id} · normalized row ${source.record_index + 1}`
}

function metricLabel(name: string) {
  const labels: Record<string, string> = {
    throughput: 'Aggregate throughput',
    throughput_per_box: 'Per-box throughput',
    cached_throughput: 'Cached component',
    uncached_throughput: 'Uncached component',
    cached_throughput_per_box: 'Cached per box',
    uncached_throughput_per_box: 'Uncached per box',
    ttft_ms: 'Time to first token',
    gen_speed: 'Generation speed per user',
    rpm: 'Requests per minute',
    cached_share: 'Cached contribution',
    uncached_share: 'Uncached contribution',
    implied_box_capacity_ratio: 'Implied aggregate/per-box ratio',
  }
  return labels[name] ?? name.replaceAll('_', ' ')
}

function formatMetric(metric: EngineeringMetric) {
  const value =
    metric.unit === 'ratio' && metric.name !== 'implied_box_capacity_ratio'
      ? `${number.format(metric.value * 100)}%`
      : number.format(metric.value)
  return `${value}${metric.unit === 'ratio' ? '' : ` ${metric.unit}`}`
}

function flagsFor(configuration: ConfigurationDiagnostic, anomalies: AnomalyFlag[]) {
  const key = sourceKey(configuration.source)
  return anomalies.filter((flag) => flag.sources.some((source) => sourceKey(source) === key))
}

interface EngineeringViewProps {
  data: EngineeringAnalysisResponse
}

export default function EngineeringView({ data }: EngineeringViewProps) {
  const workbookOptions = [
    ...new Map(
      data.configurations.map((configuration) => [
        configuration.source.workbook_index,
        configuration.source,
      ]),
    ).values(),
  ].sort((a, b) => a.workbook_index - b.workbook_index)
  const [workbookIndex, setWorkbookIndex] = useState(workbookOptions[0]?.workbook_index ?? 0)
  const [selectedKey, setSelectedKey] = useState('')
  const [trendDimension, setTrendDimension] = useState<'batch_size' | 'cache_percentage'>(
    'batch_size',
  )
  const configurations = data.configurations.filter(
    (configuration) => configuration.source.workbook_index === workbookIndex,
  )
  const selected =
    configurations.find((configuration) => sourceKey(configuration.source) === selectedKey) ??
    configurations[0]
  const trends = data.trends.filter(
    (trend) =>
      trend.baseline.workbook_index === workbookIndex && trend.dimension === trendDimension,
  )
  const anomalies = data.anomalies.filter((flag) =>
    flag.sources.some((source) => source.workbook_index === workbookIndex),
  )

  function inspectSource(source: SourceReference) {
    setWorkbookIndex(source.workbook_index)
    setSelectedKey(sourceKey(source))
  }

  const numericColumns = [
    'Aggregate, t/s',
    'Per box, t/s/hardware',
    'Cached, t/s',
    'Uncached, t/s',
    'TTFT, ms',
    'Gen speed, t/s/user',
    'Review flags',
  ]

  return (
    <VStack as="section" gap={6} aria-labelledby="engineering-title">
      <SectionHeader
        id="engineering-title"
        title="Inspect the projection"
        description="Check configuration behavior and review flags before relying on a projected result. These values are estimates, not production measurements."
        meta={`${data.anomalies.length} review ${data.anomalies.length === 1 ? 'flag' : 'flags'} across all sweeps`}
      />

      <VStack maxWidth="32rem">
        <SelectField
          label="Engineering sweep"
          value={workbookIndex}
          onChange={(event) => {
            setWorkbookIndex(Number(event.target.value))
            setSelectedKey('')
          }}
        >
          {workbookOptions.map((source) => (
            <option key={source.workbook_index} value={source.workbook_index}>
              {source.model_name} · Profile {source.profile_id} · sweep {source.workbook_index + 1}
            </option>
          ))}
        </SelectField>
      </VStack>

      <VStack gap={2}>
        <Heading level={3}>Configuration evidence</Heading>
        <Text color="secondary" as="p">
          Select a row to inspect all sourced metrics. Cached and uncached throughput are reported
          components; their ratio does not establish a cache speedup.
        </Text>
      </VStack>
      <DataTable label="Engineering configurations" density="compact">
        <TableHeader>
          <TableRow isHeaderRow>
            <TableHeaderCell scope="col">Configuration</TableHeaderCell>
            <TableHeaderCell scope="col" className="is-numeric">
              Batch
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="is-numeric">
              Cache
            </TableHeaderCell>
            {numericColumns.map((column) => (
              <TableHeaderCell scope="col" className="is-numeric" key={column}>
                {column}
              </TableHeaderCell>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {configurations.map((configuration) => {
            const { record, source } = configuration
            const isSelected = selected && sourceKey(source) === sourceKey(selected.source)
            return (
              <TableRow key={sourceKey(source)} className={isSelected ? 'is-selected' : undefined}>
                <TableHeaderCell scope="row">
                  <Button
                    size="sm"
                    variant="ghost"
                    label={`Row ${source.record_index + 1}`}
                    onClick={() => inspectSource(source)}
                    aria-pressed={isSelected ? 'true' : 'false'}
                  />
                </TableHeaderCell>
                <TableCell className="is-numeric">{record.batch_size}</TableCell>
                <TableCell className="is-numeric">
                  {number.format(record.cache_percentage * 100)}%
                </TableCell>
                <TableCell className="is-numeric">{number.format(record.throughput)}</TableCell>
                <TableCell className="is-numeric">
                  {number.format(record.throughput_per_box)}
                </TableCell>
                <TableCell className="is-numeric">
                  {number.format(record.cached_throughput)}
                </TableCell>
                <TableCell className="is-numeric">
                  {number.format(record.uncached_throughput)}
                </TableCell>
                <TableCell className="is-numeric">{number.format(record.ttft_ms)}</TableCell>
                <TableCell className="is-numeric">{number.format(record.gen_speed)}</TableCell>
                <TableCell className="is-numeric">
                  {flagsFor(configuration, data.anomalies).length}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </DataTable>

      {selected && (
        <Card padding={5}>
          <VStack id="engineering-detail" gap={4} aria-live="polite">
            <HStack gap={4} justify="between" align="start" wrap="wrap">
              <VStack gap={1}>
                <Text type="supporting" color="secondary">
                  Source evidence
                </Text>
                <Heading level={3}>{sourceLabel(selected.source)}</Heading>
                <Text color="secondary">
                  {number.format(selected.record.input_length)} input ·{' '}
                  {number.format(selected.record.output_length)} output tokens · batch{' '}
                  {selected.record.batch_size} ·{' '}
                  {number.format(selected.record.cache_percentage * 100)}% cached
                </Text>
              </VStack>
              <Text type="supporting" color="secondary" className="meta">
                {flagsFor(selected, data.anomalies).length} flags
              </Text>
            </HStack>
            <Divider />
            <MetadataList columns="multi" label={{ position: 'top' }}>
              {selected.metrics.map((metric) => (
                <MetadataListItem key={metric.name} label={metricLabel(metric.name)}>
                  <VStack gap={0.5}>
                    <Text className="figure">{formatMetric(metric)}</Text>
                    <Text type="supporting" color="secondary" as="p">
                      {metric.explanation}
                    </Text>
                  </VStack>
                </MetadataListItem>
              ))}
            </MetadataList>
          </VStack>
        </Card>
      )}

      <Grid columns={{ minWidth: 320, max: 2 }} gap={8}>
        <VStack gap={3}>
          <VStack gap={1}>
            <Heading level={3}>Controlled trends</Heading>
            <Text color="secondary" as="p">
              The API compares rows only when the other workload dimensions match.
            </Text>
          </VStack>
          <SelectField
            label="Change to inspect"
            value={trendDimension}
            onChange={(event) =>
              setTrendDimension(event.target.value as 'batch_size' | 'cache_percentage')
            }
          >
            <option value="batch_size">Batch size</option>
            <option value="cache_percentage">Cache setting</option>
          </SelectField>
          {trends.length ? (
            <VStack as="ul" className="plain-list" aria-label="Engineering trends">
              {trends.map((trend, index) => (
                <VStack
                  as="li"
                  gap={1}
                  paddingBlock={3}
                  key={`${sourceKey(trend.baseline)}-${sourceKey(trend.candidate)}-${trend.metric_name}-${index}`}
                >
                  {index > 0 && <Divider />}
                  <HStack gap={2} justify="between" wrap="wrap">
                    <Text weight="medium">{metricLabel(trend.metric_name)}</Text>
                    <Text type="supporting" color="secondary" className="meta">
                      Rows {trend.baseline.record_index + 1} → {trend.candidate.record_index + 1}
                    </Text>
                  </HStack>
                  <Text color="secondary" as="p">
                    {trend.explanation}
                  </Text>
                </VStack>
              ))}
            </VStack>
          ) : (
            <Text color="secondary" as="p">
              No controlled {trendDimension === 'batch_size' ? 'batch-size' : 'cache-setting'} pair
              exists in this sweep.
            </Text>
          )}
        </VStack>

        <VStack gap={3}>
          <VStack gap={1}>
            <Heading level={3}>Review signals</Heading>
            <Text color="secondary" as="p">
              A flag asks for investigation; it does not discard the projection.
            </Text>
          </VStack>
          {anomalies.length ? (
            <VStack as="ul" className="plain-list">
              {anomalies.map((flag, index) => (
                <VStack as="li" gap={1} paddingBlock={3} key={`${flag.code}-${index}`}>
                  {index > 0 && <Divider />}
                  <Text weight="medium">{flag.rule}</Text>
                  <Text color="secondary" as="p">
                    {flag.explanation}
                  </Text>
                  <VStack gap={1}>
                    {flag.sources.map((source) => (
                      <Link
                        key={sourceKey(source)}
                        href="#engineering-detail"
                        onClick={() => inspectSource(source)}
                      >
                        Inspect {sourceLabel(source)}
                      </Link>
                    ))}
                  </VStack>
                </VStack>
              ))}
            </VStack>
          ) : (
            <Text color="secondary" as="p">
              No review flags for this sweep under the current rules.
            </Text>
          )}
        </VStack>
      </Grid>

      <Collapsible
        defaultIsOpen={false}
        trigger={<Text weight="medium">Analysis limits and assumptions</Text>}
      >
        <VStack as="ul" gap={2}>
          {data.limitations.map((limitation, index) => (
            <VStack as="li" key={index}>
              <Text color="secondary">{limitation}</Text>
            </VStack>
          ))}
        </VStack>
      </Collapsible>
    </VStack>
  )
}

export function EngineeringAnalysis({ workbooks }: { workbooks: NormalizedWorkbook[] }) {
  const [data, setData] = useState<EngineeringAnalysisResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void analyzeEngineering(workbooks, controller.signal)
      .then(setData)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Engineering analysis failed.')
        }
      })
    return () => controller.abort()
  }, [workbooks])

  if (error) {
    return (
      <VStack as="section" aria-label="Engineering analysis">
        <Banner
          status="error"
          role="alert"
          title="Engineering analysis unavailable"
          description={error}
        />
      </VStack>
    )
  }
  if (!data) {
    return (
      <HStack as="section" gap={3} align="center" role="status" aria-label="Engineering analysis">
        <Spinner aria-hidden />
        <Text color="secondary">Loading engineering diagnostics</Text>
      </HStack>
    )
  }
  return <EngineeringView data={data} />
}
