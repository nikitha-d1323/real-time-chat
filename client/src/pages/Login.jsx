import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthCard from '../components/AuthCard';
import { inputClass, primaryButton } from '../utils';

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in (or just signed in): go back to where the user was heading
  if (user) return <Navigate to={location.state?.from?.pathname || '/'} replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!form.username.trim() || !form.password) return setError('Enter your username and password');
    setBusy(true);
    try {
      await login(form.username, form.password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Log in"
      subtitle="Welcome back"
      footer={<>New here? <Link to="/register" className="text-indigo-600 hover:underline">Create an account</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <input className={inputClass} placeholder="Username" autoComplete="username" autoFocus
          value={form.username} onChange={set('username')} />
        <input className={inputClass} type="password" placeholder="Password" autoComplete="current-password"
          value={form.password} onChange={set('password')} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? 'Logging in...' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}
