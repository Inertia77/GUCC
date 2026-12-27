import {mount} from './panel.mjs';
const q=new URLSearchParams(location.search);
mount(document.getElementById('study'),q.get('type'),q.get('entity'));
