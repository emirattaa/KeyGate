import { supabase, setCors, getAuthUser, getProjectAccess, generateKeyCode } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = await getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Giriş yapmalısın.' });

  const projectId = req.method === 'GET' ? req.query.project_id : req.body?.project_id;
  const access = await getProjectAccess(user.id, projectId);
  if (!access) return res.status(403).json({ error: 'Yetkisiz.' });

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('keys')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ keys: data || [] });
  }

  // Manuel anahtar oluşturma
  if (req.method === 'POST') {
    const { duration_hours, note } = req.body || {};
    const hours = Number(duration_hours || 24);
    const keyCode = generateKeyCode('KG');
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

    const { data, error } = await supabase
      .from('keys')
      .insert({
        key_code: keyCode,
        project_id: projectId,
        tier_name: `Manuel (${hours}s)`,
        note: (note || '').trim() || null,
        expires_at: expiresAt
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ key: data });
  }

  // Anlık işlemler: Çıkar (revoke), Geri Al, HWID Sıfırla, Süre Ekle
  if (req.method === 'PATCH') {
    const { key_code, action, hours } = req.body || {};
    if (!key_code || !action) return res.status(400).json({ error: 'Eksik parametre.' });

    if (action === 'revoke') {
      await supabase.from('keys').update({ revoked: true }).eq('key_code', key_code).eq('project_id', projectId);
    } else if (action === 'unrevoke') {
      await supabase.from('keys').update({ revoked: false }).eq('key_code', key_code).eq('project_id', projectId);
    } else if (action === 'reset_hwid') {
      await supabase.from('keys').update({ hwid: null }).eq('key_code', key_code).eq('project_id', projectId);
    } else if (action === 'extend') {
      const { data: current } = await supabase
        .from('keys')
        .select('expires_at')
        .eq('key_code', key_code)
        .eq('project_id', projectId)
        .single();

      if (current) {
        const base = Math.max(Date.now(), new Date(current.expires_at).getTime());
        const nextExp = new Date(base + Number(hours || 24) * 3600 * 1000).toISOString();
        await supabase.from('keys').update({ expires_at: nextExp, revoked: false }).eq('key_code', key_code);
      }
    }

    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const { key_code } = req.body || {};
    await supabase.from('keys').delete().eq('key_code', key_code).eq('project_id', projectId);
    return res.status(200).json({ deleted: true });
  }

  return res.status(405).json({ error: 'Yöntem desteklenmiyor.' });
}
