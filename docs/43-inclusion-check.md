# Who is left out? Inclusion check of the citizen app and sensor plan

Issue #43. For the team, AMA staff and community groups, and for the final report (#47).

**In short:** the app is small and works on a slow connection, and now opens offline after one visit. It is in English only, needs a smartphone, and our sensors miss places where flooding hurts most. **Nothing here was tested on a real low-end phone or with residents.**

## What we measured

Emulation in desktop Chrome with sample data: a 400 kbit/s network with 400 ms delay, a processor slowed six times, and a 320 px screen. Script and full output: [`evidence/lab13/43-audit.mjs`](../evidence/lab13/43-audit.mjs), [`43-audit.txt`](../evidence/lab13/43-audit.txt). The "before" and "after" figures are from the latest app, including reporting (#34) and alert flags (#41), which are still in review.

| Check | Result |
|---|---|
| First visit, slow network and phone | Readings on screen in about 3 s |
| Download | 84 KB of app (compressed) and 24 KB of web font |
| Web font blocked | Works; about the same time, using the phone's own font |
| Open offline after **one** visit | **Was a blank screen. Fixed here.** |
| 320 px screen, normal and 200% text | No sideways scrolling on Home, Alerts or Report |
| Touch targets under 44 px | **Refresh button was 32 px wide at 200% text. Fixed here.** |
| Colour contrast | Checked for the design system (#17), `design/check_contrast.py` |

The offline fault mattered most: someone who opened the app once and then lost signal, which is the person it was meant for, saw nothing.

## Gaps for people

| Gap | Who it affects | What would help |
|---|---|---|
| **Needs a smartphone with a browser and some data** | People with basic phones or none | Flood warnings by SMS or USSD; sirens or a person who passes the word, agreed with the community |
| **English only** | People who don't read English comfortably | Translations by fluent speakers, with community groups choosing the languages. We did not machine-translate: a wrong flood warning is worse than none |
| **Needs reading** | The 2021 census put Greater Accra's literacy at 87.9% of people aged six and over, so roughly one in eight could not read and write ([GNA, 2022](https://gna.org.gh/2022/02/2021-phc-over-60-per-cent-ghanaian-population-is-literate/)) | Icons with every status (we do this), audio warnings, a short spoken version |
| **Shared phones** | Households and kiosks where others use the same phone | Since #94, a sent report keeps only its number, category and date, so its text and location are gone. A report still waiting to send, or not accepted, keeps its text and location on the phone, with no way to clear it. Add a "delete from this phone" button for those |
| **No sign-in, no help line** | Anyone who gets stuck | A phone number or office to go to |

## Gaps in where the sensors are

The simulated fleet (`sensors/simulator.py`):

| Neighbourhood | Air | Bins | Drain (flood) |
|---|---|---|---|
| Nima | 1 | 1 | 1 |
| Asylum Down | 1 | none | 1 |
| Jamestown | 1 | 1 | **none** |
| Makola | 1 | 2 | **none** |
| East Legon (the brief's pilot) | 1 | **none** | **none** |

- **Only two places can ever get a flood warning:** Nima and Asylum Down.
- **Old Fadama has nothing.** It is an informal settlement with recurring flooding ([Abunyewah et al., 2022](https://digitalcommons.memphis.edu/facpubs/18290)). We have not checked other settlements against sources.
- **The list was made for a simulation**, not chosen with residents or from flood records.

## What we recommend before a pilot

1. **Choose drain-gauge sites with residents and flood records**, starting with informal settlements such as Old Fadama. Ask first: a sensor can feel like surveillance, and people threatened with eviction have reason to be wary. Any neighbourhood can have its sensors switched off ([privacy note](privacy.md)).
2. **Add a warning channel that needs no smartphone** (SMS first).
3. **Translate the warnings first**, then the rest, checked by native speakers.
4. **Test on real low-end phones** with residents, on their own networks.
5. **Add "delete from this phone"** for reports and flags that are still waiting or were not accepted. Sent ones already forget their text, location and comment.

## What we did not do

- No real device, real mobile network, resident, or community group. Those need people.
- No screen-reader test.
- No cost-of-data study.
- Neighbourhood informality and flood history are sourced only for Old Fadama.
