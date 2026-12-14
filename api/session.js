import { supabase, setCors } from './_supabase.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const { tier_id } = req.body;
    const { data: tier, error: tierErr } = await supabase
      .from('tiers')
      .select('*')
      .eq('id', tier_id)
      .single();

    if (tierErr || !tier) return res.status(404).json({ error: 'Paket bulunamadı.' });

    const { data: session, error: sessErr } = await supabase
      .from('sessions')
      .insert({
        tier_id: tier.id,
        current_step: 0,
        required_steps: tier.required_ads
      })
      .select()
      .single();

    if (sessErr) return res.status(500).json({ error: sessErr.message });

    return res.status(200).json({
      session_id: session.id,
      current_step: session.current_step,
      required_steps: session.required_steps,
      ad_wait_seconds: tier.ad_wait_seconds,
      ad_url: tier.ad_url
    });
  }

  if (req.method === 'PUT') {
    const { session_id, action } = req.body;

    const { data: session, error } = await supabase
      .from('sessions')
      .select('*, tiers(*)')
      .eq('id', session_id)
      .single();

    if (error || !session) return res.status(404).json({ error: 'Oturum bulunamadı.' });
    if (session.completed) return res.status(200).json({ completed: true, current_step: session.current_step });

    if (action === 'start_ad') {
      await supabase
        .from('sessions')
        .update({ step_started_at: new Date().toISOString() })
        .eq('id', session_id);

      return res.status(200).json({
        started: true,
        wait_seconds: session.tiers.ad_wait_seconds,
        ad_url: session.tiers.ad_url
      });
    }

    if (action === 'complete_ad') {
      if (!session.step_started_at) {
        return res.status(400).json({ error: 'Önce reklamı açmalısın.' });
      }

      const elapsed = (Date.now() - new Date(session.step_started_at).getTime()) / 1000;
      const requiredWait = session.tiers.ad_wait_seconds;

      if (elapsed < requiredWait) {
        return res.status(400).json({
          error: `Çok hızlı geçtin. ${Math.ceil(requiredWait - elapsed)} saniye daha bekle.`
        });
      }

      const nextStep = session.current_step + 1;
      const isCompleted = nextStep >= session.required_steps;

      await supabase
        .from('sessions')
        .update({
          current_step: nextStep,
          step_started_at: null,
          completed: isCompleted
        })
        .eq('id', session_id);

      return res.status(200).json({
        current_step: nextStep,
        required_steps: session.required_steps,
        completed: isCompleted
      });
    }

    return res.status(400).json({ error: 'Geçersiz işlem.' });
  }

  return res.status(405).json({ error: 'Yöntem desteklenmiyor.' });
}
