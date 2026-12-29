import { useState } from 'react';
import { request } from '../services/api.js';

export default function Login({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    try { onLogin((await request('/api/auth/dashboard', null, { password })).token); }
    catch (err) { setError(err.message); }
  }
  return (
    <form className="login" onSubmit={submit}>
      <h1>Dezy Mapping</h1>
      <input type="password" placeholder="Dashboard password" value={password}
        onChange={(e) => setPassword(e.target.value)} autoFocus />
      <button>Sign in</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
