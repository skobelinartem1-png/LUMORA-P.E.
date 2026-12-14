const $ = id => document.getElementById(id);
const canvas=$('canvas'), ctx=canvas.getContext('2d');
let image=null, original=null, rotation=0, flipX=1, flipY=1, zoom=1, filter='none';
let adjustments={brightness:0,contrast:0,saturation:100,temperature:0,blur:0};
let texts=[], selectedText=-1, dragging=false, history=[], future=[], comparing=false;
const sliders=['brightness','contrast','saturation','temperature','blur'];
function setStatus(s){$('statusText').textContent=s}
function snapshot(){if(!image)return;history.push(JSON.stringify({adjustments,rotation,flipX,flipY,filter,texts}));if(history.length>40)history.shift();future=[];updateHistoryButtons()}
function restoreState(s){const x=JSON.parse(s);adjustments=x.adjustments;rotation=x.rotation;flipX=x.flipX;flipY=x.flipY;filter=x.filter;texts=x.texts;sliders.forEach(k=>$(k).value=adjustments[k]);updateOutputs();render()}
function updateHistoryButtons(){$('undoBtn').disabled=!history.length;$('redoBtn').disabled=!future.length}
function updateOutputs(){sliders.forEach(k=>$(k+'Out').textContent=k==='saturation'?adjustments[k]+'%':adjustments[k])}
function loadImage(file){if(!file)return;const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{image=img;original=img;canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;rotation=0;flipX=flipY=1;texts=[];adjustments={brightness:0,contrast:0,saturation:100,temperature:0,blur:0};filter='none';sliders.forEach(k=>$(k).value=adjustments[k]);updateOutputs();history=[];future=[];render();canvas.hidden=false;$('emptyState').hidden=true;$('imageName').textContent=file.name;$('imageInfo').textContent=`${img.naturalWidth} × ${img.naturalHeight} px`;$('widthInput').value=img.naturalWidth;$('heightInput').value=img.naturalHeight;setStatus('Изображение загружено');updateHistoryButtons();fitCanvas();URL.revokeObjectURL(url)};img.src=url}
function render(){if(!image)return;let w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(flipX,flipY);ctx.rotate(rotation*Math.PI/180);
let brightness=adjustments.brightness,contrast=adjustments.contrast,sat=adjustments.saturation;
let f=filter==='mono'?'grayscale(1)':filter==='warm'?'sepia(.35) saturate(1.2)':filter==='cool'?'hue-rotate(18deg) saturate(.9)':filter==='vintage'?'sepia(.55) contrast(.9)':filter==='cinema'?'contrast(1.25) saturate(.8)':'';
ctx.filter=`brightness(${100+brightness}%) contrast(${100+contrast}%) saturate(${sat}%) blur(${adjustments.blur}px) ${f}`;
if(Math.abs(rotation)%180===90){ctx.drawImage(image,-h/2,-w/2,h,w)}else{ctx.drawImage(image,-w/2,-h/2,w,h)}ctx.filter='none';
if(adjustments.temperature!==0){ctx.globalAlpha=Math.abs(adjustments.temperature)/220;ctx.fillStyle=adjustments.temperature>0?'#ff8b38':'#4b9dff';ctx.fillRect(-w/2,-h/2,w,h);ctx.globalAlpha=1}
ctx.restore();
texts.forEach((t,i)=>{ctx.save();ctx.font=`${t.size}px ${t.font}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=t.color;ctx.shadowColor='#0009';ctx.shadowBlur=4;ctx.fillText(t.text,t.x,t.y);if(i===selectedText){let m=ctx.measureText(t.text);ctx.strokeStyle='#9b83ff';ctx.setLineDash([6,4]);ctx.strokeRect(t.x-m.width/2-8,t.y-t.size/2-7,m.width+16,t.size+14)}ctx.restore()})}
function fitCanvas(){if(!image)return;const area=$('canvasArea');zoom=Math.min((area.clientWidth-60)/canvas.width,(area.clientHeight-60)/canvas.height,1);applyZoom()}
function applyZoom(){if(!image)return;canvas.style.width=(canvas.width*zoom)+'px';canvas.style.height=(canvas.height*zoom)+'px';$('zoomValue').textContent=Math.round(zoom*100)+'%'}
function openPicker(){$('fileInput').click()}
$('openBtn').onclick=$('emptyOpen').onclick=openPicker;$('fileInput').onchange=e=>loadImage(e.target.files[0]);
sliders.forEach(k=>$(k).addEventListener('input',()=>{adjustments[k]=Number($(k).value);updateOutputs();render();setStatus('Изменения не сохранены')}));
sliders.forEach(k=>$(k).addEventListener('change',snapshot));
$('resetAdjust').onclick=()=>{snapshot();adjustments={brightness:0,contrast:0,saturation:100,temperature:0,blur:0};sliders.forEach(k=>$(k).value=adjustments[k]);updateOutputs();render()};
function transform(fn){if(!image)return;snapshot();fn();render()}
$('rotateLeft').onclick=()=>transform(()=>rotation=(rotation-90+360)%360);$('rotateRight').onclick=()=>transform(()=>rotation=(rotation+90)%360);
$('flipH').onclick=()=>transform(()=>flipX*=-1);$('flipV').onclick=()=>transform(()=>flipY*=-1);
$('resizeBtn').onclick=()=>{if(!image)return;let w=Number($('widthInput').value),h=Number($('heightInput').value);if(!w||!h||w<1||h<1)return alert('Укажите корректные размеры');snapshot();let ratio=canvas.width/canvas.height;if($('lockRatio').checked)h=Math.round(w/ratio);const temp=document.createElement('canvas');temp.width=w;temp.height=h;temp.getContext('2d').drawImage(canvas,0,0,w,h);canvas.width=w;canvas.height=h;image=new Image();image.onload=()=>{render();$('imageInfo').textContent=`${w} × ${h} px`;fitCanvas()};image.src=temp.toDataURL();$('heightInput').value=h};
document.querySelectorAll('.filter-card').forEach(b=>b.onclick=()=>{snapshot();filter=b.dataset.filter;render();setStatus('Фильтр применён')});
$('addText').onclick=()=>{if(!image)return alert('Сначала загрузите изображение');let text=$('textValue').value.trim();if(!text)return; snapshot();texts.push({text,size:Number($('textSize').value)||48,color:$('textColor').value,font:$('textFont').value,x:canvas.width/2,y:canvas.height/2});selectedText=texts.length-1;render();setStatus('Текст добавлен — перетащите его мышью')};
function canvasPos(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}
canvas.addEventListener('pointerdown',e=>{if(!image||!texts.length)return;const p=canvasPos(e);let found=-1;for(let i=texts.length-1;i>=0;i--){let t=texts[i];ctx.font=`${t.size}px ${t.font}`;let width=ctx.measureText(t.text).width;if(p.x>=t.x-width/2-12&&p.x<=t.x+width/2+12&&p.y>=t.y-t.size/2-12&&p.y<=t.y+t.size/2+12){found=i;break}}if(found>=0){snapshot();selectedText=found;dragging=true;canvas.setPointerCapture(e.pointerId);render()}});
canvas.addEventListener('pointermove',e=>{if(!dragging)return;let p=canvasPos(e);texts[selectedText].x=p.x;texts[selectedText].y=p.y;render()});
canvas.addEventListener('pointerup',()=>{dragging=false});
$('undoBtn').onclick=()=>{if(!history.length)return;future.push(JSON.stringify({adjustments,rotation,flipX,flipY,filter,texts}));restoreState(history.pop());setStatus('Действие отменено');updateHistoryButtons()};
$('redoBtn').onclick=()=>{if(!future.length)return;history.push(JSON.stringify({adjustments,rotation,flipX,flipY,filter,texts}));restoreState(future.pop());setStatus('Действие повторено');updateHistoryButtons()};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?$('redoBtn').click():$('undoBtn').click()}});
$('zoomIn').onclick=()=>{zoom=Math.min(zoom*1.2,4);applyZoom()};$('zoomOut').onclick=()=>{zoom=Math.max(zoom/1.2,.1);applyZoom()};$('fitBtn').onclick=fitCanvas;
$('compareBtn').onmousedown=()=>{if(!image)return;comparing=true;renderOriginal()};$('compareBtn').onmouseup=$('compareBtn').onmouseleave=()=>{if(comparing){comparing=false;render()}};
function renderOriginal(){if(!image)return;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(original,0,0,canvas.width,canvas.height)}
$('exportBtn').onclick=()=>{if(!image)return alert('Сначала загрузите изображение');const format=prompt('Формат экспорта: png, jpg или webp','png');if(!format)return;const f=format.toLowerCase();if(!['png','jpg','jpeg','webp'].includes(f))return alert('Неподдерживаемый формат');const mime=f==='jpg'||f==='jpeg'?'image/jpeg':`image/${f}`;const link=document.createElement('a');link.download=`lumora-export.${f==='jpg'?'jpg':f}`;link.href=canvas.toDataURL(mime,.92);link.click();setStatus('Изображение экспортировано')};
$('resetAll').onclick=()=>{if(!image)return; if(!confirm('Сбросить все изменения проекта?'))return;rotation=0;flipX=flipY=1;filter='none';texts=[];selectedText=-1;adjustments={brightness:0,contrast:0,saturation:100,temperature:0,blur:0};sliders.forEach(k=>$(k).value=adjustments[k]);updateOutputs();history=[];future=[];render();updateHistoryButtons()};
document.querySelectorAll('.tool').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tool').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.querySelectorAll('.panel').forEach(x=>x.classList.remove('active'));$('panel-'+b.dataset.panel).classList.add('active');$('panelTitle').textContent={adjust:'Цветокоррекция',transform:'Трансформация',filters:'Фильтры и эффекты',text:'Работа с текстом'}[b.dataset.panel]});
updateHistoryButtons();