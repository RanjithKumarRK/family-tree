import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { parseGedcom } from '../gedcom/parser';

export default function ImportPage() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  if (role !== 'super_admin') return <div className="card">Only super admin can import.</div>;

  async function handleImport() {
    if (!text.trim()) { alert('Paste the GEDCOM text first'); return; }
    setBusy(true); setResult('');
    try {
      const parsed = parseGedcom(text);
      const persons = Array.from(parsed.individuals.values()).map(p => ({
        temp_id: p.id, given_name: p.givenName || 'Unknown', surname: p.surname, sex: p.sex,
        birth_date: p.birthDate ?? null, birth_place: p.birthPlace ?? null,
        death_date: p.deathDate ?? null, death_place: p.deathPlace ?? null, is_living: !p.deceased,
      }));
      const families = Array.from(parsed.families.values()).map(f => ({
        temp_id: f.id, husband_temp_id: f.husband ?? null, wife_temp_id: f.wife ?? null,
        marriage_date: f.marriageDate ?? null, marriage_place: f.marriagePlace ?? null,
        marriage_status: f.marriageStatus ?? null, children_temp_ids: f.children,
      }));
      const { data, error } = await supabase.rpc('import_gedcom', { p_persons: persons, p_families: families });
      if (error) throw error;
      setResult(`✅ Imported ${data.persons_imported} persons and ${data.families_imported} families.`);
      setText('');
    } catch (e: any) { setResult('❌ ' + (e.message ?? 'Import failed')); } finally { setBusy(false); }
  }

  return (
    <div>
      <h1 className="page-title">📥 Import GEDCOM</h1>
      <div className="card">
        <p style={{ fontSize: '0.9rem', color: '#475569' }}>
          Paste the entire text of your <code>MyFamily.ged</code> file below.
          On Android: open Files app → long-press <code>My Family.txt</code> → Share → Copy to clipboard, then paste here.
        </p>
        <textarea value={text} onChange={e => setText(e.target.value)} style={{ width: '100%', minHeight: 300, fontFamily: 'monospace', fontSize: '0.75rem' }} placeholder="0 HEAD&#10;1 GEDC&#10;..." />
        <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
          <button className="btn" onClick={handleImport} disabled={busy}>{busy ? 'Importing...' : 'Import'}</button>
          {result && <span style={{ alignSelf: 'center', fontSize: '0.9rem' }}>{result}</span>}
        </div>
      </div>
      {result.startsWith('✅') && <button className="btn success" onClick={() => navigate('/tree')}>Go to Tree →</button>}
    </div>
  );
}
