import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { loadAllData } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import PersonSelect, { Data, fullName } from '../components/PersonSelect';
import DateInput from '../components/DateInput';

export default function AddMePage() {
  const { user, ownPersonId, refreshRole } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<Data | null>(null);
  const [existing, setExisting] = useState('');
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState({ given_name: '', surname: '', sex: 'U', birth_date: '', birth_place: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => { loadAllData().then(setData).catch(e => setError(e.message)); }, []);

  if (ownPersonId) return <div className="card">You are already linked in the tree.</div>;
  if (!data || !user) return <div className="card">{error || 'Loading...'}</div>;

  async function finish() { await refreshRole(); navigate('/link-parents'); }

  async function claim() {
    const p = data!.persons.find(x => x.id === existing);
    if (!confirm(`Link your account to ${fullName(p)}?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc('claim_person', { p_id: existing });
    setBusy(false);
    if (error) setError(error.message); else await finish();
  }

  async function create() {
    if (!form.given_name.trim()) { setError('Given name is required'); return; }
    setBusy(true); setError('');
    const { error } = await supabase.from('persons').insert({
      ...form, birth_date: form.birth_date || null, birth_place: form.birth_place || null,
      user_id: user!.id, created_by: user!.id, updated_by: user!.id,
    });
    setBusy(false);
    if (error) setError(error.message); else await finish();
  }

  return (
    <div>
      <h1 className="page-title">👤 Add me to the family tree</h1>
      <div className="card">
        <label>Are you already in the tree? Search your name</label>
        <PersonSelect data={data} value={existing} onChange={setExisting} filter={p => !p.user_id && p.is_living} />
        {existing && <button className="btn success" disabled={busy} onClick={claim}>Yes, this is me</button>}
        {!existing && !isNew && <button className="btn secondary" onClick={() => setIsNew(true)}>Not found? Create new</button>}
      </div>
      {isNew && !existing && (
        <div className="card">
          <label>Given name *</label><input autoComplete="off" autoCorrect="off" spellCheck={false} value={form.given_name} onChange={e => set('given_name', e.target.value)} />
          <label>Surname</label><input autoComplete="off" autoCorrect="off" spellCheck={false} value={form.surname} onChange={e => set('surname', e.target.value)} />
          <label>Sex</label>
          <select value={form.sex} onChange={e => set('sex', e.target.value)}>
            <option value="U">Unknown</option><option value="M">Male</option><option value="F">Female</option>
          </select>
          <label>Birth date</label><DateInput value={form.birth_date} onChange={v => set('birth_date', v)} />
          <label>Birth place</label><input value={form.birth_place} onChange={e => set('birth_place', e.target.value)} />
          <button className="btn success" disabled={busy} onClick={create}>Add me</button>
        </div>
      )}
      {error && <div className="error-msg">{error}</div>}
    </div>
  );
}
