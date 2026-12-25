import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getMyRequests } from '../lib/api';
import type { ChangeRequest } from '../lib/types';

export default function HomePage() {
  const { user, role, ownPersonId } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ persons: 0, families: 0 });
  const [myRequests, setMyRequests] = useState<ChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ count: pc }, { data: fams }, reqs] = await Promise.all([
        supabase.from('persons').select('*', { count: 'exact', head: true }),
        supabase.from('families').select('husband_id,wife_id'),
        user ? getMyRequests(user.id) : Promise.resolve([]),
      ]);
      setStats({ persons: pc ?? 0, families: new Set((fams ?? []).filter((x: any) => x.husband_id && x.wife_id).map((x: any) => `${x.husband_id}|${x.wife_id}`)).size });
      setMyRequests(reqs);
      setLoading(false);
    })();
  }, [user]);

  const pending = myRequests.filter(r => r.status === 'pending');
  const declined = myRequests.filter(r => r.status === 'declined');

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <h1 className="page-title">Welcome{user?.email ? `, ${user.email.split('@')[0]}` : ''} 👋{user && <small style={{ display: 'block', fontSize: '0.85rem' }}>{role === 'super_admin' ? 'Super admin' : role === 'admin' ? 'Admin' : 'User'}</small>}</h1>
      {stats.persons === 0 && (
        <div className="card" style={{ borderColor: '#f59e0b', background: '#fffbeb' }}>
          <h3>⚠️ No family data yet</h3>
          <p>An admin needs to import the GEDCOM file to get started.</p>
          {role === 'super_admin' && <Link to="/import" className="btn">Go to Import</Link>}
        </div>
      )}
      <div className="action-row">
        <Link to="/list/people" className="btn sm secondary">📋 People list</Link>
        <Link to="/list/families" className="btn sm secondary">👪 Families list</Link>
        {(role === 'admin' || role === 'super_admin') && <Link to="/add-person" className="btn sm">➕ Add person</Link>}
        {ownPersonId ? <Link to="/link-parents" className="btn sm success">👨‍👩‍👧 My family</Link> : <Link to="/add-me" className="btn sm success">👤 Add me</Link>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Link to="/list/people" className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.persons}</div>
          <div style={{ fontSize: '0.85rem', color: '#64748b' }}>People</div>
        </Link>
        <Link to="/list/families" className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{stats.families}</div>
          <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Families</div>
        </Link>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>{pending.length}</div>
          <div style={{ fontSize: '0.85rem', color: '#64748b' }}>My pending</div>
        </div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#dc2626' }}>{declined.length}</div>
          <div style={{ fontSize: '0.85rem', color: '#64748b' }}>Declined</div>
        </div>
      </div>
      {!ownPersonId && role === 'user' && (
        <div className="card" style={{ borderColor: '#3b82f6', background: '#eff6ff' }}>
          <h3>👤 You're not in the tree yet</h3>
          <p>Add yourself so you can start editing your own details.</p>
          <Link to="/add-me" className="btn">Add me to the tree</Link>
        </div>
      )}
      {declined.length > 0 && (
        <div className="card">
          <h3>❌ Declined requests</h3>
          {declined.slice(0, 5).map(r => (
            <div key={r.id} className="request-row">
              <div><strong>{r.summary ?? r.operation}</strong><div className="meta">Reason: {r.decline_reason}</div></div>
              <span className="status-badge declined">Declined</span>
            </div>
          ))}
        </div>
      )}
      {pending.length > 0 && (
        <div className="card">
          <h3>⏳ Pending my requests</h3>
          {pending.slice(0, 5).map(r => (
            <div key={r.id} className="request-row">
              <div><strong>{r.summary ?? r.operation}</strong></div>
              <span className="status-badge pending">Pending</span>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h3>Quick actions</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => navigate('/tree')}>🌳 View Tree</button>
          <button className="btn secondary" onClick={() => navigate('/reports')}>📊 Reports</button>
          {ownPersonId && <button className="btn secondary" onClick={() => navigate(`/person/${ownPersonId}`)}>👤 My profile</button>}
        </div>
      </div>
    </div>
  );
}
