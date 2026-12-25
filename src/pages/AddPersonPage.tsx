import PhotoCrop from '../components/PhotoCrop';
import { ask } from '../lib/dialog';
import { uploadPhoto, updatePersonDirect } from '../lib/api';
import DateInput from '../components/DateInput';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { okToCreate, createPersonDirect, submitChangeRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function AddPersonPage() {
  const { user, role } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ given_name: '', surname: '', sex: 'U', birth_date: '', birth_place: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [photo, setPhoto] = useState<File | null>(null);

  function set<K extends keyof typeof form>(k: K, v: string) { setForm(f => ({ ...f, [k]: v })); }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!form.given_name.trim()) { setError('Please enter the given name'); return; }
    if (!(await okToCreate([`${form.given_name} ${form.surname}`]))) return;
    setBusy(true); setError('');
    const values = { ...form, sex: form.sex as 'M' | 'F' | 'U', birth_date: form.birth_date || null, birth_place: form.birth_place || null, notes: form.notes || null };
    if (role === 'admin' || role === 'super_admin') {
      const { data, error } = await createPersonDirect(values);
      setBusy(false);
      if (error || !data) { setError(error?.message ?? 'Failed'); return; }
      if (photo) {
        const up = await uploadPhoto(data.id, photo);
        const saved = up.error ? up : await updatePersonDirect(data.id, { photo_url: up.url });
        if (saved.error) await ask('Person added, but the photo was not saved. You can add it from Edit.', '', 'OK', false);
      }
      const next = await ask(`${form.given_name} has been added.`, '', 'Add family details', true);
      navigate(next ? `/family/${data.id}` : `/person/${data.id}`);
    } else {
      const { error } = await submitChangeRequest({ operation: 'create', targetType: 'person', targetId: null, payload: values, summary: `Add person: ${form.given_name} ${form.surname}` });
      setBusy(false);
      if (error) { setError(error.message); return; }
      alert('Submitted for admin approval');
      navigate('/tree');
    }
  }

  return (
    <div>
      <h1 className="page-title">➕ Add a person</h1>
      <p style={{ color: '#64748b', marginBottom: 16 }}>Open the person afterwards to add their relatives.</p>
      <form onSubmit={handleCreate}>
        <div className="card" onInput={() => setError('')}>
          <label>Given name *</label>
          <input autoComplete="off" autoCorrect="off" spellCheck={false} value={form.given_name} onChange={e => set('given_name', e.target.value)} />
          <label>Surname</label>
          <input autoComplete="off" autoCorrect="off" spellCheck={false} value={form.surname} onChange={e => set('surname', e.target.value)} />
          <label>Sex</label>
          <select value={form.sex} onChange={e => set('sex', e.target.value)}>
            <option value="U">Unknown</option><option value="M">Male</option><option value="F">Female</option>
          </select>
          <label>Birth date</label>
          <DateInput value={form.birth_date} onChange={v => set('birth_date', v)} />
          <label>Birth place</label>
          <input value={form.birth_place} onChange={e => set('birth_place', e.target.value)} />
          <label>Notes</label>
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>
        {(role === 'admin' || role === 'super_admin') && <><label>Photo (optional)</label><PhotoCrop onChange={setPhoto} /></>}
          {error && <div className="error-msg">{error}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn success" disabled={busy}>{busy ? 'Creating...' : 'Add person'}</button>
          <button type="button" className="btn secondary" onClick={() => navigate('/tree')}>Cancel</button>
        </div>
        {error && <div className="error-msg">{error}</div>}
      </form>
    </div>
  );
}
