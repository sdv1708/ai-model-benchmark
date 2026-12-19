import { useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Icon } from '@astryxdesign/core/Icon'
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
import { TopNav } from '@astryxdesign/core/TopNav'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { VStack } from '@astryxdesign/core/VStack'
import { usePendingFocus } from './usePendingFocus'
import ComparisonView from './ComparisonView'
import DecisionView from './DecisionView'
import { EngineeringAnalysis } from './EngineeringView'
import { compareWorkbooks } from './comparisons'
import type { ComparisonResponse } from './comparisons'
import { loadSampleWorkbook } from './workbooks'
import type { NormalizedWorkbook, PerformanceRecord } from './workbooks'
import { DataTable, decimal, percent, whole } from './ui'
import { SweepChart } from './charts'
import type { ChartSeries } from './charts'

/** Illustrative curves for the empty state; the page labels them as example data. */
const exampleSeries: ChartSeries[] = [
  {
    name: 'Model A',
    slot: 0,
    points: [
      { x: 1, y: 120 },
      { x: 2, y: 230 },
      { x: 4, y: 430 },
      { x: 8, y: 780 },
      { x: 16, y: 1300 },
      { x: 32, y: 1950 },
      { x: 64, y: 2400 },
    ],
  },
  {
    name: 'Model B',
    slot: 1,
    points: [
      { x: 1, y: 150 },
      { x: 2, y: 290 },
      { x: 4, y: 520 },
      { x: 8, y: 760 },
      { x: 16, y: 950 },
      { x: 32, y: 1020 },
      { x: 64, y: 1050 },
    ],
  },
]

