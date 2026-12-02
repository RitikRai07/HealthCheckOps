import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { DashboardProvider } from "@/context/DashboardContext";

import LandingPage from "@/pages/LandingPage";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import ForgotPasswordPage from "@/pages/ForgotPasswordPage";

import DashboardLayout from "@/components/layout/DashboardLayout";
import OverviewPage from "@/pages/dashboard/OverviewPage";
import ServersPage from "@/pages/dashboard/ServersPage";
import ServerDetailPage from "@/pages/dashboard/ServerDetailPage";
import LiveMonitoringPage from "@/pages/dashboard/LiveMonitoringPage";
import ServiceHealthPage from "@/pages/dashboard/ServiceHealthPage";
import IncidentsPage from "@/pages/dashboard/IncidentsPage";
import AutoRecoveryPage from "@/pages/dashboard/AutoRecoveryPage";
import TerraformPage from "@/pages/dashboard/TerraformPage";
import PuppetPage from "@/pages/dashboard/PuppetPage";
import NagiosPage from "@/pages/dashboard/NagiosPage";
import AnsiblePage from "@/pages/dashboard/AnsiblePage";
import SimulationLabPage from "@/pages/dashboard/SimulationLabPage";
import AnalyticsReportsPage from "@/pages/dashboard/AnalyticsReportsPage";
import SystemLogsPage from "@/pages/dashboard/SystemLogsPage";
import NotificationsPage from "@/pages/dashboard/NotificationsPage";
import ArchitecturePage from "@/pages/dashboard/ArchitecturePage";
import SettingsPage from "@/pages/dashboard/SettingsPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#05070B] text-slate-300 text-sm">
        Loading HealthCheckOps control plane...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <DashboardProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<OverviewPage />} />
                  <Route path="servers" element={<ServersPage />} />
                  <Route path="servers/:id" element={<ServerDetailPage />} />
                  <Route path="monitoring" element={<LiveMonitoringPage />} />
                  <Route path="services" element={<ServiceHealthPage />} />
                  <Route path="incidents" element={<IncidentsPage />} />
                  <Route path="recovery" element={<AutoRecoveryPage />} />
                  <Route path="terraform" element={<TerraformPage />} />
                  <Route path="puppet" element={<PuppetPage />} />
                  <Route path="nagios" element={<NagiosPage />} />
                  <Route path="ansible" element={<AnsiblePage />} />
                  <Route path="simulation" element={<SimulationLabPage />} />
                  <Route path="analytics" element={<AnalyticsReportsPage />} />
                  <Route path="logs" element={<SystemLogsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="architecture" element={<ArchitecturePage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </DashboardProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
