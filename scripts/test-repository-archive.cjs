'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const {retired, archivedFiles}=require('./fixtures/source-inventory.json');
assert(retired.length>=20 && archivedFiles>=retired.length);
for(const rel of retired)assert(!fs.existsSync(path.join(root,rel)),'Retired source in active tree: '+rel);
for(const dir of ['archive','assets/creative','reference/legacy','apps/video-workspace/production-system/fixtures']){
 assert(!fs.existsSync(path.join(root,dir)),'Private directory in source: '+dir);
}
assert.deepEqual(fs.readdirSync(path.join(root,'data/imports')),['gacha-leak-sources-2026-08-07.json']);
const {build}=require('./build-pages.cjs');
const out=path.join(root,'tmp','archive-build-smoke');
fs.rmSync(out,{recursive:true,force:true});
try{
 build(out,'0'.repeat(40));
 const exists=p=>fs.existsSync(path.join(out,p));
 for(const entry of ['index.html','sw.js','apps/command-center/index.html',
   'apps/video-workspace/legacy-prompt-studio-v6.html',
   'apps/video-workspace/production-system/legacy-v1.html',
   'reference/story-library.html','reference/resource-library.html',
   'data/schema.md','data/imports/gacha-leak-sources-2026-08-07.json',
   'assets/icons/gucc-icon.svg']){
  assert(exists(entry),'Required site resource missing: '+entry);
 }
 for(const entry of ['scripts','automation','archive','assets/creative','reference/legacy','supabase','reference/story-library/story-library/_archive_original_generated','data/exports from supabase',
   'apps/video-workspace/production-system/fixtures']){
  assert(!exists(entry),'Developer/archive-only path leaked into Pages: '+entry);
 }
 // The resource catalog is the sole runtime import asset. Check all other
 // files in the import source directory, including future additions.
 for(const entry of fs.readdirSync(path.join(root,'data','imports'))){
  if(entry==='gacha-leak-sources-2026-08-07.json')continue;
  assert(!exists('data/imports/'+entry),'Private import input leaked into Pages: '+entry);
 }
 assert(fs.existsSync(path.join(root,'scripts','test-command-center.cjs')),
   'Local developer tools must remain in repository');
 assert(fs.existsSync(path.join(root,'automation','automation-launcher.bat')),
   'Windows launchers must remain in repository');
 console.log('Repository archive & Pages bundle isolation OK: '+retired.length+' retired paths excluded; runtime and compatibility routes retained.');
}finally{fs.rmSync(out,{recursive:true,force:true})}
