import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { loadAllData } from '../lib/api';
import { Data, fullName } from '../components/PersonSelect';
import { generationsOf } from '../lib/family';
import type { Person } from '../lib/types';

const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n < 4 ? n : 0]}`;
const link = (p: Person) => <Link to={`/person/${p.id}`}>{fullName(p)}</Link>;

export default function ListPage() {
  const { kind } = useParams<{ kind: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState(0);
  useEffect(() => { loadAllData().then(setData); }, []);
  if (!data) return <div>Loading...</div>;
  const gen = generationsOf(data);
  const byId = new Map(data.persons.map(p => [p.id, p]));
  const match = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  const families = kind === 'families';

  // one row per couple; records with only one side are not listed
  const wives = new Map<string, string[]>();
  data.families.forEach(f => {
    if (!byId.has(f.husband_id ?? '') || !byId.has(f.wife_id ?? '')) return;
    const list = wives.get(f.husband_id!) ?? [];
    if (!list.includes(f.wife_id!)) wives.set(f.husband_id!, [...list, f.wife_id!]);
  });
  const couples = [...wives].sort((a, b) => gen.get(a[0])! - gen.get(b[0])!)
    .flatMap(([h, list]) => list.map((w, i) => ({ husband: byId.get(h)!, wife: byId.get(w)!, order: list.length > 1 ? `${nth(i + 1)} wife` : '' })))
    .filter(c => match(`${fullName(c.husband)} ${fullName(c.wife)}`));
  const people = data.persons.filter(p => match(fullName(p)) && (!only || gen.get(p.id)! + 1 === only)).sort((a, b) => gen.get(a.id)! - gen.get(b.id)!);

  return (
    <div className="card">
      <h2>{families ? `Families (${couples.length})` : `People (${people.length})`}</h2>
      <input placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
      {!families && <select value={only} onChange={e => setOnly(+e.target.value)}>
        <option value={0}>All generations</option>
        {[...new Set(gen.values())].sort((a, b) => a - b).map(g => <option key={g} value={g + 1}>Generation {g + 1}</option>)}
      </select>}
      {(families ? couples : people).length === 0 && <p>No matches found</p>}
      <div style={{ overflowX: 'auto' }}>
        <table className="list-table">
          <thead><tr>{(families ? ['S.No', 'Husband', 'Wife'] : ['S.No', 'Name', 'Gender', 'Gen']).map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {families
              ? couples.map((c, i) => <tr key={c.husband.id + c.wife.id}><td>{i + 1}</td><td>{link(c.husband)}</td>
                  <td>{link(c.wife)}{c.order && <small> ({c.order})</small>}</td></tr>)
              : people.map((p, i) => <tr key={p.id}><td>{i + 1}</td><td>{link(p)}</td>
                  <td>{p.sex === 'M' ? 'Male' : p.sex === 'F' ? 'Female' : 'Unknown'}</td><td>{gen.get(p.id)! + 1}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
