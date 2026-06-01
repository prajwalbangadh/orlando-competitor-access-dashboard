const PHYSICIAN_FINDER_URL = "https://www.orlandohealth.com/physician-finder";
const API_ROOT = "https://www.orlandohealth.com/api/physician";
const DEFAULT_CITY = "Orlando, FL, USA";
const DEFAULT_LAT_LNG = "28.538336,-81.379234";
const DEFAULT_SPECIALTIES = [
  "Family Medicine",
  "Internal Medicine",
  "Cardiology",
  "Orthopedic Surgery",
  "Obstetrics and Gynecology"
];

export async function scrapeOrlandoHealthApi(options = {}) {
  const siteId = options.siteId || await fetchPhysicianFinderSiteId();
  const specialties = options.specialties?.length ? options.specialties : DEFAULT_SPECIALTIES;
  const pageSize = Number(options.pageSize || 25);
  const maxPages = Number(options.maxPages || 2);
  const city = options.city || DEFAULT_CITY;
  const latLng = options.latLng || DEFAULT_LAT_LNG;
  const scrapedAt = new Date().toISOString();

  const records = [];
  const summary = [];

  for (const specialty of specialties) {
    const firstPage = await fetchPhysicianSearchPage({
      siteId,
      specialty,
      city,
      latLng,
      page: 1,
      pageSize
    });
    const totalPages = firstPage.Pagination?.TotalPages ?? 1;
    const totalItems = firstPage.Pagination?.TotalItems ?? 0;
    const pageCount = Math.min(maxPages, totalPages);
    const pageResults = [firstPage];

    for (let page = 2; page <= pageCount; page += 1) {
      await delay(Number(options.delayMs ?? 250));
      pageResults.push(await fetchPhysicianSearchPage({
        siteId,
        specialty,
        city,
        latLng,
        page,
        pageSize
      }));
    }

    const specialtyRecords = pageResults.flatMap((pageData) =>
      (pageData.Physicians ?? []).map((physician) => normalizePhysician({
        physician,
        querySpecialty: specialty,
        city,
        latLng,
        siteId,
        scrapedAt
      }))
    );

    records.push(...specialtyRecords);
    summary.push({
      competitor: "Orlando Health",
      market: "Orlando",
      query_specialty: specialty,
      public_result_count: totalItems,
      captured_provider_rows: specialtyRecords.length,
      captured_online_scheduling_rows: specialtyRecords.filter((record) => record.onlineScheduling).length,
      captured_location_count: new Set(specialtyRecords.map((record) => record.locationName).filter(Boolean)).size,
      pages_captured: pageCount,
      page_size: pageSize,
      slot_date_status: "not_exposed_in_physician_search_api",
      source_url: buildSearchUrl({ siteId, specialty, city, latLng, page: 1, pageSize }),
      scraped_at: scrapedAt
    });
  }

  return {
    scrapedAt,
    siteId,
    source: PHYSICIAN_FINDER_URL,
    records,
    summary,
    notes: [
      "Records come from Orlando Health public physician finder API.",
      "The API exposes provider inventory, specialty, location, ratings, distance, and online-scheduling eligibility.",
      "Appointment slot dates are not returned by this search API. Provider profile pages delegate slot lookup to a MyChart open-scheduling widget."
    ]
  };
}

async function fetchPhysicianFinderSiteId() {
  const html = await fetch(PHYSICIAN_FINDER_URL, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": "CompetitorAvailabilityPrototype/0.1"
    }
  }).then((response) => {
    if (!response.ok) {
      throw new Error(`Could not fetch Orlando Health finder page: ${response.status}`);
    }
    return response.text();
  });

  const siteId = html.match(/id=["']app["'][^>]*data-ds=["']([^"']+)["']/i)?.[1];
  if (!siteId) {
    throw new Error("Could not locate Orlando Health physician finder data source ID.");
  }
  return siteId;
}

async function fetchPhysicianSearchPage({ siteId, specialty, city, latLng, page, pageSize }) {
  const url = buildSearchUrl({ siteId, specialty, city, latLng, page, pageSize });
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "CompetitorAvailabilityPrototype/0.1"
    }
  });

  if (!response.ok) {
    throw new Error(`Orlando Health physician search failed with ${response.status} for ${specialty} page ${page}.`);
  }

  return response.json();
}

function buildSearchUrl({ siteId, specialty, city, latLng, page, pageSize }) {
  const params = new URLSearchParams({
    id: siteId,
    Specialty: specialty,
    PrimaryCare: "",
    Insurance: "",
    Gender: "",
    ProviderType: "",
    PatientGroup: "",
    MedicalGroup: "",
    CIN: "",
    OnlineScheduling: "Yes",
    Languages: "",
    CityName: city,
    LatLng: latLng,
    q: "",
    Page: String(page),
    PageSize: String(pageSize),
    SortBy: "distance"
  });
  return `${API_ROOT}/search?${params}`;
}

function normalizePhysician({ physician, querySpecialty, city, latLng, siteId, scrapedAt }) {
  const location = physician.PrimaryLocation ?? {};
  const address = [
    location.Address1,
    location.Address2,
    location.City,
    location.State,
    location.Zip
  ].filter(Boolean).map(decodeHtml).join(", ");

  return {
    competitor: "Orlando Health",
    market: "Orlando",
    querySpecialty,
    specialty: decodeHtml(physician.PrimarySpecialty || querySpecialty),
    allSpecialties: (physician.Specialties ?? []).map(decodeHtml).join(" | "),
    providerName: decodeHtml(physician.Title || physician.PageTitle || ""),
    npi: physician.NPI || "",
    gender: physician.Gender || "",
    employed: Boolean(physician.Employed),
    onlineScheduling: Boolean(physician.OnlineScheduling),
    locationName: decodeHtml(location.BusinessName || ""),
    address,
    city: decodeHtml(location.City || ""),
    state: location.State || "",
    zip: location.Zip || "",
    phone: location.Phone || physician.ContactInfo || "",
    distanceMiles: location.Distance ?? "",
    rating: physician.Rating?.AverageRatingStr || "",
    reviewCount: physician.Rating?.Reviewcount || "",
    profileUrl: physician.Url || "",
    imageUrl: physician.ImageUrl || "",
    appointmentDates: [],
    slotDateStatus: "not_exposed_in_physician_search_api",
    sourceUrl: buildSearchUrl({ siteId, specialty: querySpecialty, city, latLng, page: 1, pageSize: 25 }),
    scrapedAt
  };
}

function decodeHtml(value) {
  return String(value ?? "")
    .replaceAll("&amp;", "&")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .trim();
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
