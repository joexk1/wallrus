// GET /community/<id>.js | /community/<id>.html
// Serves the reviewed snapshot of an APPROVED community scene, for `wallrus set` and for the
// sandboxed preview iframe. Never served as a renderable document on this origin:
//   .js   -> text/javascript (module import / curl only)
//   .html -> text/plain (wallrus downloads it; browsers show text, never render it here)
// plus nosniff and a CSP sandbox in case anything tries to render it as a page.
import { ID_RE } from '../../lib/community.js';

const notFound = () => new Response('not found\n', {
  status: 404,
  headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
});

export async function onRequestGet({ request, params, env }) {
  const kv = env.COMMUNITY;
  const rawName = String(params.file || new URL(request.url).pathname.replace(/^\/community\//, ''));
  const m = rawName.match(/^(.+)\.(js|html)$/);
  if (!kv || !m || !ID_RE.test(m[1])) return notFound();
  const [, id, ext] = m;

  let rec;
  try { rec = JSON.parse((await kv.get(`sub:${id}`)) || 'null'); } catch { rec = null; }
  let isApproved = rec && rec.status === 'approved' && rec.kind === ext;
  if (!isApproved) {
    try {
      const idx = JSON.parse((await kv.get('index:approved')) || '[]');
      isApproved = Array.isArray(idx) && idx.some((e) => e.id === id && e.kind === ext);
    } catch {}
  }
  if (!isApproved) return notFound();
  const src = await kv.get(`src:${id}`);
  if (src === null) return notFound();

  return new Response(src, {
    headers: {
      'Content-Type': ext === 'js' ? 'text/javascript; charset=utf-8' : 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=300',
      'Content-Disposition': `inline; filename="${id}.${ext}"`,
    },
  });
}

export const onRequestHead = onRequestGet;
