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

const REPORT_TYPES = [
  { value: 'spaces', label: 'Space / Room Inventory Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'users', label: 'User / Staff Report', roles: ['Admin'] },
  { value: 'cameras', label: 'Camera Status Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'occupancy', label: 'Occupancy Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'bookings', label: 'Room Booking Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'alerts', label: 'Occupancy Alert Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'daily', label: 'Daily Summary Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'weekly', label: 'Weekly Summary Report', roles: ['Admin', 'HOD', 'Staff'] },
  { value: 'monthly', label: 'Monthly Summary Report', roles: ['Admin', 'HOD', 'Staff'] },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const availableReports = REPORT_TYPES.filter((r) => r.roles.includes(user?.role));

  const [reportType, setReportType] = useState('spaces');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [department, setDepartment] = useState('');
  const [spaceType, setSpaceType] = useState('');
  const [bookingStatus, setBookingStatus] = useState('');
  const [cameraStatus, setCameraStatus] = useState('');

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [dbSummary, setDbSummary] = useState(null);
  const [backingUp, setBackingUp] = useState(false);

  const [occupancyChart, setOccupancyChart] = useState([]);
  const [bookingChart, setBookingChart] = useState([]);
  const [deptChart, setDeptChart] = useState([]);
  const [trendChart, setTrendChart] = useState([]);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchDbSummary = async () => {
    try {
      const [sumRes, occRes, bkRes, spRes, trRes] = await Promise.all([
        api.get('/api/reports/summary'),
        api.get('/api/dashboard/occupancy'),
        api.get('/api/dashboard/bookings'),
        api.get('/api/dashboard/spaces'),
        api.get('/api/dashboard/trends?range_type=30d'),
      ]);
      setDbSummary(sumRes.data);
      setOccupancyChart(occRes.data);
      setBookingChart(bkRes.data);
      setDeptChart(spRes.data.department_usage || []);
      setTrendChart(trRes.data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchDbSummary();
  }, []);

  const buildQueryParams = () => {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    if (department) params.append('department', department);
    if (spaceType) params.append('space_type', spaceType);
    if (bookingStatus) params.append('booking_status', bookingStatus);
    if (cameraStatus) params.append('camera_status', cameraStatus);
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  };

  const handleGenerateReport = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const qs = buildQueryParams();
      const endpoint = ['daily', 'weekly', 'monthly'].includes(reportType)
        ? `/api/reports/period/${reportType}`
        : `/api/reports/${reportType}${qs}`;
      const res = await api.get(endpoint);
      setRows(res.data);
      setSuccess(`Generated ${res.data.length} record(s).`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to generate report.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError('');
    setSuccess('');
    try {
      const qs = buildQueryParams();
      const res = await api.get(`/api/reports/export/${reportType}${qs}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `smartspace_${reportType}_report.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setSuccess('CSV file downloaded successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const handleBackup = async () => {
    setBackingUp(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/api/reports/backup');
      setSuccess(`Backup created: ${res.data.backup_file}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Database backup failed.');
    } finally {
      setBackingUp(false);
    }
  };

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Reports, CSV Export & Data Management</h2>
          <p className="section-subtitle">
            Generate filtered reports, export CSV files, and manage SQLite backups
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', marginBottom: '1.5rem' }}>
        <div className="card">
          <h3 style={{ marginBottom: '0.75rem' }}>Space Occupancy vs Capacity</h3>
          {occupancyChart.length === 0 ? (
            <p className="loading-text">No occupancy data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={occupancyChart}>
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

        <div className="card">
          <h3 style={{ marginBottom: '0.75rem' }}>Booking Statistics</h3>
          {bookingChart.length === 0 ? (
            <p className="loading-text">No booking records available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={bookingChart} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={75} label>
                  {bookingChart.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '0.75rem' }}>Department-wise Usage</h3>
          {deptChart.length === 0 ? (
            <p className="loading-text">No department data available.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={deptChart}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="department" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="spaces" fill="#7c3aed" name="Spaces" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '0.75rem' }}>Occupancy Trends (30 Days)</h3>
          {trendChart.length === 0 ? (
            <p className="loading-text">No historical occupancy records.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={trendChart}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="avg_occupancy" stroke="#2563eb" name="Avg Occupancy" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card form-card">
        <h3>Report Configuration</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Report Type</label>
            <select
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value);
                setRows([]);
              }}
            >
              {availableReports.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>Department</label>
            <input
              type="text"
              placeholder="e.g. CS"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
          </div>

          {reportType === 'spaces' && (
            <div className="form-group">
              <label>Space Type</label>
              <select
                value={spaceType}
                onChange={(e) => setSpaceType(e.target.value)}
              >
                <option value="">All</option>
                <option value="Classroom">Classroom</option>
                <option value="Laboratory">Laboratory</option>
                <option value="Seminar Hall">Seminar Hall</option>
              </select>
            </div>
          )}

          {reportType === 'bookings' && (
            <div className="form-group">
              <label>Booking Status</label>
              <select
                value={bookingStatus}
                onChange={(e) => setBookingStatus(e.target.value)}
              >
                <option value="">All</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          )}

          {reportType === 'cameras' && (
            <div className="form-group">
              <label>Camera Status</label>
              <select
                value={cameraStatus}
                onChange={(e) => setCameraStatus(e.target.value)}
              >
                <option value="">All</option>
                <option value="Online">Online</option>
                <option value="Offline">Offline</option>
              </select>
            </div>
          )}
        </div>

        <div className="form-actions">
          <button
            className="btn-secondary"
            onClick={handleExportCsv}
            disabled={exporting}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            className="btn-primary"
            onClick={handleGenerateReport}
            disabled={loading}
          >
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
        </div>
      </div>

      <div className="card table-card">
        <h3 style={{ marginBottom: '1rem' }}>Report Preview</h3>
        {loading ? (
          <p className="loading-text">Generating report...</p>
        ) : rows.length === 0 ? (
          <p className="loading-text">
            No records to display. Select a report type and click &quot;Generate Report&quot;.
          </p>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, idx) => (
                  <tr key={idx}>
                    {columns.map((col) => (
                      <td key={col}>{String(row[col] ?? '')}</td>
                    ))}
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
          <div>
            <h3>Data Management</h3>
            <p className="section-subtitle">
              SQLite database status and record counts
            </p>
          </div>
          {user?.role === 'Admin' && (
            <button
              className="btn-primary"
              onClick={handleBackup}
              disabled={backingUp}
            >
              {backingUp ? 'Backing up...' : 'Backup Database'}
            </button>
          )}
        </div>

        {dbSummary && (
          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-label">Database Status</span>
              <strong className="stat-value" style={{ fontSize: '1.1rem' }}>
                {dbSummary.database_status}
              </strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Users</span>
              <strong className="stat-value">{dbSummary.total_users}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Spaces</span>
              <strong className="stat-value">{dbSummary.total_spaces}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Cameras</span>
              <strong className="stat-value">{dbSummary.total_cameras}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Bookings</span>
              <strong className="stat-value">{dbSummary.total_bookings}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Occupancy Records</span>
              <strong className="stat-value">
                {dbSummary.total_occupancy_records}
              </strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Alerts</span>
              <strong className="stat-value">{dbSummary.total_alerts}</strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
