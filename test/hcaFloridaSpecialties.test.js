import test from "node:test";
import assert from "node:assert/strict";
import { parseHcaSpecialtiesHtml } from "../src/scrapers/hcaFloridaSpecialties.js";

test("parseHcaSpecialtiesHtml captures primary and related HCA specialties", () => {
  const specialties = Array.from({ length: 11 }, (_, index) => ({
    id: `id-${index}`,
    taxonomyId: `tax-${index}`,
    name: index === 0 ? "Cardiology" : `Specialty ${index}`,
    url: index === 0 ? "/specialties/cardiology" : undefined,
    shortDescription: index === 0 ? "Heart care" : "",
    related: index === 0
      ? [{ id: "rel-1", taxonomyId: "rel-tax-1", name: "Cardiac catheterization", url: "/specialties/cardiology/cardiac-catheterization", shortDescription: "Cath care" }]
      : []
  }));
  const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: {
      pageProps: {
        layoutData: {
          sitecore: {
            route: {
              placeholders: {
                body: [{ placeholders: { section: [{ fields: { specialties } }] } }]
              }
            }
          }
        }
      }
    }
  })}</script>`;

  const rows = parseHcaSpecialtiesHtml(html, {
    system: "HCA Florida",
    market: "Florida",
    sourceUrl: "https://www.hcafloridaphysicians.com/specialties",
    scrapedAt: "2026-06-01T00:00:00.000Z"
  });

  assert.equal(rows.length, 12);
  assert.equal(rows[0].recordType, "hca_specialty_catalog_primary");
  assert.equal(rows[0].specialty, "Cardiology");
  assert.equal(rows[1].recordType, "hca_specialty_catalog_related");
  assert.equal(rows[1].specialty, "Cardiac catheterization");
  assert.equal(rows[1].parentSpecialty, "Cardiology");
  assert.equal(rows[0].hasPublicAppointmentTimes, false);
});
