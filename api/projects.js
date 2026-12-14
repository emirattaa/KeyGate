import { supabase, setCors, getAuthUser, randomToken } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = await getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  if (req.method === 'GET') {
    const { data: owned } = await supabase
      .from('projects')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    const { data: memberships } = await supabase
      .from('project_members')
      .select('role, projects(*)')
      .eq('user_id', user.id);

    const list = [
      ...(owned || []).map(p => ({ ...p, role: 'owner' })),
      ...(memberships || []).filter(m => m.projects).map(m => ({ ...m.projects, role: m.role }))
    ];

    return res.status(200).json({ projects: list });
  }

  if (req.method === 'POST') {
    const { name, slug } = req.body || {};
    const cleanSlug = (slug || name || '')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (!name || !cleanSlug || cleanSlug.length < 3) {
      return res.status(400).json({ error: 'Project name and URL slug (min 3 characters) are required.' });
    }

    const apiKey = 'kg_live_' + randomToken(16);
    const { data: project, error } = await supabase
      .from('projects')
      .insert({
        owner_id: user.id,
        name: name.trim(),
        slug: cleanSlug,
        api_key: apiKey
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'This project slug is already in use.' });
      return res.status(500).json({ error: error.message });
    }

    await supabase.from('tiers').insert([
      { project_id: project.id, name: '1 Hour Access', duration_hours: 1, required_ads: 1, ad_wait_seconds: 10, ad_url: 'https://example.com/ad-step-1' },
      { project_id: project.id, name: '12 Hours Access', duration_hours: 12, required_ads: 2, ad_wait_seconds: 10, ad_url: 'https://example.com/ad-step-2' },
      { project_id: project.id, name: '24 Hours Access', duration_hours: 24, required_ads: 3, ad_wait_seconds: 10, ad_url: 'https://example.com/ad-step-3' }
    ]);

    return res.status(200).json({ project: { ...project, role: 'owner' } });
  }

  if (req.method === 'DELETE') {
    const { project_id } = req.body || {};
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', project_id)
      .eq('owner_id', user.id);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ deleted: true });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}
