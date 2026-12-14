import { supabase, setCors, getAuthUser, getProjectAccess } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = await getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const projectId = req.method === 'GET' ? req.query.project_id : req.body?.project_id;
  const access = await getProjectAccess(user.id, projectId);
  if (!access) return res.status(403).json({ error: 'Unauthorized.' });

  if (req.method === 'GET') {
    const [{ data: accounts }, { data: bans }, { data: keys }] = await Promise.all([
      supabase
        .from('hwid_accounts')
        .select('*')
        .eq('project_id', projectId)
        .order('last_seen_at', { ascending: false }),
      supabase
        .from('banned_hwids')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),
      supabase
        .from('keys')
        .select('key_code, hwid, tier_name, note, revoked, expires_at, last_seen_at')
        .eq('project_id', projectId)
        .not('hwid', 'is', null)
    ]);

    const map = new Map();

    const ensureEntry = (hwid) => {
      if (!map.has(hwid)) {
        map.set(hwid, {
          hwid,
          banned: false,
          ban_reason: null,
          banned_by: null,
          banned_at: null,
          accounts: [],
          keys: [],
          total_connections: 0,
          last_seen_at: null
        });
      }
      return map.get(hwid);
    };

    for (const b of (bans || [])) {
      const entry = ensureEntry(b.hwid);
      entry.banned = true;
      entry.ban_reason = b.reason;
      entry.banned_by = b.banned_by;
      entry.banned_at = b.created_at;
      if (!entry.last_seen_at || new Date(b.created_at) > new Date(entry.last_seen_at)) {
        entry.last_seen_at = b.created_at;
      }
    }

    for (const acc of (accounts || [])) {
      const entry = ensureEntry(acc.hwid);
      entry.accounts.push(acc);
      entry.total_connections += Number(acc.seen_count || 1);
      if (!entry.last_seen_at || new Date(acc.last_seen_at) > new Date(entry.last_seen_at)) {
        entry.last_seen_at = acc.last_seen_at;
      }
    }

    for (const k of (keys || [])) {
      if (!k.hwid) continue;
      const entry = ensureEntry(k.hwid);
      entry.keys.push(k);
      if (k.last_seen_at && (!entry.last_seen_at || new Date(k.last_seen_at) > new Date(entry.last_seen_at))) {
        entry.last_seen_at = k.last_seen_at;
      }
    }

    const hwids = Array.from(map.values()).sort((a, b) => {
      const ta = a.last_seen_at ? new Date(a.last_seen_at).getTime() : 0;
      const tb = b.last_seen_at ? new Date(b.last_seen_at).getTime() : 0;
      return tb - ta;
    });

    return res.status(200).json({ hwids });
  }

  if (req.method === 'POST') {
    const { action, hwid, reason, revoke_keys } = req.body || {};
    const cleanHwid = (hwid || '').trim();
    if (!cleanHwid) return res.status(400).json({ error: 'HWID is required.' });

    if (action === 'ban') {
      const { error } = await supabase
        .from('banned_hwids')
        .upsert({
          project_id: projectId,
          hwid: cleanHwid,
          reason: (reason || '').trim() || 'Banned by administrator',
          banned_by: user.username
        }, { onConflict: 'project_id,hwid' });

      if (error) return res.status(500).json({ error: error.message });

      if (revoke_keys !== false) {
        await supabase
          .from('keys')
          .update({ revoked: true })
          .eq('project_id', projectId)
          .eq('hwid', cleanHwid);
      }

      return res.status(200).json({ banned: true });
    }

    if (action === 'unban') {
      await supabase
        .from('banned_hwids')
        .delete()
        .eq('project_id', projectId)
        .eq('hwid', cleanHwid);

      return res.status(200).json({ unbanned: true });
    }

    return res.status(400).json({ error: 'Invalid action.' });
  }

  if (req.method === 'DELETE') {
    const { account_row_id } = req.body || {};
    if (!account_row_id) return res.status(400).json({ error: 'Missing account_row_id.' });

    await supabase
      .from('hwid_accounts')
      .delete()
      .eq('id', account_row_id)
      .eq('project_id', projectId);

    return res.status(200).json({ deleted: true });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}
