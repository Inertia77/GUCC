const originals=['creator.rulebook','creator.capabilities','creator.tasks'];
export function validateGovernance(value){
 if(value?.mode!=='creator_governance'||value.runtime_version!=='2026-11-10'||!Array.isArray(value.documents)||value.documents.length!==4)throw Error('云端创作规范不完整或运行时不兼容');
 const map=new Map(value.documents.map(d=>[d.key,d]));
 if(map.size!==4)throw Error('规范身份重复');
 for(const key of originals){const d=map.get(key);if(d?.state!=='archived'||d.version!==1||! /^[a-f0-9]{40}$/.test(d.source_sha)||typeof d.body!=='string'||d.body.length<1500)throw Error('规范原文身份无效：'+key);}
 const style=map.get('creator.expression');if(style?.state!=='active'||!Number.isSafeInteger(style.version)||style.version<1||typeof style.body!=='string'||!style.body.trim())throw Error('创作偏好版本无效');
 return {map,style};
}
export function governanceText(value,full){const {map,style}=validateGovernance(value);return [...(full?originals:originals.slice(0,1)).map(k=>map.get(k).body),styleText(style)].join('\n\n---\n\n');}
function styleText(style){return '## 云端创作表达偏好 · v'+style.version+'\n以下只用于表达和作者贡献，不覆盖本任务硬约束、事实、QC、LOCK、输出格式、权限及依赖。\n'+style.body;}
export function enrichPrompt(prompt,value){if(typeof prompt!=='string'||!prompt.trim())throw Error('没有可复制的任务指令');const {style}=validateGovernance(value);return prompt+'\n\n'+styleText(style);}
