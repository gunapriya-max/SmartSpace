import { useEffect, useMemo, useState } from 'react';
import api from '../api';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  role: 'Staff',
  department: '',
  phone: '',
};

export default function UserManagementPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/users/');
      setUsers(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q);
      const matchesRole = !roleFilter || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  const openCreateForm = () => {
    setEditingUser(null);
    setFormData(EMPTY_FORM);
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const openEditForm = (user) => {
    setEditingUser(user);
    setFormData({
      full_name: user.full_name,
      email: user.email,
      password: '',
      role: user.role,
      department: user.department || '',
      phone: user.phone || '',
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!formData.full_name.trim() || !formData.email.trim()) {
      setError('Full name and email are required.');
      return;
    }
    if (!editingUser && formData.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (editingUser && formData.password && formData.password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        full_name: formData.full_name.trim(),
        email: formData.email.trim(),
        role: formData.role,
        department: formData.department.trim() || null,
        phone: formData.phone.trim() || null,
      };

      if (editingUser) {
        if (formData.password) payload.password = formData.password;
        await api.put(`/api/users/${editingUser.id}`, payload);
        setSuccess('User updated successfully.');
      } else {
        payload.password = formData.password;
        await api.post('/api/users/', payload);
        setSuccess('User created successfully.');
      }
      setShowForm(false);
      fetchUsers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save user.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (user) => {
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/users/${user.id}/toggle-status`);
      setSuccess(
        `User ${user.full_name} ${user.is_active ? 'deactivated' : 'activated'}.`
      );
      fetchUsers();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update user status.');
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>User Management</h2>
          <p className="section-subtitle">
            Search, filter, and manage Admin, HOD, and Staff accounts
          </p>
        </div>
        <button className="btn-primary" onClick={openCreateForm}>
          + Add User
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      {showForm && (
        <div className="card form-card">
          <h3>{editingUser ? 'Edit User' : 'Create New User'}</h3>
          <form onSubmit={handleSubmit} className="user-form">
            <div className="form-grid">
              <div className="form-group">
                <label>Full Name *</label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) =>
                    setFormData({ ...formData, full_name: e.target.value })
                  }
                  placeholder="e.g. Dr. Priya Sharma"
                  required
                />
              </div>

              <div className="form-group">
                <label>Email *</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="e.g. priya@smartspace.edu"
                  required
                />
              </div>

              <div className="form-group">
                <label>
                  {editingUser ? 'New Password (optional)' : 'Password *'}
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  placeholder={
                    editingUser ? 'Leave blank to keep current' : 'Min 6 characters'
                  }
                  required={!editingUser}
                />
              </div>

              <div className="form-group">
                <label>Role *</label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({ ...formData, role: e.target.value })
                  }
                >
                  <option value="HOD">HOD</option>
                  <option value="Staff">Staff</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>

              <div className="form-group">
                <label>Department</label>
                <input
                  type="text"
                  value={formData.department}
                  onChange={(e) =>
                    setFormData({ ...formData, department: e.target.value })
                  }
                  placeholder="e.g. Computer Science"
                />
              </div>

              <div className="form-group">
                <label>Phone</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: e.target.value })
                  }
                  placeholder="e.g. +91 9876543210"
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowForm(false)}
                disabled={submitting}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : editingUser
                  ? 'Update User'
                  : 'Create User'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-grid">
          <div className="form-group">
            <label>Search Users</label>
            <input
              type="text"
              placeholder="Search by name, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>Filter by Role</label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="Admin">Admin</option>
              <option value="HOD">HOD</option>
              <option value="Staff">Staff</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card table-card">
        {loading ? (
          <p className="loading-text">Loading users...</p>
        ) : filteredUsers.length === 0 ? (
          <p className="loading-text">No users match your search criteria.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.full_name}</strong>
                      <div className="stat-note">{u.email}</div>
                    </td>
                    <td>
                      <span className={`role-badge role-${u.role.toLowerCase()}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>{u.department || '—'}</td>
                    <td>{u.phone || '—'}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          u.is_active ? 'status-active' : 'status-inactive'
                        }`}
                      >
                        {u.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="action-cell">
                      <button
                        className="btn-small"
                        onClick={() => openEditForm(u)}
                      >
                        Edit
                      </button>
                      <button
                        className={`btn-small ${
                          u.is_active ? 'btn-danger-outline' : 'btn-success-outline'
                        }`}
                        onClick={() => handleToggleStatus(u)}
                      >
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
