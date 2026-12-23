import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

interface UserRow { user_id: string; role: string; }

export default function SettingsPage() {
  const { role, refreshRole } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data } = await supabase.from('user_roles').select('*').order('created_at');
    setUsers((data ?? []) as UserRow[]);
  }
  useEffect(() => { load(); }, []);

  async function setRole(userId: string, newRole: 'admin' | 'user') {
    if (!confirm(`Set this user to ${newRole}?`)) return;
    setBusy(true);
    const { error } = await supabase.from('user_roles')
      .update({ role: newRole, promoted_by: (await supabase.auth.getUser()).data.user?.id, promoted_at: new Date().toISOString() })
      .eq('user_id', userId);
    setBusy(false);
    if (error) { alert('Error: ' + error.message); return; }
    await load(); await refreshRole();
  }

  if (role !== 'super_admin') return <div className="card">Only super admins can manage roles.</div>;

  return (
    <div>
      <h1 className="page-title">⚙️ Settings — Roles</h1>
      <div className="card">
        <h3>Users</h3>
        {users.map(u => (
          <div key={u.user_id} className="request-row">
            <div style={{ flex: 1, fontSize: '0.85rem' }}>
              <code style={{ fontSize: '0.75rem' }}>{u.user_id.slice(0, 8)}…</code>
              <span className={`status-badge ${u.role === 'user' ? 'pending' : 'approved'}`} style={{ marginLeft: 8 }}>{u.role}</span>
            </div>
            {u.role !== 'super_admin' && (
              <div style={{ display: 'flex', gap: 6 }}>
                {u.role === 'user' && <button className="btn sm" disabled={busy} onClick={() => setRole(u.user_id, 'admin')}>Promote to Admin</button>}
                {u.role === 'admin' && <button className="btn secondary sm" disabled={busy} onClick={() => setRole(u.user_id, 'user')}>Demote to User</button>}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="card">
        <h3>About roles</h3>
        <ul style={{ fontSize: '0.85rem', color: '#475569', paddingLeft: 20 }}>
          <li><strong>Super Admin</strong> — can do everything + promote/demote admins</li>
          <li><strong>Admin</strong> — approve requests, edit any person, delete</li>
          <li><strong>User</strong> — edit own person directly; propose edits for relatives</li>
        </ul>
      </div>
    </div>
  );
}
