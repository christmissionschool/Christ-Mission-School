import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import type { PermissionKey } from './types';

// Lazy-load admin pages so initial bundle (especially /admin/login) stays small and fast
const DashboardOverviewPage = lazy(() => import('./pages/DashboardOverviewPage').then((m) => ({ default: m.DashboardOverviewPage })));
const AdmissionsPage = lazy(() => import('./pages/AdmissionsPage').then((m) => ({ default: m.AdmissionsPage })));
const ConfirmedStudentsPage = lazy(() => import('./pages/ConfirmedStudentsPage').then((m) => ({ default: m.ConfirmedStudentsPage })));
const ConfirmedStudentProfilePage = lazy(() => import('./pages/ConfirmedStudentProfilePage').then((m) => ({ default: m.ConfirmedStudentProfilePage })));
const AdmissionFormEditorPage = lazy(() => import('./pages/AdmissionFormEditorPage').then((m) => ({ default: m.AdmissionFormEditorPage })));
const SiteEnquiriesPage = lazy(() => import('./pages/SiteEnquiriesPage').then((m) => ({ default: m.SiteEnquiriesPage })));
const VisualEditorPage = lazy(() => import('./pages/VisualEditorPage').then((m) => ({ default: m.VisualEditorPage })));
const MediaManagerPage = lazy(() => import('./pages/MediaManagerPage').then((m) => ({ default: m.MediaManagerPage })));
const NewsManagerPage = lazy(() => import('./pages/NewsManagerPage').then((m) => ({ default: m.NewsManagerPage })));
const SocialLinksPage = lazy(() => import('./pages/SocialLinksPage').then((m) => ({ default: m.SocialLinksPage })));
const StaffUsersPage = lazy(() => import('./pages/StaffUsersPage').then((m) => ({ default: m.StaffUsersPage })));
const CareersPage = lazy(() => import('./pages/CareersPage').then((m) => ({ default: m.CareersPage })));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const LifeAtCmsPage = lazy(() => import('./pages/LifeAtCmsPage').then((m) => ({ default: m.LifeAtCmsPage })));
const AuditLogPage = lazy(() => import('./pages/AuditLogPage').then((m) => ({ default: m.AuditLogPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const PaymentGatewayPage = lazy(() => import('./pages/PaymentGatewayPage').then((m) => ({ default: m.PaymentGatewayPage })));
const AdmissionEntryPage = lazy(() => import('./pages/AdmissionEntryPage').then((m) => ({ default: m.AdmissionEntryPage })));
const PaymentGatewayConfigPage = lazy(() => import('./pages/PaymentGatewayConfigPage').then((m) => ({ default: m.PaymentGatewayConfigPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'An unexpected rendering error occurred.' };
  }
  componentDidCatch(error: Error) {
    console.error('Admin Console ErrorBoundary caught:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#1E3A5F]">Something went wrong</h1>
            <p className="text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-xl bg-[#1E3A5F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#142845]"
            >
              Reload Admin Console
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#1E3A5F]/20 border-t-[#1E3A5F]" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#1E3A5F]/20 border-t-[#1E3A5F]" />
          <p className="text-xs font-semibold text-slate-500">Loading Admin Console…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

/**
 * Strict RBAC route guard: blocks Admin from accessing any Super Admin route
 * and immediately redirects them to /admin/admissions.
 */
function SuperAdminOnly({
  children,
  silentRedirect = false,
}: {
  children: React.ReactNode;
  silentRedirect?: boolean;
}) {
  const { user, isSuperAdmin } = useAuth();
  const { notify } = useToast();
  const location = useLocation();

  useEffect(() => {
    if (user && !isSuperAdmin && !silentRedirect) {
      notify(
        'Access Restricted (403)',
        'This section is for the Super Admin only.',
        'warning'
      );
    }
  }, [user, isSuperAdmin, silentRedirect, location.pathname, notify]);

  if (!isSuperAdmin) {
    return <Navigate to="/admissions" replace />;
  }

  return <>{children}</>;
}

/** Pages hidden from the Super Admin (e.g. Website Messages, which the admissions desk handles). */
function NotForSuperAdmin({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin } = useAuth();
  if (isSuperAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Route guard for Admin accounts that need a specific permission (Super Admin always passes). */
function RequirePermission({ permission, children }: { permission: PermissionKey; children: React.ReactNode }) {
  const { user, can } = useAuth();
  const { notify } = useToast();
  const allowed = can(permission);
  useEffect(() => {
    if (user && !allowed) {
      notify('Access Restricted (403)', 'Your account has not been given access to this section. Ask the Super Admin.', 'warning');
    }
  }, [user, allowed, notify]);
  if (!allowed) return <Navigate to="/admissions" replace />;
  return <>{children}</>;
}

function PublicOnlyLogin() {
  const { user, loading, isSuperAdmin } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={isSuperAdmin ? '/' : '/admissions'} replace />;
  return <LoginPage />;
}

function FallbackRedirect() {
  const { isSuperAdmin } = useAuth();
  return <Navigate to={isSuperAdmin ? '/' : '/admissions'} replace />;
}

export function App() {
  return (
    <AppErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter basename="/admin">
            <Suspense fallback={<PageFallback />}>
              <Routes>
            <Route path="/login" element={<PublicOnlyLogin />} />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <SuperAdminOnly silentRedirect>
                    <DashboardOverviewPage />
                  </SuperAdminOnly>
                }
              />
              <Route path="admissions/entry" element={<AdmissionEntryPage />} />
              <Route
                path="admissions/form-editor"
                element={
                  <SuperAdminOnly>
                    <AdmissionFormEditorPage />
                  </SuperAdminOnly>
                }
              />
              <Route path="admissions" element={<AdmissionsPage />}>
                <Route path=":applicantId" element={null} />
              </Route>
              <Route path="confirmed-students" element={<ConfirmedStudentsPage />} />
              <Route path="confirmed-students/:studentId" element={<ConfirmedStudentProfilePage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route
                path="website-messages"
                element={
                  <NotForSuperAdmin>
                    <SiteEnquiriesPage />
                  </NotForSuperAdmin>
                }
              />
              <Route
                path="careers"
                element={
                  <SuperAdminOnly>
                    <CareersPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="payments"
                element={
                  <SuperAdminOnly>
                    <PaymentsPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="web-control"
                element={
                  <SuperAdminOnly>
                    <VisualEditorPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="media"
                element={
                  <SuperAdminOnly>
                    <MediaManagerPage />
                  </SuperAdminOnly>
                }
              />
              {/* News and Life at CMS: Super Admin and Admin */}
              <Route
                path="news"
                element={
                  <RequirePermission permission="content.edit">
                    <NewsManagerPage />
                  </RequirePermission>
                }
              />
              <Route
                path="life-at-cms"
                element={
                  <RequirePermission permission="content.edit">
                    <LifeAtCmsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="audit-log"
                element={
                  <SuperAdminOnly>
                    <AuditLogPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="payment-gateway"
                element={
                  <SuperAdminOnly>
                    <PaymentGatewayPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="payment-gateway/:gatewayId"
                element={
                  <SuperAdminOnly>
                    <PaymentGatewayConfigPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="settings"
                element={
                  <SuperAdminOnly>
                    <SettingsPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="social-links"
                element={
                  <SuperAdminOnly>
                    <SocialLinksPage />
                  </SuperAdminOnly>
                }
              />
              <Route
                path="users"
                element={
                  <SuperAdminOnly>
                    <StaffUsersPage />
                  </SuperAdminOnly>
                }
              />
            </Route>
            <Route path="*" element={<FallbackRedirect />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </AppErrorBoundary>
  );
}

export default App;
