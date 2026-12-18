import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { useAuth } from '../context/AuthContext';

export default function Room360ViewPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [spaces, setSpaces] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [panoramaInput, setPanoramaInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Interactive pan & zoom state
  const [panX, setPanX] = useState(0);
  const [zoom, setZoom] = useState(1);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const viewerRef = useRef(null);

  const loadSpaces = async () => {
    try {
      const res = await api.get('/api/spaces/');
      setSpaces(res.data);
      if (res.data.length > 0 && !selectedId) {
        setSelectedId(String(res.data[0].id));
        setPanoramaInput(res.data[0].panorama_url || '');
      }
    } catch {
      setError('Failed to load rooms.');
    }
  };

  useEffect(() => {
    loadSpaces();
  }, []);

  const selectedSpace = spaces.find((s) => String(s.id) === String(selectedId));

  const handleSelectChange = (id) => {
    setSelectedId(id);
    const sp = spaces.find((s) => String(s.id) === String(id));
    setPanoramaInput(sp?.panorama_url || '');
    setPanX(0);
    setZoom(1);
    setMessage('');
    setError('');
  };

  const handleSavePanorama = async (e) => {
    e.preventDefault();
    if (!selectedSpace) return;
    setSaving(true);
    setMessage('');
    setError('');
    try {
      await api.put(`/api/spaces/${selectedSpace.id}`, {
        panorama_url: panoramaInput.trim() || null,
      });
      setMessage('360° Panorama URL updated.');
      loadSpaces();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update panorama URL.');
    } finally {
      setSaving(false);
    }
  };

  const handleFullscreen = () => {
    if (viewerRef.current?.requestFullscreen) {
      viewerRef.current.requestFullscreen();
    }
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>360° Room View</h2>
          <p className="section-subtitle">
            Interactive panoramic room preview (drag to rotate, zoom, and fullscreen)
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="form-grid">
          <div className="form-group">
            <label>Select Room</label>
            <select
              value={selectedId}
              onChange={(e) => handleSelectChange(e.target.value)}
            >
              {spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.space_name} ({s.room_number}) — {s.building_name}
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <form
              onSubmit={handleSavePanorama}
              style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}
            >
              <div className="form-group" style={{ flex: 1, minWidth: '220px' }}>
                <label>Panorama Image URL (Equirectangular)</label>
                <input
                  type="url"
                  placeholder="https://example.com/room-360.jpg"
                  value={panoramaInput}
                  onChange={(e) => setPanoramaInput(e.target.value)}
                />
              </div>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Panorama'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="card">
        {selectedSpace?.panorama_url ? (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.75rem',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <h3>{selectedSpace.space_name} — 360° View</h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  className="btn-small"
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                >
                  Zoom +
                </button>
                <button
                  className="btn-small"
                  onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
                >
                  Zoom -
                </button>
                <button className="btn-small" onClick={handleFullscreen}>
                  Fullscreen
                </button>
              </div>
            </div>

            <div
              ref={viewerRef}
              onMouseDown={(e) => {
                draggingRef.current = true;
                lastXRef.current = e.clientX;
              }}
              onMouseMove={(e) => {
                if (!draggingRef.current) return;
                const dx = e.clientX - lastXRef.current;
                lastXRef.current = e.clientX;
                setPanX((prev) => prev + dx);
              }}
              onMouseUp={() => {
                draggingRef.current = false;
              }}
              onMouseLeave={() => {
                draggingRef.current = false;
              }}
              style={{
                width: '100%',
                height: '420px',
                overflow: 'hidden',
                borderRadius: '10px',
                cursor: 'grab',
                background: '#0f172a',
                position: 'relative',
                userSelect: 'none',
              }}
            >
              <img
                src={selectedSpace.panorama_url}
                alt={`360° Panorama of ${selectedSpace.space_name}`}
                draggable={false}
                style={{
                  height: '100%',
                  width: 'auto',
                  minWidth: '100%',
                  objectFit: 'cover',
                  transform: `translateX(${panX}px) scale(${zoom})`,
                  transition: draggingRef.current ? 'none' : 'transform 0.1s ease-out',
                }}
              />
            </div>
            <p className="section-subtitle" style={{ marginTop: '0.5rem' }}>
              Drag horizontally to rotate the panoramic view. Note: On Vercel, use hosted/bundled panorama URLs since local server storage is temporary.
            </p>
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <h3 style={{ color: '#64748b', marginBottom: '0.5rem' }}>
              360° View Not Available
            </h3>
            <p className="section-subtitle">
              No panoramic image has been associated with{' '}
              <strong>{selectedSpace?.space_name || 'this room'}</strong>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
