import { dbGameOptions } from './api.js?v=sa1';

const SELECTORS = '#charGame, #partyGame, #mechanismGame, #versionGame';
const ACCENTS = Object.freeze({
  '绝':'#e8e76a','异':'#a9dbe9','鸣':'#9cdad7','崩':'#aebcfa',
  '阴':'#e4b6c5','终':'#cfdb9a','AZUR_PROMILIA':'#8bd9c6','蓝':'#8bd9c6','白':'#d9bb8b','SILVER_PALACE':'#d9bb8b'
});
function el(tag, className, text) {
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!=null)node.textContent=text;
  return node;
}
export function initGamePicker() {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const dialog=el('dialog','db-game-picker');
  dialog.id='dbGamePicker';
  dialog.setAttribute('aria-labelledby','dbGamePickerTitle');
  const header=el('header','db-picker-head');
  const titleGroup=el('div');
  titleGroup.append(el('small','db-picker-kicker','ORBIT-5 / GAME SELECT'));
  const title=el('h2','','选择游戏');title.id='dbGamePickerTitle';titleGroup.append(title);
  const close=el('button','secondary db-picker-close','关闭');close.type='button';
  header.append(titleGroup,close);
  const content=el('div','db-picker-body');
  dialog.append(header,content);document.body.append(dialog);
  let current=null;
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  dialog.addEventListener('close',()=>{
    const source=current;current=null;
    if(source){source.setAttribute('aria-expanded','false');if(source.isConnected&&source.getClientRects().length)source.focus({preventScroll:true});}
  });
  function open(select) {
    if(dialog.open||select.disabled||!select.options.length)return;
    current=select;content.replaceChildren();
    title.textContent=select.getAttribute('aria-label')||'选择游戏';
    const catalog=new Map(dbGameOptions().map(g=>[g.game_code,g]));
    const groups=new Map([['all',[]],['1',[]],['2',[]],['3',[]],['other',[]]]);
    for(const option of select.options){
      if(option.disabled)continue;
      const game=catalog.get(option.value);
      const tier=String(game?.play_tier||'');
      const group=option.value===''?'all':groups.has(tier)?tier:'other';
      groups.get(group).push({option,game});
    }
    let selectedButton=null;
    for(const [key,rows] of groups){
      if(!rows.length)continue;
      const section=el('section','db-picker-group');
      const groupTitle=key==='all'?'全部范围':key==='1'?'α 核心':key==='2'?'β 伴随':key==='3'?'γ 自由':'其他';
      section.dataset.tier=key;
      section.append(el('h3','db-picker-group-title',groupTitle));
      const grid=el('div','db-picker-grid');
      for(const {option,game} of rows){
        const selected=option.value===select.value;
        const button=el('button','db-picker-option');button.type='button';
        button.dataset.gameValue=option.value;
        button.setAttribute('aria-pressed',String(selected));
        button.style.setProperty('--picker-accent',ACCENTS[option.value]||'#9aadd3');
        const prefix=option.value===''?'◎':game?.game_code||option.value;
        const emblem=el('span','db-picker-emblem',prefix);emblem.setAttribute('aria-hidden','true');
        const labels=el('span','db-picker-labels');
        labels.append(el('strong','',option.value===''?'全部游戏':game?.game_title||option.textContent),el('small','',option.value===''?'α 核心 / β 伴随 / γ 自由':groupTitle+' · '+(game?.server_scope==='CN'?'中国大陆服':game?.server_scope==='GLOBAL'?'国际服':'区服未确认')));
        const mark=el('span','db-picker-mark',selected?'✓':'›');mark.setAttribute('aria-hidden','true');
        button.append(emblem,labels,mark);
        button.addEventListener('click',()=>{
          const value=option.value;
          if(!Array.from(select.options).some(o=>o.value===value&&!o.disabled)){dialog.close();return;}
          if(select.value!==value){
            select.value=value;
            select.dispatchEvent(new Event('input',{bubbles:true}));
            select.dispatchEvent(new Event('change',{bubbles:true}));
          }
          dialog.close();
        });
        if(selected)selectedButton=button;
        grid.append(button);
      }
      section.append(grid);content.append(section);
    }
    try{dialog.showModal();select.setAttribute('aria-expanded','true');(selectedButton||close).focus({preventScroll:true});}
    catch{current=null;}
  }
  document.querySelectorAll(SELECTORS).forEach(select=>{
    select.setAttribute('aria-haspopup','dialog');select.setAttribute('aria-controls',dialog.id);select.setAttribute('aria-expanded','false');
    // Native select still owns value, change events, form semantics and ordinary arrow keys.
    // Prevent platform popup before it opens; keyboard and assistive click also enter dialog.
    select.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0||select.disabled)return;
      // Suppress the native popup, then open on click after pointer release.
      event.preventDefault();
    });
    select.addEventListener('mousedown',event=>{if(event.button===0&&!select.disabled)event.preventDefault();});
    select.addEventListener('click',event=>{if(select.disabled)return;event.preventDefault();open(select);});
    select.addEventListener('keydown',event=>{
      if(event.key==='Enter'||event.key===' '||(event.altKey&&event.key==='ArrowDown')){
        event.preventDefault();event.stopPropagation();open(select);
      }
    });
  });
}
