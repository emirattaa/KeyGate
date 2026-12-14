import { supabase, setCors, generateKeyCode } from './_lib.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });

  const { action, slug, tier_id, session_id } = req.body || {};

  if (action === 'start_session') {
    const { data: project } = await supabase.from('projects').select('id').eq('slug', slug).single();
    if (!project) return res.status(404).json({ error: 'Project not found.' });

    const { data: tier } = await supabase
      .from('tiers')
      .select('*')
      .eq('id', tier_id)
      .eq('project_id', project.id)
      .single();

    if (!tier) return res.status(404).json({ error: 'Tier not found.' });

    const { data: session, error } = await supabase
      .from('sessions')
      .insert({
        project_id: project.id,
        tier_id: tier.id,
        current_step: 0,
        required_steps: tier.required_ads
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    return res.status(200).json({
      session_id: session.id,
      current_step: 0,
      required_steps: tier.required_ads,
      ad_wait_seconds: tier.ad_wait_seconds
    });
  }

  if (action === 'start_ad') {
    const { data: session } = await supabase
      .from('sessions')
      .select('*, tiers(*)')
      .eq('id', session_id)
      .single();

    if (!session) return res.status(404).json({ error: 'Session not found.' });

    await supabase
      .from('sessions')
      .update({ step_started_at: new Date().toISOString() })
      .eq('id', session_id);

    return res.status(200).json({
      ad_url: session.tiers.ad_url,
      wait_seconds: session.tiers.ad_wait_seconds
    });
  }

  if (action === 'complete_ad') {
    const { data: session } = await supabase
      .from('sessions')
      .select('*, tiers(*)')
      .eq('id', session_id)
      .single();

    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.step_started_at) return res.status(400).json({ error: 'Open the sponsor link first.' });

    const elapsed = (Date.now() - new Date(session.step_started_at).getTime()) / 1000;
    if (elapsed < session.tiers.ad_wait_seconds) {
      return res.status(400).json({
        error: `Verification too fast. Wait ${Math.ceil(session.tiers.ad_wait_seconds - elapsed)} more seconds.`
      });
    }

    const nextStep = session.current_step + 1;
    const completed = nextStep >= session.required_steps;

    await supabase
      .from('sessions')
      .update({ current_step: nextStep, step_started_at: null, completed })
      .eq('id', session_id);

    return res.status(200).json({
      current_step: nextStep,
      required_steps: session.required_steps,
      completed
    });
  }

  if (action === 'claim_key') {
    const { data: session } = await supabase
      .from('sessions')
      .select('*, tiers(*)')
      .eq('id', session_id)
      .single();

    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.completed) return res.status(403).json({ error: 'Complete all verification steps first.' });
    if (session.claimed) return res.status(409).json({ error: 'Key already issued for this session.' });

    const keyCode = generateKeyCode('KG');
    const expiresAt = new Date(Date.now() + session.tiers.duration_hours * 3600 * 1000).toISOString();

    const { error } = await supabase.from('keys').insert({
      key_code: keyCode,
      project_id: session.project_id,
      tier_name: session.tiers.name,
      expires_at: expiresAt
    });

    if (error) return res.status(500).json({ error: error.message });
    await supabase.from('sessions').update({ claimed: true }).eq('id', session_id);

    return res.status(200).json({
      key: keyCode,
      expires_at: expiresAt,
      duration_hours: session.tiers.duration_hours
    });
  }

  return res.status(400).json({ error: 'Invalid action.' });
}
