// POST /api/submit  (multipart/form-data)
// Fields: title, github, description, category, url | file (.js upload), website (honeypot)
// Stores a PENDING submission + a snapshot of the scene source in KV. Nothing is public until
// approved with web/admin.mjs.
import {
  CATEGORIES, GH_RE, MAX_BYTES, MAX_PENDING, RATE_LIMIT_PER_HOUR, json, sha256Hex,
} from '../../lib/community.js';
import { validateSceneSource } from '../../lib/scene-checker.js';

const clean = (v, max) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

function slugify(s) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'scene';
}

function randomSuffix() {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 6);
}

// Accept https URLs to a single .js / .html file. github.com/<u>/<r>/blob/<ref>/<path> is rewritten to raw.
export function normalizeSceneUrl(input) {
  let u;
  try { u = new URL(input); } catch { return { error: 'Scene URL is not a valid URL.' }; }
  if (u.protocol !== 'https:') return { error: 'Scene URL must use https://' };
  if (u.username || u.password) return { error: 'Scene URL must not contain credentials.' };
  if (u.port && u.port !== '443') return { error: 'Scene URL must use the default https port.' };
  const host = u.hostname.toLowerCase();
  if (
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
    /^[0-9.]+$/.test(host) || host.includes(':') || !host.includes('.')
  ) {
    return { error: 'Scene URL must point to a public hostname.' };
  }
  if (host === 'github.com') {
    const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (m) u = new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
  }
  u.hash = '';
  const path = u.pathname.toLowerCase();
  const kind = path.endsWith('.js') || path.endsWith('.mjs') ? 'js' : path.endsWith('.html') || path.endsWith('.htm') ? 'html' : null;
  if (!kind) return { error: 'Scene URL must end in .js (ES module) or .html. For gists, use the "Raw" link.' };
  return { url: u.toString(), kind };
}

async function readCapped(resp) {
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      try { await reader.cancel(); } catch {}
      return { error: `Scene file is larger than ${MAX_BYTES / 1024} KB.` };
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.byteLength; }
  return { bytes: out };
}

function decodeText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return null; }
}

function checkContract(text, kind) {
  // Anti-game & desktop safety guardrails: reject games, mouse-traps, audio, and eval.
  if (/\b(PointerLockControls|requestPointerLock)\b/.test(text)) {
    return 'PointerLock / FPS game mouse-trapping is not allowed on desktop wallpapers.';
  }
  if (/\bnavigator\.getGamepads\b/.test(text)) {
    return 'Gamepad-driven games are not allowed — submit ambient/interactive 3D wallpaper scenes only.';
  }
  if (/\b(AudioContext|webkitAudioContext|AudioListener)\b|<audio[\s>]/i.test(text)) {
    return 'Desktop wallpapers must be silent (AudioContext / <audio> is not allowed).';
  }
  if (/\b(RTCPeerConnection|WebSocket)\b/.test(text)) {
    return 'Live network sockets (WebSocket / WebRTC) are not allowed in wallpaper scenes.';
  }
  if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(text)) {
    return 'Dynamic code evaluation (eval / new Function) is not allowed.';
  }
  if (kind === 'js') {
    const isWallrusModule = /\bexport\b/.test(text) && (/\bsetup\b|export\s+default/.test(text));
    const isVanillaThree = /\bimport\b/.test(text) && /['"]three['"]/.test(text);
    if (!isWallrusModule && !isVanillaThree) {
      return 'The .js file must be a Three.js ES module exporting setup(ctx) (see SKILL.md) or importing "three".';
    }
  } else if (!/<script[\s>]/i.test(text)) {
    return 'The .html file must contain a <script>.';
  }
  return null;
}

async function verifyGithub(login) {
  const headers = { 'User-Agent': 'wallrus-site', Accept: 'application/vnd.github+json' };
  try {
    const r = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers });
    if (r.status === 404) return { error: `GitHub user "${login}" does not exist.` };
    if (r.ok) {
      const d = await r.json();
      const avatar = typeof d.avatar_url === 'string' && d.avatar_url.startsWith('https://avatars.githubusercontent.com/')
        ? d.avatar_url : `https://github.com/${d.login}.png`;
      return { login: d.login, avatar };
    }
  } catch {}
  // API rate-limited or down: fall back to the public profile page.
  try {
    const r = await fetch(`https://github.com/${encodeURIComponent(login)}`, { method: 'HEAD', headers: { 'User-Agent': 'wallrus-site' }, redirect: 'manual' });
    if (r.status === 200) return { login, avatar: `https://github.com/${login}.png` };
    if (r.status === 404) return { error: `GitHub user "${login}" does not exist.` };
  } catch {}
  return { error: 'Could not verify the GitHub username right now. Please try again in a few minutes.' };
}

