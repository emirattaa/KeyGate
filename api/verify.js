import { supabase, setCors } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
  const projectRef = (src.project || '').trim();
  const key = (src.key || '').trim();
  const hwid = (src.hwid || '').trim();
  const accountName = (src.account || src.username || '').trim();
  const accountId = String(src.account_id || src.userid || '').trim();
  const platform = (src.platform || 'Roblox').trim();
  const executor = (src.executor || '').trim();

  if (!projectRef || !key) {
    return res.status(400).json({ valid: false, reason: 'Missing project or key parameter.' });
  }

  const { data: project } = await supabase
    .from('projects')
    .select('id, name')
    .or(`slug.eq.${projectRef},api_key.eq.${projectRef}`)
    .single();

  if (!project) {
    return res.status(404).json({ valid: false, reason: 'Project not found.' });
  }

  // Record HWID + Account telemetry even on attempted connections (tracks alts & ban evaders)
  if (hwid) {
    const resolvedAccount = accountName || 'Unidentified Client';
    const { data: existingAcc } = await supabase
      .from('hwid_accounts')
      .select('id, seen_count')
      .eq('project_id', project.id)
      .eq('hwid', hwid)
      .eq('account_name', resolvedAccount)
      .eq('account_id', accountId)
      .single();

    if (existingAcc) {
      await supabase
        .from('hwid_accounts')
        .update({
          last_seen_at: new Date().toISOString(),
          seen_count: Number(existingAcc.seen_count || 1) + 1,
          last_key: key,
          platform: platform || 'Roblox',
          ...(executor ? { executor } : {})
        })
        .eq('id', existingAcc.id);
    } else {
      await supabase
        .from('hwid_accounts')
        .insert({
          project_id: project.id,
          hwid,
          account_name: resolvedAccount,
          account_id: accountId,
          platform: platform || 'Roblox',
          executor: executor || null,
          last_key: key
        });
    }

    // Check if HWID is banned
    const { data: bannedHwid } = await supabase
      .from('banned_hwids')
      .select('reason')
      .eq('project_id', project.id)
      .eq('hwid', hwid)
      .single();

    if (bannedHwid) {
      return res.status(403).json({
        valid: false,
        banned: true,
        reason: `HWID Banned: ${bannedHwid.reason}`
      });
    }
  }

  const { data: record } = await supabase
    .from('keys')
    .select('*')
    .eq('key_code', key)
    .eq('project_id', project.id)
    .single();

  if (!record) return res.status(404).json({ valid: false, reason: 'Invalid license key.' });
  if (record.revoked) return res.status(403).json({ valid: false, reason: 'Key revoked by administrator.' });

  const now = Date.now();
  const exp = new Date(record.expires_at).getTime();
  if (now >= exp) {
    return res.status(403).json({ valid: false, reason: 'License key has expired.' });
  }

  const updates = { last_seen_at: new Date().toISOString() };

  if (hwid) {
    if (!record.hwid) {
      updates.hwid = hwid;
    } else if (record.hwid !== hwid) {
      return res.status(403).json({ valid: false, reason: 'HWID mismatch. Key is locked to another device.' });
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
