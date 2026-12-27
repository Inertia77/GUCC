import {mount} from './panel.mjs';
const q=new URLSearchParams(location.search);
mount(document.getElementById('study'),q.get('type')||(q.has('character')?'character':null),q.get('entity')||q.get('character'));
