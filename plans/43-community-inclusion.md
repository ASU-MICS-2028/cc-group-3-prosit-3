# Plan: Community: inclusion for informal settlements and low-end phones

- **Issue:** #43
- **Owner:** Perfect (`PeaElorm`)
- **Milestone:** Lab 13
- **Status:** in progress

## Goal
Community engagement: making sure benefits reach everyone.

## What gets built
- `evidence/lab13/43-audit.mjs`: a rerunnable audit of the built app (slow network and phone, offline, 320 px and 200% text, touch targets, language), with its output.
- `docs/43-inclusion-check.md`: what was measured, who is left out, where the sensors are missing, and recommendations.
- Fixes for faults the audit finds.

## Depends on
- #17 (done), #24 (done). The latest app (#34, #41) is audited from its branch.

## Done when
- Design and app checked against low-end phones, poor networks and languages, with the limits of emulation stated.
- Sensor placement considered for informal settlements, with gaps stated and sources for claims.
- Faults found are fixed or listed.

## Evidence to capture
- `evidence/lab13/43-audit.txt`: before and after.

## Not doing
- Translations (need fluent speakers and community choice).
- SMS or USSD warnings, new sensors.
- Real devices, residents or community meetings (need people).
