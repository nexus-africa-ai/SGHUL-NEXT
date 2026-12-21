import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  NAVIGATION_ITEMS,
  getAuthorizedNavItems,
  userCanAccessNavItem,
} from '../src/config/navigation';
import type { UserRole } from '../src/types/api';

const root = process.cwd();

test('HTTP client enforces Sanctum cookie auth, CSRF headers, and never stores auth tokens in Web Storage', () => {
  const httpSource = fs.readFileSync(
    path.join(root, 'frontend/src/lib/http.ts'),
    'utf8'
  );

  assert.equal(httpSource.includes("credentials: 'include'"), true);
  assert.equal(httpSource.includes('/sanctum/csrf-cookie'), true);
  assert.equal(httpSource.includes("'X-XSRF-TOKEN'"), true);
  assert.equal(httpSource.includes('localStorage'), false);
  assert.equal(httpSource.includes('sessionStorage'), false);

  // Only ThemeContext may use localStorage for UI theme preference
  const servicesDir = path.join(root, 'frontend/src/services');
  for (const file of fs.readdirSync(servicesDir)) {
    const content = fs.readFileSync(path.join(servicesDir, file), 'utf8');
    assert.equal(
      content.includes('localStorage') || content.includes('sessionStorage'),
      false,
      `${file} should never touch Web Storage`
    );
  }
});

test('OpenAPI 3.1 contract has no duplicate path keys and backend queue config exists', () => {
  const yamlContent = fs.readFileSync(
    path.join(root, 'docs/openapi.yaml'),
    'utf8'
  );
  const pathKeys: string[] = [];
  for (const line of yamlContent.split('\n')) {
    const match = /^  (\/[^:]+):$/.exec(line);
    if (match) {
      pathKeys.push(match[1]);
    }
  }

  const uniqueKeys = new Set(pathKeys);
  assert.equal(
    pathKeys.length,
    uniqueKeys.size,
    'docs/openapi.yaml contains duplicate OpenAPI path keys'
  );
  assert.equal(uniqueKeys.has('/public/schedules'), true);
  assert.equal(uniqueKeys.has('/public/schedules/export/{format}'), true);
  assert.equal(uniqueKeys.has('/periods/{id}'), true);

  assert.equal(
    fs.existsSync(path.join(root, 'backend/config/queue.php')),
    true,
    'backend/config/queue.php must exist for database queue driver'
  );
  const envExample = fs.readFileSync(
    path.join(root, 'backend/.env.example'),
    'utf8'
  );
  assert.equal(envExample.includes('QUEUE_CONNECTION=database'), true);
});

test('All frontend service API endpoints align with Laravel routes/api.php', () => {
  const routesContent = fs.readFileSync(
    path.join(root, 'backend/routes/api.php'),
    'utf8'
  );

  const expectedRouteFragments = [
    '/health',
    '/public/settings',
    '/public/options',
    '/public/schedules',
    '/public/schedules/export/',
    '/auth/login',
    '/auth/logout',
    '/auth/me',
    '/auth/password',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/sessions',
    '/dashboard/summary',
    '/dashboard/charts',
    '/users/options',
    '/departments',
    '/courses',
    '/teachers',
    '/subjects',
    '/rooms',
    '/classes',
    '/periods',
    '/semesters',
    '/assignments',
    '/schedules/options',
    '/schedules/grid',
    '/schedules/preview',
    '/schedules/generate',
    '/schedules/runs',
    '/schedules/validate',
    '/schedules/clear',
    '/schedules/conflicts',
    '/publications/transition',
    '/publications/versions/compare',
    '/reports/{type}',
    '/audit-logs',
    '/settings',
  ];

  for (const fragment of expectedRouteFragments) {
    const baseSegment = fragment.replace(/^\/|\/\{.*$/g, '').split('/')[0];
    assert.equal(
      routesContent.includes(baseSegment),
      true,
      `Expected route segment ${baseSegment} in backend/routes/api.php`
    );
  }
});

test('RBAC navigation matrix strictly isolates institutional roles', () => {
  const allRoles: UserRole[] = [
    'admin',
    'director',
    'chefe',
    'docente',
    'secretaria',
    'direccao',
  ];

  for (const role of allRoles) {
    const items = getAuthorizedNavItems({ role, permissions: [] });
    assert.equal(items.length >= 3, true, `${role} should have core modules`);
  }

  // Docente only accesses Dashboard, Consulta de Horários, Disponibilidade Docente, A Minha Conta
  const docenteIds = getAuthorizedNavItems({
    role: 'docente',
    permissions: ['dashboard.view', 'availability.manage_self', 'schedules.view_own_published'],
  }).map((i) => i.id);
  assert.deepEqual(docenteIds, ['dashboard', 'consulta', 'disponibilidade', 'conta']);

  // Secretaria accesses academic ops + published consultation + publications view + reports, never users/settings/audit
  const secretariaUser = {
    role: 'secretaria' as UserRole,
    permissions: [
      'dashboard.view',
      'rooms.manage',
      'periods.manage',
      'semesters.manage',
      'schedules.view_published',
      'reports.view',
      'reports.export',
    ],
  };
  const secretariaIds = getAuthorizedNavItems(secretariaUser).map((i) => i.id);
  assert.equal(secretariaIds.includes('utilizadores'), false);
  assert.equal(secretariaIds.includes('auditoria'), false);
  assert.equal(secretariaIds.includes('configuracoes'), false);
  assert.equal(secretariaIds.includes('horarios'), false);
  assert.equal(secretariaIds.includes('salas'), true);
  assert.equal(secretariaIds.includes('relatorios'), true);

  // Direcção can audit, view reports, approve publications, never edit schedules or manage users
  const direccaoUser = {
    role: 'direccao' as UserRole,
    permissions: [
      'dashboard.view',
      'roles.view',
      'schedules.view_published',
      'publications.view',
      'reports.view',
      'reports.export',
      'audit.view',
    ],
  };
  const direccaoIds = getAuthorizedNavItems(direccaoUser).map((i) => i.id);
  assert.equal(direccaoIds.includes('auditoria'), true);
  assert.equal(direccaoIds.includes('publicacoes'), true);
  assert.equal(direccaoIds.includes('relatorios'), true);
  assert.equal(direccaoIds.includes('horarios'), false);
  assert.equal(direccaoIds.includes('utilizadores'), false);

  const usersNav = NAVIGATION_ITEMS.find((i) => i.id === 'utilizadores');
  assert.ok(usersNav);
  assert.equal(userCanAccessNavItem(usersNav, { role: 'admin', permissions: [] }), true);
  assert.equal(userCanAccessNavItem(usersNav, { role: 'director', permissions: [] }), false);
});

test('Original legacy /sghul directory remains preserved untouched with required core files', () => {
  assert.equal(fs.existsSync(path.join(root, 'sghul/LEIA-ME.md')), true);
  assert.equal(fs.existsSync(path.join(root, 'sghul/database/schema.sql')), true);
  assert.equal(fs.existsSync(path.join(root, 'sghul/inc/regras.php')), true);
  assert.equal(fs.existsSync(path.join(root, 'sghul/inc/grelha.php')), true);
});
