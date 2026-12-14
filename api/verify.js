import { supabase, isAdmin, setCors } from './_supabase.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET' && req.query.list === '1') {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Yetkisiz.' });
    const { data, error } = await supabase
      .from('keys')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ keys: data });
  }

  if (req.method === 'DELETE') {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Yetkisiz.' });
    const { key } = req.body;
    await supabase.from('keys').update({ revoked: true }).eq('key_code', key);
    return res.status(200).json({ revoked: true });
  }

  const key = req.method === 'POST' ? req.body?.key : req.query?.key;
  const hwid = req.method === 'POST' ? req.body?.hwid : req.query?.hwid;

  if (!key) return res.status(400).json({ valid: false, reason: 'Anahtar eksik.' });

  const { data: record, error } = await supabase
    .from('keys')
    .select('*')
    .eq('key_code', key.trim())
    .single();

  if (error || !record) return res.status(404).json({ valid: false, reason: 'Geçersiz anahtar.' });
  if (record.revoked) return res.status(403).json({ valid: false, reason: 'Anahtar iptal edilmiş.' });

  const now = Date.now();
  const exp = new Date(record.expires_at).getTime();
  if (now >= exp) return res.status(403).json({ valid: false, reason: 'Anahtar süresi doldu.' });

  if (hwid) {
    if (!record.hwid) {
      await supabase.from('keys').update({ hwid }).eq('key_code', record.key_code);
    } else if (record.hwid !== hwid) {
      return res.status(403).json({ valid: false, reason: 'HWID uyuşmuyor.' });
    }
  }

  return res.status(200).json({
    valid: true,
    expires_at: record.expires_at,
    remaining_seconds: Math.floor((exp - now) / 1000)
  });
}
