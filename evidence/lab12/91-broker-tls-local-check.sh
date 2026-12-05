#!/usr/bin/env bash
# #91 local verification: prove that the exact Mosquitto config transformation used by
# infra/aws/modules/ingest/main.tf (repo ingest/mosquitto/mosquitto.conf + AWS persistence +
# TLS listener on 8883 + WebSockets on 9001 + read-only dashboard ACL) boots cleanly and enforces
# TLS, auth, and read-only ACLs.
#
# Uses ephemeral certs in a temp dir (cleaned up on exit) and non-default host ports (18883/19001).
# Note: this proves broker config, TLS 8883, and WebSockets 9001 locally; final browser wss://
# verification behind the live AWS ALB + ACM certificate runs during the #93 pre-demo apply.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMPDIR="$(mktemp -d)"
NET="smartcity-91-check"
CONT="smartcity-mosquitto-91"

cleanup() {
  docker rm -f "$CONT" >/dev/null 2>&1 || true
  docker network rm "$NET" >/dev/null 2>&1 || true
  rm -rf "$TMPDIR"
}
trap cleanup EXIT

mkdir -p "$TMPDIR/config" "$TMPDIR/certs" "$TMPDIR/health" "$TMPDIR/data"
printf 'ok\n' > "$TMPDIR/health/index.html"

# 1. Generate ephemeral local CA + broker server cert (never committed)
openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
  -keyout "$TMPDIR/ca.key" -out "$TMPDIR/certs/ca.crt" \
  -subj "/CN=SmartCity-91-Test-CA" >/dev/null 2>&1

openssl req -newkey rsa:2048 -nodes \
  -keyout "$TMPDIR/certs/privkey.pem" -out "$TMPDIR/server.csr" \
  -subj "/CN=$CONT" >/dev/null 2>&1

cat > "$TMPDIR/san.ext" <<EOF
subjectAltName=DNS:$CONT,DNS:localhost,IP:127.0.0.1
extendedKeyUsage=serverAuth
EOF

openssl x509 -req -in "$TMPDIR/server.csr" \
  -CA "$TMPDIR/certs/ca.crt" -CAkey "$TMPDIR/ca.key" -CAcreateserial \
  -out "$TMPDIR/certs/fullchain.pem" -days 1 -extfile "$TMPDIR/san.ext" >/dev/null 2>&1

# 2. Apply the exact repo-config transformation from infra/aws/modules/ingest/main.tf
cp "$REPO_ROOT/ingest/mosquitto/mosquitto.conf" "$TMPDIR/config/mosquitto.conf"
python3 - "$TMPDIR/config/mosquitto.conf" <<'PY'
import sys
from pathlib import Path

p = Path(sys.argv[1])
text = p.read_text()
assert "protocol websockets" in text, "expected 'protocol websockets' in repo mosquitto.conf"
text = text.replace(
    "protocol websockets",
    "protocol websockets\nhttp_dir /mosquitto/health",
    1,
)
assert "persistence false" in text, "expected 'persistence false' in repo mosquitto.conf"
text = text.replace(
    "persistence false",
    "persistence true\npersistence_location /mosquitto/data/",
    1,
)
text += """
listener 8883 0.0.0.0
certfile /mosquitto/certs/fullchain.pem
keyfile /mosquitto/certs/privkey.pem
tls_version tlsv1.2
"""
p.write_text(text)
PY

# 3. Bootstrap bridge, read-only dashboard, and one test sensor credential + ACL
BRIDGE_PASS="test-bridge-$(openssl rand -hex 8)"
DASH_PASS="test-dash-$(openssl rand -hex 8)"
DEV_PASS="test-dev-$(openssl rand -hex 8)"

touch "$TMPDIR/config/passwd"
docker run --rm -v "$TMPDIR/config:/mosquitto/config" eclipse-mosquitto:2.0.20 sh -c "
  mosquitto_passwd -b /mosquitto/config/passwd bridge '$BRIDGE_PASS' &&
  mosquitto_passwd -b /mosquitto/config/passwd dashboard '$DASH_PASS' &&
  mosquitto_passwd -b /mosquitto/config/passwd fl-nima-001 '$DEV_PASS'
" >/dev/null 2>&1

cat > "$TMPDIR/config/acl" <<'ACL'
user bridge
topic read accra/#

user dashboard
topic read accra/#

user fl-nima-001
topic write accra/nima/flood/fl-nima-001
ACL

chmod 644 "$TMPDIR/certs/fullchain.pem" "$TMPDIR/certs/ca.crt"
chmod 600 "$TMPDIR/certs/privkey.pem" "$TMPDIR/config/passwd" "$TMPDIR/config/acl"

# 4. Boot Mosquitto on an isolated Docker network
docker network create "$NET" >/dev/null
docker run -d --name "$CONT" --network "$NET" \
  -p 127.0.0.1:18883:8883 \
  -p 127.0.0.1:19001:9001 \
  -v "$TMPDIR/config:/mosquitto/config" \
  -v "$TMPDIR/certs:/mosquitto/certs:ro" \
  -v "$TMPDIR/health:/mosquitto/health:ro" \
  -v "$TMPDIR/data:/mosquitto/data" \
  eclipse-mosquitto:2.0.20 >/dev/null

