'use strict';
// Separate visitor preferences from the owner's curated "favorite" collection field.
// Registration requires email confirmation enforced by Supabase.
const COMMUNITY_SIGNUPS_OPEN=true;
const AVATARS={forest:'🌿 Bosque',amber:'🍺 Ámbar',ocean:'🌊 Océano',rose:'🌸 Rosa',violet:'🌙 Luna',slate:'⛰️ Montaña',sun:'☀️ Sol',mint:'🍃 Menta'};
const AVATAR_COLORS={forest:'#d5e5d4',amber:'#f3dfb6',ocean:'#d4e5ef',rose:'#efdae0',violet:'#ded8f1',slate:'#d9dce1',sun:'#f4e8bd',mint:'#d5ebe1'};
let communityReady=false,likeCounts=new Map(),myLikes=new Set(),communityProfile=null,profileDraftPhoto=null,signupMode=false,profileOwner=null,communityEpoch=0;
const pendingLikes=new Set();
let guestClient=null,guestStarting=null,guestMerge=null;
async function guestIdentity(create=false){
 if(!guestClient)return null;
 const get=async()=>{
  const {data,error}=await guestClient.auth.getSession();if(error)throw error;
  if(data.session?.user?.is_anonymous)return data.session.user.id;
  if(!create)return null;
  const result=await guestClient.auth.signInAnonymously();if(result.error)throw result.error;
  if(!result.data.session?.user?.is_anonymous)throw Error('Sesión de invitado no disponible.');
  return result.data.session.user.id;
 };
 if(!create)return get();
 if(!guestStarting){
  const task=()=>get();
  guestStarting=(typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('xinixapas-guest-init',task):task()).finally(()=>{guestStarting=null});
 }
 return guestStarting;
}
async function guestLikes(uid){
 if(!uid)return [];
 const {data,error}=await guestClient.from('xinixapas_likes').select('cap_id').eq('user_id',uid);
 if(error)throw error;return (data||[]).map(r=>r.cap_id);
}
// Move this browser's guest votes into the signed-in account; the unique key prevents duplicates.
async function adoptGuestLikes(uid,existing){
 if(!guestClient||recovery)return false;
 if(guestMerge){await guestMerge;return false}
 let moved=false;
 guestMerge=(async()=>{
  const guest=await guestIdentity(false);if(!guest)return;
  for(const capId of await guestLikes(guest)){
   if(session?.user.id!==uid)return;
   if(!existing.has(capId)){
    const {error}=await client.from('xinixapas_likes').insert({user_id:uid,cap_id:capId});
    if(error&&error.code!=='23505')continue;
    existing.add(capId);
   }
   if(session?.user.id!==uid)return;
   const {error}=await guestClient.from('xinixapas_likes').delete().eq('user_id',guest).eq('cap_id',capId);
   if(!error)moved=true;
  }
 })().finally(()=>{guestMerge=null});
 await guestMerge;return moved;
}
const totalLikes=id=>likeCounts.get(id)||0;
const safeAvatarKey=k=>Object.hasOwn(AVATARS,k)?k:'forest';
const safeAvatarData=s=>typeof s==='string'&&s.length<=120000&&/^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s)?s:null;
function displayAvatar(node,key,photo){key=safeAvatarKey(key);node.replaceChildren();node.style.background=AVATAR_COLORS[key];const src=safeAvatarData(photo);if(src){const im=el('img');im.src=src;im.alt='';node.append(im)}else node.textContent=AVATARS[key].split(' ')[0]}
function profileNameFor(user){return String(user?.user_metadata?.display_name||'Coleccionista').trim().slice(0,60)||'Coleccionista'}
function fillAvatarOptions(){for(const id of ['signupAvatar','profileAvatarSelect']){const field=$('#'+id);field.replaceChildren();for(const [key,name] of Object.entries(AVATARS)){const o=el('option','',name);o.value=key;field.append(o)}}}
function socialControls(c,copy=false){
 const wrap=el('div','social-controls');wrap.dataset.communityId=c.id;wrap.hidden=!communityReady;
 const heart=el('button','social-heart');heart.type='button';if(copy)heart.tabIndex=-1;
 const count=el('span','social-count');wrap.append(heart,count);
 heart.addEventListener('pointerdown',e=>e.stopPropagation());heart.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();toggleLike(c.id)});
 refreshSocialControl(wrap);return wrap;
}
function refreshSocialControl(wrap){
 const id=wrap.dataset.communityId,heart=wrap.querySelector('.social-heart'),count=wrap.querySelector('.social-count'),liked=myLikes.has(id),total=totalLikes(id);wrap.hidden=!communityReady;
 heart.textContent=liked?'♥':'♡';heart.classList.toggle('liked',liked);heart.disabled=pendingLikes.has(id);
 heart.setAttribute('aria-pressed',String(liked));heart.setAttribute('aria-label',(liked?'Quitar de mis favoritas':'Añadir a mis favoritas')+' · '+total+' favoritos');
 heart.title=liked?'Quitar de mis favoritas':'Añadir a mis favoritas';count.textContent='♥ '+total;
}
function refreshSocial(id){for(const node of $$('[data-community-id]'))if(!id||node.dataset.communityId===id)refreshSocialControl(node)}
function shell(cls,c,open,copy=false){
 const node=el('div',cls+' social-cap');const b=el('button','cap-open');b.type='button';if(copy)b.tabIndex=-1;b.title=c.id+' · '+title(c);b.setAttribute('aria-label',b.title);b.onclick=open;node.append(b,socialControls(c,copy));return node;
}
function socialGallery(c,full=true){
 const node=shell('gallery-card',c,()=>openCap(c.id)),b=node.querySelector('.cap-open');
 if(isFavorite(c))b.append(el('span','gallery-favorite','★'));
 b.append(img(c,true),el('strong','',galleryTitle(c)),el('span','gallery-variant',c.variant||'—'),el('span','gallery-meta',full?c.id+' · '+(c.country||'Origen sin identificar'):c.id));
 if(full){b.append(el('span','gallery-pickup',c.pickupCountry?'Recogida: '+c.pickupCountry:''));if(referenceFor(c))b.append(el('span','gallery-ref','Foto de referencia'))}
 return node;
}
async function loadCommunity(){
 if(!client)return;
 const epoch=++communityEpoch,uid=session?.user.id||null;
 try{
  const {data,error}=await client.from('xinixapas_like_counts').select('cap_id,total');
  if(epoch!==communityEpoch)return;if(error)throw error;
  communityReady=true;likeCounts=new Map((data||[]).map(r=>[r.cap_id,Number(r.total)||0]));
  if(!uid){
   let own=[];try{own=await guestLikes(await guestIdentity(false))}catch(e){notice('No se pudieron recuperar tus favoritas de invitado.')}
   if(epoch!==communityEpoch||session)return;myLikes=new Set(own);communityProfile=null;profileOwner=null;
  }
  else{
   const [likes,profile]=await Promise.all([client.from('xinixapas_likes').select('cap_id').eq('user_id',uid),client.from('xinixapas_profiles').select('display_name,avatar_key,avatar_data').eq('user_id',uid).maybeSingle()]);
   if(epoch!==communityEpoch||session?.user.id!==uid)return;if(likes.error||profile.error)throw likes.error||profile.error;
   myLikes=new Set((likes.data||[]).map(r=>r.cap_id));communityProfile=profile.data||{display_name:profileNameFor(session.user),avatar_key:safeAvatarKey(session.user.user_metadata?.avatar_key),avatar_data:null};profileOwner=uid;
   try{await adoptGuestLikes(uid,myLikes)}catch(e){notice('Las favoritas de este navegador no se pudieron sincronizar.')}
   if(epoch!==communityEpoch||session?.user.id!==uid)return;
   if(guestClient){const [counts,own]=await Promise.all([client.from('xinixapas_like_counts').select('cap_id,total'),client.from('xinixapas_likes').select('cap_id').eq('user_id',uid)]);if(epoch!==communityEpoch||session?.user.id!==uid)return;if(!counts.error)likeCounts=new Map((counts.data||[]).map(r=>[r.cap_id,Number(r.total)||0]));if(!own.error)myLikes=new Set((own.data||[]).map(r=>r.cap_id));}
   if(!profile.data){
    const {error:insertError}=await client.from('xinixapas_profiles').insert({user_id:uid,...communityProfile});
    if(epoch!==communityEpoch||session?.user.id!==uid)return;if(insertError&&insertError.code!=='23505')throw insertError;
   }
  }
 }catch(e){if(epoch===communityEpoch){communityReady=false;myLikes=new Set();communityProfile=null;profileOwner=null}}
 if(epoch===communityEpoch){render();accountUI();refreshSocial()}
}
async function toggleLike(id){
 if(!communityReady||recovery||pendingLikes.has(id)||!list.some(c=>c.id===id))return;
 const member=session?.user.id||null,liked=myLikes.has(id);pendingLikes.add(id);refreshSocial(id);
 try{
  const actor=member?client:guestClient;
  const uid=member||await guestIdentity(true);
  if(!actor||!uid)throw Error('No se pudo iniciar el voto anónimo.');
  if((session?.user.id||null)!==member)return;
  const query=liked?actor.from('xinixapas_likes').delete().eq('user_id',uid).eq('cap_id',id):actor.from('xinixapas_likes').insert({user_id:uid,cap_id:id});
  const {error}=await query;if(error&&!(error.code==='23505'&&!liked))throw error;
  if((session?.user.id||null)!==member)return;
  if(liked)myLikes.delete(id);else myLikes.add(id);
  const {data,error:countError}=await client.from('xinixapas_like_counts').select('total').eq('cap_id',id).maybeSingle();
  if((session?.user.id||null)!==member)return;
  if(!countError)likeCounts.set(id,Number(data?.total)||0);
  else notice('Preferencia guardada; el contador se actualizará al recargar.');
  $('#mineNav').hidden=!communityReady||(!session&&!myLikes.size);
  if(view==='mine'||($('#sortFilter').value==='popularity'&&view==='gallery'))render();
 }catch(e){notice('No se pudo guardar tu favorita. Inténtalo de nuevo.')}
 finally{pendingLikes.delete(id);refreshSocial(id)}
}
function openMyFavorites(){if(!session||!communityReady)return;$('#accountDialog').close();$('[data-view=mine]').click()}
function populateProfile(){
 if(!session||!communityProfile||profileOwner!==session.user.id)return;
 const p=communityProfile,f=$('#authForm');f.elements.profileName.value=p.display_name;f.elements.profileAvatar.value=safeAvatarKey(p.avatar_key);profileDraftPhoto=safeAvatarData(p.avatar_data);$('#profileName').textContent=p.display_name;showProfileDraft();
}
function showProfileDraft(){const f=$('#authForm');displayAvatar($('#profileAvatar'),f.elements.profileAvatar.value,profileDraftPhoto);$('#removeProfilePhoto').hidden=!profileDraftPhoto}
async function resizeAvatar(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw Error('Selecciona una imagen JPG, PNG o WebP de hasta 10 MB.');
 const image=await createImageBitmap(file);try{const canvas=document.createElement('canvas');canvas.width=canvas.height=160;const side=Math.min(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,160,160);const data=canvas.toDataURL('image/webp',.84);const safe=safeAvatarData(data)||safeAvatarData(canvas.toDataURL('image/jpeg',.84));if(!safe)throw Error('No se pudo preparar esta foto.');return safe}finally{image.close()}
}
async function saveProfile(){
 const f=$('#authForm'),uid=session?.user.id;if(!uid||!communityReady)return;
 const name=f.elements.profileName.value.trim();if(!name||name.length>60){accountUI('Escribe un nombre de hasta 60 caracteres.');return}
 const p={user_id:uid,display_name:name,avatar_key:safeAvatarKey(f.elements.profileAvatar.value),avatar_data:profileDraftPhoto};
 try{const {error}=await client.from('xinixapas_profiles').upsert(p,{onConflict:'user_id'});if(error)throw error;if(session?.user.id!==uid)return;communityProfile=p;profileOwner=uid;accountUI('Perfil guardado.');populateProfile()}catch(e){accountUI('No se pudo guardar el perfil. Inténtalo de nuevo.')}
}
