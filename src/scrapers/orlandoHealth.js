import { parseDate } from "../lib/availability.js";

export async function fetchOrlandoHealthPage(url) {
  const response = await fetch(url, {
    headers: {
      "accept": "text/html,application/xhtml+xml",
      "user-agent": "CompetitorAvailabilityPrototype/0.1 contact=internal-prototype"
    }
  });

  if (!response.ok) {
    throw new Error(`Orlando Health request failed with ${response.status} ${response.statusText}`);
  }

  return response.text();
}

export function parseOrlandoHealthHtml(html, options = {}) {
  const sourceUrl = options.sourceUrl ?? "fixture://orlando-health-search";
  const scrapedAt = options.scrapedAt ?? new Date().toISOString();
  const competitor = options.competitor ?? "Orlando Health";
  const market = extractAttribute(html, "main", "data-market") || options.market || "Orlando";
  const cards = extractProviderCards(html);

  return cards
    .map((card) => normalizeCard(card, { sourceUrl, scrapedAt, competitor, market }))
    .filter((record) => record.specialty && record.appointmentDates.length > 0);
}

function extractProviderCards(html) {
  const cards = [];
  const articlePattern = /<article\b[^>]*(?:class=["'][^"']*(?:provider|doctor|result)[^"']*["']|data-specialty=)[^>]*>[\s\S]*?<\/article>/gi;
  let match;

  while ((match = articlePattern.exec(html)) !== null) {
    cards.push(match[0]);
  }

  if (cards.length > 0) {
    return cards;
  }

  const jsonRecords = extractJsonAvailability(html);
  return jsonRecords.map((record) => JSON.stringify(record));
}

function normalizeCard(card, context) {
  if (card.trim().startsWith("{")) {
    return normalizeJsonCard(JSON.parse(card), context);
  }

  const specialty = decodeHtml(
    extractAttributeFromBlock(card, "data-specialty")
    || extractClassText(card, "specialty")
  );
  const providerName = decodeHtml(
    extractClassText(card, "provider-name")
    || extractClassText(card, "doctor-name")
    || extractHeadingText(card)
  );
  const locationName = decodeHtml(
    extractClassText(card, "location-name")
    || extractClassText(card, "practice-name")
    || extractClassText(card, "facility-name")
  );
  const address = decodeHtml(extractClassText(card, "address"));
  const bookingUrl = normalizeUrl(extractLink(card), context.sourceUrl);
  const appointmentDates = extractAppointmentDates(card);

  return {
    competitor: context.competitor,
    market: decodeHtml(extractAttributeFromBlock(card, "data-market")) || context.market,
    specialty,
    providerName,
    locationName,
    address,
    appointmentDates,
    bookingUrl,
    sourceUrl: context.sourceUrl,
    scrapedAt: context.scrapedAt
  };
}

function normalizeJsonCard(card, context) {
  const appointmentDates = [
    ...(card.appointmentDates ?? []),
    ...(card.availableDates ?? []),
    ...(card.availability ?? [])
  ].map((value) => parseDate(value)).filter(Boolean);

  return {
    competitor: context.competitor,
    market: card.market || context.market,
    specialty: card.specialty || card.medicalSpecialty || "",
    providerName: card.providerName || card.name || "",
    locationName: card.locationName || card.location || "",
    address: card.address || "",
    appointmentDates,
    bookingUrl: card.bookingUrl || card.url || "",
    sourceUrl: context.sourceUrl,
    scrapedAt: context.scrapedAt
  };
}

function extractAppointmentDates(card) {
  const classDates = extractAllClassText(card, "appointment-date")
    .map((value) => parseDate(decodeHtml(value)))
    .filter(Boolean);

  if (classDates.length > 0) {
    return classDates;
  }

  const datePattern = /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,\s*|\s+)\d{4}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/gi;
  const dates = [];
  let match;
  while ((match = datePattern.exec(stripTags(card))) !== null) {
    const parsed = parseDate(match[0]);
    if (parsed) {
      dates.push(parsed);
    }
  }
  return dates;
}

function extractJsonAvailability(html) {
  const records = [];
  const scriptPattern = /<script\b[^>]*type=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;

  while ((match = scriptPattern.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(decodeHtml(match[1].trim()));
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (item.appointmentDates || item.availableDates || item.availability) {
          records.push(item);
        }
      }
    } catch {
      // Ignore unrelated embedded JSON.
    }
  }

  return records;
}

function extractAttribute(html, tagName, attributeName) {
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>`, "i");
  const match = html.match(pattern);
  return match ? extractAttributeFromText(match[1], attributeName) : "";
}

function extractAttributeFromBlock(block, attributeName) {
  const openTag = block.match(/^<[^>]+>/);
  return openTag ? extractAttributeFromText(openTag[0], attributeName) : "";
}

function extractAttributeFromText(text, attributeName) {
  const pattern = new RegExp(`${attributeName}=["']([^"']+)["']`, "i");
  return text.match(pattern)?.[1] ?? "";
}

function extractClassText(block, className) {
  return extractAllClassText(block, className)[0] ?? "";
}

function extractAllClassText(block, className) {
  const pattern = new RegExp(`<[^>]*class=["'][^"']*\\b${escapeRegExp(className)}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/[^>]+>`, "gi");
  const values = [];
  let match;
  while ((match = pattern.exec(block)) !== null) {
    values.push(stripTags(match[1]).trim());
  }
  return values.filter(Boolean);
}

function extractHeadingText(block) {
  return stripTags(block.match(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i)?.[1] ?? "").trim();
}

function extractLink(block) {
  const scheduleLink = block.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>\s*(?:Schedule|Book|Next available)[\s\S]*?<\/a>/i);
  if (scheduleLink) {
    return decodeHtml(scheduleLink[1]);
  }

  return decodeHtml(block.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/i)?.[1] ?? "");
}

function normalizeUrl(url, sourceUrl) {
  if (!url) {
    return "";
  }
  try {
    return new URL(url, sourceUrl.startsWith("fixture://") ? "https://www.orlandohealth.com" : sourceUrl).toString();
  } catch {
    return url;
  }
}

function stripTags(value) {
  return String(value).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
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

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
