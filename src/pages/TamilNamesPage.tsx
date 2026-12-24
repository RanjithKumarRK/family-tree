import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { toTamil, remember, askGoogle, choicesFor } from '../lib/tamil';

export default function TamilNamesPage() {
  const { role } = useAuth();
  const [words, setWords] = useState<string[]>([]);
  const [ta, setTa] = useState<Record<string, string>>({});
  const [changed, setChanged] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('Loading...');

  useEffect(() => {
    (async () => {
      const people = await supabase.from('persons').select('given_name,surname');
      const stored = await supabase.from('name_words').select('en,ta');
      if (people.error || stored.error) { setMsg(stored.error ? 'Run tamil-words.sql in Supabase first' : people.error!.message); return; }
      const list = [...new Set(people.data.flatMap(p => `${p.given_name ?? ''} ${p.surname ?? ''}`.match(/[A-Za-z]{2,}/g) ?? [])
        .map(w => w.toLowerCase()))].sort();
      remember(stored.data);
      await askGoogle(list);
      setWords(list);
      setTa(Object.fromEntries(list.map(w => [w, toTamil(w)])));
      setMsg('');
    })();
  }, []);

  if (role !== 'admin' && role !== 'super_admin') return <div className="card">Admins only.</div>;

  const set = (w: string, v: string) => { setTa(t => ({ ...t, [w]: v })); setChanged(c => new Set(c).add(w)); };

  async function save() {
    const rows = [...changed].filter(w => ta[w].trim()).map(w => ({ en: w, ta: ta[w].trim() }));
    const { error } = await supabase.from('name_words').upsert(rows);
    if (error) { setMsg(error.message); return; }
    remember(rows); setChanged(new Set()); setMsg(`Saved ${rows.length} spelling(s)`);
  }

  return (
    <div className="card" data-no-translate>
      <h2>Tamil spellings</h2>
      <input placeholder="Search English name" value={q} onChange={e => setQ(e.target.value)} />
      <button type="button" className="btn success" disabled={!changed.size} onClick={save}>Save ({changed.size})</button>
      {msg && <div>{msg}</div>}
      {words.filter(w => w.includes(q.trim().toLowerCase())).map(w => (
        <div key={w} className="row">
          <strong>{w}</strong>
          <input value={ta[w] ?? ''} onChange={e => set(w, e.target.value)} />
          {choicesFor(w).map(c => <button type="button" key={c} className="btn sm secondary" onClick={() => set(w, c)}>{c}</button>)}
        </div>
      ))}
    </div>
  );
}
