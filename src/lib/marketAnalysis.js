import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseCsv } from "./csv.js";

export async function loadMarketAnalysis(root) {
  const tableRoot = resolve(root, "reference/analysis-zip/analysis/tables");

  try {
    const [zipSpecialty, specialtySummary, zipSummary, ahGapRows] = await Promise.all([
      readCsv(resolve(tableRoot, "zip_specialty_enriched.csv")),
      readCsv(resolve(tableRoot, "specialty_summary.csv")),
      readCsv(resolve(tableRoot, "zip_summary.csv")),
      readCsv(resolve(tableRoot, "ah_gap_competitor_present.csv"))
    ]);

    return buildMarketAnalysis({ zipSpecialty, specialtySummary, zipSummary, ahGapRows });
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function buildMarketAnalysis({ zipSpecialty, specialtySummary, zipSummary, ahGapRows }) {
  const departmentTotals = specialtySummary.reduce((totals, row) => {
    totals.total += toNumber(row.total_departments);
    totals.ah += toNumber(row.ah_departments);
    totals.oh += toNumber(row.oh_departments);
    totals.hca += toNumber(row.hca_departments);
    return totals;
  }, { total: 0, ah: 0, oh: 0, hca: 0 });

  const totals = {
    zip_specialty_rows: zipSpecialty.length,
    facility_zips: new Set(zipSpecialty.map((row) => row.location_zip).filter(Boolean)).size,
    specialties: new Set(zipSpecialty.map((row) => row.specialty).filter(Boolean)).size,
    ah_live_rows: zipSpecialty.filter((row) => toBool(row.ah_live)).length,
    ah_competitor_overlap: zipSpecialty.filter((row) => toNumber(row.ah_department_count) > 0 && competitorCount(row) > 0).length,
    ah_only: zipSpecialty.filter((row) => toNumber(row.ah_department_count) > 0 && competitorCount(row) === 0).length,
    oh_only: zipSpecialty.filter((row) => toNumber(row.ah_department_count) === 0 && toNumber(row.oh_department_count) > 0 && toNumber(row.hca_department_count) === 0).length,
    hca_only: zipSpecialty.filter((row) => toNumber(row.ah_department_count) === 0 && toNumber(row.hca_department_count) > 0 && toNumber(row.oh_department_count) === 0).length,
    all_three: zipSpecialty.filter((row) => toNumber(row.ah_department_count) > 0 && toNumber(row.oh_department_count) > 0 && toNumber(row.hca_department_count) > 0).length,
    ah_gap_competitor_present: ahGapRows.length,
    total_department_rows: departmentTotals.total,
    ah_department_rows: departmentTotals.ah,
    oh_department_rows: departmentTotals.oh,
    hca_department_rows: departmentTotals.hca
  };

  const opportunities = ahGapRows
    .map((row) => {
      const ohCount = toNumber(row.oh_department_count);
      const hcaCount = toNumber(row.hca_department_count);
      const systems = [
        ohCount > 0 ? "OH" : "",
        hcaCount > 0 ? "HCA" : ""
      ].filter(Boolean);
      const totalCompetitorDepartments = ohCount + hcaCount;
      const footprint = competitiveFootprintSignal(row, totalCompetitorDepartments, systems.length);

      return {
        location_zip: row.location_zip,
        specialty: row.specialty,
        oh_department_count: ohCount,
        hca_department_count: hcaCount,
        competitor_systems: systems,
        competitor_department_count: totalCompetitorDepartments,
        oh_departments: splitDepartments(row.oh_departments),
        hca_departments: splitDepartments(row.hca_departments),
        oh_status: row.oh_status,
        hca_status: row.hca_status,
        opportunity_score: footprint.score,
        score_components: footprint.components,
        priority: priorityForFootprintScore(footprint.score)
      };
    })
    .sort((left, right) => right.opportunity_score - left.opportunity_score || left.specialty.localeCompare(right.specialty));

  const sharedFootprints = zipSpecialty
    .filter((row) => toNumber(row.ah_department_count) > 0 && competitorCount(row) > 0)
    .map((row) => {
      const ahCount = toNumber(row.ah_department_count);
      const ohCount = toNumber(row.oh_department_count);
      const hcaCount = toNumber(row.hca_department_count);
      const systems = [
        ohCount > 0 ? "OH" : "",
        hcaCount > 0 ? "HCA" : ""
      ].filter(Boolean);
      const totalCompetitorDepartments = ohCount + hcaCount;
      const footprint = competitiveFootprintSignal(row, totalCompetitorDepartments, systems.length);

      return {
        location_zip: row.location_zip,
        specialty: row.specialty,
        ah_department_count: ahCount,
        oh_department_count: ohCount,
        hca_department_count: hcaCount,
        competitor_systems: systems,
        competitor_department_count: totalCompetitorDepartments,
        ah_departments: splitDepartments(row.ah_departments),
        oh_departments: splitDepartments(row.oh_departments),
        hca_departments: splitDepartments(row.hca_departments),
        ah_status: row.ah_status,
        oh_status: row.oh_status,
        hca_status: row.hca_status,
        shared_footprint_score: footprint.score,
        score_components: footprint.components
      };
    })
    .sort((left, right) =>
      right.shared_footprint_score - left.shared_footprint_score
      || left.location_zip.localeCompare(right.location_zip)
      || left.specialty.localeCompare(right.specialty)
    );

  const specialties = specialtySummary
    .map((row) => {
      const competitorOnly = toNumber(row.competitor_only);
      const overlap = toNumber(row.ah_competitor_overlap);
      const ahLive = toNumber(row.ah_live_zip_count);
      const score = competitorOnly * 7
        + overlap * 3
        + toNumber(row.oh_zip_count) * 1.5
        + toNumber(row.hca_zip_count) * 1.5
        - ahLive;

      return {
        specialty: row.specialty,
        zip_count: toNumber(row.zip_count),
        ah_zip_count: toNumber(row.ah_zip_count),
        oh_zip_count: toNumber(row.oh_zip_count),
        hca_zip_count: toNumber(row.hca_zip_count),
        ah_live_zip_count: ahLive,
        competitor_only: competitorOnly,
        ah_competitor_overlap: overlap,
        total_departments: toNumber(row.total_departments),
        opportunity_score: Math.round(score)
      };
    })
    .sort((left, right) => right.opportunity_score - left.opportunity_score || left.specialty.localeCompare(right.specialty));

  const zips = zipSummary
    .map((row) => {
      const score = toNumber(row.ah_gap) * 9
        + toNumber(row.oh_specialties) * 2
        + toNumber(row.hca_specialties) * 2
        + toNumber(row.distinct_specialties);

      return {
        location_zip: row.location_zip,
        distinct_specialties: toNumber(row.distinct_specialties),
        ah_specialties: toNumber(row.ah_specialties),
        oh_specialties: toNumber(row.oh_specialties),
        hca_specialties: toNumber(row.hca_specialties),
        ah_live_specialties: toNumber(row.ah_live_specialties),
        ah_gap: toNumber(row.ah_gap),
        total_departments: toNumber(row.total_departments),
        opportunity_score: score
      };
    })
    .sort((left, right) => right.opportunity_score - left.opportunity_score || left.location_zip.localeCompare(right.location_zip));

  return {
    generated_at: zipSpecialty[0]?.generated_at ?? null,
    source: "reference/analysis-zip/analysis",
    totals,
    opportunities,
    sharedFootprints,
    specialties,
    zips,
    source_notes: [
      "OH and HCA presence is primarily directory inventory in this imported analysis.",
      "The competitive footprint signal caps department depth and adds competitor-system breadth, specialty tier, and access-evidence quality. It is not a demand, revenue, or confirmed-access score.",
      "Shared footprint rows mean AH and at least one competitor both appear in the same ZIP-specialty.",
      "Blank competitor next-available fields mean not publicly extractable from that workflow, not necessarily no availability.",
      "AH live slot signals appear where the source export exposed public MyChart slots."
    ]
  };
}

async function readCsv(path) {
  return parseCsv(await readFile(path, "utf8"));
}

function competitorCount(row) {
  return toNumber(row.oh_department_count) + toNumber(row.hca_department_count);
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toBool(value) {
  return String(value).toLowerCase() === "true";
}

function splitDepartments(value) {
  return String(value ?? "")
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

function competitiveFootprintSignal(row, competitorDepartmentCount, competitorSystemCount) {
  const components = {
    department_depth_score: departmentDepthScore(competitorDepartmentCount),
    competitor_system_score: competitorSystemScore(competitorSystemCount),
    specialty_weight: specialtyWeight(row.specialty),
    access_signal_score: accessSignalScore(row)
  };
  return {
    score: Object.values(components).reduce((sum, value) => sum + value, 0),
    components
  };
}

function departmentDepthScore(departmentCount) {
  if (departmentCount >= 3) {
    return 16;
  }
  if (departmentCount === 2) {
    return 10;
  }
  if (departmentCount === 1) {
    return 6;
  }
  return 0;
}

function competitorSystemScore(systemCount) {
  if (systemCount >= 2) {
    return 12;
  }
  if (systemCount === 1) {
    return 6;
  }
  return 0;
}

function specialtyWeight(specialty) {
  const value = String(specialty).toLowerCase();
  if (/(primary care|family medicine|internal medicine|obstetrics|gynecology|cardiology|orthopedic|orthopaedic)/.test(value)) {
    return 10;
  }
  if (/(gastroenterology|urology|general surgery|oncology|neurology)/.test(value)) {
    return 7;
  }
  if (/(pediatrics|endocrinology|behavioral health|ent|otolaryngology|vascular|pulmonology)/.test(value)) {
    return 4;
  }
  return 2;
}

function accessSignalScore(row) {
  const evidence = [
    row.oh_status,
    row.hca_status,
    row.oh_next_date,
    row.oh_next_time,
    row.hca_next_date,
    row.hca_next_time
  ].join(" ").toLowerCase();

  if (/(verified public slot|actual public slot|actual appointment|slots? captured)/.test(evidence)
    || Boolean(row.oh_next_date && row.oh_next_time)
    || Boolean(row.hca_next_date && row.hca_next_time)) {
    return 8;
  }
  if (/(online scheduling|calendar button|calendar|schedule online)/.test(evidence)) {
    return 4;
  }
  if (/(workflow gated|inventory only|directory)/.test(evidence)) {
    return 2;
  }
  return 0;
}

function priorityForFootprintScore(score) {
  if (score >= 34) {
    return "high";
  }
  if (score >= 22) {
    return "medium";
  }
  if (score >= 12) {
    return "watch";
  }
  return "low";
}
