import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppErrorBoundary } from './AppErrorBoundary'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('offers a plain-language recovery screen when the app fails to render', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  function FailingScreen(): never { throw new Error('private test detail') }
  render(<AppErrorBoundary><FailingScreen /></AppErrorBoundary>)
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'NAKA couldn’t open this screen' }))
  expect(screen.getByRole('button', { name: 'Reload NAKA' })).toBeTruthy()
  expect(screen.queryByText('private test detail')).toBeNull()
})

it('renders the normal app when there is no error', () => {
  render(<AppErrorBoundary><p>Household ready</p></AppErrorBoundary>)
  expect(screen.getByText('Household ready')).toBeTruthy()
})

