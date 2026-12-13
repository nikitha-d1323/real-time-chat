import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthCard from '../components/AuthCard';
import { inputClass, primaryButton } from '../utils';

export default function Register() {
  const { user, register } = useAuth();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(form.username.trim())) {
      return setError('Username must be 3 to 20 letters, numbers or underscores');
    }
    if (form.password.length < 6) return setError('Password must be at least 6 characters');
    setBusy(true);
    try {
      await register(form.username.trim(), form.password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Create an account"
      subtitle="Pick a username and start chatting"
      footer={<>Already have an account? <Link to="/login" className="text-indigo-600 hover:underline">Log in</Link></>}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <input className={inputClass} placeholder="Username (letters, numbers, _)" autoComplete="username" autoFocus
          value={form.username} onChange={set('username')} />
        <input className={inputClass} type="password" placeholder="Password (min 6 characters)" autoComplete="new-password"
          value={form.password} onChange={set('password')} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className={`${primaryButton} w-full`}>
          {busy ? 'Creating account...' : 'Sign up'}
        </button>
      </form>
    </AuthCard>
  );
}
