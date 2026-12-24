import { loadAllData } from '../lib/api';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPendingRequests, approveRequest, declineRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { ChangeRequest } from '../lib/types';

const LABELS: Record<string, string> = { given_name: 'Given name', surname: 'Surname', sex: 'Sex', birth_date: 'Born',
  birth_place: 'Birth place', death_date: 'Died', death_place: 'Death place', notes: 'Notes', photo_url: 'Photo' };

function Details({ payload, names }: { payload: Record<string, any>; names: Map<string, string> }) {
  const rel = payload.relationship;
  return (
    <div style={{ fontSize: '0.85rem', padding: 8 }}>
      {rel && <div><b>Add as:</b> {rel.kind} of {names.get(rel.anchor_id) ?? 'selected person'}</div>}
      {(payload.person_id || payload.id) && <div><b>Person:</b> {names.get(payload.person_id ?? payload.id) ?? 'removed'}</div>}
      {Object.entries(LABELS).filter(([k]) => payload[k]).map(([k, label]) => (
        <div key={k}><b>{label}:</b> {k === 'photo_url' ? <img src={payload[k]} alt="" width={60} /> : String(payload[k])}</div>
      ))}
    </div>
  );
}

export default function ChangeRequestsPage() {
  const [names, setNames] = useState(new Map<string, string>());
  useEffect(() => { loadAllData().then(d => setNames(new Map(d.persons.map(p => [p.id, `${p.given_name} ${p.surname}`])))); }, []);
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
                <Details payload={r.payload} names={names} />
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
