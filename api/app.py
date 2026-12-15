"""SmartCity Accra REST API (contracts/api.openapi.yaml): what the web dashboard and the mobile app call.

Run:   DATABASE_URL=postgresql://smartcity:<password>@localhost:5432/smartcity python3 api/app.py
Env:   PORT (8000); ADMIN_TOKEN (needed for PUT /settings/season, GET /alert-flags and GET /reports; without it all three are refused)
Reads the tables the bridge writes and their hourly rollups (db/schema.sql, #22) and creates its own
(api/schema.sql). Standard library HTTP server plus psycopg; no framework.
"""
import hmac
import json
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import jsonschema
import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "ml"))
import pm25  # noqa: E402  the PM2.5 model's features, shared with training (#104)

API = yaml.safe_load((ROOT / "contracts" / "api.openapi.yaml").read_text())
SCHEMAS = API["components"]["schemas"]
REPORT = jsonschema.Draft202012Validator(SCHEMAS["CitizenReport"], format_checker=jsonschema.FormatChecker())
SEASON = jsonschema.Draft202012Validator(SCHEMAS["SeasonUpdate"])
FLAG = jsonschema.Draft202012Validator(SCHEMAS["AlertFlag"])
# contracts/storage.md: one table per domain, value column named after the metric
DOMAINS = {"air_quality": ("pm25", "ug/m3"), "waste": ("fill_pct", "%"), "flood": ("water_level_cm", "cm")}
PREFIX = {"aq": "air_quality", "wb": "waste", "fl": "flood"}
# The PM2.5 model (ml/, #30); None without ml/models or scikit-learn, and then the naive baseline answers.
FORECASTER = pm25.Forecaster.load()
NAIVE_VERSION = "naive-seasonal-24h"
MAX_BODY = 10_000
OPEN_DATA_PAGE = (Path(__file__).parent / "open-data.html").read_bytes()


class HttpError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def iso(t):
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def when(q, name, default=None):
    if name not in q:
        if default is None:
            raise HttpError(400, f"{name} is required")
        return default
    try:
        t = datetime.fromisoformat(q[name])
    except ValueError:
        raise HttpError(400, f"{name} must be an RFC 3339 date-time") from None
    return t if t.tzinfo else t.replace(tzinfo=timezone.utc)


def choice(q, name, options, default):
    v = q.get(name, default)
    if v not in options:
        raise HttpError(400, f"{name} must be one of {', '.join(map(str, options))}")
    return v


def domain_of(device_id):
    d = PREFIX.get(device_id.split("-")[0])
    if d is None:
        raise HttpError(404, f"no device {device_id}")
    return d


def reading(domain, row):
    """DB row -> contracts/sensor-reading.schema.json."""
    metric, unit = DOMAINS[domain]
    r = {"device_id": row["device_id"], "domain": domain, "metric": metric, "value": row["value"],
         "unit": unit, "ts": iso(row["ts"]), "seq": row["seq"], "source": row["source"]}
    if row["battery_pct"] is not None:
        r["battery_pct"] = row["battery_pct"]
    return r


def aggregate(domain, row):
    a = {"domain": domain, "neighbourhood": row["neighbourhood"], "hour": iso(row["hour"]),
         "avg": row["avg"], "min": row["min"], "max": row["max"], "count": row["count"]}
    if "device_id" in row:
        a["device_id"] = row["device_id"]
    return a


def forecast(hourly, horizon_h):
    """{hour: mean pm25} -> [(hour, pm25)] for the next horizon_h hours.
    Each hour repeats the same hour 1 or 2 days earlier; with no such history, the latest hourly mean."""
    last = max(hourly)
    out = []
    for i in range(1, horizon_h + 1):
        t = last + timedelta(hours=i)
        v = hourly.get(t - timedelta(days=1), hourly.get(t - timedelta(days=2), hourly[last]))
        out.append((t, round(v, 1)))
    return out


