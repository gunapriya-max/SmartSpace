import { useRef, useState } from 'react';

export default function PanoramaViewer({ panoramaUrl, spaceName }) {
  const apiBaseUrl =
    import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000');
  const resolvedUrl =
    panoramaUrl && panoramaUrl.startsWith('/uploads/')
      ? `${apiBaseUrl}${panoramaUrl}`
      : panoramaUrl;

  const [panX, setPanX] = useState(0);
  const [zoom, setZoom] = useState(1);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const viewerRef = useRef(null);

  if (!panoramaUrl) {
    return (
      <div
        style={{
          background: '#f8fafc',
          border: '1px dashed #cbd5e1',
          borderRadius: '8px',
          padding: '1.5rem',
          textAlign: 'center',
          color: '#64748b',
        }}
      >
        360° View Not Available for This Room
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '0.5rem',
        }}
      >
        <strong style={{ fontSize: '0.9rem' }}>
          360° Panoramic View — {spaceName}
        </strong>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className="btn-small"
            onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
          >
            Zoom +
          </button>
          <button
            type="button"
            className="btn-small"
            onClick={() => setZoom((z) => Math.max(1, z - 0.25))}
          >
            Zoom -
          </button>
          <button
            type="button"
            className="btn-small"
            onClick={() => viewerRef.current?.requestFullscreen?.()}
          >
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
          height: '260px',
          overflow: 'hidden',
          borderRadius: '8px',
          cursor: 'grab',
          background: '#0f172a',
          userSelect: 'none',
        }}
      >
        <img
          src={resolvedUrl}
          alt={`360° Panorama of ${spaceName}`}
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
    </div>
  );
}
