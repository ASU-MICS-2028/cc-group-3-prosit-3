# Decisions

One decision per file, `decisions/<issue-number>-<slug>.md` (the issue whose PR records it), from [`TEMPLATE.md`](./TEMPLATE.md). Fill that issue's line below; several decisions from one issue go on the same line. A decision that is later changed is marked "replaced by <file>", never deleted.

**How to add yours:** find the line `<!-- #<your issue number> -->` (it doesn't show on GitHub) and replace it with your entry. Every issue has its own line with a blank line around it, so two PRs never edit the same or neighbouring lines and never conflict. Past #300? Add more slot lines in a small PR labelled `skip-change-file`.

Entry: `- [#<n>: <decision>](<file>.md) — <status>`

<!-- #1 -->

- [#2: Sensor reading, MQTT topic, API and storage contracts (draft v0)](2-sensor-reading-and-topic-contract.md) — proposed

<!-- #3 -->

<!-- #4 -->

<!-- #5 -->

<!-- #6 -->

- [#7: Use Eclipse Mosquitto on EC2 as the MQTT broker and TimescaleDB on EC2 as the time-series database](7-broker-and-tsdb.md) — proposed

<!-- #8 -->

<!-- #9 -->

<!-- #10 -->

<!-- #11 -->

- [#12 — Size the Makola pilot and keep API scaling in the city-wide projection](12-makola-pilot-budget-assumptions.md)

- [#13: Stay in af-south-1 (and africa-south1) despite the dirtier grid](13-region-choice-carbon.md) — proposed

<!-- #14 -->

<!-- #15 -->

<!-- #16 -->

<!-- #17 -->

<!-- #18 -->

<!-- #19 -->

<!-- #20 -->

<!-- #21 -->

<!-- #22 -->

- [#23 — Use React, TypeScript, and Vite for the AMA dashboard](23-dashboard-web-stack.md) · [#23 — Live chart: flood first, seasonal default tab, polling then WebSockets](23-live-chart-seasonal-default.md) · [#23 — Shared admin season override and weather signals](23-season-override-and-weather-signals.md) · [#23 — Normal, watch and danger zones on the dashboard](23-chart-status-zones.md) · [#23 — Weather from Open-Meteo, fetched by the browser](23-weather-signal.md)

- [#24: The citizen app is a PWA in React + TypeScript + Vite](24-mobile-stack.md) — proposed

<!-- #25 -->

<!-- #26 -->

<!-- #27 -->

<!-- #28 -->

- [#29: Keep the SmartCity stack as built (≈ $151/month) and keep Terraform state in S3](29-smartcity-cost-and-shared-state.md) — proposed

<!-- #30 -->

<!-- #31 -->

- [#32 — Drift log: every horizon, replay, retrain after 3 days above the best naive baseline](32-drift-log.md)

- [#33 — Bins due within one shift; shortest round trip in every order](33-waste-routes.md)

<!-- #34 -->

- [#35: The AMA dashboard is served from a private S3 bucket behind CloudFront](35-dashboard-hosting.md) — accepted

<!-- #36 -->

<!-- #37 -->

<!-- #38 -->

<!-- #39 -->

<!-- #40 -->

- [#41: Residents flag an alert as wrong; officials read flags with the admin token](41-alert-flags.md) — proposed

- [#42 — The open data portal publishes completed hourly neighbourhood figures only, under CC BY 4.0](42-open-data-rule.md)

<!-- #43 -->

<!-- #44 -->

<!-- #45 -->

<!-- #46 -->

<!-- #47 -->

<!-- #48 -->

- [#49: Destroy the SmartCity stack between uses; final teardown 12 Dec, billing re-check 19 Dec](49-teardown-schedule.md) — proposed

<!-- #50 -->

<!-- #51 -->

<!-- #52 -->

<!-- #53 -->

- [#54: What we are not building, and why](54-not-built.md) — proposed

<!-- #55 -->

<!-- #56 -->

<!-- #57 -->

<!-- #58 -->

<!-- #59 -->

<!-- #60 -->

<!-- #61 -->

<!-- #62 -->

<!-- #63 -->

<!-- #64 -->

<!-- #65 -->

<!-- #66 -->

<!-- #67 -->

<!-- #68 -->

<!-- #69 -->

<!-- #70 -->

<!-- #71 -->

<!-- #72 -->

<!-- #73 -->

<!-- #74 -->

<!-- #75 -->

<!-- #76 -->

<!-- #77 -->

<!-- #78 -->

<!-- #79 -->

- [#80: The dashboard gets live readings over MQTT WebSockets with a read-only login](80-dashboard-mqtt-websockets.md) — accepted

- [#81: One shared season setting, changed with an admin token until the API has sign-in](81-season-setting-admin-token.md) — accepted

<!-- #82 -->

<!-- #83 -->

<!-- #84 -->

<!-- #85 -->

<!-- #86 -->

<!-- #87 -->

<!-- #88 -->

<!-- #89 -->

<!-- #90 -->

<!-- #91 -->

<!-- #92 -->

<!-- #93 -->

<!-- #94 -->

<!-- #95 -->

<!-- #96 -->

<!-- #97 -->

<!-- #98 -->

<!-- #99 -->

<!-- #100 -->

<!-- #101 -->

<!-- #102 -->

<!-- #103 -->

<!-- #104 -->

<!-- #105 -->

<!-- #106 -->

<!-- #107 -->

- [#108 — How /open-data follows the open data rule; a public page at /open-data](108-open-data-contract.md)

<!-- #109 -->

<!-- #110 -->

<!-- #111 -->

<!-- #112 -->

<!-- #113 -->

<!-- #114 -->

<!-- #115 -->

<!-- #116 -->

<!-- #117 -->

<!-- #118 -->

<!-- #119 -->

<!-- #120 -->

<!-- #121 -->

<!-- #122 -->

<!-- #123 -->

<!-- #124 -->

<!-- #125 -->

<!-- #126 -->

<!-- #127 -->

<!-- #128 -->

<!-- #129 -->

<!-- #130 -->

<!-- #131 -->

<!-- #132 -->

<!-- #133 -->

<!-- #134 -->

<!-- #135 -->

<!-- #136 -->

<!-- #137 -->

<!-- #138 -->

<!-- #139 -->

<!-- #140 -->

<!-- #141 -->

<!-- #142 -->

<!-- #143 -->

<!-- #144 -->

<!-- #145 -->

<!-- #146 -->

<!-- #147 -->

<!-- #148 -->

<!-- #149 -->

<!-- #150 -->

<!-- #151 -->

<!-- #152 -->

<!-- #153 -->

<!-- #154 -->

<!-- #155 -->

<!-- #156 -->

<!-- #157 -->

<!-- #158 -->

<!-- #159 -->

<!-- #160 -->

<!-- #161 -->

<!-- #162 -->

<!-- #163 -->

<!-- #164 -->

<!-- #165 -->

<!-- #166 -->

<!-- #167 -->

<!-- #168 -->

<!-- #169 -->

<!-- #170 -->

<!-- #171 -->

<!-- #172 -->

<!-- #173 -->

<!-- #174 -->

<!-- #175 -->

<!-- #176 -->

<!-- #177 -->

<!-- #178 -->

<!-- #179 -->

<!-- #180 -->

<!-- #181 -->

<!-- #182 -->

<!-- #183 -->

<!-- #184 -->

<!-- #185 -->

<!-- #186 -->

<!-- #187 -->

<!-- #188 -->

<!-- #189 -->

<!-- #190 -->

<!-- #191 -->

<!-- #192 -->

<!-- #193 -->

<!-- #194 -->

<!-- #195 -->

<!-- #196 -->

<!-- #197 -->

<!-- #198 -->

<!-- #199 -->

<!-- #200 -->

<!-- #201 -->

<!-- #202 -->

<!-- #203 -->

<!-- #204 -->

<!-- #205 -->

<!-- #206 -->

<!-- #207 -->

<!-- #208 -->

<!-- #209 -->

<!-- #210 -->

<!-- #211 -->

<!-- #212 -->

<!-- #213 -->

<!-- #214 -->

<!-- #215 -->

<!-- #216 -->

<!-- #217 -->

<!-- #218 -->

<!-- #219 -->

<!-- #220 -->

<!-- #221 -->

<!-- #222 -->

<!-- #223 -->

<!-- #224 -->

<!-- #225 -->

<!-- #226 -->

<!-- #227 -->

<!-- #228 -->

<!-- #229 -->

<!-- #230 -->

<!-- #231 -->

<!-- #232 -->

<!-- #233 -->

<!-- #234 -->

<!-- #235 -->

<!-- #236 -->

<!-- #237 -->

<!-- #238 -->

<!-- #239 -->

<!-- #240 -->

<!-- #241 -->

<!-- #242 -->

<!-- #243 -->

<!-- #244 -->

<!-- #245 -->

<!-- #246 -->

<!-- #247 -->

<!-- #248 -->

<!-- #249 -->

<!-- #250 -->

<!-- #251 -->

<!-- #252 -->

<!-- #253 -->

<!-- #254 -->

<!-- #255 -->

<!-- #256 -->

<!-- #257 -->

<!-- #258 -->

<!-- #259 -->

<!-- #260 -->

<!-- #261 -->

<!-- #262 -->

<!-- #263 -->

<!-- #264 -->

<!-- #265 -->

<!-- #266 -->

<!-- #267 -->

<!-- #268 -->

<!-- #269 -->

<!-- #270 -->

<!-- #271 -->

<!-- #272 -->

<!-- #273 -->

<!-- #274 -->

<!-- #275 -->

<!-- #276 -->

<!-- #277 -->

<!-- #278 -->

<!-- #279 -->

<!-- #280 -->

<!-- #281 -->

<!-- #282 -->

<!-- #283 -->

<!-- #284 -->

<!-- #285 -->

<!-- #286 -->

<!-- #287 -->

<!-- #288 -->

<!-- #289 -->

<!-- #290 -->

<!-- #291 -->

<!-- #292 -->

<!-- #293 -->

<!-- #294 -->

<!-- #295 -->

<!-- #296 -->

<!-- #297 -->

<!-- #298 -->

<!-- #299 -->

<!-- #300 -->
