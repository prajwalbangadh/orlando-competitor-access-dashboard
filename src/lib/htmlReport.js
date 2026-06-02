import { EXPANDED_COMPARISON_DAYS, FAIR_COMPARISON_DAYS, ORLANDO_FAIR_COMPARISON_FILE, isFairComparisonRecord } from "./providerAccessOutputs.js";

export function renderDashboard(summary, records, generatedAt = new Date().toISOString(), marketAnalysis = null, liveCompetitorData = null, publicAccessData = null) {
  const isFloridaAppointmentScope = String(publicAccessData?.dashboardScope ?? "").toLowerCase().includes("florida");
  const subhead = isFloridaAppointmentScope
    ? "Florida public appointment timing from the current master: fresh AH slots, expanded OH slots, and HCA booking-signal inventory."
    : "Orlando-market access timing and ZIP-specialty competitor coverage, with full Florida scrape files preserved for expansion.";
  const currentMasterFile = publicAccessData?.floridaCurrentMasterFile
    ?? publicAccessData?.expandedMasterFile
    ?? "";
  const payload = {
    generatedAt,
    dataStatus: getDataStatus(records, publicAccessData),
    marketAnalysis: isFloridaAppointmentScope ? null : marketAnalysis,
    liveCompetitorData,
    publicAccessData: slimPublicAccessPayload(publicAccessData),
    summary: isFloridaAppointmentScope ? [] : summary,
    records: isFloridaAppointmentScope ? [] : records
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Competitive Access Monitor</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #202124;
      --muted: #5f6368;
      --line: #d8dee4;
      --surface: #ffffff;
      --soft: #f5f7fa;
      --soft-2: #eef3f7;
      --brand: #005eb8;
      --teal: #00856f;
      --gold: #b7791f;
      --red: #b42318;
      --green: #067647;
      --focus: #174ea6;
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      color: var(--ink);
      background: var(--surface);
      font-family: Arial, Helvetica, sans-serif;
      letter-spacing: 0;
    }

    button,
    input,
    select {
      font: inherit;
    }

    button {
      cursor: pointer;
    }

    header {
      padding: 22px clamp(16px, 4vw, 44px);
      background: #073b65;
      color: #fff;
      border-bottom: 5px solid var(--teal);
    }

    .header-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 18px;
      flex-wrap: wrap;
    }

    h1 {
      margin: 0;
      font-size: clamp(24px, 4vw, 36px);
      line-height: 1.1;
      font-weight: 760;
    }

    .subhead {
      margin: 7px 0 0;
      color: rgba(255, 255, 255, 0.84);
      font-size: 14px;
      line-height: 1.4;
    }

    .header-note {
      max-width: 980px;
      margin: 14px 0 0;
      border: 1px solid rgba(255, 255, 255, 0.42);
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.14);
      padding: 10px 12px;
      color: #fff;
      font-size: 13px;
      line-height: 1.4;
    }

    .header-note strong {
      font-weight: 760;
    }

    .data-pill {
      display: inline-flex;
      min-height: 32px;
      align-items: center;
      border: 1px solid rgba(255, 255, 255, 0.38);
      border-radius: 999px;
      padding: 6px 12px;
      color: #fff;
      background: rgba(255, 255, 255, 0.12);
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }

    main {
      min-height: calc(100vh - 120px);
      background: var(--surface);
    }

    .page-tabs {
      position: sticky;
      top: 0;
      z-index: 8;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 12px clamp(16px, 4vw, 44px);
      border-bottom: 1px solid var(--line);
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
    }

    .page-tab {
      min-height: 36px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: #fff;
      color: var(--ink);
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 760;
    }

    .page-tab[aria-current="page"] {
      border-color: var(--focus);
      background: #e8f0fe;
      color: var(--focus);
    }

    [data-page][hidden] {
      display: none !important;
    }

    section {
      padding: 22px clamp(16px, 4vw, 44px);
      border-bottom: 1px solid var(--line);
    }

    .app-shell {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
      align-items: start;
    }

    .page-content {
      min-width: 0;
    }

    .executive {
      display: grid;
      gap: 16px;
      background: #fff;
    }

    .exec-kpis {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }

    .exec-card {
      min-height: 116px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 14px;
      display: grid;
      gap: 10px;
      align-content: space-between;
      text-align: left;
    }

    .exec-card:hover,
    .exec-card.active {
      border-color: var(--focus);
      background: #f2f7fb;
    }

    .exec-card span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
    }

    .exec-card strong {
      font-size: 28px;
      line-height: 1;
    }

    .exec-card small {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.35;
    }

    .exec-chart-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .chart-card {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 14px;
      display: grid;
      gap: 12px;
      min-width: 0;
    }

    .chart-card h3,
    .exec-rail h3 {
      margin: 0;
      font-size: 14px;
      line-height: 1.25;
    }

    .chart-bars {
      display: grid;
      gap: 8px;
    }

    .chart-row {
      width: 100%;
      border: 0;
      border-radius: 7px;
      background: transparent;
      padding: 5px 0;
      display: grid;
      grid-template-columns: minmax(92px, 0.9fr) minmax(90px, 1.2fr) 44px;
      gap: 8px;
      align-items: center;
      text-align: left;
    }

    .chart-row:hover,
    .chart-row.active {
      background: #f2f7fb;
    }

    .chart-label {
      color: var(--ink);
      font-size: 12px;
      font-weight: 700;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .chart-track {
      height: 10px;
      border-radius: 999px;
      background: #edf1f5;
      overflow: hidden;
    }

    .chart-fill {
      display: block;
      height: 100%;
      min-width: 4px;
      border-radius: inherit;
      background: var(--brand);
    }

    .chart-value {
      color: var(--muted);
      font-size: 12px;
      font-weight: 760;
      text-align: right;
    }

    .stacked-track {
      height: 12px;
      border-radius: 999px;
      background: #edf1f5;
      overflow: hidden;
    }

    .stacked-stack {
      height: 100%;
      display: flex;
      border-radius: inherit;
      overflow: hidden;
    }

    .stacked-segment {
      min-width: 3px;
      height: 100%;
    }

    .segment-oh {
      background: var(--brand);
    }

    .segment-hca {
      background: var(--gold);
    }

    .segment-both {
      background: var(--teal);
    }

    .mini-legend,
    .heatmap-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 12px;
      align-items: center;
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
    }

    .legend-dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      display: inline-block;
      margin-right: 5px;
      vertical-align: -1px;
      background: var(--muted);
    }

    .legend-dot.ah {
      background: var(--teal);
    }

    .legend-dot.oh {
      background: var(--brand);
    }

    .legend-dot.hca {
      background: var(--gold);
    }

    .source-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }

    .source-card {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 12px;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      gap: 10px;
      align-items: start;
    }

    .source-card strong {
      display: block;
      font-size: 13px;
      line-height: 1.25;
    }

    .source-card small {
      display: block;
      margin-top: 4px;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.35;
    }

    .source-score {
      width: 12px;
      height: 42px;
      border-radius: 999px;
      background: linear-gradient(to top, var(--green) 0 72%, #e8edf3 72% 100%);
    }

    .source-score.medium {
      background: linear-gradient(to top, var(--gold) 0 52%, #e8edf3 52% 100%);
    }

    .source-score.watch {
      background: linear-gradient(to top, var(--muted) 0 34%, #e8edf3 34% 100%);
    }

    .filter-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .filter-chip {
      min-height: 28px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--soft-2);
      color: var(--ink);
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 700;
    }

    .filter-chip.clear {
      background: #fff;
      color: var(--focus);
      border-color: var(--focus);
    }

    .exec-rail {
      position: sticky;
      top: 12px;
      min-height: calc(100vh - 24px);
      border-left: 1px solid var(--line);
      background: #fbfcfd;
      padding: 16px;
      display: grid;
      gap: 14px;
      align-content: start;
    }

    .rail-stat {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      padding: 11px;
      display: grid;
      gap: 5px;
    }

    .rail-stat span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
    }

    .rail-stat strong {
      font-size: 20px;
      line-height: 1.15;
    }

    .rail-mini-chart {
      display: grid;
      gap: 7px;
    }

    h2 {
      margin: 0;
      font-size: 18px;
      line-height: 1.25;
    }

    .metrics {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
      background: var(--soft);
    }

    .metric {
      position: relative;
      min-height: 104px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 14px;
      display: grid;
      align-content: space-between;
      gap: 8px;
    }

    .metric[data-conclusion] {
      cursor: help;
      outline: none;
    }

    .metric[data-conclusion]::after {
      content: attr(data-conclusion);
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: calc(100% + 8px);
      z-index: 20;
      background: #122033;
      color: #fff;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 12px;
      font-weight: 600;
      line-height: 1.35;
      text-transform: none;
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.22);
      opacity: 0;
      pointer-events: none;
      transform: translateY(4px);
      transition: opacity 120ms ease, transform 120ms ease;
    }

    .metric[data-conclusion]:hover::after,
    .metric[data-conclusion]:focus-visible::after {
      opacity: 1;
      transform: translateY(0);
    }

    .metric span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .metric strong {
      font-size: 28px;
      line-height: 1;
    }

    .metric small {
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      line-height: 1.3;
    }

    .toolbar {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) auto minmax(170px, 220px);
      align-items: end;
      gap: 12px;
      background: #fff;
    }

    .field {
      display: grid;
      gap: 6px;
    }

    .field label,
    .control-label {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }

    input,
    select {
      width: 100%;
      height: 38px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: var(--surface);
      color: var(--ink);
      padding: 0 10px;
    }

    input:focus,
    select:focus,
    button:focus-visible {
      outline: 3px solid rgba(23, 78, 166, 0.22);
      outline-offset: 1px;
      border-color: var(--focus);
    }

    .segment-wrap {
      display: grid;
      gap: 6px;
    }

    .segments {
      display: inline-grid;
      grid-template-columns: repeat(4, minmax(90px, 1fr));
      border: 1px solid var(--line);
      border-radius: 8px;
      overflow: hidden;
      background: var(--surface);
    }

    .segment {
      height: 38px;
      border: 0;
      border-right: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      padding: 0 12px;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }

    .segment:last-child {
      border-right: 0;
    }

    .segment[aria-pressed="true"] {
      background: #e8f0fe;
      color: var(--focus);
    }

    .workspace {
      display: grid;
      grid-template-columns: minmax(0, 1.7fr) minmax(300px, 0.8fr);
      gap: 16px;
      align-items: start;
      background: var(--soft);
    }

    .table-panel,
    .detail-panel {
      min-width: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      overflow: hidden;
    }

    .panel-head {
      min-height: 54px;
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .result-count {
      color: var(--muted);
      font-size: 13px;
      white-space: nowrap;
    }

    .table-wrap {
      width: 100%;
      overflow-x: auto;
    }

    table {
      width: 100%;
      min-width: 900px;
      border-collapse: collapse;
    }

    th,
    td {
      padding: 12px 14px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
      font-size: 14px;
    }

    th {
      color: var(--muted);
      background: #f8fafc;
      font-size: 11px;
      text-transform: uppercase;
      white-space: nowrap;
    }

    tbody tr {
      transition: background 120ms ease;
    }

    tbody tr:hover,
    tbody tr.selected {
      background: #f2f7fb;
    }

    tbody tr:last-child td {
      border-bottom: 0;
    }

    .specialty-button {
      border: 0;
      background: transparent;
      color: var(--brand);
      padding: 0;
      font-weight: 760;
      text-align: left;
    }

    .muted {
      color: var(--muted);
      font-size: 12px;
      line-height: 1.4;
    }

    .badge {
      display: inline-flex;
      min-height: 26px;
      align-items: center;
      border-radius: 999px;
      padding: 4px 10px;
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }

    .competitor_ahead {
      background: var(--red);
    }

    .similar {
      background: var(--gold);
    }

    .we_ahead {
      background: var(--green);
    }

    .missing_baseline {
      background: var(--muted);
    }

    .both_systems {
      background: var(--brand);
    }

    .ah_only {
      background: var(--teal);
    }

    .oh_only {
      background: var(--red);
    }

    .bars {
      display: grid;
      gap: 6px;
      min-width: 170px;
    }

    .bar-row {
      display: grid;
      grid-template-columns: minmax(78px, auto) 1fr;
      align-items: center;
      gap: 8px;
      color: var(--muted);
      font-size: 12px;
    }

    .bar-track {
      height: 8px;
      border-radius: 99px;
      background: #edf1f5;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: inherit;
    }

    .competitor-bar {
      background: var(--brand);
    }

    .ours-bar {
      background: var(--teal);
    }

    .slot-mix {
      min-width: 210px;
    }

    .slot-mix .bar-row span {
      color: var(--ink);
      font-weight: 700;
      white-space: nowrap;
    }

    .slot-mix-detail {
      display: grid;
      gap: 10px;
      padding: 12px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #f8fafc;
    }

    .slot-mix-detail h2 {
      margin: 0;
      font-size: 14px;
    }

    .access-visuals {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      background: var(--soft);
    }

    .slot-supply-chart {
      display: grid;
      gap: 8px;
      padding: 14px;
    }

    .slot-supply-row {
      width: 100%;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      padding: 10px;
      display: grid;
      grid-template-columns: minmax(150px, 0.95fr) minmax(220px, 1.4fr) minmax(58px, auto);
      gap: 12px;
      align-items: center;
      text-align: left;
    }

    .slot-supply-row:hover,
    .slot-supply-row.selected {
      background: #f2f7fb;
      border-color: var(--focus);
    }

    .slot-supply-label strong {
      display: block;
      font-size: 13px;
      line-height: 1.25;
    }

    .slot-supply-total {
      color: var(--muted);
      font-size: 12px;
      font-weight: 760;
      text-align: right;
      white-space: nowrap;
    }

    .calendar-tools {
      display: grid;
      grid-template-columns: minmax(160px, 220px) minmax(180px, 1fr);
      gap: 12px;
      padding: 14px;
      border-bottom: 1px solid var(--line);
      background: #fbfcfd;
      align-items: end;
    }

    .calendar-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 6px;
      padding: 14px;
    }

    .calendar-weekday {
      color: var(--muted);
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
      text-align: center;
    }

    .calendar-day {
      min-height: 84px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      padding: 8px;
      display: grid;
      align-content: space-between;
      gap: 6px;
      text-align: left;
    }

    .calendar-day.has-slots {
      border-color: #9ec5fe;
      background: #f4f8ff;
    }

    .calendar-day[aria-pressed="true"] {
      border-color: var(--focus);
      box-shadow: inset 0 0 0 1px var(--focus);
      background: #e8f0fe;
    }

    .calendar-date {
      font-weight: 800;
      font-size: 13px;
    }

    .calendar-counts {
      display: grid;
      gap: 3px;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
    }

    .daily-slots {
      padding: 14px;
      border-top: 1px solid var(--line);
      display: grid;
      gap: 10px;
      max-height: 360px;
      overflow: auto;
    }

    .daily-slot-card {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px;
      background: #fff;
      display: grid;
      gap: 5px;
    }

    .specialty-calendar-tools {
      display: grid;
      grid-template-columns: minmax(160px, 220px) minmax(180px, 1fr);
      gap: 12px;
      padding: 14px;
      border-bottom: 1px solid var(--line);
      background: #fbfcfd;
      align-items: end;
    }

    .specialty-calendar-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 14px;
      padding: 12px 14px 0;
      color: var(--muted);
      font-size: 12px;
      font-weight: 700;
    }

    .specialty-calendar-wrap {
      overflow-x: auto;
      padding: 14px;
    }

    .specialty-calendar-grid {
      display: grid;
      grid-template-columns: minmax(180px, 220px) repeat(var(--specialty-date-cols, 7), minmax(76px, 88px));
      gap: 6px;
      min-width: max-content;
    }

    .specialty-calendar-corner,
    .specialty-calendar-header,
    .specialty-calendar-label,
    .specialty-calendar-cell {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #fff;
      padding: 8px;
      min-height: 58px;
    }

    .specialty-calendar-corner,
    .specialty-calendar-header {
      background: #f8fafc;
      color: var(--muted);
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
    }

    .specialty-calendar-label {
      position: sticky;
      left: 0;
      z-index: 1;
      display: grid;
      gap: 4px;
      align-content: center;
      font-weight: 760;
      box-shadow: 6px 0 10px rgba(255, 255, 255, 0.78);
    }

    .specialty-calendar-label small,
    .specialty-calendar-header small {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      text-transform: none;
    }

    .specialty-calendar-cell {
      width: 100%;
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 3px;
      text-align: center;
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      border-style: dashed;
    }

    .specialty-calendar-cell.has-slots {
      cursor: pointer;
      border-style: solid;
      color: var(--ink);
    }

    .specialty-calendar-cell.ah-only {
      background: #e6f4f1;
      border-color: rgba(0, 133, 111, 0.5);
    }

    .specialty-calendar-cell.oh-only {
      background: #e8f0fe;
      border-color: rgba(0, 94, 184, 0.45);
    }

    .specialty-calendar-cell.both {
      background: #edf8f5;
      border-color: var(--teal);
      box-shadow: inset 0 0 0 1px rgba(0, 133, 111, 0.35);
    }

    .specialty-calendar-cell.selected {
      outline: 3px solid rgba(23, 78, 166, 0.24);
      border-color: var(--focus);
    }

    .specialty-calendar-status {
      font-size: 12px;
      font-weight: 800;
    }

    .delta {
      font-weight: 760;
      white-space: nowrap;
    }

    .delta.bad {
      color: var(--red);
    }

    .delta.good {
      color: var(--green);
    }

    .detail-panel {
      position: sticky;
      top: 12px;
    }

    .detail-body {
      padding: 16px;
      display: grid;
      gap: 14px;
    }

    .detail-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .detail-stat {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 12px;
      background: #fbfcfd;
      display: grid;
      gap: 6px;
      min-height: 74px;
    }

    .detail-stat span {
      color: var(--muted);
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
    }

    .detail-stat strong {
      font-size: 16px;
      line-height: 1.2;
    }

    .provider-list {
      display: grid;
      gap: 10px;
    }

    .provider-card {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 12px;
      background: var(--surface);
      display: grid;
      gap: 7px;
    }

    .provider-card strong {
      font-size: 14px;
      line-height: 1.25;
    }

    .date-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .date-chip {
      min-height: 24px;
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 3px 8px;
      color: var(--ink);
      background: var(--soft-2);
      font-size: 12px;
      white-space: nowrap;
    }

    .empty {
      padding: 24px;
      color: var(--muted);
      font-size: 14px;
      text-align: center;
    }

    .intelligence {
      background: #fff;
      display: grid;
      gap: 16px;
    }

    .intelligence .data-pill {
      color: var(--ink);
      border-color: var(--line);
      background: var(--soft-2);
    }

    .access-note {
      border: 1px solid #f2d29b;
      border-radius: 8px;
      background: #fff8e8;
      padding: 12px 14px;
      color: #573b10;
      font-size: 13px;
      line-height: 1.45;
    }

    .access-note strong {
      display: block;
      margin-bottom: 4px;
      color: var(--ink);
      font-size: 14px;
    }

    .status-dot {
      display: inline-flex;
      min-height: 24px;
      align-items: center;
      border-radius: 999px;
      padding: 3px 8px;
      background: var(--soft-2);
      color: var(--ink);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }

    .status-dot.yes {
      background: #e8f7ef;
      color: var(--green);
    }

    .status-dot.no {
      background: #fff1f0;
      color: var(--red);
    }

    .section-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
    }

    .section-head p {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.45;
      max-width: 780px;
    }

    .market-metrics {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
    }

    .market-toolbar {
      display: grid;
      grid-template-columns: repeat(2, minmax(180px, 240px));
      gap: 12px;
      align-items: end;
    }

    .map-panel {
      display: grid;
      grid-template-columns: minmax(280px, 0.85fr) minmax(320px, 1.15fr);
      gap: 16px;
      align-items: stretch;
    }

    .map-stage {
      position: relative;
      min-height: 430px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: #f8fbfd;
      overflow: hidden;
      display: grid;
      place-items: center;
      padding: 14px;
    }

    .florida-map {
      width: min(100%, 430px);
      height: auto;
      display: block;
    }

    .map-region {
      stroke: #fff;
      stroke-width: 3;
      cursor: pointer;
      transition: opacity 120ms ease, stroke-width 120ms ease, filter 120ms ease;
    }

    .map-region:hover,
    .map-region.selected {
      stroke-width: 5;
      filter: drop-shadow(0 4px 7px rgba(20, 35, 50, 0.26));
    }

    .map-label {
      pointer-events: none;
      fill: #17202a;
      font-size: 13px;
      font-weight: 760;
    }

    .map-label.light {
      fill: #fff;
    }

    .map-hover-card {
      position: absolute;
      z-index: 3;
      left: 16px;
      right: 16px;
      bottom: 16px;
      max-width: 360px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.97);
      box-shadow: 0 12px 28px rgba(20, 35, 50, 0.18);
      padding: 12px;
      display: none;
      gap: 8px;
    }

    .map-hover-card.visible {
      display: grid;
    }

    .map-hover-card strong {
      font-size: 14px;
    }

    .map-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-content: start;
    }

    .legend-button {
      min-height: 32px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: #fff;
      padding: 5px 10px;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      color: var(--ink);
      font-size: 12px;
      font-weight: 700;
    }

    .legend-button[aria-pressed="true"] {
      border-color: var(--focus);
      background: #e8f0fe;
      color: var(--focus);
    }

    .map-mode-controls {
      display: grid;
      grid-template-columns: repeat(4, minmax(90px, 1fr));
      gap: 8px;
      margin: 12px 0 16px;
    }

    .map-mode {
      min-height: 34px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      color: var(--ink);
      font-size: 12px;
      font-weight: 800;
    }

    .map-mode[aria-pressed="true"] {
      border-color: var(--focus);
      background: #e8f0fe;
      color: var(--focus);
    }

    .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      flex: 0 0 auto;
    }

    .region-detail {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      padding: 16px;
      display: grid;
      gap: 14px;
      min-height: 430px;
    }

    .region-detail h2 {
      margin: 0;
    }

    .competitor-columns {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }

    .competitor-column {
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px;
      background: #fbfcfd;
      min-height: 96px;
    }

    .competitor-column strong {
      display: block;
      font-size: 12px;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 7px;
    }

    .competitor-column ul {
      margin: 0;
      padding-left: 17px;
      color: var(--ink);
      font-size: 12px;
      line-height: 1.45;
    }

    .zip-cloud {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      max-height: 220px;
      overflow-y: auto;
      padding-right: 4px;
    }

    .zip-button {
      min-height: 28px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: var(--soft-2);
      padding: 4px 9px;
      color: var(--ink);
      font-size: 12px;
      font-weight: 700;
    }

    .zip-button[aria-pressed="true"] {
      background: #e8f0fe;
      border-color: var(--focus);
      color: var(--focus);
    }

    .visual-panel {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      overflow: hidden;
    }

    .heatmap-scroll {
      overflow: auto;
      padding: 14px;
    }

    .heatmap-grid {
      display: grid;
      grid-template-columns: minmax(160px, 1.35fr) repeat(var(--heatmap-cols), minmax(62px, 1fr));
      gap: 5px;
      min-width: 820px;
      align-items: stretch;
    }

    .heatmap-corner,
    .heatmap-zip,
    .heatmap-specialty {
      min-height: 34px;
      display: flex;
      align-items: center;
      color: var(--muted);
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
    }

    .heatmap-specialty {
      color: var(--ink);
      text-transform: none;
      font-size: 12px;
      line-height: 1.25;
      overflow: hidden;
    }

    .heatmap-cell {
      min-height: 42px;
      border: 1px solid var(--line);
      border-radius: 7px;
      background: #f8fafc;
      padding: 5px;
      display: grid;
      gap: 4px;
      justify-items: center;
      align-content: center;
    }

    .heatmap-cell.empty {
      background: #f8fafc;
      opacity: 0.55;
      cursor: default;
    }

    .heatmap-cell.competitor-oh {
      border-color: rgba(23, 100, 186, 0.35);
      background: #edf5ff;
    }

    .heatmap-cell.competitor-hca {
      border-color: rgba(184, 117, 16, 0.35);
      background: #fff6e7;
    }

    .heatmap-cell.competitor-both {
      border-color: rgba(0, 137, 123, 0.35);
      background: #e8f7f5;
    }

    .heatmap-cell.shared {
      border-color: rgba(0, 137, 123, 0.65);
      background: #eefaf5;
      box-shadow: inset 0 0 0 2px rgba(0, 137, 123, 0.12);
    }

    .cell-dots {
      display: flex;
      gap: 3px;
      min-height: 8px;
      align-items: center;
    }

    .cell-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--muted);
    }

    .cell-dot.ah {
      background: var(--teal);
    }

    .cell-dot.oh {
      background: var(--brand);
    }

    .cell-dot.hca {
      background: var(--gold);
    }

    .cell-count {
      color: var(--ink);
      font-size: 11px;
      font-weight: 760;
    }

    .market-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
      gap: 16px;
      align-items: start;
    }

    .analysis-panel {
      min-width: 0;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      overflow: hidden;
    }

    .opportunity-list {
      max-height: 590px;
      overflow: auto;
    }

    .opportunity-row {
      width: 100%;
      border: 0;
      border-bottom: 1px solid var(--line);
      background: #fff;
      padding: 13px 14px;
      text-align: left;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 12px;
      align-items: start;
    }

    .opportunity-row:hover,
    .opportunity-row.selected {
      background: #f2f7fb;
    }

    .opportunity-row:last-child {
      border-bottom: 0;
    }

    .opportunity-row strong {
      display: block;
      font-size: 14px;
      line-height: 1.25;
      color: var(--ink);
    }

    .priority {
      display: inline-flex;
      min-height: 24px;
      align-items: center;
      border-radius: 999px;
      padding: 3px 8px;
      color: #fff;
      font-size: 11px;
      font-weight: 760;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .priority.high {
      background: var(--red);
    }

    .priority.medium {
      background: var(--gold);
    }

    .priority.watch {
      background: var(--muted);
    }

    .priority.low {
      background: #65758b;
    }

    .systems {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
    }

    .system-chip {
      min-height: 22px;
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 2px 8px;
      color: #123;
      background: var(--soft-2);
      border: 1px solid var(--line);
      font-size: 12px;
      font-weight: 700;
    }

    .compact-table {
      width: 100%;
      min-width: 0;
    }

    .compact-table th,
    .compact-table td {
      padding: 10px 12px;
      font-size: 13px;
    }

    .bar-cell {
      min-width: 140px;
    }

    .scorebar {
      height: 8px;
      border-radius: 999px;
      background: #edf1f5;
      overflow: hidden;
    }

    .scorebar span {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--brand);
    }

    .detail-list {
      margin: 8px 0 0;
      padding-left: 18px;
      color: var(--muted);
      font-size: 13px;
      line-height: 1.45;
    }

    footer {
      padding: 16px clamp(16px, 4vw, 44px) 28px;
      color: var(--muted);
      font-size: 12px;
      line-height: 1.5;
      background: var(--surface);
    }

    @media (max-width: 1080px) {
      .app-shell {
        grid-template-columns: 1fr;
      }

      .exec-rail {
        position: static;
        min-height: 0;
        border-left: 0;
        border-bottom: 1px solid var(--line);
      }

      .exec-kpis {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .exec-chart-grid {
        grid-template-columns: 1fr;
      }

      .source-strip {
        grid-template-columns: 1fr;
      }

      .metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .toolbar {
        grid-template-columns: 1fr;
        align-items: stretch;
      }

      .segments {
        width: 100%;
      }

      .workspace {
        grid-template-columns: 1fr;
      }

      .market-metrics {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .market-toolbar {
        grid-template-columns: 1fr;
      }

      .map-panel {
        grid-template-columns: 1fr;
      }

      .market-grid {
        grid-template-columns: 1fr;
      }

      .slot-supply-row {
        grid-template-columns: minmax(0, 1fr);
      }

      .slot-supply-total {
        text-align: left;
      }

      .detail-panel {
        position: static;
      }
    }

    @media (max-width: 680px) {
      section {
        padding-left: 12px;
        padding-right: 12px;
      }

      header {
        padding-left: 12px;
        padding-right: 12px;
      }

      .metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .exec-kpis {
        grid-template-columns: 1fr;
      }

      .segments {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .segment:nth-child(2) {
        border-right: 0;
      }

      .segment:nth-child(-n + 2) {
        border-bottom: 1px solid var(--line);
      }

      .detail-grid {
        grid-template-columns: 1fr;
      }

      .market-metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .competitor-columns {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <script id="availability-data" type="application/json">${escapeScriptJson(payload)}</script>
  <header>
    <div class="header-row">
      <div>
        <h1>Competitive Access Monitor</h1>
        <p class="subhead">${escapeHtml(subhead)}</p>
      </div>
      <span class="data-pill" id="data-status-pill"></span>
    </div>
    <p class="header-note"><strong>Appointment comparison note:</strong> HCA does not have public appointment times available in this dataset, so appointment comparisons use AdventHealth and Orlando Health only.</p>
  </header>
  <main>
    <nav class="page-tabs" aria-label="Dashboard pages">
      <button class="page-tab" type="button" data-page-tab="market" aria-current="page">Competitor Footprint</button>
      <button class="page-tab" type="button" data-page-tab="access" aria-current="false">Appointment Access</button>
      <button class="page-tab" type="button" data-page-tab="live" aria-current="false">OH Focus</button>
    </nav>
    <div class="app-shell">
      <div class="page-content">
    <section class="access-visuals" data-page="access" hidden>
      ${sourceConfidenceStrip()}
    </section>
    <section class="metrics" data-page="access" aria-label="Summary metrics" hidden>
      ${metric("Specialties With Slots", "metric-specialties")}
      ${metric("Both AH + OH", "metric-competitor-ahead")}
      ${metric("AH Specialty Only", "metric-similar", "Specialties where AH has slots and OH does not")}
      ${metric("OH Specialty Only", "metric-we-ahead", "Specialties where OH has slots and AH does not")}
      ${metric("Captured Slot Rows", "metric-average-gap")}
    </section>
    <section class="toolbar" data-page="access" aria-label="Filters" hidden>
      <div class="field">
        <label for="search">Search</label>
        <input id="search" type="search" placeholder="Specialty, provider, location">
      </div>
      <div class="segment-wrap">
        <span class="control-label">Status</span>
        <div class="segments" role="group" aria-label="Status filter">
          <button class="segment" type="button" data-status="all" aria-pressed="true">All</button>
          <button class="segment" type="button" data-status="both_systems" aria-pressed="false">Both systems</button>
          <button class="segment" type="button" data-status="ah_only" aria-pressed="false">AH only</button>
          <button class="segment" type="button" data-status="oh_only" aria-pressed="false">OH only</button>
        </div>
      </div>
      <div class="field">
        <label for="sort">Sort</label>
        <select id="sort">
          <option value="slotCount">Most captured slots</option>
          <option value="specialty">Specialty A-Z</option>
          <option value="ahSlots">Most AH slots</option>
          <option value="ohSlots">Most OH slots</option>
          <option value="earliest">Earliest captured slot</option>
        </select>
      </div>
    </section>
    <section class="access-visuals" data-page="access" hidden>
      <article class="visual-panel">
        <div class="panel-head">
          <div>
            <h2>AH vs OH Public Slot Supply by Specialty</h2>
            <p class="muted">Real dated appointment choices from the current AH/OH comparison file, capped at ${EXPANDED_COMPARISON_DAYS} days where captured.</p>
          </div>
          <span class="result-count" id="access-slot-supply-count"></span>
        </div>
        <div class="slot-supply-chart" id="access-slot-supply-chart"></div>
      </article>
      <article class="visual-panel">
        <div class="panel-head">
          <div>
            <h2>Daily Appointment Calendar</h2>
            <p class="muted">Pick a date to see captured AH and OH online appointment slots by location from the current comparison file.</p>
          </div>
          <span class="result-count" id="calendar-count"></span>
        </div>
        <div class="calendar-tools">
          <div class="field">
            <label for="calendar-date">Date</label>
            <input id="calendar-date" type="date">
          </div>
          <div class="field">
            <label for="calendar-specialty">Specialty</label>
            <select id="calendar-specialty"></select>
          </div>
        </div>
        <div class="calendar-grid" id="appointment-calendar"></div>
        <div class="daily-slots" id="calendar-slots"></div>
      </article>
      <article class="visual-panel">
        <div class="panel-head">
          <div>
            <h2>Specialty Availability Calendar</h2>
            <p class="muted">Rows are specialties; columns are dates. Each cell shows whether AH, OH, or both have captured online appointment slots that day. HCA is excluded because no dated public slot times are available.</p>
          </div>
          <span class="result-count" id="specialty-calendar-count"></span>
        </div>
        <div class="specialty-calendar-tools">
          <div class="field">
            <label for="specialty-calendar-month">Month</label>
            <input id="specialty-calendar-month" type="month">
          </div>
          <div class="field">
            <label for="specialty-calendar-filter">Specialty Rows</label>
            <select id="specialty-calendar-filter"></select>
          </div>
        </div>
        <div class="specialty-calendar-legend">
          <span><i class="legend-dot ah"></i>AH only</span>
          <span><i class="legend-dot oh"></i>OH only</span>
          <span><i class="legend-dot ah"></i>Both AH + OH</span>
        </div>
        <div class="specialty-calendar-wrap">
          <div class="specialty-calendar-grid" id="specialty-calendar-grid"></div>
        </div>
        <div class="daily-slots" id="specialty-calendar-detail"></div>
      </article>
    </section>
    <section class="workspace" data-page="access" hidden>
      <article class="table-panel">
        <div class="panel-head">
          <h2>Specialty Comparison</h2>
          <span class="result-count" id="result-count"></span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Specialty</th>
                <th>Coverage</th>
                <th>AH vs OH Slots</th>
                <th>AH 3rd Slot</th>
                <th>OH 3rd Slot</th>
                <th>Readout</th>
              </tr>
            </thead>
            <tbody id="summary-body"></tbody>
          </table>
        </div>
        <div class="empty" id="empty-state" hidden>No matching specialties.</div>
      </article>
      <aside class="detail-panel" aria-label="Selected specialty details">
        <div class="panel-head">
          <h2 id="detail-title">Details</h2>
          <span id="detail-status"></span>
        </div>
        <div class="detail-body" id="detail-body"></div>
      </aside>
    </section>
    ${renderLiveInventory(liveCompetitorData)}
    <section class="intelligence" id="market-intelligence" data-page="market">
      <div class="section-head">
        <div>
          <h2>Florida Access Footprint</h2>
          <p>Executive view of the current statewide master. Appointment metrics use real AH/OH online slots; HCA is shown as provider and booking-signal footprint only.</p>
        </div>
        <span class="data-pill" id="market-source-pill">Reference analysis</span>
      </div>
      ${sourceConfidenceStrip()}
      <div class="access-note">
        <strong>Data source read</strong>
        This page uses the timestamped current master${currentMasterFile ? ` (${escapeHtml(currentMasterFile)})` : ""}. AH and Orlando Health appointment metrics are real dated public slots; HCA is shown only as provider/location and booking-signal footprint.
      </div>
      <div class="market-metrics" aria-label="Expanded appointment comparison metrics">
        ${metric("Total Online Appointments Found", "market-rows", `AH + OH appointments found up to ${EXPANDED_COMPARISON_DAYS} days where captured`)}
        ${metric("AH Online Appointments", "market-gap-rows", "AH appointment choices found online")}
        ${metric("OH Online Appointments", "market-zips", "OH appointment choices found online")}
        ${metric("Online Appointment Advantage", "market-live", "Which system shows more online appointments")}
        ${metric("Head-to-Head Specialties", "market-specialties", "Specialties where both AH and OH have slots")}
      </div>
      <div class="map-panel">
        <article class="map-stage" aria-label="Florida access schematic map">
          <svg class="florida-map" viewBox="0 0 430 560" role="img" aria-labelledby="map-title map-desc">
            <title id="map-title">Florida access schematic map</title>
            <desc id="map-desc">Click a simplified Florida region to review captured appointment and footprint ZIPs.</desc>
            <path d="M126 34 L248 40 L316 92 L306 160 L334 230 L318 302 L352 392 L320 520 L268 500 L248 402 L214 330 L172 294 L130 214 L92 190 L104 112 Z" fill="#e8edf3" stroke="#ffffff" stroke-width="7" stroke-linejoin="round"></path>
            <path class="map-region" data-region="north_florida" d="M126 34 L248 40 L316 92 L306 160 L194 152 L104 112 Z" fill="#8bb8e8"></path>
            <path class="map-region" data-region="central_florida" d="M104 112 L194 152 L306 160 L334 230 L318 302 L214 330 L172 294 L130 214 L92 190 Z" fill="#f7c873"></path>
            <path class="map-region" data-region="tampa_bay" d="M92 190 L130 214 L172 294 L142 340 L92 310 L70 244 Z" fill="#f29f67"></path>
            <path class="map-region" data-region="southwest_florida" d="M142 340 L214 330 L248 402 L236 476 L178 430 Z" fill="#a5d6a7"></path>
            <path class="map-region" data-region="south_florida" d="M214 330 L318 302 L352 392 L320 520 L268 500 L248 402 Z" fill="#c7a7e8"></path>
            <path d="M206 278 L246 260 L296 260" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity="0.75"></path>
            <path d="M154 242 L190 286 L232 330" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity="0.75"></path>
            <circle cx="244" cy="250" r="14" fill="#073b65"></circle>
            <circle cx="244" cy="250" r="5" fill="#ffffff"></circle>
            <text class="map-label" x="214" y="92" text-anchor="middle">North FL</text>
            <text class="map-label" x="230" y="220" text-anchor="middle">Central FL</text>
            <text class="map-label" x="112" y="284" text-anchor="middle">Tampa Bay</text>
            <text class="map-label" x="202" y="416" text-anchor="middle">SW FL</text>
            <text class="map-label" x="294" y="416" text-anchor="middle">South FL</text>
            <text class="map-label light" x="270" y="254" text-anchor="middle">Orlando</text>
          </svg>
          <div class="map-hover-card" id="map-hover-card"></div>
        </article>
        <article class="region-detail">
          <div class="section-head">
            <div>
              <h2 id="region-title">All Orlando Market</h2>
              <p id="region-summary">Use the ZIP and competitor filters below to focus the Orlando-market analysis.</p>
            </div>
            <span class="result-count" id="region-count"></span>
          </div>
          <div class="map-legend" id="map-legend"></div>
          <div class="map-mode-controls" role="group" aria-label="Map data lens">
            <button class="map-mode" type="button" data-map-mode="appointment" aria-pressed="true">Appointments</button>
            <button class="map-mode" type="button" data-map-mode="footprint" aria-pressed="false">All footprint</button>
            <button class="map-mode" type="button" data-map-mode="hca" aria-pressed="false">HCA signal</button>
            <button class="map-mode" type="button" data-map-mode="shared" aria-pressed="false">Shared coverage</button>
          </div>
          <div class="competitor-columns">
            <div class="competitor-column">
              <strong>Health systems</strong>
              <ul id="region-health-systems"></ul>
            </div>
            <div class="competitor-column">
              <strong>Specialty watchlist</strong>
              <ul id="region-specialty-competitors"></ul>
            </div>
            <div class="competitor-column">
              <strong>Ambulatory / retail</strong>
              <ul id="region-ambulatory-competitors"></ul>
            </div>
          </div>
          <div>
            <h2>Captured ZIPs In This Lens</h2>
            <p class="muted" id="region-zip-count"></p>
            <div class="zip-cloud" id="region-zip-cloud"></div>
          </div>
        </article>
      </div>
      <div class="market-toolbar" aria-label="Market filters">
        <div class="field">
          <label for="market-region">Region</label>
          <select id="market-region">
            <option value="all">All Orlando Market</option>
          </select>
        </div>
        <div class="field">
          <label for="market-zip">ZIP</label>
          <select id="market-zip">
            <option value="all">All ZIPs</option>
          </select>
        </div>
      </div>
      ${renderNetworkSpecialtyCoverage(publicAccessData)}
    </section>
      </div>
    </div>
  </main>
  <footer>
    <span id="footer-note"></span>
  </footer>
  <script>
    const payload = JSON.parse(document.getElementById("availability-data").textContent);
    const generatedDate = new Date(payload.generatedAt);
    const generatedDay = Date.UTC(
      generatedDate.getUTCFullYear(),
      generatedDate.getUTCMonth(),
      generatedDate.getUTCDate()
    );
    const comparisonHorizonDays = payload.publicAccessData?.comparisonHorizonDays || ${EXPANDED_COMPARISON_DAYS};
    const comparisonWindowLabel = "up to " + comparisonHorizonDays + " days where captured";
    const isFloridaAccessScope = String(payload.publicAccessData?.dashboardScope || "").toLowerCase().includes("florida");
    const regionDefinitions = [
      {
        id: "north_florida",
        name: "North Florida",
        prefixes: ["320", "321", "322", "323", "324", "325", "326", "344"],
        color: "#8bb8e8",
        summary: "Jacksonville, Panhandle, Gainesville, Ocala, and other north Florida capture ZIPs.",
        healthSystems: ["AdventHealth captured rows", "HCA Florida booking-signal rows"],
        specialtyCompetitors: ["Family medicine", "Cardiology", "Orthopedics", "Pediatrics", "Urology"],
        ambulatoryCompetitors: ["HCA Florida", "regional medical groups", "urgent care and retail assets"]
      },
      {
        id: "central_florida",
        name: "Central Florida / Orlando",
        prefixes: ["327", "328", "329", "338", "347"],
        color: "#f7c873",
        summary: "Orlando, Seminole, Space Coast, Osceola, Lake, Polk, and nearby central Florida capture ZIPs.",
        healthSystems: ["AdventHealth", "Orlando Health network", "HCA Florida", "Nemours Children's Health"],
        specialtyCompetitors: ["Lab", "Pediatrics", "Family / Internal Medicine", "Cardiology", "Surgery"],
        ambulatoryCompetitors: ["GuideWell Emergency Doctors", "CVS MinuteClinic", "Optum", "CenterWell / Humana"]
      },
      {
        id: "tampa_bay",
        name: "Tampa Bay / West Central",
        prefixes: ["335", "336", "337", "346"],
        color: "#f29f67",
        summary: "Tampa, St. Petersburg, Clearwater, Pasco, Hernando, and west-central capture ZIPs.",
        healthSystems: ["Orlando Health network", "HCA Florida", "Florida Medical Clinic Orlando Health"],
        specialtyCompetitors: ["Cardiology", "Lab", "Family medicine", "Pediatrics"],
        ambulatoryCompetitors: ["Florida Medical Clinic", "HCA Florida", "urgent care and retail assets"]
      },
      {
        id: "southwest_florida",
        name: "Southwest Florida",
        prefixes: ["339", "341", "342"],
        color: "#a5d6a7",
        summary: "Sarasota, Fort Myers, Naples, Cape Coral, and southwest Florida capture ZIPs.",
        healthSystems: ["HCA Florida booking-signal rows", "regional medical groups"],
        specialtyCompetitors: ["Primary care", "Cardiology", "Orthopedics", "OB-GYN"],
        ambulatoryCompetitors: ["HCA Florida", "urgent care and retail assets"]
      },
      {
        id: "south_florida",
        name: "South Florida / Southeast",
        prefixes: ["330", "331", "333", "334", "349"],
        color: "#c7a7e8",
        summary: "Miami-Dade, Broward, Palm Beach, Treasure Coast, and southeast Florida capture ZIPs.",
        healthSystems: ["HCA Florida booking-signal rows", "regional medical groups"],
        specialtyCompetitors: ["Cardiology", "Surgery", "Pediatrics", "Urology"],
        ambulatoryCompetitors: ["HCA Florida", "urgent care and retail assets"]
      }
    ];
    const regionById = new Map(regionDefinitions.map((region) => [region.id, region]));
    const state = {
      query: "",
      status: "all",
      sort: "slotCount",
      activePage: "market",
      selectedSpecialty: "",
      calendarDate: "",
      calendarSpecialty: "all",
      specialtyCalendarMonth: "",
      specialtyCalendarFilter: "all",
      specialtyCalendarFocusDate: "",
      specialtyCalendarFocusSpecialty: "",
      marketQuery: "",
      marketSystem: "all",
      marketRegion: "all",
      marketZip: "all",
      mapMode: "appointment",
      marketPriority: "all",
      marketSpecialty: "all",
      marketSort: "score",
      selectedOpportunityKey: ""
    };

    const statusLabels = {
      both_systems: "Both AH + OH",
      ah_only: "AH only",
      oh_only: "OH only",
      competitor_ahead: "Competitor ahead",
      similar: "Similar",
      we_ahead: "We ahead",
      missing_baseline: "Missing baseline"
    };

    let appointmentAccessRowsCache = null;
    let allAppointmentSlotsCache = null;

    const els = {
      dataStatus: document.getElementById("data-status-pill"),
      pageTabs: document.querySelectorAll("[data-page-tab]"),
      pageSections: document.querySelectorAll("[data-page]"),
      search: document.getElementById("search"),
      sort: document.getElementById("sort"),
      metrics: {
        specialties: document.getElementById("metric-specialties"),
        competitorAhead: document.getElementById("metric-competitor-ahead"),
        similar: document.getElementById("metric-similar"),
        weAhead: document.getElementById("metric-we-ahead"),
        averageGap: document.getElementById("metric-average-gap")
      },
      resultCount: document.getElementById("result-count"),
      summaryBody: document.getElementById("summary-body"),
      emptyState: document.getElementById("empty-state"),
      detailTitle: document.getElementById("detail-title"),
      detailStatus: document.getElementById("detail-status"),
      detailBody: document.getElementById("detail-body"),
      accessSlotSupplyChart: document.getElementById("access-slot-supply-chart"),
      accessSlotSupplyCount: document.getElementById("access-slot-supply-count"),
      calendarDate: document.getElementById("calendar-date"),
      calendarSpecialty: document.getElementById("calendar-specialty"),
      appointmentCalendar: document.getElementById("appointment-calendar"),
      calendarSlots: document.getElementById("calendar-slots"),
      calendarCount: document.getElementById("calendar-count"),
      specialtyCalendarMonth: document.getElementById("specialty-calendar-month"),
      specialtyCalendarFilter: document.getElementById("specialty-calendar-filter"),
      specialtyCalendarGrid: document.getElementById("specialty-calendar-grid"),
      specialtyCalendarDetail: document.getElementById("specialty-calendar-detail"),
      specialtyCalendarCount: document.getElementById("specialty-calendar-count"),
      activeFilterChips: document.getElementById("active-filter-chips"),
      execHighGaps: document.getElementById("exec-high-gaps"),
      execCentralGaps: document.getElementById("exec-central-gaps"),
      execHcaGaps: document.getElementById("exec-hca-gaps"),
      execOhGaps: document.getElementById("exec-oh-gaps"),
      priorityChart: document.getElementById("priority-chart"),
      competitorChart: document.getElementById("competitor-chart"),
      execSpecialtyChart: document.getElementById("exec-specialty-chart"),
      execZipChart: document.getElementById("exec-zip-chart"),
      railLens: document.getElementById("rail-lens"),
      railGapCount: document.getElementById("rail-gap-count"),
      railTopExposure: document.getElementById("rail-top-exposure"),
      railNextDrill: document.getElementById("rail-next-drill"),
      railMiniChart: document.getElementById("rail-mini-chart"),
      clearMarketFilters: document.getElementById("clear-market-filters"),
      marketSection: document.getElementById("market-intelligence"),
      marketSource: document.getElementById("market-source-pill"),
      marketSearch: document.getElementById("market-search"),
      marketSystem: document.getElementById("market-system"),
      marketRegion: document.getElementById("market-region"),
      marketZip: document.getElementById("market-zip"),
      marketSort: document.getElementById("market-sort"),
      mapHoverCard: document.getElementById("map-hover-card"),
      mapLegend: document.getElementById("map-legend"),
      mapModeButtons: Array.from(document.querySelectorAll(".map-mode")),
      regionTitle: document.getElementById("region-title"),
      regionSummary: document.getElementById("region-summary"),
      regionCount: document.getElementById("region-count"),
      regionHealthSystems: document.getElementById("region-health-systems"),
      regionSpecialtyCompetitors: document.getElementById("region-specialty-competitors"),
      regionAmbulatoryCompetitors: document.getElementById("region-ambulatory-competitors"),
      regionZipCount: document.getElementById("region-zip-count"),
      regionZipCloud: document.getElementById("region-zip-cloud"),
      marketMetrics: {
        rows: document.getElementById("market-rows"),
        gapRows: document.getElementById("market-gap-rows"),
        zips: document.getElementById("market-zips"),
        specialties: document.getElementById("market-specialties"),
        live: document.getElementById("market-live")
      },
      marketMetricCards: {
        rows: document.getElementById("market-rows-card"),
        gapRows: document.getElementById("market-gap-rows-card"),
        zips: document.getElementById("market-zips-card"),
        specialties: document.getElementById("market-specialties-card"),
        live: document.getElementById("market-live-card")
      },
      marketMetricNotes: {
        rows: document.getElementById("market-rows-note"),
        gapRows: document.getElementById("market-gap-rows-note"),
        zips: document.getElementById("market-zips-note"),
        specialties: document.getElementById("market-specialties-note"),
        live: document.getElementById("market-live-note")
      },
      opportunityCount: document.getElementById("opportunity-count"),
      opportunityList: document.getElementById("opportunity-list"),
      marketEmpty: document.getElementById("market-empty"),
      opportunityTitle: document.getElementById("opportunity-title"),
      opportunityPriority: document.getElementById("opportunity-priority"),
      opportunityDetail: document.getElementById("opportunity-detail"),
      footprintHeatmap: document.getElementById("footprint-heatmap"),
      footprintHeatmapCount: document.getElementById("footprint-heatmap-count"),
      specialtyRiskBody: document.getElementById("specialty-risk-body"),
      zipRiskBody: document.getElementById("zip-risk-body"),
      sharedFootprintCount: document.getElementById("shared-footprint-count"),
      sharedFootprintBody: document.getElementById("shared-footprint-body"),
      sharedSpecialtyBody: document.getElementById("shared-specialty-body"),
      footerNote: document.getElementById("footer-note")
    };

    els.dataStatus.textContent = payload.dataStatus.label;
    els.footerNote.textContent = payload.dataStatus.footer;
    els.marketSource.textContent = payload.publicAccessData?.fairComparisonRecords?.length
      ? "Current " + comparisonHorizonDays + "-day master"
      : "No clean comparison data";

    els.search.addEventListener("input", (event) => {
      state.query = event.target.value.trim().toLowerCase();
      render();
    });

    els.pageTabs.forEach((button) => {
      button.addEventListener("click", () => {
        state.activePage = button.dataset.pageTab;
        render();
      });
    });

    initializeRegionControls();

    els.sort.addEventListener("change", (event) => {
      state.sort = event.target.value;
      render();
    });

    els.calendarDate.addEventListener("change", (event) => {
      state.calendarDate = event.target.value;
      render();
    });

    els.calendarSpecialty.addEventListener("change", (event) => {
      state.calendarSpecialty = event.target.value;
      render();
    });

    els.specialtyCalendarMonth.addEventListener("change", (event) => {
      state.specialtyCalendarMonth = event.target.value;
      state.specialtyCalendarFocusDate = "";
      render();
    });

    els.specialtyCalendarFilter.addEventListener("change", (event) => {
      state.specialtyCalendarFilter = event.target.value;
      state.specialtyCalendarFocusSpecialty = "";
      render();
    });

    els.marketSearch?.addEventListener("input", (event) => {
      state.marketQuery = event.target.value.trim().toLowerCase();
      render();
    });

    els.marketSystem?.addEventListener("change", (event) => {
      state.marketSystem = event.target.value;
      render();
    });

    els.marketRegion.addEventListener("change", (event) => {
      state.marketRegion = event.target.value;
      state.marketZip = "all";
      render();
    });

    els.marketZip.addEventListener("change", (event) => {
      state.marketZip = event.target.value;
      render();
    });

    els.marketSort?.addEventListener("change", (event) => {
      state.marketSort = event.target.value;
      render();
    });

    document.querySelectorAll("[data-exec-filter]").forEach((button) => {
      button.addEventListener("click", () => {
        applyExecutiveFilter(button.dataset.execFilter, button.dataset.execValue);
      });
    });

    els.clearMarketFilters?.addEventListener("click", () => {
      resetMarketFilters();
      render();
    });

    document.querySelectorAll(".segment").forEach((button) => {
      button.addEventListener("click", () => {
        state.status = button.dataset.status;
        document.querySelectorAll(".segment").forEach((item) => {
          item.setAttribute("aria-pressed", String(item === button));
        });
        render();
      });
    });

    function initializeRegionControls() {
      const allRegionLabel = isFloridaAccessScope ? "All Captured Florida" : "All Orlando Market";
      els.marketRegion.innerHTML = '<option value="all">' + escapeHtml(allRegionLabel) + '</option>'
        + regionDefinitions.map((region) => '<option value="' + escapeAttr(region.id) + '">' + escapeHtml(region.name) + '</option>').join("");

    els.mapLegend.innerHTML = '<button class="legend-button" type="button" data-region="all" aria-pressed="true"><span class="legend-swatch" style="background:#c7ced8"></span>' + escapeHtml(allRegionLabel) + '</button>'
        + regionDefinitions.map((region) => {
          return '<button class="legend-button" type="button" data-region="' + escapeAttr(region.id) + '" aria-pressed="false">'
            + '<span class="legend-swatch" style="background:' + escapeAttr(region.color) + '"></span>'
            + escapeHtml(shortRegionName(region.name))
            + '</button>';
        }).join("");

      els.mapLegend.querySelectorAll("[data-region]").forEach((button) => {
        button.addEventListener("click", () => {
          selectRegion(button.dataset.region);
        });
      });

      document.querySelectorAll(".map-region").forEach((shape) => {
        shape.addEventListener("click", () => {
          selectRegion(shape.dataset.region);
        });
        shape.addEventListener("mouseenter", () => {
          showRegionHover(shape.dataset.region);
        });
        shape.addEventListener("mouseleave", () => {
          els.mapHoverCard.classList.remove("visible");
        });
      });

      els.mapModeButtons.forEach((button) => {
        button.addEventListener("click", () => {
          state.mapMode = button.dataset.mapMode;
          render();
        });
      });
    }

    function selectRegion(regionId) {
      const nextRegion = regionId || "all";
      state.marketRegion = state.marketRegion === nextRegion ? "all" : nextRegion;
      state.marketZip = "all";
      els.marketRegion.value = state.marketRegion;
      render();
    }

    function applyExecutiveFilter(type, value) {
      if (type === "priority") {
        state.marketPriority = state.marketPriority === value ? "all" : value;
      }
      if (type === "system") {
        state.marketSystem = state.marketSystem === value ? "all" : value;
        els.marketSystem.value = state.marketSystem;
      }
      if (type === "region") {
        state.marketRegion = state.marketRegion === value ? "all" : value;
        state.marketZip = "all";
        els.marketRegion.value = state.marketRegion;
      }
      if (type === "zip") {
        state.marketZip = state.marketZip === value ? "all" : value;
        if (state.marketZip !== "all" && state.marketRegion !== "all" && !regionContainsZip(state.marketRegion, state.marketZip)) {
          state.marketRegion = "all";
        }
      }
      if (type === "specialty") {
        state.marketSpecialty = state.marketSpecialty === value ? "all" : value;
      }
      render();
    }

    function resetMarketFilters() {
      state.marketQuery = "";
      state.marketSystem = "all";
      state.marketRegion = "all";
      state.marketZip = "all";
      state.marketPriority = "all";
      state.marketSpecialty = "all";
      state.marketSort = "score";
      if (els.marketSearch) {
        els.marketSearch.value = "";
      }
      if (els.marketSystem) {
        els.marketSystem.value = "all";
      }
      els.marketRegion.value = "all";
      els.marketZip.value = "all";
      if (els.marketSort) {
        els.marketSort.value = "score";
      }
    }

    function render() {
      renderPageVisibility();
      if (state.activePage === "access") {
        renderAccessPage();
        return;
      }
      if (state.activePage === "market") {
        renderRegionMap();
        renderMarketIntelligence();
      }
    }

    function renderAccessPage() {
      const rows = filteredRows();
      if (!rows.some((row) => row.specialty === state.selectedSpecialty)) {
        state.selectedSpecialty = rows[0]?.specialty ?? appointmentAccessRows()[0]?.specialty ?? "";
      }

      renderMetrics(rows);
      renderAccessSlotSupply(rows);
      renderAppointmentCalendar();
      renderSpecialtyAvailabilityCalendar();
      renderTable(rows);
      renderDetails(rows);
    }

    function renderPageVisibility() {
      els.pageTabs.forEach((button) => {
        button.setAttribute("aria-current", button.dataset.pageTab === state.activePage ? "page" : "false");
      });

      els.pageSections.forEach((section) => {
        section.hidden = section.dataset.page !== state.activePage;
      });
    }

    function filteredRows() {
      return appointmentAccessRows()
        .filter((row) => state.status === "all" || row.access_position === state.status)
        .filter((row) => {
          if (!state.query) {
            return true;
          }
          return [row.specialty, row.market, row.competitor, row.readout, row.searchText]
            .join(" ")
            .toLowerCase()
            .includes(state.query);
        })
        .sort(sortRows);
    }

    function appointmentAccessRows() {
      if (appointmentAccessRowsCache) {
        return appointmentAccessRowsCache;
      }
      const slotRows = payload.publicAccessData?.fairComparisonRecords
        || payload.publicAccessData?.dashboardComparisonSlots
        || [];
      if (slotRows.length) {
        appointmentAccessRowsCache = buildSlotSpecialtyRows(slotRows);
        return appointmentAccessRowsCache;
      }

      appointmentAccessRowsCache = (payload.summary || []).map((row) => ({
        specialty: row.specialty,
        market: row.market || "Orlando",
        competitor: row.competitor || "Orlando Health",
        access_position: row.access_position || "missing_baseline",
        ah_slot_count: 0,
        oh_slot_count: Number(row.competitor_provider_count) || 0,
        total_slot_count: Number(row.competitor_provider_count) || 0,
        ah_provider_count: 0,
        oh_provider_count: Number(row.competitor_provider_count) || 0,
        ah_earliest_slot: null,
        oh_earliest_slot: null,
        ah_third_slot: { dateString: row.our_third_next_available_date },
        oh_third_slot: { dateString: row.competitor_third_next_available_date },
        earliest_slot: { dateString: row.competitor_third_next_available_date || row.our_third_next_available_date },
        ah_slots: [],
        oh_slots: providersFor(row.specialty).map((provider) => ({
          ...provider,
          dateString: provider.appointmentDates?.[0],
          timeString: ""
        })),
        readout: legacyReadout(row),
        searchText: [
          row.best_competitor_provider,
          row.best_competitor_location,
          providersFor(row.specialty).map((provider) => [provider.providerName, provider.locationName, provider.address].join(" ")).join(" ")
        ].join(" ")
      }));
      return appointmentAccessRowsCache;
    }

    function buildSlotSpecialtyRows(slotRows) {
      const groups = new Map();
      for (const slot of slotRows) {
        const specialty = comparisonSpecialtyName(slot.specialty);
        if (!groups.has(specialty)) {
          groups.set(specialty, {
            specialty,
            ahSlots: [],
            ohSlots: []
          });
        }
        const group = groups.get(specialty);
        const system = normalizedSystem(slot);
        if (system === "AdventHealth") {
          group.ahSlots.push(slot);
        }
        if (system === "Orlando Health") {
          group.ohSlots.push(slot);
        }
      }

      return [...groups.values()].map((group) => {
        const ahSlots = sortedSlots(group.ahSlots);
        const ohSlots = sortedSlots(group.ohSlots);
        const ahThird = nthSlot(ahSlots, 3);
        const ohThird = nthSlot(ohSlots, 3);
        const hasAh = ahSlots.length > 0;
        const hasOh = ohSlots.length > 0;
        const accessPosition = hasAh && hasOh ? "both_systems" : hasAh ? "ah_only" : "oh_only";
        const deltaDays = hasAh && hasOh ? slotDateDeltaDays(ohThird, ahThird) : null;
        const allSlots = sortedSlots([...ahSlots, ...ohSlots]);
        const ahCaptureIssue = captureIssueFor("AdventHealth", group.specialty);
        const ohCaptureIssue = captureIssueFor("Orlando Health", group.specialty);

        return {
          specialty: group.specialty,
          market: "Orlando",
          competitor: "Orlando Health",
          access_position: accessPosition,
          ah_slot_count: ahSlots.length,
          oh_slot_count: ohSlots.length,
          total_slot_count: ahSlots.length + ohSlots.length,
          ah_provider_count: uniqueValues(ahSlots, (slot) => slot.providerName || slot.providerIdentifier || slot.providerNpi).length,
          oh_provider_count: uniqueValues(ohSlots, (slot) => slot.providerName || slot.providerIdentifier || slot.providerNpi).length,
          ah_earliest_slot: ahSlots[0] || null,
          oh_earliest_slot: ohSlots[0] || null,
          ah_third_slot: ahThird,
          oh_third_slot: ohThird,
          ah_capture_issue: ahCaptureIssue,
          oh_capture_issue: ohCaptureIssue,
          earliest_slot: allSlots[0] || null,
          ah_slots: ahSlots,
          oh_slots: ohSlots,
          readout: slotCoverageReadout(group.specialty, accessPosition, deltaDays, ahCaptureIssue, ohCaptureIssue),
          searchText: [...ahSlots, ...ohSlots].map((slot) => [
            normalizedSystem(slot),
            slot.providerName,
            slot.locationName,
            slot.city,
            slot.zip,
            slot.dateString,
            slot.timeString
          ].join(" ")).join(" ")
        };
      });
    }

    function captureIssueFor(system, specialty) {
      return (payload.publicAccessData?.captureIssueRows || [])
        .find((row) => normalizedSystem(row) === system && comparisonSpecialtyName(row.specialty) === specialty) || null;
    }

    function sortedSlots(slots) {
      return [...slots].sort(compareSlotTime);
    }

    function comparisonSpecialtyName(value) {
      const specialty = String(value || "Unknown").trim() || "Unknown";
      const normalized = specialty.toLowerCase().replaceAll("&", "and");
      if (normalized.includes("family and internal") || normalized === "family medicine" || normalized === "internal medicine") {
        return "Family / Internal Medicine";
      }
      if (normalized.includes("orthopedic") || normalized.includes("orthopaedic")) {
        return "Orthopedics";
      }
      return specialty;
    }

    function nthSlot(slots, number) {
      if (!slots.length) {
        return null;
      }
      return slots[Math.min(slots.length - 1, number - 1)];
    }

    function slotCoverageReadout(specialty, status, deltaDays, ahCaptureIssue, ohCaptureIssue) {
      if (status === "ah_only") {
        if (ohCaptureIssue) {
          return "For " + specialty + ", AH has real online slots captured; OH has no validated slot rows because its public flow returned " + issueLabel(ohCaptureIssue) + ". Treat OH as not captured, not necessarily unavailable.";
        }
        return "For " + specialty + ", AH has real online slots captured; Orlando Health has no validated slots in the current comparison file.";
      }
      if (status === "oh_only") {
        if (ahCaptureIssue) {
          return "For " + specialty + ", Orlando Health has real online slots captured; AH has no validated slot rows because its public flow returned " + issueLabel(ahCaptureIssue) + ". Treat AH as not captured, not necessarily unavailable.";
        }
        return "For " + specialty + ", Orlando Health has real online slots captured; AH has no validated slots in the current comparison file.";
      }
      if (deltaDays == null) {
        return "Both systems have captured slots; timing needs review.";
      }
      if (deltaDays <= -4) {
        return "Both systems have slots; Orlando Health's 3rd listed slot is " + Math.abs(deltaDays) + " days earlier.";
      }
      if (deltaDays >= 4) {
        return "Both systems have slots; AH's 3rd listed slot is " + deltaDays + " days earlier.";
      }
      return "Both systems have slots; their 3rd listed slot dates are within 3 days.";
    }

    function issueLabel(issue) {
      return [issue.status, issue.stopMessage].filter(Boolean).join(" / ") || "a capture issue";
    }

    function legacyReadout(row) {
      if (row.third_next_delta_days == null) {
        return "Legacy comparison row; timing needs review.";
      }
      if (row.third_next_delta_days < 0) {
        return "Legacy row: competitor's 3rd next date is " + Math.abs(row.third_next_delta_days) + " days earlier.";
      }
      if (row.third_next_delta_days > 0) {
        return "Legacy row: AH's 3rd next date is " + row.third_next_delta_days + " days earlier.";
      }
      return "Legacy row: 3rd next dates are the same day.";
    }

    function coverageRank(status) {
      const ranks = {
        both_systems: 0,
        oh_only: 1,
        ah_only: 2,
        competitor_ahead: 3,
        similar: 4,
        we_ahead: 5
      };
      return ranks[status] ?? 9;
    }

    function sortRows(left, right) {
      if (state.sort === "specialty") {
        return left.specialty.localeCompare(right.specialty);
      }
      if (state.sort === "ahSlots") {
        return right.ah_slot_count - left.ah_slot_count || left.specialty.localeCompare(right.specialty);
      }
      if (state.sort === "ohSlots") {
        return right.oh_slot_count - left.oh_slot_count || left.specialty.localeCompare(right.specialty);
      }
      if (state.sort === "earliest") {
        return compareSlotTime(left.earliest_slot, right.earliest_slot) || left.specialty.localeCompare(right.specialty);
      }
      return right.total_slot_count - left.total_slot_count
        || coverageRank(left.access_position) - coverageRank(right.access_position)
        || left.specialty.localeCompare(right.specialty);
    }

    function renderMetrics(rows) {
      els.metrics.specialties.textContent = rows.length;
      els.metrics.competitorAhead.textContent = rows.filter((row) => row.access_position === "both_systems").length;
      els.metrics.similar.textContent = rows.filter((row) => row.access_position === "ah_only").length;
      els.metrics.weAhead.textContent = rows.filter((row) => row.access_position === "oh_only").length;
      els.metrics.averageGap.textContent = formatNumber(rows.reduce((sum, row) => sum + row.total_slot_count, 0));
    }

    function renderAccessSlotSupply(rows) {
      const visibleRows = [...rows]
        .sort((left, right) => right.total_slot_count - left.total_slot_count || left.specialty.localeCompare(right.specialty))
        .slice(0, 22);
      els.accessSlotSupplyCount.textContent = visibleRows.length === 1 ? "1 specialty" : formatNumber(visibleRows.length) + " specialties";
      els.accessSlotSupplyChart.innerHTML = visibleRows.map((row) => {
        const selected = row.specialty === state.selectedSpecialty ? " selected" : "";
        return '<button class="slot-supply-row' + selected + '" type="button" data-supply-specialty="' + escapeAttr(row.specialty) + '">'
          + '<span class="slot-supply-label"><strong>' + escapeHtml(row.specialty) + '</strong><span class="muted">' + escapeHtml(statusLabels[row.access_position] || row.access_position) + '</span></span>'
          + slotMixBars(row)
          + '<span class="slot-supply-total">' + escapeHtml(formatNumber(row.total_slot_count)) + ' slots</span>'
          + '</button>';
      }).join("") || '<div class="empty">No matching appointment specialties.</div>';

      els.accessSlotSupplyChart.querySelectorAll("[data-supply-specialty]").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedSpecialty = button.dataset.supplySpecialty;
          render();
        });
      });
    }

    function allAppointmentSlots() {
      if (allAppointmentSlotsCache) {
        return allAppointmentSlotsCache;
      }
      const rows = appointmentAccessRows();
      allAppointmentSlotsCache = rows.flatMap((row) => [
        ...row.ah_slots.map((slot) => ({ ...slot, systemLabel: "AdventHealth", specialtyGroup: row.specialty })),
        ...row.oh_slots.map((slot) => ({ ...slot, systemLabel: "Orlando Health", specialtyGroup: row.specialty }))
      ]).filter((slot) => slotDateKey(slot));
      return allAppointmentSlotsCache;
    }

    function renderAppointmentCalendar() {
      const allSlots = allAppointmentSlots();
      const specialties = uniqueValues(allSlots, (slot) => slot.specialtyGroup).sort();
      if (!state.calendarSpecialty || (state.calendarSpecialty !== "all" && !specialties.includes(state.calendarSpecialty))) {
        state.calendarSpecialty = "all";
      }
      const specialtySlots = state.calendarSpecialty === "all"
        ? allSlots
        : allSlots.filter((slot) => slot.specialtyGroup === state.calendarSpecialty);
      const dateKeys = uniqueValues(specialtySlots, slotDateKey).sort();
      if (!state.calendarDate) {
        state.calendarDate = dateKeys[0] || "";
      }
      els.calendarSpecialty.innerHTML = '<option value="all">All specialties</option>'
        + specialties.map((specialty) => '<option value="' + escapeAttr(specialty) + '">' + escapeHtml(specialty) + '</option>').join("");
      els.calendarSpecialty.value = state.calendarSpecialty;
      els.calendarDate.value = state.calendarDate;
      els.calendarDate.min = dateKeys[0] || "";
      els.calendarDate.max = dateKeys[dateKeys.length - 1] || "";

      const monthAnchor = state.calendarDate || dateKeys[0];
      const days = calendarDaysFor(monthAnchor);
      els.appointmentCalendar.innerHTML = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .map((day) => '<div class="calendar-weekday">' + day + '</div>').join("")
        + days.map((key) => calendarDayButton(key, specialtySlots)).join("");
      els.appointmentCalendar.querySelectorAll("[data-calendar-day]").forEach((button) => {
        button.addEventListener("click", () => {
          state.calendarDate = button.dataset.calendarDay;
          render();
        });
      });

      const selectedSlots = specialtySlots
        .filter((slot) => slotDateKey(slot) === state.calendarDate)
        .sort(compareSlotTime)
        .slice(0, 80);
      els.calendarCount.textContent = selectedSlots.length
        ? formatNumber(selectedSlots.length) + " slots on " + displayIsoDate(state.calendarDate)
        : "No slots on selected date";
      els.calendarSlots.innerHTML = selectedSlots.map(calendarSlotCard).join("")
        || '<div class="empty">No captured AH/OH appointment slots for this date and specialty filter.</div>';
    }

    function renderSpecialtyAvailabilityCalendar() {
      const allSlots = allAppointmentSlots();
      const specialties = uniqueValues(allSlots, (slot) => slot.specialtyGroup).sort();
      if (!state.specialtyCalendarFilter || (state.specialtyCalendarFilter !== "all" && !specialties.includes(state.specialtyCalendarFilter))) {
        state.specialtyCalendarFilter = "all";
      }

      const allDateKeys = uniqueValues(allSlots, slotDateKey).sort();
      if (!state.specialtyCalendarMonth) {
        state.specialtyCalendarMonth = (state.calendarDate || allDateKeys[0] || isoDateKey(new Date())).slice(0, 7);
      }

      const monthDays = monthDaysFor(state.specialtyCalendarMonth);
      const monthDaySet = new Set(monthDays);
      const monthSlots = allSlots.filter((slot) => monthDaySet.has(slotDateKey(slot)));
      const activeSpecialties = specialties
        .filter((specialty) => state.specialtyCalendarFilter === "all" || specialty === state.specialtyCalendarFilter)
        .map((specialty) => {
          const slots = monthSlots.filter((slot) => slot.specialtyGroup === specialty);
          return { specialty, slots };
        })
        .filter((row) => state.specialtyCalendarFilter !== "all" || row.slots.length > 0)
        .sort((left, right) => right.slots.length - left.slots.length || left.specialty.localeCompare(right.specialty));

      if (!state.specialtyCalendarFocusDate || !monthDaySet.has(state.specialtyCalendarFocusDate)) {
        state.specialtyCalendarFocusDate = slotDateKey(monthSlots[0]) || monthDays[0] || "";
      }
      if (state.specialtyCalendarFilter !== "all") {
        state.specialtyCalendarFocusSpecialty = state.specialtyCalendarFilter;
      }
      if (!state.specialtyCalendarFocusSpecialty || !activeSpecialties.some((row) => row.specialty === state.specialtyCalendarFocusSpecialty)) {
        state.specialtyCalendarFocusSpecialty = activeSpecialties[0]?.specialty || "";
      }

      els.specialtyCalendarMonth.value = state.specialtyCalendarMonth;
      els.specialtyCalendarFilter.innerHTML = '<option value="all">All specialties with slots this month</option>'
        + specialties.map((specialty) => '<option value="' + escapeAttr(specialty) + '">' + escapeHtml(specialty) + '</option>').join("");
      els.specialtyCalendarFilter.value = state.specialtyCalendarFilter;
      els.specialtyCalendarCount.textContent = activeSpecialties.length
        ? formatNumber(activeSpecialties.length) + " specialties | " + formatNumber(monthSlots.length) + " slots in " + displayMonth(state.specialtyCalendarMonth)
        : "No captured AH/OH slots in " + displayMonth(state.specialtyCalendarMonth);

      els.specialtyCalendarGrid.style.setProperty("--specialty-date-cols", Math.max(1, monthDays.length));
      const header = '<div class="specialty-calendar-corner">Specialty</div>'
        + monthDays.map((dateKey) => {
          const date = new Date(dateKey + "T00:00:00Z");
          const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(date);
          return '<div class="specialty-calendar-header">' + escapeHtml(String(Number(dateKey.slice(-2)))) + '<small>' + escapeHtml(weekday) + '</small></div>';
        }).join("");
      const rowsHtml = activeSpecialties.map((row) => {
        const label = '<div class="specialty-calendar-label"><span>' + escapeHtml(row.specialty) + '</span><small>' + escapeHtml(formatNumber(row.slots.length)) + ' slots this month</small></div>';
        const cells = monthDays.map((dateKey) => specialtyCalendarCell(row.specialty, dateKey, row.slots)).join("");
        return label + cells;
      }).join("");
      els.specialtyCalendarGrid.innerHTML = activeSpecialties.length
        ? header + rowsHtml
        : '<div class="empty">No captured AH/OH appointment slots for this month.</div>';

      els.specialtyCalendarGrid.querySelectorAll("[data-specialty-calendar-date]").forEach((button) => {
        button.addEventListener("click", () => {
          state.specialtyCalendarFocusDate = button.dataset.specialtyCalendarDate;
          state.specialtyCalendarFocusSpecialty = button.dataset.specialtyCalendarSpecialty;
          render();
        });
      });

      const selectedSlots = monthSlots
        .filter((slot) => slotDateKey(slot) === state.specialtyCalendarFocusDate)
        .filter((slot) => !state.specialtyCalendarFocusSpecialty || slot.specialtyGroup === state.specialtyCalendarFocusSpecialty)
        .sort(compareSlotTime)
        .slice(0, 80);
      const selectedTitle = [state.specialtyCalendarFocusSpecialty, displayIsoDate(state.specialtyCalendarFocusDate)].filter(Boolean).join(" | ");
      els.specialtyCalendarDetail.innerHTML = selectedSlots.length
        ? '<div class="muted"><strong>' + escapeHtml(selectedTitle) + '</strong> | ' + escapeHtml(formatNetworkAvailability(selectedSlots)) + '</div>' + selectedSlots.map(calendarSlotCard).join("")
        : '<div class="empty">No captured AH/OH appointment slots for the selected specialty and date.</div>';
    }

    function specialtyCalendarCell(specialty, dateKey, specialtySlots) {
      const daySlots = specialtySlots.filter((slot) => slotDateKey(slot) === dateKey);
      const ahCount = daySlots.filter((slot) => slotSystem(slot) === "AdventHealth").length;
      const ohCount = daySlots.filter((slot) => slotSystem(slot) === "Orlando Health").length;
      const status = specialtyCalendarStatus(ahCount, ohCount);
      const selected = specialty === state.specialtyCalendarFocusSpecialty && dateKey === state.specialtyCalendarFocusDate;
      const tag = daySlots.length ? "button" : "div";
      const attrs = daySlots.length
        ? ' type="button" data-specialty-calendar-date="' + escapeAttr(dateKey) + '" data-specialty-calendar-specialty="' + escapeAttr(specialty) + '"'
        : "";
      return '<' + tag + ' class="specialty-calendar-cell ' + escapeAttr(specialtyCalendarClass(ahCount, ohCount)) + (selected ? ' selected' : '') + '"' + attrs + '>'
        + '<span class="specialty-calendar-status">' + escapeHtml(status) + '</span>'
        + '<span>AH ' + escapeHtml(formatNumber(ahCount)) + ' | OH ' + escapeHtml(formatNumber(ohCount)) + '</span>'
        + '</' + tag + '>';
    }

    function specialtyCalendarStatus(ahCount, ohCount) {
      if (ahCount && ohCount) {
        return "Both";
      }
      if (ahCount) {
        return "AH";
      }
      if (ohCount) {
        return "OH";
      }
      return "None";
    }

    function specialtyCalendarClass(ahCount, ohCount) {
      if (ahCount && ohCount) {
        return "has-slots both";
      }
      if (ahCount) {
        return "has-slots ah-only";
      }
      if (ohCount) {
        return "has-slots oh-only";
      }
      return "no-slots";
    }

    function formatNetworkAvailability(slots) {
      const ahCount = slots.filter((slot) => slotSystem(slot) === "AdventHealth").length;
      const ohCount = slots.filter((slot) => slotSystem(slot) === "Orlando Health").length;
      return "Available networks: " + specialtyCalendarStatus(ahCount, ohCount) + " (AH " + formatNumber(ahCount) + ", OH " + formatNumber(ohCount) + ")";
    }

    function slotSystem(slot) {
      return slot.systemLabel || normalizedSystem(slot);
    }

    function monthDaysFor(monthKey) {
      if (!monthKey) {
        return [];
      }
      const parts = monthKey.split("-").map(Number);
      const year = parts[0];
      const monthIndex = (parts[1] || 1) - 1;
      const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
      return Array.from({ length: daysInMonth }, (_, index) => isoDateKey(new Date(Date.UTC(year, monthIndex, index + 1))));
    }

    function displayMonth(monthKey) {
      if (!monthKey) {
        return "selected month";
      }
      return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" })
        .format(new Date(monthKey + "-01T00:00:00Z"));
    }

    function calendarDaysFor(dateKey) {
      if (!dateKey) {
        return [];
      }
      const date = new Date(dateKey + "T00:00:00Z");
      const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
      const start = new Date(first);
      start.setUTCDate(first.getUTCDate() - first.getUTCDay());
      return Array.from({ length: 42 }, (_, index) => {
        const day = new Date(start);
        day.setUTCDate(start.getUTCDate() + index);
        return isoDateKey(day);
      });
    }

    function calendarDayButton(dateKey, slots) {
      const daySlots = slots.filter((slot) => slotDateKey(slot) === dateKey);
      const ahCount = daySlots.filter((slot) => normalizedSystem(slot) === "AdventHealth" || slot.systemLabel === "AdventHealth").length;
      const ohCount = daySlots.filter((slot) => normalizedSystem(slot) === "Orlando Health" || slot.systemLabel === "Orlando Health").length;
      const selected = dateKey === state.calendarDate;
      const hasSlots = daySlots.length > 0;
      return '<button class="calendar-day' + (hasSlots ? ' has-slots' : '') + '" type="button" data-calendar-day="' + escapeAttr(dateKey) + '" aria-pressed="' + String(selected) + '">'
        + '<span class="calendar-date">' + escapeHtml(String(Number(dateKey.slice(-2)))) + '</span>'
        + '<span class="calendar-counts">'
        + '<span>AH ' + escapeHtml(formatNumber(ahCount)) + '</span>'
        + '<span>OH ' + escapeHtml(formatNumber(ohCount)) + '</span>'
        + '</span>'
        + '</button>';
    }

    function calendarSlotCard(slot) {
      return '<article class="daily-slot-card">'
        + '<strong>' + escapeHtml([slot.systemLabel || normalizedSystem(slot), slot.timeString || "", slot.specialtyGroup || slot.specialty].filter(Boolean).join(" | ")) + '</strong>'
        + '<div class="muted">' + escapeHtml(slot.providerName || "Unknown provider") + '</div>'
        + '<div class="muted">' + escapeHtml([slot.locationName, slot.city, slot.zip].filter(Boolean).join(" | ")) + '</div>'
        + '</article>';
    }

    function slotDateKey(slot) {
      const dateOnlyTime = Date.parse(String(slot?.dateString || "").trim());
      if (Number.isFinite(dateOnlyTime)) {
        return isoDateKey(new Date(dateOnlyTime));
      }
      const time = slotDayTimestamp(slot);
      if (!Number.isFinite(time)) {
        return "";
      }
      return isoDateKey(new Date(time));
    }

    function isoDateKey(date) {
      return date.toISOString().slice(0, 10);
    }

    function displayIsoDate(value) {
      if (!value) {
        return "n/a";
      }
      return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
        .format(new Date(value + "T00:00:00Z"));
    }

    function renderTable(rows) {
      els.resultCount.textContent = rows.length === 1 ? "1 specialty" : rows.length + " specialties";
      els.emptyState.hidden = rows.length !== 0;
      els.summaryBody.innerHTML = rows.map((row) => summaryRow(row)).join("");
      els.summaryBody.querySelectorAll("[data-specialty]").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedSpecialty = button.dataset.specialty;
          render();
        });
      });
    }

    function renderDetails(rows = appointmentAccessRows()) {
      const row = rows.find((item) => item.specialty === state.selectedSpecialty);
      if (!row) {
        els.detailTitle.textContent = "Details";
        els.detailStatus.innerHTML = "";
        els.detailBody.innerHTML = '<div class="empty">No specialty selected.</div>';
        return;
      }

      els.detailTitle.textContent = row.specialty;
      els.detailStatus.innerHTML = badge(row.access_position);
      els.detailBody.innerHTML = \`
        <div class="detail-grid">
          \${detailStat("AH slot rows", formatNumber(row.ah_slot_count))}
          \${detailStat("OH slot rows", formatNumber(row.oh_slot_count))}
          \${detailStat(row.ah_capture_issue && !row.ah_slot_count ? "AH earliest (not captured)" : "AH earliest", displaySlotDate(row.ah_earliest_slot))}
          \${detailStat(row.oh_capture_issue && !row.oh_slot_count ? "OH earliest (not captured)" : "OH earliest", displaySlotDate(row.oh_earliest_slot))}
          \${detailStat(row.ah_capture_issue && !row.ah_slot_count ? "AH 3rd slot (not captured)" : "AH 3rd slot", displaySlotDate(row.ah_third_slot))}
          \${detailStat(row.oh_capture_issue && !row.oh_slot_count ? "OH 3rd slot (not captured)" : "OH 3rd slot", displaySlotDate(row.oh_third_slot))}
        </div>
        <div class="slot-mix-detail">
          <h2>AH vs OH Slot Mix</h2>
          \${slotMixBars(row)}
        </div>
        <p class="muted">\${escapeHtml(row.readout)}</p>
        <div>
          <h2>AdventHealth examples</h2>
          <div class="provider-list">
            \${row.ah_slots.slice(0, 8).map(slotCard).join("") || emptySlotMessage("AH", row.ah_capture_issue)}
          </div>
        </div>
        <div>
          <h2>Orlando Health examples</h2>
          <div class="provider-list">
            \${row.oh_slots.slice(0, 8).map(slotCard).join("") || emptySlotMessage("Orlando Health", row.oh_capture_issue)}
          </div>
        </div>
      \`;
    }

    function emptySlotMessage(system, issue) {
      const message = issue
        ? system + " has no validated rows here because the public capture returned " + issueLabel(issue) + ". This means not captured, not confirmed unavailable."
        : "No " + system + " appointment slots captured for this specialty in the current comparison file.";
      return '<div class="empty">' + escapeHtml(message) + '</div>';
    }

    function renderRegionMap() {
      updateRegionSelectionUi();
      populateZipDropdown();
      renderRegionDetail();
    }

    function updateRegionSelectionUi() {
      els.marketRegion.value = state.marketRegion;
      els.marketZip.value = state.marketZip;

      document.querySelectorAll(".map-region").forEach((shape) => {
        shape.classList.toggle("selected", shape.dataset.region === state.marketRegion);
        shape.style.opacity = state.marketRegion === "all" || shape.dataset.region === state.marketRegion ? "1" : "0.38";
      });

      els.mapLegend.querySelectorAll("[data-region]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.region === state.marketRegion));
      });
      els.mapModeButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.mapMode === state.mapMode));
      });
    }

    function populateZipDropdown() {
      const zips = zipsForRegion(state.marketRegion);
      const selectedExists = state.marketZip === "all" || zips.includes(state.marketZip);
      if (!selectedExists) {
        state.marketZip = "all";
      }
      els.marketZip.innerHTML = '<option value="all">All ZIPs</option>'
        + zips.map((zip) => '<option value="' + escapeAttr(zip) + '">' + escapeHtml(zip) + '</option>').join("");
      els.marketZip.value = state.marketZip;
    }

    function renderRegionDetail() {
      const region = state.marketRegion === "all" ? null : regionById.get(state.marketRegion);
      const opportunities = opportunitiesForRegion(state.marketRegion);
      const accessRows = mapRowsForRegion(state.marketRegion);
      const systemRows = systemRowsForRegion(state.marketRegion);
      const visibleZips = zipsForRegion(state.marketRegion);
      const modeLabel = mapModeLabel(state.mapMode);

      els.regionTitle.textContent = region?.name || (isFloridaAccessScope ? "All Captured Florida" : "All Orlando Market");
      els.regionSummary.textContent = region?.summary || (isFloridaAccessScope
        ? "Statewide current-master map. Change the lens to compare AH/OH appointments, total footprint, HCA booking signal, or shared system coverage."
        : "Orlando-market view across AH, Orlando Health, FMC/OH, and HCA ZIP-specialty rows.");
      els.regionCount.textContent = isFloridaAccessScope
        ? formatNumber(accessRows.length) + " " + modeLabel.toLowerCase()
        : formatNumber(opportunities.length) + " competitor-only matches";
      renderList(els.regionHealthSystems, isFloridaAccessScope ? marketSystemSummary(systemRows, region) : (region?.healthSystems || topSystemSummary()));
      renderList(els.regionSpecialtyCompetitors, isFloridaAccessScope ? topAccessSpecialties(accessRows) : (region?.specialtyCompetitors || ["Cancer", "Cardiovascular", "Children's / women's", "Orthopedics / spine", "Academic medicine"]));
      renderList(els.regionAmbulatoryCompetitors, isFloridaAccessScope ? mapLensNotes(accessRows) : (region?.ambulatoryCompetitors || ["HCA CareNow", "Optum", "CenterWell / Humana", "CVS MinuteClinic", "payer-owned care assets"]));
      els.regionZipCount.textContent = visibleZips.length
        ? formatNumber(visibleZips.length) + " captured ZIPs in the selected map lens"
        : "No captured ZIPs in the selected map lens";
      els.regionZipCloud.innerHTML = visibleZips.map((zip) => {
        return '<button class="zip-button" type="button" data-zip="' + escapeAttr(zip) + '" aria-pressed="' + String(zip === state.marketZip) + '">' + escapeHtml(zip) + '</button>';
      }).join("") || '<span class="muted">No ZIPs in current data.</span>';
      els.regionZipCloud.querySelectorAll("[data-zip]").forEach((button) => {
        button.addEventListener("click", () => {
          state.marketZip = state.marketZip === button.dataset.zip ? "all" : button.dataset.zip;
          render();
        });
      });
    }

    function showRegionHover(regionId) {
      const region = regionById.get(regionId);
      if (!region) {
        return;
      }
      const opportunities = opportunitiesForRegion(regionId);
      const accessRows = mapRowsForRegion(regionId);
      const systemRows = systemRowsForRegion(regionId);
      const zips = zipsForRegion(regionId).slice(0, 10);
      els.mapHoverCard.innerHTML =
        '<strong>' + escapeHtml(region.name) + '</strong>'
        + '<div class="muted">' + escapeHtml(isFloridaAccessScope ? formatNumber(accessRows.length) + ' ' + mapModeLabel(state.mapMode).toLowerCase() : formatNumber(opportunities.length) + ' competitor-only matches') + ' | ZIPs ' + escapeHtml(zips.join(", ") || "n/a") + '</div>'
        + '<div class="systems">' + (isFloridaAccessScope ? marketSystemSummary(systemRows, region).slice(0, 4) : region.healthSystems.slice(0, 4)).map(systemChip).join("") + '</div>';
      els.mapHoverCard.classList.add("visible");
    }

    function systemRowsForRegion(regionId) {
      const footprintRows = payload.publicAccessData?.mapFootprintRecords || [];
      const appointmentRows = payload.publicAccessData?.fairComparisonRecords || [];
      const sourceRows = footprintRows.length ? footprintRows : appointmentRows;
      return sourceRows
        .filter((row) => row.zip)
        .filter((row) => regionId === "all" ? isOrlandoMarketZip(row.zip) : regionContainsZip(regionId, row.zip));
    }

    function mapRowsForRegion(regionId) {
      return mapSourceRows()
        .filter((row) => row.zip)
        .filter((row) => regionId === "all" ? isOrlandoMarketZip(row.zip) : regionContainsZip(regionId, row.zip));
    }

    function mapSourceRows() {
      const appointmentRows = payload.publicAccessData?.fairComparisonRecords || [];
      const footprintRows = payload.publicAccessData?.mapFootprintRecords || [];
      if (state.mapMode === "appointment") {
        return appointmentRows;
      }
      if (state.mapMode === "hca") {
        return footprintRows.filter((row) => normalizedSystem(row).toLowerCase().includes("hca"));
      }
      if (state.mapMode === "shared") {
        return sharedMapRows(footprintRows);
      }
      return footprintRows.length ? footprintRows : appointmentRows;
    }

    function sharedMapRows(rows) {
      const byZipSpecialty = new Map();
      for (const row of rows) {
        const key = [row.zip, comparisonSpecialtyName(row.specialty)].join("\u001f");
        if (!byZipSpecialty.has(key)) {
          byZipSpecialty.set(key, []);
        }
        byZipSpecialty.get(key).push(row);
      }
      const sharedKeys = new Set();
      for (const [key, group] of byZipSpecialty.entries()) {
        const systems = uniqueValues(group, normalizedSystem);
        const hasAh = systems.includes("AdventHealth");
        const hasCompetitor = systems.some((system) => system !== "AdventHealth");
        if (hasAh && hasCompetitor) {
          sharedKeys.add(key);
        }
      }
      return rows.filter((row) => sharedKeys.has([row.zip, comparisonSpecialtyName(row.specialty)].join("\u001f")));
    }

    function mapModeLabel(mode) {
      if (mode === "hca") {
        return "HCA booking-signal rows";
      }
      if (mode === "shared") {
        return "shared ZIP-specialty rows";
      }
      if (mode === "footprint") {
        return "current-master footprint rows";
      }
      return "AH/OH appointment rows";
    }

    function mapLensNotes(rows) {
      if (state.mapMode === "appointment") {
        return ["Real dated AH/OH online appointments only", "HCA excluded from timing because no public slot times", "Window: " + comparisonWindowLabel];
      }
      if (state.mapMode === "hca") {
        return ["HCA provider/location and booking-signal footprint", "Not appointment availability", "Use as competitor presence signal"];
      }
      if (state.mapMode === "shared") {
        return ["ZIP + specialty where AH and another system both appear", "Useful for overlap and retention pressure", "Includes appointment and inventory footprint"];
      }
      return ["AH + OH appointment footprint plus HCA inventory", "One row per system, ZIP, and specialty", "Use for statewide service-line presence"];
    }

    function opportunitiesForRegion(regionId) {
      return (payload.marketAnalysis?.opportunities || [])
        .filter((row) => regionId === "all" ? isOrlandoMarketZip(row.location_zip) : regionContainsZip(regionId, row.location_zip));
    }

    function zipsForRegion(regionId) {
      const zips = new Set();
      const sourceRows = isFloridaAccessScope
        ? mapSourceRows().map((row) => ({ location_zip: row.zip }))
        : (payload.marketAnalysis?.opportunities || []);
      for (const row of sourceRows) {
        if (regionId === "all" ? isOrlandoMarketZip(row.location_zip) : regionContainsZip(regionId, row.location_zip)) {
          zips.add(row.location_zip);
        }
      }
      return [...zips].sort();
    }

    function regionContainsZip(regionId, zip) {
      if (regionId === "all") {
        return isOrlandoMarketZip(zip);
      }
      const region = regionById.get(regionId);
      return Boolean(region && region.prefixes.some((prefix) => String(zip).startsWith(prefix)));
    }

    function isOrlandoMarketZip(zip) {
      return regionDefinitions.some((region) => region.prefixes.some((prefix) => String(zip).startsWith(prefix)));
    }

    function renderList(element, values) {
      element.innerHTML = values.slice(0, 7).map((value) => '<li>' + escapeHtml(value) + '</li>').join("");
    }

    function topSystemSummary() {
      return ["Orlando Health", "Florida Medical Clinic Orlando Health", "HCA Florida Healthcare", "Nemours Children's Health", "GuideWell / Florida Blue-owned care assets"];
    }

    function marketSystemSummary(rows, region) {
      const counted = topWeightedCountRows(rows, normalizedSystem, 5)
        .map((row) => displaySystemName(row.label) + " (" + formatNumber(row.value) + ")");
      const context = (region?.healthSystems || topSystemSummary())
        .filter((system) => !counted.some((value) => systemsMatch(value, system)));
      return [...counted, ...context].slice(0, 7);
    }

    function displaySystemName(value) {
      const name = String(value || "").trim();
      if (name.toLowerCase().includes("hca")) {
        return "HCA Florida Healthcare";
      }
      return name;
    }

    function systemsMatch(left, right) {
      const a = canonicalSystemName(left);
      const b = canonicalSystemName(right);
      return Boolean(a && b && (a.includes(b) || b.includes(a)));
    }

    function canonicalSystemName(value) {
      return String(value || "")
        .replace(/[(][^)]*[)]/g, "")
        .toLowerCase()
        .replace(/network|healthcare|captured rows|booking-signal rows|regional medical groups/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
    }

    function topWeightedCountRows(rows, keyFn, limit) {
      const counts = new Map();
      for (const row of rows) {
        const label = keyFn(row);
        if (!label) {
          continue;
        }
        counts.set(label, (counts.get(label) || 0) + (Number(row.rowCount) || 1));
      }
      return [...counts.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
        .slice(0, limit);
    }

    function topAccessSpecialties(rows) {
      const values = topCountRows(rows, (row) => comparisonSpecialtyName(row.specialty), 7).map((row) => row.label + " (" + formatNumber(row.value) + ")");
      return values.length ? values : ["No captured specialties in this region"];
    }

    function topCountRows(rows, keyFn, limit) {
      const counts = new Map();
      for (const row of rows) {
        const label = keyFn(row);
        if (!label) {
          continue;
        }
        counts.set(label, (counts.get(label) || 0) + 1);
      }
      return [...counts.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
        .slice(0, limit);
    }

    function renderMarketIntelligence() {
      renderMarketMetrics(payload.marketAnalysis, []);
    }

    function renderExecutiveEmpty() {
      els.execHighGaps.textContent = "0";
      els.execCentralGaps.textContent = "0";
      els.execHcaGaps.textContent = "0";
      els.execOhGaps.textContent = "0";
      els.priorityChart.innerHTML = "";
      els.competitorChart.innerHTML = "";
      els.execSpecialtyChart.innerHTML = "";
      els.execZipChart.innerHTML = "";
      els.railLens.textContent = "No data";
      els.railGapCount.textContent = "0";
      els.railTopExposure.textContent = "n/a";
      els.railNextDrill.textContent = "Load analysis";
      els.railMiniChart.innerHTML = "";
      els.activeFilterChips.innerHTML = "";
    }

    function renderExecutiveInsights(market, opportunities) {
      els.execHighGaps.textContent = formatNumber(opportunities.filter((row) => row.priority === "high").length);
      els.execCentralGaps.textContent = formatNumber(opportunities.length);
      els.execHcaGaps.textContent = formatNumber(opportunities.filter((row) => row.hca_department_count > 0).length);
      els.execOhGaps.textContent = formatNumber(opportunities.filter((row) => row.oh_department_count > 0).length);

      document.querySelectorAll("[data-exec-filter]").forEach((button) => {
        button.classList.toggle("active", isExecFilterActive(button.dataset.execFilter, button.dataset.execValue));
      });

      renderActiveFilters();
      renderExecutiveCharts(opportunities);
      renderExecutiveRail(opportunities);
    }

    function renderExecutiveCharts(opportunities) {
      renderBarChart(
        els.priorityChart,
        priorityRows(filteredOpportunities("priority")),
        "priority",
        state.marketPriority
      );
      renderBarChart(
        els.competitorChart,
        competitorRows(filteredOpportunities("system")),
        "system",
        state.marketSystem
      );
      renderStackedBarChart(
        els.execSpecialtyChart,
        serviceLineOpportunityRows(filteredOpportunities("specialty")).slice(0, 7),
        "specialty",
        state.marketSpecialty
      );
      renderStackedBarChart(
        els.execZipChart,
        zipHotspotRows(filteredOpportunities("zip")).slice(0, 7),
        "zip",
        state.marketZip
      );
    }

    function renderExecutiveRail(opportunities) {
      const topSpecialty = specialtyRiskRows(opportunities)[0];
      const topZip = zipRiskRows(opportunities)[0];
      const lens = [
        state.marketRegion === "all" ? "All Orlando Market" : regionById.get(state.marketRegion)?.name,
        state.marketZip !== "all" ? "ZIP " + state.marketZip : "",
        state.marketSystem !== "all" ? state.marketSystem : "",
        state.marketPriority !== "all" ? state.marketPriority + " signal" : "",
        state.marketSpecialty !== "all" ? state.marketSpecialty : ""
      ].filter(Boolean).join(" | ");

      els.railLens.textContent = lens || "All Orlando Market";
      els.railGapCount.textContent = formatNumber(opportunities.length);
      els.railTopExposure.textContent = topSpecialty ? topSpecialty.specialty : "n/a";
      els.railNextDrill.textContent = topZip ? "Review ZIP " + topZip.location_zip : "No rows";
      renderBarChart(
        els.railMiniChart,
        priorityRows(opportunities),
        "priority",
        state.marketPriority
      );
    }

    function renderActiveFilters() {
      const chips = [];
      if (state.marketRegion !== "all") {
        chips.push(["region", regionById.get(state.marketRegion)?.name || state.marketRegion]);
      }
      if (state.marketZip !== "all") {
        chips.push(["zip", "ZIP " + state.marketZip]);
      }
      if (state.marketSystem !== "all") {
        chips.push(["system", state.marketSystem]);
      }
      if (state.marketPriority !== "all") {
        chips.push(["priority", state.marketPriority + " signal"]);
      }
      if (state.marketSpecialty !== "all") {
        chips.push(["specialty", state.marketSpecialty]);
      }
      if (state.marketQuery) {
        chips.push(["search", "Search: " + state.marketQuery]);
      }

      els.activeFilterChips.innerHTML = chips.map((chip) => '<span class="filter-chip">' + escapeHtml(chip[1]) + '</span>').join("")
        + (chips.length ? '<button class="filter-chip clear" type="button" data-clear-market>Clear</button>' : '<span class="filter-chip">No market filters</span>');
      els.activeFilterChips.querySelector("[data-clear-market]")?.addEventListener("click", () => {
        resetMarketFilters();
        render();
      });
    }

    function renderBarChart(element, rows, filterType, activeValue) {
      const maxValue = Math.max(1, ...rows.map((row) => row.value));
      element.innerHTML = rows.map((row) => {
        const width = Math.max(4, Math.round((row.value / maxValue) * 100));
        const active = String(activeValue) === String(row.key) ? " active" : "";
        return '<button class="chart-row' + active + '" type="button" data-chart-filter="' + escapeAttr(filterType) + '" data-chart-value="' + escapeAttr(row.key) + '">'
          + '<span class="chart-label" title="' + escapeAttr(row.label) + '">' + escapeHtml(row.label) + '</span>'
          + '<span class="chart-track"><span class="chart-fill" style="width:' + width + '%"></span></span>'
          + '<span class="chart-value">' + escapeHtml(formatNumber(row.value)) + '</span>'
          + '</button>';
      }).join("") || '<div class="muted">No rows for current filter.</div>';

      element.querySelectorAll("[data-chart-filter]").forEach((button) => {
        button.addEventListener("click", () => {
          applyExecutiveFilter(button.dataset.chartFilter, button.dataset.chartValue);
        });
      });
    }

    function renderStackedBarChart(element, rows, filterType, activeValue) {
      const maxValue = Math.max(1, ...rows.map((row) => row.value));
      element.innerHTML = rows.map((row) => {
        const totalWidth = Math.max(4, Math.round((row.value / maxValue) * 100));
        const active = String(activeValue) === String(row.key) ? " active" : "";
        const segments = row.segments
          .filter((segment) => segment.value > 0)
          .map((segment) => {
            const width = Math.max(5, Math.round((segment.value / row.value) * 100));
            return '<span class="stacked-segment segment-' + escapeAttr(segment.key) + '" style="width:' + width + '%" title="' + escapeAttr(segment.label + ': ' + formatNumber(segment.value)) + '"></span>';
          }).join("");
        return '<button class="chart-row' + active + '" type="button" data-chart-filter="' + escapeAttr(filterType) + '" data-chart-value="' + escapeAttr(row.key) + '">'
          + '<span class="chart-label" title="' + escapeAttr(row.label) + '">' + escapeHtml(row.label) + '</span>'
          + '<span class="stacked-track"><span class="stacked-stack" style="width:' + totalWidth + '%">' + segments + '</span></span>'
          + '<span class="chart-value">' + escapeHtml(formatNumber(row.value)) + '</span>'
          + '</button>';
      }).join("") || '<div class="muted">No rows for current filter.</div>';

      element.querySelectorAll("[data-chart-filter]").forEach((button) => {
        button.addEventListener("click", () => {
          applyExecutiveFilter(button.dataset.chartFilter, button.dataset.chartValue);
        });
      });
    }

    function serviceLineOpportunityRows(rows) {
      return groupedCompetitorMixRows(rows, (row) => row.specialty, (key) => key)
        .sort((left, right) => right.value - left.value || right.score - left.score || left.label.localeCompare(right.label));
    }

    function zipHotspotRows(rows) {
      return groupedCompetitorMixRows(rows, (row) => row.location_zip, (key) => key)
        .sort((left, right) => right.value - left.value || right.score - left.score || left.label.localeCompare(right.label));
    }

    function groupedCompetitorMixRows(rows, keyFn, labelFn) {
      const groups = new Map();
      for (const row of rows) {
        const key = String(keyFn(row) || "Unknown");
        if (!groups.has(key)) {
          groups.set(key, {
            key,
            label: labelFn(key),
            value: 0,
            score: 0,
            oh: 0,
            hca: 0,
            both: 0
          });
        }
        const group = groups.get(key);
        const hasOh = row.oh_department_count > 0;
        const hasHca = row.hca_department_count > 0;
        group.value += 1;
        group.score += Number(row.opportunity_score) || 0;
        if (hasOh && hasHca) {
          group.both += 1;
        } else if (hasOh) {
          group.oh += 1;
        } else if (hasHca) {
          group.hca += 1;
        }
      }

      return [...groups.values()].map((group) => ({
        key: group.key,
        label: group.label,
        value: group.value,
        score: group.score,
        segments: [
          { key: "oh", label: "OH only", value: group.oh },
          { key: "hca", label: "HCA only", value: group.hca },
          { key: "both", label: "OH + HCA", value: group.both }
        ]
      }));
    }

    function priorityRows(rows) {
      const counts = countBy(rows, (row) => row.priority);
      return ["high", "medium", "watch", "low"].map((priority) => ({
        label: priorityLabel(priority),
        key: priority,
        value: counts.get(priority) || 0
      })).filter((row) => row.value > 0);
    }

    function competitorRows(rows) {
      return [
        { label: "HCA", key: "HCA", value: rows.filter((row) => row.hca_department_count > 0).length },
        { label: "Orlando Health", key: "OH", value: rows.filter((row) => row.oh_department_count > 0).length },
        { label: "OH + HCA", key: "both", value: rows.filter((row) => row.oh_department_count > 0 && row.hca_department_count > 0).length }
      ].filter((row) => row.value > 0);
    }

    function isExecFilterActive(type, value) {
      if (type === "priority") {
        return state.marketPriority === value;
      }
      if (type === "system") {
        return state.marketSystem === value;
      }
      if (type === "region") {
        return state.marketRegion === value;
      }
      return false;
    }

    function renderMarketMetrics(market, opportunities) {
      const fairComparisonRows = payload.publicAccessData?.fairComparisonRecords || [];
      const sourceRows = fairComparisonRows.length ? fairComparisonRows : opportunities;
      const adventRows = fairComparisonRows.filter((row) => normalizedSystem(row) === "AdventHealth");
      const orlandoRows = fairComparisonRows.filter((row) => normalizedSystem(row) === "Orlando Health");
      const supplyGap = orlandoRows.length - adventRows.length;
      const slotSpecialties = uniqueValues(fairComparisonRows, (row) => comparisonSpecialtyName(row.specialty));
      const headToHeadSpecialties = slotSpecialties.filter((specialty) => {
        const systems = uniqueValues(fairComparisonRows.filter((row) => comparisonSpecialtyName(row.specialty) === specialty), normalizedSystem);
        return systems.includes("AdventHealth") && systems.includes("Orlando Health");
      });

      els.marketMetrics.rows.textContent = formatNumber(fairComparisonRows.length || sourceRows.length);
      els.marketMetrics.gapRows.textContent = formatNumber(adventRows.length);
      els.marketMetrics.zips.textContent = formatNumber(orlandoRows.length);
      els.marketMetrics.live.textContent = formatSupplyGap(supplyGap);
      els.marketMetrics.specialties.textContent = formatNumber(fairComparisonRows.length ? headToHeadSpecialties.length : uniqueValues(sourceRows, (row) => row.specialty).length);

      setText(els.marketMetricNotes.rows, "AH/OH slot rows " + comparisonWindowLabel);
      setText(els.marketMetricNotes.gapRows, "AH: " + formatShare(adventRows.length, fairComparisonRows.length));
      setText(els.marketMetricNotes.zips, "OH: " + formatShare(orlandoRows.length, fairComparisonRows.length));
      setText(els.marketMetricNotes.live, formatSupplyGapNote(adventRows.length, orlandoRows.length));
      setText(els.marketMetricNotes.specialties, fairComparisonRows.length
        ? formatNumber(slotSpecialties.length) + " specialties have AH or OH slots total"
        : "Both-system specialties with appointment data");

      setMetricConclusion(els.marketMetricCards.rows, "Conclusion: this is the total number of real dated appointment times found for AH and the Orlando Health network " + comparisonWindowLabel + ". Treat it as the comparison sample, not total market demand.");
      setMetricConclusion(els.marketMetricCards.gapRows, "Conclusion: this is how many AH appointment choices patients could find online " + comparisonWindowLabel + " for the compared specialties.");
      setMetricConclusion(els.marketMetricCards.zips, "Conclusion: this is how many Orlando Health network appointment choices patients could find online in the same current AH/OH comparison file.");
      setMetricConclusion(els.marketMetricCards.live, formatSupplyConclusion(adventRows.length, orlandoRows.length));
      setMetricConclusion(els.marketMetricCards.specialties, fairComparisonRows.length
        ? "Conclusion: this is the count of specialties where both AH and the Orlando Health network have real dated slots in the current AH/OH comparison file. " + formatNumber(slotSpecialties.length) + " specialties have at least one AH or OH slot total."
        : "Conclusion: these are the specialties with enough real appointment data to compare AH and OH. Specialties outside this count need separate validation.");
    }

    function filteredOpportunities(ignore = "") {
      const market = payload.marketAnalysis;
      return (market?.opportunities || [])
        .filter((row) => {
          if (!isOrlandoMarketZip(row.location_zip)) {
            return false;
          }
          if (ignore !== "region" && state.marketRegion !== "all" && !regionContainsZip(state.marketRegion, row.location_zip)) {
            return false;
          }
          if (ignore !== "zip" && state.marketZip !== "all" && row.location_zip !== state.marketZip) {
            return false;
          }
          if (ignore !== "priority" && state.marketPriority !== "all" && row.priority !== state.marketPriority) {
            return false;
          }
          if (ignore !== "specialty" && state.marketSpecialty !== "all" && row.specialty !== state.marketSpecialty) {
            return false;
          }
          if (ignore !== "system" && state.marketSystem === "OH") {
            return row.oh_department_count > 0;
          }
          if (ignore !== "system" && state.marketSystem === "HCA") {
            return row.hca_department_count > 0;
          }
          if (ignore !== "system" && state.marketSystem === "both") {
            return row.oh_department_count > 0 && row.hca_department_count > 0;
          }
          return true;
        })
        .filter((row) => {
          if (!state.marketQuery) {
            return true;
          }
          return [
            row.location_zip,
            row.specialty,
            row.competitor_systems.join(" "),
            row.oh_departments.join(" "),
            row.hca_departments.join(" ")
          ].join(" ").toLowerCase().includes(state.marketQuery);
        })
        .sort(sortOpportunities);
    }

    function filteredSharedFootprints(ignore = "") {
      const market = payload.marketAnalysis;
      return (market?.sharedFootprints || [])
        .filter((row) => {
          if (!isOrlandoMarketZip(row.location_zip)) {
            return false;
          }
          if (ignore !== "region" && state.marketRegion !== "all" && !regionContainsZip(state.marketRegion, row.location_zip)) {
            return false;
          }
          if (ignore !== "zip" && state.marketZip !== "all" && row.location_zip !== state.marketZip) {
            return false;
          }
          if (ignore !== "specialty" && state.marketSpecialty !== "all" && row.specialty !== state.marketSpecialty) {
            return false;
          }
          if (ignore !== "system" && state.marketSystem === "OH") {
            return row.oh_department_count > 0;
          }
          if (ignore !== "system" && state.marketSystem === "HCA") {
            return row.hca_department_count > 0;
          }
          if (ignore !== "system" && state.marketSystem === "both") {
            return row.oh_department_count > 0 && row.hca_department_count > 0;
          }
          return true;
        })
        .filter((row) => {
          if (!state.marketQuery) {
            return true;
          }
          return [
            row.location_zip,
            row.specialty,
            row.competitor_systems.join(" "),
            row.ah_departments.join(" "),
            row.oh_departments.join(" "),
            row.hca_departments.join(" ")
          ].join(" ").toLowerCase().includes(state.marketQuery);
        })
        .sort(sortSharedFootprints);
    }

    function sortOpportunities(left, right) {
      if (state.marketSort === "zip") {
        return left.location_zip.localeCompare(right.location_zip) || left.specialty.localeCompare(right.specialty);
      }
      if (state.marketSort === "specialty") {
        return left.specialty.localeCompare(right.specialty) || left.location_zip.localeCompare(right.location_zip);
      }
      if (state.marketSort === "departments") {
        return right.competitor_department_count - left.competitor_department_count || left.specialty.localeCompare(right.specialty);
      }
      return right.opportunity_score - left.opportunity_score || left.specialty.localeCompare(right.specialty);
    }

    function sortSharedFootprints(left, right) {
      if (state.marketSort === "zip") {
        return left.location_zip.localeCompare(right.location_zip) || left.specialty.localeCompare(right.specialty);
      }
      if (state.marketSort === "specialty") {
        return left.specialty.localeCompare(right.specialty) || left.location_zip.localeCompare(right.location_zip);
      }
      if (state.marketSort === "departments") {
        return right.competitor_department_count - left.competitor_department_count || right.ah_department_count - left.ah_department_count;
      }
      return right.shared_footprint_score - left.shared_footprint_score || left.specialty.localeCompare(right.specialty);
    }

    function renderOpportunityList(opportunities) {
      els.opportunityCount.textContent = opportunities.length === 1 ? "1 competitor-only match" : formatNumber(opportunities.length) + " competitor-only matches";
      els.marketEmpty.hidden = opportunities.length !== 0;
      els.opportunityList.innerHTML = opportunities.slice(0, 150).map(opportunityRow).join("");
      els.opportunityList.querySelectorAll("[data-opportunity-key]").forEach((button) => {
        button.addEventListener("click", () => {
          state.selectedOpportunityKey = state.selectedOpportunityKey === button.dataset.opportunityKey
            ? ""
            : button.dataset.opportunityKey;
          render();
        });
      });
    }

    function opportunityRow(row) {
      const key = opportunityKey(row);
      const selected = key === state.selectedOpportunityKey ? " selected" : "";
      return '<button class="opportunity-row' + selected + '" type="button" data-opportunity-key="' + escapeAttr(key) + '">'
        + '<div>'
        + '<strong>' + escapeHtml(row.specialty) + '</strong>'
        + '<div class="muted">ZIP ' + escapeHtml(row.location_zip) + ' | ' + escapeHtml(row.competitor_department_count) + ' competitor departments</div>'
        + '<div class="systems">' + row.competitor_systems.map(systemChip).join("") + '</div>'
        + '</div>'
        + priorityPill(row.priority)
        + '</button>';
    }

    function renderOpportunityDetail() {
      const row = (payload.marketAnalysis?.opportunities || [])
        .find((item) => opportunityKey(item) === state.selectedOpportunityKey);

      if (!row) {
        els.opportunityTitle.textContent = "Competitor-Only Service Detail";
        els.opportunityPriority.innerHTML = "";
        els.opportunityDetail.innerHTML = '<div class="empty">No competitor-only service selected.</div>';
        return;
      }

      els.opportunityTitle.textContent = "ZIP " + row.location_zip + " | " + row.specialty;
      els.opportunityPriority.innerHTML = priorityPill(row.priority);
      const scoreComponents = row.score_components || {};
      els.opportunityDetail.innerHTML =
        '<div class="detail-grid">'
        + detailStat("Footprint Signal", row.opportunity_score)
        + detailStat("Competitor Systems", row.competitor_systems.join(" + "))
        + detailStat("OH Departments", row.oh_department_count)
        + detailStat("HCA Departments", row.hca_department_count)
        + detailStat("Dept Depth Score", scoreComponents.department_depth_score ?? "n/a")
        + detailStat("System Score", scoreComponents.competitor_system_score ?? "n/a")
        + detailStat("Specialty Score", scoreComponents.specialty_weight ?? "n/a")
        + detailStat("Access Evidence", scoreComponents.access_signal_score ?? "n/a")
        + '</div>'
        + '<p class="muted">Competitive footprint signal: capped department depth, competitor-system breadth, specialty tier, and access-evidence quality. High is 34+, medium is 22-33, watch is 12-21, low is below 12. It is not a demand, financial, or confirmed-access score.</p>'
        + departmentBlock("Orlando Health", row.oh_departments, row.oh_status)
        + departmentBlock("HCA", row.hca_departments, row.hca_status);
    }

    function specialtyRiskRows(opportunities) {
      const groups = new Map();
      for (const row of opportunities) {
        if (!groups.has(row.specialty)) {
          groups.set(row.specialty, {
            specialty: row.specialty,
            zips: new Set(),
            ohZips: new Set(),
            hcaZips: new Set(),
            competitor_only: 0,
            opportunity_score: 0
          });
        }
        const group = groups.get(row.specialty);
        group.zips.add(row.location_zip);
        if (row.oh_department_count > 0) {
          group.ohZips.add(row.location_zip);
        }
        if (row.hca_department_count > 0) {
          group.hcaZips.add(row.location_zip);
        }
        group.competitor_only += 1;
        group.opportunity_score += row.opportunity_score;
      }

      return [...groups.values()].map((group) => ({
        specialty: group.specialty,
        zip_count: group.zips.size,
        ah_live_zip_count: 0,
        competitor_only: group.competitor_only,
        oh_zip_count: group.ohZips.size,
        hca_zip_count: group.hcaZips.size,
        opportunity_score: group.opportunity_score
      })).sort((left, right) => right.opportunity_score - left.opportunity_score || left.specialty.localeCompare(right.specialty));
    }

    function zipRiskRows(opportunities) {
      const groups = new Map();
      for (const row of opportunities) {
        if (!groups.has(row.location_zip)) {
          groups.set(row.location_zip, {
            location_zip: row.location_zip,
            specialties: new Set(),
            ohSpecialties: new Set(),
            hcaSpecialties: new Set(),
            ah_gap: 0,
            opportunity_score: 0
          });
        }
        const group = groups.get(row.location_zip);
        group.specialties.add(row.specialty);
        if (row.oh_department_count > 0) {
          group.ohSpecialties.add(row.specialty);
        }
        if (row.hca_department_count > 0) {
          group.hcaSpecialties.add(row.specialty);
        }
        group.ah_gap += 1;
        group.opportunity_score += row.opportunity_score;
      }

      return [...groups.values()].map((group) => ({
        location_zip: group.location_zip,
        distinct_specialties: group.specialties.size,
        ah_gap: group.ah_gap,
        oh_specialties: group.ohSpecialties.size,
        hca_specialties: group.hcaSpecialties.size,
        opportunity_score: group.opportunity_score
      })).sort((left, right) => right.opportunity_score - left.opportunity_score || left.location_zip.localeCompare(right.location_zip));
    }

    function sharedSpecialtyRows(sharedFootprints) {
      const groups = new Map();
      for (const row of sharedFootprints) {
        if (!groups.has(row.specialty)) {
          groups.set(row.specialty, {
            specialty: row.specialty,
            zips: new Set(),
            ohZips: new Set(),
            hcaZips: new Set(),
            sharedRows: 0,
            ahDepartments: 0,
            competitorDepartments: 0
          });
        }
        const group = groups.get(row.specialty);
        group.zips.add(row.location_zip);
        if (row.oh_department_count > 0) {
          group.ohZips.add(row.location_zip);
        }
        if (row.hca_department_count > 0) {
          group.hcaZips.add(row.location_zip);
        }
        group.sharedRows += 1;
        group.ahDepartments += row.ah_department_count;
        group.competitorDepartments += row.competitor_department_count;
      }

      return [...groups.values()].map((group) => ({
        specialty: group.specialty,
        zip_count: group.zips.size,
        oh_zip_count: group.ohZips.size,
        hca_zip_count: group.hcaZips.size,
        shared_rows: group.sharedRows,
        ah_departments: group.ahDepartments,
        competitor_departments: group.competitorDepartments
      })).sort((left, right) =>
        right.shared_rows - left.shared_rows
        || right.competitor_departments - left.competitor_departments
        || left.specialty.localeCompare(right.specialty)
      );
    }

    function renderFootprintHeatmap(opportunities, sharedFootprints) {
      const sourceRows = [...opportunities, ...sharedFootprints];
      if (!sourceRows.length) {
        els.footprintHeatmapCount.textContent = "0 cells";
        els.footprintHeatmap.style.setProperty("--heatmap-cols", 1);
        els.footprintHeatmap.innerHTML = '<div class="muted">No ZIP-specialty footprint rows in the current filter lens.</div>';
        return;
      }

      const zips = topHeatmapValues(sourceRows, (row) => row.location_zip, state.marketZip !== "all" ? 1 : 12);
      const specialties = topHeatmapValues(sourceRows, (row) => row.specialty, state.marketSpecialty !== "all" ? 1 : 10);
      const cells = buildHeatmapCells(opportunities, sharedFootprints);
      els.footprintHeatmapCount.textContent = formatNumber(specialties.length * zips.length) + " visible cells";
      els.footprintHeatmap.style.setProperty("--heatmap-cols", zips.length);

      let html = '<div class="heatmap-corner">Specialty / ZIP</div>'
        + zips.map((zip) => '<div class="heatmap-zip">' + escapeHtml(zip) + '</div>').join("");

      for (const specialty of specialties) {
        html += '<div class="heatmap-specialty" title="' + escapeAttr(specialty) + '">' + escapeHtml(specialty) + '</div>';
        for (const zip of zips) {
          const cell = cells.get(zip + "::" + specialty);
          html += heatmapCell(zip, specialty, cell);
        }
      }

      els.footprintHeatmap.innerHTML = html;
      els.footprintHeatmap.querySelectorAll("[data-heatmap-zip]").forEach((button) => {
        button.addEventListener("click", () => {
          state.marketZip = button.dataset.heatmapZip;
          state.marketSpecialty = button.dataset.heatmapSpecialty;
          render();
        });
      });
    }

    function topHeatmapValues(rows, valueFn, limit) {
      const counts = countBy(rows, valueFn);
      return [...counts.entries()]
        .filter(([key]) => key)
        .sort((left, right) => right[1] - left[1] || String(left[0]).localeCompare(String(right[0])))
        .slice(0, limit)
        .map(([key]) => key);
    }

    function buildHeatmapCells(opportunities, sharedFootprints) {
      const cells = new Map();
      for (const row of opportunities) {
        addHeatmapCell(cells, row, false);
      }
      for (const row of sharedFootprints) {
        addHeatmapCell(cells, row, true);
      }
      return cells;
    }

    function addHeatmapCell(cells, row, hasAh) {
      const key = row.location_zip + "::" + row.specialty;
      if (!cells.has(key)) {
        cells.set(key, {
          ah: false,
          oh: false,
          hca: false,
          shared: false,
          ahDepartments: 0,
          ohDepartments: 0,
          hcaDepartments: 0
        });
      }
      const cell = cells.get(key);
      cell.ah = cell.ah || hasAh || row.ah_department_count > 0;
      cell.oh = cell.oh || row.oh_department_count > 0;
      cell.hca = cell.hca || row.hca_department_count > 0;
      cell.shared = cell.shared || hasAh;
      cell.ahDepartments += Number(row.ah_department_count) || 0;
      cell.ohDepartments += Number(row.oh_department_count) || 0;
      cell.hcaDepartments += Number(row.hca_department_count) || 0;
    }

    function heatmapCell(zip, specialty, cell) {
      if (!cell) {
        return '<div class="heatmap-cell empty" aria-label="No row"></div>';
      }
      const dots = [
        cell.ah ? '<span class="cell-dot ah" title="AH"></span>' : "",
        cell.oh ? '<span class="cell-dot oh" title="OH"></span>' : "",
        cell.hca ? '<span class="cell-dot hca" title="HCA"></span>' : ""
      ].join("");
      const className = cell.shared
        ? "shared"
        : cell.oh && cell.hca
          ? "competitor-both"
          : cell.oh
            ? "competitor-oh"
            : "competitor-hca";
      const departmentCount = cell.ahDepartments + cell.ohDepartments + cell.hcaDepartments;
      return '<button class="heatmap-cell ' + className + '" type="button" data-heatmap-zip="' + escapeAttr(zip) + '" data-heatmap-specialty="' + escapeAttr(specialty) + '" title="' + escapeAttr(heatmapTitle(zip, specialty, cell)) + '">'
        + '<span class="cell-dots">' + dots + '</span>'
        + '<span class="cell-count">' + escapeHtml(formatNumber(departmentCount)) + '</span>'
        + '</button>';
    }

    function heatmapTitle(zip, specialty, cell) {
      const parts = ["ZIP " + zip, specialty];
      if (cell.ah) {
        parts.push("AH " + formatNumber(cell.ahDepartments) + " depts");
      }
      if (cell.oh) {
        parts.push("OH " + formatNumber(cell.ohDepartments) + " depts");
      }
      if (cell.hca) {
        parts.push("HCA " + formatNumber(cell.hcaDepartments) + " depts");
      }
      parts.push(cell.shared ? "AH and competitor both found" : "Competitor-only footprint row");
      return parts.join(" | ");
    }

    function renderSpecialtyRisk(rows) {
      const maxScore = Math.max(1, ...rows.map((row) => row.opportunity_score));
      els.specialtyRiskBody.innerHTML = rows.map((row) => {
        return '<tr>'
          + '<td><strong>' + escapeHtml(row.specialty) + '</strong><div class="muted">' + escapeHtml(row.zip_count) + ' ZIPs | AH live ' + escapeHtml(row.ah_live_zip_count) + '</div></td>'
          + '<td>' + escapeHtml(row.competitor_only) + '</td>'
          + '<td>' + escapeHtml(row.oh_zip_count) + '</td>'
          + '<td>' + escapeHtml(row.hca_zip_count) + '</td>'
          + '<td class="bar-cell">' + scoreBar(row.opportunity_score, maxScore) + '<div class="muted">' + escapeHtml(row.opportunity_score) + '</div></td>'
          + '</tr>';
      }).join("");
    }

    function renderZipRisk(rows) {
      const maxScore = Math.max(1, ...rows.map((row) => row.opportunity_score));
      els.zipRiskBody.innerHTML = rows.map((row) => {
        return '<tr>'
          + '<td><strong>' + escapeHtml(row.location_zip) + '</strong><div class="muted">' + escapeHtml(row.distinct_specialties) + ' specialties</div></td>'
          + '<td>' + escapeHtml(row.ah_gap) + '</td>'
          + '<td>' + escapeHtml(row.oh_specialties) + '</td>'
          + '<td>' + escapeHtml(row.hca_specialties) + '</td>'
          + '<td class="bar-cell">' + scoreBar(row.opportunity_score, maxScore) + '<div class="muted">' + escapeHtml(row.opportunity_score) + '</div></td>'
          + '</tr>';
      }).join("");
    }

    function renderSharedFootprints(rows) {
      els.sharedFootprintCount.textContent = rows.length === 1 ? "1 shared row" : formatNumber(rows.length) + " shared rows";
      const visibleRows = rows.slice(0, 80);
      const maxScore = Math.max(1, ...visibleRows.map((row) => row.shared_footprint_score));
      els.sharedFootprintBody.innerHTML = visibleRows.map((row) => {
        return '<tr>'
          + '<td><strong>ZIP ' + escapeHtml(row.location_zip) + '</strong><div class="muted">' + escapeHtml(row.specialty) + '</div></td>'
          + '<td>' + escapeHtml(row.competitor_systems.join(" + ")) + '</td>'
          + '<td>' + escapeHtml(row.ah_department_count) + '</td>'
          + '<td>' + escapeHtml(row.competitor_department_count) + '<div class="muted">OH ' + escapeHtml(row.oh_department_count) + ' | HCA ' + escapeHtml(row.hca_department_count) + '</div></td>'
          + '<td class="bar-cell">' + scoreBar(row.shared_footprint_score, maxScore) + '<div class="muted">' + escapeHtml(row.shared_footprint_score) + '</div></td>'
          + '</tr>';
      }).join("") || '<tr><td colspan="5">No shared AH + competitor footprint rows in this lens.</td></tr>';
    }

    function renderSharedSpecialties(rows) {
      const maxDepartments = Math.max(1, ...rows.map((row) => row.competitor_departments));
      els.sharedSpecialtyBody.innerHTML = rows.map((row) => {
        return '<tr>'
          + '<td><strong>' + escapeHtml(row.specialty) + '</strong><div class="muted">' + escapeHtml(row.zip_count) + ' shared ZIPs | AH depts ' + escapeHtml(row.ah_departments) + '</div></td>'
          + '<td>' + escapeHtml(row.shared_rows) + '</td>'
          + '<td>' + escapeHtml(row.oh_zip_count) + '</td>'
          + '<td>' + escapeHtml(row.hca_zip_count) + '</td>'
          + '<td class="bar-cell">' + scoreBar(row.competitor_departments, maxDepartments) + '<div class="muted">' + escapeHtml(row.competitor_departments) + '</div></td>'
          + '</tr>';
      }).join("") || '<tr><td colspan="5">No shared specialties in this lens.</td></tr>';
    }

    function departmentBlock(title, departments, status) {
      if (!departments.length && !status) {
        return '<div><h2>' + escapeHtml(title) + '</h2><div class="muted">No department listed.</div></div>';
      }
      return '<div><h2>' + escapeHtml(title) + '</h2>'
        + (status ? '<div class="muted">' + escapeHtml(status) + '</div>' : '')
        + '<ul class="detail-list">'
        + departments.slice(0, 8).map((department) => '<li>' + escapeHtml(department) + '</li>').join("")
        + (departments.length > 8 ? '<li>' + escapeHtml(departments.length - 8) + ' more</li>' : '')
        + '</ul></div>';
    }

    function scoreBar(value, maxValue) {
      const width = Math.max(4, Math.round((value / maxValue) * 100));
      return '<div class="scorebar"><span style="width:' + width + '%"></span></div>';
    }

    function priorityPill(priority) {
      return '<span class="priority ' + escapeAttr(priority) + '">' + escapeHtml(priorityLabel(priority)) + '</span>';
    }

    function priorityLabel(priority) {
      const labels = {
        high: "High signal",
        medium: "Medium signal",
        watch: "Watch list",
        low: "Low signal"
      };
      return labels[priority] || priority;
    }

    function systemChip(system) {
      return '<span class="system-chip">' + escapeHtml(system) + '</span>';
    }

    function opportunityKey(row) {
      return [row.location_zip, row.specialty].join("::");
    }

    function shortRegionName(name) {
      return name.split("/")[0].trim();
    }

    function summaryRow(row) {
      const selected = row.specialty === state.selectedSpecialty ? " selected" : "";
      return \`<tr class="\${selected}">
        <td>
          <button class="specialty-button" type="button" data-specialty="\${escapeAttr(row.specialty)}">\${escapeHtml(row.specialty)}</button>
          <div class="muted">\${escapeHtml(row.market)} | real online slot capture</div>
        </td>
        <td>\${badge(row.access_position)}</td>
        <td>\${slotMixBars(row)}</td>
        <td>\${escapeHtml(displaySlotDate(row.ah_third_slot))}</td>
        <td>\${escapeHtml(displaySlotDate(row.oh_third_slot))}</td>
        <td>\${escapeHtml(row.readout)}</td>
      </tr>\`;
    }

    function slotCard(slot) {
      return \`<article class="provider-card">
        <strong>\${escapeHtml(slotLabel(slot))}</strong>
        <div class="muted">\${escapeHtml(slot.providerName || "Unknown provider")}</div>
        <div class="muted">\${escapeHtml([slot.locationName, slot.city, slot.zip].filter(Boolean).join(" | "))}</div>
      </article>\`;
    }

    function detailStat(label, value) {
      return \`<div class="detail-stat"><span>\${escapeHtml(label)}</span><strong>\${escapeHtml(value)}</strong></div>\`;
    }

    function badge(status) {
      return \`<span class="badge \${escapeAttr(status)}">\${escapeHtml(statusLabels[status] || status)}</span>\`;
    }

    function slotMixBars(row) {
      const maxSlots = Math.max(1, Number(row.ah_slot_count) || 0, Number(row.oh_slot_count) || 0);
      return \`<div class="bars slot-mix" aria-label="AH \${escapeAttr(formatNumber(row.ah_slot_count))} slots, OH \${escapeAttr(formatNumber(row.oh_slot_count))} slots">
        \${barRow("AH", row.ah_slot_count, maxSlots, "ours-bar")}
        \${barRow("OH", row.oh_slot_count, maxSlots, "competitor-bar")}
      </div>\`;
    }

    function barRow(label, value, maxDays, className) {
      const numericValue = Number(value) || 0;
      const width = numericValue === 0 ? 0 : Math.max(4, Math.round((numericValue / maxDays) * 100));
      return \`<div class="bar-row"><span>\${escapeHtml(label)} \${escapeHtml(formatNumber(numericValue))}</span><div class="bar-track"><div class="bar-fill \${className}" style="width:\${width}%"></div></div></div>\`;
    }

    function providersFor(specialty) {
      return payload.records
        .filter((record) => record.specialty === specialty)
        .sort((left, right) => {
          const leftDate = (left.appointmentDates || [])[0] || "";
          const rightDate = (right.appointmentDates || [])[0] || "";
          return leftDate.localeCompare(rightDate) || String(left.providerName).localeCompare(String(right.providerName));
        });
    }

    function maxAccessDays() {
      const days = payload.summary.flatMap((row) => [
        daysUntil(row.competitor_third_next_available_date),
        daysUntil(row.our_third_next_available_date)
      ]).filter((value) => value != null);
      return Math.max(1, ...days);
    }

    function daysUntil(value) {
      if (!value) {
        return null;
      }
      const date = new Date(value + "T00:00:00Z");
      return Math.max(0, Math.round((date - generatedDay) / 86400000));
    }

    function compareDate(left, right) {
      if (!left && !right) {
        return 0;
      }
      if (!left) {
        return 1;
      }
      if (!right) {
        return -1;
      }
      return left.localeCompare(right);
    }

    function displayDate(value) {
      if (!value) {
        return "n/a";
      }
      return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
        .format(new Date(value + "T00:00:00Z"));
    }

    function displaySlotDate(slot) {
      if (!slot) {
        return "n/a";
      }
      const time = slotTimestamp(slot);
      if (Number.isFinite(time)) {
        return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
          .format(new Date(time));
      }
      return slot.dateString || "n/a";
    }

    function slotLabel(slot) {
      return [displaySlotDate(slot), slot?.timeString].filter(Boolean).join(" ");
    }

    function compareSlotTime(left, right) {
      const leftTime = slotTimestamp(left);
      const rightTime = slotTimestamp(right);
      if (!Number.isFinite(leftTime) && !Number.isFinite(rightTime)) {
        return 0;
      }
      if (!Number.isFinite(leftTime)) {
        return 1;
      }
      if (!Number.isFinite(rightTime)) {
        return -1;
      }
      return leftTime - rightTime;
    }

    function slotDateDeltaDays(leftSlot, rightSlot) {
      const leftTime = slotDayTimestamp(leftSlot);
      const rightTime = slotDayTimestamp(rightSlot);
      if (!Number.isFinite(leftTime) || !Number.isFinite(rightTime)) {
        return null;
      }
      return Math.round((leftTime - rightTime) / 86400000);
    }

    function slotDayTimestamp(slot) {
      const time = slotTimestamp(slot);
      if (!Number.isFinite(time)) {
        return Number.NaN;
      }
      const date = new Date(time);
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    }

    function slotTimestamp(slot) {
      if (!slot) {
        return Number.NaN;
      }
      const utc = String(slot.appointmentDateTimeUtc || "").trim();
      const utcTime = Date.parse(utc);
      if (Number.isFinite(utcTime)) {
        return utcTime;
      }
      const dateString = String(slot.dateString || "").trim();
      const dateOnlyTime = Date.parse(dateString);
      if (!Number.isFinite(dateOnlyTime)) {
        return Number.NaN;
      }
      const minutes = parseTimeMinutes(slot.timeString);
      const date = new Date(dateOnlyTime);
      return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, minutes);
    }

    function parseTimeMinutes(value) {
      const match = String(value || "").trim().match(/^(\\d{1,2})(?::(\\d{2}))?\\s*(AM|PM)?$/i);
      if (!match) {
        return 0;
      }
      let hours = Number(match[1]);
      const minutes = Number(match[2] || 0);
      const meridian = String(match[3] || "").toUpperCase();
      if (meridian === "PM" && hours < 12) {
        hours += 12;
      }
      if (meridian === "AM" && hours === 12) {
        hours = 0;
      }
      return (hours * 60) + minutes;
    }

    function formatDelta(value) {
      if (value == null) {
        return "n/a";
      }
      if (value > 0) {
        return "+" + value + " days";
      }
      if (value < 0) {
        return value + " days";
      }
      return "same day";
    }

    function deltaClass(value) {
      if (value == null) {
        return "";
      }
      if (value <= -4) {
        return "bad";
      }
      if (value >= 4) {
        return "good";
      }
      return "";
    }

    function formatNumber(value) {
      return new Intl.NumberFormat("en-US").format(Number(value) || 0);
    }

    function formatShare(part, total) {
      if (!total) {
        return "No comparable public slots";
      }
      return Math.round((part / total) * 100) + "% of comparable slot supply";
    }

    function formatSupplyGap(value) {
      if (!value) {
        return "Even";
      }
      return (value > 0 ? "OH +" : "AH +") + formatNumber(Math.abs(value));
    }

    function formatSupplyGapNote(adventCount, orlandoCount) {
      if (!adventCount && !orlandoCount) {
        return "No comparable public slots";
      }
      if (adventCount === orlandoCount) {
        return "Same captured public slot supply";
      }
      const leader = orlandoCount > adventCount ? "OH" : "AH";
      const follower = orlandoCount > adventCount ? "AH" : "OH";
      const smaller = Math.max(1, Math.min(adventCount, orlandoCount));
      const ratio = (Math.max(adventCount, orlandoCount) / smaller).toFixed(1);
      return leader + " has " + ratio + "x " + follower + " public slot supply";
    }

    function formatSupplyConclusion(adventCount, orlandoCount) {
      if (!adventCount && !orlandoCount) {
        return "Conclusion: no comparable public slots were captured, so there is no access-supply readout for this lens.";
      }
      if (adventCount === orlandoCount) {
        return "Conclusion: AH and OH show the same captured public slot supply in this lens.";
      }
      const leader = orlandoCount > adventCount ? "OH" : "AH";
      const follower = orlandoCount > adventCount ? "AH" : "OH";
      const gap = Math.abs(orlandoCount - adventCount);
      const smaller = Math.max(1, Math.min(adventCount, orlandoCount));
      const ratio = (Math.max(adventCount, orlandoCount) / smaller).toFixed(1);
      return "Conclusion: " + leader + " exposes " + formatNumber(gap) + " more public slots, about " + ratio + "x " + follower + " supply.";
    }

    function setText(element, value) {
      if (element) {
        element.textContent = value;
      }
    }

    function setMetricConclusion(element, value) {
      if (element) {
        element.setAttribute("data-conclusion", value);
        element.setAttribute("aria-label", value);
      }
    }

    function countBy(rows, getKey) {
      const counts = new Map();
      for (const row of rows) {
        const key = getKey(row);
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      return counts;
    }

    function uniqueValues(rows, getValue) {
      return [...new Set(rows.map(getValue).filter(Boolean))];
    }

    function normalizedSystem(row) {
      const system = row.displaySystem || row.sourceSystem || row.system || "";
      if (String(system).includes("Orlando Health") || system === "FHV") {
        return "Orlando Health";
      }
      return system;
    }

    function escapeHtml(value) {
      return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
    }

    function escapeAttr(value) {
      return escapeHtml(value).replaceAll("\`", "&#96;");
    }

    render();
  </script>
</body>
</html>`;
}

