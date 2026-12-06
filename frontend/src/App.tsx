import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  StaffProtectedRoute,
  StudentProtectedRoute,
} from './components/ProtectedRoutes';
import { ToastProvider } from './components/ToastProvider';
import { StaffAuthProvider } from './contexts/StaffAuthContext';
import { StudentAuthProvider } from './contexts/StudentAuthContext';
import { LandingPage } from './pages/LandingPage';
import { AdminApplicationsPage } from './pages/admin/AdminApplicationsPage';
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage';
import { AdminBranchHodPage } from './pages/admin/AdminBranchHodPage';
import { AdminBranchesPage } from './pages/admin/AdminBranchesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminGateLogsPage } from './pages/admin/AdminGateLogsPage';
import { AdminNotificationsPage } from './pages/admin/AdminNotificationsPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { AdminStaffDirectoryPage } from './pages/admin/AdminStaffDirectoryPage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { HodApplicationDetailPage } from './pages/hod/HodApplicationDetailPage';
import { HodDashboardPage } from './pages/hod/HodDashboardPage';
import { HodGateActivityPage } from './pages/hod/HodGateActivityPage';
import { HodNotificationsPage } from './pages/hod/HodNotificationsPage';
import { HodPendingPage } from './pages/hod/HodPendingPage';
import { HodProfilePage } from './pages/hod/HodProfilePage';
import { HodStatusListPage } from './pages/hod/HodStatusListPage';
import { FeatureUnavailablePage } from './pages/FeatureUnavailablePage';
import { StaffLoginPage } from './pages/staff/StaffLoginPage';
import { StudentApplicationDetailPage } from './pages/student/StudentApplicationDetailPage';
import { StudentApplicationsPage } from './pages/student/StudentApplicationsPage';
import { StudentApplyPage } from './pages/student/StudentApplyPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentForgotPasswordPage } from './pages/student/StudentForgotPasswordPage';
import { StudentLoginPage } from './pages/student/StudentLoginPage';
import { StudentNotificationsPage } from './pages/student/StudentNotificationsPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentSettingsPage } from './pages/student/StudentSettingsPage';
import { StudentSignupPage } from './pages/student/StudentSignupPage';
import { WatchmanDashboardPage } from './pages/watchman/WatchmanDashboardPage';
import { WatchmanExitsPage } from './pages/watchman/WatchmanExitsPage';
import { WatchmanHistoryPage } from './pages/watchman/WatchmanHistoryPage';
import { WatchmanReturnsPage } from './pages/watchman/WatchmanReturnsPage';
export function App() {
  return (
    <ToastProvider>
      <StudentAuthProvider>
        <StaffAuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Entry & Auth Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/student/login" element={<StudentLoginPage />} />
              <Route path="/student/signup" element={<StudentSignupPage />} />
              <Route
                path="/student/forgot-password"
                element={<StudentForgotPasswordPage />}
              />
              <Route path="/staff/login" element={<StaffLoginPage />} />

              {/* Protected Student Portal */}
              <Route
                path="/student/dashboard"
                element={
                  <StudentProtectedRoute>
                    <StudentDashboardPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/profile"
                element={
                  <StudentProtectedRoute>
                    <StudentProfilePage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/apply"
                element={
                  <StudentProtectedRoute>
                    <StudentApplyPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/applications"
                element={
                  <StudentProtectedRoute>
                    <StudentApplicationsPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/applications/:id"
                element={
                  <StudentProtectedRoute>
                    <StudentApplicationDetailPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/notifications"
                element={
                  <StudentProtectedRoute>
                    <StudentNotificationsPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/settings"
                element={
                  <StudentProtectedRoute>
                    <StudentSettingsPage />
                  </StudentProtectedRoute>
                }
              />
              <Route
                path="/student/pass/:applicationId"
                element={
                  <StudentProtectedRoute>
                    <FeatureUnavailablePage
                      title="Digital Pass"
                      backTo="/student/applications"
                      backLabel="Back to applications"
                    />
                  </StudentProtectedRoute>
                }
              />

              {/* Protected Admin Portal (12 dedicated pages) */}
              <Route
                path="/staff/admin/dashboard"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboardPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/staff"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminStaffDirectoryPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/hods"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminStaffDirectoryPage lockedRole="HOD" />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/watchmen"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminStaffDirectoryPage lockedRole="WATCHMAN" />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/students"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminStudentsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/branches"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminBranchesPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/branch-hod-assignments"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminBranchHodPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/applications"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminApplicationsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/gate-logs"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminGateLogsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/notifications"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminNotificationsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/audit-logs"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminAuditLogsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/admin/settings"
                element={
                  <StaffProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminSettingsPage />
                  </StaffProtectedRoute>
                }
              />

              {/* Protected HOD Portal (8 dedicated pages) */}
              <Route
                path="/staff/hod/dashboard"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodDashboardPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/applications/pending"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodPendingPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/applications/approved"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodStatusListPage mode="APPROVED" />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/applications/rejected"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodStatusListPage mode="REJECTED" />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/applications/:id"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodApplicationDetailPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/gate-activity"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodGateActivityPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/notifications"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodNotificationsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/hod/profile"
                element={
                  <StaffProtectedRoute allowedRoles={['HOD']}>
                    <HodProfilePage />
                  </StaffProtectedRoute>
                }
              />

              {/* Protected Watchman Portal */}
              <Route
                path="/staff/watchman/dashboard"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <WatchmanDashboardPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/watchman/scanner"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <FeatureUnavailablePage
                      title="QR Scanner"
                      backTo="/staff/watchman/dashboard"
                      backLabel="Back to gate dashboard"
                    />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/watchman/verify"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <FeatureUnavailablePage
                      title="Pass Verification"
                      backTo="/staff/watchman/dashboard"
                      backLabel="Back to gate dashboard"
                    />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/watchman/exits"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <WatchmanExitsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/watchman/returns"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <WatchmanReturnsPage />
                  </StaffProtectedRoute>
                }
              />
              <Route
                path="/staff/watchman/history"
                element={
                  <StaffProtectedRoute allowedRoles={['WATCHMAN']}>
                    <WatchmanHistoryPage />
                  </StaffProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </StaffAuthProvider>
      </StudentAuthProvider>
    </ToastProvider>
  );
}

export default App;