function RecordTable({ records }: { records: PerformanceRecord[] }) {
  return (
    <DataTable label="Normalized configurations">
      <TableHeader>
        <TableRow isHeaderRow>
          <TableHeaderCell scope="col">Batch</TableHeaderCell>
          <TableHeaderCell scope="col" className="is-numeric">
            Throughput, tok/s
          </TableHeaderCell>
          <TableHeaderCell scope="col" className="is-numeric">
            Per box, tok/s
          </TableHeaderCell>
          <TableHeaderCell scope="col" className="is-numeric">
            TTFT, ms
          </TableHeaderCell>
          <TableHeaderCell scope="col" className="is-numeric">
            Gen speed, tok/s/user
          </TableHeaderCell>
          <TableHeaderCell scope="col" className="is-numeric">
            Requests/min
          </TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record, index) => (
          <TableRow key={`${record.batch_size}-${index}`}>
            <TableHeaderCell scope="row">{record.batch_size}</TableHeaderCell>
            <TableCell className="is-numeric">{whole.format(record.throughput)}</TableCell>
            <TableCell className="is-numeric">{whole.format(record.throughput_per_box)}</TableCell>
            <TableCell className="is-numeric">{whole.format(record.ttft_ms)}</TableCell>
            <TableCell className="is-numeric">{decimal.format(record.gen_speed)}</TableCell>
            <TableCell className="is-numeric">{whole.format(record.rpm)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </DataTable>
  )
}

function best(records: PerformanceRecord[], score: (record: PerformanceRecord) => number) {
  return records.reduce((top, record) => (score(record) > score(top) ? record : top), records[0])
}

function unique(values: number[]) {
  return [...new Set(values)]
}

function WorkbookPreview({ data, source }: { data: NormalizedWorkbook; source: string }) {
  const records = data.records
  const peak = best(records, (record) => record.throughput)
  const fastestStart = best(records, (record) => -record.ttft_ms)
  const fastestGeneration = best(records, (record) => record.gen_speed)

  return (
    <VStack as="section" gap={5} className="preview" aria-labelledby="preview-title">
      <VStack gap={2}>
        <Heading level={2} id="preview-title">
          {data.model_name}
        </Heading>
        <HStack gap={3} align="center" wrap="wrap">
          <Badge label={`Profile ${data.profile_id}`} className="profile-badge" />
          <Text type="supporting" color="secondary">
            {data.record_count} configurations
          </Text>
          <Text type="supporting" color="secondary" maxLines={1}>
            {source}
          </Text>
        </HStack>
      </VStack>

      <MetadataList columns="multi" label={{ position: 'top' }}>
        <MetadataListItem label="Peak throughput">
          {whole.format(peak.throughput)} tok/s at batch {peak.batch_size}
        </MetadataListItem>
        <MetadataListItem label="Lowest time to first token">
          {whole.format(fastestStart.ttft_ms)} ms at batch {fastestStart.batch_size}
        </MetadataListItem>
        <MetadataListItem label="Fastest generation per user">
          {decimal.format(fastestGeneration.gen_speed)} tok/s at batch{' '}
          {fastestGeneration.batch_size}
        </MetadataListItem>
        <MetadataListItem label="Input length">
          {unique(records.map((record) => record.input_length))
            .map((value) => whole.format(value))
            .join(', ')}{' '}
          tokens
        </MetadataListItem>
        <MetadataListItem label="Output length">
          {unique(records.map((record) => record.output_length))
            .map((value) => whole.format(value))
            .join(', ')}{' '}
          tokens
        </MetadataListItem>
        <MetadataListItem label="Cache share">
          {unique(records.map((record) => record.cache_percentage))
            .map(percent)
            .join(', ')}
        </MetadataListItem>
      </MetadataList>

      <RecordTable records={records} />
      <Text type="supporting" color="secondary" as="p">
        Workbook projections, not measured production results. Each figure above comes from its own
        row, so compare configurations before using them in a customer decision.
      </Text>
    </VStack>
  )
}

export default function App() {
  const [comparison, setComparison] = useState<ComparisonResponse | null>(null)
  const [selectedWorkbookIndex, setSelectedWorkbookIndex] = useState(0)
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(false)
  const rememberFocus = usePendingFocus(loading)
  const [error, setError] = useState<{ message: string; attempt: number } | null>(null)
  const workbook = comparison?.workbooks[selectedWorkbookIndex] ?? null

  async function loadWorkbooks(getFiles: () => Promise<File[]>) {
    rememberFocus()
    setError(null)
    setComparison(null)
    setSource('')
    setLoading(true)
    try {
      const files = await getFiles()
      const result = await compareWorkbooks(files)
      setComparison(result)
      setSelectedWorkbookIndex(0)
      setSource(files.length === 1 ? files[0].name : `${files.length} uploaded files`)
    } catch (cause) {
      setError({
        message:
          cause instanceof Error
            ? cause.message
            : 'Something went wrong while loading these workbooks.',
        attempt: Date.now(),
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <VStack minHeight="100dvh">
      <TopNav
        heading={
          <Link href="/" label="Performance Studio home" color="primary" weight="medium">
            Performance Studio
          </Link>
        }
        endContent={
          <Text type="supporting" color="secondary">
            Projection workbench
          </Text>
        }
      />

      <VStack as="main" gap={10} className="page">
        <Grid columns={{ minWidth: 320, max: 2 }} gap={8} align="center">
          <VStack as="section" gap={4} aria-labelledby="hero-title">
            <Heading level={1} type="display-3" id="hero-title" textWrap="balance">
              Check projected model performance against customer limits
            </Heading>
            <Text type="large" weight="normal" color="secondary" as="p" textWrap="pretty">
              Upload performance workbooks, compare matching configurations, check customer limits,
              and inspect the engineering evidence behind each result.
            </Text>
          </VStack>

          <Card padding={5}>
            <VStack as="section" gap={4} aria-labelledby="upload-title">
              <VStack gap={1}>
                <Heading level={2} id="upload-title">
                  Workbooks
                </Heading>
                <Text color="secondary" as="p">
                  Excel performance sweeps. Each one is validated, normalized and aligned by profile
                  when you choose it.
                </Text>
              </VStack>
              <label className="file-picker">
                <Icon icon="upload" color="secondary" />
                <VStack gap={0.5}>
                  <Text weight="medium">Choose Excel workbooks</Text>
                  <Text type="supporting" color="secondary" aria-hidden="true">
                    or drop .xlsx files here
                  </Text>
                </VStack>
                <input
                  id="workbook-file"
                  type="file"
                  multiple
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  disabled={loading}
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? [])
                    event.currentTarget.value = ''
                    if (files.length) void loadWorkbooks(async () => files)
                  }}
                />
              </label>
              <HStack gap={3} align="center" wrap="wrap">
                <Button
                  label="Load sample workbook"
                  isDisabled={loading}
                  onClick={() => void loadWorkbooks(async () => [await loadSampleWorkbook()])}
                />
                <Text type="supporting" color="secondary">
                  Model A, profile 1
                </Text>
              </HStack>
            </VStack>
          </Card>
        </Grid>

        <VisuallyHidden role="status" aria-live="polite">
          {loading
            ? 'Analyzing workbooks'
            : workbook
              ? `${comparison?.workbooks.length} workbooks ready`
              : ''}
        </VisuallyHidden>

        {error && (
          <Banner
            key={error.attempt}
            status="error"
            role="alert"
            title="Could not load those workbooks"
            description={error.message}
            isDismissable
            dismissLabel="Dismiss error"
            onDismiss={() => setError(null)}
          />
        )}

        {loading && (
          <HStack as="section" gap={3} align="center" aria-label="Loading workbooks">
            <Spinner size="lg" aria-hidden />
            <Text color="secondary">Validating, normalizing and aligning the workbooks</Text>
          </HStack>
        )}

        {workbook && comparison ? (
          <>
            <HStack as="nav" gap={4} align="center" wrap="wrap" aria-label="Analysis views">
              <Text type="supporting" color="secondary">
                Jump to
              </Text>
              <Link href="#workload-title">Customer decision</Link>
              <Link href="#engineering-inspection">Engineering inspection</Link>
            </HStack>
            <ComparisonView
              data={comparison}
              selectedWorkbookIndex={selectedWorkbookIndex}
              onSelectWorkbook={setSelectedWorkbookIndex}
            />
            <DecisionView
              key={`${workbook.model_name}-${workbook.profile_id}`}
              workbook={workbook}
              allWorkbooks={comparison.workbooks}
            />
            <VStack id="engineering-inspection">
              <EngineeringAnalysis workbooks={comparison.workbooks} />
            </VStack>
            <WorkbookPreview data={workbook} source={source} />
          </>
        ) : (
          !loading && (
            <VStack paddingBlock={6}>
              <Grid columns={{ minWidth: 320, max: 2 }} gap={10} className="empty-preview">
                {/* Plain markup: Astryx EmptyState announces itself when it reappears,
                    which adds a second, empty alert region next to the upload error. */}
                <VStack gap={3}>
                  <Icon icon="upload" color="secondary" size="lg" />
                  <Heading level={2}>No workbook loaded</Heading>
                  <Text as="p" color="secondary">
                    Choose workbooks or load the sample to compare projections here.
                  </Text>
                  <Text as="p" color="secondary">
                    Each model becomes a line across its batch sizes, and each customer limit
                    becomes a rule it has to clear.
                  </Text>
                </VStack>
                <Card padding={5}>
                  <SweepChart
                    title="Example: total capacity"
                    unit="tok/s"
                    xLabel="Batch size"
                    series={exampleSeries}
                    format={(value) => whole.format(value)}
                    limit={{ label: 'Your limit', value: 1500 }}
                    interactive={false}
                  />
                  <Text type="supporting" color="secondary" as="p">
                    Example data, not from a workbook.
                  </Text>
                </Card>
              </Grid>
            </VStack>
          )
        )}

        <Text as="p" type="supporting" color="secondary" className="page-footer">
          Projection data should be validated before making deployment decisions.
        </Text>
      </VStack>
    </VStack>
  )
}
