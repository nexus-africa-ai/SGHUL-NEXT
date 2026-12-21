<!DOCTYPE html>
<html lang="pt">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <title>{{ $title }}</title>
  <style>
    @page {
      margin: 12mm 10mm 20mm 10mm;
    }

    body {
      font-family: "DejaVu Sans", sans-serif;
      font-size: 8pt;
      color: #1e293b;
      margin: 0;
      padding: 0;
    }

    .header {
      border-bottom: 2px solid #1b4965;
      padding-bottom: 8px;
      margin-bottom: 10px;
    }

    .brand-table {
      width: 100%;
      border-collapse: collapse;
    }

    .brand-logo {
      width: 74px;
      vertical-align: middle;
      padding-right: 10px;
    }

    .brand-logo img {
      width: 66px;
      height: 66px;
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
      margin: 0 0 6px 0;
    }

    .document-label {
      font-size: 7pt;
      font-weight: bold;
      color: #1b4965;
      text-transform: uppercase;
    }

    .subtitle {
      font-size: 11pt;
      font-weight: bold;
      color: #0f172a;
      margin: 9px 0 5px 0;
    }

    .meta-line {
      font-size: 8pt;
      color: #475569;
      margin: 3px 0;
    }

    table.grid {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      margin-top: 9px;
    }

    table.grid th {
      background-color: #1b4965;
      color: #ffffff;
      font-weight: bold;
      font-size: 8pt;
      padding: 7px 4px;
      border: 1px solid #163b52;
      text-align: center;
    }

    table.grid th.time-col {
      width: 13%;
    }

    table.grid td {
      border: 1px solid #cbd5e1;
      padding: 5px;
      vertical-align: top;
      font-size: 7.5pt;
      word-wrap: break-word;
    }

    table.grid td.time-cell {
      background-color: #f1f5f9;
      font-weight: bold;
      color: #1b4965;
      text-align: center;
      vertical-align: middle;
    }

    .lesson-box {
      margin-bottom: 5px;
      padding-bottom: 5px;
      border-bottom: 1px dashed #cbd5e1;
    }

    .lesson-box:last-child {
      margin-bottom: 0;
      padding-bottom: 0;
      border-bottom: none;
    }

    .lesson-subject {
      font-weight: bold;
      color: #1b4965;
      display: block;
      font-size: 7.5pt;
    }

    .lesson-detail {
      color: #334155;
      display: block;
      font-size: 7pt;
      margin-top: 2px;
    }

    .empty {
      text-align: center;
      padding: 16px !important;
      color: #64748b;
    }

    .footer-note {
      margin-top: 10px;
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
          <p class="institution">{{ $meta['institution_name'] }}</p>
          <p class="system">{{ $meta['system_name'] }}</p>
          <span class="document-label">Documento académico oficial</span>
        </td>
      </tr>
    </table>

    <p class="subtitle">{{ $title }}</p>

    <p class="meta-line">
      Curso: {{ $meta['course_label'] }}
      &nbsp;&middot;&nbsp;
      Turma: {{ $meta['class_label'] }}
      &nbsp;&middot;&nbsp;
      Regime: {{ $meta['regime_label'] }}
    </p>

    <p class="meta-line">
      Ano Lectivo / Semestre: {{ $meta['semester_label'] }}
      &nbsp;&middot;&nbsp;
      Versão: {{ $meta['version_label'] }}
      &nbsp;&middot;&nbsp;
      Emitido em: {{ $meta['emitted_at'] }}
    </p>
  </div>

  <table class="grid">
    <thead>
      <tr>
        <th class="time-col">Horas</th>
        @foreach($days as $day)
          <th>{{ $day['label'] }}</th>
        @endforeach
      </tr>
    </thead>
    <tbody>
      @forelse($timeSlots as $slot)
        <tr>
          <td class="time-cell">
            {{ $slot['start_time'] }} - {{ $slot['end_time'] }}
          </td>

          @foreach($days as $day)
            @php
              $cellKey = $day['day_of_week'] . '|' . $slot['start_time'] . '|' . $slot['end_time'];
              $cellLessons = $matrix[$cellKey] ?? [];
            @endphp

            <td>
              @foreach($cellLessons as $lesson)
                <div class="lesson-box">
                  <span class="lesson-subject">{{ $lesson['subject_name'] ?? '-' }}</span>
                  <span class="lesson-detail">{{ $lesson['teacher_name'] ?? '-' }}</span>
                  <span class="lesson-detail">
                    Sala {{ $lesson['room_code'] ?? '-' }}
                    @if(!empty($meta['show_class_in_cell']) && !empty($lesson['class_code']))
                      &middot; {{ $lesson['class_code'] }}
                    @endif
                  </span>
                </div>
              @endforeach
            </td>
          @endforeach
        </tr>
      @empty
        <tr>
          <td colspan="{{ count($days) + 1 }}" class="empty">
            Nenhuma aula publicada encontrada para os filtros seleccionados.
          </td>
        </tr>
      @endforelse
    </tbody>
  </table>

  <div class="footer-note">
    {{ $meta['institution_name'] }} &middot;
    Documento oficial gerado pelo {{ $meta['system_name'] }}
  </div>

</body>
</html>