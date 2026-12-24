import { useState } from 'react';
import { findParents } from '../lib/api';
import type { Person, Family, FamilyChild } from '../lib/types';

export type Data = { persons: Person[]; families: Family[]; familyChildren: FamilyChild[] };
export const fullName = (p?: Person) => p ? `${p.given_name ?? ''} ${p.surname ?? ''}`.trim() : '';

export default function PersonSelect({ data, value, onChange, filter, placeholder = 'Type a name to search' }:
  { data: Data; value: string; onChange: (id: string) => void; filter?: (p: Person) => boolean; placeholder?: string }) {
  const [q, setQ] = useState('');
  const selected = data.persons.find(p => p.id === value);
  const hint = (p: Person) => {
    const father = findParents(p.id, data.families, data.familyChildren, data.persons)[0];
    return [p.birth_date, father && `child of ${fullName(father)}`].filter(Boolean).join(' · ');
  };
  if (selected) return (
    <div className="picked"><span>{fullName(selected)} <small>{hint(selected)}</small></span>
      <button type="button" className="btn sm secondary" onClick={() => onChange('')}>Change</button></div>
  );
  const matches = q.trim() ? data.persons
    .filter(p => (!filter || filter(p)) && !/unknown/i.test(p.given_name ?? '') && fullName(p).toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 20) : [];
  return (
    <div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} />
      {matches.map(p => (
        <button type="button" key={p.id} className="option" onClick={() => { onChange(p.id); setQ(''); }}>
          {fullName(p)} <small>{hint(p)}</small></button>
      ))}
      {q.trim() && matches.length === 0 && <div><small>No match found</small></div>}
    </div>
  );
}
