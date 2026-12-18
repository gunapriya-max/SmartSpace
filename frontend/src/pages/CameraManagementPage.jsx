import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const CAMERA_TYPES = ['Laptop Webcam', 'USB Camera', 'CCTV / RTSP (Coming Soon)'];

const EMPTY_FORM = {
  camera_name: '',
  camera_type: 'Laptop Webcam',
  device_index: 0,
  assigned_space_id: '',
  location: '',
  is_active: true,
};

export default function CameraManagementPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'Admin' || user?.role === 'HOD';
  const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

  const [cameras, setCameras] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [detectedDevices, setDetectedDevices] = useState([]);
  const [detecting, setDetecting] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingCamera, setEditingCamera] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [previewCamera, setPreviewCamera] = useState(null);
  const [testingConn, setTestingConn] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const [camRes, spaceRes] = await Promise.all([
        api.get('/api/cameras/'),
        api.get('/api/spaces/'),
      ]);
      setCameras(camRes.data);
      setSpaces(spaceRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load cameras.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const spaceMap = useMemo(() => {
    const map = {};
    spaces.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [spaces]);

  const manageableSpaces = useMemo(() => {
    if (user?.role === 'Admin') return spaces;
    if (user?.role === 'HOD') {
      const dept = (user.department || '').trim().toLowerCase();
      return spaces.filter(
        (s) => (s.department || '').trim().toLowerCase() === dept
      );
    }
    return [];
  }, [spaces, user]);

  const canManageCamera = (cam) => {
    if (user?.role === 'Admin') return true;
    if (user?.role === 'HOD') {
      const space = spaceMap[cam.assigned_space_id];
      if (!space) return false;
      return (
        (user.department || '').trim().toLowerCase() ===
        (space.department || '').trim().toLowerCase()
      );
    }
    return false;
  };

  const handleDetectDevices = async () => {
    setDetecting(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.get('/api/cameras/devices/available');
      setDetectedDevices(res.data.devices || []);
      if ((res.data.devices || []).length === 0) {
        setError('No local camera devices detected.');
      } else {
        setSuccess(
          `Detected ${res.data.devices.length} camera device(s) on local backend.`
        );
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to detect camera devices.');
    } finally {
      setDetecting(false);
    }
  };

  const openCreateForm = () => {
    setEditingCamera(null);
    setFormData({
      ...EMPTY_FORM,
      assigned_space_id:
        user?.role === 'HOD' && manageableSpaces.length > 0
          ? String(manageableSpaces[0].id)
          : '',
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const openEditForm = (cam) => {
    setEditingCamera(cam);
    setFormData({
      camera_name: cam.camera_name,
      camera_type: cam.camera_type,
      device_index: cam.device_index,
      assigned_space_id: cam.assigned_space_id ? String(cam.assigned_space_id) : '',
      location: cam.location || '',
      is_active: cam.is_active,
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/api/cameras/test-connection', {
        device_index: Number(formData.device_index),
      });
      if (res.data.connected) {
        setSuccess(res.data.message);
      } else {
        setError(res.data.message);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Connection test failed.');
    } finally {
      setTestingConn(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (formData.camera_type.includes('RTSP')) {
      setError('CCTV / RTSP is a future placeholder (Coming Soon). Please select Laptop Webcam or USB Camera.');
      return;
    }

    if (!formData.camera_name.trim()) {
      setError('Camera name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        camera_name: formData.camera_name.trim(),
        camera_type: formData.camera_type,
        device_index: Number(formData.device_index),
        assigned_space_id: formData.assigned_space_id
          ? Number(formData.assigned_space_id)
          : null,
        location: formData.location.trim() || null,
        is_active: formData.is_active,
      };

      if (editingCamera) {
        await api.put(`/api/cameras/${editingCamera.id}`, payload);
        setSuccess('Camera updated successfully.');
      } else {
        await api.post('/api/cameras/', payload);
        setSuccess('Camera added successfully.');
      }
      setShowForm(false);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save camera.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (cam) => {
    if (!window.confirm(`Delete camera "${cam.camera_name}"?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/cameras/${cam.id}`);
      if (previewCamera?.id === cam.id) setPreviewCamera(null);
      setSuccess('Camera deleted successfully.');
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete camera.');
    }
  };

  const handleStart = async (cam) => {
    setError('');
    setSuccess('');
    try {
      const res = await api.post(`/api/cameras/${cam.id}/start`);
      setSuccess(`Camera "${cam.camera_name}" started.`);
      setPreviewCamera(res.data);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to start camera.');
    }
  };

  const handleStop = async (cam) => {
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/cameras/${cam.id}/stop`);
      setSuccess(`Camera "${cam.camera_name}" stopped.`);
      if (previewCamera?.id === cam.id) setPreviewCamera(null);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to stop camera.');
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Camera Management</h2>
          <p className="section-subtitle">
            Connect local laptop/USB cameras, assign to spaces, and preview live feeds
          </p>
        </div>
        {canManage && (
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              className="btn-secondary"
              onClick={handleDetectDevices}
              disabled={detecting}
            >
              {detecting ? 'Detecting...' : 'Detect Available Cameras'}
            </button>
            <button className="btn-primary" onClick={openCreateForm}>
              + Add Camera
            </button>
          </div>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      {detectedDevices.length > 0 && (
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <h3 style={{ marginBottom: '0.5rem', fontSize: '1rem' }}>
            Detected Local Camera Devices
          </h3>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            {detectedDevices.map((d) => (
              <span key={d.device_index} className="role-badge role-admin">
                Device Index {d.device_index} ({d.in_use ? 'In Use' : 'Available'})
              </span>
            ))}
          </div>
        </div>
      )}

      {showForm && canManage && (
        <div className="card form-card">
          <h3>{editingCamera ? 'Edit Camera' : 'Add New Camera'}</h3>
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="form-group">
                <label>Camera Name *</label>
                <input
                  type="text"
                  value={formData.camera_name}
                  onChange={(e) =>
                    setFormData({ ...formData, camera_name: e.target.value })
                  }
                  placeholder="e.g. Lab 101 Main Cam"
                  required
                />
              </div>

              <div className="form-group">
                <label>Camera Type *</label>
                <select
                  value={formData.camera_type}
                  onChange={(e) =>
                    setFormData({ ...formData, camera_type: e.target.value })
                  }
                >
                  {CAMERA_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Device Index *</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={formData.device_index}
                  onChange={(e) =>
                    setFormData({ ...formData, device_index: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>Assigned Space</label>
                <select
                  value={formData.assigned_space_id}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      assigned_space_id: e.target.value,
                    })
                  }
                >
                  {user?.role === 'Admin' && (
                    <option value="">-- Unassigned --</option>
                  )}
                  {manageableSpaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.space_name} ({s.room_number})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Location</label>
                <input
                  type="text"
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  placeholder="e.g. Front Ceiling"
                />
              </div>

              <div className="form-group">
                <label>Active Status</label>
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

            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleTestConnection}
                disabled={testingConn || submitting || formData.camera_type.includes('RTSP')}
              >
                {testingConn ? 'Testing...' : 'Test Connection'}
              </button>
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
                  : editingCamera
                  ? 'Save Configuration'
                  : 'Add Camera'}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewCamera && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '0.75rem',
            }}
          >
            <h3>Live Camera Preview: {previewCamera.camera_name}</h3>
            <button
              className="btn-small"
              onClick={() => setPreviewCamera(null)}
            >
              Close Preview
            </button>
          </div>
          <div style={{ textAlign: 'center', background: '#0f172a', borderRadius: '8px', padding: '0.5rem' }}>
            <img
              src={`${apiBaseUrl}/api/cameras/${previewCamera.id}/stream`}
              alt={`Live feed for ${previewCamera.camera_name}`}
              style={{ maxWidth: '100%', maxHeight: '420px', borderRadius: '6px' }}
            />
          </div>
        </div>
      )}

      <div className="card table-card">
        {loading ? (
          <p className="loading-text">Loading cameras...</p>
        ) : cameras.length === 0 ? (
          <p className="loading-text">No cameras configured yet.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Camera Name</th>
                  <th>Type</th>
                  <th>Index</th>
                  <th>Assigned Space</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {cameras.map((cam) => {
                  const space = spaceMap[cam.assigned_space_id];
                  const isOnline = cam.status === 'Online';
                  return (
                    <tr key={cam.id}>
                      <td>
                        <strong>{cam.camera_name}</strong>
                      </td>
                      <td>{cam.camera_type}</td>
                      <td>{cam.device_index}</td>
                      <td>
                        {space ? `${space.space_name} (${space.room_number})` : '—'}
                      </td>
                      <td>{cam.location || '—'}</td>
                      <td>
                        <span
                          className={`status-badge ${
                            isOnline ? 'status-active' : 'status-inactive'
                          }`}
                        >
                          {cam.status}
                        </span>
                      </td>
                      <td className="action-cell">
                        {isOnline && (
                          <button
                            className="btn-small"
                            onClick={() => setPreviewCamera(cam)}
                          >
                            Preview
                          </button>
                        )}
                        {canManage && canManageCamera(cam) && (
                          <>
                            {!isOnline ? (
                              <button
                                className="btn-small btn-success-outline"
                                onClick={() => handleStart(cam)}
                              >
                                Start
                              </button>
                            ) : (
                              <button
                                className="btn-small btn-danger-outline"
                                onClick={() => handleStop(cam)}
                              >
                                Stop
                              </button>
                            )}
                            <button
                              className="btn-small"
                              onClick={() => openEditForm(cam)}
                            >
                              Edit
                            </button>
                            <button
                              className="btn-small btn-danger-outline"
                              onClick={() => handleDelete(cam)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
