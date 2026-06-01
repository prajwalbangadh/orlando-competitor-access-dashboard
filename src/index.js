import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { summarizeAvailability } from "./lib/availability.js";
import { parseCsv, stringifyCsv } from "./lib/csv.js";
import { renderDashboard } from "./lib/htmlReport.js";
import { loadMarketAnalysis } from "./lib/marketAnalysis.js";
import {
  ORLANDO_FAIR_COMPARISON_FILE,
  ORLANDO_HCA_BOOKING_SIGNAL_FILE,
  ORLANDO_PROVIDER_ACCESS_QA_FILE,
  ORLANDO_PROVIDER_ACCESS_QA_MARKDOWN_FILE,
  ORLANDO_SPECIALTY_11_QUARANTINE_FILE,
  buildProviderAccessDerivedOutputs,
  isFairComparisonRecord
} from "./lib/providerAccessOutputs.js";
import {
  ORLANDO_SPECIALTY_COVERAGE_MASTER_FILE,
  ORLANDO_SPECIALTY_COVERAGE_SUMMARY_FILE,
  buildSpecialtyCoverageMaster
} from "./lib/specialtyCoverageMaster.js";
import { scrapeEpicOpenScheduling } from "./scrapers/epicOpenSchedulingApi.js";
import { scrapeEpicOpenSchedulingSlots } from "./scrapers/epicOpenSchedulingSlots.js";
import { scrapeHcaFloridaSpecialties } from "./scrapers/hcaFloridaSpecialties.js";
import { scrapeHcaFloridaPhysicians } from "./scrapers/hcaFloridaPhysiciansApi.js";
import { scrapeOrlandoHealthApi } from "./scrapers/orlandoHealthApi.js";
import { fetchOrlandoHealthPage, parseOrlandoHealthHtml } from "./scrapers/orlandoHealth.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PLAYWRIGHT_REVIEW_DIR = "playwright scraped data";
const ORLANDO_MARKET_ZIP_PREFIXES = ["327", "328", "347"];
const ORLANDO_MASTER_ACCESS_FILE = "output/orlando-master-provider-access.csv";
const ORLANDO_MASTER_ACCESS_JSON_FILE = "output/orlando-master-provider-access.json";
const ORLANDO_MASTER_COLUMNS = [
  "dataset",
  "recordType",
  "sourceSystem",
  "displaySystem",
  "market",
  "scope",
  "flowId",
  "sourceType",
  "specialty",
  "appointmentType",
  "reasonForVisit",
  "organizationAnswer",
  "medicaidAnswer",
  "locationSelection",
  "providerName",
  "providerCredentials",
  "providerIdentifier",
  "providerNpi",
  "providerGender",
  "providerLanguages",
  "locationName",
  "address",
  "city",
  "state",
  "zip",
  "orlandoMarketSegment",
  "phone",
  "distanceMilesFromOrlando",
  "hasActualAppointmentTime",
  "dateString",
  "timeString",
  "timeZone",
  "appointmentDateTimeUtc",
  "daysAhead",
  "lengthInMinutes",
  "calendarOnWebsite",
  "calendarType",
  "onlineSchedulingUrl",
  "profileUrl",
  "imageUrl",
  "publicAccessStatus",
  "comparabilityNote",
  "sourceUrl",
  "scrapedAt",
  "dashboardMarket"
];

async function main() {
  const [command = "help", ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);

  if (command === "demo") {
    await runDemo();
    return;
  }

  if (command === "scrape") {
    await runScrape(args);
    return;
  }

  if (command === "scrape:orlando-health-api") {
    await runOrlandoHealthApiScrape(args);
    return;
  }

  if (command === "scrape:public-scheduling") {
    await runPublicSchedulingScrape(args);
    return;
  }

  if (command === "scrape:public-slots") {
    await runPublicSchedulingSlotScrape(args);
    return;
  }

  if (command === "scrape:hca-florida") {
    await runHcaFloridaPhysiciansScrape(args);
    return;
  }

  if (command === "scrape:hca-specialties") {
    await runHcaFloridaSpecialtiesScrape();
    return;
  }

  printHelp();
}

