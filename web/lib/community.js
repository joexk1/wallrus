// Shared helpers for the community-scene Pages Functions (web/functions/**).
// KV layout (binding COMMUNITY):
//   sub:<id>         JSON submission record (status: pending | approved | rejected), KV metadata = summary
//   src:<id>         scene source snapshot (the exact bytes Joe reviews and users run)
//   index:approved   JSON array of public entries (rebuilt by web/admin.mjs)
//   rl:<iphash>      submission counter per IP, 1h TTL

export const SITE = 'https://wallrus.pages.dev';
export const MAX_BYTES = 512 * 1024;
export const RATE_LIMIT_PER_HOUR = 5;
export const MAX_PENDING = 100;
export const CATEGORIES = [
  'Space & Shaders',
  'Nature & Water',
  'Cyber & Sci-Fi',
  'Particles & Simulation',
  'Abstract',
  'Other',
];
export const ID_RE = /^[a-z0-9][a-z0-9-]{2,63}$/;
export const GH_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Origin': '*',
      ...extra,
    },
  });
}

export function publicEntry(rec) {
  const path = `/community/${rec.id}.${rec.kind}`;
  return {
    id: rec.id,
    title: rec.title,
    description: rec.description,
    category: rec.category,
    github: rec.github,
    avatar: rec.avatar,
    kind: rec.kind,
    path,
    url: `${SITE}${path}`,
    cli: `wallrus set ${SITE}${path}`,
    source_url: rec.source_url || null,
    size: rec.size,
    sha256: rec.sha256,
    approved_at: rec.approved_at || null,
  };
}

export async function sha256Hex(data) {
  const buf = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
