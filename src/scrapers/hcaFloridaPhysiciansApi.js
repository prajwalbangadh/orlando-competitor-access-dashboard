const HCA_FLORIDA_PHYSICIANS_TARGET = {
  system: "HCA Florida",
  market: "Orlando",
  flowId: "hca-florida-orlando-new-patient-online-booking-a-z",
  sourceUrl: "https://www.hcafloridaphysicians.com/physicians",
  endpointUrl: "https://www.hcafloridaphysicians.com/physicians/api/provider-search",
  searchLocation: "Orlando, FL",
  searchZip: "32801",
  latitude: 28.538336,
  longitude: -81.379234
};

const USER_AGENT = "CompetitorAvailabilityPrototype/0.1 public-hca-provider-search";
const DEFAULT_PAGE_SIZE = 100;

export async function scrapeHcaFloridaPhysicians(options = {}) {
  const target = HCA_FLORIDA_PHYSICIANS_TARGET;
  const pageSize = Number(options.pageSize ?? DEFAULT_PAGE_SIZE);
  const maxPages = options.maxPages == null ? null : Number(options.maxPages);
  const delayMs = Number(options.delayMs ?? 150);
  const scrapedAt = new Date().toISOString();
  const pageHtml = await fetchText(target.sourceUrl);
  const nextData = parseNextData(pageHtml);
  const listingFields = findListingFields(nextData);

  if (!listingFields?.coids || !listingFields?.program || !listingFields?.siteType) {
    throw new Error("Could not find HCA provider listing configuration from page data.");
  }

  const rows = [];
  let totalProviderCount = null;
  let page = 1;

  while (maxPages == null || page <= maxPages) {
    const payload = buildSearchPayload({ target, listingFields, page, pageSize });
    const data = await postProviderSearch(target, payload);
    const providerList = data.data?.providerList ?? [];
    totalProviderCount = data.data?.totalProvidersCount ?? totalProviderCount ?? providerList.length;

    for (const [providerIndex, provider] of providerList.entries()) {
      rows.push(...normalizeProviderRows({
        target,
        provider,
        providerIndex: (page - 1) * pageSize + providerIndex + 1,
        totalProviderCount,
        scrapedAt
      }));
    }

    if (providerList.length === 0 || rowsProviderCount(rows) >= totalProviderCount) {
      break;
    }

    page += 1;
    if (delayMs > 0) {
      await delay(delayMs);
    }
  }

  return {
    kind: "hca_florida_physicians_provider_search",
    scrapedAt,
    source: "HCA Florida Physicians public provider-search API",
    notes: [
      "Rows come from the public HCA Florida Physicians provider-search endpoint.",
      "The configured flow enters Orlando, FL, applies New Patient Online Booking, and sorts A-Z.",
      "New Patient Online Booking is captured separately from actual calendar availability on the website.",
      "No hold, reservation, confirmation, login, schedule, cancel, or booking endpoints are called."
    ],
    summary: [buildSummary({ target, rows, totalProviderCount, scrapedAt })],
    records: rows
  };
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": USER_AGENT
    }
  });

  if (!response.ok) {
    throw new Error(`HCA page failed with ${response.status}.`);
  }

  return response.text();
}

async function postProviderSearch(target, payload) {
  const response = await fetch(target.endpointUrl, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "user-agent": USER_AGENT,
      origin: "https://www.hcafloridaphysicians.com",
      referer: target.sourceUrl
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    throw new Error(`HCA provider-search failed with ${response.status}.`);
  }

  return response.json();
}

function buildSearchPayload({ target, listingFields, page, pageSize }) {
  return {
    coids: listingFields.coids,
    program: listingFields.program,
    siteType: listingFields.siteType,
    numberDaysOut: 62,
    meta: { page, pageSize },
    source: "sitecore",
    randomize: false,
    randomizerSeed: "review-a-z",
    startDate: new Date().toISOString().slice(0, 10),
    latitude: target.latitude,
    longitude: target.longitude,
    sortType: "Ascending",
    gender: null,
    keywordsExact: null,
    locationUrlTitle: null,
    specialtyId: null,
    languages: "English",
    teleMedicineFlg: false,
    showAcceptingNewPatientsOnly: true,
    facilityCoid: null,
    zip: target.searchZip,
    keyword: null,
    specialty: null
  };
}

