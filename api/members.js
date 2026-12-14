import { supabase, setCors, getAuthUser, getProjectAccess } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const user = await getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });

  const projectId = req.method === 'GET' ? req.query.project_id : req.body?.project_id;
  const access = await getProjectAccess(user.id, projectId);
  if (!access) return res.status(403).json({ error: 'No access to this project.' });

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('project_members')
      .select('id, role, created_at, users(id, username)')
      .eq('project_id', projectId);

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ members: data });
  }

  if (access.role !== 'owner' && access.role !== 'admin') {
    return res.status(403).json({ error: 'Only owners or admins can manage team members.' });
  }

  if (req.method === 'POST') {
    const { username, role } = req.body || {};
    const cleanUser = (username || '').trim().toLowerCase();

    const { data: target } = await supabase
      .from('users')
      .select('id, username')
      .eq('username', cleanUser)
      .single();

    if (!target) return res.status(404).json({ error: 'User not found. They must sign up on KeyGate first.' });
    if (target.id === access.project.owner_id) return res.status(400).json({ error: 'Project owner already has full access.' });

    const { data, error } = await supabase
      .from('project_members')
      .upsert({
        project_id: projectId,
        user_id: target.id,
        role: role === 'admin' ? 'admin' : 'mod'
      }, { onConflict: 'project_id,user_id' })
      .select('id, role, users(id, username)')
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ member: data });
  }

  if (req.method === 'DELETE') {
    const { member_id } = req.body || {};
    await supabase.from('project_members').delete().eq('id', member_id).eq('project_id', projectId);
    return res.status(200).json({ removed: true });
  }

  return res.status(405).json({ error: 'Method not allowed.' });
}
