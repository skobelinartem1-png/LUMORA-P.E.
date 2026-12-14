(() => {
'use strict';
const $ = id => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
let image = null, original = null, rotation = 0, flipX = 1, flipY = 1;
let adjustments = {brightness:0, contrast:0, saturation:100, temperature:0, blur:0};
let activeFilter = 'none', intensity = 100, texts = [], selectedText = -1;
let history = [], redoStack = [], cropMode = false, cropRect = null, cropAnchor = null;
let zoom = 1, showingOriginal = false, compareCanvasSize = null, favorites = new Set(), category = 'Все', favoritesOnly = false, cropRatio = null;
const filters = [
['none','Оригинал','Все',''],['cinema','Cinema','Кино','contrast(1.2) saturate(.85) sepia(.12)'],
['teal','Teal & Orange','Кино','contrast(1.15) saturate(1.25) hue-rotate(155deg)'],['hollywood','Hollywood','Кино','contrast(1.18) saturate(1.2) sepia(.18)'],['noir','Noir','Кино','grayscale(1) contrast(1.35)'],
['vintage','Vintage','Плёнка','sepia(.6) contrast(.9) saturate(.85)'],['portra','Portra','Плёнка','saturate(.88) contrast(.94) sepia(.12)'],['kodak','Kodak','Плёнка','saturate(1.25) contrast(1.08) sepia(.16)'],['polaroid','Polaroid','Плёнка','sepia(.28) saturate(.8) brightness(1.08)'],
['warm','Warm','Цвет','sepia(.32) saturate(1.15)'],['cold','Cold','Цвет','hue-rotate(18deg) saturate(.85)'],['sunset','Sunset','Цвет','sepia(.25) saturate(1.5) hue-rotate(-8deg)'],['golden','Golden Hour','Цвет','sepia(.38) saturate(1.3) brightness(1.04)'],
['moody','Moody','Атмосфера','brightness(.82) contrast(1.2) saturate(.8)'],['dreamy','Dreamy','Атмосфера','brightness(1.12) contrast(.82) saturate(1.08)'],['soft','Soft','Атмосфера','contrast(.86) saturate(.9)'],['dramatic','Dramatic','Атмосфера','contrast(1.4) saturate(1.12)'],
['clean','Clean','Современные','contrast(1.05) saturate(1.08)'],['minimal','Minimal','Современные','saturate(.72) contrast(1.04)'],['urban','Urban','Современные','contrast(1.22) saturate(.75)'],['neon','Neon','Современные','saturate(1.8) contrast(1.18)'],
['bw','B&W','Ч/Б','grayscale(1)'],['bwpro','B&W Pro','Ч/Б','grayscale(1) contrast(1.45)'],['silver','Silver','Ч/Б','grayscale(1) contrast(1.08) brightness(1.06)'],['contrast','Contrast','Ч/Б','contrast(1.5) saturate(1.1)'],
['forest','Forest','Природа','hue-rotate(28deg) saturate(1.2)'],['ocean','Ocean','Природа','hue-rotate(165deg) saturate(1.15)'],['autumn','Autumn','Природа','sepia(.28) hue-rotate(-18deg) saturate(1.35)'],['winter','Winter','Природа','hue-rotate(12deg) saturate(.72) brightness(1.08)'],
['summer','Summer','Соцсети','saturate(1.35) brightness(1.08)'],['travel','Travel','Соцсети','contrast(1.12) saturate(1.22)'],['retro','Retro','Соцсети','sepia(.42) contrast(.92)']
];
const categories=['Все','Кино','Плёнка','Цвет','Атмосфера','Современные','Ч/Б','Природа','Соцсети'];
const defaults=()=>({brightness:0,contrast:0,saturation:100,temperature:0,blur:0});
function status(message){$('statusText').textContent=message}
function cloneState(){return {image,original,rotation,flipX,flipY,adjustments:{...adjustments},activeFilter,intensity,texts:texts.map(t=>({...t})),selectedText,w:canvas.width,h:canvas.height}}
function saveHistory(){if(!image)return;history.push(cloneState());if(history.length>40)history.shift();redoStack=[];updateHistoryButtons()}
function restore(s){image=s.image;original=s.original;rotation=s.rotation;flipX=s.flipX;flipY=s.flipY;adjustments={...s.adjustments};activeFilter=s.activeFilter;intensity=s.intensity;texts=s.texts.map(t=>({...t}));selectedText=s.selectedText;canvas.width=s.w;canvas.height=s.h;syncPhotoRotation();syncControls();draw();fitCanvas();updateHistoryButtons()}
function updateHistoryButtons(){$('undoBtn').disabled=!history.length;$('redoBtn').disabled=!redoStack.length}
function syncControls(){
 Object.keys(adjustments).forEach(k=>{$(k).value=adjustments[k];$(k+'Out').textContent=k==='saturation'?adjustments[k]+'%':adjustments[k]});
 $('filterIntensity').value=intensity;$('filterIntensityOut').textContent=intensity+'%';syncTextControls();
}
function loadFile(file){
 if(!file)return;if(!file.type.startsWith('image/')){alert('Выберите файл изображения.');return}
 const url=URL.createObjectURL(file),im=new Image();
 im.onload=()=>{URL.revokeObjectURL(url);image=im;original=im;rotation=0;flipX=flipY=1;adjustments=defaults();activeFilter='none';intensity=100;texts=[];selectedText=-1;history=[];redoStack=[];showingOriginal=false;compareCanvasSize=null;canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;canvas.hidden=false;$('emptyState').hidden=true;$('imageName').textContent=file.name;$('imageInfo').textContent=`${im.naturalWidth} × ${im.naturalHeight} px`;$('widthInput').value=im.naturalWidth;$('heightInput').value=im.naturalHeight;showingOriginal=false;$('compareBtn').textContent='Показать оригинал';syncPhotoRotation();syncControls();draw();fitCanvas();updateHistoryButtons();status('Фотография загружена')};
 im.onerror=()=>{URL.revokeObjectURL(url);alert('Не удалось открыть это изображение.')};im.src=url;
}
function rotatedBounds(w,h,angle){
 const rad=angle*Math.PI/180, c=Math.abs(Math.cos(rad)), s=Math.abs(Math.sin(rad));
 return {w:Math.max(1,Math.ceil(w*c+h*s)),h:Math.max(1,Math.ceil(w*s+h*c))};
}
function syncPhotoRotation(){
 $('photoRotation').value=Math.round(rotation);
 $('photoRotationOut').textContent=`${Math.round(rotation)}°`;
}
function updateRotatedCanvasBounds(){
 if(!image)return;
 const oldW=canvas.width,oldH=canvas.height;
 const bounds=rotatedBounds(image.naturalWidth||image.width,image.naturalHeight||image.height,rotation);
 if(bounds.w===oldW&&bounds.h===oldH)return;
 const dx=(bounds.w-oldW)/2,dy=(bounds.h-oldH)/2;
 canvas.width=bounds.w;canvas.height=bounds.h;
 texts.forEach(t=>{t.x+=dx;t.y+=dy});
 syncTextControls();
}
function currentFilter(){return filters.find(f=>f[0]===activeFilter)?.[3]||''}
function drawImageTo(target,im,edited=true){
 const c=target.getContext('2d'),w=target.width,h=target.height;c.clearRect(0,0,w,h);
 if(!im)return;
 c.save();c.translate(w/2,h/2);c.rotate(rotation*Math.PI/180);c.scale(flipX,flipY);
 if(edited){
  const baseFilter=[`brightness(${100+adjustments.brightness}%)`,`contrast(${100+adjustments.contrast}%)`,`saturate(${adjustments.saturation}%)`,`blur(${adjustments.blur}px)`].join(' ');
  c.filter=baseFilter;
 } 
 c.drawImage(im,-im.width/2,-im.height/2,im.width,im.height);c.filter='none';
 if(edited&&adjustments.temperature!==0){
  c.globalCompositeOperation='soft-light';
  c.globalAlpha=Math.min(.42,Math.abs(adjustments.temperature)/120);
  c.fillStyle=adjustments.temperature>0?'#ff9b45':'#579cff';
  c.fillRect(-im.width/2,-im.height/2,im.width,im.height);
  c.globalAlpha=1;c.globalCompositeOperation='source-over';
 }
 c.restore();
 if(edited&&currentFilter()&&intensity>0){
  const filtered=document.createElement('canvas');filtered.width=w;filtered.height=h;
  const fc=filtered.getContext('2d');fc.save();fc.translate(w/2,h/2);fc.rotate(rotation*Math.PI/180);fc.scale(flipX,flipY);
  fc.filter=[`brightness(${100+adjustments.brightness}%)`,`contrast(${100+adjustments.contrast}%)`,`saturate(${adjustments.saturation}%)`,`blur(${adjustments.blur}px)`,currentFilter()].join(' ');
  fc.drawImage(im,-im.width/2,-im.height/2,im.width,im.height);fc.restore();
  c.save();c.globalAlpha=intensity/100;c.drawImage(filtered,0,0);c.restore();
 }
}
function draw(){
 if(!image)return;
 if(showingOriginal){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(original,0,0,canvas.width,canvas.height);return}
 const temp=document.createElement('canvas');temp.width=canvas.width;temp.height=canvas.height;drawImageTo(temp,image,true);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(temp,0,0);
 texts.forEach((t,i)=>{ctx.save();ctx.translate(t.x,t.y);ctx.rotate((t.rotation||0)*Math.PI/180);ctx.font=`${t.size}px ${t.font}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=t.color;ctx.shadowColor='#000a';ctx.shadowBlur=4;ctx.fillText(t.text,0,0);if(i===selectedText){const m=ctx.measureText(t.text);ctx.strokeStyle='#a18cff';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.strokeRect(-m.width/2-8,-t.size/2-8,m.width+16,t.size+16)}ctx.restore()});
 if(cropMode&&cropRect){ctx.save();
  const r=cropRect;
  // Shade only the area outside the crop frame; keep the photo itself visible.
  ctx.fillStyle='rgba(8,10,18,.42)';
  ctx.fillRect(0,0,canvas.width,r.y);
  ctx.fillRect(0,r.y+r.h,canvas.width,canvas.height-(r.y+r.h));
  ctx.fillRect(0,r.y,r.x,r.h);
  ctx.fillRect(r.x+r.w,r.y,canvas.width-(r.x+r.w),r.h);
  // Rule-of-thirds grid, drawn as a light transparent overlay over the photo.
  ctx.strokeStyle='rgba(255,255,255,.62)';ctx.lineWidth=Math.max(1,1/zoom);ctx.setLineDash([]);
  for(let n=1;n<=2;n++){
   const gx=r.x+r.w*n/3,gy=r.y+r.h*n/3;
   ctx.beginPath();ctx.moveTo(gx,r.y);ctx.lineTo(gx,r.y+r.h);ctx.stroke();
   ctx.beginPath();ctx.moveTo(r.x,gy);ctx.lineTo(r.x+r.w,gy);ctx.stroke();
  }
  ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=Math.max(1.5,2/zoom);ctx.strokeRect(r.x,r.y,r.w,r.h);
  ctx.fillStyle='#9b82ff';ctx.fillRect(r.x+r.w-9/zoom,r.y+r.h-9/zoom,18/zoom,18/zoom);
  ctx.restore()}
}
function fitCanvas(){if(!image)return;const area=$('canvasArea');zoom=Math.min((area.clientWidth-50)/canvas.width,(area.clientHeight-50)/canvas.height,1);applyZoom()}
function applyZoom(){if(!image)return;canvas.style.width=Math.max(1,canvas.width*zoom)+'px';canvas.style.height=Math.max(1,canvas.height*zoom)+'px';$('zoomValue').textContent=Math.round(zoom*100)+'%'}
function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}
function textAt(p){for(let i=texts.length-1;i>=0;i--){const t=texts[i];ctx.font=`${t.size}px ${t.font}`;const width=ctx.measureText(t.text).width;const a=-(t.rotation||0)*Math.PI/180,dx=p.x-t.x,dy=p.y-t.y,lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a);if(lx>=-width/2-12&&lx<=width/2+12&&ly>=-t.size/2-12&&ly<=t.size/2+12)return i}return -1}
function syncTextControls(){const t=texts[selectedText];$('textX').disabled=!t;$('textY').disabled=!t;$('textSizeRange').disabled=!t;$('textRotationRange').disabled=!t;$('deleteText').disabled=!t;if(t){t.rotation=t.rotation||0;$('textX').value=Math.round(t.x/canvas.width*1000);$('textY').value=Math.round(t.y/canvas.height*1000);$('textSizeRange').value=t.size;$('textRotationRange').value=t.rotation;$('textXOut').textContent=Math.round(t.x)+' px';$('textYOut').textContent=Math.round(t.y)+' px';$('textSizeOut').textContent=t.size+' px';$('textRotationOut').textContent=t.rotation+'°'}else{$('textXOut').textContent='—';$('textYOut').textContent='—';$('textSizeOut').textContent='—';$('textRotationOut').textContent='—'}}
function cropButtonsSync(){
 const ready=!!(cropMode&&cropRect&&cropRect.w>=4&&cropRect.h>=4);
 $('cropApply').disabled=!ready;
 $('cropApplySide').disabled=!ready;
 $('cropCancel').disabled=!cropMode;
 $('cropCancelSide').disabled=!cropMode;
 $('cropStart').textContent=cropMode?'Обрезка активна':'Начать обрезку';
}
function centeredCropRect(){
 if(!image)return null;
 let w=canvas.width*.78,h=canvas.height*.78;
 if(cropRatio){const [rw,rh]=cropRatio.split(':').map(Number);const ratio=rw/rh;
   if(w/h>ratio)w=h*ratio;else h=w/ratio;
 }
 return {x:(canvas.width-w)/2,y:(canvas.height-h)/2,w,h};
}
function setCropMode(on){
 if(on&&!requireImage())return;
 cropMode=on;cropAnchor=null;cropDragMode=null;
 cropRect=on?centeredCropRect():null;
 $('cropActions').hidden=!on;
 $('canvasArea').classList.toggle('crop-mode',on);
 cropButtonsSync();
 $('cropHint').textContent=on?'Перетащите рамку на фотографии. Потяните за угол, чтобы изменить её размер.':'Выберите соотношение сторон, нажмите «Начать обрезку», выделите область на фотографии и примените результат.';
 status(on?'Настройте рамку обрезки на фотографии':'Режим обрезки выключен');
 draw();
}
function setCropRatio(value){
 cropRatio=value==='free'?null:value;
 document.querySelectorAll('.ratio-btn').forEach(b=>b.classList.toggle('active',b.dataset.ratio===value));
 if(cropMode&&cropRect){
  const cx=cropRect.x+cropRect.w/2,cy=cropRect.y+cropRect.h/2;
  let w=cropRect.w,h=cropRect.h;
  if(cropRatio){
   const [rw,rh]=cropRatio.split(':').map(Number),ratio=rw/rh;
   if(w/h>ratio)w=h*ratio;else h=w/ratio;
  }
  const maxW=Math.min(cx,canvas.width-cx)*2,maxH=Math.min(cy,canvas.height-cy)*2;
  if(w>maxW){w=maxW;if(cropRatio)h=w/(Number(cropRatio.split(':')[0])/Number(cropRatio.split(':')[1]))}
  if(h>maxH){h=maxH;if(cropRatio)w=h*(Number(cropRatio.split(':')[0])/Number(cropRatio.split(':')[1]))}
  cropRect=clampCropRect({x:cx-w/2,y:cy-h/2,w,h});
  cropButtonsSync();draw();
 }else if(cropMode){cropRect=centeredCropRect();cropButtonsSync();draw()}
}
let cropDragMode=null,cropStartRect=null;
function clampCropRect(r){
 r.x=Math.max(0,Math.min(canvas.width-1,r.x));r.y=Math.max(0,Math.min(canvas.height-1,r.y));
 r.w=Math.max(1,Math.min(canvas.width-r.x,r.w));r.h=Math.max(1,Math.min(canvas.height-r.y,r.h));
 return r;
}
function beginCropPointer(p){
 if(!cropRect){cropAnchor=p;cropDragMode='draw';return}
 const nearCorner=Math.abs(p.x-(cropRect.x+cropRect.w))<24/zoom&&Math.abs(p.y-(cropRect.y+cropRect.h))<24/zoom;
 const inside=p.x>=cropRect.x&&p.x<=cropRect.x+cropRect.w&&p.y>=cropRect.y&&p.y<=cropRect.y+cropRect.h;
 if(nearCorner){cropDragMode='resize';cropAnchor=p;cropStartRect={...cropRect}}
 else if(inside){cropDragMode='move';cropAnchor=p;cropStartRect={...cropRect}}
 else {cropDragMode='draw';cropAnchor=p;cropRect={x:p.x,y:p.y,w:0,h:0}}
}
function updateCropPointer(p){
 if(!cropAnchor)return;
 if(cropDragMode==='move'&&cropStartRect){
  const dx=p.x-cropAnchor.x,dy=p.y-cropAnchor.y;
  cropRect=clampCropRect({...cropStartRect,x:Math.max(0,Math.min(canvas.width-cropStartRect.w,cropStartRect.x+dx)),y:Math.max(0,Math.min(canvas.height-cropStartRect.h,cropStartRect.y+dy))});
 }else if(cropDragMode==='resize'&&cropStartRect){
  let w=Math.max(1,p.x-cropStartRect.x),h=Math.max(1,p.y-cropStartRect.y);
  if(cropRatio){const [rw,rh]=cropRatio.split(':').map(Number);const ratio=rw/rh;if(w/h>ratio)w=h*ratio;else h=w/ratio}
  const maxW=canvas.width-cropStartRect.x,maxH=canvas.height-cropStartRect.y;
  if(w>maxW){w=maxW;if(cropRatio)h=w/(Number(cropRatio.split(':')[0])/Number(cropRatio.split(':')[1]))}
  if(h>maxH){h=maxH;if(cropRatio)w=h*(Number(cropRatio.split(':')[0])/Number(cropRatio.split(':')[1]))}
  cropRect={x:cropStartRect.x,y:cropStartRect.y,w,h};
 }else{
  const dx=p.x-cropAnchor.x,dy=p.y-cropAnchor.y;
  let w=Math.abs(dx),h=Math.abs(dy);
  if(cropRatio){const [rw,rh]=cropRatio.split(':').map(Number),ratio=rw/rh;if(w>=h*ratio)h=w/ratio;else w=h*ratio}
  const x=dx<0?cropAnchor.x-w:cropAnchor.x,y=dy<0?cropAnchor.y-h:cropAnchor.y;
  cropRect=clampCropRect({x,y,w,h});
 }
 cropButtonsSync();draw();
}
function applyCrop(){
 if(!requireImage()||!cropMode||!cropRect||cropRect.w<4||cropRect.h<4)return;
 const x=Math.max(0,Math.floor(cropRect.x)),y=Math.max(0,Math.floor(cropRect.y));
 const w=Math.max(1,Math.min(canvas.width-x,Math.round(cropRect.w)));
 const h=Math.max(1,Math.min(canvas.height-y,Math.round(cropRect.h)));
 if(w<4||h<4){status('Область обрезки слишком маленькая');return}
 saveHistory();
 // Render the actual edited photo without the crop mask/grid. The previous version
 // captured the transparent hole left by clearRect() in the crop overlay.
 const wasCropMode=cropMode,wasCompare=showingOriginal;
 cropMode=false;showingOriginal=false;
 draw();
 const cropped=document.createElement('canvas');cropped.width=w;cropped.height=h;
 const cropCtx=cropped.getContext('2d',{alpha:false});
 cropCtx.drawImage(canvas,x,y,w,h,0,0,w,h);
 cropMode=wasCropMode;showingOriginal=wasCompare;
 const result=new Image();
 result.onload=()=>{
  image=result;
  canvas.width=w;canvas.height=h;
  texts=[];selectedText=-1;
  rotation=0;flipX=flipY=1;
  adjustments=defaults();activeFilter='none';intensity=100;showingOriginal=false;
  syncPhotoRotation();
  $('compareBtn').textContent='Показать оригинал';
  $('imageInfo').textContent=`${w} × ${h} px`;
  syncControls();
  setCropMode(false);
  draw();fitCanvas();
  status('Обрезка применена');
 };
 result.onerror=()=>{cropMode=wasCropMode;showingOriginal=wasCompare;draw();status('Не удалось применить обрезку')};
 result.src=cropped.toDataURL('image/png');
}
function renderFilterList(){
 $('filterCategories').innerHTML=categories.map(c=>`<button class="category ${c===category?'active':''}" data-category="${c}">${c}</button>`).join('');
 $('filterCategories').querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{category=b.dataset.category;renderFilterList()}));
 const query=$('filterSearch').value.trim().toLowerCase();
 const list=filters.filter(f=>(category==='Все'||f[2]===category)&&f[1].toLowerCase().includes(query)&&(!favoritesOnly||favorites.has(f[0])));
 $('filterGrid').innerHTML=list.map(f=>`<div class="filter-card ${activeFilter===f[0]?'active':''}" data-filter="${f[0]}"><button class="favorite" data-favorite="${f[0]}" aria-label="Добавить в избранное">${favorites.has(f[0])?'♥':'♡'}</button><span class="filter-preview" style="filter:${f[3]||'none'}"></span><span>${f[1]}</span></div>`).join('')||'<p class="note">Фильтры не найдены.</p>';
 $('filterGrid').querySelectorAll('[data-filter]').forEach(card=>card.addEventListener('click',e=>{if(e.target.closest('[data-favorite]'))return;if(!image){status('Сначала загрузите фотографию');return}saveHistory();activeFilter=card.dataset.filter;draw();renderFilterList();status('Фильтр применён')}));
 $('filterGrid').querySelectorAll('[data-favorite]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();const id=b.dataset.favorite;favorites.has(id)?favorites.delete(id):favorites.add(id);renderFilterList()}));
}
function activatePanel(name){document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('active',b.dataset.panel===name));document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+name));$('panelTitle').textContent={adjust:'Цветокоррекция',transform:'Трансформация',filters:'Фильтры и эффекты',text:'Работа с текстом'}[name]||'Настройки'}
function requireImage(){if(!image){status('Сначала загрузите фотографию');return false}return true}
function rasterizeTransform(w,h,drawFn){const temp=document.createElement('canvas');temp.width=w;temp.height=h;drawFn(temp.getContext('2d'),temp);const im=new Image();im.onload=()=>{image=im;original=im;canvas.width=w;canvas.height=h;rotation=0;flipX=flipY=1;draw();$('imageInfo').textContent=`${w} × ${h} px`;fitCanvas()};im.src=temp.toDataURL('image/png')}
function bind(id,event,fn){$(id).addEventListener(event,fn)}
bind('openBtn','click',()=>$('fileInput').click());bind('emptyOpen','click',()=>$('fileInput').click());bind('fileInput','change',e=>loadFile(e.target.files[0]));
document.querySelectorAll('.tool').forEach(b=>b.addEventListener('click',()=>activatePanel(b.dataset.panel)));
Object.keys(adjustments).forEach(k=>{bind(k,'input',()=>{adjustments[k]=Number($(k).value);$(k+'Out').textContent=k==='saturation'?adjustments[k]+'%':adjustments[k];draw()});bind(k,'change',saveHistory)});
bind('resetAdjust','click',()=>{if(!requireImage())return;saveHistory();adjustments=defaults();syncControls();draw();status('Коррекция сброшена')});
bind('rotateLeft','click',()=>{if(!requireImage())return;saveHistory();rotation-=90;updateRotatedCanvasBounds();syncPhotoRotation();draw();fitCanvas()});
bind('rotateRight','click',()=>{if(!requireImage())return;saveHistory();rotation+=90;updateRotatedCanvasBounds();syncPhotoRotation();draw();fitCanvas()});
bind('flipH','click',()=>{if(!requireImage())return;saveHistory();flipX*=-1;draw()});
bind('flipV','click',()=>{if(!requireImage())return;saveHistory();flipY*=-1;draw()});
bind('photoRotation','pointerdown',()=>{if(image)saveHistory()});bind('photoRotation','keydown',e=>{if(image&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))saveHistory()});
bind('photoRotation','input',()=>{if(!requireImage())return;rotation=Number($('photoRotation').value);updateRotatedCanvasBounds();syncPhotoRotation();draw();fitCanvas()});
bind('resetPhotoRotation','click',()=>{if(!requireImage())return;saveHistory();rotation=0;updateRotatedCanvasBounds();syncPhotoRotation();draw();fitCanvas()});
bind('cropStart','click',()=>setCropMode(!cropMode));bind('cropCancel','click',()=>setCropMode(false));bind('cropCancelSide','click',()=>setCropMode(false));bind('cropApply','click',applyCrop);bind('cropApplySide','click',applyCrop);document.querySelectorAll('.ratio-btn').forEach(b=>b.addEventListener('click',()=>setCropRatio(b.dataset.ratio)));
bind('resizeBtn','click',()=>{if(!requireImage())return;let w=Number($('widthInput').value),h=Number($('heightInput').value);if(!w||!h||w<1||h<1||w>12000||h>12000){alert('Введите ширину и высоту от 1 до 12000 px');return}if($('lockRatio').checked)h=Math.round(w*image.naturalHeight/image.naturalWidth);saveHistory();const temp=document.createElement('canvas');temp.width=w;temp.height=h;temp.getContext('2d').drawImage(image,0,0,w,h);const im=new Image();im.onload=()=>{image=im;original=im;canvas.width=w;canvas.height=h;$('heightInput').value=h;$('imageInfo').textContent=`${w} × ${h} px`;draw();fitCanvas();status('Размер изменён')};im.src=temp.toDataURL('image/png')});
bind('filterSearch','input',renderFilterList);bind('showFavorites','click',()=>{favoritesOnly=!favoritesOnly;$('showFavorites').classList.toggle('primary',favoritesOnly);renderFilterList()});
bind('filterIntensity','input',()=>{intensity=Number($('filterIntensity').value);$('filterIntensityOut').textContent=intensity+'%';draw()});bind('filterIntensity','change',saveHistory);
bind('clearFilter','click',()=>{if(!requireImage())return;saveHistory();activeFilter='none';intensity=100;syncControls();draw();renderFilterList()});
bind('addText','click',()=>{if(!requireImage())return;const value=$('textValue').value.trim();if(!value){alert('Введите текст');return}saveHistory();texts.push({text:value,size:Math.max(8,Number($('textSize').value)||48),color:$('textColor').value,font:$('textFont').value,x:canvas.width/2,y:canvas.height/2,rotation:0});selectedText=texts.length-1;syncTextControls();draw();status('Текст добавлен')});
bind('deleteText','click',()=>{if(selectedText<0)return;saveHistory();texts.splice(selectedText,1);selectedText=-1;syncTextControls();draw()});
bind('textSize','change',()=>{if(selectedText<0)return;saveHistory();texts[selectedText].size=Math.max(8,Math.min(200,Number($('textSize').value)||48));syncTextControls();draw()});
bind('textX','input',()=>{if(selectedText<0)return;texts[selectedText].x=Number($('textX').value)/1000*canvas.width;syncTextControls();draw()});bind('textY','input',()=>{if(selectedText<0)return;texts[selectedText].y=Number($('textY').value)/1000*canvas.height;syncTextControls();draw()});bind('textX','change',saveHistory);bind('textY','change',saveHistory);bind('textSizeRange','input',()=>{if(selectedText<0)return;texts[selectedText].size=Number($('textSizeRange').value);syncTextControls();draw()});bind('textSizeRange','change',saveHistory);bind('textRotationRange','input',()=>{if(selectedText<0)return;texts[selectedText].rotation=Number($('textRotationRange').value);syncTextControls();draw()});bind('textRotationRange','change',saveHistory);
let dragging=false;
canvas.addEventListener('pointerdown',e=>{if(!image||showingOriginal)return;const p=point(e);if(cropMode){beginCropPointer(p);canvas.setPointerCapture(e.pointerId);cropButtonsSync();draw();return}const index=textAt(p);selectedText=index;syncTextControls();draw();if(index>=0){saveHistory();dragging=true;canvas.setPointerCapture(e.pointerId)}});
canvas.addEventListener('pointermove',e=>{const p=point(e);if(cropMode&&cropAnchor){updateCropPointer(p)}else if(dragging&&selectedText>=0){texts[selectedText].x=p.x;texts[selectedText].y=p.y;syncTextControls();draw()}});
canvas.addEventListener('pointerup',()=>{cropAnchor=null;cropDragMode=null;cropStartRect=null;dragging=false});canvas.addEventListener('pointercancel',()=>{cropAnchor=null;cropDragMode=null;cropStartRect=null;dragging=false});
bind('compareBtn','click',()=>{if(!requireImage())return;if(!showingOriginal){compareCanvasSize={w:canvas.width,h:canvas.height};showingOriginal=true;canvas.width=original.naturalWidth||original.width;canvas.height=original.naturalHeight||original.height;}else{showingOriginal=false;if(compareCanvasSize){canvas.width=compareCanvasSize.w;canvas.height=compareCanvasSize.h;}compareCanvasSize=null;}$('compareBtn').textContent=showingOriginal?'Показать результат':'Показать оригинал';draw();fitCanvas();status(showingOriginal?'Показан оригинал':'Показан результат')});
bind('undoBtn','click',()=>{if(!history.length)return;redoStack.push(cloneState());restore(history.pop());status('Действие отменено')});
bind('redoBtn','click',()=>{if(!redoStack.length)return;history.push(cloneState());restore(redoStack.pop());status('Действие повторено')});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click()}});
bind('zoomIn','click',()=>{if(!image)return;zoom=Math.min(zoom*1.2,4);applyZoom()});bind('zoomOut','click',()=>{if(!image)return;zoom=Math.max(zoom/1.2,.1);applyZoom()});bind('fitBtn','click',fitCanvas);
bind('exportBtn','click',()=>{if(!requireImage())return;const format=prompt('Формат экспорта: png, jpg или webp','png');if(!format)return;const f=format.toLowerCase();if(!['png','jpg','jpeg','webp'].includes(f)){alert('Выберите PNG, JPG или WebP');return}const prev=showingOriginal;showingOriginal=false;draw();const mime=f==='jpg'||f==='jpeg'?'image/jpeg':'image/'+f;const a=document.createElement('a');a.download='lumora-export.'+(f==='jpeg'?'jpg':f);a.href=canvas.toDataURL(mime,.92);a.click();showingOriginal=prev;draw();status('Экспорт завершён')});
bind('resetAll','click',()=>{if(!requireImage()||!confirm('Сбросить все изменения?'))return;saveHistory();rotation=0;flipX=flipY=1;adjustments=defaults();activeFilter='none';intensity=100;texts=[];selectedText=-1;showingOriginal=false;syncControls();$('compareBtn').textContent='Показать оригинал';draw();renderFilterList();status('Проект сброшен')});
renderFilterList();syncControls();updateHistoryButtons();
})();