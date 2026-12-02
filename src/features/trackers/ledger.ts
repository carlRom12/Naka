import type { Activity } from './model'

function csvCell(value: string | number | undefined) {
  const text = String(value ?? '')
  const safe = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function exportLedger(activity: Activity[], suffix: string) {
  const header = ['Completed on', 'Tracker', 'Category', 'Actual amount (PHP)', 'Settlement method', 'Handler', 'Reference', 'Notes', 'Recorded at']
  const rows = activity.map(row => [row.date, row.name, row.category, row.amount, row.method, row.handler, row.receipt, row.notes, row.recordedAt])
  const csv = '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `naka-history-${suffix}.csv`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

