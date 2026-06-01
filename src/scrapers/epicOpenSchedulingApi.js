export const EPIC_OPEN_SCHEDULING_TARGETS = [
  {
    system: "AdventHealth",
    market: "Systemwide",
    baseUrl: "https://mychart.adventhealth.com",
    appPath: "/MyChartPRD",
    sourceUrl: "https://mychart.adventhealth.com/mychartprd/openscheduling/"
  },
  {
    system: "Orlando Health",
    market: "Orlando",
    baseUrl: "https://mychart.orlandohealth.com",
    appPath: "/MyChart",
    sourceUrl: "https://mychart.orlandohealth.com/MyChart/openscheduling"
  }
];

const USER_AGENT = "CompetitorAvailabilityPrototype/0.1 public-open-scheduling-inventory";
const REQUEST_TIMEOUT_MS = 45000;

export async function scrapeEpicOpenScheduling(options = {}) {
  const selectedSystems = parseList(options.systems);
  const selectedSpecialties = parseList(options.specialties).map((value) => value.toLowerCase());
  const maxSpecialties = options.maxSpecialties == null ? null : Number(options.maxSpecialties);
  const delayMs = Number(options.delayMs ?? 150);
  const scrapedAt = new Date().toISOString();
  const targets = EPIC_OPEN_SCHEDULING_TARGETS.filter((target) => {
    if (selectedSystems.length === 0) {
      return true;
    }
    return selectedSystems.some((system) => target.system.toLowerCase().includes(system.toLowerCase()));
  });

  const sourceResults = [];
  const records = [];
  const physicians = [];
  const summary = [];

  for (const target of targets) {
    const session = await createOpenSchedulingSession(target);
    const workflow = await fetchWorkflowData(session);
    const specialties = filterSpecialties(workflow.Specialties ?? [], selectedSpecialties, maxSpecialties);
    const sourceSummary = {
      system: target.system,
      market: target.market,
      source_url: target.sourceUrl,
      public_specialty_count: workflow.Specialties?.length ?? 0,
      captured_specialty_count: specialties.length,
      workflow_to_days_offset: workflow.WorkflowSettings?.ToDaysOffset ?? "",
      scraped_at: scrapedAt
    };

    sourceResults.push(sourceSummary);

    for (const [index, specialty] of specialties.entries()) {
      if (index > 0 && delayMs > 0) {
        await delay(delayMs);
      }

      const detail = await fetchSpecialtyData(session, specialty.Id);
      const normalized = normalizeSpecialtyDetail({
        target,
        specialty,
        detail,
        scrapedAt
      });

      summary.push(normalized.summary);
      records.push(...normalized.records);
      physicians.push(...normalized.physicians);
    }
  }

  return {
    kind: "epic_open_scheduling_inventory",
    scrapedAt,
    source: "Epic MyChart anonymous OpenScheduling public workflow data",
    sources: sourceResults,
    records,
    physicians,
    summary,
    notes: [
      "Records come from public anonymous OpenScheduling workflow endpoints.",
      "This inventory captures public specialties, providers, departments, reason-for-visit counts, and provider-department pairs.",
      "Slot dates are not requested in this pass; no login, hold, reservation, confirmation, or booking endpoints are called."
    ]
  };
}

export async function createOpenSchedulingSession(target) {
  const pageResponse = await fetchWithTimeout(target.sourceUrl, {
    headers: {
      accept: "text/html,application/xhtml+xml",
      "user-agent": USER_AGENT
    }
  });

  if (!pageResponse.ok) {
    throw new Error(`${target.system} OpenScheduling page failed with ${pageResponse.status}.`);
  }

  const html = await pageResponse.text();
  const cookie = extractCookieHeader(pageResponse.headers);
  const csrfToken = extractCsrfToken(html);
  const pageNonce = extractPageNonce(html);

  if (!cookie || !csrfToken || !pageNonce) {
    throw new Error(`Could not initialize ${target.system} OpenScheduling session.`);
  }

  return {
    ...target,
    cookie,
    csrfToken,
    pageNonce,
    headers: {
      accept: "application/json, text/javascript, */*; q=0.01",
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      "x-requested-with": "XMLHttpRequest",
      "user-agent": USER_AGENT,
      origin: target.baseUrl,
      referer: target.sourceUrl,
      cookie
    }
  };
}

export async function fetchWorkflowData(session) {
  const body = new URLSearchParams({
    "schedulingParameters.isAnonymous": "true",
    "schedulingParameters.workflow": "NewProvider",
    nonce: session.pageNonce,
    __RequestVerificationToken: session.csrfToken
  });

  return postJson(session, "Scheduling/Anonymous/GetSchedulingWorkflowData", body);
}

