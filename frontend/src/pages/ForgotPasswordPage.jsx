import { useState } from 'react';
import api from '../api';

export default function ForgotPasswordPage({ onNavigate }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/forgot-password', {
        email: email.trim(),
      });
      setSuccess(res.data.message);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Unable to process request. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo">
            <span className="logo-badge">S</span>
            <span className="logo-text">SmartSpace</span>
          </div>
          <p className="login-subtitle">Reset Your Password</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form" noValidate>
          {error && <div className="alert-error">{error}</div>}
          {success && <div className="alert-success">{success}</div>}

          <div className="form-group">
            <label htmlFor="reset-email">Registered Email Address</label>
            <input
              id="reset-email"
              type="email"
              placeholder="e.g. staff@smartspace.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <button type="submit" className="btn-primary btn-full" disabled={loading}>
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        <div className="login-footer">
          <button
            type="button"
            className="toggle-password-btn"
            style={{ position: 'static' }}
            onClick={() => onNavigate('/login')}
          >
            Back to Sign In
          </button>
        </div>
      </div>
    </div>
  );
}
