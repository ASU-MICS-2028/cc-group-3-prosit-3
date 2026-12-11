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

## Layout

```
src/
  config.ts          settings and numbers shared with the backend (each says where it comes from)
  api/               types, contract checks, HTTP, the saved copy, sample data, loadSnapshot()
  lib/               small helpers: time, neighbourhood names
  hooks/             useSnapshot (load + refresh), useNeighbourhood, useNow
  components/        Dial, DrainGauge, AlertCard, StatusBar, …
  screens/           HomeScreen, AlertsScreen
  styles/app.css     app layout only; colours and components come from ../design
  test/fixtures.ts   shared test data and fake fetch / storage
```

Tests sit next to the code they test (`*.test.ts`). The contract test reads `contracts/examples/` directly, so a contract change that breaks the app fails here.

## Not yet

- Reporting an issue (#34), questioning an alert (#41), languages (#43).
- "Use my location": you pick a neighbourhood instead.
- Hosting: the build is static files; where they go is Eugene's call.
- Not tested on a real low-end phone.
