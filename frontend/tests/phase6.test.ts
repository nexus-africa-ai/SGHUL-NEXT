import test from 'node:test';
import assert from 'node:assert/strict';
import { NAVIGATION_ITEMS } from '../src/config/navigation';
import {
  buildTimetableMatrix,
  getDayLabel,
  getSubjectColor,
  previewItemsToScheduleEntries,
  toFullCalendarEvents,
} from '../src/lib/schedule-utils';
import {
  scheduleGenerateSchema,
  scheduleLessonSchema,
  scheduleUpdateLessonSchema,
} from '../src/lib/validation';
import type { Period, ScheduleEntry } from '../src/types/api';

test('Phase 6 and Phase 7 navigation items are all enabled', () => {
  const consulta = NAVIGATION_ITEMS.find((i) => i.id === 'consulta');
  const horarios = NAVIGATION_ITEMS.find((i) => i.id === 'horarios');
  const publicacoes = NAVIGATION_ITEMS.find((i) => i.id === 'publicacoes');
  const relatorios = NAVIGATION_ITEMS.find((i) => i.id === 'relatorios');
  const auditoria = NAVIGATION_ITEMS.find((i) => i.id === 'auditoria');

  assert.equal(consulta?.implemented, true);
  assert.equal(horarios?.implemented, true);
  assert.equal(publicacoes?.implemented, true);
  assert.equal(relatorios?.implemented, true);
  assert.equal(auditoria?.implemented, true);
});

test('Phase 6 Zod schemas validate generator and manual lesson forms', () => {
  assert.equal(
    scheduleGenerateSchema.safeParse({
      semester_id: 1,
      course_id: null,
      regime: 'laboral',
      mode: 'missing_only',
      replace_existing: false,
      async: false,
    }).success,
    true
  );

  assert.equal(
    scheduleLessonSchema.safeParse({
      assignment_id: 10,
      period_id: 2,
      room_id: 3,
      teacher_id: null,
    }).success,
    true
  );

  assert.equal(
    scheduleLessonSchema.safeParse({
      assignment_id: 0,
      period_id: 2,
      room_id: 3,
    }).success,
    false
  );

  assert.equal(
    scheduleUpdateLessonSchema.safeParse({
      period_id: 4,
      room_id: 2,
      teacher_id: 5,
    }).success,
    true
  );
});

test('Timetable matrix, preview conversion, subject colors, and FullCalendar event mapping', () => {
  const periods: Period[] = [
    { id: 1, day_of_week: 0, start_time: '07:00', end_time: '08:30', regime: 'laboral' },
    { id: 2, day_of_week: 2, start_time: '08:45', end_time: '10:15', regime: 'laboral' },
  ];

  const lessons: ScheduleEntry[] = [
    {
      id: 100,
      semester_id: 1,
      assignment_id: 10,
      academic_class_id: 1,
      teacher_id: 2,
      room_id: 3,
      period_id: 1,
      subject_code: 'PRG1',
      subject_name: 'Programação I',
      teacher_name: 'Docente Teste',
      class_code: 'LEI1L',
      room_code: 'LAB1',
      day_of_week: 0,
      start_time: '07:00',
      end_time: '08:30',
      regime: 'laboral',
      is_published: false,
    },
  ];

  const matrix = buildTimetableMatrix(lessons, periods, 'laboral');
  assert.equal(matrix.timeRows.length, 2);
  assert.deepEqual(matrix.dayIndices, [0, 2]);
  assert.equal(matrix.cells['07:00|08:30'][0]?.length, 1);

  const previewEntries = previewItemsToScheduleEntries(
    [
      {
        semester_id: 1,
        assignment_id: 11,
        academic_class_id: 1,
        course_id: 1,
        teacher_id: 2,
        room_id: 4,
        period_id: 2,
        subject_code: 'MAT1',
        subject_name: 'Matemática',
        class_code: 'LEI1L',
        teacher_name: 'Docente B',
        room_code: 'A101',
        day_of_week: 2,
        start_time: '08:45',
        end_time: '10:15',
        regime: 'laboral',
      },
    ],
    1
  );
  assert.equal(previewEntries[0].is_preview, true);
  assert.ok(previewEntries[0].id < 0);

  const events = toFullCalendarEvents([...lessons, ...previewEntries]);
  assert.equal(events.length, 2);
  assert.equal(events[0].editable, true);
  assert.equal(events[1].editable, false);
  assert.equal(events[0].start, '2026-03-02T07:00:00');
  assert.equal(events[1].start, '2026-03-04T08:45:00');

  assert.equal(getSubjectColor('PRG1').accentHex, getSubjectColor('PRG1').accentHex);
  assert.equal(getDayLabel(0), 'Segunda-feira');
});
