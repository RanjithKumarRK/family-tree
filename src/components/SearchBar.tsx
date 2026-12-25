import { avatarOf } from '../lib/avatar';
import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Person } from '../lib/types';

function isUnknown(p: Person): boolean {
  return /^unknown/i.test(p.given_name) || /^unkoown/i.test(p.given_name);
}

export default function SearchBar() {
  const [q, setQ] = useState('');
  const [persons, setPersons] = useState<Person[]>([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => { setQ(''); setOpen(false); }, [pathname]);
  // reload on every page change and each time the box is opened, so new people are found
  useEffect(() => {
    supabase.from('persons').select('id,given_name,surname,sex,birth_date,is_living,photo_url').then(({ data }) => setPersons((data ?? []) as Person[]));
  }, [pathname, open]);
  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return [];
    return persons.filter(p => !isUnknown(p)).map(p => {
      const name = `${p.given_name} ${p.surname}`.toLowerCase();
      let score = -1;
      if (name === query) score = 100;
      else if (name.startsWith(query)) score = 80;
      else if (name.includes(query)) score = 60;
      else if (name.split(' ').some(w => w.startsWith(query))) score = 40;
      return { p, score };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 12).map(s => s.p);
  }, [q, persons]);
  const handleSelect = (id: string) => { navigate(`/person/${id}`); setQ(''); setOpen(false); };
  return (
    <div className="header-search">
      <input type="search" placeholder="Search by name…" value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
      {open && results.length > 0 && (
        <ul className="search-results">
          {results.map(p => (
            <li key={p.id}>
              <button onMouseDown={e => e.preventDefault()} onClick={() => handleSelect(p.id)}>
                <span className={p.sex === 'M' ? 'sex-m' : p.sex === 'F' ? 'sex-f' : ''}>
                  {p.sex === 'M' ? '♂' : p.sex === 'F' ? '♀' : '·'}
                </span>
                <img src={avatarOf(p)} alt="" width={28} height={28} style={{ borderRadius: '50%', objectFit: 'cover' }} />
                <span style={{ flex: 1 }}>{p.given_name} {p.surname}</span>
                {p.birth_date && <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{p.birth_date.match(/\d{4}/)?.[0]}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
