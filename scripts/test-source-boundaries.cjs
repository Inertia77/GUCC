'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const tracked = execFileSync('git', ['ls-files', '-z'], {cwd:root, encoding:'utf8'}).split('\0').filter(Boolean);
const excluded = /^(?:archive|assets\/creative|reference\/legacy|data\/exports from supabase|apps\/video-workspace\/production-system\/fixtures|supabase\/sql\/03-register-owner\.sql)(?:\/|$)|(?:^|\/)(?:_archive_original_generated|\.env(?!\.example$)(?:\..*)?)(?:\/|$)|\.(?:psd|psb|p12|pem|key|csv)$/i;
const deny = [
  /(?:gh[pousr]_|github_pat_|sb_secret_|sk-proj-)[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:collection:\/\/|(?:notion\.so|app\.notion\.com\/p)\/)[0-9a-f-]{32,36}/i,
  /(?:drive\.google\.com\/(?:file\/d\/|drive\/(?:u\/\d+\/)?folders\/)|docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/)[\w-]{20,}/,
  /(?:access_hash|access_key)\s*=\s*['"][a-f0-9]{32,}/i,
  /register_app_owner\s*\(\s*'[^']+@/i,
];
const bad = new Set();
for(const rel of tracked){
  if(excluded.test(rel) || (rel.startsWith('data/imports/') && rel!=='data/imports/gacha-leak-sources-2026-08-07.json'))bad.add(rel);
  const file=path.join(root,rel);
  if(fs.lstatSync(file).isSymbolicLink()){bad.add(rel);continue;}
  const bytes=fs.readFileSync(file);
  if(bytes.includes(0))continue;
  const src=bytes.toString('utf8');
  if(deny.some(re=>re.test(src)))bad.add(rel);
}
if(bad.size)throw Error('Review excluded paths or embedded configuration in: '+[...bad].join(', '));
for(const recipe of ['import-filtered-core','import-reviewed-resources']){
  const spec=fs.readFileSync(path.join(root,'.github/workflows',recipe+'.yml'),'utf8');
  assert(!/contents:\s*write/.test(spec)&&/^    if: false$/m.test(spec),'Migration recipe must remain disabled');
}
const workflow=fs.readFileSync(path.join(root,'.github/workflows/ci.yml'),'utf8');
for(const job of ['pages-source','pages-build','deploy']){
  const block=workflow.split('\n  '+job+':\n')[1]?.split(/\n  [a-z-]+:/)[0];
  const gate = block?.match(/^    if: (.+)$/m)?.[1];
  const branch = job === 'pages-source' ? "(github.ref == 'refs/heads/main' || github.ref == 'refs/heads/fix/creator-os-stabilization-20261024')" : "github.ref == 'refs/heads/main'";
  const expected = "github.repository == 'Inertia77/GUCC' && github.event.repository.private == false && github.event_name == 'push' && " + branch;
  assert.equal(gate, expected, 'Deployment must require exact production repository, public visibility and approved push branch: '+job);
}
console.log('Source exclusions and production-only deployment gates verified for '+tracked.length+' paths.');
