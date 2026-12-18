import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import SpaceManagementPage from './pages/SpaceManagementPage';
import CameraManagementPage from './pages/CameraManagementPage';
import LiveMonitoringPage from './pages/LiveMonitoringPage';
import SpaceAvailabilityPage from './pages/SpaceAvailabilityPage';
import RoomBookingPage from './pages/RoomBookingPage';
import SmartRecommendationsPage from './pages/SmartRecommendationsPage';
import ReportsPage from './pages/ReportsPage';
import Room360ViewPage from './pages/Room360ViewPage';
import FaceDetectionPage from './pages/FaceDetectionPage';
import SettingsPage from './pages/SettingsPage';
import UserManagementPage from './pages/UserManagementPage';
import UnauthorizedPage from './pages/UnauthorizedPage';

function getDashboardForRole(role) {
  if (role === 'Admin') return '/admin/dashboard';
  if (role === 'HOD') return '/hod/dashboard';
  return '/staff/dashboard';
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const [currentPath, setCurrentPath] = useState(
    () => window.location.pathname || '/'
  );

  const navigate = (path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
  };

  useEffect(() => {
    const onPopState = () => setCurrentPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  if (loading) {
    return (
      <div className="full-screen-center">
        <p className="loading-text">Loading SmartSpace...</p>
      </div>
    );
  }

  if (!user) {
    if (currentPath === '/forgot-password') {
      return <ForgotPasswordPage onNavigate={navigate} />;
    }
    if (currentPath === '/reset-password') {
      return <ResetPasswordPage onNavigate={navigate} />;
    }
    if (currentPath !== '/login') {
      window.history.replaceState({}, '', '/login');
    }
    return (
      <LoginPage
        onLoginSuccess={(loggedInUser) =>
          navigate(getDashboardForRole(loggedInUser.role))
        }
        onForgotPassword={() => navigate('/forgot-password')}
      />
    );
  }

  if (currentPath === '/' || currentPath === '/login') {
    const target = getDashboardForRole(user.role);
    window.history.replaceState({}, '', target);
    setCurrentPath(target);
    return null;
  }

  const renderProtectedPage = (allowedRoles, title, element) => {
    if (!allowedRoles.includes(user.role)) {
      return (
        <Layout title="Unauthorized" currentPath={currentPath} onNavigate={navigate}>
          <UnauthorizedPage onBack={() => navigate(getDashboardForRole(user.role))} />
        </Layout>
      );
    }
    return (
      <Layout title={title} currentPath={currentPath} onNavigate={navigate}>
        {element}
      </Layout>
    );
  };

  if (currentPath === '/admin/dashboard') {
    return renderProtectedPage(
      ['Admin'],
      'Admin Dashboard',
      <DashboardPage onNavigate={navigate} />
    );
  }

  if (currentPath === '/hod/dashboard') {
    return renderProtectedPage(
      ['HOD'],
      'HOD Dashboard',
      <DashboardPage onNavigate={navigate} />
    );
  }

  if (currentPath === '/staff/dashboard') {
    return renderProtectedPage(
      ['Staff'],
      'Staff Dashboard',
      <DashboardPage onNavigate={navigate} />
    );
  }

  if (currentPath === '/spaces') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Space Management',
      <SpaceManagementPage />
    );
  }

  if (currentPath === '/cameras') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Camera Management',
      <CameraManagementPage />
    );
  }

  if (currentPath === '/monitoring') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Live Monitoring',
      <LiveMonitoringPage />
    );
  }

  if (currentPath === '/availability') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Room Availability',
      <SpaceAvailabilityPage />
    );
  }

  if (currentPath === '/recommendations') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Smart Recommendations',
      <SmartRecommendationsPage />
    );
  }

  if (currentPath === '/bookings') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Bookings',
      <RoomBookingPage />
    );
  }

  if (currentPath === '/reports') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Reports & Data Management',
      <ReportsPage />
    );
  }

  if (currentPath === '/360-view') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      '360° Room View',
      <Room360ViewPage />
    );
  }

  if (currentPath === '/face-detection') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Face Detection Demo',
      <FaceDetectionPage />
    );
  }

  if (currentPath === '/settings') {
    return renderProtectedPage(
      ['Admin', 'HOD', 'Staff'],
      'Account Settings',
      <SettingsPage />
    );
  }

  if (currentPath === '/users') {
    return renderProtectedPage(
      ['Admin'],
      'User Management',
      <UserManagementPage />
    );
  }

  return (
    <Layout title="Page Not Found" currentPath={currentPath} onNavigate={navigate}>
      <div className="unauthorized-box">
        <h2>404 – Page Not Found</h2>
        <p>The page you requested does not exist.</p>
        <button
          className="btn-primary"
          onClick={() => navigate(getDashboardForRole(user.role))}
        >
          Go to My Dashboard
        </button>
      </div>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
