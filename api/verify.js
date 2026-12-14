import { supabase, setCors } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
  const projectRef = (src.project || '').trim();
  const key = (src.key || '').trim();
  const hwid = (src.hwid || '').trim();

  if (!projectRef || !key) {
    return res.status(400).json({ valid: false, reason: 'project ve key parametreleri zorunlu.' });
  }

  // Proje slug veya api_key ile bulunabilir
  const { data: project } = await supabase
    .from('projects')
    .select('id, name')
    .or(`slug.eq.${projectRef},api_key.eq.${projectRef}`)
    .single();

  if (!project) {
    return res.status(404).json({ valid: false, reason: 'Proje bulunamadı.' });
  }

  const { data: record } = await supabase
    .from('keys')
    .select('*')
    .eq('key_code', key)
    .eq('project_id', project.id)
    .single();

  if (!record) return res.status(404).json({ valid: false, reason: 'Geçersiz anahtar.' });
  if (record.revoked) return res.status(403).json({ valid: false, reason: 'Anahtar iptal edildi (Çıkarıldın).' });

  const now = Date.now();
  const exp = new Date(record.expires_at).getTime();
  if (now >= exp) {
    return res.status(403).json({ valid: false, reason: 'Anahtar süresi doldu.' });
  }

  const updates = { last_seen_at: new Date().toISOString() };

  if (hwid) {
    if (!record.hwid) {
      updates.hwid = hwid;
    } else if (record.hwid !== hwid) {
      return res.status(403).json({ valid: false, reason: 'HWID uyuşmuyor. Anahtar başka cihaza kilitli.' });
    }
  }

  await supabase.from('keys').update(updates).eq('key_code', record.key_code);

  return res.status(200).json({
    valid: true,
    project: project.name,
    tier: record.tier_name,
    expires_at: record.expires_at,
    remaining_seconds: Math.floor((exp - now) / 1000)
  });
}
