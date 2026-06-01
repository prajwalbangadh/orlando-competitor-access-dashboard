import test from "node:test";
import assert from "node:assert/strict";
import { renderDashboard } from "../src/lib/htmlReport.js";

test("renderDashboard includes interactive controls and demo data label", () => {
  const html = renderDashboard(
    [
      {
        specialty: "Primary Care",
        market: "Orlando",
        competitor: "Orlando Health",
        competitor_provider_count: 1,
        competitor_location_count: 1,
        competitor_earliest_available_date: "2026-06-02",
        competitor_third_next_available_date: "2026-06-05",
        our_earliest_available_date: "2026-06-04",
        our_third_next_available_date: "2026-06-11",
        earliest_delta_days: -2,
        third_next_delta_days: -6,
        access_position: "competitor_ahead",
        best_competitor_provider: "Alicia Moreno, MD",
        best_competitor_location: "Downtown Orlando",
        source_url: "fixture://orlando-health-search"
      }
    ],
    [
      {
        specialty: "Primary Care",
        providerName: "Alicia Moreno, MD",
        locationName: "Downtown Orlando",
        appointmentDates: ["2026-06-02", "2026-06-05", "2026-06-10"],
        sourceUrl: "fixture://orlando-health-search"
      }
    ],
    "2026-05-28T12:00:00.000Z"
  );

  assert.match(html, /Demo fixture data/);
  assert.match(html, /HCA does not have public appointment times available/);
  assert.match(html, /Competitor Footprint Summary/);
  assert.match(html, /Current View/);
  assert.match(html, /data-page-tab="executive"/);
  assert.match(html, /data-page-tab="market"/);
  assert.match(html, /data-page-tab="live"/);
  assert.match(html, /data-page-tab="access"/);
  assert.match(html, /id="search"/);
  assert.match(html, /id="sort"/);
  assert.match(html, /data-status="both_systems"/);
  assert.match(html, /id="detail-body"/);
});

test("renderDashboard includes market coverage controls when analysis is provided", () => {
  const html = renderDashboard(
    [],
    [],
    "2026-05-29T12:00:00.000Z",
    {
      generated_at: "2026-05-29T13:14:27.201Z",
      source: "reference/analysis-zip/analysis",
      totals: {
        zip_specialty_rows: 1197,
        ah_gap_competitor_present: 599,
        facility_zips: 208,
        specialties: 99,
        ah_live_rows: 146
      },
      opportunities: [
        {
          location_zip: "32765",
          specialty: "Bariatric Surgery",
          oh_department_count: 0,
          hca_department_count: 1,
          competitor_systems: ["HCA"],
          competitor_department_count: 1,
          oh_departments: [],
          hca_departments: ["HCA Florida Oviedo Surgical Specialists"],
          oh_status: "",
          hca_status: "Directory only",
          opportunity_score: 24,
          priority: "watch"
        }
      ],
      specialties: [],
      zips: [],
      source_notes: []
    }
  );

  assert.match(html, /Market Coverage Intelligence/);
  assert.match(html, /Total Online Appointments Found/);
  assert.match(html, /Online Appointment Advantage/);
  assert.match(html, /data-conclusion/);
  assert.match(html, /Orlando market competitor map/);
  assert.match(html, /id="market-search"/);
  assert.match(html, /id="market-region"/);
  assert.match(html, /id="market-zip"/);
  assert.match(html, /id="priority-chart"/);
  assert.match(html, /id="competitor-chart"/);
  assert.match(html, /id="clear-market-filters"/);
  assert.match(html, /data-region="north_orlando"/);
  assert.match(html, /data-region="orlando_core"/);
  assert.match(html, /data-region="west_south"/);
  assert.match(html, /Seminole \/ North Orlando \[327\]/);
  assert.match(html, /Orlando Core \[328\]/);
  assert.match(html, /West and South Orlando \[347\]/);
  assert.match(html, /Competitor Services Without AH Found/);
  assert.match(html, /Services Where AH And Competitors Both Appear/);
  assert.match(html, /Shared Service Lines/);
  assert.match(html, /Service Lines With Most Competitor-Only Matches/);
  assert.match(html, /High is 34\+/);
  assert.match(html, /state\.selectedOpportunityKey === button\.dataset\.opportunityKey/);
  assert.match(html, /ZIP Hotspots/);
});

test("renderDashboard limits appointment comparisons to AH and Orlando Health", () => {
  const html = renderDashboard(
    [],
    [],
    "2026-05-29T12:00:00.000Z",
    null,
    null,
    {
      dashboardScope: "Orlando market ZIP prefixes 327/328/347",
      orlandoMasterFile: "output/orlando-master-provider-access.csv",
      dashboardSlots: [
        {
          system: "AdventHealth",
          providerName: "Ada AH",
          specialty: "Primary Care",
          flowId: "adventhealth-primary-care-new-patient",
          locationName: "AH Clinic",
          city: "Orlando",
          state: "FL",
          zip: "32803",
          daysAhead: "1",
          dateString: "2026-06-01",
          timeString: "9:00 AM",
          timeZone: "EDT"
        },
        {
          system: "Orlando Health",
          providerName: "Owen OH",
          specialty: "Primary Care",
          flowId: "orlando-health-primary-care-new-patient",
          locationName: "OH Clinic",
          city: "Orlando",
          state: "FL",
          zip: "32806",
          daysAhead: "2",
          dateString: "2026-06-02",
          timeString: "10:00 AM",
          timeZone: "EDT"
        },
        {
          system: "HCA Florida",
          providerName: "Hank HCA",
          specialty: "Primary Care",
          flowId: "hca-florida-orlando-new-patient-online-booking-a-z",
          locationName: "HCA Clinic",
          city: "Lake Mary",
          state: "FL",
          zip: "32746",
          daysAhead: "3",
          dateString: "2026-06-03",
          timeString: "11:00 AM",
          timeZone: "EDT"
        }
      ],
      dashboardSlotRuns: [
        { system: "AdventHealth", flowId: "adventhealth-primary-care-new-patient", status: "slots_captured", specialty: "Primary Care", slotCount: 1, providerCount: 1 },
        { system: "Orlando Health", flowId: "orlando-health-primary-care-new-patient", status: "slots_captured", specialty: "Primary Care", slotCount: 1, providerCount: 1 },
        { system: "HCA Florida", flowId: "hca-florida-orlando-new-patient-online-booking-a-z", status: "provider_search_captured", specialty: "Primary Care", slotCount: 1, providerCount: 1 }
      ],
      dashboardHcaRecords: []
    }
  );

  assert.match(html, /HCA appointment-time note/);
  assert.match(html, /AH\/OH Slot Rows<\/span><strong>2<\/strong>/);
  assert.match(html, /AH \/ Orlando Appointment Capture Outcomes/);
  assert.match(html, /<span class="result-count">2 flows<\/span>/);
  assert.match(html, /AH vs Orlando Health Appointment Times/);
});
