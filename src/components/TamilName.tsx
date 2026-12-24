import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toTamil } from '../lib/tamil';
import { useAuth } from '../context/AuthContext';
import type { Person } from '../lib/types';

export default function TamilName({ person }: { person: Person }) {
  const { role } = useAuth();
  const [name, setName] = useState({ given_name_ta: '', surname_ta: '' });
  const [msg, setMsg] = useState('');
  const auto = (t?: string | null) => (t ?? '').replace(/[A-Za-z]+/g, toTamil);

  useEffect(() => {
    supabase.from('persons').select('given_name_ta,surname_ta').eq('id', person.id).single().then(({ data, error }) => {
      if (error) { setMsg('Run tamil-names.sql in Supabase first'); return; }
      setName({ given_name_ta: data.given_name_ta ?? auto(person.given_name), surname_ta: data.surname_ta ?? auto(person.surname) });
    });
  }, [person.id]);

  if (role !== 'admin' && role !== 'super_admin') return null;

  async function save() {
    const { error } = await supabase.from('persons').update(name).eq('id', person.id);
    setMsg(error ? error.message : 'Tamil name saved');
  }

  return (
    <div className="card">
      <h3>Tamil name (check the spelling)</h3>
      <input value={name.given_name_ta} onChange={e => setName({ ...name, given_name_ta: e.target.value })} />
      <input value={name.surname_ta} onChange={e => setName({ ...name, surname_ta: e.target.value })} />
      <button type="button" className="btn sm" onClick={save}>Save Tamil name</button>
      {msg && <div>{msg}</div>}
    </div>
  );
}
