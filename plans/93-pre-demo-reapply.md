# Plan: Pre-demo re-apply, apply evidence and SNS email alert test

- **Issue:** #93
- **Owner:** Eugene (`eugene-sew`)
- **Status:** done

## Goal
Close the two evidence gaps left in #79 and #86 on the stack the demo runs on.

## What gets built
- Nothing new. A targeted re-apply of the API with the forecast model (10 Dec), a rolling redeploy from main (10 Dec), and the alarm test (11 Dec).

## Depends on
- #91, #92 (done)

## Done when
- The apply and live checks are evidence files.
- The database was stopped, the error-rate alarm fired and emailed, and the alarm history and email are committed.

## Evidence to capture
- `evidence/lab14/93-apply.txt`, `93-live-checks.txt`, `93-sns-test.sh`, `93-sns-test.txt`, and the email screenshot.

## Not doing
- Tuning the alarm for low traffic (see the change file, "Not done").
