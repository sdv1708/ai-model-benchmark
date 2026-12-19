import { useState } from 'react'
import type { ReactNode } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Collapsible } from '@astryxdesign/core/Collapsible'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Icon } from '@astryxdesign/core/Icon'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import {
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden'
import { VStack } from '@astryxdesign/core/VStack'
import { usePendingFocus } from './usePendingFocus'
import { CheckMeter } from './charts'
import { evaluateDecision } from './decisions'
import type {
  ConstraintEvidence,
  DecisionStatus,
  MetricName,
  WorkloadDecision,
  WorkloadTargets,
} from './decisions'
import type { NormalizedWorkbook } from './workbooks'
import { DataTable, SectionHeader, SelectField } from './ui'

const quantity = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 4,
})

const metricNames: Record<MetricName, string> = {
  throughput: 'Total capacity',
  generation_speed: 'Response speed per person',
  ttft: 'Time until the response starts',
  context: 'Conversation size',
  cost: 'Hardware cost at full projected use',
}

// Minimums pass when the projection is at or above the limit, maximums when at or below.
const isMinimum: Record<MetricName, boolean> = {
  throughput: true,
  generation_speed: true,
  context: true,
  ttft: false,
  cost: false,
}

const statusPresentation: Record<
  DecisionStatus,
  { title: string; detail: string; badge: string; variant: 'success' | 'error' | 'warning' }
> = {
  go: {
    title: 'Go for this projected workload',
    detail: 'At least one workbook configuration meets every requested check.',
    badge: 'GO',
    variant: 'success',
  },
  no_go: {
    title: 'No go for this projected workload',
    detail: 'Every matching configuration misses at least one requested limit.',
    badge: 'NO GO',
    variant: 'error',
  },
  insufficient_data: {
    title: 'More information needed',
    detail: 'The available projection cannot confirm a pass for every requested check.',
    badge: 'NEEDS DATA',
    variant: 'warning',
  },
}

const outcomePresentation = {
  met: { label: 'Meets target', icon: 'success', color: 'success' },
  unmet: { label: 'Misses target', icon: 'error', color: 'error' },
  unknown: { label: 'Unknown', icon: 'warning', color: 'warning' },
} as const

function evidenceExplanation(item: ConstraintEvidence) {
  if (item.outcome === 'unknown') {
    if (item.metric === 'context')
      return 'The supported context window was not supplied, so this size check cannot be confirmed.'
    if (item.metric === 'cost')
      return 'A box-hour price and usable projected capacity per box are needed to estimate hardware cost.'
    return 'The workbook has no projected value for this check.'
  }
  if (item.metric === 'throughput')
    return 'This is projected total capacity across requests, not one person’s response speed.'
  if (item.metric === 'generation_speed')
    return 'This is the projected pace of generated tokens for one person.'
  if (item.metric === 'ttft')
    return 'This is the projected wait before the first response token appears.'
  if (item.metric === 'context')
    return 'The required window covers the larger of your minimum and this workload’s input plus output tokens.'
  return 'Hardware-only estimate at sustained projected capacity; idle time and other costs are excluded.'
}

function assumptionCopy(assumption: string) {
  if (assumption.startsWith('Projections are capacity estimates'))
    return 'Workbook projections are capacity estimates and do not guarantee production service levels.'
  if (assumption.startsWith('Supported context window is a caller assumption of'))
    return assumption.replace(
      'Supported context window is a caller assumption of',
      'You supplied a supported context window of',
    )
  if (assumption.startsWith('Context window limit not supplied'))
    return 'No supported context window was supplied, so the context check remains unknown.'
  if (assumption.startsWith('Hardware-only cost per million')) {
    const price = assumption.match(/Caller-supplied price: (\$[\d.]+)\/box-hour/)
    return `You supplied a hardware price of ${price?.[1] ?? 'the stated amount'} per box-hour. The estimate divides that hourly price by projected tokens per box per hour, assuming sustained use and excluding idle time and other costs.`
  }
  if (assumption.startsWith('Hardware box-hour cost not supplied'))
    return 'No hardware price per box-hour was supplied, so the cost check remains unknown.'
  return assumption
}

