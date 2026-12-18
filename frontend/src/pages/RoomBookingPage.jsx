import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import PanoramaViewer from '../components/PanoramaViewer';
import { useAuth } from '../context/AuthContext';

export default function RoomBookingPage() {
  const { user } = useAuth();
  const canApprove = user?.role === 'Admin' || user?.role === 'HOD';

  const [activeTab, setActiveTab] = useState('history'); // history | calendar | new
  const [bookings, setBookings] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters
  const [deptFilter, setDeptFilter] = useState('');
  const [spaceFilter, setSpaceFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // New Booking Form
  const [spaceId, setSpaceId] = useState('');
  const [department, setDepartment] = useState(user?.department || '');
  const [bookingDate, setBookingDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [attendees, setAttendees] = useState(20);
  const [purpose, setPurpose] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [bkRes, spRes] = await Promise.all([
        api.get('/api/bookings/'),
        api.get('/api/spaces/'),
      ]);
      setBookings(bkRes.data);
      setSpaces(spRes.data);
      if (spRes.data.length > 0 && !spaceId) {
        setSpaceId(String(spRes.data[0].id));
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const summary = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return {
      total: bookings.length,
      pending: bookings.filter((b) => b.status === 'Pending').length,
      approved: bookings.filter((b) => b.status === 'Approved').length,
      rejected: bookings.filter((b) => b.status === 'Rejected').length,
      upcoming: bookings.filter(
        (b) => b.booking_date >= today && (b.status === 'Approved' || b.status === 'Pending')
      ).length,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (deptFilter && (b.department || '').toLowerCase() !== deptFilter.toLowerCase()) {
        return false;
      }
      if (spaceFilter && String(b.space_id) !== String(spaceFilter)) {
        return false;
      }
      if (statusFilter && b.status !== statusFilter) {
        return false;
      }
      if (dateFilter && b.booking_date !== dateFilter) {
        return false;
      }
      return true;
    });
  }, [bookings, deptFilter, spaceFilter, statusFilter, dateFilter]);

  const departments = useMemo(() => {
    return Array.from(new Set(bookings.map((b) => b.department).filter(Boolean))).sort();
  }, [bookings]);

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!spaceId) {
      setError('Please select a space.');
      return;
    }
    if (startTime >= endTime) {
      setError('Start time must be earlier than end time.');
      return;
    }
    if (purpose.trim().length < 3) {
      setError('Please enter a booking purpose (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/api/bookings/', {
        space_id: Number(spaceId),
        department: department.trim() || 'General',
        purpose: purpose.trim(),
        expected_attendees: Number(attendees),
        booking_date: bookingDate,
        start_time: startTime,
        end_time: endTime,
      });
      setSuccess(`Booking ${res.data.booking_reference} submitted successfully!`);
      setPurpose('');
      setActiveTab('history');
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (bookingId, action) => {
    setError('');
    setSuccess('');
    try {
      await api.put(`/api/bookings/${bookingId}/${action}`);
      setSuccess(`Booking ${action}d successfully.`);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.detail || `Failed to ${action} booking.`);
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Bookings</h2>
          <p className="section-subtitle">
            Manage room booking requests, approvals, calendar, and history
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      {/* Summary Cards */}
      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        <div className="stat-card">
          <span className="stat-label">Total Bookings</span>
          <strong className="stat-value">{summary.total}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Pending Requests</span>
          <strong className="stat-value">{summary.pending}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Approved</span>
          <strong className="stat-value">{summary.approved}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Rejected</span>
          <strong className="stat-value">{summary.rejected}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Upcoming</span>
          <strong className="stat-value">{summary.upcoming}</strong>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <button
          className={activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('history')}
        >
          Bookings & History
        </button>
        <button
          className={activeTab === 'calendar' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('calendar')}
        >
          Booking Calendar
        </button>
        <button
          className={activeTab === 'new' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('new')}
        >
          New Booking Request
        </button>
      </div>

      {activeTab === 'new' && (
        <div className="card form-card">
          <h3>New Booking Request</h3>
          <form onSubmit={handleCreateBooking}>
            <div className="form-grid">
              <div className="form-group">
                <label>Select Space *</label>
                <select value={spaceId} onChange={(e) => setSpaceId(e.target.value)} required>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.space_name} ({s.room_number}) — Cap: {s.capacity}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Department *</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={user?.role === 'HOD'}
                  required
                />
              </div>
              <div className="form-group">
                <label>Booking Date *</label>
                <input
                  type="date"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Start Time *</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>End Time *</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Expected Attendees *</label>
                <input
                  type="number"
                  min="1"
                  value={attendees}
                  onChange={(e) => setAttendees(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Purpose *</label>
                <input
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="e.g. Department Seminar"
                  required
                />
              </div>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Booking Request'}
              </button>
            </div>
          </form>

          {spaceId && (
            <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid #e2e8f0' }}>
              {(() => {
                const sp = spaces.find((s) => String(s.id) === String(spaceId));
                if (!sp) return null;
                return (
                  <PanoramaViewer
                    panoramaUrl={sp.panorama_url}
                    spaceName={sp.space_name}
                  />
                );
              })()}
            </div>
          )}
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="card">
          <h3 style={{ marginBottom: '0.75rem' }}>Booking Calendar (By Date)</h3>
          {filteredBookings.length === 0 ? (
            <p className="loading-text">No bookings scheduled.</p>
          ) : (
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
              {filteredBookings.map((b) => (
                <div key={b.id} className="stat-card">
                  <span className="stat-label">{b.booking_date} ({b.start_time} – {b.end_time})</span>
                  <strong style={{ fontSize: '1rem' }}>{b.space_name}</strong>
                  <span className="stat-note">{b.purpose} • {b.booked_by_name}</span>
                  <span
                    className={`status-badge ${
                      b.status === 'Approved'
                        ? 'status-active'
                        : b.status === 'Rejected' || b.status === 'Cancelled'
                        ? 'status-inactive'
                        : ''
                    }`}
                    style={{ alignSelf: 'flex-start', marginTop: '0.35rem' }}
                  >
                    {b.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'history' && (
        <>
          <div className="card" style={{ marginBottom: '1.25rem' }}>
            <div className="form-grid">
              <div className="form-group">
                <label>Department</label>
                <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Space</label>
                <select value={spaceFilter} onChange={(e) => setSpaceFilter(e.target.value)}>
                  <option value="">All Spaces</option>
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>{s.space_name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div className="form-group">
                <label>Date</label>
                <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="card table-card">
            {loading ? (
              <p className="loading-text">Loading bookings...</p>
            ) : filteredBookings.length === 0 ? (
              <p className="loading-text">No bookings found.</p>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Booking ID</th>
                      <th>Space & Purpose</th>
                      <th>Date & Time</th>
                      <th>Requested By</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBookings.map((b) => (
                      <tr key={b.id}>
                        <td><strong>{b.booking_reference}</strong></td>
                        <td>
                          <strong>{b.space_name}</strong>
                          <div className="stat-note">{b.purpose} ({b.expected_attendees} attendees)</div>
                        </td>
                        <td>{b.booking_date} ({b.start_time} - {b.end_time})</td>
                        <td>{b.booked_by_name}</td>
                        <td>
                          <span
                            className={`status-badge ${
                              b.status === 'Approved'
                                ? 'status-active'
                                : b.status === 'Rejected' || b.status === 'Cancelled'
                                ? 'status-inactive'
                                : ''
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="action-cell">
                          {canApprove && b.status === 'Pending' && (
                            <>
                              <button
                                className="btn-small btn-success-outline"
                                onClick={() => handleAction(b.id, 'approve')}
                              >
                                Approve
                              </button>
                              <button
                                className="btn-small btn-danger-outline"
                                onClick={() => handleAction(b.id, 'reject')}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {(b.status === 'Pending' || (canApprove && b.status === 'Approved')) && (
                            <button
                              className="btn-small btn-danger-outline"
                              onClick={() => handleAction(b.id, 'cancel')}
                            >
                              Cancel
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
        </>
      )}
    </div>
  );
}
