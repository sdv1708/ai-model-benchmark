import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

// Direction: a test bench and its spec sheet. Exact, sober, accountable.
// Surfaces stay neutral graphite from the base theme. The cobalt accent marks
// the primary action, the selection and links. Status color is reserved for
// the verdict and the check readouts.
export const benchTheme = defineTheme({
  name: 'bench',
  extends: neutralTheme,
  typography: {
    body: {
      family: 'Inter Variable',
      fallbacks:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    },
    heading: {
      family: 'Inter Variable',
      fallbacks:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    },
    code: {
      family: 'Geist Mono Variable',
      fallbacks: 'ui-monospace, "SF Mono", Monaco, Consolas, "Liberation Mono", monospace',
    },
  },
  tokens: {
    // Hierarchy comes from size and color, so every heading level is medium.
    '--text-heading-1-weight': 'var(--font-weight-medium)',
    '--text-heading-2-weight': 'var(--font-weight-medium)',
    '--text-heading-3-weight': 'var(--font-weight-medium)',
    '--text-heading-4-weight': 'var(--font-weight-medium)',
    '--text-heading-5-weight': 'var(--font-weight-medium)',
    '--text-heading-6-weight': 'var(--font-weight-medium)',
    '--color-text-primary': ['#171717', '#ededed'],
    '--color-accent': ['#2447c4', '#93abff'],
    '--color-text-accent': ['#2447c4', '#a9bcff'],
    '--color-icon-accent': ['#2447c4', '#a9bcff'],
    '--color-on-accent': ['#ffffff', '#0b1530'],
    '--color-accent-muted': ['#2447c414', '#93abff1f'],
    // Quieter status fills, so a banner or badge reads as a note, not an alarm.
    '--color-error-muted': ['#fdeceb', '#ff98903d'],
    '--color-warning-muted': ['#fbf3dc', '#e2b6233d'],
    '--color-success-muted': ['#e7f4e7', '#90ca903d'],
    '--color-info-muted': ['#e9f1fe', '#88bcff3d'],
  },
})
