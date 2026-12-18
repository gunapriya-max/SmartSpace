import { useState } from 'react';
import api from '../api';
import PanoramaViewer from '../components/PanoramaViewer';
import { useAuth } from '../context/AuthContext';

const FACILITY_OPTIONS = [
  'Projector',
  'Smart Board',
  'White Board',
  'Audio System',
  'Microphone',
  'Air Conditioning',
  'Wi-Fi',
  'Computer Systems',
  'Power Backup',
];

export default function SmartRecommendationsPage() {
  const { user } = useAuth();
  const [spaceType, setSpaceType] = useState('Classroom');
  const [attendees, setAttendees] = useState(30);
  const [department, setDepartment] = useState(user?.department || '');
  const [building, setBuilding] = useState('');
  const [bookingDate, setBookingDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [selectedFacilities, setSelectedFacilities] = useState([]);
  const [purpose, setPurpose] = useState('');

  const [recommendations, setRecommendations] = useState([]);
  const [isExactMatch, setIsExactMatch] = useState(true);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [bookingLoadingId, setBookingLoadingId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const toggleFacility = (fac) => {
    setSelectedFacilities((prev) =>
      prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]
    );
  };

  const handleFind = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setMessage('');

    if (startTime >= endTime) {
      setError('Start time must be earlier than end time.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/recommendations/', {
        space_type: spaceType,
        required_capacity: Number(attendees),
        department: department.trim() || null,
        booking_date: bookingDate,
        start_time: startTime,
        end_time: endTime,
        required_facilities: selectedFacilities,
      });

      let recs = res.data.recommendations || [];
      if (building.trim()) {
        const bq = building.trim().toLowerCase();
        recs = recs.filter((r) =>
          (r.building_name || '').toLowerCase().includes(bq)
        );
      }

      setRecommendations(recs);
      setIsExactMatch(res.data.is_exact_match ?? true);
      setSelectedRoom(null);
      setMessage(
        recs.length > 0
          ? res.data.is_exact_match
            ? `Found ${recs.length} exact matching space(s).`
            : 'No Exact Match Found – Here Are Alternative Rooms'
          : res.data.message || 'No suitable spaces found matching your criteria.'
      );
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to find recommendations.');
    } finally {
      setLoading(false);
    }
  };

  const handleBookSpace = async (rec) => {
    setError('');
    setSuccess('');
    const finalPurpose = purpose.trim() || 'Recommended Space Booking';
    setBookingLoadingId(rec.space_id);
    try {
      const res = await api.post('/api/bookings/', {
        space_id: rec.space_id,
        department: department.trim() || rec.department,
        purpose: finalPurpose,
        expected_attendees: Number(attendees),
        booking_date: bookingDate,
        start_time: startTime,
        end_time: endTime,
      });
      setSuccess(
        `Booking ${res.data.booking_reference} submitted for ${rec.space_name}!`
      );
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create booking.');
    } finally {
      setBookingLoadingId(null);
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Smart Recommendations</h2>
          <p className="section-subtitle">
            Rule-based room recommendations using live capacity, occupancy, facilities, and booking availability
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      <div className="card form-card">
        <form onSubmit={handleFind}>
          <div className="form-grid">
            <div className="form-group">
              <label>Space Type</label>
              <select
                value={spaceType}
                onChange={(e) => setSpaceType(e.target.value)}
              >
                <option value="Classroom">Classroom</option>
                <option value="Computer Lab">Computer Lab</option>
                <option value="Science Lab">Science Lab</option>
                <option value="Electronics Lab">Electronics Lab</option>
                <option value="Seminar Hall">Seminar Hall</option>
                <option value="Auditorium">Auditorium</option>
                <option value="Conference Room">Conference Room</option>
                <option value="Meeting Room">Meeting Room</option>
              </select>
            </div>

            <div className="form-group">
              <label>Number of Attendees *</label>
              <input
                type="number"
                min="1"
                value={attendees}
                onChange={(e) => setAttendees(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label>Preferred Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Computer Science"
                disabled={user?.role === 'HOD'}
              />
            </div>

            <div className="form-group">
              <label>Preferred Building</label>
              <input
                type="text"
                value={building}
                onChange={(e) => setBuilding(e.target.value)}
                placeholder="e.g. Main Block"
              />
            </div>

            <div className="form-group">
              <label>Preferred Date *</label>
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
              <label>Booking Purpose (optional)</label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. AI Workshop"
              />
            </div>
          </div>

          <div style={{ marginTop: '1rem' }}>
            <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.5rem' }}>
              Required Facilities
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
              {FACILITY_OPTIONS.map((fac) => (
                <label
                  key={fac}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.88rem', cursor: 'pointer' }}
                >
                  <input
                    type="checkbox"
                    checked={selectedFacilities.includes(fac)}
                    onChange={() => toggleFacility(fac)}
                  />
                  {fac}
                </label>
              ))}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Searching...' : 'Find Recommended Spaces'}
            </button>
          </div>
        </form>
      </div>

      {(message || recommendations.length > 0) && (
        <div className="page-section" style={{ marginTop: '1.25rem' }}>
          <div style={{ marginBottom: '1rem' }}>
            <h3>
              {isExactMatch ? 'Recommended Spaces' : 'No Exact Match Found – Recommended Alternatives'}
            </h3>
            {message && <p className="section-subtitle">{message}</p>}
          </div>

          {recommendations.length > 0 && (
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
              {recommendations.map((rec, idx) => {
                const scorePct = Math.min(100, Math.round(rec.recommendation_score));
                const isBest = isExactMatch && idx === 0;
                const capOk = rec.capacity >= Number(attendees);
                const reasons = rec.reason ? rec.reason.split(';').map((r) => r.trim()).filter(Boolean) : [];

                return (
                  <div
                    key={rec.space_id}
                    className="card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.85rem',
                      border: isBest ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      marginBottom: 0,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <div>
                        {isBest && (
                          <span className="role-badge role-admin" style={{ marginBottom: '0.35rem', display: 'inline-block' }}>
                            Best Match
                          </span>
                        )}
                        <h3 style={{ fontSize: '1.15rem' }}>
                          {rec.space_name} ({rec.room_number})
                        </h3>
                        <p className="stat-note">
                          {rec.building_name}, Floor {rec.floor_number} • {rec.department}
                        </p>
                      </div>
                      <div style={{ textAlign: 'right', minWidth: '88px' }}>
                        <strong style={{ fontSize: '1.1rem', color: scorePct >= 80 ? '#16a34a' : '#2563eb' }}>
                          {scorePct}% Match
                        </strong>
                        <div style={{ width: '100%', height: '6px', background: '#e2e8f0', borderRadius: '999px', marginTop: '0.25rem', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${scorePct}%`,
                              height: '100%',
                              background: scorePct >= 80 ? '#16a34a' : '#2563eb',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', background: '#f8fafc', padding: '0.55rem 0.75rem', borderRadius: '6px' }}>
                      <span><strong>Capacity:</strong> {rec.capacity} seats</span>
                      <span>
                        <strong>Status:</strong> {rec.availability_status}
                      </span>
                    </div>

                    {/* Available Facilities */}
                    {rec.available_facilities?.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#15803d', marginBottom: '0.35rem' }}>
                          Available Facilities
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {rec.available_facilities.map((f) => (
                            <span
                              key={f}
                              style={{
                                background: '#dcfce7',
                                color: '#15803d',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                              }}
                            >
                              ✓ {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Missing Facilities */}
                    {rec.missing_facilities?.length > 0 && (
                      <div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#b91c1c', marginBottom: '0.35rem' }}>
                          Missing Facilities
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {rec.missing_facilities.map((f) => (
                            <span
                              key={f}
                              style={{
                                background: '#fee2e2',
                                color: '#b91c1c',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                              }}
                            >
                              ✕ {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Why We Recommend This Room */}
                    <div style={{ background: '#f8fafc', padding: '0.65rem 0.8rem', borderRadius: '8px', fontSize: '0.84rem' }}>
                      <strong style={{ display: 'block', marginBottom: '0.3rem', color: '#334155' }}>
                        Why We Recommend This Room
                      </strong>
                      <ul style={{ paddingLeft: '1.1rem', color: '#475569', margin: 0 }}>
                        {reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.25rem' }}>
                      <button
                        className="btn-small"
                        onClick={() => setSelectedRoom(rec)}
                      >
                        Inspect & 360°
                      </button>
                      <button
                        className="btn-primary"
                        style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem', flex: 1 }}
                        onClick={() => handleBookSpace(rec)}
                        disabled={bookingLoadingId === rec.space_id || !capOk}
                      >
                        {!capOk
                          ? 'Insufficient Capacity'
                          : bookingLoadingId === rec.space_id
                          ? 'Booking...'
                          : 'Book Space'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selectedRoom && (
            <div className="card" style={{ marginTop: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h4>Room Inspection: {selectedRoom.space_name}</h4>
                <button className="btn-small" onClick={() => setSelectedRoom(null)}>Close</button>
              </div>
              <PanoramaViewer
                panoramaUrl={selectedRoom.panorama_url}
                spaceName={selectedRoom.space_name}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
