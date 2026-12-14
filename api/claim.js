import { supabase, generateKeyCode, setCors } from './_supabase.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Yöntem desteklenmiyor.' });

  const { session_id } = req.body;
  const { data: session, error } = await supabase
    .from('sessions')
    .select('*, tiers(*)')
    .eq('id', session_id)
    .single();

  if (error || !session) return res.status(404).json({ error: 'Oturum bulunamadı.' });
  if (!session.completed) return res.status(403).json({ error: 'Tüm reklam adımları tamamlanmadı.' });
  if (session.claimed) return res.status(409).json({ error: 'Bu oturumun anahtarı zaten alındı.' });

  const keyCode = generateKeyCode();
  const expiresAt = new Date(Date.now() + session.tiers.duration_hours * 3600 * 1000).toISOString();

  const { error: keyErr } = await supabase.from('keys').insert({
    key_code: keyCode,
    tier_id: session.tier_id,
    expires_at: expiresAt
  });

  if (keyErr) return res.status(500).json({ error: keyErr.message });

  await supabase.from('sessions').update({ claimed: true }).eq('id', session_id);

  return res.status(200).json({
    key: keyCode,
    expires_at: expiresAt,
    duration_hours: session.tiers.duration_hours
  });
}
