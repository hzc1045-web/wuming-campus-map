import { places } from './campus-layout.js';
import { createPlanMap } from './plan-map.js?v=0.3.0';
import { searchPlaces } from './place-search.js?v=0.3.0';

const $ = (selector, root = document) => root.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const planHost = $('#plan'), sceneHost = $('#scene');
const icon = (name) => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const categories = { study: '教学', life: '生活', sport: '运动', gate: '出入口', land: '景观' };
const kindIcon = (place) => place.name === '校医院' ? 'hospital' : place.name.includes('食堂') ? 'food' : place.kind === 'library' ? 'library' : place.type;
let scene = null, scenePromise = null, sceneUnavailable = false, modeRequest = 0;
let mode = 'plan', selected = null, filter = 'all', labelsVisible = true, expanded = false, touring = false;
let noticeTimer;
function announce(message) {
  const el = $('#notice'); el.textContent = message; el.hidden = false;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { el.hidden = true; }, 2700);
}
function stopTour() {
  if (!touring) return;
  touring = false; $('#tour').setAttribute('aria-pressed', 'false'); $('#tour').innerHTML = icon('play') + '<span>校园巡游</span>';
  scene?.tour(false);
}
const mapState = () => ({ selected, filter, labelsVisible });
const plan = createPlanMap(planHost, { onSelect: selectPlace, onMove: stopTour });
async function setMode(next) {
  if (next === 'plan') {
    modeRequest++;
    sceneHost.hidden = true; planHost.hidden = false; mode = next; plan.resize();
  } else {
    const request = ++modeRequest;
    if (!scene) {
      const loaded = await ensureScene();
      if (!loaded || request !== modeRequest) return;
    }
    sceneHost.hidden = false; planHost.hidden = true; mode = next; scene.setMode(next);
  }
  all('[data-view]').forEach(button => {
    button.disabled = button.dataset.view !== 'plan' && sceneUnavailable;
    button.setAttribute('aria-pressed', String(button.dataset.view === mode));
  });
  $('#gesture').textContent = mode === 'bird' ? '拖动旋转 · 右键平移 · 滚轮缩放' : '拖动平移 · 滚轮缩放';
  scene?.update(mapState());
}
async function ensureScene() {
  if (scene || sceneUnavailable) return scene;
  if (!scenePromise) scenePromise = (async () => {
    try {
      const module = await import('./map-3d.js?v=0.3.0');
      scene = module.createScene(sceneHost, {
        onSelect: place => selectPlace(place, 'map'),
        onMove: stopTour,
        onLoss: () => { if (mode !== 'plan') setMode('plan'); announce('三维视图已暂停，平面图仍可使用'); },
        compass: $('.compass'),
      });
      $('#tour').disabled = false;
      all('[data-view]').forEach(button => { button.disabled = false; });
      scene.resize(); scene.update(mapState());
      return scene;
    } catch (error) {
      console.info('Showing the interactive campus plan because the 3D view is unavailable.', error.message);
      scene = null; sceneUnavailable = true; sceneHost.replaceChildren();
      $('#tour').disabled = true;
      all('[data-view="bird"],[data-view="overhead"]').forEach(button => { button.disabled = true; button.title = '三维视图不可用'; });
      announce('三维视图加载失败，平面图仍可使用');
      return null;
    } finally {
      scenePromise = null;
    }
  })();
  return scenePromise;
}
function refresh() { plan.update(mapState()); scene?.update(mapState()); renderDirectory(); }
function setPanel(place) {
  $('#directory').hidden = !!place; $('#detail').hidden = !place;
  if (!place) return;
  $('#detail-type').textContent = categories[place.type];
  $('#detail-title').textContent = place.name;
  $('#detail-text').textContent = place.description || (place.type === 'life' ? '校园生活服务地点。开放时间和服务信息请以现场为准。' : '依据校园导览图示意，实际位置和用途请以现场标识为准。');
  const nearest = places.filter(p => p !== place).map(p => ({ p, distance: Math.hypot(p.x - place.x, p.y - place.y) })).sort((a,b) => a.distance - b.distance).slice(0, 3);
  $('#nearby').replaceChildren(...nearest.map(({p}) => placeButton(p, true)));
}
function selectPlace(place, source = 'map', setUrl = true) {
  if (!places.includes(place)) return;
  if (filter !== 'all' && filter !== place.type) {
    filter = 'all'; expanded = false;
    all('.filter').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === 'all')));
  }
  stopTour(); selected = place;
  if (mode === 'plan') plan.focus(place); else scene.focus(place);
  setPanel(place); refresh();
  setSearchValue(place.name); $('#clear-search').hidden = false; $('#results').hidden = true; $('#search').setAttribute('aria-expanded', 'false');
  if (setUrl) { const url = new URL(location.href); url.searchParams.set('place', place.name); history.replaceState(null, '', url); }
  if (source !== 'init') announce('已定位到' + place.name);
}
function clearSelection(setUrl = true) {
  selected = null; setSearchValue(''); $('#clear-search').hidden = true; $('#results').hidden = true; $('#search').setAttribute('aria-expanded', 'false');
  setPanel(null); plan.overview(); scene?.overview(); refresh();
  if (setUrl) { const url = new URL(location.href); url.searchParams.delete('place'); history.replaceState(null, '', url); }
}
function overview() {
  stopTour(); filter = 'all'; expanded = false; all('.filter').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === 'all'))); clearSelection();
}
function placeButton(place, compact = false) {
  const button = document.createElement('button'); button.className = 'place-row'; button.dataset.type = place.type; button.setAttribute('aria-label', place.name);
  if (!compact) { const badge=document.createElement('span');badge.className='place-icon';badge.innerHTML=icon(kindIcon(place));const name=document.createElement('span');name.className='name';name.textContent=place.short||place.name;button.append(badge,name);button.insertAdjacentHTML('beforeend',icon('next')); }
  else { const name=document.createElement('span');name.className='name';name.textContent=place.short||place.name;button.append(name); }
  button.addEventListener('click',()=>selectPlace(place,'list')); return button;
}
function renderDirectory() {
  $('#directory').classList.toggle('expanded', expanded);
  const items = places.filter(place => filter === 'all' || place.type === filter);
  $('#list-title').textContent = filter === 'all' ? '常用地点' : categories[filter] + '地点';
  $('#expand').hidden = filter !== 'all'; $('#expand').setAttribute('aria-expanded', String(expanded)); $('#expand span').textContent = expanded ? '收起' : '全部地点';
  $('#places-list').replaceChildren(...items.filter((_, index) => expanded || filter !== 'all' || index < 7).map(place => placeButton(place)));
}
let results = [], activeResult = -1, resultsQuery = null;
function setSearchValue(value) {
  $('#search').value = value;
  results = []; activeResult = -1; resultsQuery = null;
}
function syncSearchResults() {
  const query = $('#search').value;
  if (query === resultsQuery) return;
  resultsQuery = query; results = searchPlaces(places, query).slice(0, 10); activeResult = -1;
}
function dismissSearch() {
  if (selected) { setSearchValue(selected.name); $('#clear-search').hidden = false; }
  $('#results').hidden = true; $('#search').setAttribute('aria-expanded', 'false');
}
function showResults(index = activeResult) {
  const root=$('#results'); root.replaceChildren();
  if (!results.length) { const empty=document.createElement('p');empty.textContent=$('#search').value.trim()?'没有匹配地点，试试楼号或分类':'输入楼号、食堂名或学院';root.append(empty); }
  results.slice(0,10).forEach((place,i)=>{const button=document.createElement('button');button.className='result';button.setAttribute('role','option');button.setAttribute('aria-selected',String(i===index));const badge=document.createElement('span');badge.className='place-icon';badge.dataset.type=place.type;badge.innerHTML=icon(kindIcon(place));const name=document.createElement('span');name.className='name';name.textContent=place.name;const meta=document.createElement('small');meta.textContent=categories[place.type];button.append(badge,name,meta);button.addEventListener('click',()=>selectPlace(place,'search'));root.append(button);});
  root.hidden=false; $('#search').setAttribute('aria-expanded','true');
}
$('#search').addEventListener('input',()=>{syncSearchResults();$('#clear-search').hidden=!$('#search').value;showResults();});
$('#search').addEventListener('focus',()=>{if($('#search').value){syncSearchResults();showResults();}});
$('#search').addEventListener('keydown',event=>{
  if(event.key==='Escape'){ event.preventDefault(); dismissSearch(); $('#search').blur(); return; }
  if(event.key==='ArrowDown'||event.key==='ArrowUp')syncSearchResults();
  if((event.key==='ArrowDown'||event.key==='ArrowUp')&&results.length){event.preventDefault();const direction=event.key==='ArrowDown'?1:-1;activeResult=(activeResult+direction+results.length)%results.length;showResults();$('#results [aria-selected=true]')?.scrollIntoView({block:'nearest'});}
  if(event.key==='Enter'){event.preventDefault();syncSearchResults();const place=results[activeResult<0?0:activeResult];if(place)selectPlace(place,'search');}
});
$('#clear-search').addEventListener('click',()=>{
  if(selected) clearSelection();
  else {setSearchValue('');$('#clear-search').hidden=true;$('#results').hidden=true;$('#search').setAttribute('aria-expanded','false');}
  $('#search').focus();
});
document.addEventListener('pointerdown',event=>{if(!event.target.closest('.search-wrap'))dismissSearch();});
document.addEventListener('keydown',event=>{if((event.key==='/'||((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'))&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){event.preventDefault();$('#search').focus();}});
all('.filter').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.filter;stopTour();all('.filter').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));if(selected&&filter!=='all'&&selected.type!==filter)clearSelection();expanded=filter!=='all';refresh();}));
$('#expand').addEventListener('click',()=>{expanded=!expanded;renderDirectory();});
all('[data-view]').forEach(button=>button.addEventListener('click',()=>setMode(button.dataset.view)));
$('#labels').addEventListener('click',()=>{labelsVisible=!labelsVisible;$('#labels').setAttribute('aria-pressed',String(labelsVisible));refresh();});
$('#overview').addEventListener('click',overview); $('#close-detail').addEventListener('click',clearSelection);
$('#recenter').addEventListener('click',()=>selected&&(mode==='plan'?plan.focus(selected):scene.focus(selected)));
$('#zoom-in').addEventListener('click',()=>mode==='plan'?plan.zoom(.8):scene?.zoom(.8)); $('#zoom-out').addEventListener('click',()=>mode==='plan'?plan.zoom(1.25):scene?.zoom(1.25));
$('#tour').addEventListener('click',async()=>{if(!scene){const request=++modeRequest;announce('正在准备三维巡游');if(!(await ensureScene())||request!==modeRequest)return;}if(mode==='plan')await setMode('bird');touring=!touring;scene.tour(touring);$('#tour').setAttribute('aria-pressed',String(touring));$('#tour').innerHTML=icon(touring?'pause':'play')+'<span>'+(touring?'暂停巡游':'校园巡游')+'</span>';});
const about=$('#about-dialog'), reference=$('#reference-dialog'), google=$('#google-layer');
$('#about').addEventListener('click',()=>about.showModal()); $('#reference').addEventListener('click',()=>reference.showModal());
$('#about-layout').addEventListener('click',()=>{about.close();reference.showModal();});
for(const button of [$('#google'),$('#about-google')])button.addEventListener('click',()=>{about.close();$('#google-open').href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('广西民族大学武鸣校区');$('#google-status').textContent='校园示意图未与卫星影像配准。';google.showModal();});
$('#google-open').addEventListener('click',()=>google.close()); $('#google-retry').addEventListener('click',()=>$('#google-status').textContent='请使用上方链接打开外部地图。');
$('#share').addEventListener('click',async()=>{const url=new URL(location.href);url.searchParams.set('place',selected.name);try{await navigator.clipboard.writeText(url.toString());announce('地点链接已复制');}catch{$('#link').value=url.toString();$('#copy-dialog').showModal();$('#link').select();}}); $('#link').addEventListener('click',event=>event.target.select());
const resize = new ResizeObserver(()=>{plan.resize();scene?.resize();}); resize.observe(planHost); resize.observe(sceneHost);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scene?.resize();});
const initial=new URL(location.href).searchParams.get('place');
if(initial!==null){const exact=places.find(item=>item.name===initial);const matches=exact?[exact]:searchPlaces(places,initial).slice(0,2);const place=exact||(matches.length===1?matches[0]:null);if(place)selectPlace(place,'init');else{setPanel(null);const url=new URL(location.href);url.searchParams.delete('place');history.replaceState(null,'',url);announce('分享地点无效，已显示校园全景');}}else setPanel(null);
renderDirectory(); refresh();
window.__mapReady=true;
window.__campusView=()=>({viewMode:mode,selected:selected?.name,filter,labelsVisible,touring,places:places.length,visibleLabels:mode==='plan'?plan.visibleLabels:(scene?.visibleLabels||0),...scene?.stats});
