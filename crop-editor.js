'use strict';
// All crop coordinates are in a fixed 360 x 360 preview space regardless of screen size.
const CapCropGeometry = (() => {
 const SIZE=360,C=SIZE/2,R=170,MAX_ZOOM=16,MAX_OUTPUT=1200;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const reset=(width,height)=>({width,height,zoom:1,x:C,y:C});
 const scale=s=>2*R/Math.min(s.width,s.height)*s.zoom;
 function constrain(s){
  const k=scale(s),hw=s.width*k/2,hh=s.height*k/2;
  s.x=clamp(s.x,C+R-hw,C-R+hw);
  s.y=clamp(s.y,C+R-hh,C-R+hh);
  return s;
 }
 function zoomAt(s,value,fromX=C,fromY=C,toX=fromX,toY=fromY){
  const z=clamp(value,1,MAX_ZOOM),factor=z/s.zoom;
  s.x=toX+(s.x-fromX)*factor;s.y=toY+(s.y-fromY)*factor;s.zoom=z;
  return constrain(s);
 }
 function pan(s,dx,dy){s.x+=dx;s.y+=dy;return constrain(s)}
 function square(s){
  const k=scale(s),diameter=2*R/k;
  return {x:(C-R-s.x)/k+s.width/2,y:(C-R-s.y)/k+s.height/2,size:diameter};
 }
 function drawResult(canvas,source,s,size){
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),box=square(s);
  ctx.clearRect(0,0,size,size);ctx.save();
  ctx.beginPath();ctx.arc(size/2,size/2,Math.max(1,size/2-1),0,Math.PI*2);ctx.clip();
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,box.x,box.y,box.size,box.size,0,0,size,size);
  ctx.restore();
 }
 return {SIZE,C,R,MAX_ZOOM,MAX_OUTPUT,reset,scale,constrain,zoomAt,pan,square,drawResult};
})();
class CapCropEditor {
 constructor(dialog, onApply, canEdit){
  this.dialog=dialog;this.onApply=onApply;this.canEdit=canEdit;
  this.canvas=dialog.querySelector('#cropCanvas');this.preview=dialog.querySelector('#cropPreview');
  this.slider=dialog.querySelector('#cropZoom');this.label=dialog.querySelector('#cropZoomValue');
  this.pointers=new Map();this.generation=0;this.editing=null;this.saved=null;
  this.canvas.addEventListener('pointerdown',e=>this.pointerDown(e));
  this.canvas.addEventListener('pointermove',e=>this.pointerMove(e));
  for(const type of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(type,e=>this.pointers.delete(e.pointerId));
  this.canvas.addEventListener('wheel',e=>{if(!this.editing)return;e.preventDefault();const p=this.point(e);this.setZoom(this.editing.state.zoom*Math.exp(-e.deltaY*.0015),p.x,p.y)},{passive:false});
  this.canvas.addEventListener('keydown',e=>{if(!this.editing)return;const d=e.shiftKey?12:3;const v={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]}[e.key];if(v){e.preventDefault();CapCropGeometry.pan(this.editing.state,...v);this.draw()}else if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();this.setZoom(this.editing.state.zoom*(e.key==='-'?1/1.12:1.12))}});
  this.slider.addEventListener('input',()=>this.setZoom(Number(this.slider.value)));
  dialog.querySelector('#cropMinus').onclick=()=>this.setZoom(this.editing?.state.zoom/1.15);
  dialog.querySelector('#cropPlus').onclick=()=>this.setZoom(this.editing?.state.zoom*1.15);
  dialog.querySelector('#cropReset').onclick=()=>{if(this.editing){const {width,height}=this.editing.state;this.editing.state=CapCropGeometry.reset(width,height);this.draw()}};
  dialog.querySelector('#cropCancel').onclick=()=>this.cancel();
  dialog.querySelector('#cropApply').onclick=()=>this.apply();
  dialog.addEventListener('cancel',e=>{e.preventDefault();this.cancel()});
  dialog.addEventListener('close',()=>{if(!this.dialog.open)this.discardEditing()});
 }
 release(source){if(source&&typeof source.close==='function')source.close()}
 discardEditing(){if(this.editing&&this.editing.source!==this.saved?.source)this.release(this.editing.source);this.editing=null;this.pointers.clear()}
 clear(){this.generation++;if(this.dialog.open)this.dialog.close();this.discardEditing();this.release(this.saved?.source);this.saved=null}
 async decode(file){
  if(typeof createImageBitmap==='function'){try{return await createImageBitmap(file,{imageOrientation:'from-image'})}catch{}}
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
 }
 async start(file){
  if(!this.canEdit())return;
  const generation=++this.generation;let source;
  try{
   source=await this.decode(file);
   if(generation!==this.generation||!this.canEdit()){this.release(source);return}
   const width=source.naturalWidth||source.width,height=source.naturalHeight||source.height;
   if(!width||!height)throw Error('Imagen vacía');
   this.discardEditing();
   this.editing={source,state:CapCropGeometry.reset(width,height)};this.open();
  }catch(e){if(source&&this.editing?.source!==source)this.release(source);if(generation===this.generation)throw e}
 }
 reopen(){if(this.saved&&this.canEdit()){this.discardEditing();this.editing={source:this.saved.source,state:{...this.saved.state}};this.open()}}
 open(){if(!this.dialog.open)this.dialog.showModal();this.draw();this.canvas.focus()}
 cancel(){this.generation++;this.discardEditing();if(this.dialog.open)this.dialog.close()}
 point(e){const rect=this.canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)*CapCropGeometry.SIZE/rect.width,y:(e.clientY-rect.top)*CapCropGeometry.SIZE/rect.height}}
 pointerDown(e){if(!this.editing||e.button!==0)return;e.preventDefault();this.canvas.setPointerCapture(e.pointerId);this.pointers.set(e.pointerId,this.point(e))}
 pointerMove(e){
  if(!this.editing||!this.pointers.has(e.pointerId))return;e.preventDefault();
  const old=this.pointers.get(e.pointerId),next=this.point(e),other=[...this.pointers].find(([id])=>id!==e.pointerId)?.[1];
  if(other){const d0=Math.hypot(old.x-other.x,old.y-other.y),d1=Math.hypot(next.x-other.x,next.y-other.y);if(d0>2&&d1>2)CapCropGeometry.zoomAt(this.editing.state,this.editing.state.zoom*d1/d0,(old.x+other.x)/2,(old.y+other.y)/2,(next.x+other.x)/2,(next.y+other.y)/2)}
  else CapCropGeometry.pan(this.editing.state,next.x-old.x,next.y-old.y);
  this.pointers.set(e.pointerId,next);this.draw();
 }
 setZoom(value,x=CapCropGeometry.C,y=CapCropGeometry.C){if(!this.editing||!Number.isFinite(value))return;CapCropGeometry.zoomAt(this.editing.state,value,x,y);this.draw()}
 draw(){
  if(!this.editing)return;
  const {source,state}=this.editing,{SIZE,C,R}=CapCropGeometry,k=CapCropGeometry.scale(state),ctx=this.canvas.getContext('2d');
  ctx.clearRect(0,0,SIZE,SIZE);ctx.fillStyle='#272c27';ctx.fillRect(0,0,SIZE,SIZE);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,state.x-state.width*k/2,state.y-state.height*k/2,state.width*k,state.height*k);
  ctx.fillStyle='rgba(15,20,16,.68)';ctx.beginPath();ctx.rect(0,0,SIZE,SIZE);ctx.arc(C,C,R,0,Math.PI*2);ctx.fill('evenodd');
  ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(C,C,R,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(C-9,C);ctx.lineTo(C+9,C);ctx.moveTo(C,C-9);ctx.lineTo(C,C+9);ctx.stroke();
  CapCropGeometry.drawResult(this.preview,source,state,144);
  this.slider.value=String(state.zoom);this.label.textContent=state.zoom.toFixed(2).replace(/0$/,'').replace(/\.0$/,'')+'×';
 }
 apply(){
  if(!this.editing||!this.canEdit())return;
  try{
   const {source,state}=this.editing,canvas=document.createElement('canvas'),box=CapCropGeometry.square(state);
   let size=Math.max(2,Math.min(CapCropGeometry.MAX_OUTPUT,Math.floor(box.size)));
   let data;
   do{CapCropGeometry.drawResult(canvas,source,state,size);data=canvas.toDataURL('image/webp',.96);if(data.length<=6900000||size<=320)break;size=Math.floor(size*.8)}while(true);
   if(!/^data:image\/(webp|png);base64,/.test(data))throw Error('No se pudo generar la foto');
   if(this.saved?.source!==source)this.release(this.saved?.source);
   this.saved={source,state:{...state}};this.editing=null;this.pointers.clear();
   this.onApply(data);this.dialog.close();
  }catch(e){this.dialog.querySelector('#cropError').textContent='No se pudo recortar la imagen. Prueba otra foto.'}
 }
}
