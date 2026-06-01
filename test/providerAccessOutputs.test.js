import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProviderAccessDerivedOutputs,
  comparabilityStatus,
  isFairComparisonRecord
} from "../src/lib/providerAccessOutputs.js";

test("provider access outputs quarantine specialty 11 and build AH/OH 13-day comparison", () => {
  const records = [
    {
      displaySystem: "AdventHealth",
      specialty: "Cardiology",
      hasActualAppointmentTime: true,
      dateString: "2026-06-03",
      timeString: "9:00 AM",
      daysAhead: "2"
    },
    {
      displaySystem: "Orlando Health",
      specialty: "Cardiology",
      hasActualAppointmentTime: "true",
      dateString: "2026-06-04",
      timeString: "10:00 AM",
      daysAhead: "13"
    },
    {
      displaySystem: "AdventHealth",
      specialty: "Cardiology",
      hasActualAppointmentTime: true,
      dateString: "2026-07-01",
      timeString: "11:00 AM",
      daysAhead: "30"
    },
    {
      displaySystem: "Orlando Health",
      specialty: "11",
      hasActualAppointmentTime: true,
      dateString: "2026-06-05",
      timeString: "8:00 AM",
      daysAhead: "3"
    },
    {
      displaySystem: "HCA Florida",
      specialty: "Primary Care",
      hasActualAppointmentTime: false,
      calendarOnWebsite: true
    }
  ];

  const outputs = buildProviderAccessDerivedOutputs(records);

  assert.equal(outputs.fairComparisonRecords.length, 2);
  assert.equal(outputs.specialty11QuarantineRecords.length, 1);
  assert.equal(outputs.hcaBookingSignalOnlyRecords.length, 1);
  assert.equal(isFairComparisonRecord(records[2]), false);
  assert.equal(comparabilityStatus(records[2]), "excluded_ah_oh_actual_slot_outside_13_days");
  assert.equal(comparabilityStatus(records[3]), "quarantined_specialty_11");
  assert.match(outputs.qaSummaryMarkdown, /same 13-day window/);
});
