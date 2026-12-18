import { useAuth } from '../context/AuthContext';

export default function Layout({ title, currentPath, onNavigate, children }) {
  const { user, logout } = useAuth();

  const dashboardPath =
    user?.role === 'Admin'
      ? '/admin/dashboard'
      : user?.role === 'HOD'
      ? '/hod/dashboard'
      : '/staff/dashboard';

  const navSections = [
    {
      heading: 'OVERVIEW',
      items: [
        { label: 'Dashboard', path: dashboardPath, roles: ['Admin', 'HOD', 'Staff'] },
      ],
    },
    {
      heading: 'CAMPUS MANAGEMENT',
      items: [
        { label: 'Spaces', path: '/spaces', roles: ['Admin', 'HOD', 'Staff'] },
        { label: 'Smart Recommendations', path: '/recommendations', roles: ['Admin', 'HOD', 'Staff'] },
        { label: 'Bookings', path: '/bookings', roles: ['Admin', 'HOD', 'Staff'] },
      ],
    },
    {
      heading: 'MONITORING',
      items: [
        { label: 'Live Monitoring', path: '/monitoring', roles: ['Admin', 'HOD'] },
        { label: 'Camera Management', path: '/cameras', roles: ['Admin'] },
        { label: 'Face Recognition', path: '/face-detection', roles: ['Admin'] },
      ],
    },
    {
      heading: 'ANALYTICS',
      items: [
        { label: 'Analytics & Reports', path: '/reports', roles: ['Admin', 'HOD'] },
      ],
    },
    {
      heading: 'ADMINISTRATION',
      items: [
        { label: 'User Management', path: '/users', roles: ['Admin'] },
      ],
    },
    {
      heading: 'ACCOUNT',
      items: [
        { label: 'Account Settings', path: '/settings', roles: ['Admin', 'HOD', 'Staff'] },
      ],
    },
  ];

  return (
    <div className="dashboard-layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">S</div>
          <div>
            <h2>SmartSpace</h2>
            <span>Campus AI System</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navSections.map((section) => {
            const visibleItems = section.items.filter((item) =>
              item.roles.includes(user?.role)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={section.heading} style={{ marginBottom: '0.75rem' }}>
                <div
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    color: '#64748b',
                    padding: '0.35rem 1rem',
                    letterSpacing: '0.06em',
                  }}
                >
                  {section.heading}
                </div>
                {visibleItems.map((item) => (
                  <button
                    key={item.path}
                    className={`nav-item ${currentPath === item.path ? 'active' : ''}`}
                    style={{ width: '100%' }}
                    onClick={() => onNavigate(item.path)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            className="logout-btn"
            onClick={() => {
              logout();
              onNavigate('/login');
            }}
          >
            Logout
          </button>
        </div>
      </aside>

      <div className="main-wrapper">
        <header className="top-header">
          <h1>{title}</h1>
          <div className="user-profile">
            <div className="user-info">
              <span className="user-name">{user?.full_name}</span>
              <span className="user-dept">{user?.department || 'Campus'}</span>
            </div>
            <span className={`role-badge role-${user?.role?.toLowerCase()}`}>
              {user?.role}
            </span>
          </div>
        </header>

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
