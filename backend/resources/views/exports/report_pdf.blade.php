<!DOCTYPE html>
<html lang="pt">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <title>{{ $report['title'] }}</title>
  <style>
    @page {
      margin: 12mm 12mm 20mm 12mm;
    }

    body {
      font-family: "DejaVu Sans", sans-serif;
      font-size: 8.5pt;
      color: #1e293b;
      margin: 0;
      padding: 0;
    }

    .header {
      width: 100%;
      border-bottom: 2px solid #1b4965;
      padding-bottom: 9px;
      margin-bottom: 12px;
    }

    .brand-table {
      width: 100%;
      border-collapse: collapse;
    }

    .brand-logo {
      width: 76px;
      vertical-align: middle;
      padding-right: 12px;
    }

    .brand-logo img {
      width: 68px;
      height: 68px;
    }

    .brand-info {
      vertical-align: middle;
    }

    .institution {
      font-size: 15pt;
      font-weight: bold;
      color: #1b4965;
      margin: 0 0 3px 0;
    }

    .system {
      font-size: 8pt;
      color: #64748b;
      margin: 0 0 7px 0;
      letter-spacing: 0.5px;
    }

    .document-label {
      font-size: 7pt;
      font-weight: bold;
      color: #1b4965;
      text-transform: uppercase;
    }

    .title {
      font-size: 12pt;
      font-weight: bold;
      color: #0f172a;
      margin: 10px 0 4px 0;
    }

    .meta {
      font-size: 8pt;
      color: #475569;
      line-height: 1.6;
      margin: 0;
    }

    .kpis {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 12px 0;
    }

    .kpis td {
      border: 1px solid #cbd5e1;
      background-color: #f1f5f9;
      padding: 8px;
      width: 25%;
    }

    .kpi-label {
      display: block;
      font-size: 7pt;
      color: #64748b;
      text-transform: uppercase;
    }

    .kpi-value {
      display: block;
      font-size: 12pt;
      font-weight: bold;
      color: #1b4965;
      margin-top: 3px;
    }

    table.data {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
    }

    table.data th {
      background-color: #1b4965;
      color: #ffffff;
      font-weight: bold;
      font-size: 8pt;
      padding: 7px 6px;
      border: 1px solid #163b52;
      text-align: left;
    }

    table.data td {
      border: 1px solid #cbd5e1;
      padding: 6px;
      font-size: 8pt;
      vertical-align: top;
    }

    table.data tbody tr:nth-child(even) {
      background-color: #f1f5f9;
    }

    .empty {
      text-align: center;
      padding: 16px !important;
      color: #64748b;
    }

    .section-label {
      color: #1b4965;
      font-size: 8pt;
      font-weight: bold;
      margin: 12px 0 5px 0;
      text-transform: uppercase;
    }

    .footer-note {
      margin-top: 12px;
      padding-top: 6px;
      border-top: 1px solid #cbd5e1;
      font-size: 7pt;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>

  <div class="header">
    <table class="brand-table">
      <tr>
        <td class="brand-logo">
          <img src="{{ $logoPath }}" alt="Brasão da Universidade Licungo">
        </td>
        <td class="brand-info">
          <p class="institution">{{ $institution['institution_name'] }}</p>
          <p class="system">{{ $institution['system_name'] }}</p>
          <span class="document-label">Documento institucional</span>
        </td>
      </tr>
    </table>

    <p class="title">{{ $report['title'] }}</p>

    <p class="meta">
      {{ $report['subtitle'] ?? '' }}<br>
      Semestre: {{ $report['semester_label'] ?? '-' }}
      &nbsp;&middot;&nbsp;
      Âmbito: {{ $report['scope_label'] ?? 'Institucional' }}<br>
      Emitido em: {{ $emittedAt }}
    </p>
  </div>

  @if(!empty($report['kpis']))
    <table class="kpis">
      <tr>
        @foreach(array_slice($report['kpis'], 0, 4) as $kpi)
          <td>
            <span class="kpi-label">{{ $kpi['label'] }}</span>
            <span class="kpi-value">{{ $kpi['value'] }}</span>
          </td>
        @endforeach
      </tr>
    </table>
  @endif

  <p class="section-label">Dados do relatório</p>

  <table class="data">
    <thead>
      <tr>
        @foreach($report['columns'] as $col)
          <th>{{ $col['label'] }}</th>
        @endforeach
      </tr>
    </thead>
    <tbody>
      @forelse($report['rows'] as $row)
        <tr>
          @foreach($report['columns'] as $col)
            <td>{{ $row[$col['key']] ?? '-' }}</td>
          @endforeach
        </tr>
      @empty
        <tr>
          <td colspan="{{ max(1, count($report['columns'])) }}" class="empty">
            Sem registos disponíveis para os critérios seleccionados.
          </td>
        </tr>
      @endforelse
    </tbody>
  </table>

  <div class="footer-note">
    {{ $institution['institution_name'] }} &middot;
    Documento oficial gerado pelo {{ $institution['system_name'] }}
  </div>

</body>
</html>