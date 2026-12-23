import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export default function LoginPage() {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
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
      if (tab === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        alert('Account created! If you are the first user, you are now Super Admin. Signing in...');
      }
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
      if (signInErr) throw signInErr;
      navigate('/home');
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong');
    } finally { setBusy(false); }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <h1>🌳 Family Tree</h1>
        <p>Sign in to view and edit your family</p>
        <div className="login-tabs">
          <button className={tab === 'signin' ? 'active' : ''} onClick={() => setTab('signin')}>Sign in</button>
          <button className={tab === 'signup' ? 'active' : ''} onClick={() => setTab('signup')}>Sign up</button>
        </div>
        <form onSubmit={handleSubmit}>
          <label>Email</label>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
          <button type="submit" className="btn" disabled={busy} style={{ marginTop: 12 }}>
            {busy ? 'Please wait...' : tab === 'signin' ? 'Sign in' : 'Create account'}
          </button>
          {error && <div className="error-msg">{error}</div>}
        </form>
        <p style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 16 }}>First user becomes Super Admin automatically.</p>
      </div>
    </div>
  );
}
