import { useState } from 'react';
import { supabase } from '../lib/supabase';

// a password for this site only; the Gmail password itself is not touched
export default function SetPassword() {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState('');

  async function save() {
    if (password.length < 8) { setMsg('Use at least 8 characters'); return; }
    if (password !== again) { setMsg('The two passwords do not match'); return; }
    const { error } = await supabase.auth.updateUser({ password });
    setMsg(error ? error.message : 'Password saved. You can now sign in with your e-mail and this password.');
    if (!error) { setPassword(''); setAgain(''); }
  }

  return (
    <div className="card">
      <h3>Set or change my password</h3>
      <p>This is for this site only. Do not reuse your Gmail password.</p>
      <label>New password</label>
      <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
      <label>Type it again</label>
      <input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
      <button type="button" className="btn" onClick={save}>Save password</button>
      {msg && <div>{msg}</div>}
    </div>
  );
}
