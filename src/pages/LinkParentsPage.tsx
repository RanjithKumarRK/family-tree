import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { okToCreate, loadAllData, findSpouses, findChildren } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import PersonSelect, { Data, fullName } from '../components/PersonSelect';
import DateInput from '../components/DateInput';

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const empty = { name: '', sex: 'U', birth_date: '', other: '' };
const emptySpouse = { id: '', name: '', married: '' };

export default function LinkParentsPage() {
  const { ownPersonId, role } = useAuth();
  const id = useParams<{ id: string }>().id ?? ownPersonId;
  const navigate = useNavigate();
  const [data, setData] = useState<Data | null>(null);
  const [father, setFather] = useState('');
  const [mother, setMother] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [added, setAdded] = useState([emptySpouse]);
  const [kids, setKids] = useState([empty]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { loadAllData().then(setData).catch(e => setError(e.message)); }, []);

  if (!id) return <div className="card">Add yourself first ("Add me").</div>;
  if (!data) return <div className="card">{error || 'Loading...'}</div>;
  if (id !== ownPersonId && role !== 'admin' && role !== 'super_admin') return <div className="card">View only.</div>;

  const me = data.persons.find(p => p.id === id)!;
  const spouses = findSpouses(id, data.families, data.persons);
  const children = findChildren(id, data.families, data.familyChildren, data.persons);
  const partner = me.sex === 'M' ? 'Wife' : me.sex === 'F' ? 'Husband' : 'Husband / wife';
  const setKid = (i: number, k: keyof typeof empty, v: string) => setKids(list => list.map((c, j) => j === i ? { ...c, [k]: v } : c));

  const link = data.familyChildren.find(c => c.child_id === id);
  const own = data.families.find(x => x.id === link?.family_id);
  const hasFather = own?.husband_id ?? '', hasMother = own?.wife_id ?? '';
  const nameOf = (x: string) => fullName(data.persons.find(p => p.id === x));
  const otherLabel = me.sex === 'M' ? 'Mother' : me.sex === 'F' ? 'Father' : 'Other parent';
  const setSpouse = (i: number, k: keyof typeof emptySpouse, v: string) => setAdded(list => list.map((x, j) => j === i ? { ...x, [k]: v } : x));
  // everyone who can be the other parent: saved partners first, then the ones typed below
  const choices = [
    ...spouses.map(s => ({ key: s.spouse.id, id: s.spouse.id, name: '', label: fullName(s.spouse) })),
    ...added.map((x, i) => ({ key: x.id || `new${i}`, id: x.id, name: x.name.trim(),
      label: x.id ? fullName(data.persons.find(p => p.id === x.id)) : x.name.trim() }))
      .filter(c => (c.id || c.name) && !spouses.some(s => s.spouse.id === c.id)),
  ];
  const otherOf = (kid: typeof empty) => choices.length === 1 ? choices[0].key : choices.some(c => c.key === kid.other) ? kid.other : '';
  // wives of the chosen father, or husbands of the chosen mother
  const partnersOf = (x: string) => x ? findSpouses(x, data.families, data.persons).map(s => s.spouse.id) : [];
  const fits = (chosen: string, candidate: string) => !partnersOf(chosen).length || partnersOf(chosen).includes(candidate);

  async function save() {
    const named = kids.filter(k => k.name.trim());
    const newFather = !hasFather && !father ? fatherName.trim() : '';
    const newMother = !hasMother && !mother ? motherName.trim() : '';
    if (named.length && choices.length > 1 && named.some(k => !otherOf(k))) { setError(`Choose the ${otherLabel.toLowerCase()} for each child`); return; }
    const childrenOf = (key: string) => named.filter(k => otherOf(k) === key).map(({ name, sex, birth_date }) => ({ name, sex, birth_date }));
    const calls = choices.map(c => ({ spouse: c.id, name: c.name, children: childrenOf(c.key), isNew: !spouses.some(s => s.spouse.id === c.id) }))
      .filter(c => c.isNew || c.children.length);
    if (!choices.length && named.length) calls.push({ spouse: '', name: '', children: childrenOf(''), isNew: false });
    if ((father || mother || newFather || newMother) && !calls.length) calls.push({ spouse: '', name: '', children: [], isNew: false });
    if (!calls.length) { navigate('/tree'); return; }
    if (!(await okToCreate([newFather, newMother, ...calls.map(c => c.name), ...named.map(k => k.name)]))) return;
    setBusy(true); setError('');
    // create typed parents first, then link them like any other
    let dad = father, mum = mother;
    for (const [name, sex] of [[newFather, 'M'], [newMother, 'F']]) {
      if (!name) continue;
      const { data: newId, error } = await supabase.rpc('create_parent', { p_person: id, p_name: name, p_sex: sex });
      if (error) { setBusy(false); setError(error.message); return; }
      if (sex === 'M') { dad = newId; setFather(newId); setFatherName(''); }
      else { mum = newId; setMother(newId); setMotherName(''); }
    }
    for (let i = 0; i < calls.length; i++) {
      const c = calls[i];
      const { error } = await supabase.rpc('save_family', {
        p_person: id, p_father: i === 0 ? dad || null : null, p_mother: i === 0 ? mum || null : null,
        p_spouse: c.spouse || null, p_spouse_name: c.spouse ? null : c.name, p_children: c.children,
      });
      const married = c.isNew ? added.find(x => c.spouse ? x.id === c.spouse : !x.id && x.name.trim() === c.name)?.married : '';
      if (!error && married) {
        const r = await supabase.rpc('set_marriage_date', { p_person: id, p_spouse: c.spouse || null, p_spouse_name: c.name, p_date: married });
        if (r.error) alert('Saved, but the marriage date was not: ' + r.error.message);
      }
      if (error) {
        setBusy(false);
        setError(i ? `${error.message}. Some entries were already saved: check this person's page before trying again.` : error.message);
        return;
      }
    }
    setBusy(false);
    navigate(`/person/${id}`);
  }

  return (
    <div>
      <h1 className="page-title">Family of {fullName(me)}</h1>
      <div className="card">
        <h3>Parents (optional)</h3>
        <label>Father</label>
        {hasFather ? <p>{nameOf(hasFather)}</p> : partnersOf(hasMother).length ? (
          <select value={father} onChange={e => setFather(e.target.value)}>
            <option value="">Not selected</option>
            {data.persons.filter(p => partnersOf(hasMother).includes(p.id)).map(p => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
          </select>
        ) : <PersonSelect data={data} value={father} onChange={setFather} filter={p => p.id !== id && p.sex !== 'F' && fits(mother, p.id)} />}
        {!hasFather && !father && <><label>Father not found? Type the name to create</label>
          <input value={fatherName} onChange={e => setFatherName(e.target.value)} /></>}
        <label>Mother</label>
        {hasMother ? <p>{nameOf(hasMother)}</p> : partnersOf(hasFather || father).length ? (
          <select value={mother} onChange={e => setMother(e.target.value)}>
            <option value="">Not selected</option>
            {data.persons.filter(p => partnersOf(hasFather || father).includes(p.id)).map(p => <option key={p.id} value={p.id}>{fullName(p)}</option>)}
          </select>
        ) : <PersonSelect data={data} value={mother} onChange={setMother} filter={p => p.id !== id && p.sex !== 'M'} />}
        {!hasMother && !mother && <><label>Mother not found? Type the name to create</label>
          <input value={motherName} onChange={e => setMotherName(e.target.value)} /></>}
      </div>
      <div className="card">
        <h3>{partner} (optional)</h3>
        {spouses.map((s, i) => <p key={s.spouse.id}>{ordinal(i + 1)}: {fullName(s.spouse)}</p>)}
        {added.map((x, i) => (
          <div key={i} className="row">
            <label>{ordinal(spouses.length + i + 1)} {partner.toLowerCase()}: search</label>
            <PersonSelect data={data} value={x.id} onChange={v => setSpouse(i, 'id', v)}
              filter={p => p.id !== id && (me.sex === 'U' || p.sex !== me.sex) && !added.some(a => a.id === p.id)} />
            {!x.id && <><label>Not found? Type the name to create</label>
              <input autoComplete="off" autoCorrect="off" spellCheck={false} value={x.name} onChange={e => setSpouse(i, 'name', e.target.value)} /></>}
            <label>Marriage date (optional)</label>
            <DateInput value={x.married} onChange={v => setSpouse(i, 'married', v)} />
          </div>
        ))}
        <button className="btn secondary" onClick={() => setAdded(l => [...l, emptySpouse])}>➕ Add another {partner.toLowerCase()}</button>
      </div>
      <div className="card">
        <h3>Sons and daughters</h3>
        {children.length > 0 && <p>Already added: {children.map(fullName).join(', ')}</p>}
        {kids.map((kid, i) => (
          <div key={i} className="row">
            <label>{ordinal(children.length + i + 1)} child name</label>
            <input autoComplete="off" autoCorrect="off" spellCheck={false} value={kid.name} onChange={e => setKid(i, 'name', e.target.value)} />
            <select value={kid.sex} onChange={e => setKid(i, 'sex', e.target.value)}>
              <option value="U">Select gender</option><option value="M">Son</option><option value="F">Daughter</option>
            </select>
            {choices.length > 0 && <>
              <label>{otherLabel}</label>
              <select value={otherOf(kid)} onChange={e => setKid(i, 'other', e.target.value)}>
                {choices.length > 1 && <option value="">Select {otherLabel.toLowerCase()}</option>}
                {choices.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </>}
            <label>Birth date (optional)</label>
            <DateInput value={kid.birth_date} onChange={v => setKid(i, 'birth_date', v)} />
          </div>
        ))}
        <button className="btn secondary" onClick={() => setKids(k => [...k, empty])}>➕ Add another child</button>
      </div>
      <button className="btn success" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save family'}</button>
      {error && <div className="error-msg">{error}</div>}
    </div>
  );
}