function selectionCopy(result: WorkloadDecision) {
  if (!result.selected_record) return 'No projected configuration matches this workload.'
  if (result.status === 'go')
    return 'The first matching configuration that meets every check is shown below.'
  if (result.status === 'no_go')
    return 'The configuration with the fewest missed limits is shown below. Review all matching configurations for the full evidence.'
  return 'This configuration has no known failure, but missing facts could change the outcome.'
}

function formatValue(evidence: ConstraintEvidence, value: number | null) {
  if (value === null) return 'Not available'
  if (evidence.metric === 'cost') return `${currency.format(value)} per million tokens`
  if (evidence.metric === 'ttft') return `${quantity.format(value)} ms`
  if (evidence.metric === 'context') return `${quantity.format(value)} tokens`
  if (evidence.metric === 'generation_speed')
    return `${quantity.format(value)} tokens/sec per person`
  return `${quantity.format(value)} tokens/sec total`
}

function comparison(item: ConstraintEvidence) {
  if (item.outcome === 'unknown') return { sign: '?', meaning: 'cannot be compared with' }
  const minimum = isMinimum[item.metric]
  if (item.outcome === 'met')
    return minimum
      ? { sign: '≥', meaning: 'is at or above' }
      : { sign: '≤', meaning: 'is at or below' }
  return minimum ? { sign: '<', meaning: 'is below' } : { sign: '>', meaning: 'is above' }
}

/** The signature readout: projected value, comparison sign, limit. */
function Readout({ item }: { item: ConstraintEvidence }) {
  const { sign, meaning } = comparison(item)
  return (
    <Text as="p" className="readout">
      <span>{formatValue(item, item.actual)}</span>{' '}
      <span className={`readout-sign readout-${item.outcome}`} aria-hidden="true">
        {sign}
      </span>
      <VisuallyHidden>{meaning}</VisuallyHidden>{' '}
      <span>
        {item.metric === 'context' ? 'Required window' : 'Your limit'}:{' '}
        {formatValue(item, item.target)}
      </span>
    </Text>
  )
}

function EvidenceList({ evidence }: { evidence: ConstraintEvidence[] }) {
  return (
    <VStack as="ul" className="plain-list">
      {evidence.map((item, index) => {
        const outcome = outcomePresentation[item.outcome]
        return (
          <VStack as="li" key={item.metric} gap={1} paddingBlock={3}>
            {index > 0 && <Divider />}
            <HStack gap={2} align="center" justify="between" wrap="wrap">
              <Text weight="medium">{metricNames[item.metric]}</Text>
              <HStack gap={1.5} align="center">
                <Icon icon={outcome.icon} color={outcome.color} size="sm" />
                <Text type="supporting" color="secondary">
                  {outcome.label}
                </Text>
              </HStack>
            </HStack>
            <Readout item={item} />
            {item.actual !== null && item.target !== null && item.outcome !== 'unknown' && (
              <CheckMeter actual={item.actual} limit={item.target} outcome={item.outcome} />
            )}
            <Text type="supporting" color="secondary" as="p">
              {evidenceExplanation(item)}
            </Text>
          </VStack>
        )
      })}
    </VStack>
  )
}

