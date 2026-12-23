import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export default function AddMePage() {
  const { user, ownPersonId, refreshRole } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ given_name: '', surname: '', sex: 'U', birth_date: '', birth_place: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (ownPersonId) navigate(`/person/${ownPersonId}`); }, [ownPersonId]);

  function set<K extends keyof typeof form>(k: K, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true); setError('');
    const { data, error } = await supabase.from('persons').insert({
      given_name: form.given_name, surname: form.surname, sex: form.sex,
      birth_date: form.birth_date || null, birth_place: form.birth_place || null, notes: form.notes || null,
      user_id: user.id, created_by: user.id, updated_by: user.id,
    }).select().single();
    setBusy(false);
    if (error) { setError(error.message); return; }
    await refreshRole();
    navigate(`/person/${data.id}`);
  }

  return (
    <div>
      <h1 className="page-title">👤 Add me to the family tree</h1>
      <p style={{ color: '#64748b', marginBottom: 16 }}>Fill in your details. An admin can link you to your parents afterward.</p>
      <form onSubmit={handleCreate}>
        <div className="card">
          <label>Your given name *</label>
          <input value={form.given_name} onChange={e => set('given_name', e.target.value)} required />
          <label>Your surname</label>
          <input value={form.surname} onChange={e => set('surname', e.target.value)} />
          <label>Sex</label>
          <select value={form.sex} onChange={e => set('sex', e.target.value)}>
            <option value="U">Unknown</option><option value="M">Male</option><option value="F">Female</option>
          </select>
          <label>Birth date</label>
          <input value={form.birth_date} onChange={e => set('birth_date', e.target.value)} />
          <label>Birth place</label>
          <input value={form.birth_place} onChange={e => set('birth_place', e.target.value)} />
          <label>Notes</label>
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn success" disabled={busy}>{busy ? 'Creating...' : 'Add me'}</button>
          <button type="button" className="btn secondary" onClick={() => navigate('/home')}>Cancel</button>
        </div>
        {error && <div className="error-msg">{error}</div>}
      </form>
    </div>
  );
}
