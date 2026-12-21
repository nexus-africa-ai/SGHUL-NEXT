import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { UniLicungoMark } from '@/components/layout/UniLicungoMark';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';

export function PublicLayout({ children }: { children: ReactNode }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
          >
            <UniLicungoMark className="h-7 w-7 shrink-0" />
            <span>SGHUL Next Generation</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <Link
              to="/"
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-foreground ${
                location.pathname === '/' ? 'text-foreground underline underline-offset-4' : ''
              }`}
            >
              Consulta Pública
            </Link>
            <Link
              to="/login"
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-foreground ${
                location.pathname === '/login' ? 'text-foreground underline underline-offset-4' : ''
              }`}
            >
              Acesso do Pessoal
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              aria-label="Alternar tema"
            >
              {resolvedTheme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4" />
                  <span>Tema Claro</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  <span>Tema Escuro</span>
                </>
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="md:hidden"
              aria-label="Alternar tema"
            >
              {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <Link
            to={isAuthenticated ? '/app' : '/login'}
            className="inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors bg-primary text-primary-foreground hover:opacity-90"
          >
            {isAuthenticated ? 'Abrir Painel' : 'Entrar'}
          </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>
            SGHUL — Sistema de Gestão de Horários da Universidade Licungo
          </span>
          <span>Gestão Inteligente · Horários Eficientes · Universidade Conectada</span>
        </div>
      </footer>
    </div>
  );
}
