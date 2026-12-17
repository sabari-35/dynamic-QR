import React, { useState } from 'react';
import { ShieldCheck, Users, UserPlus, Mail, Lock, Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle.jsx';
import { api } from '../lib/api.js';

export function LoginScreen({ theme, onToggleTheme, onAuthenticated }) {
  const [role, setRole] = useState('admin');
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      const res = mode === 'login'
        ? await api.login({ email, password, role })
        : await api.register({ name, email, password, role });

      if (res.requiresEmailConfirmation) {
        setInfoMsg(res.message);
        setMode('login');
      } else {
        onAuthenticated(res.token, res.user, res.refreshToken);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleOAuth = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.oauthUrl({ redirectTo: window.location.origin });
      if (res.url) {
        window.location.href = res.url;
      }
    } catch (err) {
      setError(err.message || 'Google OAuth not enabled in Supabase Auth settings');
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', padding: '18px 16px 36px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ width: '100%', maxWidth: 460, display: 'flex', justifyContent: 'flex-end', marginBottom: 14 }}>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>

      <div style={{ textAlign: 'center', marginBottom: 22 }}>
        <div className="font-brand" style={{ fontSize: 42, color: 'var(--accent)', lineHeight: 1.15 }}>
          DynamicQR
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.2em', color: 'var(--text-muted)', marginTop: 6 }}>
          SMART LINK &amp; QR ENGINE
        </div>
      </div>

      <div className="neu-card" style={{ width: '100%', maxWidth: 440, padding: '22px 22px 26px' }}>
        <div className="neu-segment" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 22 }}>
          <button
            type="button"
            className={`neu-segment-btn ${role === 'admin' ? 'active' : ''}`}
            onClick={() => { setRole('admin'); setError(''); }}
          >
            <ShieldCheck size={16} />
            Admin Login
          </button>
          <button
            type="button"
            className={`neu-segment-btn ${role === 'team' ? 'active' : ''}`}
            onClick={() => { setRole('team'); setError(''); }}
          >
            <Users size={16} />
            Team Login
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
              {mode === 'login' ? 'Welcome Back' : 'Create Account'}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
              {mode === 'login'
                ? 'Sign in with Supabase Auth'
                : 'Register a new DynamicQR account'}
            </p>
          </div>
          <button
            type="button"
            className="neu-pill-btn"
            style={{ padding: '8px 13px', fontSize: 12, color: 'var(--accent)', flexShrink: 0 }}
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
              setInfoMsg('');
            }}
          >
            <UserPlus size={14} />
            {mode === 'login' ? 'Create New' : 'Sign In'}
          </button>
        </div>

        {error && (
          <div className="neu-inset" style={{ padding: '10px 14px', marginBottom: 14, color: 'var(--red)', fontSize: 13, fontWeight: 700 }}>
            {error}
          </div>
        )}

        {infoMsg && (
          <div className="neu-inset" style={{ padding: '10px 14px', marginBottom: 14, color: 'var(--green)', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={16} /> {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div style={{ marginBottom: 14 }}>
              <label className="neu-label">FULL NAME</label>
              <input
                className="neu-input"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div style={{ marginBottom: 16 }}>
            <label className="neu-label">{role === 'admin' ? 'ADMIN EMAIL' : 'TEAM EMAIL'}</label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="neu-input"
                style={{ paddingLeft: 42 }}
                type="email"
                placeholder="Enter Your Mail Id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ marginBottom: 20 }}>
            <label className="neu-label">PASSWORD</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: 15, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                className="neu-input"
                style={{ paddingLeft: 42, paddingRight: 42 }}
                type={showPass ? 'text' : 'password'}
                placeholder="Enter password (min 6 chars)"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}
                aria-label="Toggle password visibility"
              >
                {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="neu-primary-btn"
            style={{ width: '100%', padding: '14px 18px', fontSize: 15 }}
            disabled={loading}
          >
            {loading ? 'Connecting...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            <ArrowRight size={17} />
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '18px 0' }}>
          <div style={{ flex: 1, height: 1, background: 'var(--shadow-dark)', opacity: 0.4 }} />
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em' }}>OR</span>
          <div style={{ flex: 1, height: 1, background: 'var(--shadow-dark)', opacity: 0.4 }} />
        </div>

        <button
          type="button"
          className="neu-pill-btn"
          style={{ width: '100%', padding: '13px 16px', borderRadius: 16, fontSize: 14, color: 'var(--accent)' }}
          onClick={handleGoogleOAuth}
          disabled={loading}
        >
          <span style={{ fontWeight: 800, fontSize: 16, background: 'linear-gradient(90deg, #4285F4, #EA4335, #FBBC05, #34A853)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            G
          </span>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
