'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clone=x=>JSON.parse(JSON.stringify(x));
const KEY='xinixapas.catalog.v1', CK='xinixapas.cloud.config', PK='xinixapas.private.cache';
const safeLoad=(k,fb)=>{try{return JSON.parse(localStorage.getItem(k))??fb}catch{return fb}};
let list=safeLoad(KEY,clone(window.SEED)), view='piles', group='all', zoom=1, active=null, imageDraft='', client=null, session=null, cloudRevision=null, cloudOwner=null, busy=false;
let config={...window.XINIXAPAS_CONFIG,...safeLoad(CK,{})};
const capNodes=new Map();
const colorCSS={'Rojo':'#c4453c','Naranja':'#df8744','Amarillo':'#c8aa38','Verde':'#4f8956','Turquesa':'#59a5a1','Azul':'#4264a8','Morado':'#8c609c','Negro':'#303536','Blanco / plata':'#9daba6','Gris / metálico':'#898c80','Dorado':'#ad8842','Multicolor':'#a36556'};
const title=c=>c.brand||'Sin identificar';
const display=(c,key)=>key==='all'?'Colección completa':key==='tray'?'Expositor '+(c.tray||'sin asignar'):(String(c[key]||'Sin identificar'));
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a};
const notice=t=>{const box=$('#toast');box.textContent=t;box.classList.add('show');clearTimeout(notice.timer);notice.timer=setTimeout(()=>box.classList.remove('show'),3500)};
const safeImage=s=>typeof s==='string' && Object.hasOwn(window.CAP_IMAGES||{},s) ? window.CAP_IMAGES[s] : typeof s==='string'&&(/^(assets\/caps\/X\d+\.webp|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/.test(s)||/^https:\/\//.test(s))?s:'';
function img(c){const a=el('img');a.src=safeImage(c.image)||'assets/placeholder.svg';a.alt=title(c);a.draggable=false;return a}
function current(){const s=$('#search').value.toLowerCase().trim(),st=$('#statusFilter').value;return list.filter(c=>(st==='all'||(st==='verified'?c.verified:!c.verified))&&(!s||[c.id,c.brand,c.country,c.kind,c.color,c.notes,c.year,c.tray].join(' ').toLowerCase().includes(s)))}
function groups(items,key){const map=new Map();items.forEach(c=>{const d=display(c,key);if(!map.has(d))map.set(d,[]);map.get(d).push(c)});return [...map.entries()].sort((a,b)=>a[0]==='Sin identificar'?1:b[0]==='Sin identificar'?-1:b[1].length-a[1].length||a[0].localeCompare(b[0],'es'))}
function updateHero(){ $('#total').textContent=list.length;const mini=$('#miniCaps');mini.replaceChildren();['Rojo','Amarillo','Verde','Azul','Blanco / plata'].map(color=>list.find(x=>x.color===color)).filter(Boolean).forEach(c=>mini.append(img(c)))}
function layout(){
 if(view!=='piles')return;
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
    let b=capNodes.get(c.id);if(!b){b=el('button','cap');b.type='button';b.addEventListener('click',()=>openCap(c.id));capNodes.set(c.id,b);holder.append(b)}
    const currentSrc=safeImage(c.image)||'assets/placeholder.svg';if(!b.firstChild||b.firstChild.getAttribute('src')!==currentSrc)b.replaceChildren(img(c));
    b.setAttribute('aria-label',c.id+' '+title(c));b.title=c.id+' · '+title(c);b.style.width=size+'px';b.style.height=size+'px';b.style.opacity=1;b.style.pointerEvents='auto';b.tabIndex=0;
    const r=Math.floor(i/cols), j=i%cols, count=Math.min(cols,n-r*cols);
    const angle=i*2.39996323, distance=gap*.66*Math.sqrt(i);
    const ox=spiral?cx+Math.cos(angle)*distance-size/2:cx-(count-1)*gap/2+j*gap-size/2+(r%2?size*.06:0);
    const oy=spiral?y+55+radius+Math.sin(angle)*distance:y+52+r*gap;
    b.style.transform='translate('+ox+'px,'+oy+'px) rotate('+((parseInt(c.id.replace(/\D/g,''),10)||0)%9-4)*2+'deg)';
  });
  x+=bw+12;maxH=Math.max(maxH,bh);
 }
 board.style.height=Math.max(440,y+maxH+16)+'px';
}
function renderGallery(){const g=$('#gallery');g.replaceChildren();for(const c of current()){const b=el('button','gallery-card');b.append(img(c),el('strong','',title(c)),el('span','',c.id+' · '+(c.country||'País sin identificar')),el('span','',c.verified?'Revisada':'Por revisar'));b.addEventListener('click',()=>openCap(c.id));g.append(b)}if(!current().length)g.append(el('p','empty','No hay chapas que coincidan.'))}
function renderStats(){const target=$('#stats');target.replaceChildren();const grid=el('div','stats-grid');let curr=current();for(const [key,name] of [['color','Colores'],['country','Origen de la marca'],['brand','Marcas'],['kind','Tipos de bebida'],['year','Años'],['tray','Expositores']]){const card=el('div','stat-card');card.append(el('h2','',name));const rows=groups(curr,key),max=rows[0]?.[1].length||1;for(const [label,caps] of rows.slice(0,12)){const row=el('div','bar-row');row.append(el('span','',label));const track=el('div','track'),fill=el('div','fill');fill.style.width=(caps.length/max*100)+'%';if(key==='color')fill.style.background=colorCSS[label]||'#7b867d';track.append(fill);row.append(track,el('span','',caps.length));card.append(row)}if(rows.length>12)card.append(el('small','', '+'+(rows.length-12)+' categorías'));grid.append(card)}target.append(grid)}
function render(){updateHero();let n=current().length;$('#visibleCount').textContent=n+' de '+list.length+' chapas · '+list.filter(c=>!c.verified).length+' por revisar';$('#board').hidden=view!=='piles';$('#gallery').hidden=view!=='gallery';$('#stats').hidden=view!=='stats';$('#zoomOut').hidden=$('#zoomIn').hidden=view!=='piles';if(view==='piles')layout();else if(view==='gallery')renderGallery();else renderStats()}
$$('.nav').forEach(b=>b.onclick=()=>{view=b.dataset.view;$$('.nav').forEach(x=>x.classList.toggle('active',x===b));render()});
$$('[data-group]').forEach(b=>b.onclick=()=>{group=b.dataset.group;$$('[data-group]').forEach(x=>x.classList.toggle('selected',x===b));if(view!=='piles'){$('[data-view=piles]').click()}else render()});
$('#search').addEventListener('input',render);$('#statusFilter').onchange=render;
$('#zoomOut').onclick=()=>{zoom=Math.max(.6,zoom-.14);layout()};$('#zoomIn').onclick=()=>{zoom=Math.min(1.7,zoom+.14);layout()};
window.addEventListener('resize',()=>{clearTimeout(window._resize);window._resize=setTimeout(layout,100)});
function openCap(id){const c=list.find(c=>c.id===id)||{id:'',color:'',tray:'',verified:false};active=c.id;imageDraft=c.image||'';$('#detailId').textContent=c.id||'Nueva pieza';$('#detailTitle').textContent=c.id?title(c):'Añadir chapa';$('#detailImage').src=safeImage(c.image)||'assets/placeholder.svg';$('#source').textContent=c.source?'Origen: '+c.source+' · '+(c.verified?'Ficha revisada':'identificación provisional'):'Nueva pieza de la colección';$('#deleteCap').hidden=!c.id;const f=$('#editForm');for(const k of ['brand','country','color','year','kind','tray','notes'])f.elements[k].value=c[k]||'';f.elements.verified.checked=!!c.verified;$('#imageFile').value='';$('#detail').showModal()}
$('#add').onclick=()=>openCap(null);
$$('dialog .close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('#imageFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;const ctx=canvas.getContext('2d'),size=Math.min(bitmap.width,bitmap.height);ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,320,320);imageDraft=canvas.toDataURL('image/webp',.85);$('#detailImage').src=imageDraft;bitmap.close()}catch{notice('No se pudo leer la imagen')}};
function persist(){try{localStorage.setItem(session?PK+session.user.id:KEY,JSON.stringify(list))}catch{notice('Almacenamiento local lleno. Exporta una copia.')}render();if(session)pushCloud()}
$('#editForm').onsubmit=e=>{e.preventDefault();if(!imageDraft){notice('Añade una fotografía de la chapa');return}const f=e.currentTarget,fields=Object.fromEntries(new FormData(f)),old=list.find(c=>c.id===active);const next={...old,id:active||'X'+Date.now(),brand:fields.brand.trim(),country:fields.country.trim(),color:fields.color,year:fields.year,kind:fields.kind,tray:fields.tray?Number(fields.tray):'',notes:fields.notes,verified:f.elements.verified.checked,image:imageDraft};if(old){list=list.map(c=>c.id===active?next:c)}else list=[...list,next];$('#detail').close();persist();notice('Ficha guardada')};
$('#deleteCap').onclick=()=>{if(confirm('¿Eliminar esta chapa del catálogo?')){list=list.filter(c=>c.id!==active);$('#detail').close();persist();notice('Chapa eliminada')}};
$('#export').onclick=()=>{const blob=new Blob([JSON.stringify(list,null,2)],{type:'application/json'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='Xinixapas-catalogo.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('#import').onchange=async e=>{try{const imported=JSON.parse(await e.target.files[0].text());if(!Array.isArray(imported)||!imported.every(c=>c&&typeof c.id==='string'&&typeof c.brand==='string'&&safeImage(c.image))||new Set(imported.map(c=>c.id)).size!==imported.length)throw Error('Formato inválido');if(confirm('¿Sustituir el catálogo actual por esta copia?')){list=imported;persist();notice('Catálogo importado')}}catch{notice('Archivo no válido')}e.target.value=''};
function accountUI(msg=''){const connected=!!session;$('#syncDot').classList.toggle('online',connected&&cloudRevision!==null);$('#accountStatus').textContent=connected?'Sesión: '+session.user.email+' · '+(cloudRevision===null?'sin sincronizar':'catálogo privado sincronizado'):'Sin sesión. El catálogo público es visible; las ediciones locales se guardan en este dispositivo.';$('#authFields').hidden=connected;$('#logout').hidden=!connected;$('#authMessage').textContent=msg}
$('#account').onclick=()=>{accountUI();$('#supabaseUrl').value=config.url||'';$('#supabaseKey').value=config.key||'';$('#accountDialog').showModal()};
async function initCloud(){
 if(!config.url||!config.key)return false;
 try{const u=new URL(config.url);if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||config.key.startsWith('sb_secret_'))throw Error('Usa la URL de un proyecto Supabase y su clave pública.');
 if(config.key.split('.').length===3){try{if(JSON.parse(atob(config.key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='service_role')throw Error('No se acepta service_role.')}catch(err){if(err.message==='No se acepta service_role.')throw err}}
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
 client=createClient(config.url,config.key);const {data,error}=await client.auth.getSession();if(error)throw error;
 session=data.session;if(session)await pullCloud();accountUI();return true}catch(e){accountUI(e.message);return false}
}
$('#configure').onclick=async()=>{if(session){accountUI('Cierra sesión antes de cambiar de proyecto.');return}config={url:$('#supabaseUrl').value.trim(),key:$('#supabaseKey').value.trim()};if(await initCloud()){localStorage.setItem(CK,JSON.stringify(config));accountUI('Conexión preparada. Inicia sesión con tu cuenta.')}};
$('#authForm').onsubmit=async e=>{e.preventDefault();if(!client&&!(await initCloud())){accountUI('Configura primero la URL y clave pública de Supabase.');return}try{const email=e.target.elements.email.value,password=e.target.elements.password.value;if(!email||!password)throw Error('Introduce correo y contraseña.');const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;session=data.session;e.target.elements.password.value='';await pullCloud();accountUI();notice('Sesión iniciada')}catch(err){accountUI(err.message)}};
$('#logout').onclick=async()=>{if(client)await client.auth.signOut();session=null;cloudRevision=null;cloudOwner=null;list=safeLoad(KEY,clone(window.SEED));render();accountUI();notice('Sesión cerrada')};
async function pullCloud(){if(!session)return;busy=true;try{const owner=session.user.id;const {data,error}=await client.from('xinixapas_catalogs').select('catalog,revision').eq('owner_id',owner).maybeSingle();if(error)throw error;if(data){list=data.catalog;cloudRevision=data.revision}else{const start=safeLoad(PK+owner,clone(window.SEED));const created=await client.from('xinixapas_catalogs').insert({owner_id:owner,catalog:start,revision:1}).select('catalog,revision').single();if(created.error)throw created.error;list=created.data.catalog;cloudRevision=created.data.revision}cloudOwner=owner;localStorage.setItem(PK+owner,JSON.stringify(list));render()}catch(e){cloudRevision=null;accountUI('No se pudo sincronizar: '+e.message);notice('Sin conexión: '+e.message)}finally{busy=false}}
let pending=false;
async function pushCloud(){if(!session||!client)return;if(busy){pending=true;return}if(cloudRevision===null||cloudOwner!==session.user.id){notice('Sincronización no disponible. Exporta una copia.');return}busy=true;const snapshot=clone(list),rev=cloudRevision;try{const {data,error}=await client.from('xinixapas_catalogs').update({catalog:snapshot,revision:rev+1}).eq('owner_id',cloudOwner).eq('revision',rev).select('revision').maybeSingle();if(error)throw error;if(!data)throw Error('Hay cambios de otro dispositivo. Exporta tus cambios antes de volver a conectar.');cloudRevision=data.revision;accountUI();notice('Guardado en la nube')}catch(e){accountUI(e.message);notice('Cambios guardados localmente; '+e.message)}finally{busy=false;if(pending){pending=false;pushCloud()}}}
render();initCloud();
