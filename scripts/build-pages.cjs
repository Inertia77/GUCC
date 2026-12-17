'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const {createHash}=require('node:crypto');
function stamp(text,sha,{dbLocal=false}={}){
 // Stamp local code references, including static imports and worker shell URLs.
 const refs=dbLocal ? /(["'`])((?:\.\.?\/|\/|assets\/|apps\/|src\/|styles\/)[^"'`\s<>]*?\.(?:m?js|css)(?:\?[^"'`\s<>]*)?)\1/g : /(["'`])((?:\.\.?\/|\/|assets\/|apps\/)[^"'`\s<>]*?\.(?:m?js|css)(?:\?[^"'`\s<>]*)?)\1/g;
 return text.replace(refs,(all,quote,url)=>{
  if(url.includes('${'))return all;
  const [base,query='']=url.split('?');const params=new URLSearchParams(query);params.set('release',sha);
  return quote+base+'?'+params+quote;
 });
}
// Content identity, not release identity: ordinary deployments must not
// look like a brand change to Chrome 144+.
function prepareBrand(out){
 const dir=path.join(out,'assets','icons'),names=new Map();
 for(const name of ['gucc-icon.svg','gucc-icon-192.png','gucc-icon-512.png','gucc-icon-maskable-512.png']){
  const bytes=fs.readFileSync(path.join(dir,name));
  const digest=createHash('sha256').update(bytes).digest('hex').slice(0,24);
  const ext=path.extname(name),hashed=name.slice(0,-ext.length)+'.'+digest+ext;
  fs.writeFileSync(path.join(dir,hashed),bytes);names.set(name,hashed);
 }
 return names;
}
function stampBrand(text,names){
 return text.replace(/gucc-icon(?:-192|-512|-maskable-512)?\.(?:png|svg)(?:\?v=\d+)?/g,match=>names.get(match.split('?')[0])||match);
}
function build(out,sha){
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Full commit SHA required');
 fs.mkdirSync(out,{recursive:true});
 // Site files only. Never include developer fixtures, migrations, caches or local credentials.
 for(const name of ['apps','assets','reference','data','docs','index.html','studio.html','offline.html','manifest.webmanifest','.nojekyll','sw.js']){
  fs.cpSync(path.join(root,name),path.join(out,name),{
   recursive:true,
   filter(source){
    const rel=path.relative(root,source).split(path.sep).join('/');
    if(fs.lstatSync(source).isSymbolicLink())throw Error('Symlink in site source: '+rel);
    if(/^(?:assets\/creative|reference\/legacy|data\/exports from supabase|reference\/story-library\/story-library\/_archive_original_generated)(?:\/|$)/i.test(rel))return false;
    if(/(^|\/)\.env(?:\.|$)|\.(?:psd|psb|sql|bak|pem|p12|key|zip|csv)$/i.test(rel))return false;
    // Import inputs are private working data, not site assets. Retain only the
    // explicit runtime research-source catalog; never publish other imports.
    if(rel.startsWith('data/imports/') && rel!=='data/imports/gacha-leak-sources-2026-08-07.json')return false;
    // QA fixtures are active in CI but must not become public Pages payloads.
    return rel!=='apps/video-workspace/production-system/fixtures'
      && !rel.startsWith('apps/video-workspace/production-system/fixtures/');
   }
  });
 }
 const brand=prepareBrand(out);
 const manifestPath=path.join(out,'manifest.webmanifest');
 fs.writeFileSync(manifestPath,stampBrand(fs.readFileSync(manifestPath,'utf8'),brand));
 const walk=dir=>{
  for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,e.name);if(e.isDirectory()){walk(file);continue;}
   if(!/\.(html|m?js|css)$/.test(e.name))continue;
   const relative=path.relative(out,file).split(path.sep).join('/');
   let text=stamp(fs.readFileSync(file,'utf8'),sha,{dbLocal:relative.startsWith('apps/command-center/')});
   if(relative==='sw.js'||e.name.endsWith('.html'))text=stampBrand(text,brand);
   if(e.name==='sw.js')text=text.replace(/gucc-static-v\d+/,`gucc-static-${sha}`).replace(/gucc-runtime-v\d+/,`gucc-runtime-${sha}`);
   fs.writeFileSync(file,text);
  }
 };walk(out);
 fs.writeFileSync(path.join(out,'release.json'),JSON.stringify({sha}));
}
module.exports={stamp,build,stampBrand,prepareBrand};
if(require.main===module)build(path.resolve(process.argv[2]||'_site'),process.env.GITHUB_SHA||cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim());
