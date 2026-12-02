import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { TrackerForm } from './AddTracker'
import type { TrackerDraft } from '../features/trackers/model'

afterEach(cleanup)

it('requires a name and fills a monthly schedule with a quick preset', () => {
  const save = vi.fn()
  render(<MemoryRouter><TrackerForm today="2026-04-04" saving={false} onSave={save} /></MemoryRouter>)
  const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' })
  fireEvent.click(screen.getByRole('button', { name: 'I-save ang Tracker' }))
  expect(screen.getByRole('alert').textContent).toBe('Enter a tracker name.')
  expect(document.activeElement).toBe(name)
  fireEvent.click(screen.getByRole('button', { name: 'Kuryente (Meralco)' }))
  expect(name.value).toBe('Meralco')
  expect(screen.getByLabelText<HTMLInputElement>('Repeats').value).toBe('monthly')
  expect(document.activeElement).toBe(screen.getByLabelText('Next due date'))
  expect(save).not.toHaveBeenCalled()
})

it('retains unsaved dates and intervals when switching between tracking modes', () => {
  const save = vi.fn<(draft: TrackerDraft) => void>()
  render(<MemoryRouter><TrackerForm today="2026-04-04" saving={false} onSave={save} /></MemoryRouter>)
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Household bill' } })
  fireEvent.change(screen.getByLabelText('Next due date'), { target: { value: '2026-04-30' } })
  fireEvent.change(screen.getByLabelText('Repeats'), { target: { value: 'custom' } })
  fireEvent.change(screen.getByLabelText('Repeat every (days)'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('radio', { name: /From last done/ }))
  fireEvent.change(screen.getByLabelText('Last done', { exact: true }), { target: { value: '2026-04-03' } })
  fireEvent.change(screen.getByLabelText('Expected interval (days)'), { target: { value: '30' } })
  fireEvent.click(screen.getByRole('radio', { name: /Fixed date/ }))
  expect(screen.getByLabelText<HTMLInputElement>('Next due date').value).toBe('2026-04-30')
  expect(screen.getByLabelText<HTMLInputElement>('Repeat every (days)').value).toBe('20')
  fireEvent.click(screen.getByRole('radio', { name: /From last done/ }))
  expect(screen.getByLabelText<HTMLInputElement>('Last done', { exact: true }).value).toBe('2026-04-03')
  expect(screen.getByLabelText<HTMLInputElement>('Expected interval (days)').value).toBe('30')
  fireEvent.click(screen.getByRole('button', { name: 'I-save ang Tracker' }))
  expect(save).toHaveBeenCalledTimes(1)
  expect(save.mock.calls[0][0].schedule).toEqual({ mode: 'cycle', lastDone: '2026-04-03', interval: 30 })
})
