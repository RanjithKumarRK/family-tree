import { useState } from 'react';
import { supabase } from '../lib/supabase';
import DateInput from './DateInput';

export default function MarriageDate({ personId, spouseId, value, canEdit }:
  { personId: string; spouseId: string; value?: string | null; canEdit: boolean }) {
  const [date, setDate] = useState(value ?? '');
  const [msg, setMsg] = useState('');
  if (!canEdit) return value ? <div className="marriage">Married {value}</div> : null;

  async function save() {
    const { error } = await supabase.rpc('set_marriage_date', { p_person: personId, p_spouse: spouseId, p_spouse_name: null, p_date: date });
    setMsg(error ? error.message : 'Saved');
  }

  return (
    <div className="marriage">
      <label>Marriage date (optional)</label>
      <DateInput value={date} onChange={v => { setDate(v); setMsg(''); }} />
      <button type="button" className="btn sm secondary" onClick={save}>Save date</button> {msg}
    </div>
  );
}
