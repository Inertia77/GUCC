"use strict";
// Reproducible self-hosted display fonts; original OFL notices ship alongside them.
// Never execute remote package code. Verify every byte against the pinned Git blob.
const fs=require("node:fs/promises"),path=require("node:path"),crypto=require("node:crypto");
const manifest=require("./game-title-fonts.json");
const out=path.resolve(__dirname,"../assets/fonts/game-titles");
const hash=b=>crypto.createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
(async()=>{
 await fs.mkdir(out,{recursive:true});
 for(const f of manifest.files){
  const target=path.join(out,f.name);
  const existing=await fs.readFile(target).catch(()=>null);
  if(existing&&hash(existing)===f.sha)continue;
  const repo=f.repo||"fontsource/font-files",revision=f.revision||manifest.revision;
  if(!["fontsource/font-files","deepin-community/fonts-smiley-sans","joeseesun/qiaomu-cover-fonts"].includes(repo)||!(/^[a-f0-9]{40}$/).test(revision)||!(/^[a-f0-9]{40}$/).test(f.sha)||!(/^[a-zA-Z0-9/_.-]+$/).test(f.path)||f.path.split("/").includes(".."))throw Error("Unpinned or invalid font source "+f.name);
  const url="https://raw.githubusercontent.com/"+repo+"/"+revision+"/"+f.path;
  let data;
  for(let i=0;i<3;i++){
   try{const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(String(r.status));data=Buffer.from(await r.arrayBuffer());if(hash(data)!==f.sha)throw Error("Font blob identity mismatch");break;}
   catch(e){data=null;if(i===2)throw Error(f.name+": "+e.message);}
  }
  if(f.name.endsWith(".woff2")&&data.subarray(0,4).toString()!=="wOF2")throw Error("Invalid WOFF2 "+f.name);
  await fs.writeFile(target,data);
 }
 console.log("Verified "+manifest.files.length+" display font/license files");
})().catch(e=>{console.error(e);process.exitCode=1;});
