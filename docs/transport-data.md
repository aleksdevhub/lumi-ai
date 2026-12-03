# Static bus timetable source review

The LUMI transport provider is region-neutral. Currently there is **no verified, authorized dataset enabled**; official public timetable links are listed independently for Moscow, Moscow Oblast and Saint Petersburg. Selecting one does not automatically redirect the user.

## Candidate sources, checked 2026-12-03

- Moscow: [Mobility Database mirror mdb-3226](https://mobilitydatabase.org/feeds/gtfs/mdb-3226) is a community snapshot downloaded June 30, 2026. A local calendar check found weekday service entries extending to 2030, but no feed publisher metadata, redistribution terms or date exceptions in that copy. Nominal calendar dates are not evidence of fresh schedules. [BusMaps' newer corrected package](https://busmaps.com/en/russia/open-data-portal-moscow/moscow-official) requests a project quote; public visibility is not an open redistribution license.
- Moscow Oblast: [regional official instructions](https://mosreg.ru/services/transport/obshchestvennyy-transport/kak-uznat-raspisanie-avtobusov-podmoskovya-onlain-instrukciya-i-poleznye-servisy) do not establish an openly licensed current downloadable static feed for reuse.
- Saint Petersburg: [official passenger schedule](https://www.gov.spb.ru/gov/otrasl/c_transport/transportation/raspisanie-dvizheniya/) and the [city open-data policy](https://www.gov.spb.ru/gov/otrasl/c_information/napravlenie-deyatelnosti-komiteta/otkrytye-dannye/) exist; neither establishes that the separately surfaced GTFS package is published under that policy. Verify the exact dataset and terms before enabling.
- Kazan: [official open route registry](https://data.kzn.ru/dataset/205) lists route and stop sequences, not exact dated departure times; do not infer times from it.

## Adding an approved region

1. Confirm the publisher, dataset-specific right to reuse and redistribute, the actual release date, calendar dates and representative trips. Do not copy stale community archives or paid/undocumented data.
2. Stage a local reviewed ZIP with `python3 scripts/import-transport-gtfs.py archive.zip staged/ --region city-name --name 'City' --timezone IANA/Zone --source-url https://agency.example/dataset --license-url https://agency.example/terms --source-updated 2026-12-03T00:00:00+00:00 --reviewed`. The loader accepts any stable lowercase region ID, namespacing each route ID to the region. Refresh into a newly staged tree and keep current regions together in the manifest.
3. Review the content and publish **only derived JSON** to the controlled `transport-data` branch after rights and checks are complete. Keep `TRANSPORT_DATA_ENABLED` unset until available. Independently arrange repeated refresh from the approved feed and verify the live Worker.
4. The Worker refuses missing, invalid, older-than-14-days or out-of-service-date manifests. The short rolling forecast horizon is static schedule availability, not real-time predictions. GTFS stop times need to be explicit: non-boarding stops, terminal arrivals, frequency-based placeholders and non-bus services are excluded. This path does not estimate arrivals or turn reported headways into timetable minutes.

Tests: `node --test tests/transport-schedule.test.mjs` and `python3 -B tests/transport-import-test.py`. Fixtures are synthetic and use no passenger data or live network.