function normalizeProviderRows({ target, provider, providerIndex, totalProviderCount, scrapedAt }) {
  const activeLocation = findActiveLocation(provider.providerLocations ?? []);
  const providerName = formatProviderName(provider);
  const specialties = (provider.providerSpecialties ?? []).map((item) => item.specialty).filter(Boolean);
  const primarySpecialty = provider.providerSpecialties?.find((item) => item.primary)?.specialty ?? specialties[0] ?? "";
  const languages = provider.Languages ?? [];
  const affiliations = (provider.affiliations ?? []).map((item) => item.locationName).filter(Boolean);
  const providerLocations = provider.providerLocations ?? [];
  const anyLocationCalendarOnWebsite = providerLocations.some((location) =>
    hasCalendarOnWebsite(provider, location)
  );

  return providerLocations.map((location) => {
    const calendarOnWebsite = hasCalendarOnWebsite(provider, location);
    const calendarType = getCalendarType(provider, location);
    const address = normalizeAddress(location);

    return {
      system: target.system,
      market: target.market,
      flowId: target.flowId,
      sourceType: "hca_florida_public_provider_search",
      searchLocation: target.searchLocation,
      searchZip: target.searchZip,
      latitude: target.latitude,
      longitude: target.longitude,
      newPatientOnlineBookingFilterApplied: true,
      sortApplied: "A-Z",
      providerResultIndex: providerIndex,
      totalProviderCount,
      providerName,
      providerFirstName: provider.physicianFirstName ?? "",
      providerMiddleInitial: provider.physicianMiddleInitial ?? "",
      providerLastName: provider.physicianLastName ?? "",
      providerCredentials: provider.physicianDesignation ?? "",
      providerNpi: provider.physicianNpi ?? "",
      providerGender: provider.gender ?? "",
      providerLanguages: languages.join(" | "),
      primarySpecialty,
      providerSpecialties: specialties.join(" | "),
      profileUrl: buildProfileUrl(target, provider.urlTitle),
      imageUrl: provider.physicianPhotoUrl ?? "",
      website: provider.website ?? "",
      hcaEmployee: Boolean(provider.hcaEmployee),
      mhdParticipant: Boolean(provider.mhdParticipant),
      telehealthProvider: Boolean(provider.telehealthProvider),
      onlineSchedulingUrl: provider.onlineSchedulingUrl ?? "",
      newPatientOnlineBookingBadge: Boolean(location.acceptsNewPatients),
      calendarOnWebsite,
      calendarType,
      anyLocationCalendarOnWebsite,
      mhdCalendarId: location.mhdCalendarId ?? "",
      firstAvailable: location.firstAvailable ?? "",
      availableAppointments: formatValue(location.availableAppointments),
      listingActiveLocation: location.id === activeLocation?.id,
      locationName: location.name ?? "",
      locationPublicId: location.id ?? "",
      mainProviderLocation: Boolean(location.mainProviderLocation),
      address,
      city: location.city ?? "",
      state: location.state ?? "",
      zip: location.zip ?? "",
      phone: location.phone ?? "",
      relatedContactCenterPhoneNumber: location.relatedContactCenterPhoneNumber ?? "",
      fax: location.fax ?? "",
      distanceMilesFromOrlando: location.distance ?? "",
      hospitalAffiliationCOID: location.hospitalAffiliationCOID ?? "",
      providerLocationCOID: location.providerLocationCOID ?? "",
      hospitalAffiliations: affiliations.join(" | "),
      sourceUrl: target.sourceUrl,
      endpointUrl: target.endpointUrl,
      scrapedAt
    };
  });
}

function buildSummary({ target, rows, totalProviderCount, scrapedAt }) {
  const providerIds = unique(rows.map((row) => row.providerNpi));
  const calendarProviderIds = unique(rows.filter((row) => row.calendarOnWebsite).map((row) => row.providerNpi));
  const phoneProviderIds = unique(rows.filter((row) => row.phone).map((row) => row.providerNpi));

  return {
    system: target.system,
    market: target.market,
    flowId: target.flowId,
    status: "provider_search_captured",
    searchLocation: target.searchLocation,
    newPatientOnlineBookingFilterApplied: true,
    sortApplied: "A-Z",
    publicProviderCount: totalProviderCount ?? providerIds.length,
    capturedProviderCount: providerIds.length,
    capturedProviderLocationRowCount: rows.length,
    providerCountWithPhone: phoneProviderIds.length,
    providerLocationRowsWithPhone: rows.filter((row) => row.phone).length,
    providerCountWithCalendarOnWebsite: calendarProviderIds.length,
    providerLocationRowsWithCalendarOnWebsite: rows.filter((row) => row.calendarOnWebsite).length,
    providerCountPhoneOnlyNoCalendar: providerIds.length - calendarProviderIds.length,
    sourceUrl: target.sourceUrl,
    endpointUrl: target.endpointUrl,
    scrapedAt
  };
}

function parseNextData(html) {
  const markerIndex = html.indexOf("__NEXT_DATA__");
  if (markerIndex < 0) {
    throw new Error("Could not find HCA __NEXT_DATA__ payload.");
  }

  const start = html.indexOf(">", markerIndex) + 1;
  const end = html.indexOf("</script>", start);
  if (start <= 0 || end < 0) {
    throw new Error("Could not parse HCA __NEXT_DATA__ payload.");
  }

  return JSON.parse(html.slice(start, end));
}

function findListingFields(value) {
  if (!value || typeof value !== "object") {
    return null;
  }

  if (value.fields?.coids && value.fields?.program && value.fields?.siteType) {
    return value.fields;
  }

  for (const child of Object.values(value)) {
    const found = findListingFields(child);
    if (found) {
      return found;
    }
  }

  return null;
}

function findActiveLocation(locations) {
  return locations.find((location) => location.mainProviderLocation) ?? locations[0] ?? null;
}

function hasCalendarOnWebsite(provider, location) {
  return Boolean(provider.onlineSchedulingUrl || (provider.mhdParticipant && location.mhdCalendarId != null));
}

function getCalendarType(provider, location) {
  if (provider.onlineSchedulingUrl) {
    return "external_online_scheduling_url";
  }
  if (provider.mhdParticipant && location.mhdCalendarId != null) {
    return "hca_public_calendar_button";
  }
  return "none_phone_only";
}

function buildProfileUrl(target, urlTitle) {
  if (!urlTitle) {
    return "";
  }
  return `${target.sourceUrl.replace(/\/$/, "")}/profile/${encodeURIComponent(urlTitle)}`;
}

function formatProviderName(provider) {
  const name = [provider.physicianFirstName, provider.physicianLastName].filter(Boolean).join(" ");
  return provider.physicianDesignation ? `${name}, ${provider.physicianDesignation}` : name;
}

function normalizeAddress(location) {
  return [location.street, location.city, location.state, location.zip].filter(Boolean).join(", ");
}

function formatValue(value) {
  if (value == null) {
    return "";
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return JSON.stringify(value);
}

function rowsProviderCount(rows) {
  return unique(rows.map((row) => row.providerNpi)).length;
}

function unique(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