async function runDemo() {
  const fixturePath = resolve(ROOT, "fixtures/orlando-health-search.html");
  const html = await readFile(fixturePath, "utf8");
  const records = parseOrlandoHealthHtml(html, {
    competitor: "Orlando Health",
    sourceUrl: "fixture://orlando-health-search",
    market: "Orlando"
  });
  const baseline = parseCsv(await readFile(resolve(ROOT, "data/ours.csv"), "utf8"));
  const summary = summarizeAvailability(records, baseline);
  const marketAnalysis = await loadMarketAnalysis(ROOT);
  const liveCompetitorData = await loadLiveCompetitorData();
  const publicAccessData = await loadPublicAccessData();

  await writeOutputs({ records, summary, marketAnalysis, liveCompetitorData, publicAccessData });

  console.log(`Parsed ${records.length} competitor provider records.`);
  if (marketAnalysis) {
    console.log(`Loaded ${marketAnalysis.totals.zip_specialty_rows} ZIP-specialty rows from reference analysis.`);
  }
  console.log("Wrote output/availability-summary.json");
  console.log("Wrote output/availability-summary.csv");
  console.log("Wrote output/market-analysis.json");
  console.log("Wrote output/dashboard.html");
}

async function runScrape(args) {
  const competitor = args.competitor ?? "Orlando Health";
  const sourceUrl = args.url ?? "fixture://orlando-health-search";
  let html;

  if (args.live) {
    if (!args.url) {
      throw new Error("Live mode requires --url.");
    }
    html = await fetchOrlandoHealthPage(args.url);
  } else {
    const fixture = args.fixture ?? "fixtures/orlando-health-search.html";
    html = await readFile(resolve(ROOT, fixture), "utf8");
  }

  const records = parseOrlandoHealthHtml(html, {
    competitor,
    sourceUrl,
    market: args.market ?? "Orlando"
  });

  await ensureOutputDir();
  await writeFile(
    resolve(ROOT, "output/competitor-records.json"),
    `${JSON.stringify(records, null, 2)}\n`
  );

  console.log(`Parsed ${records.length} provider records for ${competitor}.`);
  console.log("Wrote output/competitor-records.json");
}

async function runOrlandoHealthApiScrape(args) {
  const specialties = args.specialties
    ? String(args.specialties).split(",").map((value) => value.trim()).filter(Boolean)
    : undefined;
  const result = await scrapeOrlandoHealthApi({
    specialties,
    pageSize: args.page_size ?? args.pageSize ?? 25,
    maxPages: args.max_pages ?? args.maxPages ?? 2,
    city: args.city,
    latLng: args.lat_lng ?? args.latLng,
    delayMs: args.delay_ms ?? args.delayMs ?? 250
  });

  await ensureOutputDir();
  await writeFile(resolve(ROOT, "output/live-orlando-health-providers.json"), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(ROOT, "output/live-orlando-health-providers.csv"), stringifyCsv(result.records));
  await writeFile(resolve(ROOT, "output/live-orlando-health-summary.csv"), stringifyCsv(result.summary));

  console.log(`Scraped ${result.records.length} real Orlando Health provider rows.`);
  console.log(`Specialties: ${result.summary.map((row) => `${row.query_specialty} (${row.public_result_count} public results)`).join(", ")}`);
  console.log("Wrote output/live-orlando-health-providers.json");
  console.log("Wrote output/live-orlando-health-providers.csv");
  console.log("Wrote output/live-orlando-health-summary.csv");

  console.log("Regenerating dashboard with live scrape page...");
  await runDemo();
}