export async function onRequestPost({ request, env }) {
  const kv = env.COMMUNITY;
  if (!kv) return json({ ok: false, error: 'Submissions are not configured.' }, 503);

  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BYTES + 64 * 1024) return json({ ok: false, error: 'Request too large.' }, 413);

  let form;
  try { form = await request.formData(); } catch { return json({ ok: false, error: 'Expected multipart form data.' }, 400); }

  // Honeypot: bots fill every field.
  if (clean(form.get('website'), 200)) return json({ ok: true, id: null, status: 'pending' });

  const title = clean(form.get('title'), 60);
  const description = clean(form.get('description'), 280);
  const category = clean(form.get('category'), 40);
  const githubIn = clean(form.get('github'), 60).replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/.*$/, '');
  const urlIn = clean(form.get('url'), 2048);
  const file = form.get('file');
  const hasFile = file && typeof file === 'object' && typeof file.arrayBuffer === 'function' && file.size > 0;

  if (title.length < 3) return json({ ok: false, error: 'Title must be 3-60 characters.' }, 400);
  if (description.length < 10) return json({ ok: false, error: 'Description must be 10-280 characters.' }, 400);
  if (!CATEGORIES.includes(category)) return json({ ok: false, error: 'Pick a category from the list.' }, 400);
  if (!GH_RE.test(githubIn)) return json({ ok: false, error: 'GitHub username looks invalid.' }, 400);
  if (hasFile === !!urlIn) return json({ ok: false, error: 'Provide either a scene URL or a .js file upload (not both).' }, 400);

  // Rate limit per IP (hashed; raw IPs are never stored).
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipHash = (await sha256Hex(`wallrus-community:${ip}`)).slice(0, 24);
  const rlKey = `rl:${ipHash}`;
  const count = Number((await kv.get(rlKey)) || 0);
  if (count >= RATE_LIMIT_PER_HOUR) {
    return json({ ok: false, error: 'Too many submissions from your network. Try again in an hour.' }, 429);
  }
  await kv.put(rlKey, String(count + 1), { expirationTtl: 3600 });

  const pending = await kv.list({ prefix: 'sub:', limit: 1000 });
  const pendingCount = pending.keys.filter((k) => k.metadata?.status === 'pending').length;
  if (pendingCount >= MAX_PENDING) {
    return json({ ok: false, error: 'The review queue is full right now. Please try again later.' }, 503);
  }

  const gh = await verifyGithub(githubIn);
  if (gh.error) return json({ ok: false, error: gh.error }, 400);

  let bytes, kind, sourceUrl = null;
  if (hasFile) {
    const name = String(file.name || '').toLowerCase();
    if (!name.endsWith('.js') && !name.endsWith('.mjs')) return json({ ok: false, error: 'Uploads must be a single .js ES module.' }, 400);
    if (file.size > MAX_BYTES) return json({ ok: false, error: `Upload is larger than ${MAX_BYTES / 1024} KB.` }, 400);
    bytes = new Uint8Array(await file.arrayBuffer());
    kind = 'js';
  } else {
    const norm = normalizeSceneUrl(urlIn);
    if (norm.error) return json({ ok: false, error: norm.error }, 400);
    kind = norm.kind;
    sourceUrl = norm.url;
    let resp;
    try {
      resp = await fetch(norm.url, {
        headers: { 'User-Agent': 'wallrus-site' },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return json({ ok: false, error: 'Could not download the scene URL.' }, 400);
    }
    if (!resp.ok) return json({ ok: false, error: `Scene URL returned HTTP ${resp.status}.` }, 400);
    if (!resp.url.startsWith('https://')) return json({ ok: false, error: 'Scene URL redirected to a non-https location.' }, 400);
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (/^(image|video|audio|font)\/|application\/(octet-stream|zip|pdf)/.test(ct)) {
      return json({ ok: false, error: 'Scene URL does not serve a text file. For GitHub, use the "Raw" link.' }, 400);
    }
    const capped = await readCapped(resp);
    if (capped.error) return json({ ok: false, error: capped.error }, 400);
    bytes = capped.bytes;
  }

  const text = decodeText(bytes);
  if (text === null) return json({ ok: false, error: 'Scene file must be UTF-8 text.' }, 400);
  const validation = validateSceneSource(text, kind, { maxBytes: MAX_BYTES });
  if (!validation.ok) return json({ ok: false, error: validation.error }, 400);
  kind = validation.kind;

  const id = `${slugify(title)}-${randomSuffix()}`;
  const now = new Date().toISOString();
  const rec = {
    id,
    status: 'pending',
    title,
    description,
    category,
    github: gh.login,
    avatar: gh.avatar,
    kind,
    source_url: sourceUrl,
    upload: hasFile,
    size: bytes.byteLength,
    sha256: await sha256Hex(bytes),
    created_at: now,
    ip_hash: ipHash,
  };
  await kv.put(`src:${id}`, text);
  await kv.put(`sub:${id}`, JSON.stringify(rec), {
    metadata: { status: 'pending', title, github: gh.login, kind, created_at: now },
  });

  return json({ ok: true, id, status: 'pending' }, 201);
}

export function onRequest() {
  return json({ ok: false, error: 'Method not allowed.' }, 405, { Allow: 'POST' });
}
