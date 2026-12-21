import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types/api';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
  requiredPermissions?: string[];
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermissions,
}: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-8">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/app" replace />;
  }

  if (
    user.role !== 'admin' &&
    requiredPermissions &&
    requiredPermissions.length > 0 &&
    Array.isArray(user.permissions) &&
    user.permissions.length > 0
  ) {
    const hasAnyPermission = requiredPermissions.some((perm) =>
      user.permissions?.includes(perm)
    );
    if (!hasAnyPermission) {
      return <Navigate to="/app" replace />;
    }
  }

  return <>{children}</>;
}
