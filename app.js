'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clone=x=>JSON.parse(JSON.stringify(x));
let metadataPending=0, favoriteDraft=false;
let list=clone(window.SEED), view='piles', group='tray', zoom=1, active=null, imageDraft='', rotationDraft=0, client=null, session=null, cloudRevision=null, isAdmin=false, busy=false, recovery=false;
const config=Object.freeze({...window.XINIXAPAS_CONFIG});
let initialLinkType=new URLSearchParams(location.hash.slice(1)).get('type');
const canEdit=()=>!!session&&isAdmin&&cloudRevision!==null&&!busy&&!recovery;
const capNodes=new Map();
const TRAY_ROWS={1:11,2:8,3:8}, SEED_POS=new Map(window.SEED.map(c=>[c.id,c]));
let moving=false, selectedMove=null, drag=null, suppressClick=false;
const validSlot=(t,r,c)=>Boolean(TRAY_ROWS[t])&&Number.isInteger(r)&&r>=1&&r<=TRAY_ROWS[t]&&Number.isInteger(c)&&c>=1&&c<=14;
const slotKey=(t,r,c)=>t+':'+r+':'+c;
const posOf=c=>({tray:Number(c.tray)||'',row:Number(c.row)||'',col:Number(c.col)||''});
function enrichMetadata(items){
 metadataPending=0;return items.map(c=>{const p=window.XINI_METADATA?.[c.id];if(!p||c.metadataReviewed||c.image!==p.expectedImage||(c.brand||'')!==p.expectedBrand||(c.country||'')!==p.expectedCountry)return c;metadataPending++;const {expectedImage,expectedBrand,expectedCountry,...review}=p;return {...c,...review}});
}
function normalizePositions(items){
 const occupied=new Set();const result=items.map(c=>({...c}));const waiting=[];
 // Existing explicit placements win over inferred legacy placements.
 for(const c of result){const t=Number(c.tray),r=Number(c.row),k=Number(c.col);if(validSlot(t,r,k)&&!occupied.has(slotKey(t,r,k))){c.tray=t;c.row=r;c.col=k;occupied.add(slotKey(t,r,k))}else waiting.push(c)}
 for(const c of waiting){const t=Number(c.tray),seed=SEED_POS.get(c.id);
  if(!TRAY_ROWS[t]){c.tray='';c.row='';c.col='';continue}
  const preferred=seed&&Number(seed.tray)===t&&(!c.row||Number(c.row)===seed.row)?[seed.row,seed.col]:null;
  let found=preferred&&validSlot(t,...preferred)&&!occupied.has(slotKey(t,...preferred))?preferred:null;
  if(!found){for(let r=1;r<=TRAY_ROWS[t]&&!found;r++)for(let k=1;k<=14;k++)if(!occupied.has(slotKey(t,r,k))){found=[r,k];break}}
  if(found){c.tray=t;[c.row,c.col]=found;occupied.add(slotKey(t,...found))}else{c.tray='';c.row='';c.col=''}
 }
 return result
}
list=normalizePositions(list);
const atSlot=(t,r,c)=>list.find(x=>Number(x.tray)===t&&Number(x.row)===r&&Number(x.col)===c);
function moveTo(id,target){
 if(!canEdit())return;
 const source=list.find(c=>c.id===id);if(!source||!validSlot(target.tray,target.row,target.col))return;
 const prev=posOf(source),other=atSlot(target.tray,target.row,target.col);
 if(other?.id===id){selectedMove=null;renderTrays();return}
 if(other)Object.assign(other,prev);
 Object.assign(source,target);selectedMove=null;persist();
}
function trayClick(c,t,r,k){
 if(suppressClick){suppressClick=false;return}
 if(!moving){if(c)openCap(c.id);return}
 if(selectedMove&&validSlot(t,r,k)){moveTo(selectedMove,{tray:t,row:r,col:k});return}
 if(c){selectedMove=c.id;renderTrays()}
}
function cleanupDrag(){
 if(!drag)return;drag.ghost?.remove();drag=null;
 for(const n of $$('.drop-target'))n.classList.remove('drop-target');
}
function beginDrag(e,c){
 if(!canEdit()||!moving||!c||e.button!==0)return;
 drag={id:c.id,x:e.clientX,y:e.clientY,pointer:e.pointerId,started:false,ghost:null};
}
document.addEventListener('pointermove',e=>{
 if(!drag||drag.pointer!==e.pointerId)return;
 if(!drag.started&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
 if(!drag.started){
  drag.started=true;drag.ghost=img(list.find(c=>c.id===drag.id));drag.ghost.className='drag-ghost';document.body.append(drag.ghost);
 }
 e.preventDefault();drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
 const n=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tray-cell[data-tray]');
 for(const a of $$('.drop-target'))if(a!==n)a.classList.remove('drop-target');
 if(n)n.classList.add('drop-target')
},{passive:false});
document.addEventListener('pointerup',e=>{
 if(!drag||e.pointerId!==drag.pointer)return;
 const d=drag,n=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tray-cell[data-tray]');cleanupDrag();
 if(d.started){suppressClick=true;setTimeout(()=>suppressClick=false,250);if(n)moveTo(d.id,{tray:Number(n.dataset.tray),row:Number(n.dataset.row),col:Number(n.dataset.col)})}
});
document.addEventListener('pointercancel',cleanupDrag);
function renderTrays(){
 const board=$('#trayBoard');if(!board||group!=='tray'||view!=='piles')return;
 board.replaceChildren();board.classList.toggle('moving',moving);
 const visible=new Set(current().map(c=>c.id));
 const help=el('div','tray-help',moving?(selectedMove?'Selecciona una casilla de destino para mover o intercambiar la chapa.':'Arrastra una chapa a otra casilla o selecciónala y toca su destino. Los cambios se guardan automáticamente.'):(canEdit()?'Disposición por filas y columnas. Selecciona «Reorganizar» para cambiar posiciones.':'Disposición original por filas y columnas.'));
 if(moving&&selectedMove){const cancel=el('button','outline','Cancelar selección');cancel.onclick=()=>{selectedMove=null;renderTrays()};help.append(cancel)}board.append(help);
 const width=board.clientWidth||900, size=Math.max(32,Math.min(76,Math.floor((width-130)/14))*zoom);
 for(const [ts,rows] of Object.entries(TRAY_ROWS)){
  const t=Number(ts),section=el('section','tray-panel'),h=el('div','tray-head'),name=el('h2','', 'Expositor '+t);
  h.append(name,el('small','',list.filter(c=>Number(c.tray)===t).length+' chapas · '+rows+' filas × 14 columnas'));
  const scroll=el('div','tray-scroll'),grid=el('div','tray-grid');grid.style.setProperty('--cell',size+'px');grid.append(el('span'));
  for(let col=1;col<=14;col++)grid.append(el('span','column',col));
  for(let row=1;row<=rows;row++){grid.append(el('span','row-num',row));
   for(let col=1;col<=14;col++){const c=atSlot(t,row,col),b=c?shell('tray-cell occupied',c,()=>trayClick(c,t,row,col)):el('button','tray-cell empty-cell');if(!c)b.type='button';
    Object.assign(b.dataset,{tray:t,row,col});b.setAttribute('aria-label',(c?c.id+' '+galleryTitle(c)+(c.variant?' · '+c.variant:''):'Casilla vacía')+' · Expositor '+t+', fila '+row+', columna '+col);b.title=b.getAttribute('aria-label');
    if(c){b.querySelector('.cap-open').append(img(c));b.classList.toggle('filtered',!visible.has(c.id));b.classList.toggle('selected-slot',selectedMove===c.id);b.addEventListener('pointerdown',e=>beginDrag(e,c))}
    else b.disabled=!moving;
    if(!c)b.addEventListener('click',()=>trayClick(c,t,row,col));grid.append(b)
   }
  }
  scroll.append(grid);section.append(h,scroll);board.append(section)
 }
 const unassigned=list.filter(c=>!TRAY_ROWS[Number(c.tray)]);
 if(unassigned.length){const sect=el('section','tray-panel'),head=el('div','tray-head'),g=el('div','unassigned-grid');head.append(el('h2','','Sin asignar'),el('small','',unassigned.length+' chapas'));for(const c of unassigned){const b=shell('tray-cell occupied',c,()=>trayClick(c,0,0,0));b.querySelector('.cap-open').append(img(c));b.classList.toggle('filtered',!visible.has(c.id));b.title=c.id+' '+galleryTitle(c)+(c.variant?' · '+c.variant:'');b.setAttribute('aria-label',b.title);b.classList.toggle('selected-slot',selectedMove===c.id);b.addEventListener('pointerdown',e=>beginDrag(e,c));g.append(b)}sect.append(head,g);board.append(sect)}
}

const colorCSS={'Rojo':'#c4453c','Naranja':'#df8744','Amarillo':'#c8aa38','Verde':'#4f8956','Turquesa':'#59a5a1','Azul':'#4264a8','Morado':'#8c609c','Negro':'#303536','Blanco / plata':'#9daba6','Gris / metálico':'#898c80','Dorado':'#ad8842','Multicolor':'#a36556'};
const title=c=>c.name||c.brand||'Pendiente de identificar';
// The detail keeps the commercial name; gallery cards display the variant separately.
const galleryTitle=c=>{
 const name=title(c);if(!c.variant)return name;
 let short=name;
 for(const part of c.variant.split(' · ')){
  const v=part.trim();if(v&&short.toLocaleLowerCase('es').endsWith(' '+v.toLocaleLowerCase('es')))short=short.slice(0,-v.length).trim()
 }
 return short===name&&c.brand&&c.brand!==name?c.brand:short||c.brand||name;
};
const sizeFor=c=>['Normal','Grande'].includes(c.size)?c.size:'Sin medir';
const display=(c,key)=>key==='size'?sizeFor(c):key==='all'?'Colección completa':key==='tray'?'Expositor '+(c.tray||'sin asignar'):(String(c[key]||'Sin identificar'));
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a};
const notice=t=>{const box=$('#toast');box.textContent=t;box.classList.add('show');clearTimeout(notice.timer);notice.timer=setTimeout(()=>box.classList.remove('show'),3500)};
const safeImage=s=>typeof s==='string' && Object.hasOwn(window.CAP_IMAGES||{},s) ? window.CAP_IMAGES[s] : typeof s==='string'&&(/^(assets\/caps\/X\d+\.webp|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/.test(s)||/^https:\/\//.test(s))?s:'';
const originalImage=c=>c.image==='assets/caps/'+c.id+'.webp';
const rotationFor=c=>Number.isFinite(c.rotation)?c.rotation:(originalImage(c)?(window.CAP_ORIENTATIONS?.[c.id]||0):0);
const referenceFor=c=>originalImage(c)?window.CAP_REFERENCES?.[c.id]:null;
function img(c,gallery=false){const a=el('img'),original=safeImage(c.image)||'assets/placeholder.svg',ref=gallery&&referenceFor(c);a.src=ref?ref.image:original;a.style.rotate=(ref?0:rotationFor(c))+'deg';a.alt=title(c);a.draggable=false;if(ref)a.addEventListener('error',()=>{a.src=original;a.style.rotate=rotationFor(c)+'deg';a.closest('.gallery-card')?.querySelector('.gallery-ref')?.remove()},{once:true});return a}
function showReferenceCredit(c){const target=$('#referenceCredit'),ref=referenceFor(c);target.replaceChildren();target.hidden=!ref;if(!ref)return;const a=el('a','','Wikimedia Commons · '+ref.author),license=el('a','',ref.license);a.href=ref.url;license.href=ref.licenseUrl;for(const link of [a,license]){link.target='_blank';link.rel='noopener noreferrer'}target.append('Foto de referencia en galería: ',a,' · ',license,'. '+ref.changes+' La imagen de esta ficha es tu fotografía original.')}

function current(){const s=$('#search').value.toLowerCase().trim(),st=$('#statusFilter').value,sz=$('#sizeFilter').value;return list.filter(c=>(view!=='mine'||myLikes.has(c.id))&&(sz==='all'||sizeFor(c)===sz)&&(st==='all'||(st==='verified'?c.verified:!c.verified))&&(!s||[c.id,c.name,c.brand,c.variant,c.country,c.pickupCountry,c.kind,c.color,c.notes,c.year,c.tray,sizeFor(c)].join(' ').toLowerCase().includes(s)))}
function groups(items,key){const map=new Map();items.forEach(c=>{const d=display(c,key);if(!map.has(d))map.set(d,[]);map.get(d).push(c)});return [...map.entries()].sort((a,b)=>a[0]==='Sin identificar'?1:b[0]==='Sin identificar'?-1:b[1].length-a[1].length||a[0].localeCompare(b[0],'es'))}
const isFavorite=c=>c.favorite===true;
// Three identical runs only when there is overflow. Wrapping by an exact
// run width leaves the visible row unchanged, including during manual scroll.
let favoriteItems=[],favoriteSignature='',favoritePeriod=0,favoriteWidth=0;
let favoriteHover=false,favoriteTouch=false,favoritePaused=false,favoriteManualUntil=0,favoriteLastFrame=0,favoriteFraction=0;
const favoriteMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
function syncFavoriteArrows(){
 const track=$('#favoriteTrack'),max=track.scrollWidth-track.clientWidth,canScroll=favoritePeriod>0;
 $('#favoritePrev').disabled=!canScroll&&track.scrollLeft<=1;
 $('#favoriteNext').disabled=!canScroll&&track.scrollLeft>=max-1;
 const pause=$('#favoritePause');pause.hidden=!canScroll||favoriteMotion.matches;
 pause.setAttribute('aria-pressed',String(favoritePaused));
 pause.setAttribute('aria-label',favoritePaused?'Reanudar movimiento automático':'Pausar movimiento automático');
 pause.title=favoritePaused?'Reanudar movimiento automático':'Pausar movimiento automático';
 pause.querySelector('span').textContent=favoritePaused?'▶':'Ⅱ';
}
function favoriteButton(c,copy=false){
 const b=shell('favorite-cap',c,()=>openCap(c.id),copy);
 b.title=c.id+' · '+galleryTitle(c)+(c.variant?' · '+c.variant:'');b.setAttribute('aria-label',b.title);
 if(copy){b.tabIndex=-1;b.setAttribute('aria-hidden','true');b.dataset.copy='true'}
 b.querySelector('.cap-open').append(img(c,true));return b;
}
function wrapFavoritePosition(){
 const track=$('#favoriteTrack');
 if(!favoritePeriod)return;
 const x=track.scrollLeft;
 if(x<favoritePeriod||x>=favoritePeriod*2)track.scrollLeft=favoritePeriod+((x%favoritePeriod)+favoritePeriod)%favoritePeriod;
}
function layoutFavorites(force=false){
 const track=$('#favoriteTrack'),width=track.clientWidth;
 if(!force&&width===favoriteWidth)return;
 const old=favoritePeriod,phase=old?((track.scrollLeft%old)+old)%old/old:0,plain=track.scrollLeft||0;
 favoriteWidth=width;favoritePeriod=0;
 track.replaceChildren(...favoriteItems.map(c=>favoriteButton(c)));
 if(favoriteItems.length&&width>0&&track.scrollWidth>width+1){
  const before=favoriteItems.map(c=>favoriteButton(c,true)),after=favoriteItems.map(c=>favoriteButton(c,true));
  track.prepend(...before);track.append(...after);
  favoritePeriod=track.children[favoriteItems.length*2].offsetLeft-track.children[favoriteItems.length].offsetLeft;
  if(favoritePeriod>0)track.scrollLeft=favoritePeriod+(old?phase*favoritePeriod:plain%favoritePeriod);
 }else track.scrollLeft=0;
 favoriteFraction=0;syncFavoriteArrows();
}
function scrollFavorites(direction){
 const track=$('#favoriteTrack');
 wrapFavoritePosition();favoriteManualUntil=performance.now()+900;favoriteFraction=0;
 track.scrollBy({left:direction*Math.min(favoritePeriod||Infinity,Math.max(100,track.clientWidth*.8)),behavior:favoriteMotion.matches?'instant':'smooth'});
}
function updateHero(){
 $('#total').textContent=list.length;
 const favorites=list.filter(isFavorite),empty=$('#favoriteEmpty'),carousel=$('#favoritesCarousel');
 $('#favoriteCount').textContent=favorites.length?'· '+favorites.length:'';
 empty.hidden=favorites.length>0;carousel.hidden=favorites.length===0;
 if(!favorites.length){empty.textContent=canEdit()?'Marca la estrella de una chapa en su ficha y guarda para destacarla aquí.':'Aún no hay chapas favoritas.'}
 const key=JSON.stringify(favorites.map(c=>[c.id,c.image,rotationFor(c),c.name,c.brand,c.variant]));
 if(key!==favoriteSignature){
  favoriteSignature=key;favoriteItems=favorites;layoutFavorites(true);
 }else layoutFavorites();
}
function favoriteFrame(now){
 const dt=favoriteLastFrame?Math.min(50,now-favoriteLastFrame):0;favoriteLastFrame=now;
 if(favoritePeriod&&now>=favoriteManualUntil&&!favoriteTouch){
  const keyboardFocus=$('#favoritesCarousel').contains(document.activeElement)&&document.activeElement?.matches(':focus-visible');
  // Preserve the actual focused item in the original run for keyboard users.
  if(!keyboardFocus)wrapFavoritePosition();
  if(!favoriteHover&&!keyboardFocus&&!favoritePaused&&!favoriteMotion.matches&&!document.hidden&&!$('#detail').open&&!$('#accountDialog').open&&!$('#cropDialog').open){
   favoriteFraction+=dt*.024;const step=Math.floor(favoriteFraction);
   if(step){$('#favoriteTrack').scrollLeft+=step;favoriteFraction-=step;wrapFavoritePosition()}
  }else favoriteFraction=0;
 }
 requestAnimationFrame(favoriteFrame);
}
const favoriteTrack=$('#favoriteTrack'),favoriteCarousel=$('#favoritesCarousel');
favoriteCarousel.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'||e.pointerType==='pen')favoriteHover=true});
favoriteCarousel.addEventListener('pointerleave',()=>{favoriteHover=false;favoriteFraction=0});
favoriteTrack.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){favoriteTouch=true;favoriteFraction=0}});
function endFavoriteTouch(){if(favoriteTouch){favoriteTouch=false;favoriteManualUntil=performance.now()+1200}}
window.addEventListener('pointerup',endFavoriteTouch);window.addEventListener('pointercancel',endFavoriteTouch);
favoriteTrack.addEventListener('wheel',()=>{favoriteManualUntil=performance.now()+900},{passive:true});
favoriteTrack.addEventListener('scroll',()=>{if(!favoritePeriod)syncFavoriteArrows()},{passive:true});
$('#favoritePrev').onclick=()=>scrollFavorites(-1);
$('#favoriteNext').onclick=()=>scrollFavorites(1);
$('#favoritePause').onclick=()=>{favoritePaused=!favoritePaused;favoriteFraction=0;syncFavoriteArrows()};
favoriteMotion.addEventListener('change',syncFavoriteArrows);
window.addEventListener('resize',()=>layoutFavorites());
requestAnimationFrame(favoriteFrame);
function updateFavoriteToggle(){
 const button=$('#favoriteToggle');button.hidden=!canEdit();
 button.setAttribute('aria-pressed',String(favoriteDraft));button.querySelector('.star').textContent=favoriteDraft?'★':'☆';
 $('#favoriteToggleText').textContent=favoriteDraft?'Destacada en el carrusel':'Destacar en el carrusel';
 $('#favoriteBadge').hidden=canEdit()||!favoriteDraft;
}
$('#favoriteToggle').onclick=()=>{if(canEdit()){favoriteDraft=!favoriteDraft;updateFavoriteToggle()}};
function layout(){
 if(view!=='piles')return;if(group==='tray'){renderTrays();return}
 const board=$('#board'), items=current(), w=board.clientWidth, labels=$('#labels'), holder=$('#caps');
 const groupsNow=groups(items,group);labels.replaceChildren();
 const size=Math.round(Math.max(28,Math.min(w<550?41:51,w/14))*zoom),gap=size*.9;
 const shown=new Set(items.map(c=>c.id));
 for(const [id,n] of capNodes)if(!shown.has(id)){n.style.opacity=0;n.style.pointerEvents='none';n.tabIndex=-1}
 if(!items.length){labels.append(el('div','empty','No hay chapas que coincidan.'));board.style.height='440px';return}
 // Stable, compact spiral packs. Allocate rectangular space proportional to each pack's radius;
 // wrap rows on narrow displays without crossing the board boundary.
 let x=18,y=18,maxH=0;
 for(const [name,arr] of groupsNow){
  const n=arr.length,cols=Math.min(Math.max(1,Math.ceil(Math.sqrt(n*1.35))),Math.max(1,Math.floor((w-45)/gap)));
  const rows=Math.ceil(n/cols);
  // A sunflower pile is more organic than a thumbnail grid. Large groups switch
  // to a staggered lattice when the available width cannot contain the spiral.
  const radius=gap*0.66*Math.sqrt(Math.max(0,n-1)), spiral=radius*2+size+20<w-32 && group!=='all';
  const bw=Math.min(w-32,Math.max(size*2.15,spiral?radius*2+size+18:cols*gap+size*.7)), bh=spiral?radius*2+size+70:rows*gap+size+56;
  if(x+bw>w-12&&x>18){x=18;y+=maxH+14;maxH=0}
  const cx=x+bw/2, label=el('div','group-label',name);label.style.left=cx+'px';label.style.top=(y+3)+'px';label.append(el('small','',n+' '+(n===1?'chapa':'chapas')));labels.append(label);
  arr.forEach((c,i)=>{
    let b=capNodes.get(c.id);if(!b){b=shell('cap',c,()=>openCap(c.id));capNodes.set(c.id,b);holder.append(b)}
    const photo=b.querySelector('.cap-open'),currentSrc=safeImage(c.image)||'assets/placeholder.svg';if(!photo.firstChild||photo.firstChild.getAttribute('src')!==currentSrc)photo.replaceChildren(img(c));
    photo.firstChild.style.rotate=rotationFor(c)+'deg';refreshSocialControl(b.querySelector('.social-controls'));
    b.setAttribute('aria-label',c.id+' '+galleryTitle(c)+(c.variant?' · '+c.variant:''));b.title=c.id+' · '+galleryTitle(c)+(c.variant?' · '+c.variant:'');b.style.width=size+'px';b.style.height=size+'px';b.style.opacity=1;b.style.pointerEvents='auto';b.tabIndex=0;
    const r=Math.floor(i/cols), j=i%cols, count=Math.min(cols,n-r*cols);
    const angle=i*2.39996323, distance=gap*.66*Math.sqrt(i);
    const ox=spiral?cx+Math.cos(angle)*distance-size/2:cx-(count-1)*gap/2+j*gap-size/2+(r%2?size*.06:0);
    const oy=spiral?y+55+radius+Math.sin(angle)*distance:y+52+r*gap;
    b.style.transform='translate('+ox+'px,'+oy+'px)';
  });
  x+=bw+12;maxH=Math.max(maxH,bh);
 }
 board.style.height=Math.max(440,y+maxH+16)+'px';
}
function renderGallery(){const g=$('#gallery');g.replaceChildren();let items=current();if($('#sortFilter').value==='popularity')items=items.slice().sort((a,b)=>totalLikes(b.id)-totalLikes(a.id)||a.id.localeCompare(b.id,'es'));for(const c of items)g.append(socialGallery(c));if(!items.length)g.append(el('p','empty',view==='mine'?'Todavía no tienes chapas favoritas. Pulsa un corazón en la colección para añadirlas.':'No hay chapas que coincidan.'))}
function renderStats(){const target=$('#stats');target.replaceChildren();const grid=el('div','stats-grid');let curr=current();for(const [key,name] of [['size','Tamaños'],['color','Colores'],['country','Origen de la marca'],['pickupCountry','País de recogida'],['variant','Variantes'],['brand','Marcas'],['kind','Tipos de bebida'],['year','Años'],['tray','Expositores']]){const card=el('div','stat-card');card.append(el('h2','',name));const rows=groups(curr,key),max=rows[0]?.[1].length||1;for(const [label,caps] of rows.slice(0,12)){const row=el('div','bar-row');row.append(el('span','',label));const track=el('div','track'),fill=el('div','fill');fill.style.width=(caps.length/max*100)+'%';if(key==='color')fill.style.background=colorCSS[label]||'#7b867d';track.append(fill);row.append(track,el('span','',caps.length));card.append(row)}if(rows.length>12)card.append(el('small','', '+'+(rows.length-12)+' categorías'));grid.append(card)}target.append(grid)}
function render(){updateHero();let n=current().length;$('#visibleCount').textContent=n+' de '+list.length+' chapas · '+list.filter(c=>!c.verified).length+' por revisar';$('#board').hidden=view!=='piles'||group==='tray';$('#trayBoard').hidden=view!=='piles'||group!=='tray';$('#moveMode').hidden=!canEdit()||view!=='piles'||group!=='tray';$('#add').hidden=!canEdit();$('#saveReview').hidden=!canEdit()||metadataPending===0;$('.import').hidden=!canEdit();$('#export').hidden=!canEdit();if($('#moveMode').hidden){moving=false;selectedMove=null;$('#moveMode').setAttribute('aria-pressed','false');$('#moveMode').textContent='Reorganizar'}$('#gallery').hidden=view!=='gallery'&&view!=='mine';$('#sortFilter').hidden=!communityReady||(view!=='gallery'&&view!=='mine');$('#popularGroup').hidden=!communityReady;$('#mineNav').hidden=!communityReady||(!session&&!myLikes.size);$('#stats').hidden=view!=='stats';$('#map').hidden=view!=='map';$('#zoomOut').hidden=$('#zoomIn').hidden=view!=='piles';if(view==='piles')layout();else if(view==='gallery'||view==='mine')renderGallery();else if(view==='map')renderMap();else renderStats();refreshSocial()}
$$('.nav').forEach(b=>b.onclick=()=>{view=b.dataset.view;if(view==='mine'&&!session&&!myLikes.size)view='gallery';$$('.nav').forEach(x=>x.classList.toggle('active',x===b));render()});
$$('[data-group]').forEach(b=>b.onclick=()=>{if(b.dataset.group==='popularity'){if(!communityReady)return;$('#sortFilter').value='popularity';$('[data-view=gallery]').click();return}group=b.dataset.group;$$('[data-group]').forEach(x=>x.classList.toggle('selected',x===b));if(view!=='piles'){$('[data-view=piles]').click()}else render()});
$('#moveMode').onclick=()=>{if(!canEdit())return;moving=!moving;selectedMove=null;$('#moveMode').setAttribute('aria-pressed',String(moving));$('#moveMode').textContent=moving?'Terminar':'Reorganizar';renderTrays()};
$('#search').addEventListener('input',render);$('#statusFilter').onchange=render;$('#sizeFilter').onchange=render;$('#sortFilter').onchange=render;
$('#zoomOut').onclick=()=>{zoom=Math.max(.6,zoom-.14);layout()};$('#zoomIn').onclick=()=>{zoom=Math.min(1.7,zoom+.14);layout()};
window.addEventListener('resize',()=>{clearTimeout(window._resize);window._resize=setTimeout(layout,100)});
function openCap(id){if(!id&&!canEdit())return;cropEditor.clear();$('#cropReopen').hidden=true;const c=list.find(c=>c.id===id)||{id:'',color:'',tray:'',verified:false};active=c.id;$('#detailCommunity').replaceChildren();$('#detailCommunity').hidden=!c.id||!communityReady;if(c.id)$('#detailCommunity').append(socialControls(c));favoriteDraft=isFavorite(c);updateFavoriteToggle();imageDraft=c.image||'';rotationDraft=rotationFor(c);$('#detailId').textContent=c.id||'Nueva pieza';$('#detailTitle').textContent=c.id?title(c):'Añadir chapa';$('#detailImage').src=safeImage(c.image)||'assets/placeholder.svg';$('#detailImage').style.rotate=rotationDraft+'deg';showReferenceCredit(c);$('#source').textContent=c.source?'Origen: '+c.source+' · '+(c.verified?'Ficha revisada':'identificación provisional'):'Nueva pieza de la colección';$('#deleteCap').hidden=!c.id||!canEdit();const f=$('#editForm');f.classList.toggle('read-only',!canEdit());for(const k of ['name','brand','variant','country','pickupCountry','color','year','kind','tray','row','col','notes'])f.elements[k].value=c[k]||(!id&&k==='pickupCountry'?'España':'');f.elements.size.value=sizeFor(c);f.elements.verified.checked=!!c.verified;for(const field of f.querySelectorAll('.fields input,.fields select,.fields textarea'))field.disabled=!canEdit();$('#imageFile').value='';$('#detail').showModal()}
$('#add').onclick=()=>openCap(null);
$('#saveReview').onclick=()=>{if(canEdit()&&metadataPending&&confirm('¿Guardar la revisión de '+metadataPending+' fichas en el catálogo? Se conservan las fotos y posiciones.'))persist()};
$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$$('[data-rotate]').forEach(b=>b.onclick=()=>{if(!canEdit())return;rotationDraft=((rotationDraft+Number(b.dataset.rotate))%360+360)%360;$('#detailImage').style.rotate=rotationDraft+'deg'});
const cropEditor=new CapCropEditor($('#cropDialog'),data=>{
 imageDraft=data;rotationDraft=0;$('#detailImage').src=data;$('#detailImage').style.rotate='0deg';$('#referenceCredit').hidden=true;$('#cropReopen').hidden=false;
},()=>canEdit()&&$('#detail').open);
$('#imageFile').onchange=async e=>{if(!canEdit())return;const file=e.target.files[0];e.target.value='';if(!file)return;try{$('#cropError').textContent='';await cropEditor.start(file)}catch{notice('No se pudo leer la imagen. Prueba una foto JPG, PNG o WebP.')}};
$('#cropReopen').onclick=()=>{if(canEdit()){$('#cropError').textContent='';cropEditor.reopen()}};
$('#detail').addEventListener('close',()=>{cropEditor.clear();$('#cropReopen').hidden=true});