export async function fetchSpecialtyData(session, specialtyId, options = {}) {
  const body = new URLSearchParams({
    SpecialtyId: specialtyId,
    isFirstLoad: String(options.isFirstLoad ?? true),
    schedulingOverridesString: options.schedulingOverridesString ?? "{}",
    __RequestVerificationToken: session.csrfToken
  });

  if (options.serviceAreas) {
    body.set("ServiceAreas", options.serviceAreas);
  }

  return postJson(session, "Scheduling/Anonymous/GetSpecialtyData", body);
}

export async function postJson(session, endpoint, body) {
  const response = await fetchWithTimeout(`${session.baseUrl}${session.appPath}/${endpoint}`, {
    method: "POST",
    headers: session.headers,
    body
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`${session.system} ${endpoint} failed with ${response.status}.`);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${session.system} ${endpoint} did not return JSON.`);
  }
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeSpecialtyDetail({ target, specialty, detail, scrapedAt }) {
  const providers = detail.Providers ?? [];
  const departments = detail.Departments ?? [];
  const locations = detail.Locations ?? [];
  const pairs = detail.ProviderDepartmentPairs ?? [];
  const reasonsForVisit = detail.ReasonsForVisit ?? [];
  const visitTypes = detail.VisitTypes ?? [];
  const providersById = new Map(providers.map((provider) => [provider.ID, provider]));
  const departmentsById = new Map(departments.map((department) => [department.ID, department]));
  const visitTypesById = new Map(visitTypes.map((visitType) => [visitType.ID, visitType]));
  const pairRows = [];
  const pairsByProviderId = new Map();

  for (const pair of pairs) {
    if (!pairsByProviderId.has(pair.ProviderId)) {
      pairsByProviderId.set(pair.ProviderId, []);
    }
    pairsByProviderId.get(pair.ProviderId).push(pair);

    const provider = providersById.get(pair.ProviderId) ?? {};
    const department = departmentsById.get(pair.DepartmentId) ?? {};
    const address = normalizeAddress(department.Address);
    const parsedAddress = parseAddress(address);
    const visitTypeNames = (pair.VisitTypeInformation ?? [])
      .map((info) => visitTypesById.get(info.VisitTypeID)?.DisplayName || visitTypesById.get(info.VisitTypeID)?.Name)
      .filter(Boolean);

    pairRows.push({
      system: target.system,
      market: target.market,
      sourceType: "epic_open_scheduling_public",
      querySpecialty: specialty.Name,
      specialty: specialty.Name,
      providerName: provider.Name || "",
      providerLastFirst: provider.NameLastFirst || "",
      providerPublicId: provider.ID || pair.ProviderId || "",
      providerGender: provider.Gender || "",
      providerCredentials: provider.Credentials || "",
      providerLanguages: (provider.Languages ?? []).join(" | "),
      providerSpecialties: (provider.Specialties ?? []).map((item) => item.Title).filter(Boolean).join(" | "),
      profileUrl: normalizeProfileUrl(target, provider.WebPageUrl),
      imageUrl: provider.PhotoUrl || "",
      locationName: department.Name || "",
      departmentPublicId: department.ID || pair.DepartmentId || "",
      address,
      city: parsedAddress.city,
      state: parsedAddress.state,
      zip: parsedAddress.zip,
      phone: department.OverridePhoneNumber || department.PhoneNumber || "",
      latitude: department.Coordinates?.Latitude ?? "",
      longitude: department.Coordinates?.Longitude ?? "",
      canRequest: Boolean(pair.CanRequest),
      canLoginToSchedule: Boolean(pair.CanLoginToSchedule),
      canScheduleTelemedicine: Boolean(pair.CanScheduleTelemedicine),
      visitTypeCount: new Set((pair.VisitTypeInformation ?? []).map((info) => info.VisitTypeID)).size,
      visitTypes: [...new Set(visitTypeNames)].join(" | "),
      appointmentDates: [],
      slotDateStatus: "not_requested_public_workflow_inventory",
      sourceUrl: target.sourceUrl,
      scrapedAt
    });
  }

  const physicianRows = providers.map((provider) => {
    const providerPairs = pairsByProviderId.get(provider.ID) ?? [];
    const providerDepartments = providerPairs
      .map((pair) => departmentsById.get(pair.DepartmentId))
      .filter(Boolean);
    const visitTypeNames = providerPairs.flatMap((pair) =>
      (pair.VisitTypeInformation ?? [])
        .map((info) => visitTypesById.get(info.VisitTypeID)?.DisplayName || visitTypesById.get(info.VisitTypeID)?.Name)
        .filter(Boolean)
    );
    const addresses = providerDepartments.map((department) => normalizeAddress(department.Address));
    const parsedAddresses = addresses.map(parseAddress);

    return {
      system: target.system,
      market: target.market,
      sourceType: "epic_open_scheduling_public",
      querySpecialty: specialty.Name,
      specialty: specialty.Name,
      providerName: provider.Name || "",
      providerLastFirst: provider.NameLastFirst || "",
      providerPublicId: provider.ID || "",
      providerGender: provider.Gender || "",
      providerCredentials: provider.Credentials || "",
      providerLanguages: (provider.Languages ?? []).join(" | "),
      providerSpecialties: (provider.Specialties ?? []).map((item) => item.Title).filter(Boolean).join(" | "),
      profileUrl: normalizeProfileUrl(target, provider.WebPageUrl),
      imageUrl: provider.PhotoUrl || "",
      departmentCount: unique(providerDepartments.map((department) => department.ID)).length,
      departments: unique(providerDepartments.map((department) => department.Name).filter(Boolean)).join(" | "),
      locationCount: unique(providerDepartments.map((department) => normalizeAddress(department.Address)).filter(Boolean)).length,
      cities: unique(parsedAddresses.map((address) => address.city).filter(Boolean)).join(" | "),
      states: unique(parsedAddresses.map((address) => address.state).filter(Boolean)).join(" | "),
      zips: unique(parsedAddresses.map((address) => address.zip).filter(Boolean)).join(" | "),
      phoneNumbers: unique(providerDepartments.map((department) =>
        department.OverridePhoneNumber || department.PhoneNumber
      ).filter(Boolean)).join(" | "),
      canRequest: providerPairs.some((pair) => pair.CanRequest),
      canLoginToSchedule: providerPairs.some((pair) => pair.CanLoginToSchedule),
      canScheduleTelemedicine: providerPairs.some((pair) => pair.CanScheduleTelemedicine),
      visitTypeCount: unique(providerPairs.flatMap((pair) =>
        (pair.VisitTypeInformation ?? []).map((info) => info.VisitTypeID)
      )).length,
      visitTypes: unique(visitTypeNames).join(" | "),
      sourceUrl: target.sourceUrl,
      scrapedAt
    };
  });

  return {
    summary: {
      system: target.system,
      market: target.market,
      query_specialty: specialty.Name,
      public_specialty_id: specialty.Id,
      public_provider_count: providers.length,
      public_department_count: departments.length,
      public_location_group_count: locations.length,
      public_provider_department_pair_count: pairs.length,
      reason_for_visit_count: reasonsForVisit.length,
      visit_type_count: visitTypes.length,
      direct_schedule_reason_count: reasonsForVisit.filter((reason) => reason.CanDirectSchedule).length,
      request_reason_count: reasonsForVisit.filter((reason) => reason.CanRequest).length,
      slot_date_status: "not_requested_public_workflow_inventory",
      source_url: target.sourceUrl,
      scraped_at: scrapedAt
    },
    records: pairRows,
    physicians: physicianRows
  };
}

function filterSpecialties(specialties, selectedSpecialties, maxSpecialties) {
  let filtered = specialties;

  if (selectedSpecialties.length > 0) {
    filtered = specialties.filter((specialty) =>
      selectedSpecialties.some((selected) => specialty.Name.toLowerCase().includes(selected))
    );
  }

  if (maxSpecialties != null && Number.isFinite(maxSpecialties)) {
    filtered = filtered.slice(0, Math.max(0, maxSpecialties));
  }

  return filtered;
}

function extractCookieHeader(headers) {
  const setCookies = typeof headers.getSetCookie === "function"
    ? headers.getSetCookie()
    : splitSetCookie(headers.get("set-cookie") ?? "");
  return setCookies.map((value) => value.split(";")[0]).filter(Boolean).join("; ");
}

function splitSetCookie(value) {
  if (!value) {
    return [];
  }
  return value.split(/,(?=\s*[^;,=]+=[^;,]+)/);
}

function extractCsrfToken(html) {
  return html.match(/name=["']__RequestVerificationToken["']\s+type=["']hidden["']\s+value=["']([^"']+)/i)?.[1]
    ?? html.match(/type=["']hidden["']\s+value=["']([^"']+)["']\s+name=["']__RequestVerificationToken["']/i)?.[1]
    ?? "";
}

function extractPageNonce(html) {
  return html.match(/<script\s+id=["']cspScripts["']\s+nonce=["']([^"']+)/i)?.[1]
    ?? html.match(/<script\s+nonce=["']([^"']+)["'][^>]*id=["']cspScripts["']/i)?.[1]
    ?? "";
}

export function normalizeAddress(address) {
  return Array.isArray(address) ? address.filter(Boolean).join(", ") : String(address ?? "");
}

export function parseAddress(address) {
  const match = String(address).match(/,\s*([^,]+?)\s+([A-Z]{2})\s+(\d{5})(?:-\d{4})?\s*$/);
  return {
    city: match?.[1] ?? "",
    state: match?.[2] ?? "",
    zip: match?.[3] ?? ""
  };
}

export function normalizeProfileUrl(target, path) {
  if (!path) {
    return "";
  }
  try {
    return new URL(path, `${target.baseUrl}${target.appPath}/`).toString();
  } catch {
    return path;
  }
}

export function unique(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

export function parseList(value) {
  if (!value) {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap(parseList);
  }
  return String(value).split(",").map((item) => item.trim()).filter(Boolean);
}

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
