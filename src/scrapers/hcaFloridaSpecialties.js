const HCA_SPECIALTIES_TARGET = {
  system: "HCA Florida",
  market: "Florida",
  sourceUrl: "https://www.hcafloridaphysicians.com/specialties"
};

const USER_AGENT = "CompetitorAvailabilityPrototype/0.1 public-hca-specialties-catalog";

export async function scrapeHcaFloridaSpecialties(options = {}) {
  const sourceUrl = options.sourceUrl ?? HCA_SPECIALTIES_TARGET.sourceUrl;
  const scrapedAt = new Date().toISOString();
  const html = await fetchText(sourceUrl);
  const records = parseHcaSpecialtiesHtml(html, {
    ...HCA_SPECIALTIES_TARGET,
    sourceUrl,
    scrapedAt
  });

  return {
    kind: "hca_florida_specialties_catalog",
    scrapedAt,
    sourceUrl,
    source: "HCA Florida Physicians public specialties page",
    summary: [buildSummary({ records, scrapedAt, sourceUrl })],
    records
  };
}

export function parseHcaSpecialtiesHtml(html, target = HCA_SPECIALTIES_TARGET) {
  const nextData = parseNextData(html);
  const specialties = findSpecialties(nextData);

  if (!specialties.length) {
    throw new Error("Could not find HCA specialties catalog rows from page data.");
  }

  return specialties.flatMap((specialty, index) => normalizeSpecialtyRows({
    target,
    specialty,
    index: index + 1
  }));
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": USER_AGENT
    }
  });

  if (!response.ok) {
    throw new Error(`HCA specialties page failed with ${response.status}.`);
  }

  return response.text();
}

function normalizeSpecialtyRows({ target, specialty, index }) {
  const primaryName = cleanText(specialty.name);
  const related = Array.isArray(specialty.related) ? specialty.related : [];
  const primaryUrl = buildUrl(target.sourceUrl, specialty.url);
  const primaryRow = {
    system: target.system,
    market: target.market,
    sourceType: "hca_florida_specialties_page",
    recordType: "hca_specialty_catalog_primary",
    specialty: primaryName,
    parentSpecialty: "",
    catalogRank: index,
    taxonomyId: specialty.taxonomyId || "",
    catalogId: specialty.id || "",
    specialtyUrl: primaryUrl,
    relatedSpecialtyCount: related.length,
    shortDescription: cleanText(specialty.shortDescription),
    hasPublicAppointmentTimes: false,
    appointmentComparability: "catalog_only_not_appointment_availability",
    sourceUrl: target.sourceUrl,
    scrapedAt: target.scrapedAt || ""
  };

  return [
    primaryRow,
    ...related.map((item, relatedIndex) => ({
      ...primaryRow,
      recordType: "hca_specialty_catalog_related",
      specialty: cleanText(item.name),
      parentSpecialty: primaryName,
      catalogRank: `${index}.${relatedIndex + 1}`,
      taxonomyId: item.taxonomyId || "",
      catalogId: item.id || "",
      specialtyUrl: buildUrl(target.sourceUrl, item.url),
      relatedSpecialtyCount: 0,
      shortDescription: cleanText(item.shortDescription)
    }))
  ];
}

function buildSummary({ records, scrapedAt, sourceUrl }) {
  const primaryRows = records.filter((row) => row.recordType === "hca_specialty_catalog_primary");
  const relatedRows = records.filter((row) => row.recordType === "hca_specialty_catalog_related");

  return {
    system: HCA_SPECIALTIES_TARGET.system,
    market: HCA_SPECIALTIES_TARGET.market,
    status: "specialties_catalog_captured",
    primarySpecialtyCount: primaryRows.length,
    relatedSpecialtyCount: relatedRows.length,
    totalCatalogRows: records.length,
    sourceUrl,
    scrapedAt
  };
}

function parseNextData(html) {
  const markerIndex = html.indexOf("__NEXT_DATA__");
  if (markerIndex < 0) {
    throw new Error("Could not find HCA specialties __NEXT_DATA__ payload.");
  }

  const start = html.indexOf(">", markerIndex) + 1;
  const end = html.indexOf("</script>", start);
  if (start <= 0 || end < 0) {
    throw new Error("Could not parse HCA specialties __NEXT_DATA__ payload.");
  }

  return JSON.parse(html.slice(start, end));
}

function findSpecialties(value) {
  if (!value || typeof value !== "object") {
    return [];
  }

  if (Array.isArray(value)) {
    if (looksLikeSpecialtyList(value)) {
      return value;
    }

    for (const item of value) {
      const found = findSpecialties(item);
      if (found.length) {
        return found;
      }
    }
    return [];
  }

  if (looksLikeSpecialtyList(value.specialties)) {
    return value.specialties;
  }

  for (const item of Object.values(value)) {
    const found = findSpecialties(item);
    if (found.length) {
      return found;
    }
  }

  return [];
}

function looksLikeSpecialtyList(value) {
  return Array.isArray(value)
    && value.length > 10
    && value.every((item) => item && typeof item === "object" && typeof item.name === "string")
    && value.some((item) => Array.isArray(item.related));
}

function buildUrl(sourceUrl, path) {
  if (!path) {
    return "";
  }
  return new URL(path, sourceUrl).toString();
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}
