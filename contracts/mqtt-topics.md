# MQTT topics

Draft v0 (decision 2-sensor-reading-and-topic-contract, proposed). Every reading is published as JSON matching [`sensor-reading.schema.json`](./sensor-reading.schema.json).

## Topic layout

```
accra/<neighbourhood>/<domain>/<device_id>
```

| Part | Values | Example |
|---|---|---|
| `neighbourhood` | kebab-case: `east-legon`, `jamestown`, `makola`, `nima`, `asylum-down` (add more by PR) | `jamestown` |
| `domain` | `air_quality`, `waste`, `flood` | `air_quality` |
| `device_id` | `<aq\|wb\|fl>-<neighbourhood>-<NNN>` | `aq-jamestown-001` |

Example: `accra/jamestown/air_quality/aq-jamestown-001`

Subscribers use wildcards: the bridge subscribes to `accra/+/+/+`; a dashboard for one area can use `accra/makola/#`.

## Delivery

- **QoS 1** (at least once). Duplicates are possible, so consumers drop repeats using `(device_id, ts)`. `seq` restarts at 0 when a device restarts, so never use it alone to detect duplicates.
- No retained messages for readings. Devices publish every 60 s by default (simulator setting); flood devices every 10 s when the level is rising.

## Device identity

- Each device signs in with **its own** username (= `device_id`) and password. No shared credentials.
- The broker ACL lets a device **publish only to its own topic** and subscribe to nothing.
- Revoking a device = deleting its credential; other devices are unaffected (Lab 12 Part E).

## Dashboard over WebSockets (#80)

Browsers can't open raw MQTT connections, so the broker also listens for **MQTT over WebSockets** ([decision](../decisions/80-dashboard-mqtt-websockets.md)).

- **Address:** `ws://localhost:9001` locally. On AWS it must be `wss://` (TLS); #28 picks the address. Never plain `ws://` over the internet.
- **Login:** username `dashboard`, password from `python3 ingest/devices.py init` (the `dashboard` row of `ingest/device_credentials.csv`), given to the web build as an environment variable. The password ends up in the browser code, so **treat it as public**. That's why the login can only **read** `accra/#`. A message it publishes is dropped, and MQTT doesn't tell the sender.
- **Messages:** the same JSON readings as above. Subscribe with QoS 1 and drop repeats by `(device_id, ts)`.
- **Start-up:** readings are not retained, so on connect load the last hour from `GET /readings`, then add live readings as they arrive. If the connection drops, fall back to polling the API every 5 s until it reconnects.
