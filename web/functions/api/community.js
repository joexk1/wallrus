// GET /api/community  -> approved community scenes (public).
import { json } from '../../lib/community.js';

export async function onRequestGet({ env }) {
  const kv = env.COMMUNITY;
  if (!kv) return json({ count: 0, scenes: [] });
  let scenes = [];
  try { scenes = JSON.parse((await kv.get('index:approved')) || '[]'); } catch { scenes = []; }
  if (!Array.isArray(scenes)) scenes = [];
  return json({ count: scenes.length, scenes }, 200, { 'Cache-Control': 'public, max-age=60' });
}
