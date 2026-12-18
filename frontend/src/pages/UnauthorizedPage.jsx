export default function UnauthorizedPage({ onBack }) {
  return (
    <div className="unauthorized-box">
      <h2>403 – Unauthorized Access</h2>
      <p>You do not have permission to view this page.</p>
      <button className="btn-primary" onClick={onBack}>
        Go to My Dashboard
      </button>
    </div>
  );
}
