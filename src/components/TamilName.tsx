import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toTamil } from '../lib/tamil';
import { useAuth } from '../context/AuthContext';
import type { Person } from '../lib/types';

export default function TamilName({ person }: { person: Person }) {
  const { session } = useAuth();
  const [name, setName] = useState({ given_name_ta: '', surname_ta: '' });
  const [msg, setMsg] = useState('');
  const auto = (t?: string | null) => (t ?? '').replace(/[A-Za-z]+/g, toTamil);

  useEffect(() => {
    supabase.from('persons').select('given_name_ta,surname_ta').eq('id', person.id).single().then(({ data, error }) => {
      if (error) { setMsg('Run tamil-names.sql in Supabase first'); return; }
      setName({ given_name_ta: data.given_name_ta ?? auto(person.given_name), surname_ta: data.surname_ta ?? auto(person.surname) });
    });
  }, [person.id]);

  if (!session) return null;

  async function save() {
    // only the two Tamil columns change; the English name stays as it is
    const { error } = await supabase.rpc('set_tamil_name', { p_id: person.id, p_given: name.given_name_ta, p_surname: name.surname_ta });
    if (!error) window.dispatchEvent(new Event('tamil-names'));
    setMsg(error ? error.message : 'Tamil name saved');
  }

  return (
    <div className="card" data-no-translate>
      <h3>Tamil name / தமிழ் பெயர்</h3>
      <input value={name.given_name_ta} onChange={e => setName({ ...name, given_name_ta: e.target.value })} />
      <input value={name.surname_ta} onChange={e => setName({ ...name, surname_ta: e.target.value })} />
      <button type="button" className="btn sm" onClick={save}>Save Tamil name</button>
      {msg && <div>{msg}</div>}
    </div>
  );
}
