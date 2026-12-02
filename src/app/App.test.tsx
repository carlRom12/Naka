import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { NakaDatabase } from '../lib/database/database'
import { manilaToday } from '../lib/date/calendar'

let database: NakaDatabase
let sequence = 0
afterEach(async () => {
  cleanup()
  await database.delete()
})
Object.defineProperty(window, 'scrollTo', { value: () => {}, configurable: true })

function renderRoute(path = '/') {
  database = new NakaDatabase(`naka-component-${++sequence}`)
  render(<MemoryRouter initialEntries={[path]}><App db={database} /></MemoryRouter>)
}

describe('NAKA shell', () => {
  it('opens an empty household and lets users navigate to every primary screen', async () => {
    renderRoute()
    expect(await screen.findByRole('heading', { name: 'Ngayon' })).toBeTruthy()
    expect(screen.getByText('Your home starts here')).toBeTruthy()

    for (const title of ['Timeline', 'History', 'Settings', 'Ngayon']) {
      const link = within(screen.getByRole('navigation')).getByRole('link', { name: title })
      fireEvent.click(link)
      expect(screen.getByRole('heading', { name: title === 'History' ? 'Kasaysayan' : title === 'Settings' ? 'Mga Setting' : title })).toBeTruthy()
      expect(link.getAttribute('aria-current')).toBe('page')
    }
    fireEvent.click(screen.getByRole('link', { name: 'Magdagdag' }))
    expect(screen.getByRole('heading', { name: 'Magdagdag ng Tracker' })).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('offers a route home from an unknown URL', async () => {
    renderRoute('/unknown')
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Back to Ngayon' }))
    expect(screen.getByRole('heading', { name: 'Ngayon' })).toBeTruthy()
  })

  it('distinguishes a failed read after commit from a failed save', async () => {
    renderRoute('/add')
    await screen.findByRole('heading', { name: 'Magdagdag ng Tracker' })
    const update = database.update.bind(database)
    const read = vi.spyOn(database, 'read')
    vi.spyOn(database, 'update').mockImplementationOnce(apply => update(apply).then(committed => {
      read.mockRejectedValue(new Error('Read unavailable'))
      return committed
    }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Local utilities' } })
    fireEvent.change(screen.getByLabelText('Next due date'), { target: { value: manilaToday() } })
    fireEvent.click(screen.getByRole('button', { name: 'I-save ang Tracker' }))
    await screen.findByRole('heading', { name: 'Couldn’t open your household' })
    expect(screen.queryByText(/couldn’t save the tracker/i)).toBeNull()
    expect(await database.trackers.count()).toBe(1)
    read.mockRestore()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    fireEvent.click(await screen.findByRole('link', { name: 'View tracker' }))
    expect(await screen.findByRole('heading', { name: 'Local utilities' })).toBeTruthy()
  })
})
