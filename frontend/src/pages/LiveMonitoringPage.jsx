import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function LiveMonitoringPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'Admin' || user?.role === 'HOD';
  const apiBaseUrl = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000');

  const [spaces, setSpaces] = useState([]);
  const [cameras, setCameras] = useState([]);
  const [detectionMap, setDetectionMap] = useState({});
  const [selectedSpaceId, setSelectedSpaceId] = useState('all');

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Recording schedule demo UI state
  const [scheduleFrom, setScheduleFrom] = useState('');
  const [scheduleTo, setScheduleTo] = useState('');
  const [scheduleMsg, setScheduleMsg] = useState('');

  const fetchAll = async () => {
    try {
      const [spRes, camRes, detRes] = await Promise.all([
        api.get('/api/spaces/'),
        api.get('/api/cameras/'),
        api.get('/api/detection/status'),
      ]);
      setSpaces(spRes.data);
      setCameras(camRes.data);
      const map = {};
      detRes.data.forEach((d) => {
        map[d.camera_id] = d;
      });
      setDetectionMap(map);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load monitoring data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 3000);
    return () => clearInterval(interval);
  }, []);

  const cameraBySpace = useMemo(() => {
    const map = {};
    cameras.forEach((c) => {
      if (c.assigned_space_id) {
        map[c.assigned_space_id] = c;
      }
    });
    return map;
  }, [cameras]);

  const visibleSpaces = useMemo(() => {
    if (selectedSpaceId === 'all') return spaces;
    return spaces.filter((s) => String(s.id) === String(selectedSpaceId));
  }, [spaces, selectedSpaceId]);

  const handleConnectAndStartAI = async (cam, space) => {
    setBusyId(space.id);
    setError('');
    setSuccess('');
    try {
      if (cam.status !== 'Online') {
        await api.post(`/api/cameras/${cam.id}/start`);
      }
      await api.post(`/api/detection/${cam.id}/start`);
      setSuccess(`Connected camera and started YOLOv8 AI detection for ${space.space_name}.`);
      fetchAll();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          `Failed to start camera/AI for ${space.space_name}. Check webcam connection.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleStopAI = async (cam, space) => {
    setBusyId(space.id);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/detection/${cam.id}/stop`);
      await api.post(`/api/cameras/${cam.id}/stop`);
      setSuccess(`Stopped AI detection and released camera for ${space.space_name}.`);
      fetchAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to stop AI detection.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteCamera = async (cam) => {
    if (!window.confirm(`Delete camera "${cam.camera_name}"?`)) return;
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/cameras/${cam.id}`);
      setSuccess(`Camera "${cam.camera_name}" deleted.`);
      fetchAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete camera.');
    }
  };

  const handleScreenshot = async (cam) => {
    setError('');
    try {
      const res = await api.get(`/api/cameras/${cam.id}/snapshot`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `smartspace_cam_${cam.id}_snapshot.jpg`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setSuccess('Screenshot captured and downloaded.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to capture screenshot.');
    }
  };

  const handleAssignCameraNav = () => {
    window.history.pushState({}, '', '/cameras');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleSaveSchedule = (e) => {
    e.preventDefault();
    setScheduleMsg(
      'Demo UI Only – Video Recording and Storage Not Implemented.'
    );
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Live Occupancy Monitoring</h2>
          <p className="section-subtitle">
            Real-time YOLOv8 full-person detection and live seat availability per space
          </p>
        </div>
        {canManage && (
          <button className="btn-primary" onClick={handleAssignCameraNav}>
            + Assign Camera
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-group" style={{ maxWidth: '380px' }}>
          <label>Filter Registered Spaces</label>
          <select
            value={selectedSpaceId}
            onChange={(e) => setSelectedSpaceId(e.target.value)}
          >
            <option value="all">Select All Registered Spaces ({spaces.length})</option>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.room_number} — {s.space_name} ({s.department})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <p className="loading-text">Loading spaces and cameras...</p>
      ) : visibleSpaces.length === 0 ? (
        <div className="card">
          <p className="loading-text">No registered spaces found.</p>
        </div>
      ) : (
        <div
          className="stats-grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', marginBottom: '1.5rem' }}
        >
          {visibleSpaces.map((space) => {
            const cam = cameraBySpace[space.id];
            const det = cam ? detectionMap[cam.id] : null;
            const isAiRunning = Boolean(det?.is_running);
            const isCamOnline = cam?.status === 'Online';

            const detectedPeople = det?.person_count ?? 0;
            const capacity = space.capacity || 0;
            const availableSeats = Math.max(0, capacity - detectedPeople);
            const occupancyPct =
              capacity > 0 ? Math.min(100, Math.round((detectedPeople / capacity) * 100)) : 0;

            return (
              <div key={space.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <span className="stat-note">
                      {space.room_number} • {space.department}
                    </span>
                    <h3 style={{ fontSize: '1.1rem', marginTop: '0.15rem' }}>
                      {space.space_name}
                    </h3>
                  </div>
                  <span
                    className={`status-badge ${
                      !cam
                        ? ''
                        : isCamOnline
                        ? 'status-active'
                        : 'status-inactive'
                    }`}
                  >
                    {!cam ? 'No Camera Assigned' : isCamOnline ? 'Online' : 'Camera Disconnected'}
                  </span>
                </div>

                {/* Live Video Preview */}
                <div
                  style={{
                    background: '#0f172a',
                    borderRadius: '8px',
                    height: '200px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {!cam ? (
                    <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                      No Camera Assigned
                    </span>
                  ) : isAiRunning ? (
                    <img
                      src={`${apiBaseUrl}/api/detection/${cam.id}/stream`}
                      alt={`AI Stream ${space.space_name}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : isCamOnline ? (
                    <img
                      src={`${apiBaseUrl}/api/cameras/${cam.id}/stream`}
                      alt={`Live Feed ${space.space_name}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
                      Camera Disconnected
                    </span>
                  )}
                </div>

                {/* Occupancy Stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', textAlign: 'center' }}>
                  <div style={{ background: '#f8fafc', padding: '0.5rem', borderRadius: '6px' }}>
                    <div className="stat-note">Detected</div>
                    <strong>{detectedPeople}</strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.5rem', borderRadius: '6px' }}>
                    <div className="stat-note">Available</div>
                    <strong>{availableSeats}</strong>
                  </div>
                  <div style={{ background: '#f8fafc', padding: '0.5rem', borderRadius: '6px' }}>
                    <div className="stat-note">Capacity</div>
                    <strong>{capacity}</strong>
                  </div>
                </div>

                {/* Occupancy Progress Bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                    <span>Occupancy</span>
                    <strong>{occupancyPct}%</strong>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${occupancyPct}%`,
                        height: '100%',
                        background: occupancyPct >= 90 ? '#dc2626' : occupancyPct >= 70 ? '#f59e0b' : '#2563eb',
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                  {cam && canManage && (
                    <>
                      {!isAiRunning ? (
                        <button
                          className="btn-primary"
                          style={{ padding: '0.4rem 0.75rem', fontSize: '0.82rem' }}
                          onClick={() => handleConnectAndStartAI(cam, space)}
                          disabled={busyId === space.id}
                        >
                          {busyId === space.id ? 'Starting...' : 'Connect & Start AI'}
                        </button>
                      ) : (
                        <button
                          className="btn-secondary"
                          style={{ padding: '0.4rem 0.75rem', fontSize: '0.82rem' }}
                          onClick={() => handleStopAI(cam, space)}
                          disabled={busyId === space.id}
                        >
                          Stop AI
                        </button>
                      )}
                      {isCamOnline && (
                        <button
                          className="btn-small"
                          onClick={() => handleScreenshot(cam)}
                        >
                          Screenshot
                        </button>
                      )}
                      <button
                        className="btn-small"
                        onClick={handleAssignCameraNav}
                      >
                        Configure
                      </button>
                      <button
                        className="btn-small btn-danger-outline"
                        onClick={() => handleDeleteCamera(cam)}
                      >
                        Delete
                      </button>
                    </>
                  )}
                  {!cam && canManage && (
                    <button
                      className="btn-small"
                      onClick={handleAssignCameraNav}
                    >
                      Assign Camera
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recording Schedule - Demo UI Placeholder Only */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3>Recording Schedule</h3>
          <span className="role-badge role-hod">
            Demo UI Only – Video Recording and Storage Not Implemented
          </span>
        </div>
        {scheduleMsg && (
          <div className="alert-success" style={{ marginBottom: '0.75rem' }}>
            {scheduleMsg}
          </div>
        )}
        <form onSubmit={handleSaveSchedule} className="form-grid">
          <div className="form-group">
            <label>From Date/Time</label>
            <input
              type="datetime-local"
              value={scheduleFrom}
              onChange={(e) => setScheduleFrom(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label>To Date/Time</label>
            <input
              type="datetime-local"
              value={scheduleTo}
              onChange={(e) => setScheduleTo(e.target.value)}
            />
          </div>
          <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button type="submit" className="btn-secondary">
              Save Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