async function runPublicSchedulingScrape(args) {
  const result = await scrapeEpicOpenScheduling({
    systems: args.systems,
    specialties: args.specialties,
    maxSpecialties: args.max_specialties ?? args.maxSpecialties,
    delayMs: args.delay_ms ?? args.delayMs ?? 150
  });

  const reviewDir = resolve(ROOT, PLAYWRIGHT_REVIEW_DIR);
  await mkdir(reviewDir, { recursive: true });
  await writeFile(resolve(reviewDir, "public-scheduling-inventory.json"), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(reviewDir, "public-scheduling-physicians.csv"), stringifyCsv(result.physicians));
  await writeFile(resolve(reviewDir, "public-scheduling-provider-departments.csv"), stringifyCsv(result.records));
  await writeFile(resolve(reviewDir, "public-scheduling-summary.csv"), stringifyCsv(result.summary));

  console.log(`Scraped ${result.summary.length} public scheduling specialties across ${result.sources.length} systems.`);
  console.log(`Captured ${result.physicians.length} public physician-specialty rows.`);
  console.log(`Captured ${result.records.length} public provider-department rows.`);
  console.log(`Systems: ${result.sources.map((row) => `${row.system} (${row.public_specialty_count} public specialties)`).join(", ")}`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-inventory.json`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-physicians.csv`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-provider-departments.csv`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-summary.csv`);
  console.log("Dashboard was not regenerated with this review data.");
}

async function runPublicSchedulingSlotScrape(args) {
  const result = await scrapeEpicOpenSchedulingSlots({
    systems: args.systems,
    flows: args.flows,
    specialties: args.specialties,
    all: args.all ?? args.full_sweep ?? args.fullSweep,
    maxSpecialties: args.max_specialties ?? args.maxSpecialties,
    maxSlotLoads: args.max_slot_loads ?? args.maxSlotLoads,
    delayMs: args.delay_ms ?? args.delayMs ?? 150,
    onProgress: (event) => {
      if (event.phase === "specialty_discovery_started") {
        console.log(`[slots] ${event.system} discovery ${event.index}/${event.total}: ${event.specialty}`);
      } else if (event.phase === "specialty_discovery_completed") {
        console.log(`[slots] ${event.system} discovery completed ${event.specialty}: ${event.flowCount} flow(s).`);
      } else if (event.phase === "target_flows_discovered") {
        console.log(`[slots] ${event.system}: discovered ${event.flowCount} flow(s).`);
      } else if (event.phase === "flow_started") {
        console.log(`[slots] ${event.system} ${event.index}/${event.total}: ${event.specialty} / ${event.appointmentType}`);
      } else if (event.phase === "flow_completed") {
        console.log(`[slots] completed ${event.flowId}: ${event.status}, ${event.slotCount} slots.`);
      }
    }
  });

  const reviewDir = resolve(ROOT, PLAYWRIGHT_REVIEW_DIR);
  await mkdir(reviewDir, { recursive: true });
  await writeFile(resolve(reviewDir, "public-scheduling-slots.json"), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(reviewDir, "public-scheduling-slots.csv"), stringifyCsv(result.slots));
  await writeFile(resolve(reviewDir, "public-scheduling-slot-runs.csv"), stringifyCsv(result.flows));

  console.log(`Scraped ${result.slots.length} public appointment slot rows across ${result.flows.length} configured flows.`);
  console.log(`Flows: ${result.flows.map((row) => `${row.flowId} (${row.status}, ${row.slotCount} slots)`).join(", ")}`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-slots.json`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-slots.csv`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/public-scheduling-slot-runs.csv`);
  console.log("Dashboard was not regenerated with this review data.");
}

async function runHcaFloridaPhysiciansScrape(args) {
  const result = await scrapeHcaFloridaPhysicians({
    pageSize: args.page_size ?? args.pageSize ?? 100,
    maxPages: args.max_pages ?? args.maxPages,
    delayMs: args.delay_ms ?? args.delayMs ?? 150
  });

  const reviewDir = resolve(ROOT, PLAYWRIGHT_REVIEW_DIR);
  await mkdir(reviewDir, { recursive: true });
  await writeFile(resolve(reviewDir, "hca-florida-orlando-new-patient-online-booking.json"), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(reviewDir, "hca-florida-orlando-new-patient-online-booking.csv"), stringifyCsv(result.records));
  await writeFile(resolve(reviewDir, "hca-florida-orlando-new-patient-online-booking-summary.csv"), stringifyCsv(result.summary));

  const summary = result.summary[0] ?? {};
  console.log(`Scraped ${summary.capturedProviderCount ?? 0} HCA Florida provider rows for Orlando, FL New Patient Online Booking.`);
  console.log(`Captured ${summary.capturedProviderLocationRowCount ?? 0} provider-location rows.`);
  console.log(`Calendar-on-website providers: ${summary.providerCountWithCalendarOnWebsite ?? 0}`);
  console.log(`Phone-only/no-calendar providers: ${summary.providerCountPhoneOnlyNoCalendar ?? 0}`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-orlando-new-patient-online-booking.json`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-orlando-new-patient-online-booking.csv`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-orlando-new-patient-online-booking-summary.csv`);
  console.log("Dashboard was not regenerated with this review data.");
}

