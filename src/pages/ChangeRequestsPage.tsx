import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPendingRequests, approveRequest, declineRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { ChangeRequest } from '../lib/types';

export default function ChangeRequestsPage() {
  const { role, refreshRole } = useAuth();
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [busy, setBusy] = useState(false);

  async function refresh() { setRequests(await getPendingRequests()); }
  useEffect(() => { refresh(); }, []);

  async function handleApprove(id: string) {
    if (!confirm('Approve this request?')) return;
    setBusy(true);
    const { error } = await approveRequest(id);
    setBusy(false);
    if (error) { alert('Error: ' + error.message); return; }
    await refresh(); await refreshRole();
  }

  async function handleDecline(id: string) {
    const reason = prompt('Reason for declining (shown to submitter):');
    if (!reason) return;
    setBusy(true);
    const { error } = await declineRequest(id, reason);
    setBusy(false);
    if (error) { alert('Error: ' + error.message); return; }
    await refresh();
  }

  if (role !== 'admin' && role !== 'super_admin') return <div className="card">Only admins can approve requests.</div>;

  return (
    <div>
      <h1 className="page-title">✅ Pending Approvals ({requests.length})</h1>
      {requests.length === 0 ? <div className="card">No pending requests.</div> : (
        requests.map(r => (
          <div key={r.id} className="request-row">
            <div style={{ flex: 1 }}>
              <div><strong>{r.summary ?? r.operation}</strong></div>
              <div className="meta">{r.operation} · {r.target_type}
                {r.target_id && <> · <Link to={`/person/${r.target_id}`}>View person</Link></>}
              </div>
              <details style={{ marginTop: 6 }}>
                <summary style={{ cursor: 'pointer', fontSize: '0.85rem', color: '#64748b' }}>Show details</summary>
                <pre style={{ fontSize: '0.75rem', background: '#f1f5f9', padding: 8, borderRadius: 6, overflow: 'auto' }}>{JSON.stringify(r.payload, null, 2)}</pre>
              </details>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn success sm" disabled={busy} onClick={() => handleApprove(r.id)}>Approve</button>
              <button className="btn danger sm" disabled={busy} onClick={() => handleDecline(r.id)}>Decline</button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
