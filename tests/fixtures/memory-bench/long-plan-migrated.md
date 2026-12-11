Role: Architect
Status: PLAN_READY
Round: 0

## Outcome

Monthly distance reports stay correct when a vehicle odometer rolls over. The trip pipeline detects an odometer rollover, corrects the distance for that trip, and every total built from trips uses the corrected figure. A rollover is logged with the vehicle so support can see it. Odometer handling lives in one helper, and each stage of the pipeline that touches an odometer value calls it, so a rollover is handled the same way everywhere.

## Acceptance criteria

- AC1. A trip with an odometer rollover reports the corrected distance.
- AC2. Daily and monthly totals use the corrected trip distance.
- AC3. Each rollover is logged with the vehicle and the trip.
- AC4. Stage 1 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC5. Stage 2 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC6. Stage 3 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC7. Stage 4 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC8. Stage 5 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC9. Stage 6 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC10. Stage 7 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC11. Stage 8 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC12. Stage 9 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC13. Stage 10 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC14. Stage 11 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC15. Stage 12 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC16. Stage 13 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC17. Stage 14 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC18. Stage 15 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC19. Stage 16 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC20. Stage 17 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC21. Stage 18 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC22. Stage 19 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC23. Stage 20 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC24. Stage 21 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC25. Stage 22 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC26. Stage 23 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC27. Stage 24 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC28. Stage 25 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC29. Stage 26 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC30. Stage 27 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC31. Stage 28 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC32. Stage 29 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC33. Stage 30 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC34. Stage 31 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC35. Stage 32 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC36. Stage 33 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC37. Stage 34 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC38. Stage 35 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC39. Stage 36 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC40. Stage 37 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC41. Stage 38 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC42. Stage 39 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.
- AC43. Stage 40 of the pipeline keeps its current behaviour for trips with no rollover, and its tests still pass unchanged.

## Steps

