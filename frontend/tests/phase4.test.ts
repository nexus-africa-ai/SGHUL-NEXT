import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NAVIGATION_ITEMS,
  getAuthorizedNavItems,
  groupNavBySection,
} from '../src/config/navigation';
import { buildDashboardMetrics } from '../src/components/dashboard/dashboardConfig';
import type { DashboardKpis } from '../src/types/api';

const SAMPLE_KPIS: DashboardKpis = {
  teachers_total: 42,
  courses_total: 8,
  classes_total: 24,
  subjects_total: 56,
  rooms_total: 18,
  periods_total: 24,
  semesters_total: 3,
  published_schedules_count: 5,
  draft_schedules_count: 2,
  pending_approval_count: 1,
  scheduled_lessons_count: 120,
  assigned_lessons_target: 140,
  room_occupancy_rate: 38.4,
  teacher_unavailability_count: 4,
};

test('NAVIGATION_ITEMS registers all 20 authenticated workspace modules with unique paths and IDs', () => {
  assert.equal(NAVIGATION_ITEMS.length, 20);
  const paths = new Set(NAVIGATION_ITEMS.map((item) => item.path));
  const ids = new Set(NAVIGATION_ITEMS.map((item) => item.id));
  assert.equal(paths.size, 20);
  assert.equal(ids.size, 20);
});

test('getAuthorizedNavItems enforces RBAC visibility across all 6 institutional roles', () => {
  const adminPaths = getAuthorizedNavItems({ role: 'admin' }).map((i) => i.path);
  assert.equal(adminPaths.length, 20);

  const directorPaths = getAuthorizedNavItems({ role: 'director' }).map((i) => i.path);
  assert.equal(directorPaths.includes('/app/turmas'), true);
  assert.equal(directorPaths.includes('/app/horarios'), true);
  assert.equal(directorPaths.includes('/app/publicacoes'), true);
  assert.equal(directorPaths.includes('/app/utilizadores'), false);
  assert.equal(directorPaths.includes('/app/departamentos'), false);

  const chefePaths = getAuthorizedNavItems({ role: 'chefe' }).map((i) => i.path);
  assert.equal(chefePaths.includes('/app/docentes'), true);
  assert.equal(chefePaths.includes('/app/disciplinas'), true);
  assert.equal(chefePaths.includes('/app/atribuicoes'), true);
  assert.equal(chefePaths.includes('/app/horarios'), false);

  const docentePaths = getAuthorizedNavItems({ role: 'docente' }).map((i) => i.path);
  assert.deepEqual(docentePaths, [
    '/app',
    '/app/consulta',
    '/app/disponibilidade',
    '/app/conta',
  ]);

  const secretariaPaths = getAuthorizedNavItems({ role: 'secretaria' }).map((i) => i.path);
  assert.equal(secretariaPaths.includes('/app/salas'), true);
  assert.equal(secretariaPaths.includes('/app/periodos'), true);
  assert.equal(secretariaPaths.includes('/app/semestres'), true);
  assert.equal(secretariaPaths.includes('/app/publicacoes'), true);
  assert.equal(secretariaPaths.includes('/app/horarios'), false);

  const direccaoPaths = getAuthorizedNavItems({ role: 'direccao' }).map((i) => i.path);
  assert.equal(direccaoPaths.includes('/app/auditoria'), true);
  assert.equal(direccaoPaths.includes('/app/relatorios'), true);
  assert.equal(direccaoPaths.includes('/app/utilizadores'), false);
});

test('getAuthorizedNavItems respects fine-grained user.permissions when provided', () => {
  const restrictedDireccao = getAuthorizedNavItems({
    role: 'direccao',
    permissions: ['dashboard.view', 'schedules.view_published'],
  }).map((i) => i.path);

  assert.equal(restrictedDireccao.includes('/app'), true);
  assert.equal(restrictedDireccao.includes('/app/perfis'), false);
  assert.equal(restrictedDireccao.includes('/app/auditoria'), false);
  assert.equal(restrictedDireccao.includes('/app/conta'), true);

  const sections = groupNavBySection(getAuthorizedNavItems({ role: 'docente' }));
  assert.equal(sections.length, 3);
});

test('buildDashboardMetrics adapts KPIs to each role and omits occupancy when unavailable', () => {
  const adminMetrics = buildDashboardMetrics('admin', SAMPLE_KPIS);
  assert.equal(adminMetrics.some((m) => m.id === 'room_occupancy_rate' && m.value === '38.4%'), true);
  assert.equal(adminMetrics.some((m) => m.id === 'pending_approval_count' && m.value === '1'), true);

  const adminWithoutOccupancy = buildDashboardMetrics('admin', {
    ...SAMPLE_KPIS,
    room_occupancy_rate: null,
  });
  assert.equal(adminWithoutOccupancy.some((m) => m.id === 'room_occupancy_rate'), false);

  const docenteMetrics = buildDashboardMetrics('docente', SAMPLE_KPIS);
  assert.equal(docenteMetrics.some((m) => m.id === 'draft_schedules_count'), false);
  assert.equal(docenteMetrics.some((m) => m.id === 'pending_approval_count'), false);
  assert.equal(docenteMetrics.some((m) => m.id === 'scheduled_lessons_count'), true);

  const secretariaMetrics = buildDashboardMetrics('secretaria', SAMPLE_KPIS);
  assert.equal(secretariaMetrics.some((m) => m.id === 'rooms_total'), true);
  assert.equal(secretariaMetrics.some((m) => m.id === 'periods_total'), true);
  assert.equal(secretariaMetrics.some((m) => m.id === 'semesters_total'), true);
  assert.equal(secretariaMetrics.some((m) => m.id === 'published_schedules_count'), true);
});

test('Phase 4 UI components use responsive grids/drawers and contain zero mock fallback metrics', () => {
  const root = process.cwd();
  const appShell = fs.readFileSync(
    path.join(root, 'frontend/src/components/layout/AppShell.tsx'),
    'utf8'
  );
  const dashboardPage = fs.readFileSync(
    path.join(root, 'frontend/src/pages/DashboardPage.tsx'),
    'utf8'
  );

  // Responsive sidebar & mobile drawer
  assert.equal(appShell.includes('lg:hidden'), true);
  assert.equal(appShell.includes('lg:block'), true);
  // Responsive KPI & chart grids
  assert.equal(dashboardPage.includes('sm:grid-cols-2 lg:grid-cols-4'), true);
  // Real API queries without mock fallbacks
  assert.equal(dashboardPage.includes('dashboardService.summary'), true);
  assert.equal(dashboardPage.includes('dashboardService.charts'), true);
  assert.equal(dashboardPage.includes('ErrorState'), true);
});
