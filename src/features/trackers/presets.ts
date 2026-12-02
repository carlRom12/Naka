import type { Category, TrackerDraft } from './model'

export type Preset = { name: string; category: Category; mode: TrackerDraft['schedule']['mode'] }

export const presets: Preset[] = [
  { name: 'Meralco', category: 'Bills', mode: 'fixed' },
  { name: 'Internet', category: 'Bills', mode: 'fixed' },
  { name: 'Rent', category: 'Bills', mode: 'fixed' },
  { name: 'Water bill', category: 'Bills', mode: 'fixed' },
  { name: 'LPG', category: 'Household', mode: 'cycle' },
  { name: 'Rice', category: 'Household', mode: 'cycle' },
  { name: 'Drinking water', category: 'Household', mode: 'cycle' },
  { name: 'Groceries', category: 'Household', mode: 'cycle' },
  { name: 'Medicines', category: 'Personal', mode: 'cycle' },
  { name: 'Laundry', category: 'Personal', mode: 'cycle' },
  { name: 'Aircon cleaning', category: 'Maintenance', mode: 'cycle' },
  { name: 'Motorcycle maintenance', category: 'Maintenance', mode: 'cycle' },
  { name: 'SSS', category: 'Government and renewals', mode: 'fixed' },
  { name: 'Pag-IBIG', category: 'Government and renewals', mode: 'fixed' },
  { name: 'PhilHealth', category: 'Government and renewals', mode: 'fixed' },
  { name: 'Motorcycle registration', category: 'Government and renewals', mode: 'fixed' },
]