async function persist(){
 if(!canEdit())return;
 const snapshot=clone(list),rev=cloudRevision;
 busy=true;render();accountUI('Guardando cambios…');
 try{
  // Upload newly supplied photos to immutable public Storage objects before updating the catalog.
  for(const c of snapshot){if(/^data:image\/(webp|png|jpeg);base64,/.test(c.image)){
   const raw=atob(c.image.split(',')[1]),bytes=Uint8Array.from(raw,x=>x.charCodeAt(0));
   const format=c.image.match(/^data:image\/(webp|png|jpeg);/)[1],mime='image/'+format;
   const path=c.id+'-'+crypto.randomUUID()+'.'+format;
   const uploaded=await client.storage.from('xinixapas-photos').upload(path,new Blob([bytes],{type:mime}),{contentType:mime,upsert:false});
   if(uploaded.error)throw uploaded.error;
   c.image=client.storage.from('xinixapas-photos').getPublicUrl(path).data.publicUrl;
  }}
  const {data,error}=await client.from('xinixapas_public_catalog').update({catalog:snapshot,revision:rev+1}).eq('id',1).eq('revision',rev).select('revision').maybeSingle();
  if(error)throw error;
  if(!data)throw Error('El catálogo cambió desde otro dispositivo o ya no tienes permiso.');
  list=normalizePositions(snapshot);metadataPending=0;cloudRevision=data.revision;
  notice('Cambios publicados');
 }catch(e){notice('No se guardaron los cambios: '+e.message);await pullCloud();}
 finally{busy=false;render();accountUI()}
}
$('#editForm').onsubmit=e=>{e.preventDefault();if(!canEdit())return;if(!imageDraft){notice('Añade una fotografía de la chapa');return}const f=e.currentTarget,fields=Object.fromEntries(new FormData(f)),old=list.find(c=>c.id===active);const next={...old,favorite:favoriteDraft,metadataReviewed:true,id:active||'X'+Date.now(),name:fields.name.trim(),brand:fields.brand.trim(),variant:fields.variant.trim(),country:fields.country.trim(),pickupCountry:fields.pickupCountry.trim(),color:fields.color,size:fields.size,year:fields.year,kind:fields.kind,tray:fields.tray?Number(fields.tray):'',row:fields.row?Number(fields.row):'',col:fields.col?Number(fields.col):'',notes:fields.notes,verified:f.elements.verified.checked,image:imageDraft,rotation:rotationDraft};if(next.tray&&next.row&&next.col&&!validSlot(next.tray,next.row,next.col)){notice('La posición no existe en este expositor');return}if(next.tray&&next.row&&next.col){const other=atSlot(next.tray,next.row,next.col);if(other&&other.id!==next.id){if(!old){notice('La casilla está ocupada. Escoge otra posición.');return}if(!confirm('¿Intercambiar posiciones con '+other.id+'?'))return;Object.assign(other,posOf(old))}}if(old){list=list.map(c=>c.id===active?next:c)}else list=[...list,next];list=normalizePositions(list);$('#detail').close();persist()};
$('#deleteCap').onclick=()=>{if(!canEdit())return;if(confirm('¿Eliminar esta chapa del catálogo?')){list=list.filter(c=>c.id!==active);$('#detail').close();persist()}};
$('#export').onclick=()=>{const blob=new Blob([JSON.stringify(list,null,2)],{type:'application/json'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='Xinixapas-catalogo.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('#import').onchange=async e=>{if(!canEdit())return;try{const imported=JSON.parse(await e.target.files[0].text());if(!Array.isArray(imported)||!imported.every(c=>c&&typeof c.id==='string'&&typeof c.brand==='string'&&safeImage(c.image))||new Set(imported.map(c=>c.id)).size!==imported.length)throw Error('Formato inválido');if(confirm('¿Sustituir el catálogo actual por esta copia?')){list=normalizePositions(imported);persist()}}catch{notice('Archivo no válido')}e.target.value=''};
function accountUI(msg='',kind='error'){
 const signed=!!session,profile=profileOwner===session?.user.id?communityProfile:null,name=profile?.display_name||profileNameFor(session?.user);
 $('#syncDot').classList.toggle('online',canEdit());$('#syncDot').hidden=!signed||!isAdmin;
 $('#accountLabel').textContent=signed?name:'Iniciar sesión';$('#accountAvatar').hidden=!signed;
 if(signed)displayAvatar($('#accountAvatar'),profile?.avatar_key||session.user.user_metadata?.avatar_key,profile?.avatar_data);
 $('#accountTitle').textContent=recovery?'Restablecer contraseña':signed?'Mi perfil':signupMode?'Crear perfil':'Iniciar sesión';
 $('#accountStatus').textContent=recovery?'Define una contraseña nueva.':signed&&isAdmin?'Administrador · '+(busy?'guardando':cloudRevision===null?'sin conexión':'catálogo sincronizado'):signed?'Tu perfil y tus favoritas son privados.':signupMode?(COMMUNITY_SIGNUPS_OPEN?'Crea tu perfil y verifica tu correo.':'El registro se habilitará cuando esté configurado el correo de confirmación.'):'Puedes votar sin cuenta. Crea un perfil para sincronizar tus favoritas entre dispositivos.'; 
 $('#authFields').hidden=signed||recovery;$('#signupFields').hidden=!signupMode||!communityReady;$('#signupSwitch').hidden=!communityReady;$('#signupSwitch').textContent=signupMode?'Ya tengo cuenta':'Crear perfil';$('#authSubmit').textContent=signupMode?'Crear perfil':'Iniciar sesión';$('#authSubmit').disabled=signupMode&&!COMMUNITY_SIGNUPS_OPEN;$('#resetPassword').hidden=signupMode;
 $('#logout').hidden=!signed||recovery;$('#profileFields').hidden=!signed||recovery||!communityReady||!profile;
 $('#recoveryFields').hidden=!recovery;$('#authMessage').textContent=msg;$('#authMessage').classList.toggle('is-success',kind==='success');
}
$('#account').onclick=()=>{signupMode=false;accountUI();populateProfile();$('#accountDialog').showModal()};
$('#signupSwitch').onclick=()=>{if(!communityReady)return;signupMode=!signupMode;accountUI();$('#authForm').elements.password.autocomplete=signupMode?'new-password':'current-password'};
$('#openMyFavorites').onclick=openMyFavorites;
$('#profileAvatarSelect').onchange=()=>{profileDraftPhoto=null;showProfileDraft()};
$('#removeProfilePhoto').onclick=()=>{profileDraftPhoto=null;showProfileDraft()};
$('#profilePhoto').onchange=async e=>{const file=e.target.files[0];e.target.value='';const uid=session?.user.id;try{const photo=await resizeAvatar(file);if(session?.user.id!==uid)return;profileDraftPhoto=photo;showProfileDraft()}catch(err){accountUI(err.message)}};
fillAvatarOptions();
async function pullCloud(){
 if(!client)return false;
 try{const {data,error}=await client.from('xinixapas_public_catalog').select('catalog,revision').eq('id',1).single();
  if(error||!data)throw error||Error('Catálogo no disponible');
  list=normalizePositions(enrichMetadata(data.catalog));cloudRevision=data.revision;$('#footerText').textContent='XiniXapas · Catálogo público sincronizado';return true;
 }catch(e){cloudRevision=null;notice('No se pudo actualizar el catálogo; se muestra la última copia disponible.');return false}
 finally{render()}
}
async function checkAdmin(){
 isAdmin=false;
 if(session){const uid=session.user.id;const {data,error}=await client.from('xinixapas_admin').select('user_id').eq('user_id',uid).maybeSingle();isAdmin=session?.user.id===uid&&!error&&!!data}
 render();accountUI();
}
async function initCloud(){
 if(!config.url||!config.key){accountUI('La administración aún no está disponible.');return false}
 try{
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
 client=createClient(config.url,config.key);
 guestClient=createClient(config.url,config.key,{auth:{storageKey:'xinixapas-guest-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 client.auth.onAuthStateChange((event,current)=>{
  if(session?.user.id!==current?.user.id){isAdmin=false;myLikes=new Set();communityProfile=null;profileOwner=null;profileDraftPhoto=null;communityEpoch++;if(view==='mine')view='gallery'}session=current;if(event==='PASSWORD_RECOVERY'||(current&&initialLinkType==='invite'&&!recovery)){recovery=true;initialLinkType=null;if(!$('#accountDialog').open)$('#accountDialog').showModal()}
  // Never run async Supabase calls from inside the auth-state callback.
  setTimeout(async()=>{await checkAdmin();await loadCommunity();accountUI();if($('#accountDialog').open)populateProfile()},0);
 });
 const {data,error}=await client.auth.getSession();if(error)throw error;session=data.session;if(session&&(initialLinkType==='invite'||initialLinkType==='recovery')){recovery=true;initialLinkType=null;if(!$('#accountDialog').open)$('#accountDialog').showModal()}
 await pullCloud();await checkAdmin();await loadCommunity();return true
 }catch(e){accountUI('Servicio temporalmente no disponible.');return false}
}
$('#authForm').onsubmit=async e=>{
 e.preventDefault();const f=e.target;
 if(recovery){try{if(!session)throw Error('Esta cuenta no está autorizada.');const pass=f.elements.newPassword.value;if(pass.length<12)throw Error('Utiliza al menos 12 caracteres.');const {error}=await client.auth.updateUser({password:pass});if(error)throw error;recovery=false;f.elements.newPassword.value='';await checkAdmin();await loadCommunity();accountUI('Contraseña actualizada.');populateProfile()}catch(err){accountUI(err.message)}return}
 if(session){await saveProfile();return}
 if(!client&&!(await initCloud())){accountUI('Servicio no disponible.');return}
 try{
 const email=f.elements.email.value.trim(),password=f.elements.password.value;if(!email||!password)throw Error('Introduce correo y contraseña.');
 if(signupMode){
  if(!communityReady||!COMMUNITY_SIGNUPS_OPEN)throw Error('El registro aún no está disponible.');
  const name=f.elements.displayName.value.trim();if(!name||name.length>60)throw Error('Escribe un nombre de hasta 60 caracteres.');if(password.length<12)throw Error('Utiliza al menos 12 caracteres.');
  const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:'https://xinixapas.github.io/',data:{display_name:name,avatar_key:safeAvatarKey(f.elements.avatarKey.value)}}});if(error)throw error;
  f.elements.password.value='';signupMode=false;
  if(data.session){await client.auth.signOut();accountUI('El registro requiere verificación de correo. Contacta con el administrador.');return}
  accountUI('¡Registro solicitado! Revisa tu correo y pulsa el enlace de confirmación. Si no lo encuentras, comprueba también la carpeta de spam o correo no deseado.','success');return
 }
 const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;session=data.session;f.elements.password.value='';await pullCloud();await checkAdmin();await loadCommunity();accountUI();populateProfile();notice('Sesión iniciada');
 }catch(err){accountUI(err.message)}
};
$('#resetPassword').onclick=async()=>{if(!client&&!(await initCloud()))return;const email=$('#authForm').elements.email.value.trim();if(!email){accountUI('Introduce tu correo para restablecer la contraseña.');return}try{const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:'https://xinixapas.github.io/'});if(error)throw error;accountUI('Si la cuenta existe, recibirás un correo para restablecer la contraseña. Revisa también la carpeta de spam.','success')}catch(e){accountUI('No se pudo solicitar la recuperación. Inténtalo más tarde.')}};
$('#logout').onclick=async()=>{if(client)await client.auth.signOut();session=null;isAdmin=false;communityEpoch++;myLikes=new Set();communityProfile=null;profileOwner=null;profileDraftPhoto=null;if(view==='mine'){$('[data-view=gallery]').click()}moving=false;selectedMove=null;recovery=false;await pullCloud();await loadCommunity();render();accountUI();notice('Sesión cerrada')};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&moving){selectedMove=null;renderTrays()}});
render();initCloud();
