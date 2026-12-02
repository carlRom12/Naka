# NAKA · Naka na ba?

NAKA is a mobile-first, local-first household tracker for recurring bills, supplies, and everyday responsibilities.

## Local development

Use Node.js 22.12 or newer. Run these commands from the project root.

```sh
npm ci
npm run dev
```

## Verification

```sh
npm test
npm run build
npm run verify:release
npx playwright install chromium --only-shell
npm run test:e2e
```

Playwright serves the production build and checks it at desktop and mobile viewport sizes. Build before running the browser tests.

For manual PWA testing, run `npm run build` followed by `npm run preview`. Open the preview online once so Chromium can activate the service worker and cache the shell. The worker is enabled for production builds and requires HTTPS or localhost.

For hosting setup, device checks, and the real-user trial, see [the pilot release checklist](docs/release-and-trial.md).

## Architecture

- `src/main.tsx` mounts React and the browser router. `src/app/App.tsx` owns the shell and route definitions.
- `src/styles.css` defines shared Tailwind design tokens and responsive navigation styles.
- Vitest and Testing Library cover route behavior. Playwright exercises the production prototype in Chromium at mobile and desktop sizes.
- `src/demo/data.ts` provides optional sample records. The household starts empty, and Settings can add examples without replacing existing data.
- `src/lib/database/database.ts` stores trackers and history in IndexedDB through Dexie. Changes to a tracker and its history share a transaction, including completion and undo. Schema v2 normalizes missing archive flags and adds history indexes. Phase 2's in-memory sessions had no on-disk data to migrate.
- `src/lib/date/calendar.ts` handles Asia/Manila calendar dates. Completion records store a separate UTC timestamp and the original scheduled date.
- `src/features/trackers/model.ts` owns schedules and tracker transitions. Monthly and yearly recurrences keep their original anchor through shorter months. A fixed-date checkoff advances one occurrence even when several are past due. A cycle advances from the recorded completion date.
- Undo applies to the latest checkoff per tracker and restores its prior schedule. An explicit schedule edit clears the undo action for that tracker while preserving history. Archived trackers can be restored from Settings.
- Settings exports JSON backup v2 and accepts v1 and v2. Imports validate records and reconcile completions with their tracker schedules in one transaction. Existing editable tracker fields and history are retained. Older history without an occurrence snapshot uses the tracker and scheduled calendar date as evidence. Ambiguous completions are reported as conflicts. Backups include notes, amounts, account details, and snoozes.
- Snooze stores a separate timestamp and surfaces an in-app reminder when it expires. It leaves the due date and countdown intact. Completion sharing uses the Web Share API where available, then offers clipboard or manual copy. Shared text uses only the completion name, actual amount when supplied, and date.
- The optional payday forecast is a browser-local preference in IndexedDB schema v3. It estimates overdue trackers and their next due dates through a single chosen payday. It does not change tracker schedules. The preference is outside household backups.
- The service worker precaches the production shell, including routes and local assets. Trackers and history stay in IndexedDB while offline.
- Household profiles, start of week, savings progress, the optional 15th/30th payday cycle, and reminder preferences are stored on this device. Profiles have no account or cross-device sync. Household preferences stay outside tracker backups.
- Per-tracker reminders use the lead time in Settings. The optional daily digest can post a device notification with browser permission while the app is active. Auto-tabi records an amount already set aside. NAKA never moves money.
- History exports the current month as CSV and prints the displayed ledger through the browser's PDF option.
