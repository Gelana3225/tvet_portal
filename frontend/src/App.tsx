import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import DashboardPage from './pages/DashboardPage';
import StudentDashboardHomePage from './pages/StudentDashboardHomePage';
import ProfilePage from './pages/ProfilePage';
import ApplicationDetailPage from './pages/ApplicationDetailPage';
import StudentApplicationPortal from './pages/StudentApplicationPortal';
import AdminLayout from './pages/admin/AdminLayout';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminApplicationsPage from './pages/admin/AdminApplicationsPage';
import AdminApplicationDetailPage from './pages/admin/AdminApplicationDetailPage';
import AdminAdmissionPeriodsPage from './pages/admin/AdminAdmissionPeriodsPage';
import AdminStudentsPage from './pages/admin/AdminStudentsPage';
import './index.css';

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <Router>
          <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          
          {/* Applicant Portal Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          >
            <Route index element={<StudentDashboardHomePage />} />
            <Route path="application" element={<StudentApplicationPortal />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="security" element={<ProfilePage defaultTab="security" />} />
            <Route path="applications" element={<Navigate to="/dashboard/application" replace />} />
            <Route path="applications/new" element={<StudentApplicationPortal />} />
            <Route path="applications/:id" element={<StudentApplicationPortal />} />
            <Route path="applications/legacy/:id" element={<ApplicationDetailPage />} />
          </Route>

          {/* Admin & Registrar Portal Routes */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="applications" element={<AdminApplicationsPage />} />
            <Route path="applications/:id" element={<AdminApplicationDetailPage />} />
            <Route path="students" element={<AdminStudentsPage />} />
            <Route path="admission-periods" element={<AdminAdmissionPeriodsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </ThemeProvider>
  </AuthProvider>
  );
}

export default App;

