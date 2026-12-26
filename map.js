'use strict';
let mapMode='country',mapSelected='';
function renderMap(){
 const target=$('#map');target.replaceChildren();let items=current();
 const top=el('div','map-head');const info=el('div');info.append(el('h2','','La colección en el mundo'),el('p','','Explora el país de origen de cada marca o el lugar donde se recogió cada chapa.'));
 const toggles=el('div','segmented map-toggle');
 for(const [key,label] of [['country','Origen'],['pickupCountry','Recogida']]){const b=el('button',mapMode===key?'selected':'',label);b.type='button';b.setAttribute('aria-pressed',String(mapMode===key));b.onclick=()=>{mapMode=key;mapSelected='';renderMap()};toggles.append(b)}
 top.append(info,toggles);target.append(top);
 const rows=groups(items,mapMode),known=rows.filter(([k])=>k!=='Sin identificar'),counts=new Map(known.map(([k,a])=>[k,a.length])),max=Math.max(1,...counts.values());
 const canonical=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const region=new Intl.DisplayNames(['es'],{type:'region'});const norm=new Map([...counts].map(([k,v])=>[canonical(k),[k,v]]));
 const frame=el('div','map-frame'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 900 375');svg.setAttribute('role','group');svg.setAttribute('aria-label','Mapa mundial de chapas por '+(mapMode==='country'?'origen':'recogida'));
 for(const [iso,english,d] of window.XINI_WORLD||[]){const spanish=/^[A-Z]{2}$/.test(iso)?region.of(iso):english;const found=norm.get(canonical(spanish))||norm.get(canonical(english));const n=found?.[1]||0;const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);path.setAttribute('fill',n?'hsl(160 38% '+(76-46*Math.sqrt(n/max))+'%)':'#e2e4de');path.setAttribute('class','map-country'+(n?' has-caps':'')+(found?.[0]===mapSelected?' chosen':''));const tip=document.createElementNS(svg.namespaceURI,'title');tip.textContent=spanish+' · '+n+' chapas';path.append(tip);if(n){path.setAttribute('tabindex','0');path.setAttribute('role','button');path.setAttribute('aria-label',tip.textContent);const choose=()=>{mapSelected=mapSelected===found[0]?'':found[0];renderMap()};path.addEventListener('click',choose);path.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose()}})}svg.append(path)}
 frame.append(svg);const legend=el('div','map-legend');legend.append(el('span','','Sin chapas'),el('i'),el('span','','Más chapas'));frame.append(legend);target.append(frame);
 const layout=el('div','map-breakdown'),rank=el('div','map-rank'),detail=el('div','map-result');rank.append(el('h3','',known.length+' países · '+items.length+' chapas'));
 for(const [label,caps] of rows){const btn=el('button','map-row'+(mapSelected===label?' chosen':''));btn.append(el('span','',label),el('strong','',caps.length));btn.onclick=()=>{mapSelected=mapSelected===label?'':label;renderMap()};rank.append(btn)}
 if(mapSelected){const caps=rows.find(([k])=>k===mapSelected)?.[1]||[];detail.append(el('h3','',mapSelected+' · '+caps.length+' chapas'));const x=el('button','outline','Ver todos los países');x.onclick=()=>{mapSelected='';renderMap()};detail.append(x);const grid=el('div','map-cap-grid');for(const c of caps){const b=el('button','gallery-card');b.append(img(c,true),el('strong','',galleryTitle(c)),el('span','',c.variant||''),el('span','',c.id));b.onclick=()=>openCap(c.id);grid.append(b)}detail.append(grid)}else{detail.append(el('h3','','Selecciona un país'),el('p','','Pulsa en el mapa o en la lista para ver las chapas correspondientes.'))}
 layout.append(rank,detail);target.append(layout);
}
