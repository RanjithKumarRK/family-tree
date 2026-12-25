import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';
import SetPassword from '../components/SetPassword';
import { useAuth } from '../context/AuthContext';

interface UserRow { user_id: string; name: string; email: string; role: string; }
const LABEL: Record<string, string> = { super_admin: 'Super admin', admin: 'Admin', user: 'User' };

export default function SettingsPage() {
  const { user, role, refreshRole } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isSuper = role === 'super_admin';
  const seesAll = isSuper || role === 'admin';

  async function load() {
    const { data, error } = await supabase.rpc('list_users');
    if (error) setError(error.message); else setUsers((data ?? []) as UserRow[]);
  }
  useEffect(() => { load(); }, [role]);

  async function setRole(u: UserRow, newRole: 'admin' | 'user') {
    if (!confirm(newRole === 'admin' ? `Make ${u.name} (${u.email}) an admin?` : `Remove admin rights from ${u.name} (${u.email})?`)) return;
    setBusy(true); setError('');
    const { error } = await supabase.rpc('set_user_role', { p_user: u.user_id, p_role: newRole });
    setBusy(false);
    if (error) { setError(error.message); return; }
    await load(); await refreshRole();
  }

  const shown = users.filter(u => `${u.name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div>
      <h1 className="page-title">⚙️ Settings</h1>
      <div className="card">Signed in as <strong style={{ overflowWrap: 'anywhere' }}>{user?.email}</strong><div>Your access: <strong>{LABEL[role] ?? role}</strong></div></div>
      <SetPassword />
      {seesAll && <Link to="/tamil-names" className="btn">Tamil spellings</Link>}
      <div className="card">
        <h3>{seesAll ? 'Registered users' : 'Admins'} ({users.length})</h3>
        <input placeholder="Search name or e-mail" value={q} onChange={e => setQ(e.target.value)} />
        {error && <div className="error-msg">{error}</div>}
        {shown.map(u => (
          <div key={u.user_id} className="request-row">
            <div style={{ flex: 1, minWidth: 0, fontSize: '0.9rem', overflowWrap: 'anywhere' }}>
              <strong>{u.name}</strong>
              <span className={`status-badge ${u.role === 'user' ? 'pending' : 'approved'}`} style={{ marginLeft: 8 }}>{LABEL[u.role] ?? u.role}</span>
              <div style={{ color: '#64748b', fontSize: '0.8rem' }}>{u.email}</div>
            </div>
            {isSuper && u.role === 'user' && <button className="btn sm" disabled={busy} onClick={() => setRole(u, 'admin')}>Make admin</button>}
            {isSuper && u.role === 'admin' && <button className="btn secondary sm" disabled={busy} onClick={() => setRole(u, 'user')}>Remove admin</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
