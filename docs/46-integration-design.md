# Capstone integration: air-quality warnings for HealthConnect patients

Issue #46 (Lab 14 Part B). This links **SmartCity Accra** (Prosit 3) with **HealthConnect Ghana** (Prosit 2). It is a design only: nothing here is built or deployed.

## The idea
SmartCity already forecasts PM2.5 48 hours ahead for each Accra neighbourhood. HealthConnect already has community health volunteers (CHVs) who visit patients, an SMS reminder service, and a consent record per purpose. Put together: when SmartCity forecasts a bad-air day in a neighbourhood, HealthConnect warns **its own patients with asthma or other breathing conditions who live there and agreed to health advisories**. Their CHV can check on them before the bad day, not after.

## Data flow

```mermaid
flowchart LR
  subgraph SC["SmartCity Accra (AWS af-south-1)"]
    F["PM2.5 forecast<br/>/predictions/pm25"] --> R{"Peak over<br/>threshold?"}
    R -- yes --> T[["SNS topic<br/>air-quality-advisories"]]
  end
  subgraph HC["HealthConnect Ghana (AWS af-south-1)"]
    Q["SQS queue<br/>air-advisories (+ DLQ)"] --> L["Lambda<br/>air-advisory"]
    L --> M{"Patient in that neighbourhood,<br/>breathing condition,<br/>health_advisory consent<br/>not withdrawn?"}
    M -- yes --> S["SMS to patient<br/>+ task for their CHV"]
    M -- no --> X["Nothing sent"]
  end
  T -- "cross-account subscription<br/>neighbourhood-level only, no personal data" --> Q
```

**What flows, and in which direction.** One message per neighbourhood per forecast that crosses the threshold, SmartCity → HealthConnect only:

```json
{"event": "air_quality.forecast_exceeded", "neighbourhood": "nima", "peak_ts": "2026-12-12T08:00:00Z",
 "peak_pm25": 41.0, "threshold": 15.0, "horizon_h": 48, "model_version": "pm25-hgb-v2", "issued_at": "2026-12-10T09:00:00Z"}
```

The message holds no personal data: a place, a time, a number, and which model said so. **Nothing flows back.** HealthConnect does the matching inside its own database, so no health record, patient count or location ever reaches SmartCity.

**What carries it.** The same pattern HealthConnect already runs for appointment events: SNS topic → SQS queue with a dead-letter queue → Lambda. SmartCity's account publishes to its own topic, and HealthConnect's account subscribes its queue across accounts. This means:
- **Retries for free:** a HealthConnect outage doesn't lose warnings. SQS keeps them, and failures land in the DLQ.
- **Neither side calls the other's API:** each team can deploy without waiting for the other.
- **The threshold is a setting:** start from the WHO 2021 24-hour guideline (15 µg/m³), then agree the real line with Ghana Health Service.

## What each side would need to add
- **SmartCity:**
  - an SNS topic
  - a small job after each forecast that publishes when a neighbourhood's peak crosses the threshold
  - the topic policy allowing HealthConnect's account to subscribe
- **HealthConnect:**
  - the queue and the Lambda
  - a `neighbourhood` on each patient: today it stores `region`, which is too coarse for an Accra neighbourhood
  - a coded list of breathing conditions on the patient record: today the only condition list is for outbreak surveillance
  - an SMS template in English and Twi

## The consent question a real version must resolve
HealthConnect would be using a patient's **diagnosis** (asthma) and **home neighbourhood** for a new purpose: an environmental warning. Ghana's Data Protection Act, 2012 (Act 843) treats health data as special personal data, and allows it to be used only for the purposes the person agreed to.

- **Our Prosit 2 work already handles part of this.** HealthConnect records consent *per purpose* (`clinical_care`, `appointment_reminders`, `health_advisory`, `healer_referral`), and the database refuses to use data under a consent that was withdrawn (HealthConnect decision D-012, Weeks 5–6). An air warning fits `health_advisory`, so only patients with that consent active would ever be matched.
- **What is still open:**
  - **Is "health advisory" specific enough?** A patient who agreed to general health advisories may not expect their asthma diagnosis to be matched against where they live. It may need a separate, plainly worded consent ("May we text you when the air near your home is forecast to be bad?").
  - **Small neighbourhoods can identify people.** Even a count of "advisories sent in Jamestown" could point to the few asthma patients there. That's why nothing flows back to SmartCity, and why HealthConnect should not publish counts below a minimum size.
  - **Data sovereignty.** Both systems run in Cape Town, outside Ghana. The flow adds no new country, but both systems still need clearance from the Data Protection Commission before real patients are enrolled.

## Why this pair, and not the lab's examples
- **AgriHealth (AgroConnect → HealthConnect)** needs crop and nutrition data that AgroConnect never collected per household.
- **Urban-rural supply (AgroConnect → SmartCity)** needs market-flow data that neither system has.
- **This pair uses outputs we actually built and measured:** the SmartCity forecast (error 7.2 µg/m³ against 9.6 for the best simple method), and HealthConnect's consent model and event pipeline.

## Not done
- **Building it.** Both stacks are being torn down after the final (decision 49).
- **Stakeholder review.** Presenting this to an outside stakeholder was #44 (Eugene). The session didn't happen, and #44 was closed.
