import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../api';
import { useAuth } from '../context/AuthContext';

const COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed'];

export default function DashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [spacesData, setSpacesData] = useState({
    room_type_distribution: [],
    department_usage: [],
  });
  const [occupancyData, setOccupancyData] = useState([]);
  const [bookingData, setBookingData] = useState([]);
  const [cameraData, setCameraData] = useState([]);
  const [trendsData, setTrendsData] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);

  const [rangeType, setRangeType] = useState('7d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = async () => {
    try {
      const trendParams =
        rangeType === 'custom' && customStart && customEnd
          ? `?range_type=custom&start_date=${customStart}&end_date=${customEnd}`
          : `?range_type=${rangeType}`;

      const [sumRes, spRes, occRes, bkRes, camRes, trRes] = await Promise.all([
        api.get('/api/dashboard/summary'),
        api.get('/api/dashboard/spaces'),
        api.get('/api/dashboard/occupancy'),
        api.get('/api/dashboard/bookings'),
        api.get('/api/dashboard/cameras'),
        api.get(`/api/dashboard/trends${trendParams}`),
      ]);

      setSummary(sumRes.data);
      setSpacesData(spRes.data);
      setOccupancyData(occRes.data);
      setBookingData(bkRes.data);
      setCameraData(camRes.data);
      setTrendsData(trRes.data);
      if (user?.role === 'Admin') {
        api.get('/api/users/').then((uRes) => setAdminUsers(uRes.data)).catch(() => {});
      }
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
    const interval = setInterval(fetchDashboard, 30000);
    return () => clearInterval(interval);
  }, [rangeType, customStart, customEnd]);

  const buildCards = () => {
    if (!summary) return [];
    if (user?.role === 'Admin') {
      const totalHods = adminUsers.filter((u) => u.role === 'HOD').length;
      const totalStaff = adminUsers.filter((u) => u.role === 'Staff').length;
      const activeAccounts = adminUsers.filter((u) => u.is_active).length;
      return [
        { title: 'Total Users', value: summary.total_users ?? adminUsers.length, note: 'Registered accounts' },
        { title: 'Total HODs', value: totalHods, note: 'Head of Department accounts' },
        { title: 'Total Staff', value: totalStaff, note: 'Staff accounts' },
        { title: 'Active Accounts', value: activeAccounts, note: 'Currently enabled' },
        { title: 'Total Spaces', value: summary.total_spaces, note: `${summary.classrooms} Classrooms, ${summary.laboratories} Labs, ${summary.seminar_halls} Halls` },
        { title: 'Active Cameras', value: `${summary.active_cameras} / ${summary.total_cameras}`, note: 'Online / Total' },
        { title: 'Occupied / Available', value: `${summary.occupied_rooms} / ${summary.available_rooms}`, note: `${summary.full_rooms} Full` },
        { title: 'Bookings (P / A / R)', value: `${summary.pending_bookings} / ${summary.approved_bookings} / ${summary.rejected_bookings}`, note: 'Pending / Approved / Rejected' },
      ];
    }
    if (user?.role === 'HOD') {
      return [
        { title: 'Department Spaces', value: summary.total_spaces, note: `${summary.classrooms} Classrooms, ${summary.laboratories} Labs, ${summary.seminar_halls} Halls` },
        { title: 'Dept Cameras Online', value: `${summary.active_cameras} / ${summary.total_cameras}`, note: 'Online / Total' },
        { title: 'Dept Occupancy', value: summary.detected_people, note: `${summary.occupied_rooms} rooms occupied` },
        { title: 'Pending Approvals', value: summary.pending_bookings, note: `${summary.total_bookings} total dept bookings` },
        { title: 'Department Alerts', value: summary.active_alerts, note: 'Unread alerts' },
      ];
    }
    return [
      { title: 'Accessible Spaces', value: summary.total_spaces, note: `${summary.available_rooms} available now` },
      { title: 'Current Occupancy', value: summary.detected_people, note: `${summary.available_seats} seats available` },
      { title: 'My Bookings', value: summary.total_bookings, note: `${summary.pending_bookings} Pending, ${summary.approved_bookings} Approved` },
      { title: 'Occupancy Alerts', value: summary.active_alerts, note: 'Unread alerts' },
    ];
  };

  return (
    <div className="dashboard-content">
      <div className="welcome-banner">
        <div>
          <h2>Welcome, {user?.full_name}</h2>
          <p className="banner-subtitle">{user?.role} Dashboard & Analytics</p>
          <p className="banner-desc">
            Real-time campus space utilization, occupancy trends, and booking insights
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn-secondary" onClick={fetchDashboard}>
            Refresh
          </button>
          {user?.role === 'Admin' && (
            <button className="btn-primary" onClick={() => onNavigate('/users')}>
              Manage Users
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <p className="loading-text">Loading dashboard analytics...</p>
      ) : (
        <>
          <div className="stats-grid" style={{ marginBottom: '1.5rem' }}>
            {buildCards().map((card) => (
              <div key={card.title} className="stat-card">
                <span className="stat-label">{card.title}</span>
                <strong className="stat-value">{card.value}</strong>
                <span className="stat-note">{card.note}</span>
              </div>
            ))}
          </div>

          {user?.role === 'Admin' && (
            <div className="stats-grid" style={{ marginBottom: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h3>Recent User Activity</h3>
                  <button className="btn-small" onClick={() => onNavigate('/users')}>
                    Manage Users
                  </button>
                </div>
                {adminUsers.length === 0 ? (
                  <p className="loading-text">No users found.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Role</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adminUsers.slice(0, 5).map((u) => (
                          <tr key={u.id}>
                            <td>{u.full_name}</td>
                            <td>{u.role}</td>
                            <td>
                              <span className={`status-badge ${u.is_active ? 'status-active' : 'status-inactive'}`}>
                                {u.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="card">
                <h3 style={{ marginBottom: '0.75rem' }}>Quick Navigation</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <button className="btn-secondary" onClick={() => onNavigate('/spaces')}>Spaces</button>
                  <button className="btn-secondary" onClick={() => onNavigate('/bookings')}>Bookings</button>
                  <button className="btn-secondary" onClick={() => onNavigate('/monitoring')}>Live Monitoring</button>
                  <button className="btn-secondary" onClick={() => onNavigate('/cameras')}>Cameras</button>
                  <button className="btn-secondary" onClick={() => onNavigate('/reports')}>Analytics & Reports</button>
                  <button className="btn-secondary" onClick={() => onNavigate('/users')}>User Management</button>
                </div>
              </div>
            </div>
          )}

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <h3>Trend Date Filter</h3>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  value={rangeType}
                  onChange={(e) => setRangeType(e.target.value)}
                  style={{ padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                >
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
                {rangeType === 'custom' && (
                  <>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      style={{ padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    />
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      style={{ padding: '0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                    />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
            {/* 1. Room Type Distribution */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Room Type Distribution</h3>
              {spacesData.room_type_distribution.length === 0 ? (
                <p className="loading-text">No space data available.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={spacesData.room_type_distribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {spacesData.room_type_distribution.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* 2. Occupancy by Space */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Occupancy by Space</h3>
              {occupancyData.length === 0 ? (
                <p className="loading-text">No occupancy data available.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={occupancyData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="space_name" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="occupancy" fill="#2563eb" name="Detected" />
                    <Bar dataKey="capacity" fill="#cbd5e1" name="Capacity" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* 3. Daily Occupancy Trend */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Daily Occupancy Trend</h3>
              {trendsData.length === 0 ? (
                <p className="loading-text">No historical occupancy records in this range.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={trendsData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="avg_occupancy" stroke="#2563eb" name="Avg Occupancy" />
                    <Line type="monotone" dataKey="peak_occupancy" stroke="#dc2626" name="Peak Occupancy" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* 4. Booking Status Distribution */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Booking Status Distribution</h3>
              {bookingData.length === 0 ? (
                <p className="loading-text">No booking records available.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={bookingData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {bookingData.map((_, idx) => (
                        <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* 5. Department-wise Space Usage */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Department-wise Space Usage</h3>
              {spacesData.department_usage.length === 0 ? (
                <p className="loading-text">No department data available.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={spacesData.department_usage}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="department" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="spaces" fill="#7c3aed" name="Spaces" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* 6. Camera Online/Offline Status */}
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Camera Online/Offline Status</h3>
              {cameraData.every((c) => c.value === 0) ? (
                <p className="loading-text">No cameras configured.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={cameraData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="value" fill="#16a34a" name="Cameras" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
