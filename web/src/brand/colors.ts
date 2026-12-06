/**
 * JS mirror of src/styles/brand.css for places CSS variables can't reach
 * (canvas, SVG gradients, charts). Keep the two files in sync.
 */
export const brand = {
  ink: '#242424',
  inkStrong: '#0a0a0b',
  inkMuted: '#666666',
  inkSubtle: '#8c8c8c',
  inkFaint: '#b4b4b4',
  canvas: '#ffffff',
  surface: '#f4f4f4',
  surface2: '#ececec',
  surfaceApp: '#f9f9f9',
  night: '#111111',
  line: 'rgba(36,36,36,0.08)',
  lineStrong: '#e5e7eb',
  status: {
    verified: { fg: '#16a34a', bg: '#dcfce7', label: 'Verified' },
    likely: { fg: '#2563eb', bg: '#dbeafe', label: 'Likely' },
    risky: { fg: '#d97706', bg: '#fef3c7', label: 'Catch-all' },
    unknown: { fg: '#737373', bg: '#f0f0f0', label: 'Unknown' },
    invalid: { fg: '#dc2626', bg: '#fee2e2', label: 'Invalid' },
  },
} as const

export type EmailStatus = keyof typeof brand.status
