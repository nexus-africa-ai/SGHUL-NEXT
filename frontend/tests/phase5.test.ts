import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NAVIGATION_ITEMS } from '../src/config/navigation';
import {
  academicClassSchema,
  assignmentCreateSchema,
  courseSchema,
  departmentSchema,
  institutionSettingsSchema,
  periodSchema,
  roomSchema,
  semesterSchema,
  subjectSchema,
  teacherSchema,
} from '../src/lib/validation';

test('All 11 Phase 5 modules are marked implemented in NAVIGATION_ITEMS and wired in App.tsx', () => {
  const phase5Paths = [
    '/app/departamentos',
    '/app/cursos',
    '/app/docentes',
    '/app/disciplinas',
    '/app/turmas',
    '/app/salas',
    '/app/semestres',
    '/app/periodos',
    '/app/atribuicoes',
    '/app/disponibilidade',
    '/app/configuracoes',
  ];

  for (const p of phase5Paths) {
    const item = NAVIGATION_ITEMS.find((n) => n.path === p);
    assert.ok(item, `Navigation item missing for ${p}`);
    assert.equal(item.implemented, true, `Module ${p} should be marked implemented`);
  }

  const appSource = fs.readFileSync(
    path.join(process.cwd(), 'frontend/src/App.tsx'),
    'utf8'
  );
  for (const p of phase5Paths) {
    assert.equal(appSource.includes(p), true, `App.tsx should dispatch ${p}`);
  }
});

test('Phase 5 Zod schemas enforce institutional validation rules', () => {
  assert.equal(departmentSchema.safeParse({ name: 'Ciências', is_active: true }).success, true);
  assert.equal(departmentSchema.safeParse({ name: '', is_active: true }).success, false);

  assert.equal(
    courseSchema.safeParse({
      code: 'LEI',
      name: 'Engenharia Informática',
      department_id: 1,
      duration_years: 4,
      is_active: true,
    }).success,
    true
  );

  assert.equal(
    teacherSchema.safeParse({
      code: 'DOC1',
      name: 'Prof. António',
      email: 'antonio@unilicungo.ac.mz',
      phone: '',
      category: 'Assistente',
      department_id: 1,
    }).success,
    true
  );

  assert.equal(
    subjectSchema.safeParse({
      code: 'PRG1',
      name: 'Programação I',
      department_id: 1,
      course_id: null,
      weekly_hours: 4,
      required_room_type: 'Laboratório',
    }).success,
    true
  );

  assert.equal(
    academicClassSchema.safeParse({
      code: 'LEI1L',
      course_id: 1,
      year: 1,
      regime: 'laboral',
      student_count: 40,
    }).success,
    true
  );

  // Capacidade 0 ou negativa deve ser rejeitada
  assert.equal(
    roomSchema.safeParse({
      code: 'A101',
      name: 'Sala 101',
      capacity: 0,
      location: 'Bloco A',
      type: 'Sala de aula',
      is_available: true,
    }).success,
    false
  );

  // Hora de fim <= início deve ser rejeitada
  assert.equal(
    periodSchema.safeParse({
      day_of_week: 0,
      start_time: '09:00',
      end_time: '08:00',
      regime: 'laboral',
    }).success,
    false
  );

  assert.equal(
    periodSchema.safeParse({
      day_of_week: 0,
      start_time: '07:00',
      end_time: '08:30',
      regime: 'laboral',
    }).success,
    true
  );

  // Data de fim <= início deve ser rejeitada
  assert.equal(
    semesterSchema.safeParse({
      name: '2027 - 1.º Semestre',
      academic_year: '2027',
      start_date: '2027-06-30',
      end_date: '2027-02-01',
      is_active: true,
    }).success,
    false
  );

  assert.equal(
    assignmentCreateSchema.safeParse({
      semester_id: 1,
      academic_class_id: 2,
      subject_id: 3,
      weekly_lessons: 4,
      teacher_id: null,
    }).success,
    true
  );

  assert.equal(
    institutionSettingsSchema.safeParse({
      institution_name: 'Universidade Licungo',
      system_name: 'SGHUL Next Generation',
      slogan: 'Gestão Inteligente.',
      academic_year_default: '2027',
      lesson_duration_minutes: 90,
      min_break_minutes: 15,
    }).success,
    true
  );
});
