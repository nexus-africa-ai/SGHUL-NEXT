import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../src/components/shared/StateFeedback';
import {
  DataTablePagination,
  DataTableToolbar,
} from '../src/components/shared/DataTableControls';
import { UniLicungoMark } from '../src/components/layout/UniLicungoMark';
import { NAVIGATION_ITEMS } from '../src/config/navigation';
import { LoginPage } from '../src/pages/LoginPage';
import { AuthProvider } from '../src/contexts/AuthContext';

test('StateFeedback components render loading, empty, and error markup', () => {
  const loadingHtml = renderToStaticMarkup(React.createElement(LoadingState, { rows: 3 }));
  assert.equal(loadingHtml.includes('aria-busy="true"'), true);

  const emptyHtml = renderToStaticMarkup(
    React.createElement(EmptyState, {
      title: 'Sem registos',
      description: 'Adicione um registo para começar.',
    })
  );
  assert.equal(emptyHtml.includes('Sem registos'), true);

  const errorHtml = renderToStaticMarkup(
    React.createElement(ErrorState, {
      message: 'Erro de ligação ao servidor.',
      onRetry: () => {},
    })
  );
  assert.equal(errorHtml.includes('Erro de ligação ao servidor.'), true);
  assert.equal(errorHtml.includes('Tentar novamente'), true);
});

test('DataTableControls render search toolbar and tabular pagination', () => {
  const toolbarHtml = renderToStaticMarkup(
    React.createElement(DataTableToolbar, {
      searchValue: 'LEI',
      onSearchChange: () => {},
      searchPlaceholder: 'Pesquisar curso...',
    })
  );
  assert.equal(toolbarHtml.includes('Pesquisar curso...'), true);

  const paginationHtml = renderToStaticMarkup(
    React.createElement(DataTablePagination, {
      currentPage: 2,
      lastPage: 4,
      total: 60,
      onPageChange: () => {},
    })
  );
  assert.equal(paginationHtml.includes('Página 2 de 4'), true);
  assert.equal(paginationHtml.includes('Total 60 registo(s)'), true);
});

test('UniLicungoMark and LoginPage render inside Router, QueryClient, Theme, and Auth providers', () => {
  const markHtml = renderToStaticMarkup(React.createElement(UniLicungoMark));
  assert.equal(markHtml.includes('<svg'), true);

  const queryClient = new QueryClient();
  const loginHtml = renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(
        ThemeProvider,
        null,
        React.createElement(
          AuthProvider,
          null,
          React.createElement(
            MemoryRouter,
            { initialEntries: ['/login'] },
            React.createElement(LoginPage)
          )
        )
      )
    )
  );

  assert.equal(loginHtml.includes('Acesso Institucional'), true);
  assert.equal(loginHtml.includes('Esqueceu-se da palavra-passe?'), true);
  assert.equal(NAVIGATION_ITEMS.length, 20);
});
