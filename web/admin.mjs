#!/usr/bin/env node
// Terminal moderation CLI for community wallpaper submissions on wallrus.pages.dev.
// Uses Joe's authenticated Wrangler session directly against the COMMUNITY KV namespace.
//
// Usage:
//   node web/admin.mjs list [--all]
//   node web/admin.mjs inspect <id>
//   node web/admin.mjs approve <id>
//   node web/admin.mjs reject <id>
//   node web/admin.mjs delete <id>

import { execFileSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicEntry } from './lib/community.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const NS_ID = 'b1b6bd6890734041b92fa49c78b56b7f';

function wranglerKv(args) {
  return execFileSync(
    'npx',
    ['-y', 'wrangler@3', 'kv', ...args, '--namespace-id', NS_ID],
    { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );
}

function kvList(prefix = 'sub:') {
  const out = wranglerKv(['key', 'list', '--prefix', prefix]);
  return JSON.parse(out);
}

function kvGet(key) {
  try {
    return wranglerKv(['key', 'get', key]);
  } catch {
    return null;
  }
}

function kvPut(key, value, metadata = null) {
  const tmp = join(tmpdir(), `wallrus-kv-${ process.pid }-${ Date.now() }.txt`);
  writeFileSync(tmp, value, 'utf8');
  try {
    const args = ['key', 'put', key, '--path', tmp];
    if (metadata) {
      args.push('--metadata', JSON.stringify(metadata));
    }
    wranglerKv(args);
  } finally {
    try { unlinkSync(tmp); } catch {}
  }
}

function kvDelete(key) {
  try {
    wranglerKv(['key', 'delete', key]);
  } catch {}
}

function rebuildApprovedIndex({ upserted = null, deletedId = null } = {}) {
  const keys = kvList('sub:');
  const byId = new Map();
  for (const item of keys) {
    const id = item.name.replace(/^sub:/, '');
    if (id === deletedId) continue;
    const raw = kvGet(item.name);
    if (!raw) continue;
    try {
      const rec = JSON.parse(raw);
      if (rec.status === 'approved') {
        byId.set(rec.id, publicEntry(rec));
      }
    } catch {}
  }
  if (upserted) {
    if (upserted.status === 'approved') {
      byId.set(upserted.id, publicEntry(upserted));
    } else {
      byId.delete(upserted.id);
    }
  }
  if (deletedId) byId.delete(deletedId);
  const approved = [...byId.values()].sort((a, b) =>
    String(b.approved_at || '').localeCompare(String(a.approved_at || ''))
  );
  kvPut('index:approved', JSON.stringify(approved, null, 2));
  return approved.length;
}

const [, , cmd = 'list', arg1] = process.argv;

if (cmd === 'list') {
  const showAll = arg1 === '--all' || process.argv.includes('--all');
  const keys = kvList('sub:');
  const rows = [];
  for (const k of keys) {
    const raw = kvGet(k.name);
    if (!raw) continue;
    try {
      const rec = JSON.parse(raw);
      if (!showAll && rec.status !== 'pending') continue;
      rows.push(rec);
    } catch {}
  }
  if (!rows.length) {
    console.log(showAll ? 'No submissions in KV.' : 'No pending submissions. (Use `list --all` to see approved/rejected.)');
  } else {
    for (const r of rows) {
      console.log(
        `[${r.status.toUpperCase()}] ${r.id}  |  "${r.title}" by @${r.github}  |  .${r.kind} (${(r.size / 1024).toFixed(1)} KB)  |  ${r.created_at}`
      );
      if (r.source_url) console.log(`    source: ${r.source_url}`);
      console.log(`    desc:   ${r.description}`);
    }
  }
} else if (cmd === 'inspect') {
  if (!arg1) {
    console.error('Usage: node web/admin.mjs inspect <id>');
    process.exit(1);
  }
  const sub = kvGet(`sub:${arg1}`);
  if (!sub) {
    console.error(`Submission not found: ${arg1}`);
    process.exit(1);
  }
  console.log('=== METADATA ===');
  console.log(sub);
  console.log('\n=== SOURCE ===');
  console.log(kvGet(`src:${arg1}`) || '(missing source)');
} else if (cmd === 'approve' || cmd === 'reject') {
  if (!arg1) {
    console.error(`Usage: node web/admin.mjs ${cmd} <id>`);
    process.exit(1);
  }
  const raw = kvGet(`sub:${arg1}`);
  if (!raw) {
    console.error(`Submission not found: ${arg1}`);
    process.exit(1);
  }
  const rec = JSON.parse(raw);
  rec.status = cmd === 'approve' ? 'approved' : 'rejected';
  if (cmd === 'approve') rec.approved_at = new Date().toISOString();
  kvPut(`sub:${arg1}`, JSON.stringify(rec), {
    status: rec.status,
    title: rec.title,
    github: rec.github,
    kind: rec.kind,
    created_at: rec.created_at,
  });
  const totalApproved = rebuildApprovedIndex({ upserted: rec });
  console.log(`✓ Marked ${arg1} as ${rec.status.toUpperCase()} (${totalApproved} total approved scenes live).`);
  if (cmd === 'approve') {
    console.log(`  CLI: wallrus set https://wallrus.pages.dev/community/${rec.id}.${rec.kind}`);
  }
} else if (cmd === 'delete') {
  if (!arg1) {
    console.error('Usage: node web/admin.mjs delete <id>');
    process.exit(1);
  }
  kvDelete(`sub:${arg1}`);
  kvDelete(`src:${arg1}`);
  const totalApproved = rebuildApprovedIndex({ deletedId: arg1 });
  console.log(`✓ Deleted ${arg1} (${totalApproved} total approved scenes live).`);
} else {
  console.error('Commands: list [--all] | inspect <id> | approve <id> | reject <id> | delete <id>');
  process.exit(1);
}
