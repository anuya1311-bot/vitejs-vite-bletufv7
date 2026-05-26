import { useState } from 'react';
import { supabase } from '../lib/supabase';

const C = {
  bg: '#0F0F0F', surf: '#161616', card: '#1C1C1C', bdr: '#2A2A2A',
  accent: '#D97757', accentS: 'rgba(217,119,87,0.10)', accentB: 'rgba(217,119,87,0.25)',
  green: '#4CAF82', text: '#F0EDE8', muted: '#888',
};

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: ${C.bg}; color: ${C.text}; font-family: 'Inter', sans-serif; -webkit-font-smoothing: antialiased; }
  @keyframes fadeUp { from { opacity:0; transform:translateY(12px) } to { opacity:1; transform:translateY(0) } }
  @keyframes spin   { to { transform: rotate(360deg) } }
  input { color-scheme: dark; font-family: 'Inter', sans-serif; }
`;

function Spinner() {
  return <div style={{ width: 16, height: 16, border: '1.5px solid rgba(255,255,255,0.2)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin .7s linear infinite' }} />;
}

export default function AuthScreen() {
  const [mode, setMode]       = useState('login'); // 'login' | 'signup'
  const [email, setEmail]     = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');
  const [success, setSuccess] = useState('');

  const inp = {
    width: '100%', padding: '10px 13px', background: C.surf,
    border: `0.5px solid ${C.bdr}`, borderRadius: 8, color: C.text,
    fontSize: 13.5, outline: 'none', transition: 'border-color .15s',
  };

  const handleSubmit = async () => {
    setError(''); setSuccess('');
    if (!email || !password) { setError('Email and password are required.'); return; }
    setLoading(true);
    try {
      if (mode === 'login') {
        const { error: e } = await supabase.auth.signInWithPassword({ email, password });
        if (e) throw e;
      } else {
        const { error: e } = await supabase.auth.signUp({ email, password });
        if (e) throw e;
        setSuccess('Account created! Check your email to confirm, then log in.');
        setMode('login');
      }
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    const { error: e } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (e) setError(e.message);
  };

  return (
    <>
      <style>{styles}</style>
      <div style={{ minHeight: '100vh', background: C.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ width: '100%', maxWidth: 400, animation: 'fadeUp .4s ease' }}>

          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 36 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: '#fff' }}>C</div>
            <span style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-.5px' }}>Content<span style={{ color: C.accent }}>Gap</span></span>
          </div>

          {/* Card */}
          <div style={{ background: C.card, border: `0.5px solid ${C.bdr}`, borderRadius: 12, padding: '28px 26px' }}>
            <h1 style={{ fontSize: 20, fontWeight: 500, letterSpacing: '-.5px', marginBottom: 4 }}>
              {mode === 'login' ? 'Welcome back' : 'Create account'}
            </h1>
            <p style={{ fontSize: 13, color: C.muted, marginBottom: 24 }}>
              {mode === 'login' ? 'Sign in to your ContentGap workspace.' : 'Start closing your content gaps today.'}
            </p>

            {/* Google */}
            <button onClick={handleGoogle}
              style={{ width: '100%', padding: '10px', background: C.surf, border: `0.5px solid ${C.bdr}`, borderRadius: 8, color: C.text, fontSize: 13, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 18, transition: 'border-color .15s' }}
              onMouseEnter={e => e.currentTarget.style.borderColor = C.accent}
              onMouseLeave={e => e.currentTarget.style.borderColor = C.bdr}>
              <svg width="16" height="16" viewBox="0 0 48 48">
                <path fill="#FFC107" d="M43.6 20H24v8h11.3C33.7 33.1 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.7 1.1 7.8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.7-8 19.7-20 0-1.3-.1-2.7-.1-4z"/>
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 16 19 13 24 13c3 0 5.7 1.1 7.8 2.9l5.7-5.7C34.1 6.5 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-1.9 13.5-5l-6.2-5.2C29.5 35.5 26.9 36 24 36c-5.2 0-9.6-2.8-11.3-7l-6.5 5C9.6 39.6 16.3 44 24 44z"/>
                <path fill="#1976D2" d="M43.6 20H24v8h11.3c-.8 2.3-2.3 4.2-4.3 5.5l6.2 5.2C41 35.2 44 30 44 24c0-1.3-.1-2.7-.4-4z"/>
              </svg>
              Continue with Google
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <div style={{ flex: 1, height: '0.5px', background: C.bdr }} />
              <span style={{ fontSize: 11, color: C.muted }}>or</span>
              <div style={{ flex: 1, height: '0.5px', background: C.bdr }} />
            </div>

            {/* Email */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: 'block', fontSize: 11, color: C.muted, marginBottom: 5 }}>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="you@company.com" style={inp}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                onFocus={e => e.target.style.borderColor = C.accent}
                onBlur={e => e.target.style.borderColor = C.bdr} />
            </div>

            {/* Password */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', fontSize: 11, color: C.muted, marginBottom: 5 }}>Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'Min. 6 characters' : '‚Ä¢‚Ä¢‚Ä¢‚Ä¢‚Ä¢‚Ä¢‚Ä¢‚Ä¢'} style={inp}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                onFocus={e => e.target.style.borderColor = C.accent}
                onBlur={e => e.target.style.borderColor = C.bdr} />
            </div>

            {/* Error / success */}
            {error && (
              <div style={{ background: 'rgba(220,60,60,0.10)', border: '0.5px solid rgba(220,60,60,0.3)', borderRadius: 7, padding: '9px 13px', fontSize: 12.5, color: '#FF7070', marginBottom: 14 }}>
                {error}
              </div>
            )}
            {success && (
              <div style={{ background: 'rgba(76,175,130,0.10)', border: '0.5px solid rgba(76,175,130,0.3)', borderRadius: 7, padding: '9px 13px', fontSize: 12.5, color: C.green, marginBottom: 14 }}>
                {success}
              </div>
            )}

            {/* Submit */}
            <button onClick={handleSubmit} disabled={loading}
              style={{ width: '100%', padding: '11px', background: C.accent, color: '#fff', border: 'none', borderRadius: 8, fontSize: 13.5, fontWeight: 500, cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.8 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {loading ? <><Spinner /> {mode === 'login' ? 'Signing in‚Ä¶' : 'Creating account‚Ä¶'}</> : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </div>

          {/* Toggle mode */}
          <p style={{ textAlign: 'center', marginTop: 18, fontSize: 13, color: C.muted }}>
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setSuccess(''); }}
              style={{ background: 'none', border: 'none', color: C.accent, cursor: 'pointer', fontSize: 13, fontWeight: 500 }}>
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>

          <p style={{ textAlign: 'center', marginTop: 14, fontSize: 11, color: '#444' }}>
            Powered by ContentGap ¬∑ Built with Claude
          </p>
        </div>
      </div>
    </>
  );
}