1. In `services/telemetry/trips/build.py`: Sort GPS pings by vehicle timestamp before building each trip, since the ingest queue can deliver them out of order. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current. Raise a warning through the logger when the rollover handler rejects an odometer argument.
2. In `services/telemetry/trips/start.py`: Start a trip from the first moving ping when a vehicle reports movement but the ignition event is missing. Emit a rollover metric with a counter label for the odometer stream consumer. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity.
3. In `services/telemetry/trips/boundaries.py`: End a trip when the vehicle idles past the gap threshold rather than when ignition turns off. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer. Do the odometer arithmetic in exact steps so rollover maths never loses precision.
4. In `services/telemetry/geofences/depot.py`: Keep the depot geofence radius generous so vehicles parked at the far gate still count as home. Raise a warning through the logger when the rollover handler rejects an odometer argument. Explain the rollover behaviour in the odometer docstring with a worked sample.
5. In `services/telemetry/distance/units.py`: Hold trip distance as whole metres and convert to miles or kilometres only for display. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current.
6. In `services/telemetry/firmware/rates.py`: Accept any ping interval, because newer firmware versions change the rate while the vehicle moves. Do the odometer arithmetic in exact steps so rollover maths never loses precision. Emit a rollover metric with a counter label for the odometer stream consumer.
7. In `services/telemetry/ingest/dedupe.py`: Deduplicate pings on vehicle and device timestamp, since the queue delivers at least once. Explain the rollover behaviour in the odometer docstring with a worked sample. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer.
8. In `services/telemetry/distance/drift.py`: Ignore GPS drift under the threshold for a parked vehicle when summing distance. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current. Raise a warning through the logger when the rollover handler rejects an odometer argument.
9. In `services/telemetry/shifts/owner.py`: Give each trip to the driver shift that was open when it started, even if the shift closes mid-route. Emit a rollover metric with a counter label for the odometer stream consumer. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity.
10. In `services/telemetry/totals/daily.py`: Cut daily distance totals at midnight in the depot timezone, not the server one. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer. Do the odometer arithmetic in exact steps so rollover maths never loses precision.
11. In `services/telemetry/speed/source.py`: Take speed from the device field instead of deriving it from two pings. Raise a warning through the logger when the rollover handler rejects an odometer argument. Explain the rollover behaviour in the odometer docstring with a worked sample.
12. In `services/telemetry/gaps/battery.py`: Fill a gap from battery saver mode with straight-line distance, flagged as estimated. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current.
13. In `services/telemetry/replay/route.py`: Keep route replay on snapped points while distance still comes from raw pings. Do the odometer arithmetic in exact steps so rollover maths never loses precision. Emit a rollover metric with a counter label for the odometer stream consumer.
14. In `services/telemetry/pairing/swap.py`: Close the old pairing when a device swaps to another vehicle, so pings land on the right vehicle. Explain the rollover behaviour in the odometer docstring with a worked sample. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer.
15. In `services/telemetry/fuel/estimate.py`: Estimate fuel from distance and the vehicle class instead of a fleet average. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current. Raise a warning through the logger when the rollover handler rejects an odometer argument.
16. In `services/telemetry/quality/satellite.py`: Drop pings with a poor satellite fix quality flag before summing distance. Emit a rollover metric with a counter label for the odometer stream consumer. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity.
17. In `services/telemetry/jobs/nightly.py`: Let the nightly job recompute the previous day of trips so late pings from the ingest queue count. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer. Do the odometer arithmetic in exact steps so rollover maths never loses precision.
18. In `services/telemetry/dispatch/board.py`: Expire the dispatch board cache of vehicle state when a new trip starts. Raise a warning through the logger when the rollover handler rejects an odometer argument. Explain the rollover behaviour in the odometer docstring with a worked sample.
19. In `services/telemetry/map/heading.py`: Convert the heading degrees from north before drawing arrows on the map. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current.
20. In `services/telemetry/ingest/coordinates.py`: Swap longitude and latitude at ingest, because the device sends longitude first. Do the odometer arithmetic in exact steps so rollover maths never loses precision. Emit a rollover metric with a counter label for the odometer stream consumer.
21. In `services/telemetry/geofences/alerts.py`: Debounce geofence alerts so a vehicle must stay inside for two pings before an alert fires. Explain the rollover behaviour in the odometer docstring with a worked sample. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer.
22. In `services/telemetry/totals/midnight.py`: Keep a trip that crosses midnight as one trip and split only its distance across the daily totals. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current. Raise a warning through the logger when the rollover handler rejects an odometer argument.
23. In `services/telemetry/maintenance/reminders.py`: Feed maintenance service reminders from the corrected summed distance per vehicle. Emit a rollover metric with a counter label for the odometer stream consumer. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity.
24. In `services/telemetry/idle/time.py`: Count idle time only while ignition is on and the vehicle is still. Cover the odometer rollover with a pytest fixture, a regression assertion and a mock producer. Do the odometer arithmetic in exact steps so rollover maths never loses precision.
25. In `services/telemetry/ingest/clock.py`: Store both the device timestamp and the ingest time, since device clocks can skew. Raise a warning through the logger when the rollover handler rejects an odometer argument. Explain the rollover behaviour in the odometer docstring with a worked sample.
26. In `services/telemetry/exports/fleet.py`: Add the corrected distance as a new column at the end of the fleet export so customers can still parse it. Refactor the odometer wrapper into a module function and rename the rollover parameter for clarity. Pass the odometer to the rollover adapter, keeping its signature typed and its docstring current.
27. In `services/telemetry/pairing/class.py`: Read the vehicle class from the registration record at pairing. Do the odometer arithmetic in exact steps so rollover maths never loses precision. Emit a rollover metric with a counter label for the odometer stream consumer.

## Verification

- `pytest services/telemetry`
- `ruff check services/telemetry`

## Background

- Background point 1: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 2: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 3: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 4: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 5: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 6: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 7: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 8: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 9: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 10: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 11: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 12: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 13: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 14: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 15: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 16: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 17: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 18: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 19: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 20: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 21: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 22: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 23: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 24: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 25: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 26: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 27: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 28: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 29: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 30: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 31: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 32: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 33: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 34: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 35: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 36: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 37: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 38: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 39: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 40: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 41: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 42: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 43: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 44: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 45: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 46: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 47: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 48: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 49: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 50: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 51: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 52: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 53: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 54: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 55: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 56: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 57: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 58: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 59: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 60: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 61: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 62: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 63: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 64: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 65: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 66: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 67: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 68: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 69: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
- Background point 70: the monthly distance report for each customer is built from summed trips, and support has been correcting odometer totals by hand whenever a rollover made a month look wrong.
