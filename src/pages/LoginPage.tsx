import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function LoginPage() {
  const [signUp, setSignUp] = useState(false);
  const [info, setInfo] = useState('');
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
      setInfo('');
      if (signUp) {
        const { data, error: upErr } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: window.location.origin + window.location.pathname },
        });
        setBusy(false);
        if (upErr) setError(upErr.message);
        else if (data.session) window.location.hash = '#/add-me';
        else setInfo('Check your e-mail for the confirmation link, then sign in. Already registered? Use Sign in.');
        return;
      }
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
        <p style={{ fontSize: '0.85rem' }}>{signUp ? 'Create an account with any e-mail and a password.' : 'Sign in with e-mail, or use Google above.'}</p>
        <form onSubmit={handleSubmit}>
          <label>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
          <button type="submit" className="btn" disabled={busy} style={{ marginTop: 12 }}>
            {busy ? 'Please wait...' : signUp ? 'Create account' : 'Sign in'}
          </button>
          {error && <div className="error-msg">{error}</div>}
        </form>
        {info && <p>{info}</p>}
        <button type="button" className="btn secondary" onClick={() => { setSignUp(!signUp); setError(''); setInfo(''); }}>
          {signUp ? 'I already have an account' : 'New here? Sign up with e-mail'}
        </button>
      </div>
    </div>
  );
}
