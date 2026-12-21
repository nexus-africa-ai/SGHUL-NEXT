import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { UniLicungoMark } from '@/components/layout/UniLicungoMark';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SECTION_LABELS,
  getAuthorizedNavItems,
  groupNavBySection,
} from '@/config/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import { USER_ROLE_LABELS, type User } from '@/types/api';

function formatHeaderScope(user: User | null): string | null {
  if (!user) return null;
  if (user.course) return `Curso: ${user.course.code}`;
  if (user.department) return `Departamento: ${user.department.name}`;
  if (user.teacher) return `Docente: ${user.teacher.code}`;
  return USER_ROLE_LABELS[user.role];
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { resolvedTheme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const visibleNav = getAuthorizedNavItems(user);
  const currentItem =
    visibleNav.find((item) => item.path === location.pathname) ?? visibleNav[0];
  const sections = groupNavBySection(visibleNav);
  const scopeSummary = formatHeaderScope(user);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => {
    const compact = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col">
        <div
          className={cn(
            'flex h-16 items-center border-b border-border',
            compact ? 'justify-center px-2' : 'justify-between px-4'
          )}
        >
          <Link
            to="/app"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 overflow-hidden whitespace-nowrap"
            title="SGHUL Next Generation"
          >
            <UniLicungoMark className="h-7 w-7 shrink-0" />
            {!compact && (
              <span className="font-display text-base font-bold tracking-tight text-foreground truncate">
                SGHUL UniLicungo
              </span>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !compact && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="hidden rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground lg:inline-flex"
                aria-label="Recolher barra lateral"
                title="Recolher barra lateral"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        <nav
          className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
          aria-label="Navegação institucional"
        >
          {compact && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          {sections.map((section) => (
            <div key={section.key} className="space-y-1">
              {!compact && (
                <div className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileOpen(false)}
                    title={compact ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center rounded-md text-sm font-medium transition-colors',
                      compact ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-border p-3 text-xs text-muted-foreground">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            title="Ir para Portal Público"
            className={cn(
              'flex items-center rounded-md py-1.5 font-medium transition-colors hover:text-foreground',
              compact ? 'justify-center px-1' : 'justify-between px-2'
            )}
          >
            {!compact && <span>Portal Público</span>}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar fixa em desktop */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border bg-card transition-[width] duration-150 lg:block',
          collapsed ? 'w-[72px]' : 'w-[264px]'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Drawer móvel */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-card">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Área principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir navegação"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                to="/app"
                className="hidden font-medium text-muted-foreground hover:text-foreground sm:inline whitespace-nowrap"
              >
                SGHUL
              </Link>
              {currentItem && (
                <>
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:inline" />
                  <span className="hidden text-muted-foreground md:inline whitespace-nowrap">
                    {SECTION_LABELS[currentItem.section]}
                  </span>
                  <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground md:inline" />
                </>
              )}
              <span className="truncate font-semibold text-foreground">
                {currentItem?.label ?? 'Painel'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {scopeSummary && (
              <span className="hidden text-xs text-muted-foreground xl:inline whitespace-nowrap">
                {scopeSummary}
              </span>
            )}

            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Alternar modo claro e escuro"
              title={
                resolvedTheme === 'dark'
                  ? 'Mudar para tema claro'
                  : 'Mudar para tema escuro'
              }
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>

            {user && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2 whitespace-nowrap">
                    <UserIcon className="h-4 w-4 shrink-0" />
                    <span className="hidden max-w-[160px] truncate sm:inline">
                      {user.name}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <div className="px-2.5 py-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {USER_ROLE_LABELS[user.role]} · {user.email}
                    </p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate('/app/conta')}>
                    <UserIcon className="h-4 w-4" />
                    <span>A Minha Conta</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate('/')}>
                    <ExternalLink className="h-4 w-4" />
                    <span>Portal Público</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={handleLogout}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Terminar Sessão</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
