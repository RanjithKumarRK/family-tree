import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) throw signInErr;
      navigate('/home');
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong');
    } finally { setBusy(false); }
  }

  async function google() {
    setError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname, queryParams: { prompt: 'select_account' } },
    });
    if (error) setError(error.message);
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h1>🌳 Family Tree</h1>
        <p>Sign in to view and edit your family</p>
        <button type="button" className="btn" onClick={google}>Continue with Google</button>
        <p style={{ fontSize: '0.85rem' }}>New here? Use Google to sign up. Existing e-mail account? Sign in below.</p>
        <form onSubmit={handleSubmit}>
          <label>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
          <button type="submit" className="btn" disabled={busy} style={{ marginTop: 12 }}>
            {busy ? 'Please wait...' : 'Sign in'}
          </button>
          {error && <div className="error-msg">{error}</div>}
        </form>
      </div>
    </div>
  );
}
