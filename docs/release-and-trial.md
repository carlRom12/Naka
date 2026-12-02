# NAKA pilot release

## Build and deploy

Run from the project root with Node.js 22.12 or later.

```sh
npm ci
npm test
npm run build
npm run verify:release
npx playwright install chromium --only-shell
npm run test:e2e
```

Deploy the entire `dist/` directory as one release at the root of one HTTPS origin. Keep the origin stable so returning testers can reopen the same IndexedDB data.

Netlify is the reference host. For a connected repository, its build command and publish directory come from `netlify.toml`. A manual deploy can use the built `dist/` directory, which includes `_redirects` and `_headers`. The rewrite lets direct visits to routes such as `/timeline` and `/settings` load the app. The headers keep the service worker and entry files revalidatable and let hashed assets be cached long term. See [Netlify routing](https://docs.netlify.com/manage/routing/redirects/overview/) and [custom headers](https://docs.netlify.com/manage/routing/headers/).

Use `npm run preview` for local checks. The preview verifies the app and worker. Check hosting-specific routing and response headers on the HTTPS trial origin after deployment.

### Trial-origin checks

- Open `/`, `/timeline`, and `/settings` directly in a fresh profile. Check that the app shell loads and the browser console shows no application errors.
- Check that `/manifest.webmanifest` and `/sw.js` are served as files with appropriate content types and revalidation headers. Wait for the worker to control the page.
- Install or add NAKA to the home screen on Android Chrome and iPhone Safari. Open it from the icon. Record device, OS, browser, and whether it opened as a standalone app.
- With the app already loaded, turn on airplane mode. Close and reopen it, then add and complete a test tracker. Reopen again and check History. Return online and confirm the offline indicator disappears.
- Before switching an existing trial to a new build, export a test backup. Open the updated app from a tab that previously had it open, then verify trackers and history are still present. Keep the previous build available for rollback. A rollback must support the installed IndexedDB schema.

## Real-user testing checklist

Invite a small group representing solo users, household managers, and people who share a household. Ask them to start with fictional data or the built-in samples. Avoid collecting backup files, account references, or screenshots with private data. Use a separate browser profile for backup-restore exercises.

| Task | What to observe |
| --- | --- |
| Open NAKA for the first time | The empty state makes the first step clear. The tester can find Add without help. |
| Add a bill using a Philippine preset | The tester can change the name and enter their own date, recurrence, and amount. |
| Add a recurring supply and complete it | The expected date follows the cycle. One tap records completion and History reflects it. |
| Mark a month-end bill done, then undo | The tester can find the next due date and undo an accidental checkoff. Check February and the return to the original monthly anchor. |
| Snooze a reminder | The tester can tell when the reminder will return and can still find the original due date. |
| Find the next obligations | The tester can distinguish overdue, today, and upcoming items, and can browse Timeline. If they enable the optional payday forecast, check that they understand its date and estimates. |
| Edit and archive a tracker | The tester can find Edit and Archive, find archived items in Settings, and restore one. |
| Share a test completion | The preview matches what is shared. Try the native Messenger handoff where available and the clipboard path. Use a fictional title and a private test reference to check that the reference stays out of the message. |
| Back up and restore | Export JSON, import it in a fresh test profile, and repeat the import. Check that it restores the data once. |
| Reset samples | Cancel once, then confirm. Verify the sample trackers and their history disappear while a separately created tracker remains. |
| Navigate with accessibility tools | Check at a narrow width and enlarged text. Try keyboard-only navigation and a screen reader on a physical device where possible. |

Record task outcome, where help was needed, expected and actual behavior, device and browser, and reproducible steps. Before widening the trial, resolve any blocker that loses data, prevents offline completion after initial caching, exposes a private field in a share message, or blocks an essential task using the input method under test.

## Privacy and recovery

The app stores household data in the browser and has no login, cloud sync, or in-app analytics. The hosting provider may log ordinary web requests. JSON backups can include notes and account references in readable text. Keep them private.

Reset sample data in Settings to remove built-in trackers and their linked history. A full reset for a dedicated test profile is done through the browser’s site-data controls. Export first if the profile contains data you want to keep. A normal reload or the app’s recovery screen leaves stored records in place.