function DecisionResult({ result }: { result: WorkloadDecision }) {
  const copy = statusPresentation[result.status]
  const record = result.selected_record

  return (
    <Card padding={6}>
      <VStack as="section" gap={6} aria-labelledby="decision-title">
        <HStack gap={6} align="start" wrap="wrap">
          <Text className={`verdict-mark verdict-${result.status}`}>{copy.badge}</Text>
          <VStack gap={2} maxWidth="40rem">
            <Text type="supporting" color="secondary">
              Customer decision · {result.model_name}, profile {result.profile_id}
            </Text>
            <Heading level={3} id="decision-title">
              {copy.title}
            </Heading>
            <Text as="p">{copy.detail}</Text>
            <Text as="p" color="secondary">
              {selectionCopy(result)}
            </Text>
          </VStack>
        </HStack>

        {record && (
          <MetadataList orientation="horizontal" label={{ position: 'top' }}>
            <MetadataListItem label="Configuration shown">
              Batch size {record.batch_size}
            </MetadataListItem>
            <MetadataListItem label="Workload">
              {quantity.format(record.input_length)} input tokens ·{' '}
              {quantity.format(record.output_length)} output tokens ·{' '}
              {quantity.format(record.cache_percentage * 100)}% cached
            </MetadataListItem>
          </MetadataList>
        )}

        <Divider />

        <Grid columns={{ minWidth: 300, max: 2 }} gap={8}>
          <VStack gap={1}>
            <Heading level={4}>Checks against your limits</Heading>
            {result.evidence.length ? (
              <EvidenceList evidence={result.evidence} />
            ) : (
              <Text color="secondary" as="p">
                Add at least one performance or cost limit to assess this workbook.
              </Text>
            )}
          </VStack>
          <VStack as="aside" gap={3} aria-label="Assumptions and limitations">
            <Heading level={4}>Assumptions and limits</Heading>
            <VStack as="ul" gap={2}>
              {result.assumptions.map((assumption) => (
                <VStack as="li" key={assumption}>
                  <Text color="secondary">{assumptionCopy(assumption)}</Text>
                </VStack>
              ))}
            </VStack>
            <Text as="p" color="secondary">
              Throughput is total capacity; response speed is what one person may see. The cost
              estimate uses hardware cost at sustained projected capacity. It is not a customer
              price.
            </Text>
          </VStack>
        </Grid>

        {result.evaluated_configurations.length > 0 && (
          <Collapsible
            defaultIsOpen={false}
            trigger={
              <Text weight="medium">
                Review all {result.evaluated_configurations.length} matching configurations
              </Text>
            }
          >
            <Grid columns={{ minWidth: 300, max: 3 }} gap={6}>
              {result.evaluated_configurations.map((configuration, index) => (
                <VStack as="article" gap={1} key={index}>
                  <Heading level={4}>Batch size {configuration.record.batch_size}</Heading>
                  <Text type="supporting" color="secondary">
                    {configuration.unmet_constraints.length} unmet ·{' '}
                    {configuration.unknown_constraints.length} unknown
                  </Text>
                  <EvidenceList evidence={configuration.evidence} />
                </VStack>
              ))}
            </Grid>
          </Collapsible>
        )}
      </VStack>
    </Card>
  )
}

function FormGroup({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <VStack gap={6} className="form-group">
      <VStack gap={1}>
        <Heading level={3}>{title}</Heading>
        <Text color="secondary" as="p">
          {description}
        </Text>
      </VStack>
      <Grid columns={{ minWidth: 220, max: 2 }} gap={4} align="end">
        {children}
      </Grid>
    </VStack>
  )
}

type FieldName =
  'throughput' | 'generation' | 'ttft' | 'context' | 'cost' | 'supportedContext' | 'boxPrice'

const limitFields: {
  name: FieldName
  label: string
  description: string
  placeholder: string
  minimum: number
}[] = [
  {
    name: 'throughput',
    label: 'Minimum total capacity',
    description: 'Tokens per second',
    placeholder: '400000',
    minimum: 0.001,
  },
  {
    name: 'generation',
    label: 'Minimum response speed',
    description: 'Tokens per second per person',
    placeholder: '1200',
    minimum: 0.001,
  },
  {
    name: 'ttft',
    label: 'Maximum time until response starts',
    description: 'Milliseconds',
    placeholder: '10',
    minimum: 0.001,
  },
  {
    name: 'context',
    label: 'Minimum context window',
    description: 'Tokens',
    placeholder: '32000',
    minimum: 1,
  },
  {
    name: 'cost',
    label: 'Maximum hardware cost',
    description: 'USD per million projected tokens',
    placeholder: '2.50',
    minimum: 0.001,
  },
]

const factFields: typeof limitFields = [
  {
    name: 'supportedContext',
    label: 'Supported context window',
    description: 'Tokens',
    placeholder: 'If known',
    minimum: 1,
  },
  {
    name: 'boxPrice',
    label: 'Hardware price',
    description: 'USD per box-hour',
    placeholder: 'If known',
    minimum: 0,
  },
]

