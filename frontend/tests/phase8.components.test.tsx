import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { AccountPage } from '../src/pages/AccountPage';
import { AuditVersionsPage } from '../src/pages/AuditVersionsPage';
import { DashboardPage } from '../src/pages/DashboardPage';
import { PublicPortalPage } from '../src/pages/PublicPortalPage';
import { PublicationsPage } from '../src/pages/PublicationsPage';
import { ReportsPage } from '../src/pages/ReportsPage';
import { ScheduleBuilderPage } from '../src/pages/ScheduleBuilderPage';
import { ScheduleConsultationPage } from '../src/pages/ScheduleConsultationPage';
import { UsersManagementPage } from '../src/pages/UsersManagementPage';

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

test('Phase 8 core pages render cleanly during SSR without browser globals errors', () => {
  const dashboardHtml = renderWithProviders(React.createElement(DashboardPage));
  const usersHtml = renderWithProviders(React.createElement(UsersManagementPage));
  const builderHtml = renderWithProviders(React.createElement(ScheduleBuilderPage));
  const consultHtml = renderWithProviders(React.createElement(ScheduleConsultationPage));
  const pubHtml = renderWithProviders(React.createElement(PublicationsPage));
  const repHtml = renderWithProviders(React.createElement(ReportsPage));
  const auditHtml = renderWithProviders(React.createElement(AuditVersionsPage));
  const publicHtml = renderWithProviders(React.createElement(PublicPortalPage));

  assert.equal(typeof dashboardHtml, 'string');
  assert.equal(usersHtml.includes('Gestão de Utilizadores'), true);
  assert.equal(builderHtml.includes('aria-label="A carregar dados"'), true);
  assert.equal(consultHtml.includes('aria-label="A carregar dados"'), true);
  assert.equal(pubHtml.includes('Publicação e Aprovação de Horários'), true);
  assert.equal(repHtml.includes('Relatórios Institucionais e Exportação'), true);
  assert.equal(auditHtml.includes('Auditoria e Histórico de Versões'), true);
  assert.equal(publicHtml.includes('Consulta Pública de Horários'), true);

  // AccountPage returns null when user is null in AuthProvider, still must not throw
  const accountHtml = renderWithProviders(React.createElement(AccountPage));
  assert.equal(accountHtml, '');
});

test('Phase 8 responsiveness wrappers exist across data tables, modals, and FullCalendar grid', () => {
  const root = process.cwd();
  const checkedFiles = [
    'frontend/src/pages/UsersManagementPage.tsx',
    'frontend/src/pages/DashboardPage.tsx',
    'frontend/src/pages/PublicationsPage.tsx',
    'frontend/src/pages/AuditVersionsPage.tsx',
    'frontend/src/pages/AccountPage.tsx',
    'frontend/src/pages/ReportsPage.tsx',
    'frontend/src/components/schedules/FullCalendarTimeGrid.tsx',
  ];

  for (const relPath of checkedFiles) {
    const content = fs.readFileSync(path.join(root, relPath), 'utf8');
    assert.equal(
      content.includes('overflow-x-auto') || content.includes('overflow-auto'),
      true,
      `${relPath} must provide horizontal scroll wrapper for small viewports`
    );
  }

  const fullCalSource = fs.readFileSync(
    path.join(root, 'frontend/src/components/schedules/FullCalendarTimeGrid.tsx'),
    'utf8'
  );
  assert.equal(fullCalSource.includes('min-w-[740px]'), true);

  const pubsSource = fs.readFileSync(
    path.join(root, 'frontend/src/pages/PublicationsPage.tsx'),
    'utf8'
  );
  assert.equal(pubsSource.includes('grid-cols-2 gap-1 sm:grid-cols-4'), true);
});