function metric(label, id, note = null) {
  const noteMarkup = note == null ? "" : `<small id="${id}-note">${escapeHtml(note)}</small>`;
  return `<div class="metric" id="${id}-card" tabindex="0"><span>${escapeHtml(label)}</span><strong id="${id}">0</strong>${noteMarkup}</div>`;
}

function sourceConfidenceStrip() {
  return `<div class="source-strip" aria-label="Source confidence">
    <div class="source-card">
      <span class="source-score"></span>
      <div>
        <strong>Real appointment times</strong>
        <small>Highest-confidence access signal: dated public slots; expanded views cap at the shared comparison horizon shown on the page.</small>
      </div>
    </div>
    <div class="source-card">
      <span class="source-score medium"></span>
      <div>
        <strong>Local footprint evidence</strong>
        <small>Directional market signal: ZIP + specialty rows where a system has a listed location or department.</small>
      </div>
    </div>
    <div class="source-card">
      <span class="source-score watch"></span>
      <div>
        <strong>HCA booking signal</strong>
        <small>Catalog and provider-calendar presence only; not used as appointment availability until real slot times exist.</small>
      </div>
    </div>
  </div>`;
}

function stackedLegend() {
  return `<div class="mini-legend" aria-label="Competitor mix legend">
    <span><i class="legend-dot oh"></i>OH only</span>
    <span><i class="legend-dot hca"></i>HCA only</span>
    <span><i class="legend-dot ah"></i>OH + HCA</span>
  </div>`;
}

