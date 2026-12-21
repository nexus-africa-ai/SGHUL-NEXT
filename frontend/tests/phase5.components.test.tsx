import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ThemeProvider } from '../src/contexts/ThemeContext';
import { AssignmentsPage } from '../src/pages/AssignmentsPage';
import { AvailabilityPage } from '../src/pages/AvailabilityPage';
import { ClassesPage } from '../src/pages/ClassesPage';
import { CoursesPage } from '../src/pages/CoursesPage';
import { DepartmentsPage } from '../src/pages/DepartmentsPage';
import { PeriodsPage } from '../src/pages/PeriodsPage';
import { RoomsPage } from '../src/pages/RoomsPage';
import { SemestersPage } from '../src/pages/SemestersPage';
import { SettingsPage } from '../src/pages/SettingsPage';
import { SubjectsPage } from '../src/pages/SubjectsPage';
import { TeachersPage } from '../src/pages/TeachersPage';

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

test('All 11 Phase 5 React pages render cleanly inside providers', () => {
  const cases: Array<[React.ReactElement, string]> = [
    [React.createElement(DepartmentsPage), 'Departamentos Académicos'],
    [React.createElement(CoursesPage), 'Cursos Académicos'],
    [React.createElement(TeachersPage), 'Corpo Docente'],
    [React.createElement(SubjectsPage), 'Disciplinas e Unidades Curriculares'],
    [React.createElement(ClassesPage), 'Turmas e Regimes'],
    [React.createElement(RoomsPage), 'Salas e Infraestrutura'],
    [React.createElement(PeriodsPage), 'Períodos Horários'],
    [React.createElement(SemestersPage), 'Semestres Lectivos'],
    [React.createElement(AssignmentsPage), 'Atribuições Académicas'],
    [React.createElement(AvailabilityPage), 'Disponibilidade Docente'],
    [React.createElement(SettingsPage), 'Configurações Institucionais'],
  ];

  for (const [component, expectedHeading] of cases) {
    const html = renderWithProviders(component);
    assert.equal(
      html.includes(expectedHeading),
      true,
      `Expected SSR markup to contain "${expectedHeading}"`
    );
  }
});
