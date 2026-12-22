import { ConfirmProvider, LoadingScreen, Toaster } from "@DarkAuth/ui";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import AdminShell from "@/components/AdminShell";
import AdminLogin from "@/components/Login";
import adminApiService from "@/services/api";
import authService from "@/services/auth";
import { logger } from "@/services/logger";
import AdminOtp from "./pages/AdminOtp";
import AdminUserCreate from "./pages/AdminUserCreate";
import AdminUserEdit from "./pages/AdminUserEdit";
import AdminUsers from "./pages/AdminUsers";
import AuditLogDetail from "./pages/AuditLogDetail";
import AuditLogs from "./pages/AuditLogs";
import Branding from "./pages/Branding";
import Changelog from "./pages/Changelog";
import ClientEdit from "./pages/ClientEdit";
import Clients from "./pages/Clients";
import Dashboard from "./pages/Dashboard";
import EmailTemplates from "./pages/EmailTemplates";
import ErrorPage from "./pages/Error";
import FederationConnections from "./pages/FederationConnections";
import Install from "./pages/Install";
import Keys from "./pages/Keys";
import NotFound from "./pages/NotFound";
import OrganizationCreate from "./pages/OrganizationCreate";
import OrganizationEdit from "./pages/OrganizationEdit";
import OrganizationFederationSetup from "./pages/OrganizationFederationSetup";
import Organizations from "./pages/Organizations";
import Permissions from "./pages/Permissions";
import ResetPassword from "./pages/ResetPassword";
import RoleCreate from "./pages/RoleCreate";
import RoleEdit from "./pages/RoleEdit";
import Roles from "./pages/Roles";
import ScimTokens from "./pages/ScimTokens";
import Settings from "./pages/Settings";
import UserCreate from "./pages/UserCreate";
import UserEdit from "./pages/UserEdit";
import Users from "./pages/Users";

function Providers({ children }: { children: ReactNode }) {
  return (
    <BrowserRouter>
      <ConfirmProvider>{children}</ConfirmProvider>
      <Toaster />
    </BrowserRouter>
  );
}

interface AdminSessionData {
  adminId: string;
  name?: string;
  email?: string;
  role: "read" | "write";
  sessionKey?: string;
  passwordResetRequired?: boolean;
  otpRequired?: boolean;
  otpVerified?: boolean;
}

const App = () => {
  const [adminSession, setAdminSession] = useState<AdminSessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const handleRefreshFailureLimitReached = useCallback(() => {
    setAdminSession(null);
    authService.clearSession();
  }, []);

  const checkAdminSession = useCallback(async () => {
    try {
      const session = await adminApiService.getAdminSession();

      if (session.authenticated && session.adminId) {
        const sessionData: AdminSessionData = {
          adminId: session.adminId,
          name: session.name,
          email: session.email,
          role: session.role || "read",
          passwordResetRequired: !!session.passwordResetRequired,
          otpRequired: !!session.otpRequired,
          otpVerified: !!session.otpVerified,
        };

        setAdminSession(sessionData);
        authService.saveSession(sessionData);

        authService.startSessionRefresh(async () => {
          await adminApiService.getAdminSession();
        }, handleRefreshFailureLimitReached);
      } else {
        authService.clearSession();
      }
    } catch (_error) {
      authService.clearSession();
    } finally {
      setLoading(false);
    }
  }, [handleRefreshFailureLimitReached]);

  useEffect(() => {
    adminApiService.setSessionExpiredCallback(() => {
      setAdminSession(null);
    });
    adminApiService.setServerErrorCallback(() => {
      if (window.location.pathname !== "/error") {
        window.location.href = "/error";
      }
    });

    checkAdminSession();
    return () => {
      authService.stopSessionRefresh();
    };
  }, [checkAdminSession]);

  const handleLogin = (adminData: AdminSessionData) => {
    setAdminSession(adminData);
    authService.saveSession(adminData);
    authService.startSessionRefresh(async () => {
      await adminApiService.getAdminSession();
    }, handleRefreshFailureLimitReached);
  };

  const handleLogout = async () => {
    try {
      await adminApiService.logout();
      setAdminSession(null);
      authService.clearSession();
      window.location.assign("/");
    } catch (error) {
      logger.error(error, "Logout failed");
    }
  };

  if (loading) return <LoadingScreen label="Loading admin panel" />;

  if (!adminSession) {
    return (
      <Providers>
        <Routes>
          <Route path="/install" element={<Install />} />
          <Route path="/error" element={<ErrorPage />} />
          <Route path="/" element={<AdminLogin onLogin={handleLogin} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Providers>
    );
  }

  if (adminSession.passwordResetRequired) {
    return (
      <Providers>
        <Routes>
          <Route path="/reset-password" element={<ResetPassword forced />} />
          <Route path="/error" element={<ErrorPage />} />
          <Route path="*" element={<Navigate to="/reset-password" replace />} />
        </Routes>
      </Providers>
    );
  }

  if (adminSession.otpRequired && !adminSession.otpVerified) {
    return (
      <Providers>
        <Routes>
          <Route path="/otp" element={<AdminOtp />} />
          <Route path="/error" element={<ErrorPage />} />
          <Route path="*" element={<Navigate to="/otp" replace />} />
        </Routes>
      </Providers>
    );
  }

  return (
    <Providers>
      <Routes>
        <Route path="/error" element={<ErrorPage />} />
        <Route
          element={
            <AdminShell
              name={adminSession.name}
              email={adminSession.email}
              onLogout={handleLogout}
            />
          }
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/otp" element={<AdminOtp />} />
          <Route path="/users" element={<Users />} />
          <Route path="/users/new" element={<UserCreate />} />
          <Route path="/users/:sub" element={<UserEdit />} />
          <Route path="/organizations" element={<Organizations />} />
          <Route path="/organizations/new" element={<OrganizationCreate />} />
          <Route path="/organizations/:organizationId" element={<OrganizationEdit />} />
          <Route
            path="/organizations/:organizationId/federation/:connectionId"
            element={<OrganizationFederationSetup />}
          />
          <Route path="/roles" element={<Roles />} />
          <Route path="/roles/new" element={<RoleCreate />} />
          <Route path="/roles/:roleId" element={<RoleEdit />} />
          <Route path="/permissions" element={<Permissions />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/clients/new" element={<ClientEdit mode="create" />} />
          <Route path="/clients/:clientId" element={<ClientEdit />} />
          <Route path="/federation" element={<FederationConnections />} />
          <Route path="/scim" element={<ScimTokens />} />
          <Route path="/keys" element={<Keys />} />
          <Route path="/changelog" element={<Changelog />} />
          <Route path="/audit" element={<AuditLogs />} />
          <Route path="/audit/:id" element={<AuditLogDetail />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/branding" element={<Branding />} />
          <Route path="/settings/admin-users" element={<AdminUsers />} />
          <Route path="/settings/email-templates" element={<EmailTemplates />} />
          <Route path="/settings/admin-users/new" element={<AdminUserCreate />} />
          <Route path="/settings/admin-users/:id/edit" element={<AdminUserEdit />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Providers>
  );
};

export default App;
