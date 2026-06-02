export const FAIR_COMPARISON_DAYS = 13;
export const EXPANDED_COMPARISON_DAYS = 100;

export const ORLANDO_FAIR_COMPARISON_FILE = "output/orlando-ah-oh-13-day-appointment-comparison.csv";
export const ORLANDO_EXPANDED_COMPARISON_FILE = "output/orlando-ah-oh-expanded-100-day-appointment-comparison.csv";
export const ORLANDO_SPECIALTY_11_QUARANTINE_FILE = "output/orlando-specialty-11-quarantine.csv";
export const ORLANDO_HCA_BOOKING_SIGNAL_FILE = "output/orlando-hca-booking-signal-only.csv";
export const ORLANDO_PROVIDER_ACCESS_QA_FILE = "output/orlando-provider-access-qa-summary.csv";
export const ORLANDO_PROVIDER_ACCESS_QA_MARKDOWN_FILE = "output/orlando-provider-access-qa-summary.md";

export function buildProviderAccessDerivedOutputs(records) {
  const safeRecords = records ?? [];
  const specialty11QuarantineRecords = safeRecords.filter(isSpecialty11Record);
  const usableRecords = safeRecords.filter((row) => !isSpecialty11Record(row));
  const fairComparisonRecords = usableRecords.filter(isFairComparisonRecord);
  const hcaBookingSignalOnlyRecords = usableRecords.filter(isHcaBookingSignalOnlyRecord);
  const qaSummaryRows = buildQaSummaryRows({
    allRecords: safeRecords,
    fairComparisonRecords,
    specialty11QuarantineRecords,
    hcaBookingSignalOnlyRecords
  });
  const qaSummaryMarkdown = buildQaSummaryMarkdown(qaSummaryRows);

  return {
    fairComparisonRecords,
    specialty11QuarantineRecords,
    hcaBookingSignalOnlyRecords,
    qaSummaryRows,
    qaSummaryMarkdown
  };
}

export function isFairComparisonRecord(row) {
  return isComparisonRecordWithinDays(row, FAIR_COMPARISON_DAYS);
}

export function isExpandedComparisonRecord(row) {
  return isComparisonRecordWithinDays(row, EXPANDED_COMPARISON_DAYS);
}

export function isComparisonRecordWithinDays(row, dayLimit) {
  return hasActualAppointmentTime(row)
    && daysAheadNumber(row) <= dayLimit
    && !isSpecialty11Record(row)
    && isAdventHealthOrOrlandoHealth(row);
}

export function isSpecialty11Record(row) {
  return String(row?.specialty ?? "").trim() === "11";
}

export function isHcaBookingSignalOnlyRecord(row) {
  return isHcaRecord(row) && !hasActualAppointmentTime(row);
}

export function hasActualAppointmentTime(row) {
  return truthyValue(row?.hasActualAppointmentTime) || Boolean(row?.dateString && row?.timeString);
}

export function comparabilityStatus(row) {
  if (isSpecialty11Record(row)) {
    return "quarantined_specialty_11";
  }
  if (isFairComparisonRecord(row)) {
    return "fair_13_day_ah_oh_actual_slot";
  }

  const hasSlotTime = hasActualAppointmentTime(row);
  const daysAhead = daysAheadNumber(row);

  if (isAdventHealthOrOrlandoHealth(row) && hasSlotTime && daysAhead > FAIR_COMPARISON_DAYS) {
    return "excluded_ah_oh_actual_slot_outside_13_days";
  }
  if (isAdventHealthOrOrlandoHealth(row) && hasSlotTime && !Number.isFinite(daysAhead)) {
    return "excluded_ah_oh_actual_slot_missing_daysAhead";
  }
  if (isAdventHealthOrOrlandoHealth(row) && !hasSlotTime) {
    return "excluded_ah_oh_no_actual_slot_time";
  }
  if (isHcaRecord(row) && !hasSlotTime) {
    return "hca_booking_signal_only";
  }
  if (isHcaRecord(row) && hasSlotTime) {
    return "hca_actual_slot_requires_review_before_comparison";
  }
  return "excluded_other_system_or_inventory";
}

function buildQaSummaryRows({
  allRecords,
  fairComparisonRecords,
  specialty11QuarantineRecords,
  hcaBookingSignalOnlyRecords
}) {
  return [
    ...outputTotalRows({
      allRecords,
      fairComparisonRecords,
      specialty11QuarantineRecords,
      hcaBookingSignalOnlyRecords
    }),
    ...countRows({
      qaSection: "fair_comparison_by_system",
      outputDataset: "fair_13_day_ah_oh_comparison",
      records: fairComparisonRecords,
      keyFn: (row) => ({ system: systemName(row) })
    }),
    ...countRows({
      qaSection: "fair_comparison_by_specialty",
      outputDataset: "fair_13_day_ah_oh_comparison",
      records: fairComparisonRecords,
      keyFn: (row) => ({ specialty: specialtyName(row) })
    }),
    ...countRows({
      qaSection: "master_by_slot_comparability_status",
      outputDataset: "orlando_master_provider_access",
      records: allRecords,
      keyFn: (row) => ({ slotComparabilityStatus: comparabilityStatus(row) })
    }),
    ...countRows({
      qaSection: "hca_booking_signal_by_specialty",
      outputDataset: "hca_booking_signal_only",
      records: hcaBookingSignalOnlyRecords,
      keyFn: (row) => ({ specialty: specialtyName(row) })
    }),
    ...countRows({
      qaSection: "specialty_11_quarantine_by_system",
      outputDataset: "specialty_11_quarantine",
      records: specialty11QuarantineRecords,
      keyFn: (row) => ({ system: systemName(row) })
    })
  ];
}

