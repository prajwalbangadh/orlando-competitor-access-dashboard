export const ORLANDO_SPECIALTY_COVERAGE_MASTER_FILE = "output/orlando-network-specialty-coverage-master.csv";
export const ORLANDO_SPECIALTY_COVERAGE_SUMMARY_FILE = "output/orlando-network-specialty-coverage-summary.csv";

const COVERAGE_DATASET = "orlando_network_specialty_coverage_master";

export function buildSpecialtyCoverageMaster({ orlandoMasterRecords = [], hcaSpecialtyCatalogRecords = [] } = {}) {
  const accessCoverageRows = aggregateAccessCoverage(orlandoMasterRecords);
  const hcaCatalogCoverageRows = hcaSpecialtyCatalogRecords.map(normalizeHcaCatalogCoverageRow);
  const coverageRows = [...accessCoverageRows, ...hcaCatalogCoverageRows];
  const summaryRows = buildCoverageSummaryRows(coverageRows);

  return {
    coverageRows,
    summaryRows
  };
}

function aggregateAccessCoverage(records) {
  const groups = new Map();

  for (const record of records) {
    const specialty = String(record.specialty ?? "").trim();
    if (!specialty || specialty === "11") {
      continue;
    }

    const system = String(record.displaySystem || record.sourceSystem || "").trim();
    if (!system) {
      continue;
    }

    const recordType = String(record.recordType || "");
    const coverageSource = recordType === "appointment_slot"
      ? "public_appointment_slot_capture"
      : "provider_calendar_signal_capture";
    const key = [system, specialty, coverageSource].join("\u001f");

    if (!groups.has(key)) {
      groups.set(key, {
        dataset: COVERAGE_DATASET,
        recordType: recordType === "appointment_slot" ? "network_specialty_access_slots" : "network_specialty_provider_signal",
        system,
        displaySystem: system,
        market: record.market || "",
        dashboardMarket: record.dashboardMarket || "",
        specialty,
        parentSpecialty: "",
        coverageSource,
        coverageStatus: recordType === "appointment_slot" ? "actual_public_slot_rows" : "booking_signal_or_provider_inventory",
        appointmentComparisonEligible: system === "AdventHealth" || system === "Orlando Health",
        hasActualAppointmentTime: false,
        maxDaysAheadIncluded: "",
        slotRowCount: 0,
        providerCount: 0,
        locationCount: 0,
        bookingSignalRowCount: 0,
        catalogPrimaryRowCount: 0,
        catalogRelatedRowCount: 0,
        catalogRelatedSpecialtyCount: 0,
        sourceUrl: record.sourceUrl || "",
        scrapedAt: record.scrapedAt || "",
        note: ""
      });
    }

    const group = groups.get(key);
    const hasTime = truthy(record.hasActualAppointmentTime) || Boolean(record.dateString && record.timeString);
    group.hasActualAppointmentTime = group.hasActualAppointmentTime || hasTime;
    group.slotRowCount += hasTime ? 1 : 0;
    group.bookingSignalRowCount += recordType === "provider_calendar_signal" ? 1 : 0;
    addUnique(group, "providers", record.providerIdentifier || record.providerNpi || record.providerName);
    addUnique(group, "locations", record.locationName || record.address);
    const daysAhead = Number.parseFloat(String(record.daysAhead ?? ""));
    if (Number.isFinite(daysAhead)) {
      group.maxDaysAheadIncluded = group.maxDaysAheadIncluded === ""
        ? daysAhead
        : Math.max(Number(group.maxDaysAheadIncluded), daysAhead);
    }
  }

  return [...groups.values()].map(finalizeCoverageGroup);
}

function normalizeHcaCatalogCoverageRow(record) {
  const primary = record.recordType === "hca_specialty_catalog_primary";
  return {
    dataset: COVERAGE_DATASET,
    recordType: primary ? "network_specialty_catalog_primary" : "network_specialty_catalog_related",
    system: "HCA Florida",
    displaySystem: "HCA Florida",
    market: record.market || "Florida",
    dashboardMarket: "Orlando",
    specialty: record.specialty || "",
    parentSpecialty: record.parentSpecialty || "",
    coverageSource: "hca_florida_specialties_catalog",
    coverageStatus: primary ? "catalog_primary_specialty" : "catalog_related_specialty",
    appointmentComparisonEligible: false,
    hasActualAppointmentTime: false,
    maxDaysAheadIncluded: "",
    slotRowCount: 0,
    providerCount: 0,
    locationCount: 0,
    bookingSignalRowCount: 0,
    catalogPrimaryRowCount: primary ? 1 : 0,
    catalogRelatedRowCount: primary ? 0 : 1,
    catalogRelatedSpecialtyCount: Number(record.relatedSpecialtyCount) || 0,
    sourceUrl: record.specialtyUrl || record.sourceUrl || "",
    scrapedAt: record.scrapedAt || "",
    note: "HCA specialty catalog only; not appointment availability."
  };
}

function buildCoverageSummaryRows(coverageRows) {
  const groups = new Map();
  for (const row of coverageRows) {
    const key = [row.system, row.coverageSource].join("\u001f");
    if (!groups.has(key)) {
      groups.set(key, {
        system: row.system,
        coverageSource: row.coverageSource,
        specialtyCount: 0,
        actualSlotSpecialtyCount: 0,
        catalogSpecialtyCount: 0,
        providerSignalSpecialtyCount: 0,
        slotRowCount: 0,
        providerCount: 0,
        locationCount: 0,
        bookingSignalRowCount: 0
      });
    }
    const group = groups.get(key);
    group.specialtyCount += 1;
    group.actualSlotSpecialtyCount += row.hasActualAppointmentTime ? 1 : 0;
    group.catalogSpecialtyCount += row.coverageSource === "hca_florida_specialties_catalog" ? 1 : 0;
    group.providerSignalSpecialtyCount += row.coverageSource === "provider_calendar_signal_capture" ? 1 : 0;
    group.slotRowCount += Number(row.slotRowCount) || 0;
    group.providerCount += Number(row.providerCount) || 0;
    group.locationCount += Number(row.locationCount) || 0;
    group.bookingSignalRowCount += Number(row.bookingSignalRowCount) || 0;
  }

  return [...groups.values()].sort((left, right) =>
    left.system.localeCompare(right.system) || left.coverageSource.localeCompare(right.coverageSource)
  );
}

function finalizeCoverageGroup(group) {
  const providerCount = group.providers?.size ?? 0;
  const locationCount = group.locations?.size ?? 0;
  delete group.providers;
  delete group.locations;

  return {
    ...group,
    hasActualAppointmentTime: Boolean(group.hasActualAppointmentTime),
    maxDaysAheadIncluded: group.maxDaysAheadIncluded,
    providerCount,
    locationCount,
    appointmentComparisonEligible: Boolean(group.appointmentComparisonEligible),
    note: group.recordType === "network_specialty_access_slots"
      ? "Actual public appointment slot coverage from the clean 13-day AH/OH comparison dataset."
      : "Provider/calendar signal only; not actual appointment availability."
  };
}

function addUnique(group, field, value) {
  if (!value) {
    return;
  }
  if (!group[field]) {
    group[field] = new Set();
  }
  group[field].add(value);
}

function truthy(value) {
  return value === true || ["true", "yes", "1"].includes(String(value).trim().toLowerCase());
}
