"""#80: what the dashboard login can and can't do over MQTT WebSockets (ws://localhost:9001).
Run by 80-websockets-run.sh while the simulator publishes. Prints a transcript; no passwords."""
import csv
import sys
import time

import paho.mqtt.client as mqtt

CREDS = dict(csv.reader(open("ingest/device_credentials.csv")))
V2 = mqtt.CallbackAPIVersion.VERSION2
TOPIC = "accra/nima/flood/fl-nima-001"


def client(user, password, ws=True, port=None):
    c = mqtt.Client(V2, client_id=f"check-{user}-{ws}", transport="websockets" if ws else "tcp",
                    protocol=mqtt.MQTTv5)
    c.username_pw_set(user, password)
    c.result = None
    c.on_connect = lambda c, u, f, rc, p: setattr(c, "result", str(rc))
    c.connect("localhost", port or (9001 if ws else 1883))
    c.loop_start()
    for _ in range(50):
        if c.result:
            break
        time.sleep(0.1)
    return c


# 1. Wrong password over WebSockets
c = client("dashboard", "not-the-password")
print(f"1. dashboard, wrong password, ws://localhost:9001 -> {c.result}")
c.loop_stop()

# 2. Right password: subscribe to everything and count live readings for 20 s
got = []
d = client("dashboard", CREDS["dashboard"])
print(f"2. dashboard, right password, ws://localhost:9001 -> {d.result}")
d.on_message = lambda c, u, m: got.append(m.topic)
d.subscribe("accra/#", qos=1)
time.sleep(20)
print(f"   readings received in 20 s: {len(got)} from {len(set(got))} devices")
print(f"   e.g. {sorted(set(got))[:3]}")

# 3. The dashboard tries to publish a fake drain reading; the bridge (on 1883) must not see it
seen = []
b = client("bridge", CREDS["bridge"], ws=False)
b.on_message = lambda c, u, m: seen.append(m.payload) if m.payload == b'{"fake": true}' else None
b.subscribe(TOPIC, qos=1)
time.sleep(1)
info = d.publish(TOPIC, '{"fake": true}', qos=1)
time.sleep(3)
print(f"3. dashboard publishes a fake reading to {TOPIC}")
print(f"   fake messages delivered to the bridge: {len(seen)} (the ACL drops it; MQTT doesn't tell the sender)")

# 4. The dashboard login on plain MQTT (1883) is the same read-only user
t = client("dashboard", CREDS["dashboard"], ws=False)
print(f"4. dashboard, right password, mqtt://localhost:1883 -> {t.result} (same user and ACL on both listeners)")
for c in (d, b, t):
    c.loop_stop()
sys.exit(0 if got and not seen else 1)
