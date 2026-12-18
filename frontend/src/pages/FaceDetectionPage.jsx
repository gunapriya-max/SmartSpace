import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function FaceDetectionPage() {
  const { user } = useAuth();
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [activeTab, setActiveTab] = useState('registration'); // registration | live | admin
  const [cameraActive, setCameraActive] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const startCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
    } catch {
      setError('Browser camera access was denied or no webcam is available.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleUnavailableAction = (actionName) => {
    setStatusMessage(
      `${actionName}: Backend YuNet/SFace biometric storage & recognition service is currently under development and not enabled in this version. No biometric data was stored.`
    );
  };

  return (
    <div className="page-section">
      <div className="section-header">
        <div>
          <h2>Face Recognition</h2>
          <p className="section-subtitle">
            Optional consent-based biometric registration & identification (separate from YOLOv8 occupancy counting)
          </p>
        </div>
      </div>

      <div className="alert-error" style={{ background: '#fffbeb', color: '#92400e', borderColor: '#fde68a' }}>
        <strong>Status Notice:</strong> Backend YuNet & SFace face recognition endpoints are not enabled in this version. You can preview your local webcam below, but biometric registration and recognition are currently unavailable.
      </div>

      {error && <div className="alert-error">{error}</div>}
      {statusMessage && <div className="alert-success">{statusMessage}</div>}

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <button
          className={activeTab === 'registration' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('registration')}
        >
          My Registration & Consent
        </button>
        <button
          className={activeTab === 'live' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setActiveTab('live')}
        >
          Live Identification
        </button>
        {user?.role === 'Admin' && (
          <button
            className={activeTab === 'admin' ? 'btn-primary' : 'btn-secondary'}
            onClick={() => setActiveTab('admin')}
          >
            Admin Biometric Management
          </button>
        )}
      </div>

      {activeTab === 'registration' && (
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
          <div className="card">
            <h3 style={{ marginBottom: '0.75rem' }}>My Biometric Status</h3>
            <p><strong>Consent Status:</strong> {consentChecked ? 'Consent Checked (Not Submitted)' : 'Not Given'}</p>
            <p style={{ marginTop: '0.4rem' }}><strong>Face Registration:</strong> Not Registered</p>
            <div style={{ marginTop: '1rem' }}>
              <button
                className="btn-small btn-danger-outline"
                onClick={() => {
                  setConsentChecked(false);
                  handleUnavailableAction('Withdraw Consent & Delete Face Data');
                }}
              >
                Withdraw Consent & Delete Face Data
              </button>
            </div>
          </div>

          <div className="card">
            <h3 style={{ marginBottom: '0.75rem' }}>Voluntary Face Registration</h3>
            <div style={{ background: '#0f172a', borderRadius: '8px', height: '200px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '0.75rem', overflow: 'hidden' }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: cameraActive ? 'block' : 'none' }}
              />
              {!cameraActive && <span style={{ color: '#94a3b8' }}>Webcam Preview Inactive</span>}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', marginBottom: '0.75rem' }}>
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              I give explicit consent to process my face for voluntary registration.
            </label>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {!cameraActive ? (
                <button className="btn-secondary" onClick={startCamera}>Start Camera</button>
              ) : (
                <button className="btn-secondary" onClick={stopCamera}>Stop Camera</button>
              )}
              <button
                className="btn-primary"
                disabled={!consentChecked}
                onClick={() => handleUnavailableAction('Register Face')}
              >
                Register Face
              </button>
              <button
                className="btn-secondary"
                onClick={() => handleUnavailableAction('Recognize Face')}
              >
                Recognize Face
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'live' && (
        <div className="card">
          <h3 style={{ marginBottom: '0.5rem' }}>Live Identification</h3>
          <p className="loading-text">
            Live face identification is currently unavailable because backend YuNet/SFace biometric matching is not enabled. Occupancy counting continues to use YOLOv8 full-person detection independently.
          </p>
        </div>
      )}

      {activeTab === 'admin' && user?.role === 'Admin' && (
        <div className="card">
          <h3 style={{ marginBottom: '0.5rem' }}>Admin Biometric Management</h3>
          <p className="loading-text">
            No biometric embeddings or face images are stored in the SQLite database.
          </p>
        </div>
      )}
    </div>
  );
}