function slimPublicAccessPayload(publicAccessData) {
  if (!publicAccessData) {
    return null;
  }
  const comparisonRows = publicAccessData.expandedComparisonRecords
    ?? publicAccessData.fairComparisonRecords
    ?? publicAccessData.dashboardComparisonSlots
    ?? [];

  return {
    dashboardScope: publicAccessData.dashboardScope,
    orlandoMasterFile: publicAccessData.orlandoMasterFile,
    expandedMasterFile: publicAccessData.expandedMasterFile,
    floridaCurrentMasterFile: publicAccessData.floridaCurrentMasterFile,
    floridaCurrentComparisonFile: publicAccessData.floridaCurrentComparisonFile,
    floridaCurrentMapFootprintFile: publicAccessData.floridaCurrentMapFootprintFile,
    comparisonHorizonDays: publicAccessData.comparisonHorizonDays,
    expandedComparisonFile: publicAccessData.expandedComparisonFile,
    ohExpandedScheduleSummaryFile: publicAccessData.ohExpandedScheduleSummaryFile,
    ohExpandedScheduleSummaryRows: publicAccessData.ohExpandedScheduleSummaryRows ?? [],
    captureIssueRows: captureIssueRows(publicAccessData),
    fairComparisonRecords: comparisonRows.map(slimAppointmentSlot),
    mapFootprintRecords: (publicAccessData.mapFootprintRecords ?? []).map(slimMapFootprintRecord)
  };
}

