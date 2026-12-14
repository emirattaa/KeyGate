import { supabase, isAdmin, setCors } from './_supabase.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('tiers')
      .select('*')
      .order('duration_hours', { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ tiers: data });
  }

  if (req.method === 'POST') {
    if (!isAdmin(req)) return res.status(401).json({ error: 'Yetkisiz erişim.' });

    const { id, label, duration_hours, required_ads, ad_wait_seconds, ad_url } = req.body;
    if (!id || !label || !duration_hours || !required_ads || !ad_url) {
      return res.status(400).json({ error: 'Eksik alan var.' });
    }

    const { data, error } = await supabase
      .from('tiers')
      .upsert({
        id,
        label,
        duration_hours: Number(duration_hours),
        required_ads: Number(required_ads),
        ad_wait_seconds: Number(ad_wait_seconds || 10),
        ad_url
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ tier: data });
  }

  return res.status(405).json({ error: 'Yöntem desteklenmiyor.' });
}
