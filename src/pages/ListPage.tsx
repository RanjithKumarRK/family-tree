import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { loadAllData } from '../lib/api';
import { Data, fullName } from '../components/PersonSelect';
import { generationsOf } from '../lib/family';

export default function ListPage() {
  const { kind } = useParams<{ kind: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => { loadAllData().then(setData); }, []);
  if (!data) return <div>Loading...</div>;
  const gen = generationsOf(data);
  const byId = new Map(data.persons.map(p => [p.id, p]));
  const match = (t: string) => t.toLowerCase().includes(q.toLowerCase());
  const name = (id: string | null) => {
    const p = id ? byId.get(id) : undefined;
    return p ? <Link to={`/person/${p.id}`}>{fullName(p)}</Link> : <span>—</span>;
  };
  return (
    <div className="card">
      <h2>{kind === 'families' ? 'Families (husband – wife)' : 'People (top to bottom)'}</h2>
      <input placeholder="Search" value={q} onChange={e => setQ(e.target.value)} />
      {kind === 'families'
        ? data.families.filter(f => match(`${fullName(byId.get(f.husband_id ?? ''))} ${fullName(byId.get(f.wife_id ?? ''))}`))
            .sort((a, b) => (gen.get(a.husband_id ?? a.wife_id ?? '') ?? 0) - (gen.get(b.husband_id ?? b.wife_id ?? '') ?? 0))
            .map(f => <div key={f.id} className="row">{name(f.husband_id)} – {name(f.wife_id)}</div>)
        : data.persons.filter(p => match(fullName(p))).sort((a, b) => gen.get(a.id)! - gen.get(b.id)!)
            .map(p => <div key={p.id} className="row"><small>Gen {gen.get(p.id)! + 1}</small> {name(p.id)}</div>)}
    </div>
  );
}
