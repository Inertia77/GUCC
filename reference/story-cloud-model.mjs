export const ROOT='reference/story-library/story-library/';
export function validRelativePath(path){return typeof path==='string'&&path.length>0&&path.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[\\?#%]/.test(p));}
export function validateCatalog(value){
 if(!Array.isArray(value?.documents)||!value.documents.length||!Array.isArray(value.games))throw Error('云端目录响应不完整');
 const seen=new Set();
 for(const d of value.documents){if(typeof d.path!=='string'||!d.path.startsWith('reference/story-library/')||!validRelativePath(d.path.slice('reference/story-library/'.length))||! /^[a-f0-9]{40}$/.test(d.sha)||typeof d.title!=='string'||typeof d.imported!=='boolean'||seen.has(d.path))throw Error('云端目录身份无效');seen.add(d.path);}
 return value;
}
export function catalogEntry(catalog,relative){if(!validRelativePath(relative))throw Error('无效文档路径');const d=catalog.documents.find(d=>d.path===ROOT+relative);if(!d||!d.imported)throw Error('云端正文尚不存在；可主动切换历史阅读模式');return d;}
export function validateBody(row,entry){if(row?.path!==entry.path||row.sha!==entry.sha||typeof row.body!=='string'||new TextEncoder().encode(row.body).length!==entry.bytes)throw Error('云端正文身份或长度不一致');return row.body;}
export function recordedCoverage(catalog,today){
 return catalog.games.map(g=>{const version=(g.recorded_versions||[]).filter(v=>typeof v.start_date==='string'&&v.start_date<=today).sort((a,b)=>b.start_date.localeCompare(a.start_date))[0];const candidates=version?catalog.documents.filter(d=>d.game_key===g.game_key&&d.kind==='version'&&d.version_hint===version.version&&d.imported).length:0;return {name:g.name,version:version?.version||null,candidates};});
}