type Values = Partial<Record<FieldName, string>>

function parse(values: Values, name: FieldName): number | undefined {
  const value = (values[name] ?? '').trim()
  return value === '' ? undefined : Number(value)
}

function invalidField(values: Values) {
  return [...limitFields, ...factFields].find((field) => {
    const value = parse(values, field.name)
    return value !== undefined && (!Number.isFinite(value) || value < field.minimum)
  })
}

export default function DecisionView({
  workbook,
  allWorkbooks = [workbook],
}: {
  workbook: NormalizedWorkbook
  allWorkbooks?: NormalizedWorkbook[]
}) {
  const [results, setResults] = useState<WorkloadDecision[] | null>(null)
  const [loading, setLoading] = useState(false)
  const rememberFocus = usePendingFocus(loading)
  const [error, setError] = useState<string | null>(null)
  const [scenarioIndex, setScenarioIndex] = useState('')
  const [values, setValues] = useState<Values>({})
  const peers = allWorkbooks.filter((candidate) => candidate.profile_id === workbook.profile_id)
  const selectedResult = results?.find((result) => result.model_name === workbook.model_name)
  const scenarios = [
    ...new Map(
      workbook.records.map((record) => [
        `${record.input_length}:${record.output_length}:${record.cache_percentage}`,
        record,
      ]),
    ).values(),
  ]

  function invalidate() {
    setResults(null)
    setError(null)
  }

  async function submit() {
    const scenario = scenarioIndex === '' ? undefined : scenarios[Number(scenarioIndex)]
    const invalid = invalidField(values)
    if (invalid) {
      setError(
        `${invalid.label} must be a number${invalid.minimum > 0 ? ' above zero' : ' of zero or more'}.`,
      )
      return
    }
    const targets: WorkloadTargets = {
      ...(scenario && {
        input_tokens: scenario.input_length,
        output_tokens: scenario.output_length,
        cache_fraction: scenario.cache_percentage,
      }),
      min_throughput_tps: parse(values, 'throughput'),
      min_generation_speed_tps_per_user: parse(values, 'generation'),
      max_ttft_ms: parse(values, 'ttft'),
      min_context_window_tokens: parse(values, 'context'),
      max_cost_usd_per_million_tokens: parse(values, 'cost'),
    }
    if (
      !Object.entries(targets).some(
        ([name, value]) =>
          !['input_tokens', 'output_tokens', 'cache_fraction'].includes(name) &&
          value !== undefined,
      )
    ) {
      setError('Enter at least one target to make a customer decision.')
      return
    }
    if (peers.length > 1 && !scenario) {
      setError('Choose a projected workload to compare models against the same scenario.')
      return
    }
    rememberFocus()
    setLoading(true)
    setError(null)
    setResults(null)
    try {
      const assumptions = {
        context_window_tokens: parse(values, 'supportedContext'),
        hardware_cost_usd_per_box_hour: parse(values, 'boxPrice'),
      }
      setResults(
        await Promise.all(
          peers.map((candidate) => evaluateDecision(candidate, targets, assumptions)),
        ),
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The decision could not be evaluated.')
    } finally {
      setLoading(false)
    }
  }

  function numberField(field: (typeof limitFields)[number]) {
    return (
      <TextInput
        key={field.name}
        label={field.label}
        description={field.description}
        htmlName={field.name}
        inputMode="decimal"
        autoComplete="off"
        placeholder={field.placeholder}
        value={values[field.name] ?? ''}
        onChange={(value) => {
          setValues((current) => ({ ...current, [field.name]: value }))
          invalidate()
        }}
        width="100%"
      />
    )
  }

  return (
    <VStack as="section" gap={6} aria-labelledby="workload-title">
      <SectionHeader
        id="workload-title"
        title="Will it work for your customers?"
        description="Set the limits that matter. Each model in this profile is checked against the same workload and assumptions."
        meta="Blank fields stay unchecked"
      />
      <Card padding={6}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <VStack gap={6}>
            <fieldset className="plain-fieldset" disabled={loading}>
              <VisuallyHidden as="legend">
                Customer workload, limits, and assumptions
              </VisuallyHidden>
              <VStack gap={6}>
                <FormGroup
                  title="Workload"
                  description={
                    peers.length > 1
                      ? 'Pick one projected scenario so every model is checked against the same workload.'
                      : 'Pick a workbook scenario, or look for a fit among any projected configuration.'
                  }
                >
                  <SelectField
                    id="scenario"
                    name="scenario"
                    label="Projected workload"
                    value={scenarioIndex}
                    onChange={(event) => {
                      setScenarioIndex(event.target.value)
                      invalidate()
                    }}
                  >
                    <option value="">
                      {peers.length > 1 ? 'Choose a workload' : 'Any projected workload'}
                    </option>
                    {scenarios.map((scenario, index) => (
                      <option
                        value={index}
                        key={`${scenario.input_length}-${scenario.output_length}-${scenario.cache_percentage}`}
                      >
                        {quantity.format(scenario.input_length)} input ·{' '}
                        {quantity.format(scenario.output_length)} output ·{' '}
                        {quantity.format(scenario.cache_percentage * 100)}% cached
                      </option>
                    ))}
                  </SelectField>
                </FormGroup>
                <Divider />
                <FormGroup
                  title="Limits"
                  description="Enter only the requirements you need to check."
                >
                  {limitFields.map(numberField)}
                </FormGroup>
                <Divider />
                <FormGroup
                  title="Known facts"
                  description="Supplied assumptions, not facts established by the workbook."
                >
                  {factFields.map(numberField)}
                </FormGroup>
              </VStack>
            </fieldset>
            <Divider />
            <HStack gap={4} align="center" wrap="wrap">
              <Button
                type="submit"
                variant="primary"
                label="Check customer fit"
                isLoading={loading}
              />
              <Text type="supporting" color="secondary">
                Results use workbook projections, not production measurements.
              </Text>
            </HStack>
          </VStack>
        </form>
      </Card>

      {error && <Banner status="error" role="alert" title={error} />}
      <VisuallyHidden role="status" aria-live="polite">
        {loading
          ? 'Checking your limits against the decision API'
          : results
            ? `${results.length} customer decisions ready`
            : ''}
      </VisuallyHidden>

      {results && results.length > 1 && (
        <VStack gap={3}>
          <VStack gap={1}>
            <Heading level={3}>Customer fit across models</Heading>
            <Text color="secondary" as="p">
              The same scenario, limits and supplied assumptions were checked for every model in
              profile {workbook.profile_id}. A missing projected row stays “needs data.”
            </Text>
          </VStack>
          <DataTable label="Customer decision comparison">
            <TableHeader>
              <TableRow isHeaderRow>
                <TableHeaderCell scope="col">Model</TableHeaderCell>
                <TableHeaderCell scope="col">Decision</TableHeaderCell>
                <TableHeaderCell scope="col">Configuration</TableHeaderCell>
                <TableHeaderCell scope="col">Unmet checks</TableHeaderCell>
                <TableHeaderCell scope="col">Unknown checks</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((result) => (
                <TableRow key={`${result.model_name}-${result.profile_id}`}>
                  <TableHeaderCell scope="row">{result.model_name}</TableHeaderCell>
                  <TableCell>
                    <Badge
                      label={statusPresentation[result.status].badge}
                      variant={statusPresentation[result.status].variant}
                    />
                  </TableCell>
                  <TableCell>
                    {result.selected_record
                      ? `Batch ${result.selected_record.batch_size}`
                      : 'No matching row'}
                  </TableCell>
                  <TableCell>
                    {result.unmet_constraints.map((name) => metricNames[name]).join(', ') || 'None'}
                  </TableCell>
                  <TableCell>
                    {result.unknown_constraints.map((name) => metricNames[name]).join(', ') ||
                      'None'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
        </VStack>
      )}
      {selectedResult && <DecisionResult result={selectedResult} />}
    </VStack>
  )
}
