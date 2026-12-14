import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const supabase = createClient(supabaseUrl, supabaseKey);

export function generateKeyCode() {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `KG-${part()}-${part()}-${part()}`;
}

export function isAdmin(req) {
  const token = req.headers['x-admin-secret'];
  return token && token === process.env.ADMIN_SECRET;
}

export function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-secret');
}
