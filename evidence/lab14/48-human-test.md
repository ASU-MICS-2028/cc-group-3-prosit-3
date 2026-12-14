# Human test session, 14 Dec 2026

**Who:** Joseph Etse. He didn't build the dashboard (Elise) or the citizen app (Perfect), so he used both as an AMA official seeing them for the first time, without the code or docs.
**What:** the live dashboard at https://dashboard-sc.agroconnect.space and the citizen app run locally against the live API (http://localhost:5174). About 7.5 minutes, recorded and transcribed.

## Tasks
| Task | Result |
| --- | --- |
| Which neighbourhood has the worst air, and is it getting better or worse? | Makola, about 53.7 µg/m³ (briefly 58.7), steady |
| Is any drain close to flooding? | No: highest 26 cm, all in the green normal band |
| Which bins need a pickup this shift? | Nima (collect now) and Makola (collect soon) |
| Find a sensor that has stopped reporting | Found at once: Madina, last reading 4 days ago (its OpenAQ archive ends on 6 Dec) |
| Change the season and back | Blocked: needs the admin token, with no hint where to get it |
| Read resident flags | Blocked: same token problem |
| Citizen app: air, bins, drains per neighbourhood | Worked: "very informative, not too complicated" |
| Send a report, then one with Wi-Fi off | Worked: the offline one waited and sent itself on reconnect |

## Problems found: 6
| # | Problem | How bad | Fixed? |
| --- | --- | --- | --- |
| 1 | The admin token for flags and the season isn't explained: no hint where to get it | Blocked | Yes: both panels now say officials get it from the AMA's system admin, kept in AWS Secrets Manager (#48 fixes PR) |
| 2 | The flags panel stays open when you click elsewhere | Slowed | Yes: all three header panels (flags, SDG 11, season) close on a click outside or Escape |
| 3 | What the levels mean isn't clear | Slowed | Yes: a legend above the sensor list names the three levels in their colours |
| 4 | The trend arrows needed guessing | Slowed | Yes: the same legend says ↑ worse, → steady, ↓ better |
| 5 | Sent reports can't be seen anywhere on the dashboard | Blocked (for an official) | No: there is no `GET /reports` in the contract or API yet. Reports are stored, and only AMA staff can read them in the database |
| 6 | The citizen app has little colour | Cosmetic | No |

Fixed: 4 of 6.
