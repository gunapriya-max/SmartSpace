import { useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function SettingsPage() {
  const { user } = useAuth();
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleResetDemo = async () => {
    if (
      !window.confirm(
        'Reset and reseed demo spaces and bookings? Existing user accounts will be preserved.'
      )
    ) {
      return;
    }
    setResetting(true);
    setMessage('');
    setError('');
    try {
      const res = await api.post('/api/demo/reset');
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to reset demo data.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Account Settings</h2>
          <p className="section-subtitle">
            View your profile details and manage application settings
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h3 style={{ marginBottom: '0.75rem' }}>My Profile</h3>
        <div className="form-grid">
          <div>
            <span className="stat-label">Full Name</span>
            <p><strong>{user?.full_name}</strong></p>
          </div>
          <div>
            <span className="stat-label">Email</span>
            <p><strong>{user?.email}</strong></p>
          </div>
          <div>
            <span className="stat-label">Role</span>
            <p><span className={`role-badge role-${user?.role?.toLowerCase()}`}>{user?.role}</span></p>
          </div>
          <div>
            <span className="stat-label">Department</span>
            <p><strong>{user?.department || '—'}</strong></p>
          </div>
          <div>
            <span className="stat-label">Phone</span>
            <p><strong>{user?.phone || '—'}</strong></p>
          </div>
        </div>
      </div>

      {user?.role === 'Admin' && (
        <div className="card">
          <h3 style={{ marginBottom: '0.5rem' }}>Demo Data Management (Admin Only)</h3>
          <p className="section-subtitle" style={{ marginBottom: '1.25rem' }}>
            Reset and reseed sample rooms and bookings in SQLite for demonstration purposes.
          </p>
          <button
            className="btn-primary"
            onClick={handleResetDemo}
            disabled={resetting}
          >
            {resetting ? 'Resetting...' : 'Reset & Reseed Demo Data'}
          </button>
        </div>
      )}
    </div>
  );
}
