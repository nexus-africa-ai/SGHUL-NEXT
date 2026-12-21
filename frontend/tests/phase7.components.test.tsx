import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { AuditVersionsPage } from '../src/pages/AuditVersionsPage';
import { PublicationsPage } from '../src/pages/PublicationsPage';
import { PublicPortalPage } from '../src/pages/PublicPortalPage';
import { ReportsPage } from '../src/pages/ReportsPage';
import { SettingsPage } from '../src/pages/SettingsPage';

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

test('Phase 7 pages and updated SettingsPage render cleanly inside providers during SSR', () => {
  const pubHtml = renderWithProviders(React.createElement(PublicationsPage));
  const repHtml = renderWithProviders(React.createElement(ReportsPage));
  const auditHtml = renderWithProviders(React.createElement(AuditVersionsPage));
  const publicHtml = renderWithProviders(React.createElement(PublicPortalPage));
  const settingsHtml = renderWithProviders(React.createElement(SettingsPage));

  assert.equal(pubHtml.includes('Publicação e Aprovação de Horários'), true);
  assert.equal(repHtml.includes('Relatórios Institucionais e Exportação'), true);
  assert.equal(auditHtml.includes('Auditoria e Histórico de Versões'), true);
  assert.equal(publicHtml.includes('Consulta Pública de Horários'), true);
  assert.equal(settingsHtml.includes('Configurações Institucionais'), true);
});
