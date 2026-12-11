---
issue: 43
title: Inclusion check, and fixes for opening offline and a small touch target
date: 2026-12-05
pr: "(this PR)"
in_charge: Perfect Elorm Avugla
reviewed_by: (whoever approves this PR)
---

## What changed

- `docs/43-inclusion-check.md`: what was measured, who is left out (no smartphone, English only, reading, shared phones), where the sensors are missing, and recommendations.
- `evidence/lab13/43-audit.mjs` and `43-audit.txt`: a rerunnable audit of the built app, before and after.
- **Fix:** opened offline after only one visit, the app was a blank screen. `mobile/public/sw.js` now saves the page's scripts and styles on that first visit; `mobile/src/serviceWorker.test.ts` covers it.
- **Fix:** at 200% text the round icon button shrank below the 44 px touch target (`design/components.css`, `.icon-btn { flex: none }`).

## Why

#43: benefits should reach people with cheap phones, weak signal, other languages and in informal settlements, and gaps should be stated.

## How to check
```bash
cd mobile && npm install && npm run check && VITE_API_URL= npm run build && cd ..
mkdir -p /tmp/audit && (cd /tmp/audit && npm init -y >/dev/null && npm i puppeteer-core@23)
PUPPETEER_DIR=/tmp/audit node evidence/lab13/43-audit.mjs mobile/dist    # needs Google Chrome
```
"after 1 visit(s)" must say "app opens".

## AI use
- **Tool:** Claude Code
- **What it did:** wrote the audit script, ran it, found the two faults (the offline one was in code it had written for #24), fixed them with a test, searched for and checked the two outside sources, and drafted the inclusion note including its recommendations.
- **Prompts / session summary:** asked to continue with my remaining tasks.
- **What the person checked or changed:** Perfect said they checked everything in this change before approval (told to Claude in the session on 11 Dec 2026). No specific changes were reported.

## Decisions made
- none

## Not done
- Emulation only: no real low-end phone, mobile network, screen reader, resident or community group.
- No translations, SMS warnings or new sensors; recommended in the note.
- No "delete from this phone" button for reports and flags yet.
- The "before"/"after" figures include #34 and #41, which are still in review; this branch alone has no Report screen.