function captureIssueRows(publicAccessData) {
  return [
    ...(publicAccessData.ahExpandedSlotRuns ?? []),
    ...(publicAccessData.ohExpandedSlotRuns ?? [])
  ]
    .filter((row) => String(row.status ?? "") !== "slots_captured")
    .map((row) => ({
      system: row.system,
      specialty: row.specialty,
      appointmentType: row.appointmentType,
      status: row.status,
      stopMessage: row.stopMessage,
      sourceDirectory: row.expandedSourceDirectory
    }));
}

function slimMapFootprintRecord(row) {
  return {
    displaySystem: row.displaySystem,
    specialty: row.specialty,
    zip: row.zip,
    city: row.city,
    state: row.state,
    dataRole: row.dataRole,
    hasActualAppointmentTime: row.hasActualAppointmentTime,
    appointmentComparisonEligible: row.appointmentComparisonEligible,
    calendarOnWebsite: row.calendarOnWebsite,
    rowCount: row.rowCount,
    providerCount: row.providerCount,
    locationCount: row.locationCount,
    earliestDaysAhead: row.earliestDaysAhead
  };
}

function slimAppointmentSlot(row) {
  return {
    displaySystem: row.displaySystem,
    sourceSystem: row.sourceSystem,
    system: row.system,
    specialty: row.specialty,
    providerName: row.providerName,
    providerPublicId: row.providerPublicId,
    providerIdentifier: row.providerIdentifier,
    providerNpi: row.providerNpi,
    providerCredentials: row.providerCredentials,
    locationName: row.locationName,
    city: row.city,
    state: row.state,
    zip: row.zip,
    dateString: row.dateString,
    timeString: row.timeString,
    timeZone: row.timeZone,
    daysAhead: row.daysAhead,
    appointmentType: row.appointmentType,
    reasonForVisit: row.reasonForVisit,
    appointmentDateTimeUtc: row.appointmentDateTimeUtc,
    flowId: row.flowId
  };
}

