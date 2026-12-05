# Plan: Citizen issue reporting in the mobile app

- **Issue:** #34
- **Owner:** Perfect (`PeaElorm`)
- **Milestone:** Lab 13
- **Status:** in progress

## Goal
Let residents report problems (flooding, waste, air, other) from the citizen app, even with no signal, and give them the report id so they can ask AMA to delete it later (#40).

## What gets built
- A **Report** screen in `mobile/` (third button in the bottom nav):
  - category (flooding, waste, air, other), description (up to 1,000 characters, counter shown), location;
  - **location**: "Use my location" asks the phone only when tapped, for this one report. If the resident says no or the phone can't tell, they can send their chosen neighbourhood's approximate centre instead. The screen says which one will be sent. Nothing else is sent: no name, phone number or location history (#40).
  - checks before sending, with plain error messages next to the field.
- **Outbox**: every report is saved on the phone first, then sent with `POST /reports` (`contracts/api.openapi.yaml`, `CitizenReport`).
  - No signal or server down: it waits and is sent automatically when the phone is back online, when the app opens, or with "Send now".
  - Refused by the server (400): kept, marked "Not accepted", with the server's reason, and not retried.
  - Sent: shows "Sent", the report id (201 response) and the time.
- **My reports** list on the same screen: waiting, sent (with id) and not accepted.
- Unit tests for the report check, the outbox and sending (offline, 400, 503, success). The contract test checks the app's report against `CitizenReport`.

## Depends on
- #2 (contract, done), #24 (app shell, in review as PR #90; this branch builds on it), #31 (`POST /reports`, done), #40 (privacy note, done).

## Done when
- A resident can send a report with category, description and location to `POST /reports`, and sees its id.
- A report made offline is kept and sent later without the resident doing anything.
- A refused report says why and isn't retried forever.
- Tested against the real API: sent, offline then sent, and refused.

## Evidence to capture
- `evidence/lab13/34-*.txt`: test output, and a live run against the API in Docker (sent, offline queue then sent, refused), with the stored row from `citizen_reports`. Text only.

## Not doing
- **Photos.** The contract only accepts a `photo_url`, and there is no upload endpoint, so the app has nowhere to put a photo. Needs a contract change plus storage (S3) and a privacy check on faces and number plates (#40). Proposed as a follow-up issue; the issue's "optional photo" is not met by this PR.
- **Map picker**: needs map tiles, too heavy for low-end phones and slow networks for now.
- **Duplicate protection**: if the server stores a report but the answer is lost, a retry sends it twice. The contract has no field for a client id (`additionalProperties: false`). Noted for the contract owner.
- Sign-in and rate limiting on `POST /reports`: API side, before AWS (#35).
- Real low-end phone test: needs a person.
