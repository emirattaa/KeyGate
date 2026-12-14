import { supabase, setCors, getAuthUser, getProjectAccess } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET' && req.query.slug) {
    const { data: project } = await supabase
      .from('projects')
      .select('id, name, slug')
      .eq('slug', req.query.slug)
      .single();

    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const { data: tiers } = await supabase
      .from('tiers')
      .select('id, name, duration_hours, required_ads, ad_wait_seconds')
      .eq('project_id', project.id)
      .order('duration_hours', { ascending: true });

    return res.status(200).json({ project, tiers: tiers || [] });
  }

  const user = await getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const projectId = req.method === 'GET' ? req.query.project_id : req.body?.project_id;
  const access = await getProjectAccess(user.id, projectId);
  if (!access) return res.status(403).json({ error: 'Unauthorized.' });

  if (req.method === 'GET') {
    const { data } = await supabase
      .from('tiers')
      .select('*')
      .eq('project_id', projectId)
      .order('duration_hours', { ascending: true });

    return res.status(200).json({ tiers: data || [] });
  }

  if (req.method === 'POST') {
    const { id, name, duration_hours, required_ads, ad_wait_seconds, ad_url } = req.body || {};
    if (!name || !duration_hours || !required_ads || !ad_url) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const payload = {
      project_id: projectId,
      name: name.trim(),
      duration_hours: Number(duration_hours),
      required_ads: Number(required_ads),
      ad_wait_seconds: Number(ad_wait_seconds || 10),
      ad_url: ad_url.trim()
    };

    let result;
    if (id) {
      result = await supabase.from('tiers').update(payload).eq('id', id).eq('project_id', projectId).select().single();
    } else {
      result = await supabase.from('tiers').insert(payload).select().single();
    }

    if (result.error) return res.status(500).json({ error: result.error.message });
    return res.status(200).json({ tier: result.data });
  }

  if (req.method === 'DELETE') {
    const { tier_id } = req.body || {};
    await supabase.from('tiers').delete().eq('id', tier_id).eq('project_id', projectId);
    return res.status(200).json({ deleted: true });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}
