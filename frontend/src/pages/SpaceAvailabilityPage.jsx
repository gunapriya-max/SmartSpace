import { useEffect, useMemo, useState } from 'react';
import api from '../api';

const SPACE_TYPES = ['Classroom', 'Laboratory', 'Seminar Hall'];
const STATUS_OPTIONS = [
  'Empty',
  'Available',
  'Almost Full',
  'Full',
  'Occupancy Unknown',
];

export default function SpaceAvailabilityPage() {
  const [rooms, setRooms] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const fetchData = async () => {
    try {
      const [availRes, alertRes] = await Promise.all([
        api.get('/api/availability/'),
        api.get(showHistory ? '/api/alerts/history' : '/api/alerts/'),
      ]);
      setRooms(availRes.data);
      setAlerts(alertRes.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load availability data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, [showHistory]);

  const departments = useMemo(() => {
    const set = new Set(rooms.map((r) => r.department).filter(Boolean));
    return Array.from(set).sort();
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        r.space_name.toLowerCase().includes(q) ||
        r.room_number.toLowerCase().includes(q);
      const matchesDept = !deptFilter || r.department === deptFilter;
      const matchesType = !typeFilter || r.space_type === typeFilter;
      const matchesStatus = !statusFilter || r.room_status === statusFilter;
      return matchesSearch && matchesDept && matchesType && matchesStatus;
    });
  }, [rooms, search, deptFilter, typeFilter, statusFilter]);

  const handleMarkRead = async (alertId) => {
    try {
      await api.put(`/api/alerts/${alertId}/read`);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to mark alert as read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put('/api/alerts/read-all');
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to mark all alerts as read.');
    }
  };

  const getStatusClass = (status) => {
    if (status === 'Empty' || status === 'Available') return 'status-active';
    if (status === 'Full') return 'status-inactive';
    return '';
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Room Availability & Occupancy Alerts</h2>
          <p className="section-subtitle">
            Real-time room occupancy status and automated alerts (auto-refreshes every 10s)
          </p>
        </div>
        <button className="btn-secondary" onClick={fetchData}>
          Refresh Now
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-grid">
          <div className="form-group">
            <label>Search Rooms</label>
            <input
              type="text"
              placeholder="Room name or number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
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
            <label>Room Type</label>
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
            <label>Availability Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card table-card">
        {loading ? (
          <p className="loading-text">Loading room availability...</p>
        ) : filteredRooms.length === 0 ? (
          <p className="loading-text">No rooms match your filters.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Building & Floor</th>
                  <th>Type</th>
                  <th>Capacity</th>
                  <th>Detected</th>
                  <th>Available</th>
                  <th>Occupancy</th>
                  <th>Room Status</th>
                  <th>Camera</th>
                  <th>Last Updated</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.map((r) => (
                  <tr key={r.space_id}>
                    <td>
                      <strong>{r.space_name}</strong> ({r.room_number})
                    </td>
                    <td>
                      {r.building_name} (Floor {r.floor_number})
                    </td>
                    <td>{r.space_type}</td>
                    <td>{r.room_capacity}</td>
                    <td>
                      {r.current_occupancy !== null ? r.current_occupancy : '—'}
                    </td>
                    <td>
                      {r.available_seats !== null ? r.available_seats : '—'}
                    </td>
                    <td>
                      {r.occupancy_percentage !== null
                        ? `${r.occupancy_percentage}%`
                        : '—'}
                    </td>
                    <td>
                      <span
                        className={`status-badge ${getStatusClass(r.room_status)}`}
                      >
                        {r.room_status}
                      </span>
                    </td>
                    <td>{r.camera_status}</td>
                    <td>
                      {r.last_updated
                        ? new Date(r.last_updated).toLocaleTimeString()
                        : 'No data'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <h3>{showHistory ? 'Alert History' : 'Occupancy Alerts'}</h3>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button
              className="btn-secondary"
              onClick={() => setShowHistory((prev) => !prev)}
            >
              {showHistory ? 'Show Recent Alerts' : 'View Alert History'}
            </button>
            <button className="btn-primary" onClick={handleMarkAllRead}>
              Mark All as Read
            </button>
          </div>
        </div>

        {alerts.length === 0 ? (
          <p className="loading-text">No alerts found.</p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Room</th>
                  <th>Message</th>
                  <th>Time</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span
                        className={`status-badge ${
                          a.severity === 'Critical'
                            ? 'status-inactive'
                            : a.severity === 'Warning'
                            ? ''
                            : 'status-active'
                        }`}
                      >
                        {a.severity}
                      </span>
                    </td>
                    <td>{a.space_name || `Space #${a.space_id}`}</td>
                    <td>{a.alert_message}</td>
                    <td>{new Date(a.created_at).toLocaleString()}</td>
                    <td>{a.is_read ? 'Read' : 'Unread'}</td>
                    <td>
                      {!a.is_read && (
                        <button
                          className="btn-small"
                          onClick={() => handleMarkRead(a.id)}
                        >
                          Mark as Read
                        </button>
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
