import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AcademicCalendarBoard } from '../src/components/schedules/AcademicCalendarBoard';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { ScheduleBuilderPage } from '../src/pages/ScheduleBuilderPage';
import { ScheduleConsultationPage } from '../src/pages/ScheduleConsultationPage';
import type { Period, ScheduleEntry } from '../src/types/api';

function renderWithProviders(element: React.ReactElement): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          AuthProvider,
          null,
          React.createElement(MemoryRouter, null, element)
        )
      )
    )
  );
}

test('AcademicCalendarBoard renders weekly matrix cleanly with saved and preview lessons', () => {
  const periods: Period[] = [
    { id: 1, day_of_week: 0, start_time: '07:00', end_time: '08:30', regime: 'laboral' },
    { id: 2, day_of_week: 2, start_time: '08:45', end_time: '10:15', regime: 'laboral' },
  ];

  const lessons: ScheduleEntry[] = [
    {
      id: 1,
      semester_id: 1,
      assignment_id: 10,
      academic_class_id: 1,
      teacher_id: 2,
      room_id: 3,
      period_id: 1,
      subject_code: 'CONT1',
      subject_name: 'Contabilidade',
      teacher_name: 'Docente Demo E',
      class_code: 'LG1L',
      room_code: 'A101',
      day_of_week: 0,
      start_time: '07:00',
      end_time: '08:30',
      regime: 'laboral',
      is_published: true,
    },
    {
      id: -1,
      semester_id: 1,
      assignment_id: 11,
      academic_class_id: 1,
      teacher_id: 3,
      room_id: 3,
      period_id: 2,
      subject_code: 'ECO1',
      subject_name: 'Economia',
      teacher_name: 'Docente Demo F',
      class_code: 'LG1L',
      room_code: 'A101',
      day_of_week: 2,
      start_time: '08:45',
      end_time: '10:15',
      regime: 'laboral',
      is_published: false,
      is_preview: true,
    },
  ];

  const html = renderToStaticMarkup(
    React.createElement(AcademicCalendarBoard, {
      lessons,
      periods,
      editable: true,
    })
  );

  assert.equal(html.includes('Contabilidade'), true);
  assert.equal(html.includes('Economia'), true);
  assert.equal(html.includes('Simulação'), true);
  assert.equal(html.includes('07:00 - 08:30'), true);
  assert.equal(html.includes('Segunda-feira'), true);
});

test('Phase 6 pages render cleanly inside providers during SSR', () => {
  const builderHtml = renderWithProviders(React.createElement(ScheduleBuilderPage));
  const consultHtml = renderWithProviders(React.createElement(ScheduleConsultationPage));

  assert.equal(builderHtml.length > 0, true);
  assert.equal(consultHtml.length > 0, true);
});