def check_body(body, validator):
    try:
        r = json.loads(body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise HttpError(400, "body must be JSON") from None
    errors = sorted(validator.iter_errors(r), key=str)
    if errors:
        raise HttpError(400, errors[0].message)
    return r


def check_report(body):
    return check_body(body, REPORT)


def as_uuid(value):
    """Alert ids are uuids. Returns the canonical form, or None for anything that can't be one."""
    try:
        return str(uuid.UUID(value))
    except (ValueError, TypeError, AttributeError):
        return None


def check_admin(authorization):
    """PUT /settings/season (#81), GET /alert-flags (#96) and GET /reports (#135) need `Authorization: Bearer <ADMIN_TOKEN>`.
    No token set = nobody is admin."""
    # ponytail: one shared admin token, not per-person sign-in; replace when the contract decides auth.
    token = os.environ.get("ADMIN_TOKEN")
    if not token or not hmac.compare_digest((authorization or "").encode(), f"Bearer {token}".encode()):
        raise HttpError(401, "admin token required")


# --- handlers: each takes (cur, query) and returns (status, body) -------------------------------------------

def latest(cur, q):
    domains = [choice(q, "domain", list(DOMAINS), None)] if "domain" in q else list(DOMAINS)
    out = []
    for d in domains:
        cur.execute(f"""SELECT DISTINCT ON (device_id) device_id, ts, seq, {DOMAINS[d][0]} AS value, battery_pct, source
                        FROM {d} WHERE %(n)s::text IS NULL OR neighbourhood = %(n)s
                        ORDER BY device_id, ts DESC""", {"n": q.get("neighbourhood")})
        out += [reading(d, r) for r in cur.fetchall()]
    return 200, out


def history(cur, q):
    device = q.get("device_id") or ""
    d = domain_of(device)
    args = {"dev": device, "from": when(q, "from"), "to": when(q, "to")}
    col = DOMAINS[d][0]
    if choice(q, "interval", ["raw", "1h"], "raw") == "raw":
        # ponytail: no paging; a device makes ~1,440 readings a day, so ask for days, not months.
        cur.execute(f"""SELECT device_id, ts, seq, {col} AS value, battery_pct, source FROM {d}
                        WHERE device_id = %(dev)s AND ts >= %(from)s AND ts < %(to)s ORDER BY ts""", args)
        return 200, [reading(d, r) for r in cur.fetchall()]
    cur.execute(f"""SELECT device_id, neighbourhood, hour, avg, min, max, count FROM {d}_hourly
                    WHERE device_id = %(dev)s AND hour >= %(from)s AND hour < %(to)s ORDER BY hour""", args)
    return 200, [aggregate(d, r) for r in cur.fetchall()]


def alerts(cur, q):
    cur.execute("""SELECT id::text, kind, domain, neighbourhood, device_id, opened_at, status, reason FROM alerts
                   WHERE status = %s ORDER BY opened_at DESC""", (choice(q, "status", ["open", "closed"], "open"),))
    out = []
    for r in cur.fetchall():
        r["opened_at"] = iso(r["opened_at"])
        out.append({k: v for k, v in r.items() if v is not None})
    return 200, out


def predict(cur, q):
    station = q.get("station") or ""
    if domain_of(station) != "air_quality":
        raise HttpError(400, "station must be an air-quality device (aq-...)")
    horizon = int(choice(q, "horizon_h", ["24", "48"], "24"))
    cur.execute("""SELECT hour, avg AS v FROM air_quality_hourly WHERE device_id = %(s)s
                   AND hour >= (SELECT max(hour) FROM air_quality_hourly WHERE device_id = %(s)s) - %(h)s * interval '1 hour'""",
                {"s": station, "h": pm25.HISTORY_H})
    hourly = {r["hour"]: r["v"] for r in cur.fetchall()}
    if not hourly:
        raise HttpError(404, f"no readings for {station}")
    # ponytail: trained on Madina only (aq-madina-001); other stations get the same model. Per-station models if they drift.
    if FORECASTER:
        points, version = FORECASTER.forecast(hourly, horizon), FORECASTER.version
    else:
        points, version = forecast(hourly, horizon), NAIVE_VERSION
    cur.executemany("INSERT INTO predictions (station, model_version, target_ts, pm25) VALUES (%s, %s, %s, %s)",
                    [(station, version, t, v) for t, v in points])
    return 200, {"station": station, "horizon_h": horizon, "model_version": version,
                 "points": [{"ts": iso(t), "pm25": v} for t, v in points]}


def report(cur, body):
    r = check_report(body)
    # ponytail: no sign-in or rate limit yet (auth is undecided in contracts/api); add both before #35 goes public.
    cur.execute("""INSERT INTO citizen_reports (category, description, lat, lon, photo_url)
                   VALUES (%(category)s, %(description)s, %(lat)s, %(lon)s, %(photo_url)s) RETURNING id::text""",
                {"photo_url": None, **r})
    return 201, {"id": cur.fetchone()["id"]}


def flag(cur, raw_id, body):
    """POST /alerts/{id}/flags (decision 41-alert-flags): a resident says an alert looks wrong. The alert is unchanged."""
    aid = as_uuid(raw_id)
    if aid is None:
        raise HttpError(404, f"no alert {raw_id}")
    f = check_body(body, FLAG)
    # ponytail: no sign-in or rate limit, like reports: one person can flag an alert many times (decision 41).
    cur.execute("""INSERT INTO alert_flags (alert_id, comment) SELECT id, %s FROM alerts WHERE id = %s
                   RETURNING id::text""", (f.get("comment"), aid))
    r = cur.fetchone()
    if r is None:
        raise HttpError(404, f"no alert {aid}")
    return 201, {"id": r["id"]}


def flags(cur, q):
    """GET /alert-flags (admin token, checked in do_GET): flags newest first, with the alert's kind and neighbourhood."""
    aid = q.get("alert_id")
    if aid is not None:
        aid = as_uuid(aid)
        if aid is None:
            return 200, []  # can't be an alert, so nothing is flagged on it
    # ponytail: no paging; add limit/before when flags number in the thousands.
    cur.execute("""SELECT f.id::text, f.alert_id::text, a.kind AS alert_kind, a.neighbourhood, f.comment, f.created_at
                   FROM alert_flags f JOIN alerts a ON a.id = f.alert_id
                   WHERE %(a)s::uuid IS NULL OR f.alert_id = %(a)s::uuid ORDER BY f.created_at DESC""", {"a": aid})
    out = []
    for r in cur.fetchall():
        r["created_at"] = iso(r["created_at"])
        out.append({k: v for k, v in r.items() if v is not None})
    return 200, out


def reports(cur, q):
    """GET /reports (admin token, checked in do_GET; #135): what residents sent, newest first, for AMA staff only."""
    # ponytail: no paging; add limit/before when reports number in the thousands, like flags.
    cur.execute("""SELECT id::text, category, description, lat, lon, photo_url, received_at
                   FROM citizen_reports ORDER BY received_at DESC""")
    out = []
    for r in cur.fetchall():
        r["received_at"] = iso(r["received_at"])
        out.append({k: v for k, v in r.items() if v is not None})
    return 200, out


def open_data(cur, q, domain):
    """The public figures, by the open data rule (decisions 42 and 108): completed hours, per neighbourhood only."""
    if domain not in DOMAINS:
        raise HttpError(404, f"no domain {domain}")
    args = {"from": when(q, "from", datetime.now(timezone.utc) - timedelta(days=7)),
            "to": when(q, "to", datetime.max.replace(tzinfo=timezone.utc))}
    # 1. Completed hours only. 2. Per device, drop hours with fewer than half its usual (median) readings per hour.
    # 3. Combine per neighbourhood, the average weighted by reading count. A device's source is its latest reading's:
    #    one index lookup per device on (device_id, ts).
    cur.execute(f"""WITH h AS (SELECT * FROM {domain}_hourly
                               WHERE hour >= %(from)s AND hour < least(%(to)s, date_trunc('hour', now()))),
                         dev AS (SELECT device_id, percentile_cont(0.5) WITHIN GROUP (ORDER BY count) AS usual,
                                        (SELECT source FROM {domain} r WHERE r.device_id = h.device_id
                                         ORDER BY ts DESC LIMIT 1) AS source
                                 FROM h GROUP BY device_id)
                    SELECT neighbourhood, hour, sum(avg * count) / sum(count) AS avg, min(min) AS min, max(max) AS max,
                           sum(count)::bigint AS count,
                           array_remove(array_agg(DISTINCT dev.source ORDER BY dev.source), NULL) AS sources
                    FROM h JOIN dev USING (device_id) WHERE h.count >= dev.usual / 2
                    GROUP BY neighbourhood, hour ORDER BY hour, neighbourhood""", args)
    return 200, [{"domain": domain, "neighbourhood": r["neighbourhood"], "hour": iso(r["hour"]), "avg": r["avg"],
                  "min": r["min"], "max": r["max"], "count": r["count"], "sources": r["sources"]} for r in cur.fetchall()]


def season(cur, q):
    cur.execute("SELECT value, updated_at FROM settings WHERE name = 'season'")
    r = cur.fetchone()
    return 200, {"season": r["value"], "updated_at": iso(r["updated_at"])} if r else {"season": "auto"}


def set_season(cur, body):
    s = check_body(body, SEASON)["season"]
    cur.execute("""INSERT INTO settings (name, value) VALUES ('season', %s)
                   ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
                   RETURNING value, updated_at""", (s,))
    r = cur.fetchone()
    return 200, {"season": r["value"], "updated_at": iso(r["updated_at"])}


GET = {"/readings/latest": latest, "/readings": history, "/alerts": alerts, "/predictions/pm25": predict,
       "/settings/season": season, "/alert-flags": flags, "/reports": reports}
# Residents can't read each other's flags (decision 41-alert-flags) or reports (docs/privacy.md).
ADMIN_GET = {"/alert-flags", "/reports"}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # the default puts the caller's IP address first; we don't keep it (docs/privacy.md)
        print(f"[{self.log_date_time_string()}] {fmt % args}", file=sys.stderr)

    def send(self, status, body, content_type="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        # ponytail: any origin may call; narrow to the dashboard's domain when it is deployed (#35).
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

    def run(self, fn):
        import psycopg
        from psycopg.rows import dict_row

        try:
            # ponytail: one connection per request; add psycopg_pool when the load test (#6) says so.
            with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=2, row_factory=dict_row) as conn:
                with conn.cursor() as cur:
                    self.send(*fn(cur))
        except HttpError as e:
            self.send(e.status, {"error": str(e)})
        except psycopg.OperationalError as e:
            print(f"db unavailable: {e}", file=sys.stderr)
            self.send(503, {"error": "database unavailable"})

    def do_GET(self):
        url = urlparse(self.path)
        q = {k: v[-1] for k, v in parse_qs(url.query).items()}
        if url.path in ADMIN_GET:
            try:
                check_admin(self.headers.get("Authorization"))  # before touching the DB
            except HttpError as e:
                return self.send(e.status, {"error": str(e)})
        if url.path in GET:
            self.run(lambda cur: GET[url.path](cur, q))
        elif url.path == "/open-data":  # the public page about the datasets (decision 108); no database needed
            self.send(200, OPEN_DATA_PAGE, "text/html; charset=utf-8")
        elif url.path.startswith("/open-data/"):
            self.run(lambda cur: open_data(cur, q, url.path.removeprefix("/open-data/")))
        else:
            self.send(404, {"error": "not found"})

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not 0 < n <= MAX_BODY:
            raise HttpError(400, f"body must be 1 to {MAX_BODY} bytes")
        return self.rfile.read(n)

    def do_POST(self):
        path = urlparse(self.path).path
        parts = path.split("/")  # "/alerts/<id>/flags" -> ["", "alerts", "<id>", "flags"]
        if path == "/reports":
            handle = report
        elif len(parts) == 4 and parts[1] == "alerts" and parts[3] == "flags":
            def handle(cur, body):
                return flag(cur, parts[2], body)
        else:
            return self.send(404, {"error": "not found"})
        try:
            body = self.body()
        except HttpError as e:
            return self.send(e.status, {"error": str(e)})
        self.run(lambda cur: handle(cur, body))

    def do_PUT(self):
        if urlparse(self.path).path != "/settings/season":
            return self.send(404, {"error": "not found"})
        try:
            check_admin(self.headers.get("Authorization"))  # before reading the body or touching the DB
            body = self.body()
        except HttpError as e:
            return self.send(e.status, {"error": str(e)})
        self.run(lambda cur: set_season(cur, body))

    def do_OPTIONS(self):  # CORS preflight for POST, PUT and the dashboard's Authorization header
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()


def main():
    import psycopg

    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        conn.execute((Path(__file__).parent / "schema.sql").read_text())
    port = int(os.environ.get("PORT", 8000))
    print(f"API on http://localhost:{port}, PM2.5 forecast: {FORECASTER.version if FORECASTER else NAIVE_VERSION}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
