# Plan: GET /reports for officials

- **Issue:** #135
- **Owner:** Joseph (`josetseph`)
- **Status:** done

## Goal
Fix human test problem 5 (`evidence/lab14/48-human-test.md`): reports residents send can't be seen anywhere on the dashboard, because no endpoint returns them. Officials need to read them; nobody else should.

## What gets built
- Admin-only `GET /reports` in `contracts/api.openapi.yaml` and `api/app.py`, newest first.
- `docs/privacy.md` and `api/README.md` say who can read reports now.

## Depends on
- The admin token (decision 81), already on AWS (#96).

## Done when
- `GET /reports` is 401 with no token or a wrong one, checked before the database is touched.
- With the token it lists reports newest first, shaped like `CitizenReportRecord`.

## Evidence to capture
- `api/tests/test_app.py` (`ReportsReadTest`).

## Not doing
- Paging, the same as `GET /alert-flags`.
- The dashboard table (#136) and the AWS redeploy (Eugene).