sleep 2

echo "=== 1. ALB HTTP health-check probe against Mosquitto WebSocket port (9001) ==="
HTTP_CODE=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:19001/ || true)
echo "GET http://127.0.0.1:19001/ -> HTTP $HTTP_CODE"

echo
echo "=== 2. TLS handshake check on port 8883 ==="
TLS_OUT=$(openssl s_client -connect 127.0.0.1:18883 -CAfile "$TMPDIR/certs/ca.crt" -servername "$CONT" </dev/null 2>/dev/null || true)
printf '%s\n' "$TLS_OUT" | grep -E "Protocol|Cipher|Verify return code"

echo
echo "=== 3. End-to-end TLS 8883 publish + WebSocket 9001 /mqtt dashboard read-only ACL check ==="
docker run --rm -i --network "$NET" \
  -v "$TMPDIR/certs/ca.crt:/certs/ca.crt:ro" \
  -e BROKER_HOST="$CONT" \
  -e BRIDGE_PASS="$BRIDGE_PASS" \
  -e DASH_PASS="$DASH_PASS" \
  -e DEV_PASS="$DEV_PASS" \
  smartcity:local python - <<'PY'
import os, ssl, sys, time
import paho.mqtt.client as mqtt

HOST = os.environ["BROKER_HOST"]
TOPIC = "accra/nima/flood/fl-nima-001"
V2 = mqtt.CallbackAPIVersion.VERSION2

def connect(cid, user, pw, port, ws=False, use_tls=False):
    c = mqtt.Client(V2, client_id=cid, transport="websockets" if ws else "tcp", protocol=mqtt.MQTTv5)
    c.username_pw_set(user, pw)
    if ws:
        c.ws_set_options(path="/mqtt")
    if use_tls:
        c.tls_set(ca_certs="/certs/ca.crt", tls_version=ssl.PROTOCOL_TLS_CLIENT)
    c.rc = None
    c.on_connect = lambda client, u, f, rc, p: setattr(client, "rc", str(rc))
    c.connect(HOST, port, keepalive=30)
    c.loop_start()
    for _ in range(50):
        if c.rc is not None:
            break
        time.sleep(0.1)
    return c

# 3a. Wrong password over TLS 8883 must be rejected
bad = connect("check-bad-tls", "fl-nima-001", "wrong-password", 8883, use_tls=True)
print(f"3a. sensor wrong password on mqtts://:8883 -> {bad.rc}")
bad.loop_stop()

# 3b. Read-only dashboard connects over WebSockets /mqtt (path matches ALB listener rule)
dash_msgs = []
dash = connect("check-dash-ws", "dashboard", os.environ["DASH_PASS"], 9001, ws=True)
dash.on_message = lambda c, u, m: dash_msgs.append((m.topic, m.payload.decode()))
dash.subscribe("accra/#", qos=1)
print(f"3b. dashboard right password on ws://:9001/mqtt -> {dash.rc}")

# 3c. Bridge connects on internal TCP 1883 to observe whether dashboard's fake publish is dropped
bridge_fakes = []
bridge = connect("check-bridge-1883", "bridge", os.environ["BRIDGE_PASS"], 1883)
bridge.on_message = lambda c, u, m: bridge_fakes.append(m.payload) if b"fake" in m.payload else None
bridge.subscribe(TOPIC, qos=1)
time.sleep(0.5)

# 3d. Authenticated sensor publishes a real reading over TLS 8883
dev = connect("check-dev-tls", "fl-nima-001", os.environ["DEV_PASS"], 8883, use_tls=True)
print(f"3c. sensor right password on mqtts://:8883 -> {dev.rc}")
dev.publish(TOPIC, '{"sensor_id":"fl-nima-001","water_level_cm":42.5}', qos=1).wait_for_publish(timeout=5)
time.sleep(1.0)
print(f"3d. readings delivered to dashboard over ws://:9001/mqtt: {len(dash_msgs)} ({dash_msgs[0][0] if dash_msgs else 'none'})")

# 3e. Dashboard tries to publish a fake reading over WebSockets 9001 -> ACL must drop it
dash.publish(TOPIC, '{"fake":true}', qos=1)
time.sleep(1.0)
print(f"3e. fake publishes from dashboard delivered to bridge: {len(bridge_fakes)} (ACL drops write)")

for c in (dash, bridge, dev):
    c.loop_stop()

ok = (bad.rc != "Success") and (dash.rc == "Success") and (dev.rc == "Success") and len(dash_msgs) == 1 and len(bridge_fakes) == 0
sys.exit(0 if ok else 1)
PY

echo
echo "=== 4. Mosquitto startup & listener log ==="
docker logs "$CONT" 2>&1 | grep -E "mosquitto version|Opening|config loaded|not authorised|denied" | sed -E 's/^[0-9]+: //'
