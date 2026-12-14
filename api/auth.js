import { supabase, setCors, hashPassword, verifyPassword, randomToken, getAuthUser } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const user = await getAuthUser(req);
    if (!user) return res.status(401).json({ error: 'Session expired or invalid.' });
    return res.status(200).json({ user });
  }

  if (req.method === 'POST') {
    const { action, username, password } = req.body || {};
    const cleanUser = (username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');

    if (!cleanUser || !password || cleanUser.length < 3 || password.length < 4) {
      return res.status(400).json({ error: 'Username must be at least 3 characters and password at least 4.' });
    }

    if (action === 'register') {
      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('username', cleanUser)
        .single();

      if (existing) return res.status(409).json({ error: 'Username is already taken.' });

      const { data: user, error } = await supabase
        .from('users')
        .insert({ username: cleanUser, password_hash: hashPassword(password) })
        .select('id, username')
        .single();

      if (error) return res.status(500).json({ error: error.message });

      const token = randomToken(32);
      const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      await supabase.from('auth_tokens').insert({ token, user_id: user.id, expires_at: expiresAt });

      return res.status(200).json({ token, user });
    }

    if (action === 'login') {
      const { data: user } = await supabase
        .from('users')
        .select('*')
        .eq('username', cleanUser)
        .single();

      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid username or password.' });
      }

      const token = randomToken(32);
      const expiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
      await supabase.from('auth_tokens').insert({ token, user_id: user.id, expires_at: expiresAt });

      return res.status(200).json({ token, user: { id: user.id, username: user.username } });
    }

    return res.status(400).json({ error: 'Invalid action.' });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}
