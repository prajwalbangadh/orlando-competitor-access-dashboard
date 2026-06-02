# Orlando Competitor Access Dashboard

Static dashboard for reviewing public Florida provider-access signals across AdventHealth, Orlando Health, and HCA Florida.

## What It Does

- Shows a static executive dashboard at `docs/index.html` for GitHub Pages hosting.
- Compares AdventHealth and the Orlando Health network using real public appointment slots from the current timestamped master, capped at 100 days where captured.
- Keeps HCA Florida separate as provider/location/specialty presence unless real public appointment times are captured.
- Shows current provider footprint by Florida region, ZIP, specialty, and network.
- Keeps source/audit files in `output/`, but removes the old reference queue and audit page from the public-facing dashboard.

The published site is static HTML/CSS/JS with embedded public-data summaries. No server, database, or API is required for hosting.

## Run It

```powershell
npm run demo
npm run ui
```

Outputs:

- `output/availability-summary.json`
- `output/availability-summary.csv`
- `output/dashboard.html`
- `output/orlando-master-provider-access-expanded.csv`
- `output/orlando-ah-oh-expanded-100-day-appointment-comparison.csv`
- `output/orlando-oh-expanded-public-schedule-summary.csv`
- `output/orlando-ah-oh-13-day-appointment-comparison.csv`
- `output/orlando-specialty-11-quarantine.csv`
- `output/orlando-hca-booking-signal-only.csv`
- `output/orlando-provider-access-qa-summary.csv`
- `output/orlando-provider-access-qa-summary.md`
- `output/orlando-network-specialty-coverage-master.csv`
- `output/orlando-network-specialty-coverage-summary.csv`

Then open `output/dashboard.html` directly, or run `npm run ui` and open `http://127.0.0.1:4173`.

For GitHub Pages, the hosted copy is:

```text
docs/index.html
```

## Map Workflow

The dashboard includes a stylized Florida map for regional comparison:

- Hover a colored region to see its competitor set and active ZIPs.
- Click a region to filter current appointment or footprint rows.
- Use the region and ZIP dropdowns for precise filtering.
- Use the map lens buttons to switch between AH/OH appointments, total footprint, HCA signal, and shared coverage.

## Page Layout

The dashboard uses top page buttons instead of one long scroll:

- `Competitor Footprint` for current statewide map, current slot-supply cards, captured ZIPs, and network specialty coverage.
- `Appointment Access` for AH/OH appointment supply, date calendars, specialty calendars, and provider drilldowns.
- `OH Focus` for Orlando Health provider/location inventory context.

## Data Status

The dashboard uses public provider-access data and generated analysis files. Current key readouts include:

- Current Florida master rows: 52,826
- AH/OH current appointment comparison rows: 52,560
- AdventHealth public slot rows: 33,815
- Orlando Health network public slot rows: 18,745
- HCA booking-signal/provider inventory rows: 266
- Current map footprint rows: 505
- HCA rows are provider/location/specialty signals only unless real public appointment times are available.
- Older reference analysis outputs are preserved on disk for audit continuity but are not embedded in the current public dashboard payload.

Large raw scrape outputs are intentionally not committed to the public hosting repo. The generated static dashboard is committed at `docs/index.html`.

## Orlando Provider-Access QA Outputs

The Orlando master provider-access workflow writes derived review files for fair appointment comparison:

- The expanded comparison file includes only AdventHealth and the Orlando Health network rows with actual appointment times, `daysAhead <= 100`, and `specialty != 11`.
- The base 13-day comparison file remains available because it came from the prior OH scrape horizon.
- Rows where `specialty = 11` are quarantined as bad/unknown specialty values until verified.
- HCA rows stay separate as booking-signal/provider-calendar inventory unless real slot date/time fields are captured and approved for comparison.
- HCA specialties from `https://www.hcafloridaphysicians.com/specialties` feed the network specialty coverage master as catalog presence, not appointment availability.

## Try A Single Scrape

```powershell
npm run scrape:fixture
```

Live fetch example:

```powershell
node src/index.js scrape --live --url "https://www.orlandohealth.com/physician-finder?Types=Schedule%20Online" --competitor "Orlando Health"
```

