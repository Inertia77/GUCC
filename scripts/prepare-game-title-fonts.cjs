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
  const url="https://raw.githubusercontent.com/fontsource/font-files/"+manifest.revision+"/"+f.path;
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
