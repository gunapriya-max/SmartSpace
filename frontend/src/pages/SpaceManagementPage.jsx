import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const SPACE_TYPES = [
  'Classroom',
  'Computer Lab',
  'Science Lab',
  'Electronics Lab',
  'Seminar Hall',
  'Auditorium',
  'Conference Room',
  'Meeting Room',
  'Library',
  'Digital Library',
  'Research Lab',
  'Faculty Room',
  'Discussion Room',
  'Innovation Centre',
];

const FACILITY_GROUPS = [
  {
    category: 'Audio / Visual',
    items: ['Projector', 'Smart Board', 'White Board', 'Audio System', 'Microphone'],
  },
  {
    category: 'Comfort & Connectivity',
    items: ['Air Conditioning', 'Wi-Fi', 'Power Backup'],
  },
  {
    category: 'Computing',
    items: ['Computer Systems'],
  },
];

const EMPTY_FORM = {
  space_name: '',
  space_type: 'Classroom',
  building_name: '',
  floor_number: '',
  room_number: '',
  capacity: 30,
  department: '',
  facilities: '',
  description: '',
  is_active: true,
};

export default function SpaceManagementPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'Admin' || user?.role === 'HOD';

  const [spaces, setSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('name_asc');
  const [viewingSpace, setViewingSpace] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingSpace, setEditingSpace] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [panoramaFile, setPanoramaFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchSpaces = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/spaces/');
      setSpaces(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load spaces.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSpaces();
  }, []);

  const departments = useMemo(() => {
    const set = new Set(spaces.map((s) => s.department).filter(Boolean));
    return Array.from(set).sort();
  }, [spaces]);

  const spaceSummary = useMemo(() => {
    const active = spaces.filter((s) => s.is_active).length;
    const totalCap = spaces.reduce((sum, s) => sum + (s.capacity || 0), 0);
    const byType = {};
    spaces.forEach((s) => {
      byType[s.space_type] = (byType[s.space_type] || 0) + 1;
    });
    return {
      total: spaces.length,
      active,
      inactive: spaces.length - active,
      totalCapacity: totalCap,
      byType,
    };
  }, [spaces]);

  const filteredSpaces = useMemo(() => {
    const list = spaces.filter((s) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        s.space_name.toLowerCase().includes(q) ||
        s.room_number.toLowerCase().includes(q);
      const matchesType = !typeFilter || s.space_type === typeFilter;
      const matchesDept = !deptFilter || s.department === deptFilter;
      const matchesStatus =
        !statusFilter ||
        (statusFilter === 'active' && s.is_active) ||
        (statusFilter === 'inactive' && !s.is_active);
      return matchesSearch && matchesType && matchesDept && matchesStatus;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name_asc') return a.space_name.localeCompare(b.space_name);
      if (sortBy === 'cap_desc') return b.capacity - a.capacity;
      if (sortBy === 'cap_asc') return a.capacity - b.capacity;
      return 0;
    });
  }, [spaces, search, typeFilter, deptFilter, statusFilter, sortBy]);

  const canManageSpace = (space) => {
    if (user?.role === 'Admin') return true;
    if (user?.role === 'HOD') {
      return (
        (user.department || '').trim().toLowerCase() ===
        (space.department || '').trim().toLowerCase()
      );
    }
    return false;
  };

  const openCreateForm = () => {
    setEditingSpace(null);
    setPanoramaFile(null);
    setFormData({
      ...EMPTY_FORM,
      department: user?.role === 'HOD' ? user.department || '' : '',
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const openEditForm = (space) => {
    setEditingSpace(space);
    setPanoramaFile(null);
    setFormData({
      space_name: space.space_name,
      space_type: space.space_type,
      building_name: space.building_name,
      floor_number: space.floor_number,
      room_number: space.room_number,
      capacity: space.capacity,
      department: space.department,
      facilities: space.facilities || '',
      description: space.description || '',
      panorama_url: space.panorama_url || '',
      is_active: space.is_active,
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (
      !formData.space_name.trim() ||
      !formData.building_name.trim() ||
      !formData.floor_number.trim() ||
      !formData.room_number.trim() ||
      !formData.department.trim()
    ) {
      setError('Please fill in all required fields.');
      return;
    }

    const cap = Number(formData.capacity);
    if (!Number.isInteger(cap) || cap < 1) {
      setError('Capacity must be a positive whole number.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        space_name: formData.space_name.trim(),
        space_type: formData.space_type,
        building_name: formData.building_name.trim(),
        floor_number: formData.floor_number.trim(),
        room_number: formData.room_number.trim(),
        capacity: cap,
        department: formData.department.trim(),
        facilities: formData.facilities.trim() || null,
        description: formData.description.trim() || null,
        is_active: formData.is_active,
      };

      let savedSpaceId = editingSpace?.id;
      if (editingSpace) {
        await api.put(`/api/spaces/${editingSpace.id}`, payload);
      } else {
        const res = await api.post('/api/spaces/', payload);
        savedSpaceId = res.data.id;
      }

      if (panoramaFile && savedSpaceId) {
        const fd = new FormData();
        fd.append('file', panoramaFile);
        await api.post(`/api/spaces/${savedSpaceId}/panorama`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      setSuccess(
        editingSpace ? 'Space updated successfully.' : 'Space created successfully.'
      );
      setPanoramaFile(null);
      setShowForm(false);
      fetchSpaces();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save space.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (space) => {
    if (!window.confirm(`Delete "${space.space_name}" (${space.room_number})?`)) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/spaces/${space.id}`);
      setSuccess('Space deleted successfully.');
      fetchSpaces();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete space.');
    }
  };

  const handleToggleSpaceStatus = async (space) => {
    setError('');
    setSuccess('');
    try {
      await api.put(`/api/spaces/${space.id}`, { is_active: !space.is_active });
      setSuccess(
        `Space "${space.space_name}" ${space.is_active ? 'deactivated' : 'activated'}.`
      );
      fetchSpaces();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update space status.');
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Space Management</h2>
          <p className="section-subtitle">
            View and manage campus classrooms, laboratories, and seminar halls
          </p>
        </div>
        {canManage && (
          <button className="btn-primary" onClick={openCreateForm}>
            + Add Space
          </button>
        )}
      </div>

      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="stat-card">
          <span className="stat-label">Total Spaces</span>
          <strong className="stat-value">{spaceSummary.total}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Active Spaces</span>
          <strong className="stat-value">{spaceSummary.active}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Inactive Spaces</span>
          <strong className="stat-value">{spaceSummary.inactive}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total Capacity</span>
          <strong className="stat-value">{spaceSummary.totalCapacity}</strong>
        </div>
      </div>

      {Object.keys(spaceSummary.byType).length > 0 && (
        <div className="card" style={{ marginBottom: '1.25rem', padding: '1rem 1.25rem' }}>
          <strong style={{ fontSize: '0.85rem', color: '#64748b', display: 'block', marginBottom: '0.5rem' }}>
            Space Type Distribution
          </strong>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {Object.entries(spaceSummary.byType).map(([type, count]) => (
              <span key={type} className="role-badge role-admin">
                {type}: {count}
              </span>
            ))}
          </div>
        </div>
      )}

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      {showForm && canManage && (
        <div className="card form-card">
          <h3>{editingSpace ? 'Edit Space' : 'Add New Space'}</h3>
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label>Space Name *</label>
                <input
                  type="text"
                  value={formData.space_name}
                  onChange={(e) =>
                    setFormData({ ...formData, space_name: e.target.value })
                  }
                  placeholder="e.g. AI & Robotics Lab"
                  required
                />
              </div>

              <div className="form-group">
                <label>Space Type *</label>
                <select
                  value={formData.space_type}
                  onChange={(e) =>
                    setFormData({ ...formData, space_type: e.target.value })
                  }
                >
                  {SPACE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Building Name *</label>
                <input
                  type="text"
                  value={formData.building_name}
                  onChange={(e) =>
                    setFormData({ ...formData, building_name: e.target.value })
                  }
                  placeholder="e.g. Main Block"
                  required
                />
              </div>

              <div className="form-group">
                <label>Floor Number *</label>
                <input
                  type="text"
                  value={formData.floor_number}
                  onChange={(e) =>
                    setFormData({ ...formData, floor_number: e.target.value })
                  }
                  placeholder="e.g. 2nd Floor"
                  required
                />
              </div>

              <div className="form-group">
                <label>Room Number *</label>
                <input
                  type="text"
                  value={formData.room_number}
                  onChange={(e) =>
                    setFormData({ ...formData, room_number: e.target.value })
                  }
                  placeholder="e.g. 204"
                  required
                />
              </div>

              <div className="form-group">
                <label>Capacity *</label>
                <input
                  type="number"
                  min="1"
                  value={formData.capacity}
                  onChange={(e) =>
                    setFormData({ ...formData, capacity: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Department *</label>
                <input
                  type="text"
                  value={formData.department}
                  onChange={(e) =>
                    setFormData({ ...formData, department: e.target.value })
                  }
                  placeholder="e.g. Computer Science"
                  disabled={user?.role === 'HOD'}
                  required
                />
              </div>

              <div className="form-group">
                <label>Status</label>
                <select
                  value={formData.is_active ? 'active' : 'inactive'}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      is_active: e.target.value === 'active',
                    })
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.5rem' }}>
                Facilities
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                {FACILITY_GROUPS.map((group) => (
                  <div key={group.category}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      {group.category}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      {group.items.map((fac) => {
                        const selectedList = (formData.facilities || '')
                          .split(',')
                          .map((f) => f.trim())
                          .filter(Boolean);
                        const isChecked = selectedList.some(
                          (f) => f.toLowerCase() === fac.toLowerCase()
                        );
                        return (
                          <label
                            key={fac}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', cursor: 'pointer' }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                const next = isChecked
                                  ? selectedList.filter((f) => f.toLowerCase() !== fac.toLowerCase())
                                  : [...selectedList, fac];
                                setFormData({ ...formData, facilities: next.join(', ') });
                              }}
                            />
                            {fac}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label>Description</label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                placeholder="Optional notes about this space"
              />
            </div>

            <div className="form-group" style={{ marginTop: '1rem' }}>
              <label>360° Room View Image (JPG / PNG)</label>
              <input
                type="file"
                accept="image/jpeg,image/png"
                onChange={(e) => setPanoramaFile(e.target.files?.[0] || null)}
              />
              {editingSpace?.panorama_url && (
                <div style={{ marginTop: '0.5rem' }}>
                  <span className="stat-note">Previously uploaded panorama (upload a new file to replace):</span>
                  <img
                    src={
                      editingSpace.panorama_url.startsWith('/uploads/')
                        ? `${import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')}${editingSpace.panorama_url}`
                        : editingSpace.panorama_url
                    }
                    alt="Current 360° Panorama"
                    style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '6px', marginTop: '0.35rem' }}
                  />
                </div>
              )}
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
                  : editingSpace
                  ? 'Update Space'
                  : 'Create Space'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-grid">
          <div className="form-group">
            <label>Search</label>
            <input
              type="text"
              placeholder="Search by room name or number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Space Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Types</option>
              {SPACE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Department</label>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="form-group">
            <label>Sort By</label>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="name_asc">Name (A–Z)</option>
              <option value="cap_desc">Capacity (High–Low)</option>
              <option value="cap_asc">Capacity (Low–High)</option>
            </select>
          </div>
        </div>
      </div>

      {viewingSpace && (
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3>Space Details: {viewingSpace.space_name}</h3>
            <button className="btn-small" onClick={() => setViewingSpace(null)}>
              Close
            </button>
          </div>
          <p><strong>Type:</strong> {viewingSpace.space_type} | <strong>Department:</strong> {viewingSpace.department}</p>
          <p><strong>Location:</strong> {viewingSpace.building_name}, Floor {viewingSpace.floor_number}, Room {viewingSpace.room_number}</p>
          <p><strong>Capacity:</strong> {viewingSpace.capacity} seats | <strong>Facilities:</strong> {viewingSpace.facilities || 'None'}</p>
          {viewingSpace.panorama_url ? (
            <div style={{ marginTop: '0.75rem' }}>
              <strong>360° Panorama Preview:</strong>
              <img
                src={viewingSpace.panorama_url}
                alt={viewingSpace.space_name}
                style={{ width: '100%', maxHeight: '240px', objectFit: 'cover', borderRadius: '8px', marginTop: '0.4rem' }}
              />
            </div>
          ) : (
            <p className="stat-note" style={{ marginTop: '0.5rem' }}>360° View Not Available</p>
          )}
        </div>
      )}

      <div className="card table-card">
        {loading ? (
          <p className="loading-text">Loading spaces...</p>
        ) : filteredSpaces.length === 0 ? (
          <p className="loading-text">No spaces found.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Space</th>
                  <th>Type</th>
                  <th>Department</th>
                  <th>Location</th>
                  <th>Capacity/Seats</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSpaces.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.space_name}</strong>
                      <div className="stat-note">{s.facilities || '—'}</div>
                    </td>
                    <td>{s.space_type}</td>
                    <td>{s.department}</td>
                    <td>
                      {s.building_name}, Floor {s.floor_number}, Rm {s.room_number}
                    </td>
                    <td>{s.capacity}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          s.is_active ? 'status-active' : 'status-inactive'
                        }`}
                      >
                        {s.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="action-cell">
                      <button
                        className="btn-small"
                        onClick={() => setViewingSpace(s)}
                      >
                        View
                      </button>
                      {canManage && canManageSpace(s) && (
                        <>
                          <button
                            className="btn-small"
                            onClick={() => openEditForm(s)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn-small"
                            onClick={() => handleToggleSpaceStatus(s)}
                          >
                            {s.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            className="btn-small btn-danger-outline"
                            onClick={() => handleDelete(s)}
                          >
                            Delete
                          </button>
                        </>
                      )}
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
