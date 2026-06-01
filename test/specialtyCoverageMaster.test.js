import test from "node:test";
import assert from "node:assert/strict";
import { buildSpecialtyCoverageMaster } from "../src/lib/specialtyCoverageMaster.js";

test("buildSpecialtyCoverageMaster combines AH/OH slots, HCA signals, and HCA catalog rows", () => {
  const result = buildSpecialtyCoverageMaster({
    orlandoMasterRecords: [
      {
        recordType: "appointment_slot",
        displaySystem: "AdventHealth",
        specialty: "Cardiology",
        hasActualAppointmentTime: "true",
        daysAhead: "3",
        providerIdentifier: "ah-1",
        locationName: "AH Clinic",
        dashboardMarket: "Orlando"
      },
      {
        recordType: "appointment_slot",
        displaySystem: "Orlando Health",
        specialty: "Cardiology",
        hasActualAppointmentTime: "true",
        daysAhead: "4",
        providerIdentifier: "oh-1",
        locationName: "OH Clinic",
        dashboardMarket: "Orlando"
      },
      {
        recordType: "provider_calendar_signal",
        displaySystem: "HCA Florida",
        specialty: "Urology",
        providerIdentifier: "hca-1",
        locationName: "HCA Clinic",
        dashboardMarket: "Orlando"
      },
      {
        recordType: "appointment_slot",
        displaySystem: "AdventHealth",
        specialty: "11",
        hasActualAppointmentTime: "true",
        providerIdentifier: "bad-1"
      }
    ],
    hcaSpecialtyCatalogRecords: [
      {
        recordType: "hca_specialty_catalog_primary",
        specialty: "Cardiology",
        relatedSpecialtyCount: "1",
        sourceUrl: "https://www.hcafloridaphysicians.com/specialties"
      },
      {
        recordType: "hca_specialty_catalog_related",
        specialty: "Cardiac catheterization",
        parentSpecialty: "Cardiology",
        sourceUrl: "https://www.hcafloridaphysicians.com/specialties/cardiology/cardiac-catheterization"
      }
    ]
  });

  assert.equal(result.coverageRows.some((row) => row.specialty === "11"), false);
  assert.equal(result.coverageRows.filter((row) => row.coverageSource === "public_appointment_slot_capture").length, 2);
  assert.equal(result.coverageRows.filter((row) => row.coverageSource === "provider_calendar_signal_capture").length, 1);
  assert.equal(result.coverageRows.filter((row) => row.coverageSource === "hca_florida_specialties_catalog").length, 2);
  assert.equal(result.summaryRows.some((row) => row.system === "HCA Florida" && row.coverageSource === "hca_florida_specialties_catalog"), true);
});
