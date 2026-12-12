export const PDF_BASE_CSS = `
  @page {
    size: A4;
    margin: 15mm 13mm 17mm 13mm;
  }
  * {
    box-sizing: border-box;
  }
  body {
    margin: 0;
    font-family: "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10.5px;
    line-height: 1.5;
    color: #0f172a;
    background: #ffffff;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  .mono,
  .mono-cell,
  .mono-tag,
  .kpi-num,
  .score-num {
    font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
    font-variant-numeric: tabular-nums;
  }
  .header-banner {
    background: #0f172a;
    color: #f8fafc;
    border-bottom: 3px solid #d8ff00;
    border-radius: 4px;
    padding: 16px 20px;
    margin-bottom: 14px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 18px;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .header-brand-row {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .header-logo {
    width: 48px;
    height: 48px;
    object-fit: cover;
    border-radius: 4px;
    border: 1px solid #334155;
    background: #0d0f0e;
    flex-shrink: 0;
  }
  .brand {
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 8.5px;
    font-weight: 700;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: #d8ff00;
  }
  h1 {
    margin: 5px 0 5px 0;
    font-size: 17px;
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.25;
    color: #ffffff;
    word-break: break-word;
  }
  .meta-line {
    font-size: 9.5px;
    color: #cbd5e1;
    letter-spacing: 0.01em;
  }
  .scores {
    display: flex;
    gap: 10px;
    flex-shrink: 0;
  }
  .score-card {
    width: 76px;
    border: 1px solid #334155;
    border-radius: 4px;
    background: #1e293b;
    padding: 8px 6px;
    text-align: center;
  }
  .score-num {
    font-size: 21px;
    font-weight: 700;
    line-height: 1.1;
  }
  .score-lbl {
    margin-top: 3px;
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #94a3b8;
  }
  .kpi-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin: 12px 0 16px 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .kpi-card {
    width: calc(25% - 7.5px);
    border: 1px solid #e2e8f0;
    border-top: 2px solid #0f172a;
    border-radius: 4px;
    padding: 10px 12px;
    background: #ffffff;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .kpi-title {
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 8px;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    font-weight: 700;
    color: #64748b;
  }
  .kpi-val {
    margin-top: 5px;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.015em;
    line-height: 1.25;
    color: #0f172a;
  }
  .kpi-val-domain {
    margin-top: 5px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.3;
    color: #0f172a;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kpi-sub {
    margin-top: 3px;
    font-size: 9px;
    color: #64748b;
  }
  .section {
    margin-top: 16px;
  }
  .avoid-break {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  h2 {
    margin: 0 0 9px 0;
    padding-bottom: 5px;
    border-bottom: 1.5px solid #0f172a;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: #0f172a;
    break-after: avoid;
    page-break-after: avoid;
  }
  .badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 3px;
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-size: 8px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    border: 1px solid transparent;
  }
  .badge-wp { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
  .badge-critical { background: #fff1f2; color: #be123c; border-color: #fecdd3; }
  .badge-warning { background: #fffbeb; color: #b45309; border-color: #fde68a; }
  .badge-good { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
  .badge-info { background: #f1f5f9; color: #0f172a; border-color: #cbd5e1; }
  .chip {
    display: inline-block;
    padding: 2px 6px;
    border-radius: 3px;
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    font-size: 9px;
    font-weight: 600;
    color: #334155;
    margin: 1px 3px 1px 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;
    font-size: 9.5px;
  }
  thead {
    display: table-header-group;
  }
  th, td {
    border-bottom: 1px solid #e2e8f0;
    padding: 7px 8px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f8fafc;
    border-top: 1px solid #cbd5e1;
    border-bottom: 1.5px solid #cbd5e1;
    font-family: "Cascadia Mono", "Consolas", monospace;
    font-weight: 700;
    color: #475569;
    font-size: 8px;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  tr {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .mono-tag {
    display: inline-block;
    font-size: 8.5px;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    padding: 1px 5px;
    border-radius: 3px;
    margin-right: 4px;
  }
  .mono-cell {
    font-size: 8.5px;
    word-break: break-all;
    color: #334155;
  }
  .muted { color: #64748b; font-size: 9px; }
  .ok-text { color: #047857; font-weight: 600; font-size: 10px; }
`;
