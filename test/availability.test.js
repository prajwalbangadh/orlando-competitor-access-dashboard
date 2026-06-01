import test from "node:test";
import assert from "node:assert/strict";
import { parseDate, summarizeAvailability } from "../src/lib/availability.js";

test("parseDate normalizes common scheduling date formats", () => {
  assert.equal(parseDate("2026-06-02"), "2026-06-02");
  assert.equal(parseDate("June 2, 2026"), "2026-06-02");
  assert.equal(parseDate("6/2/2026"), "2026-06-02");
});

test("summarizeAvailability compares third-next dates by specialty", () => {
  const records = [
    {
      competitor: "Orlando Health",
      market: "Orlando",
      specialty: "Primary Care",
      providerName: "A",
      locationName: "Clinic",
      appointmentDates: ["2026-06-02", "2026-06-05", "2026-06-10"]
    },
    {
      competitor: "Orlando Health",
      market: "Orlando",
      specialty: "Primary Care",
      providerName: "B",
      locationName: "Clinic 2",
      appointmentDates: ["2026-06-03", "2026-06-12"]
    }
  ];
  const baseline = [
    {
      specialty: "Primary Care",
      market: "Orlando",
      earliest_available_date: "2026-06-04",
      third_next_available_date: "2026-06-11"
    }
  ];

  const [summary] = summarizeAvailability(records, baseline);

  assert.equal(summary.competitor_earliest_available_date, "2026-06-02");
  assert.equal(summary.competitor_third_next_available_date, "2026-06-05");
  assert.equal(summary.third_next_delta_days, -6);
  assert.equal(summary.access_position, "competitor_ahead");
});
