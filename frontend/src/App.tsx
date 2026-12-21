import { lazy, Suspense, type ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';

import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout/AppShell';
import { NAVIGATION_ITEMS, type NavItem } from '@/config/navigation';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';

// Páginas carregadas sob demanda
const AccountPage = lazy(() =>
  import('@/pages/AccountPage').then((m) => ({ default: m.AccountPage }))
);

const AssignmentsPage = lazy(() =>
  import('@/pages/AssignmentsPage').then((m) => ({ default: m.AssignmentsPage }))
);

const AuditVersionsPage = lazy(() =>
  import('@/pages/AuditVersionsPage').then((m) => ({ default: m.AuditVersionsPage }))
);

const AvailabilityPage = lazy(() =>
  import('@/pages/AvailabilityPage').then((m) => ({ default: m.AvailabilityPage }))
);

const ClassesPage = lazy(() =>
  import('@/pages/ClassesPage').then((m) => ({ default: m.ClassesPage }))
);

const CoursesPage = lazy(() =>
  import('@/pages/CoursesPage').then((m) => ({ default: m.CoursesPage }))
);

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);

const DepartmentsPage = lazy(() =>
  import('@/pages/DepartmentsPage').then((m) => ({ default: m.DepartmentsPage }))
);

const ForgotPasswordPage = lazy(() =>
  import('@/pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);

const FoundationModulePage = lazy(() =>
  import('@/pages/FoundationModulePage').then((m) => ({ default: m.FoundationModulePage }))
);

const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);

const PeriodsPage = lazy(() =>
  import('@/pages/PeriodsPage').then((m) => ({ default: m.PeriodsPage }))
);

const PublicationsPage = lazy(() =>
  import('@/pages/PublicationsPage').then((m) => ({ default: m.PublicationsPage }))
);

const PublicPortalPage = lazy(() =>
  import('@/pages/PublicPortalPage').then((m) => ({ default: m.PublicPortalPage }))
);

const ReportsPage = lazy(() =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);

const ResetPasswordPage = lazy(() =>
  import('@/pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);

const RolesPermissionsPage = lazy(() =>
  import('@/pages/RolesPermissionsPage').then((m) => ({ default: m.RolesPermissionsPage }))
);

const RoomsPage = lazy(() =>
  import('@/pages/RoomsPage').then((m) => ({ default: m.RoomsPage }))
);

const ScheduleBuilderPage = lazy(() =>
  import('@/pages/ScheduleBuilderPage').then((m) => ({ default: m.ScheduleBuilderPage }))
);

const ScheduleConsultationPage = lazy(() =>
  import('@/pages/ScheduleConsultationPage').then((m) => ({ default: m.ScheduleConsultationPage }))
);

const SemestersPage = lazy(() =>
  import('@/pages/SemestersPage').then((m) => ({ default: m.SemestersPage }))
);

const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const SubjectsPage = lazy(() =>
  import('@/pages/SubjectsPage').then((m) => ({ default: m.SubjectsPage }))
);

const TeachersPage = lazy(() =>
  import('@/pages/TeachersPage').then((m) => ({ default: m.TeachersPage }))
);

const UsersManagementPage = lazy(() =>
  import('@/pages/UsersManagementPage').then((m) => ({ default: m.UsersManagementPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function renderModuleElement(item: NavItem): ReactElement {
  switch (item.path) {
    case '/app':
      return <DashboardPage />;

    case '/app/departamentos':
      return <DepartmentsPage />;

    case '/app/cursos':
      return <CoursesPage />;

    case '/app/docentes':
      return <TeachersPage />;

    case '/app/disciplinas':
      return <SubjectsPage />;

    case '/app/turmas':
      return <ClassesPage />;

    case '/app/salas':
      return <RoomsPage />;

    case '/app/semestres':
      return <SemestersPage />;

    case '/app/periodos':
      return <PeriodsPage />;

    case '/app/atribuicoes':
      return <AssignmentsPage />;

    case '/app/disponibilidade':
      return <AvailabilityPage />;

    case '/app/horarios':
      return <ScheduleBuilderPage />;

    case '/app/consulta':
      return <ScheduleConsultationPage />;

    case '/app/publicacoes':
      return <PublicationsPage />;

    case '/app/relatorios':
      return <ReportsPage />;

    case '/app/auditoria':
      return <AuditVersionsPage />;

    case '/app/configuracoes':
      return <SettingsPage />;

    case '/app/utilizadores':
      return <UsersManagementPage />;

    case '/app/perfis':
      return <RolesPermissionsPage />;

    case '/app/conta':
      return <AccountPage />;

    default:
      return <FoundationModulePage module={item} />;
  }
}

function RouteLoadingFallback() {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
      role="status"
      aria-live="polite"
      aria-label="A carregar página"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-muted border-t-primary" />
      <p className="text-sm text-muted-foreground">
        A carregar módulo do SGHUL...
      </p>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<PublicPortalPage />} />

                <Route path="/login" element={<LoginPage />} />

                <Route
                  path="/esqueci-senha"
                  element={<ForgotPasswordPage />}
                />

                <Route
                  path="/redefinir-senha"
                  element={<ResetPasswordPage />}
                />

                {NAVIGATION_ITEMS.map((item) => (
                  <Route
                    key={item.path}
                    path={item.path}
                    element={
                      <ProtectedRoute
                        allowedRoles={item.roles}
                        requiredPermissions={item.requiredPermissions}
                      >
                        <AppShell>
                          {renderModuleElement(item)}
                        </AppShell>
                      </ProtectedRoute>
                    }
                  />
                ))}

                <Route
                  path="*"
                  element={<Navigate to="/" replace />}
                />
              </Routes>
            </Suspense>
          </BrowserRouter>

          <Toaster richColors position="top-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}