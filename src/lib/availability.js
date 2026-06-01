const MONTHS = new Map([
  ["jan", 0],
  ["january", 0],
  ["feb", 1],
  ["february", 1],
  ["mar", 2],
  ["march", 2],
  ["apr", 3],
  ["april", 3],
  ["may", 4],
  ["jun", 5],
  ["june", 5],
  ["jul", 6],
  ["july", 6],
  ["aug", 7],
  ["august", 7],
  ["sep", 8],
  ["sept", 8],
  ["september", 8],
  ["oct", 9],
  ["october", 9],
  ["nov", 10],
  ["november", 10],
  ["dec", 11],
  ["december", 11]
]);

export function parseDate(value, now = new Date()) {
  if (!value) {
    return null;
  }

  const text = String(value).trim().replace(/\s+/g, " ");
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return normalizeDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }

  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const year = slash[3].length === 2 ? 2000 + Number(slash[3]) : Number(slash[3]);
    return normalizeDate(year, Number(slash[1]) - 1, Number(slash[2]));
  }

  const namedMonth = text.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,\s*|\s+)(\d{4})$/);
  if (namedMonth) {
    const month = MONTHS.get(namedMonth[1].toLowerCase());
    if (month !== undefined) {
      return normalizeDate(Number(namedMonth[3]), month, Number(namedMonth[2]));
    }
  }

  const relative = text.toLowerCase();
  if (relative === "today") {
    return toIsoDate(now);
  }
  if (relative === "tomorrow") {
    const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    return toIsoDate(tomorrow);
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.valueOf())) {
    return toIsoDate(parsed);
  }

  return null;
}

export function summarizeAvailability(records, ourBaseline) {
  const bySpecialty = new Map();

  for (const record of records) {
    const specialty = normalizeSpecialty(record.specialty);
    if (!specialty) {
      continue;
    }

    if (!bySpecialty.has(specialty)) {
      bySpecialty.set(specialty, []);
    }
    bySpecialty.get(specialty).push({
      ...record,
      specialty,
      appointmentDates: uniqueSortedDates(record.appointmentDates)
    });
  }

  const baselineBySpecialty = new Map(
    ourBaseline.map((row) => [normalizeSpecialty(row.specialty), row])
  );

  return [...bySpecialty.entries()]
    .map(([specialty, specialtyRecords]) => {
      const allDates = uniqueSortedDates(specialtyRecords.flatMap((record) => record.appointmentDates));
      const earliest = allDates[0] ?? null;
      const thirdNext = allDates[2] ?? null;
      const bestProvider = specialtyRecords
        .filter((record) => record.appointmentDates.length > 0)
        .sort((a, b) => a.appointmentDates[0].localeCompare(b.appointmentDates[0]))[0];
      const baseline = baselineBySpecialty.get(specialty) ?? {};
      const ourEarliest = parseDate(baseline.earliest_available_date);
      const ourThirdNext = parseDate(baseline.third_next_available_date);
      const thirdNextDeltaDays = dateDiffDays(thirdNext, ourThirdNext);
      const earliestDeltaDays = dateDiffDays(earliest, ourEarliest);

      return {
        specialty,
        market: specialtyRecords[0]?.market || baseline.market || "Orlando",
        competitor: specialtyRecords[0]?.competitor || "Unknown",
        competitor_provider_count: specialtyRecords.length,
        competitor_location_count: new Set(specialtyRecords.map((record) => record.locationName).filter(Boolean)).size,
        competitor_earliest_available_date: earliest,
        competitor_third_next_available_date: thirdNext,
        our_earliest_available_date: ourEarliest,
        our_third_next_available_date: ourThirdNext,
        earliest_delta_days: earliestDeltaDays,
        third_next_delta_days: thirdNextDeltaDays,
        access_position: classifyAccess(thirdNextDeltaDays),
        best_competitor_provider: bestProvider?.providerName ?? "",
        best_competitor_location: bestProvider?.locationName ?? "",
        source_url: specialtyRecords[0]?.sourceUrl ?? ""
      };
    })
    .sort((a, b) => {
      const rank = { competitor_ahead: 0, similar: 1, we_ahead: 2, missing_baseline: 3 };
      return (rank[a.access_position] ?? 9) - (rank[b.access_position] ?? 9)
        || a.specialty.localeCompare(b.specialty);
    });
}

export function uniqueSortedDates(values) {
  return [...new Set(values.map((value) => parseDate(value)).filter(Boolean))].sort();
}

export function normalizeSpecialty(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^Family Medicine$/i, "Primary Care")
    .replace(/^Obstetrics and Gynecology$/i, "OB-GYN");
}

export function dateDiffDays(left, right) {
  if (!left || !right) {
    return null;
  }
  const leftDate = new Date(`${left}T00:00:00Z`);
  const rightDate = new Date(`${right}T00:00:00Z`);
  return Math.round((leftDate - rightDate) / 86_400_000);
}

function classifyAccess(deltaDays) {
  if (deltaDays == null) {
    return "missing_baseline";
  }
  if (deltaDays <= -4) {
    return "competitor_ahead";
  }
  if (deltaDays >= 4) {
    return "we_ahead";
  }
  return "similar";
}

function normalizeDate(year, month, day) {
  const date = new Date(Date.UTC(year, month, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month
    || date.getUTCDate() !== day
  ) {
    return null;
  }
  return toIsoDate(date);
}

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}