Public Epic OpenScheduling inventory:

```powershell
npm run scrape:public-scheduling
```

This downloads public anonymous OpenScheduling inventory for AdventHealth and Orlando Health. It writes:

- `playwright scraped data/public-scheduling-inventory.json`
- `playwright scraped data/public-scheduling-summary.csv`
- `playwright scraped data/public-scheduling-physicians.csv`
- `playwright scraped data/public-scheduling-provider-departments.csv`

This pass captures specialties, providers, departments, reason-for-visit counts, visit-type counts, and provider-department rows. It does not call slot hold, reservation, confirmation, login, or booking endpoints.

Public Epic OpenScheduling appointment slots:

```powershell
npm run scrape:public-slots
```

This follows the public anonymous scheduling flow far enough to capture real appointment times for the review flows. Current flows include AdventHealth Internal Medicine -> New Patient -> Any location, plus Orlando Health Cardiology new-patient branches for Orlando Health and Florida Medical Clinic Orlando Health with both Medicaid and non-Medicaid answers. It writes:

- `playwright scraped data/public-scheduling-slots.json`
- `playwright scraped data/public-scheduling-slots.csv`
- `playwright scraped data/public-scheduling-slot-runs.csv`

The slots CSV contains provider, location, date, time, time zone, and public profile fields for actual public appointment slots. The run summary CSV contains one row per flow, including public stop messages such as the Orlando Health Medicaid/Sunshine scheduling message. This pass does not call slot hold, reservation, confirmation, login, cancel, or booking endpoints.

HCA Florida public provider search:

```powershell
npm run scrape:hca-florida
```

This follows the public HCA Florida Physicians listing flow for Orlando, FL, applies `New Patient Online Booking`, and sorts `A-Z`. HCA does not expose the same calendar grid in the listing, so this pass records the displayed provider/location phone number and separates the new-patient badge from actual calendar availability on the website. It writes:

- `playwright scraped data/hca-florida-orlando-new-patient-online-booking.json`
- `playwright scraped data/hca-florida-orlando-new-patient-online-booking.csv`
- `playwright scraped data/hca-florida-orlando-new-patient-online-booking-summary.csv`

The HCA CSV includes `newPatientOnlineBookingBadge`, `calendarOnWebsite`, `calendarType`, `phone`, location fields, and profile URLs. This pass only calls the public provider-search endpoint; it does not call calendar search, hold, reservation, confirmation, login, cancel, or booking endpoints.

HCA Florida public specialties catalog:

```powershell
npm run scrape:hca-specialties
```

This captures HCA Florida Physicians specialty catalog rows from the public specialties page. These rows feed the network specialty coverage master as service-line/catalog presence only, not appointment availability.

## Data Definition

For this prototype, third-next available appointment means the third earliest unique appointment date observed for a specialty across the captured competitor search results. If the source exposes appointment times, the model can be changed to use exact datetime slots instead of date-only slots.

Internal baseline columns:

```csv
specialty,market,earliest_available_date,third_next_available_date,source_updated_at
```

Competitor availability records:

```json
{
  "competitor": "Orlando Health",
  "market": "Orlando",
  "specialty": "Primary Care",
  "providerName": "Example Provider, MD",
  "locationName": "Example Clinic",
  "appointmentDates": ["2026-06-02", "2026-06-05", "2026-06-09"],
  "sourceUrl": "https://example.com/search"
}
```

## Adding HCA Or Another Competitor

1. Add a scraper under `src/scrapers/`.
2. Return the same competitor availability record shape.
3. Add a fixture under `fixtures/`.
4. Wire the adapter into `src/index.js`.
5. Add test coverage for the adapter-specific parsing rules.

## Production Notes

- Confirm site terms, robots.txt, rate limits, and legal/compliance posture before scheduled scraping.
- Do not bypass authentication, CAPTCHAs, or bot controls.
- Cache source HTML and normalized records for auditability.
- Prefer official APIs, vendor feeds, or approved data providers if available.
- Keep PHI out of this workflow; the target data is public supply-side availability only.