async function runHcaFloridaSpecialtiesScrape() {
  const result = await scrapeHcaFloridaSpecialties();
  const reviewDir = resolve(ROOT, PLAYWRIGHT_REVIEW_DIR);
  await mkdir(reviewDir, { recursive: true });
  await writeFile(resolve(reviewDir, "hca-florida-specialties-catalog.json"), `${JSON.stringify(result, null, 2)}\n`);
  await writeFile(resolve(reviewDir, "hca-florida-specialties-catalog.csv"), stringifyCsv(result.records));
  await writeFile(resolve(reviewDir, "hca-florida-specialties-catalog-summary.csv"), stringifyCsv(result.summary));

  const summary = result.summary[0] ?? {};
  console.log(`Scraped ${summary.primarySpecialtyCount ?? 0} HCA primary specialties and ${summary.relatedSpecialtyCount ?? 0} related specialties.`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-specialties-catalog.json`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-specialties-catalog.csv`);
  console.log(`Wrote ${PLAYWRIGHT_REVIEW_DIR}/hca-florida-specialties-catalog-summary.csv`);

  console.log("Regenerating dashboard and network specialty coverage master...");
  await runDemo();
}

async function writeOutputs({ records, summary, marketAnalysis, liveCompetitorData, publicAccessData }) {
  await ensureOutputDir();
  await writeFile(resolve(ROOT, "output/availability-summary.json"), `${JSON.stringify({ summary, records, marketAnalysis, publicAccessData }, null, 2)}\n`);
  await writeFile(resolve(ROOT, "output/availability-summary.csv"), stringifyCsv(summary));
  if (marketAnalysis) {
    await writeFile(resolve(ROOT, "output/market-analysis.json"), `${JSON.stringify(marketAnalysis, null, 2)}\n`);
  }
  if (publicAccessData) {
    const orlandoMasterRecords = publicAccessData.orlandoMasterRecords ?? publicAccessData.dashboardIntegratedRecords ?? [];
    const derivedOutputs = publicAccessData.derivedOutputs ?? buildProviderAccessDerivedOutputs(orlandoMasterRecords);
    await writeFile(resolve(ROOT, "output/public-access-data.json"), `${JSON.stringify(publicAccessData, null, 2)}\n`);
    await writeFile(resolve(ROOT, "output/public-access-integrated.json"), `${JSON.stringify(publicAccessData.integratedRecords ?? [], null, 2)}\n`);
    await writeFile(resolve(ROOT, "output/public-access-integrated.csv"), stringifyCsv(publicAccessData.integratedRecords ?? []));
    await writeFile(resolve(ROOT, "output/public-access-orlando-integrated.json"), `${JSON.stringify(publicAccessData.orlandoIntegratedRecords ?? [], null, 2)}\n`);
    await writeFile(resolve(ROOT, "output/public-access-orlando-integrated.csv"), stringifyCsv(publicAccessData.orlandoIntegratedRecords ?? []));
    await writeFile(resolve(ROOT, ORLANDO_MASTER_ACCESS_JSON_FILE), `${JSON.stringify(orlandoMasterRecords, null, 2)}\n`);
    await writeFile(resolve(ROOT, ORLANDO_FAIR_COMPARISON_FILE), stringifyCsv(derivedOutputs.fairComparisonRecords));
    await writeFile(resolve(ROOT, ORLANDO_SPECIALTY_11_QUARANTINE_FILE), stringifyCsv(derivedOutputs.specialty11QuarantineRecords));
    await writeFile(resolve(ROOT, ORLANDO_HCA_BOOKING_SIGNAL_FILE), stringifyCsv(derivedOutputs.hcaBookingSignalOnlyRecords));
    await writeFile(resolve(ROOT, ORLANDO_PROVIDER_ACCESS_QA_FILE), stringifyCsv(derivedOutputs.qaSummaryRows));
    await writeFile(resolve(ROOT, ORLANDO_PROVIDER_ACCESS_QA_MARKDOWN_FILE), derivedOutputs.qaSummaryMarkdown);
    await writeFile(resolve(ROOT, ORLANDO_SPECIALTY_COVERAGE_MASTER_FILE), stringifyCsv(publicAccessData.specialtyCoverageMasterRecords ?? []));
    await writeFile(resolve(ROOT, ORLANDO_SPECIALTY_COVERAGE_SUMMARY_FILE), stringifyCsv(publicAccessData.specialtyCoverageSummaryRows ?? []));
    await writeFileUnlessBusy(resolve(ROOT, ORLANDO_MASTER_ACCESS_FILE), stringifyCsv(orlandoMasterRecords));
  }
  await writeFile(resolve(ROOT, "output/dashboard.html"), renderDashboard(summary, records, new Date().toISOString(), marketAnalysis, liveCompetitorData, publicAccessData));
}

