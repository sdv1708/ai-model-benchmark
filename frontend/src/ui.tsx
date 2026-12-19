import { createContext, use, useId } from 'react'
import type { ChangeEvent, HTMLAttributes, ReactNode, Ref } from 'react'
import { Field } from '@astryxdesign/core/Field'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack } from '@astryxdesign/core/HStack'
import { Table } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { VStack } from '@astryxdesign/core/VStack'

export const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })
export const precise = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

/** Cache fractions arrive as 0–1 and are shown as percentages. */
export function percent(fraction: number) {
  return `${decimal.format(fraction * 100)}%`
}

/**
 * Astryx Table whose scroll container is a named, focusable region.
 * Keyboard users can scroll a wide table with the arrow keys on a phone.
 */
export function DataTable({
  label,
  density = 'balanced',
  children,
}: {
  label: string
  density?: 'compact' | 'balanced' | 'spacious'
  children: ReactNode
}) {
  return (
    <ScrollLabel value={`${label} scroll area`}>
      <Table aria-label={label} density={density} hasHover scrollWrapper={ScrollRegion}>
        {children}
      </Table>
    </ScrollLabel>
  )
}

// The scroll wrapper must be one stable component, so its name comes from context.
const ScrollLabel = createContext('Table scroll area')

function ScrollRegion({
  htmlProps,
  beforeTable,
  afterTable,
  children,
}: {
  htmlProps?: HTMLAttributes<HTMLDivElement> & { ref?: Ref<HTMLDivElement> }
  beforeTable?: ReactNode
  afterTable?: ReactNode
  children: ReactNode
}) {
  const label = use(ScrollLabel)
  const { ref, className, ...rest } = htmlProps ?? {}
  return (
    <div
      {...rest}
      ref={ref}
      className={['table-scroll', className].filter(Boolean).join(' ')}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      {beforeTable}
      {children}
      {afterTable}
    </div>
  )
}

/** A native <select> inside an Astryx Field, styled with theme tokens. */
export function SelectField({
  label,
  description,
  id,
  name,
  value,
  defaultValue,
  onChange,
  children,
}: {
  label: string
  description?: string
  id?: string
  name?: string
  value?: string | number
  defaultValue?: string | number
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void
  children: ReactNode
}) {
  const generated = useId()
  const inputID = id ?? `select-${generated}`
  const descriptionID = description ? `${inputID}-description` : undefined
  return (
    <Field
      label={label}
      inputID={inputID}
      description={description}
      descriptionID={descriptionID}
      width="100%"
    >
      <select
        id={inputID}
        name={name}
        className="native-select"
        value={value}
        defaultValue={defaultValue}
        onChange={onChange}
        aria-describedby={descriptionID}
      >
        {children}
      </select>
    </Field>
  )
}

/** Section title with its one-line purpose, and optional quiet meta on the end. */
export function SectionHeader({
  id,
  title,
  description,
  meta,
}: {
  id: string
  title: string
  description: ReactNode
  meta?: ReactNode
}) {
  return (
    <HStack gap={4} justify="between" align="end" wrap="wrap">
      <VStack gap={1} maxWidth="44rem">
        <Heading level={2} id={id}>
          {title}
        </Heading>
        <Text color="secondary" as="p">
          {description}
        </Text>
      </VStack>
      {meta && (
        <Text type="supporting" color="secondary" className="meta">
          {meta}
        </Text>
      )}
    </HStack>
  )
}
