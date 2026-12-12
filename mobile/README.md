# Mobile app

- **Owner:** Perfect
- **Purpose:** Citizen app: live readings near you, flood warnings, issue reporting, seeing and questioning AI decisions.
- **Builds against:** [`contracts/`](../contracts/) (readings and alerts), styled with the design system in [`design/`](../design/) (#17).
- **Stack:** a PWA in React + TypeScript + Vite, the same as `web/` ([decision 24](../decisions/24-mobile-stack.md)).

## Run it

```bash
cd mobile
npm install
npm run dev                 # http://localhost:5173, sample data
```

For live data, start the API ([`api/README.md`](../api/README.md)) and point the app at it:

```bash
cp .env.example .env.local  # VITE_API_URL=http://localhost:8000
npm run dev
```

With `VITE_API_URL` empty the app shows built-in sample data and says "Sample data" on screen.

## Questioning an alert (#41)

Every alert has a **Why am I seeing this?** section: the rule in plain words (the same numbers as `api/alerts.py`, checked by a test), and that a computer raised it and no person has checked it yet. **This looks wrong** opens a small form (optional comment, up to 500 characters) and sends a flag with `POST /alerts/{id}/flags` ([decision 41-alert-flags](../decisions/41-alert-flags.md)).

- Flags use the same save-first outbox as reports, so one made with no signal waits and is sent later. An alert can be flagged once from a phone; after that the card shows _Waiting to send_, _Flag sent_ or _Not accepted_.
- A flag does not switch the alert off. Officials see it; people decide.
- **Until the API has that endpoint** (Joseph, see the contract PR) the server answers 404 and the app keeps the flag waiting with "The city server can't take flags yet", rather than calling it refused.

## Shortcuts

| Command                                   | What it does                                                                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev:sample`                      | The app with built-in sample data; no backend needed                                                                                |
| `npm run backend:up`                      | Start the local backend (broker, database, bridge, API, alerts); needs Docker/OrbStack and the one-time setup in `ingest/README.md` |
| `npm run backend:sim`                     | Start the simulated sensors                                                                                                         |
| `npm run dev:live`                        | The app against the local backend                                                                                                   |
| `npm run backend:status` / `backend:down` | See what's running / stop it all                                                                                                    |

## Check it

```bash
npm run check               # types, lint, formatting, unit tests
npm run build               # static files in dist/, ready for any web host
```

## What it does now (#24)

- Pick your neighbourhood (remembered on the phone; sent to the API only to ask for that neighbourhood's readings, and no exact location is ever read). See its PM2.5, drain level against the 60 cm warning line, bin fill, and any open alert there. Refreshes every 30 s.
- Alerts tab: every open alert in Accra, yours first, each with the plain-words reason from the API.
- When things go wrong it says so instead of showing a blank screen:

| What happens                                              | What the resident sees                                                                          |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Server unreachable, too slow (8 s) or database down (503) | "Offline", the problem in plain words, and the last readings saved on the phone with their time |
| Nothing saved yet                                         | The problem, and "No saved readings on this phone yet"                                          |
| A sensor quiet for over 10 min                            | "No reading for 2 h" next to its value                                                          |
| Items that don't match the contract                       | Left out, with "1 item from the server didn't look right"                                       |
| No sensor of a kind in the neighbourhood                  | "No drain sensor in Jamestown yet"                                                              |

- Installable to the home screen; `public/sw.js` saves the page and its scripts and styles on the first visit, so it opens without a network ([inclusion check](../docs/43-inclusion-check.md), #43).

## Reporting a problem (#34)

The **+** button opens the Report screen: what it's about (flooding, waste, air, something else), what you see (up to 1,000 characters), and where.

- **Where:** "Use my location" asks the phone only when tapped, for that one report (rounded to about 11 m). Or "Use <neighbourhood>" sends the neighbourhood's approximate centre. Only the category, description and that one location are sent (`CitizenReport` in the contract); no name, number or history.
- **Saved first, sent after:** every report goes into an outbox on the phone, then `POST /reports`. Waiting reports are sent when the phone comes back online, when the app opens, every minute while it's open, or with "Send now", from any screen.
- **My reports** shows each one as _Waiting to send_, _Sent_ (with the report number AMA needs to delete it, #40), or _Not accepted_ (with the server's reason; not retried).
- **No photos yet:** the API only accepts a photo link and has nowhere to upload one.

Live check against a running API: `bash evidence/lab13/34-live-run.sh` (sends, queues while the API is stopped, resends, and shows a refusal).

## Layout

```
src/
  config.ts          settings and numbers shared with the backend (each says where it comes from)
  api/               types, contract checks, HTTP, the saved copy, sample data, loadSnapshot()
  reports/           report checks, the outbox, sendReport()
  lib/               small helpers: time, neighbourhood names
  hooks/             useSnapshot (load + refresh), useNeighbourhood, useNow, useOutbox, useLocation
  components/        Dial, DrainGauge, AlertCard, StatusBar, …
  screens/           HomeScreen, AlertsScreen, ReportScreen
  styles/app.css     app layout only; colours and components come from ../design
  test/fixtures.ts   shared test data and fake fetch / storage
```

Tests sit next to the code they test (`*.test.ts`). The contract test reads `contracts/examples/` directly, so a contract change that breaks the app fails here.

## Not yet

- Questioning an alert (#41), languages (#43).
- Photos on reports (needs an upload endpoint in the API).
- Hosting: the build is static files; where they go is Eugene's call.
- Not tested on a real low-end phone.