function renderLiveInventory(liveCompetitorData) {
  const records = liveCompetitorData?.records ?? [];
  const physicianRecords = liveCompetitorData?.physicians ?? [];
  const displayRecords = physicianRecords.length > 0 ? physicianRecords : records;
  const summary = liveCompetitorData?.summary ?? [];
  const isPublicScheduling = liveCompetitorData?.kind === "epic_open_scheduling_inventory";
  const latestCapture = latestTimestamp([...summary, ...displayRecords].map((row) => row.scraped_at || row.scrapedAt));
  const title = isPublicScheduling ? "Public Scheduling Inventory" : "OH Provider Focus";
  const description = isPublicScheduling
    ? "Real public Epic OpenScheduling inventory for AdventHealth and Orlando Health: specialties, providers, departments, reason-for-visit counts, and provider-department pairs. Slot dates are not requested in this pass."
    : "Saved Orlando Health physician-finder provider and location inventory. This is not the expanded appointment comparison; use Appointment Access for current slot timing.";
  const sourceSystems = new Set([
    ...summary.map((row) => row.system || row.competitor).filter(Boolean),
    ...displayRecords.map((record) => record.system || record.competitor).filter(Boolean)
  ]);
  const totalPublicResults = summary.reduce((sum, row) =>
    sum + Number(row.public_provider_count ?? row.public_result_count ?? 0), 0);
  const locations = new Set(records.map((record) => record.locationName).filter(Boolean)).size;
  const onlineRows = displayRecords.filter((record) =>
    record.onlineScheduling || record.canRequest || record.canLoginToSchedule || record.canScheduleTelemedicine
  ).length;
  const specialtyCount = new Set(summary.map((row) =>
    `${row.system || row.competitor || ""}::${row.query_specialty || row.querySpecialty || ""}`
  )).size;

  return `<section class="intelligence" data-page="live" hidden>
    <div class="section-head">
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(description)}</p>
      </div>
      <span class="data-pill" style="color: var(--ink); border-color: var(--line); background: var(--soft-2);">${liveCompetitorData ? "Saved OH inventory" : "No OH inventory loaded"}</span>
    </div>
    ${isPublicScheduling ? "" : `<div class="access-note">
      <strong>Source note</strong>
      Uses output/live-orlando-health-providers.json from the Orlando Health physician-finder API${latestCapture ? `, captured ${escapeHtml(formatCaptureDate(latestCapture))}` : ""}. It is useful for OH provider/location footprint, not appointment availability.
    </div>`}
    <div class="market-metrics" aria-label="Live scrape metrics">
      <div class="metric"><span>Captured OH Rows</span><strong>${escapeHtml(displayRecords.length)}</strong></div>
      <div class="metric"><span>Public OH Results</span><strong>${escapeHtml(totalPublicResults)}</strong></div>
      <div class="metric"><span>Queried Specialties</span><strong>${escapeHtml(specialtyCount)}</strong></div>
      <div class="metric"><span>Locations</span><strong>${escapeHtml(locations)}</strong></div>
      <div class="metric"><span>Source Systems</span><strong>${escapeHtml(sourceSystems.size)}</strong></div>
    </div>
    <div class="market-grid">
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>Specialty Capture Summary</h2>
          <span class="result-count">${escapeHtml(summary.length)} specialties</span>
        </div>
        <div class="table-wrap">
          <table class="compact-table">
            <thead>
              <tr>
                <th>System</th>
                <th>Specialty</th>
                <th>Providers</th>
                <th>Departments</th>
                <th>Locations</th>
                <th>RFVs</th>
                <th>Slot Dates</th>
              </tr>
            </thead>
            <tbody>
              ${summary.map((row) => `<tr>
                <td>${escapeHtml(row.system || row.competitor || "Unknown")}</td>
                <td><strong>${escapeHtml(row.query_specialty || row.querySpecialty)}</strong></td>
                <td>${escapeHtml(row.public_provider_count ?? row.public_result_count ?? "")}</td>
                <td>${escapeHtml(row.public_department_count ?? row.captured_provider_rows ?? "")}</td>
                <td>${escapeHtml(row.public_location_group_count ?? row.captured_location_count ?? "")}</td>
                <td>${escapeHtml(row.reason_for_visit_count ?? "")}</td>
                <td>${escapeHtml(row.slot_date_status)}</td>
              </tr>`).join("") || `<tr><td colspan="7">Run npm run scrape:public-scheduling to load real public scheduling data.</td></tr>`}
            </tbody>
          </table>
        </div>
      </article>
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>Captured Physicians</h2>
          <span class="result-count">${escapeHtml(Math.min(displayRecords.length, 120))} shown</span>
        </div>
        <div class="table-wrap">
          <table class="compact-table">
            <thead>
              <tr>
                <th>System</th>
                <th>Provider</th>
                <th>Specialty</th>
                <th>Location</th>
                <th>Address</th>
                <th>Public Status</th>
              </tr>
            </thead>
            <tbody>
              ${displayRecords.slice(0, 120).map((record) => `<tr>
                <td>${escapeHtml(record.system || record.competitor || "Unknown")}</td>
                <td><strong>${escapeHtml(record.providerName)}</strong><div class="muted">${escapeHtml(record.npi || record.providerCredentials || "")}</div></td>
                <td>${escapeHtml(record.specialty)}</td>
                <td>${escapeHtml(record.locationName || record.departments)}<div class="muted">${escapeHtml(record.phone || record.phoneNumbers || (record.distanceMiles ? `${record.distanceMiles} mi` : ""))}</div></td>
                <td>${escapeHtml(record.address || record.zips || record.zip || "")}</td>
                <td>${escapeHtml(record.slotDateStatus || (record.onlineScheduling ? "online_scheduling" : "inventory"))}<div class="muted">${escapeHtml(record.visitTypes || record.rating || "")}</div></td>
              </tr>`).join("") || `<tr><td colspan="6">No live provider records loaded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  </section>`;
}

function renderNetworkSpecialtyCoverage(publicAccessData) {
  const coverageRows = publicAccessData?.specialtyCoverageMasterRecords ?? [];
  if (coverageRows.length === 0) {
    return "";
  }

  const summaryRows = publicAccessData?.specialtyCoverageSummaryRows ?? [];
  const matrixRows = specialtyCoverageMatrixRows(coverageRows).slice(0, 120);
  const hcaCatalogRows = coverageRows.filter((row) => row.coverageSource === "hca_florida_specialties_catalog");
  const ahOhSlotRows = coverageRows.filter((row) => row.coverageSource === "public_appointment_slot_capture");
  const hcaProviderRows = coverageRows.filter((row) => row.coverageSource === "provider_calendar_signal_capture");

  return `<div class="market-grid">
    <article class="analysis-panel">
      <div class="panel-head">
        <h2>Network Specialty Coverage</h2>
        <span class="result-count">${escapeHtml(matrixRows.length)} specialties shown</span>
      </div>
      <div class="access-note">
        <strong>Coverage source note</strong>
        HCA specialties from the public specialties catalog are service-line presence only. AH and Orlando Health coverage comes from captured public slot rows; HCA provider rows remain booking-signal inventory.
      </div>
      <div class="table-wrap">
        <table class="compact-table">
          <thead>
            <tr>
              <th>Specialty</th>
              <th>AdventHealth</th>
              <th>Orlando Health</th>
              <th>HCA Florida</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            ${matrixRows.map((row) => `<tr>
              <td><strong>${escapeHtml(row.specialty)}</strong></td>
              <td>${coverageMark(row.adventHealth)}</td>
              <td>${coverageMark(row.orlandoHealth)}</td>
              <td>${coverageMark(row.hcaFlorida)}</td>
              <td>${escapeHtml(row.sources.join(" | "))}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </article>
    <article class="analysis-panel">
      <div class="panel-head">
        <h2>Coverage Master Inputs</h2>
        <span class="result-count">${escapeHtml(coverageRows.length)} rows</span>
      </div>
      <div class="detail-body">
        <div class="detail-grid">
          <div class="detail-stat">
            <span>AH/OH slot specialties</span>
            <strong>${escapeHtml(ahOhSlotRows.length)}</strong>
          </div>
          <div class="detail-stat">
            <span>HCA provider signals</span>
            <strong>${escapeHtml(hcaProviderRows.length)}</strong>
          </div>
          <div class="detail-stat">
            <span>HCA catalog rows</span>
            <strong>${escapeHtml(hcaCatalogRows.length)}</strong>
          </div>
          <div class="detail-stat">
            <span>Summary rows</span>
            <strong>${escapeHtml(summaryRows.length)}</strong>
          </div>
        </div>
        <p class="muted">${escapeHtml(publicAccessData?.specialtyCoverageMasterFile ?? "output/orlando-network-specialty-coverage-master.csv")}</p>
      </div>
    </article>
  </div>`;
}

function specialtyCoverageMatrixRows(coverageRows) {
  const groups = new Map();
  for (const row of coverageRows) {
    const specialty = String(row.specialty ?? "").trim();
    if (!specialty) {
      continue;
    }
    if (!groups.has(specialty)) {
      groups.set(specialty, {
        specialty,
        adventHealth: false,
        orlandoHealth: false,
        hcaFlorida: false,
        sources: new Set()
      });
    }
    const group = groups.get(specialty);
    const system = String(row.system || row.displaySystem || "");
    if (system === "AdventHealth") {
      group.adventHealth = true;
    }
    if (system.includes("Orlando Health")) {
      group.orlandoHealth = true;
    }
    if (system.includes("HCA")) {
      group.hcaFlorida = true;
    }
    group.sources.add(sourceLabel(row.coverageSource));
  }

  return [...groups.values()]
    .map((row) => ({
      ...row,
      sources: [...row.sources].sort()
    }))
    .sort((left, right) =>
      Number(right.adventHealth) + Number(right.orlandoHealth) + Number(right.hcaFlorida)
      - (Number(left.adventHealth) + Number(left.orlandoHealth) + Number(left.hcaFlorida))
      || left.specialty.localeCompare(right.specialty)
    );
}

function coverageMark(value) {
  return `<span class="status-dot ${value ? "yes" : "no"}">${value ? "Yes" : "No"}</span>`;
}

function sourceLabel(value) {
  if (value === "public_appointment_slot_capture") {
    return "slot";
  }
  if (value === "provider_calendar_signal_capture") {
    return "provider signal";
  }
  if (value === "hca_florida_specialties_catalog") {
    return "HCA catalog";
  }
  return value || "unknown";
}

function renderPublicAccess(publicAccessData) {
  const slotRuns = publicAccessData?.dashboardSlotRuns ?? publicAccessData?.slotRuns ?? [];
  const slots = publicAccessData?.dashboardSlots ?? publicAccessData?.slots ?? [];
  const hcaSummary = publicAccessData?.hcaSummary?.[0] ?? {};
  const hcaRecords = publicAccessData?.dashboardHcaRecords ?? publicAccessData?.hcaRecords ?? [];
  const integratedRecords = publicAccessData?.dashboardIntegratedRecords
    ?? publicAccessData?.orlandoMasterRecords
    ?? publicAccessData?.integratedRecords
    ?? [];
  const expandedMasterRecords = publicAccessData?.expandedMasterRecords ?? integratedRecords;
  const dashboardScope = publicAccessData?.dashboardScope ?? "all loaded public records";
  const masterFile = publicAccessData?.orlandoMasterFile ?? "output/orlando-master-provider-access.csv";
  const expandedMasterFile = publicAccessData?.expandedMasterFile ?? "output/orlando-master-provider-access-expanded.csv";
  const comparisonHorizonDays = publicAccessData?.comparisonHorizonDays ?? EXPANDED_COMPARISON_DAYS;
  const ohExpandedSummaryRows = publicAccessData?.ohExpandedScheduleSummaryRows ?? [];
  const ohExpandedActiveRows = ohExpandedSummaryRows.filter((row) => Number(row.slotCount) > 0);
  const isFloridaScope = String(dashboardScope).toLowerCase().includes("florida");
  const ohSummaryScope = isFloridaScope ? "all captured Florida ZIPs" : "Orlando-market ZIP prefixes";
  const actualSlots = slots.filter((row) => row.dateString && row.timeString);
  const appointmentComparisonSlots = publicAccessData?.expandedComparisonRecords
    ?? publicAccessData?.dashboardComparisonSlots
    ?? actualSlots.filter(isFairComparisonRecord);
  const comparisonSlotRuns = publicAccessData?.dashboardExpandedComparisonSlotRuns
    ?? publicAccessData?.dashboardComparisonSlotRuns
    ?? slotRuns.filter((row) => row.system === "AdventHealth" || row.system === "Orlando Health");
  const adventSlots = appointmentComparisonSlots.filter((row) => normalizedPublicSystem(row) === "AdventHealth");
  const orlandoSlots = appointmentComparisonSlots.filter((row) => normalizedPublicSystem(row) === "Orlando Health");
  const fmcSlots = integratedRecords.filter((row) => row.displaySystem === "Florida Medical Clinic Orlando Health" && truthy(row.hasActualAppointmentTime));
  const hcaCalendarRows = hcaRecords.filter((row) => truthy(row.calendarOnWebsite));
  const hcaPhoneOnlyRows = hcaRecords.filter((row) => !truthy(row.calendarOnWebsite));
  const hcaProviderCount = unique(hcaRecords.map((row) => row.providerNpi)).length || Number(hcaSummary.capturedProviderCount) || 0;
  const hcaCalendarProviderCount = unique(hcaCalendarRows.map((row) => row.providerNpi)).length
    || Number(hcaSummary.providerCountWithCalendarOnWebsite) || 0;
  const hcaPhoneOnlyProviderCount = Math.max(0, hcaProviderCount - hcaCalendarProviderCount);
  const earliestSlots = [...appointmentComparisonSlots]
    .sort(comparePublicSlots)
    .slice(0, 80);
  const hcaRowsForReview = [...hcaRecords]
    .sort((left, right) =>
      Number(truthy(left.calendarOnWebsite)) - Number(truthy(right.calendarOnWebsite))
      || String(left.providerLastName).localeCompare(String(right.providerLastName))
    )
    .slice(0, 120);
  const integratedRowsForReview = [...integratedRecords]
    .sort(compareIntegratedAccessRows)
    .slice(0, 120);
  const flowRows = [
    ...comparisonSlotRuns.map((row) => ({
      system: row.system,
      flow: publicFlowLabel(row.flowId),
      status: row.status,
      specialty: row.specialty,
      countLabel: `${formatNumber(row.slotCount)} slots`,
      providerLabel: `${formatNumber(row.providerCount)} providers`,
      earliest: row.earliestDate ? `${row.earliestDate} ${row.earliestTime || ""} ${row.earliestTimeZone || ""}`.trim() : "",
      note: row.stopMessage || publicFlowNote(row)
    }))
  ].filter(Boolean);

  return `<section class="intelligence" data-page="public" hidden>
    <div class="section-head">
      <div>
        <h2>Source Data Audit</h2>
        <p>Current statewide provider-access files. The timestamped current master combines fresh AH public slots, expanded OH MyChart public slots, and HCA provider/location booking-signal inventory.</p>
      </div>
      <span class="data-pill">${publicAccessData ? "Current master loaded" : "No review data loaded"}</span>
    </div>
    <div class="access-note">
      <strong>HCA appointment-time note</strong>
      HCA Florida does not have public appointment times available in this dataset. The dashboard is filtered to ${escapeHtml(dashboardScope)} and uses ${escapeHtml(expandedMasterFile)} for current appointment and map views, with ${escapeHtml(masterFile)} preserved as the older Orlando base master. HCA rows show phone numbers plus whether the public site exposes a calendar or external online-scheduling path.
    </div>
    <div class="market-metrics" aria-label="Public access metrics">
      <div class="metric"><span>Older Orlando Base Rows</span><strong>${escapeHtml(integratedRecords.length || actualSlots.length + hcaRecords.length)}</strong></div>
      <div class="metric"><span>Current Florida Master Rows</span><strong>${escapeHtml(expandedMasterRecords.length)}</strong></div>
      <div class="metric"><span>AH/OH Current Slot Rows</span><strong>${escapeHtml(appointmentComparisonSlots.length)}</strong><small>up to ${escapeHtml(comparisonHorizonDays)} days where captured</small></div>
      <div class="metric"><span>AH Slot Providers</span><strong>${escapeHtml(unique(adventSlots.map(providerKey)).length)}</strong></div>
      <div class="metric"><span>OH Slot Providers</span><strong>${escapeHtml(unique(orlandoSlots.map(providerKey)).length)}</strong></div>
      <div class="metric"><span>FMC/OH Slot Rows</span><strong>${escapeHtml(fmcSlots.length)}</strong></div>
      <div class="metric"><span>HCA Providers</span><strong>${escapeHtml(hcaProviderCount)}</strong></div>
      <div class="metric"><span>HCA Phone Only</span><strong>${escapeHtml(hcaPhoneOnlyProviderCount)}</strong></div>
    </div>
    <article class="analysis-panel">
      <div class="panel-head">
        <h2>OH Expanded MyChart Schedule Horizon</h2>
        <span class="result-count">${escapeHtml(ohExpandedActiveRows.length)} specialties with slots</span>
      </div>
      <div class="access-note">
        <strong>How to read this</strong>
        This is OH-only public MyChart schedule depth from the new scrape folders, filtered to ${escapeHtml(ohSummaryScope)}. It helps show how far OH schedules are visible online; it is not an AH gap by itself unless AH is compared over the same horizon.
      </div>
      <div class="table-wrap">
        <table class="compact-table">
          <thead>
            <tr>
              <th>Specialty</th>
              <th>Status</th>
              <th>Slots</th>
              <th>Providers</th>
              <th>Locations</th>
              <th>Earliest</th>
              <th>Max Days Out</th>
            </tr>
          </thead>
          <tbody>
            ${ohExpandedSummaryRows.map((row) => `<tr>
              <td><strong>${escapeHtml(row.specialty)}</strong></td>
              <td>${escapeHtml(row.status)}<div class="muted">${escapeHtml(row.dashboardUse)}</div></td>
              <td>${escapeHtml(formatNumber(row.slotCount))}</td>
              <td>${escapeHtml(formatNumber(row.providerCount))}</td>
              <td>${escapeHtml(formatNumber(row.locationCount))}</td>
              <td>${escapeHtml([row.earliestDate, row.earliestTime].filter(Boolean).join(" ") || "n/a")}</td>
              <td><strong>${escapeHtml(row.maxDaysAhead || "n/a")}</strong></td>
            </tr>`).join("") || `<tr><td colspan="7">No OH expanded schedule summary loaded.</td></tr>`}
          </tbody>
        </table>
      </div>
    </article>
    <article class="analysis-panel">
      <div class="panel-head">
        <h2>Unified Dashboard Feed</h2>
        <span class="result-count">${escapeHtml(integratedRowsForReview.length)} shown</span>
      </div>
      <div class="table-wrap">
        <table class="compact-table">
          <thead>
            <tr>
              <th>System</th>
              <th>Type</th>
              <th>Provider</th>
              <th>Specialty</th>
              <th>Location / ZIP</th>
              <th>Access Signal</th>
            </tr>
          </thead>
          <tbody>
            ${integratedRowsForReview.map((row) => `<tr>
              <td><strong>${escapeHtml(row.displaySystem || row.sourceSystem)}</strong><div class="muted">${escapeHtml(row.market)}</div></td>
              <td>${escapeHtml(row.recordType)}<div class="muted">${escapeHtml(row.scope)}</div></td>
              <td>${escapeHtml(row.providerName)}<div class="muted">${escapeHtml(row.providerCredentials)}</div></td>
              <td>${escapeHtml(row.specialty)}<div class="muted">${escapeHtml(row.appointmentType)}</div></td>
              <td>${escapeHtml(row.locationName)}<div class="muted">${escapeHtml([row.city, row.state, row.zip].filter(Boolean).join(" "))}</div></td>
              <td>${accessRecordBadge(row)}<div class="muted">${escapeHtml(accessRecordTiming(row))}</div></td>
            </tr>`).join("") || `<tr><td colspan="6">No integrated public-access rows loaded.</td></tr>`}
          </tbody>
        </table>
      </div>
    </article>
    <div class="market-grid">
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>AH / Orlando Appointment Capture Outcomes</h2>
          <span class="result-count">${escapeHtml(flowRows.length)} flows</span>
        </div>
        <div class="table-wrap">
          <table class="compact-table">
            <thead>
              <tr>
                <th>System</th>
                <th>Flow</th>
                <th>Status</th>
                <th>Count</th>
                <th>Earliest</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              ${flowRows.map((row) => `<tr>
                <td><strong>${escapeHtml(row.system)}</strong></td>
                <td>${escapeHtml(row.flow)}<div class="muted">${escapeHtml(row.specialty)}</div></td>
                <td>${escapeHtml(row.status)}</td>
                <td>${escapeHtml(row.countLabel)}<div class="muted">${escapeHtml(row.providerLabel)}</div></td>
                <td>${escapeHtml(row.earliest || "n/a")}</td>
                <td>${escapeHtml(row.note)}</td>
              </tr>`).join("") || `<tr><td colspan="6">Run the public scrapes to load access outcomes.</td></tr>`}
            </tbody>
          </table>
        </div>
      </article>
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>HCA Signal Split</h2>
          <span class="result-count">${escapeHtml(hcaRecords.length)} location rows</span>
        </div>
        <div class="detail-body">
          <div class="detail-grid">
            <div class="detail-stat">
              <span>Calendar signal</span>
              <strong>${escapeHtml(hcaCalendarProviderCount)} providers</strong>
            </div>
            <div class="detail-stat">
              <span>Phone only</span>
              <strong>${escapeHtml(hcaPhoneOnlyProviderCount)} providers</strong>
            </div>
            <div class="detail-stat">
              <span>Calendar rows</span>
              <strong>${escapeHtml(hcaCalendarRows.length)}</strong>
            </div>
            <div class="detail-stat">
              <span>Phone rows</span>
              <strong>${escapeHtml(hcaPhoneOnlyRows.length)}</strong>
            </div>
          </div>
          <p class="muted">Use this as HCA coverage and contactability until a separate safe public calendar-time extraction is approved.</p>
        </div>
      </article>
    </div>
    <div class="market-grid">
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>AH vs Orlando Health Appointment Times</h2>
          <span class="result-count">${escapeHtml(earliestSlots.length)} shown</span>
        </div>
        <div class="table-wrap">
          <table class="compact-table">
            <thead>
              <tr>
                <th>System</th>
                <th>Provider</th>
                <th>Specialty / Flow</th>
                <th>Location</th>
                <th>ZIP</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              ${earliestSlots.map((row) => `<tr>
                <td><strong>${escapeHtml(row.system)}</strong></td>
                <td>${escapeHtml(row.providerName)}<div class="muted">${escapeHtml(row.providerCredentials)}</div></td>
                <td>${escapeHtml(row.specialty)}<div class="muted">${escapeHtml(publicFlowLabel(row.flowId))}</div></td>
                <td>${escapeHtml(row.locationName)}<div class="muted">${escapeHtml([row.city, row.state].filter(Boolean).join(", "))}</div></td>
                <td>${escapeHtml(row.zip)}</td>
                <td><strong>${escapeHtml(row.dateString)}</strong><div class="muted">${escapeHtml([row.timeString, row.timeZone].filter(Boolean).join(" "))}</div></td>
              </tr>`).join("") || `<tr><td colspan="6">No AH or Orlando Health appointment-time rows loaded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </article>
      <article class="analysis-panel">
        <div class="panel-head">
          <h2>HCA Phone &amp; Calendar Signal</h2>
          <span class="result-count">${escapeHtml(hcaRowsForReview.length)} shown</span>
        </div>
        <div class="table-wrap">
          <table class="compact-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Specialty</th>
                <th>Location</th>
                <th>ZIP</th>
                <th>Phone</th>
                <th>Calendar</th>
              </tr>
            </thead>
            <tbody>
              ${hcaRowsForReview.map((row) => `<tr>
                <td><strong>${escapeHtml(row.providerName)}</strong><div class="muted">${escapeHtml(row.providerCredentials)}</div></td>
                <td>${escapeHtml(row.primarySpecialty || row.providerSpecialties)}</td>
                <td>${escapeHtml(row.locationName)}<div class="muted">${escapeHtml([row.city, row.state].filter(Boolean).join(", "))}</div></td>
                <td>${escapeHtml(row.zip)}</td>
                <td>${escapeHtml(row.phone)}</td>
                <td>${calendarBadge(row)}<div class="muted">${escapeHtml(row.calendarType)}</div></td>
              </tr>`).join("") || `<tr><td colspan="6">No HCA rows loaded.</td></tr>`}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  </section>`;
}

function publicFlowLabel(flowId) {
  const labels = {
    "adventhealth-internal-medicine-new-patient-any-location": "AH Internal Medicine, New Patient, Any location",
    "orlando-health-cardiology-oh-new-patient-not-medicaid": "OH Cardiology, New Patient, Not Medicaid",
    "orlando-health-cardiology-oh-new-patient-medicaid": "OH Cardiology, New Patient, Medicaid",
    "orlando-health-cardiology-fmc-new-patient-not-medicaid": "FMC/OH Cardiology, New Patient, Not Medicaid",
    "orlando-health-cardiology-fmc-new-patient-medicaid": "FMC/OH Cardiology, New Patient, Medicaid",
    "hca-florida-orlando-new-patient-online-booking-a-z": "HCA Orlando, New Patient Online Booking, A-Z"
  };

  return labels[flowId] || String(flowId ?? "").replaceAll("-", " ");
}

function publicFlowNote(row) {
  if (row.status === "slots_captured") {
    return "Actual public appointment times captured.";
  }
  if (String(row.status).includes("stopped")) {
    return "Public workflow stopped before appointment slots.";
  }
  return "";
}

function comparePublicSlots(left, right) {
  const leftValue = left.displayDateTimeUtc || `${left.dateString || ""} ${left.timeString || ""}`;
  const rightValue = right.displayDateTimeUtc || `${right.dateString || ""} ${right.timeString || ""}`;
  return leftValue.localeCompare(rightValue)
    || String(left.system).localeCompare(String(right.system))
    || String(left.providerName).localeCompare(String(right.providerName));
}

function normalizedPublicSystem(row) {
  const system = String(row.displaySystem || row.sourceSystem || row.system || "");
  if (system.includes("Orlando Health") || system === "FHV") {
    return "Orlando Health";
  }
  return system;
}

function providerKey(row) {
  return row.providerPublicId || row.providerIdentifier || row.providerNpi || row.providerName;
}

function compareIntegratedAccessRows(left, right) {
  const leftHasTime = truthy(left.hasActualAppointmentTime);
  const rightHasTime = truthy(right.hasActualAppointmentTime);
  const leftTime = left.appointmentDateTimeUtc || "9999";
  const rightTime = right.appointmentDateTimeUtc || "9999";
  return Number(rightHasTime) - Number(leftHasTime)
    || leftTime.localeCompare(rightTime)
    || String(left.displaySystem || left.sourceSystem).localeCompare(String(right.displaySystem || right.sourceSystem))
    || String(left.providerName).localeCompare(String(right.providerName));
}

function calendarBadge(row) {
  const hasCalendar = truthy(row.calendarOnWebsite);
  return `<span class="status-dot ${hasCalendar ? "yes" : "no"}">${hasCalendar ? "Calendar" : "Phone only"}</span>`;
}

function accessRecordBadge(row) {
  if (truthy(row.hasActualAppointmentTime)) {
    return `<span class="status-dot yes">Actual time</span>`;
  }
  if (truthy(row.calendarOnWebsite)) {
    return `<span class="status-dot yes">Calendar signal</span>`;
  }
  return `<span class="status-dot no">Phone only</span>`;
}

function accessRecordTiming(row) {
  if (truthy(row.hasActualAppointmentTime)) {
    return [row.dateString, row.timeString, row.timeZone].filter(Boolean).join(" ");
  }
  return row.publicAccessStatus || row.calendarType || "";
}

function truthy(value) {
  return value === true || String(value).toLowerCase() === "true";
}

function unique(values) {
  return [...new Set(values.filter((value) => value !== "" && value != null))];
}

function latestTimestamp(values) {
  const timestamps = values
    .map((value) => {
      const time = Date.parse(value);
      return Number.isFinite(time) ? time : null;
    })
    .filter((value) => value != null);
  return timestamps.length ? Math.max(...timestamps) : null;
}

function formatCaptureDate(timestamp) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(timestamp));
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(Number(value) || 0);
}

function getDataStatus(records, publicAccessData) {
  const integratedRecords = publicAccessData?.dashboardIntegratedRecords
    ?? publicAccessData?.orlandoMasterRecords
    ?? publicAccessData?.integratedRecords
    ?? [];
  if (integratedRecords.length > 0) {
    return {
      label: "Current Florida access data",
      footer: `Data status: appointment metrics compare AH and the Orlando Health network using real dated online appointment times from the current master. HCA appears as provider/location and booking-signal footprint, not appointment availability, until real public appointment times are available.`
    };
  }

  const hasFixture = records.some((record) => String(record.sourceUrl ?? "").startsWith("fixture://"));
  if (hasFixture) {
    return {
      label: "Demo fixture data",
      footer: "Data status: demo fixture competitor records plus sample internal baseline from data/ours.csv. Replace these with approved real source data before using operationally."
    };
  }

  return {
    label: "Generated scrape output",
    footer: "Data status: generated from scraper output. Confirm source terms, capture time, and validation checks before operational use."
  };
}

function escapeScriptJson(value) {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
