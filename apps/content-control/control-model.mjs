export function canEdit(d){return !!d&&['draft','active'].includes(d.state)&&['rule','capability'].includes(d.kind)&&Number.isSafeInteger(d.version)&&d.version>0;}
export function draftPayload(d,body){if(!canEdit(d))throw Error('历史或现行版本不可在此编辑');if(typeof body!=='string'||!body.trim()||body.length>60000)throw Error('草案正文必须为 1–60000 字符');return {key:d.key,expected_version:d.version,body};}
export function filterDocuments(items,scope){return items.filter(d=>scope==='all'||(scope==='active'&&d.state==='active')||(scope==='draft'&&d.state==='draft')||(scope==='creator'&&d.kind==='source'&&d.domain==='creator')||(scope==='archive'&&d.kind==='source'&&d.domain==='archive'));}

export function activationPayload(d,items){const current=items.find(x=>x.key===d?.key&&x.state==='active');if(d?.state!=='draft'||!current||!canEdit(d)||d.version<=current.version)throw Error('没有可安全启用的草案');return {key:d.key,expected_version:d.version,expected_active_version:current.version};}