function outputTotalRows({
  allRecords,
  fairComparisonRecords,
  specialty11QuarantineRecords,
  hcaBookingSignalOnlyRecords
}) {
  return [
    qaRow({
      qaSection: "output_totals",
      outputDataset: "orlando_master_provider_access",
      rowCount: allRecords.length
    }),
    qaRow({
      qaSection: "output_totals",
      outputDataset: "fair_13_day_ah_oh_comparison",
      rowCount: fairComparisonRecords.length
    }),
    qaRow({
      qaSection: "output_totals",
      outputDataset: "specialty_11_quarantine",
      rowCount: specialty11QuarantineRecords.length
    }),
    qaRow({
      qaSection: "output_totals",
      outputDataset: "hca_booking_signal_only",
      rowCount: hcaBookingSignalOnlyRecords.length
    })
  ];
}

function countRows({ qaSection, outputDataset, records, keyFn }) {
  const counts = new Map();
  for (const record of records) {
    const keyParts = keyFn(record);
    const key = [
      keyParts.system ?? "",
      keyParts.specialty ?? "",
      keyParts.slotComparabilityStatus ?? ""
    ].join("\u001f");
    counts.set(key, {
      ...keyParts,
      rowCount: (counts.get(key)?.rowCount ?? 0) + 1
    });
  }

  return [...counts.values()]
    .sort((left, right) =>
      right.rowCount - left.rowCount
      || String(left.system ?? "").localeCompare(String(right.system ?? ""))
      || String(left.specialty ?? "").localeCompare(String(right.specialty ?? ""))
      || String(left.slotComparabilityStatus ?? "").localeCompare(String(right.slotComparabilityStatus ?? ""))
    )
    .map((row) => qaRow({
      qaSection,
      outputDataset,
      system: row.system,
      specialty: row.specialty,
      slotComparabilityStatus: row.slotComparabilityStatus,
      rowCount: row.rowCount
    }));
}

function qaRow({
  qaSection,
  outputDataset,
  system = "",
  specialty = "",
  slotComparabilityStatus = "",
  rowCount
}) {
  return {
    qaSection,
    outputDataset,
    system,
    specialty,
    slotComparabilityStatus,
    rowCount
  };
}

function buildQaSummaryMarkdown(rows) {
  const totals = rows.filter((row) => row.qaSection === "output_totals");
  const fairBySystem = rows.filter((row) => row.qaSection === "fair_comparison_by_system");
  const statusRows = rows.filter((row) => row.qaSection === "master_by_slot_comparability_status");
  const fairSpecialtyRows = rows.filter((row) => row.qaSection === "fair_comparison_by_specialty");

  return [
    "# Orlando Provider Access QA Summary",
    "",
    `Appointment comparison rule: AdventHealth and Orlando Health only, real dated online appointment times only, same ${FAIR_COMPARISON_DAYS}-day window.`,
    "Rows with the unverified specialty value 11 are held out for review instead of being mapped to a service line.",
    "HCA is shown as specialty and location presence only unless real slot date/time fields are verified.",
    "",
    "## Output Row Counts",
    markdownTable(["Output", "Rows"], totals.map((row) => [row.outputDataset, row.rowCount])),
    "",
    "## Appointment Comparison By System",
    markdownTable(["System", "Rows"], fairBySystem.map((row) => [row.system, row.rowCount])),
    "",
    "## Slot / Comparability Status",
    markdownTable(["Status", "Rows"], statusRows.map((row) => [row.slotComparabilityStatus, row.rowCount])),
    "",
    "## Appointment Comparison By Specialty",
    markdownTable(["Specialty", "Rows"], fairSpecialtyRows.map((row) => [row.specialty, row.rowCount])),
    ""
  ].join("\n");
}

function markdownTable(headers, rows) {
  const renderedRows = rows.length > 0 ? rows : [["n/a", 0]];
  return [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...renderedRows.map((row) => `| ${row.map((value) => String(value ?? "")).join(" | ")} |`)
  ].join("\n");
}

function isAdventHealthOrOrlandoHealth(row) {
  const system = systemName(row);
  return system === "AdventHealth"
    || system === "Orlando Health"
    || system === "Florida Medical Clinic Orlando Health"
    || system === "FHV";
}

function isHcaRecord(row) {
  return systemName(row).toLowerCase().includes("hca");
}

function systemName(row) {
  return String(row?.displaySystem || row?.sourceSystem || row?.system || "Unknown").trim() || "Unknown";
}

function specialtyName(row) {
  return String(row?.specialty || "Unknown").trim() || "Unknown";
}

function daysAheadNumber(row) {
  const value = Number.parseFloat(String(row?.daysAhead ?? "").trim());
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function truthyValue(value) {
  return value === true || ["true", "yes", "1"].includes(String(value).trim().toLowerCase());
}
