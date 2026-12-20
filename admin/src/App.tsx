import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardOverviewPage } from './pages/DashboardOverviewPage';
import { AdmissionsPage } from './pages/AdmissionsPage';
import { AdmissionFormEditorPage } from './pages/AdmissionFormEditorPage';
import { WebControlPage } from './pages/WebControlPage';
import { MediaManagerPage } from './pages/MediaManagerPage';
import { NewsManagerPage } from './pages/NewsManagerPage';
import { SocialLinksPage } from './pages/SocialLinksPage';
import { StaffUsersPage } from './pages/StaffUsersPage';
import { CareersPage } from './pages/CareersPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { LifeAtCmsPage } from './pages/LifeAtCmsPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { SettingsPage } from './pages/SettingsPage';
import { PaymentGatewayPage } from './pages/PaymentGatewayPage';
import { PaymentGatewayConfigPage } from './pages/PaymentGatewayConfigPage';
import { ProfilePage } from './pages/ProfilePage';
import type { PermissionKey } from './types';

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
 * Strict RBAC route guard: blocks Admission Admin from accessing any Super Admin route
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
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter basename="/admin">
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
              <Route path="admissions" element={<AdmissionsPage />} />
              <Route path="admissions/:applicantId" element={<AdmissionsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route
                path="admissions/form-editor"
                element={
                  <SuperAdminOnly>
                    <AdmissionFormEditorPage />
                  </SuperAdminOnly>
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
                    <WebControlPage />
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
              {/* News and Life at CMS: Super Admin and Admission Admin */}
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
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