async function ensureOutputDir() {
  await mkdir(resolve(ROOT, "output"), { recursive: true });
}

async function writeFileUnlessBusy(path, contents) {
  try {
    await writeFile(path, contents);
    return true;
  } catch (error) {
    if (error.code === "EBUSY") {
      console.warn(`Skipped locked output file: ${path}`);
      return false;
    }
    throw error;
  }
}

async function loadLiveCompetitorData() {
  try {
    return JSON.parse(await readFile(resolve(ROOT, "output/live-orlando-health-providers.json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

async function loadPublicAccessData() {
  const reviewDir = resolve(ROOT, PLAYWRIGHT_REVIEW_DIR);
  const [slotRuns, slots, hcaSummary, hcaRecords, hcaSpecialtyCatalogRecords] = await Promise.all([
    readOptionalCsv(resolve(reviewDir, "public-scheduling-slot-runs.csv")),
    readOptionalCsv(resolve(reviewDir, "public-scheduling-slots.csv")),
    readOptionalCsv(resolve(reviewDir, "hca-florida-orlando-new-patient-online-booking-summary.csv")),
    readOptionalCsv(resolve(reviewDir, "hca-florida-orlando-new-patient-online-booking.csv")),
    readOptionalCsv(resolve(reviewDir, "hca-florida-specialties-catalog.csv"))
  ]);

  if (!slotRuns && !slots && !hcaSummary && !hcaRecords && !hcaSpecialtyCatalogRecords) {
    return null;
  }

  const safeSlotRuns = slotRuns ?? [];
  const safeSlots = slots ?? [];
  const safeHcaSummary = hcaSummary ?? [];
  const safeHcaRecords = hcaRecords ?? [];
  const safeHcaSpecialtyCatalogRecords = hcaSpecialtyCatalogRecords ?? [];
  const integratedRecords = buildPublicAccessIntegratedRecords({
    slots: safeSlots,
    hcaRecords: safeHcaRecords
  });
  const orlandoMasterRecords = integratedRecords
    .filter(isOrlandoMarketRecord)
    .map((record) => ({
      ...record,
      dashboardMarket: "Orlando",
      orlandoMarketSegment: orlandoMarketSegment(record.zip)
    }))
    .map((record) => projectRecord(record, ORLANDO_MASTER_COLUMNS));
  const orlandoIntegratedRecords = orlandoMasterRecords;
  const orlandoSlots = safeSlots.filter(isOrlandoMarketRecord);
  const orlandoHcaRecords = safeHcaRecords.filter(isOrlandoMarketRecord);
  const orlandoSlotRuns = summarizeSlotRunsForScope(safeSlotRuns, orlandoSlots);
  const orlandoFairComparisonSlots = orlandoSlots.filter(isFairComparisonRecord);
  const orlandoFairComparisonSlotRuns = summarizeSlotRunsForScope(safeSlotRuns, orlandoFairComparisonSlots);
  const derivedOutputs = buildProviderAccessDerivedOutputs(orlandoMasterRecords);
  const specialtyCoverage = buildSpecialtyCoverageMaster({
    orlandoMasterRecords: [
      ...derivedOutputs.fairComparisonRecords,
      ...derivedOutputs.hcaBookingSignalOnlyRecords
    ],
    hcaSpecialtyCatalogRecords: safeHcaSpecialtyCatalogRecords
  });

  return {
    kind: "public_access_review_layer",
    sourceDirectory: PLAYWRIGHT_REVIEW_DIR,
    dashboardScope: "Orlando market ZIP prefixes 327/328/347",
    orlandoMasterFile: ORLANDO_MASTER_ACCESS_FILE,
    orlandoMasterJsonFile: ORLANDO_MASTER_ACCESS_JSON_FILE,
    orlandoMasterColumns: ORLANDO_MASTER_COLUMNS,
    slotRuns: safeSlotRuns,
    slots: safeSlots,
    hcaSummary: safeHcaSummary,
    hcaRecords: safeHcaRecords,
    hcaSpecialtyCatalogRecords: safeHcaSpecialtyCatalogRecords,
    integratedRecords,
    orlandoSlotRuns,
    orlandoSlots,
    orlandoHcaRecords,
    orlandoMasterRecords,
    orlandoIntegratedRecords,
    dashboardSlotRuns: orlandoSlotRuns,
    dashboardSlots: orlandoSlots,
    dashboardComparisonSlotRuns: orlandoFairComparisonSlotRuns,
    dashboardComparisonSlots: orlandoFairComparisonSlots,
    dashboardHcaRecords: orlandoHcaRecords,
    dashboardIntegratedRecords: orlandoMasterRecords,
    fairComparisonRecords: derivedOutputs.fairComparisonRecords,
    specialty11QuarantineRecords: derivedOutputs.specialty11QuarantineRecords,
    hcaBookingSignalOnlyRecords: derivedOutputs.hcaBookingSignalOnlyRecords,
    qaSummaryRows: derivedOutputs.qaSummaryRows,
    derivedOutputs,
    specialtyCoverageMasterFile: ORLANDO_SPECIALTY_COVERAGE_MASTER_FILE,
    specialtyCoverageSummaryFile: ORLANDO_SPECIALTY_COVERAGE_SUMMARY_FILE,
    specialtyCoverageMasterRecords: specialtyCoverage.coverageRows,
    specialtyCoverageSummaryRows: specialtyCoverage.summaryRows,
    notes: [
      "AdventHealth and Orlando Health rows include real public appointment slot times from anonymous Epic OpenScheduling.",
      "Appointment metrics compare AdventHealth and Orlando Health using only real dated online appointment times found in the same 13-day window.",
      "Rows where specialty = 11 are quarantined as bad/unknown specialty values until verified.",
      "HCA Florida rows show specialty and location presence only unless real appointment slot times are verified.",
      "HCA Florida specialties-page rows are included in the network specialty coverage master as catalog presence, not appointment availability.",
      `The dashboard is fed by ${ORLANDO_MASTER_ACCESS_FILE}, with derived QA outputs written for appointment comparison, specialty review, and HCA presence review.`,
      "The dashboard uses an Orlando-market slice of the full public scrape based on 327/328/347 ZIP prefixes.",
      "Review layer is loaded into the dashboard from quarantined CSVs and is not merged into operational baseline data."
    ]
  };
}

function buildPublicAccessIntegratedRecords({ slots, hcaRecords }) {
  return [
    ...slots.map(normalizeSlotAccessRecord),
    ...hcaRecords.map(normalizeHcaAccessRecord)
  ];
}

function normalizeSlotAccessRecord(row) {
  return {
    dataset: "public_access_integrated",
    recordType: "appointment_slot",
    sourceSystem: row.system || "",
    displaySystem: displaySystemName(row),
    market: row.market || inferMarketFromSlot(row),
    scope: row.market === "Systemwide" ? "Systemwide public flow" : "Orlando public flow",
    flowId: row.flowId || "",
    sourceType: row.sourceType || "epic_open_scheduling_public_slots",
    specialty: row.specialty || row.providerSpecialties || "",
    appointmentType: row.appointmentType || row.reasonForVisit || "",
    reasonForVisit: row.reasonForVisit || "",
    organizationAnswer: row.organizationAnswer || "",
    medicaidAnswer: row.medicaidAnswer || "",
    locationSelection: row.locationSelection || "",
    providerName: row.providerName || "",
    providerCredentials: row.providerCredentials || "",
    providerIdentifier: row.providerPublicId || "",
    providerNpi: "",
    providerGender: row.providerGender || "",
    providerLanguages: row.providerLanguages || "",
    locationName: row.locationName || "",
    address: row.address || "",
    city: row.city || "",
    state: row.state || "",
    zip: row.zip || "",
    orlandoMarketSegment: orlandoMarketSegment(row.zip),
    phone: row.phone || "",
    distanceMilesFromOrlando: "",
    hasActualAppointmentTime: Boolean(row.dateString && row.timeString),
    dateString: row.dateString || "",
    timeString: row.timeString || "",
    timeZone: row.timeZone || "",
    appointmentDateTimeUtc: row.displayDateTimeUtc || "",
    daysAhead: row.daysAhead || "",
    lengthInMinutes: row.lengthInMinutes || "",
    calendarOnWebsite: true,
    calendarType: "actual_slot_time",
    onlineSchedulingUrl: row.profileUrl || "",
    profileUrl: row.profileUrl || "",
    imageUrl: row.imageUrl || "",
    publicAccessStatus: row.dateString && row.timeString ? "actual_appointment_time_captured" : "slot_row_without_time",
    comparabilityNote: "Real public appointment time captured from Epic OpenScheduling.",
    sourceUrl: row.sourceUrl || "",
    scrapedAt: row.scrapedAt || ""
  };
}

function normalizeHcaAccessRecord(row) {
  const hasCalendar = truthyString(row.calendarOnWebsite) || truthyString(row.anyLocationCalendarOnWebsite);
  return {
    dataset: "public_access_integrated",
    recordType: "provider_calendar_signal",
    sourceSystem: row.system || "HCA Florida",
    displaySystem: "HCA Florida",
    market: row.market || "Orlando",
    scope: "Orlando search query; HCA Florida may return statewide provider rows",
    flowId: row.flowId || "hca-florida-orlando-new-patient-online-booking-a-z",
    sourceType: row.sourceType || "hca_florida_public_provider_search",
    specialty: row.primarySpecialty || row.providerSpecialties || "",
    appointmentType: "New Patient Online Booking filter",
    reasonForVisit: "",
    organizationAnswer: "",
    medicaidAnswer: "",
    locationSelection: row.searchLocation || "Orlando, FL",
    providerName: row.providerName || "",
    providerCredentials: row.providerCredentials || "",
    providerIdentifier: row.providerNpi || "",
    providerNpi: row.providerNpi || "",
    providerGender: row.providerGender || "",
    providerLanguages: row.providerLanguages || "",
    locationName: row.locationName || "",
    address: row.address || "",
    city: row.city || "",
    state: row.state || "",
    zip: row.zip || "",
    orlandoMarketSegment: orlandoMarketSegment(row.zip),
    phone: row.phone || row.relatedContactCenterPhoneNumber || "",
    distanceMilesFromOrlando: row.distanceMilesFromOrlando || "",
    hasActualAppointmentTime: false,
    dateString: "",
    timeString: "",
    timeZone: "",
    appointmentDateTimeUtc: "",
    daysAhead: "",
    lengthInMinutes: "",
    calendarOnWebsite: hasCalendar,
    calendarType: row.calendarType || (hasCalendar ? "calendar_signal" : "none_phone_only"),
    onlineSchedulingUrl: row.onlineSchedulingUrl || row.website || "",
    profileUrl: row.profileUrl || "",
    imageUrl: row.imageUrl || "",
    publicAccessStatus: hasCalendar ? "calendar_or_online_booking_signal_only" : "phone_only_no_calendar_time",
    comparabilityNote: "No HCA appointment slot time captured; row represents provider phone plus public calendar/online-booking signal.",
    sourceUrl: row.sourceUrl || "",
    scrapedAt: row.scrapedAt || ""
  };
}

function displaySystemName(row) {
  const flowId = String(row.flowId ?? "").toLowerCase();
  const appointmentType = String(row.appointmentType ?? "").toLowerCase();
  if (flowId.includes("fmc") || flowId.includes("florida-medical-clinic") || appointmentType.includes("florida medical clinic")) {
    return "Florida Medical Clinic Orlando Health";
  }
  return row.system || "";
}

function inferMarketFromSlot(row) {
  if (row.sourceUrl?.includes("orlandohealth")) {
    return "Orlando";
  }
  return row.locationSelection === "Any location" ? "Systemwide" : "";
}

function isOrlandoMarketRecord(row) {
  const zip = String(row.zip ?? "");
  return ORLANDO_MARKET_ZIP_PREFIXES.some((prefix) => zip.startsWith(prefix));
}

function orlandoMarketSegment(zip) {
  const value = String(zip ?? "");
  if (value.startsWith("328")) {
    return "Orlando core";
  }
  if (value.startsWith("327")) {
    return "North Orlando / Seminole";
  }
  if (value.startsWith("347")) {
    return "West and south Orlando";
  }
  return "";
}

function summarizeSlotRunsForScope(slotRuns, slots) {
  const slotsByFlow = new Map();
  for (const slot of slots) {
    if (!slotsByFlow.has(slot.flowId)) {
      slotsByFlow.set(slot.flowId, []);
    }
    slotsByFlow.get(slot.flowId).push(slot);
  }

  return slotRuns
    .map((run) => {
      const scopedSlots = slotsByFlow.get(run.flowId) ?? [];
      if (scopedSlots.length === 0 && run.status === "slots_captured") {
        return null;
      }
      const sortedSlots = [...scopedSlots].sort((left, right) =>
        String(left.displayDateTimeUtc || `${left.dateString} ${left.timeString}`)
          .localeCompare(String(right.displayDateTimeUtc || `${right.dateString} ${right.timeString}`))
      );
      const firstSlot = sortedSlots[0] ?? {};
      return {
        ...run,
        market: "Orlando",
        locationSelection: "Orlando market ZIP prefixes 327/328/347",
        slotCount: scopedSlots.length,
        providerCount: uniqueValues(scopedSlots.map((row) => row.providerPublicId)).length,
        departmentCount: uniqueValues(scopedSlots.map((row) => row.departmentPublicId)).length,
        earliestDate: firstSlot.dateString ?? "",
        earliestTime: firstSlot.timeString ?? "",
        earliestTimeZone: firstSlot.timeZone ?? ""
      };
    })
    .filter(Boolean);
}

function uniqueValues(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

function projectRecord(record, columns) {
  const projected = {};
  for (const column of columns) {
    projected[column] = record[column] ?? "";
  }
  return projected;
}

function truthyString(value) {
  return value === true || String(value).toLowerCase() === "true" || String(value).toLowerCase() === "yes";
}

async function readOptionalCsv(path) {
  try {
    return parseCsv(await readFile(path, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function parseArgs(values) {
  const args = {};
  for (let index = 0; index < values.length; index += 1) {
    const token = values[index];
    if (!token.startsWith("--")) {
      continue;
    }

    const key = token.slice(2).replaceAll("-", "_");
    const next = values[index + 1];
    if (!next || next.startsWith("--")) {
      args[key] = true;
    } else {
      args[key] = next;
      index += 1;
    }
  }
  return args;
}

function printHelp() {
  console.log(`Competitor Availability Prototype

Commands:
  node src/index.js demo
  node src/index.js scrape --fixture fixtures/orlando-health-search.html --competitor "Orlando Health"
  node src/index.js scrape --live --url "https://www.orlandohealth.com/physician-finder" --competitor "Orlando Health"
  node src/index.js scrape:orlando-health-api --max-pages 2 --page-size 25
  node src/index.js scrape:public-scheduling --systems AdventHealth,Orlando
  node src/index.js scrape:public-slots
  node src/index.js scrape:hca-florida
  node src/index.js scrape:hca-specialties
`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
