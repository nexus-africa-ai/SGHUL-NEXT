import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NAVIGATION_ITEMS } from '../src/config/navigation';
import {
  institutionSettingsSchema,
  publicationTransitionSchema,
  versionRestoreSchema,
} from '../src/lib/validation';
import { REPORT_CATALOG } from '../src/services/reports.service';

test('All 20 workspace navigation modules are marked implemented by Phase 7', () => {
  assert.equal(NAVIGATION_ITEMS.length, 20);
  const pending = NAVIGATION_ITEMS.filter((item) => !item.implemented);
  assert.deepEqual(pending, []);
});

test('REPORT_CATALOG registers all 10 institutional report types uniquely', () => {
  assert.equal(REPORT_CATALOG.length, 10);
  const types = new Set(REPORT_CATALOG.map((r) => r.type));
  assert.equal(types.size, 10);
});

test('Phase 7 Zod schemas validate transition notes, version restore, and public teacher toggle', () => {
  const missingNotes = publicationTransitionSchema.safeParse({
    notes: '',
    requiresNotes: true,
  });
  assert.equal(missingNotes.success, false);

  const validNotes = publicationTransitionSchema.safeParse({
    notes: 'Corrigir sala da turma LGF1L para A102.',
    requiresNotes: true,
  });
  assert.equal(validNotes.success, true);

  const optionalNotes = publicationTransitionSchema.safeParse({
    notes: '',
    requiresNotes: false,
  });
  assert.equal(optionalNotes.success, true);

  const validRestore = versionRestoreSchema.safeParse({
    reason: 'Regressar à versão estável anterior.',
  });
  assert.equal(validRestore.success, true);

  const validSettings = institutionSettingsSchema.safeParse({
    institution_name: 'Universidade Licungo',
    system_name: 'SGHUL Next Generation',
    slogan: 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
    academic_year_default: '2027',
    lesson_duration_minutes: 90,
    min_break_minutes: 15,
    public_teacher_search_enabled: true,
  });
  assert.equal(validSettings.success, true);
});

test('Phase 7 pages connect to real Laravel APIs and avoid browser blocking dialogs or mock data', () => {
  const root = process.cwd();
  const files = [
    'frontend/src/pages/PublicationsPage.tsx',
    'frontend/src/pages/ReportsPage.tsx',
    'frontend/src/pages/AuditVersionsPage.tsx',
    'frontend/src/pages/PublicPortalPage.tsx',
  ];

  for (const relPath of files) {
    const content = fs.readFileSync(path.join(root, relPath), 'utf8');
    assert.equal(content.includes('window.alert('), false, `${relPath} uses window.alert`);
    assert.equal(content.includes('window.confirm('), false, `${relPath} uses window.confirm`);
    assert.equal(content.includes('window.open('), false, `${relPath} uses window.open`);
  }

  const publicPortal = fs.readFileSync(
    path.join(root, 'frontend/src/pages/PublicPortalPage.tsx'),
    'utf8'
  );
  assert.equal(publicPortal.includes('systemService.publicOptions'), true);
  assert.equal(publicPortal.includes('systemService.publicSchedules'), true);
  assert.equal(publicPortal.includes('systemService.downloadPublicSchedule'), true);
  assert.equal(publicPortal.includes('public_teacher_search_enabled'), true);
});
