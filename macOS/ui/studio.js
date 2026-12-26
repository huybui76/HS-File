'use strict';
(()=>{
const paths={folder:'M2 5h8l2 3h10v12H2z',convert:'M3 7h18l-4-4M21 17H3l4 4',play:'M5 3v18l15-9z',slides:'M2 4h20v16H2z M3 17l6-6 4 4 3-3 6 6 M16 8h1',prev:'M5 4v16M20 4L7 12l13 8z',next:'M19 4v16M4 4l13 8-13 8z',pause:'M8 5v14M16 5v14',sound:'M2 9h4l6-5v16l-6-5H2zM16 8q4 4 0 8M19 5q7 7 0 14',loop:'M4 13V9Q4 5 9 5h10l-3-3M20 11v4q0 4-5 4H5l3 3'};
const ic=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const api=(op,o={})=>native('studio',{a:{op,...o}}),one=s=>document.querySelector(s),by=id=>document.getElementById(id);
const nav=document.createElement('div'),root=document.createElement('div');nav.id='hsnav';root.id='studio';root.hidden=true;
document.querySelector('header .brand').after(nav);document.body.append(root);
const btn=(id,title,cl='',n='')=>`<button data-act="${id}" data-n="${n}" class="${cl}">${title}</button>`;
const modes=['Thư viện','Chuyển đổi','Phát & trình chiếu'];
nav.innerHTML=modes.map((m,i)=>btn('tab',ic(['folder','convert','play','slides'][i])+m,i?'':'on',i)).join('');
const pick=(k,values,v)=>`<select data-key="${k}" aria-label="${k}">${values.map(x=>{let [a,b]=Array.isArray(x)?x:[x,x];return `<option value="${esc(a)}" ${String(v)===String(a)?'selected':''}>${esc(b)}</option>`}).join('')}</select>`;
const field=(k,v,min=0,max=8192,step=1)=>`<input class="wide" type="number" data-key="${k}" aria-label="${k}" value="${v}" min="${min}" max="${max}" step="${step}">`;
const ck=(k,t,v)=>`<label class="check"><input type="checkbox" data-key="${k}" ${v?'checked':''}>${t}</label>`;
const label=(t,v)=>`<label class="label">${t}${v}</label>`;
const seg=(k,list,v,cl='segments')=>`<div class="${cl}">${list.map(x=>btn(k,x,x===v?'hot':'',x)).join('')}</div>`;
const time=t=>[Math.floor((t||0)/3600),Math.floor((t||0)/60)%60,Math.floor(t||0)%60].map(x=>String(x).padStart(2,'0')).join(':');
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const pad=n=>String(n).padStart(2,'0');
let mode=0,sub=1,msg='Sẵn sàng',tabError=false,deviceList=[],music=[],docs=[],videos=[],audioIndex=0,docIndex=0,videoIndex=0,page=0,remote=false,session=null,status={},batch={},exporting=false,loading=0,serial=0,activePreview,inspectingProgram=false,pending=false,previewVersion=0;
let pref={captureFade:.5,captureMode:'fade',slideMode:'fade',slideFade:0.5,autoMedia:true,route:'Syphon',name:'HS File',w:1920,h:1080,fps:30,fit:'Fit',zoom:1,x:0,y:0,angle:0,uid:'',pair:0,delay:0,fade:0,volume:.65,speed:1,loop:false,next:false,format:'wav',quality:'original',hz:0,keep_cover:true,keep_metadata:true,keep_structure:true,on_conflict:'rename',trim:false,lufs:false,reveal_when_done:false,out_dir:'',directory:'',docMode:'pages',edge:1920,dpi:150,dw:1920,dh:1080,fmt:'PNG',allDocs:false,slideAuto:false,interval:8,scroll:false,engine:'HS Player',window:0,port:7010};
try{Object.assign(pref,JSON.parse(localStorage.getItem('studio5')||'{}'))}catch{}
// Earlier versions saved the implicit 'source' setting with unrelated preferences.
if(!pref.transition57){
 if(pref.slideMode==='source'){pref.slideMode='fade';pref.slideFade=.5}
 pref.transition57=true
}
pref.fadeTime??=pref.fade||1;
pref.outputFPS=[24,25,30,50,60].includes(pref.outputFPS)?pref.outputFPS:0;
pref.window=0;
const savePrefs=()=>localStorage.setItem('studio5',JSON.stringify(pref));
const source=()=>mode===2?videos[videoIndex]:mode===1?music[audioIndex]:currentDoc();
const webVideo=document.createElement('video');let preview=webVideo;preview.playsInline=true;preview.preload='auto';preview.volume=.25;preview.muted=true;preview.loop=pref.loop;
const fail=e=>notify(String(e?.message||e),true);
function notify(m,bad=false){msg=m;tabError=bad;if(by('studioMessage')){by('studioMessage').textContent=m;by('studioMessage').className=bad?'warn stretch':'stretch'}}
function tab(n,inspect=false){
 if(n!==2)camView=false;
 if(n!==mode){preview.pause();closePV();inspectingProgram=false;previewVersion++;activePreview=null}
 if(inspect)inspectingProgram=true;
 if(n>=2){playMode=n;if(mode<2&&pref.route==='Màn hình')scanDisplays().catch(fail)}
 mode=n;document.body.classList.toggle('showing',n>=2);document.body.classList.toggle('hs',!!n);root.hidden=!n;
 [...nav.children].forEach((b,i)=>b.classList.toggle('on',i===Math.min(n,2)));
 if(n){if(typeof closePanel==='function')closePanel();draw()}
}
const addShow=document.createElement('button');addShow.id='addShow';addShow.textContent='＋ Thêm tệp';
nav.after(addShow);addShow.onclick=()=>action('add').catch(fail);
nav.onclick=e=>{const b=e.target.closest('button');if(b)tab(+b.dataset.n===2?playMode:+b.dataset.n)};
const plus=()=>btn('add','＋ Thêm file');
const empty=(i,t)=>`<div class="empty">${ic(i)}<h3>${t}</h3><br>${plus()}</div>`;
const title=(t,action='')=>`<div class="spread"><h2 class="ell">${esc(t)}</h2>${action}</div>`;
const volumeLabel=pg=>pg?'Âm lượng Program':'Âm lượng Preview';
const programMonitorRate=()=>[0,10,30].includes(pref.monitorRate)?pref.monitorRate:10;
const volumeIcon=muted=>ic('sound')+(muted?' ×':'');
function volumeSlider(pg, id='vol'){
 const level=pg?pref.volume:webVideo.volume;
 const label=volumeLabel(pg);
 const percent=Math.round(level*100)+'%';
 return `<span class="volumeControl"><input aria-label="${label}" aria-valuetext="${percent}" title="${label}" type="range" id="${id}" data-reset-value="${pg ? .65 : .25}" min="0" max="1" step=".01" value="${level}"><span class="volumePercent" id="${id}Percent" aria-hidden="true">${percent}</span></span>`
}
const transport=(pg=false)=>`<div class="time"><div id="film" class="film" ${mode===1?'hidden':''}></div><canvas class="wave" id="wave" width="1100" height="110"></canvas><div id="trimMask" hidden aria-hidden="true"></div><div id="needle" class="needle"></div><input id="scrub" type="range" aria-label="Tua" min="0" max="1" step=".00001" value="0"></div>
<div class="transport">${btn('prev',ic('prev'),'flat')}${btn('back','−5s','flat')}<button class="round" id="playButton" data-act="toggle">▶</button>${btn('forward','+5s','flat')}${btn('next',ic('next'),'flat')}<button data-act="loop" class="${pref.loop?'hot':'flat'}" title="Lặp clip · Áp dụng cho Preview và Program" aria-label="Lặp clip" aria-pressed="${!!pref.loop}">${ic('loop')}</button>
${pick('speed',[.25,.5,.75,1,1.25,1.5,2,3,4].map(x=>[x,x.toFixed(2)+'×']),pref.speed)}<button data-act="mute" class="flat" aria-label="${volumeLabel(pg)} · Tắt/bật tiếng" aria-pressed="${pg?!pref.volume:webVideo.muted}">${volumeIcon(pg?!pref.volume:webVideo.muted)}</button>${volumeSlider(pg)}</div>`;
const meter=()=>['L','R'].map(k=>`<div class="flex"><small>${k}</small><div class="meter"><i id="meter${k}"></i></div></div>`).join('');
let deviceRequest=0;
async function reloadDevices(manual=false){
 const key=++deviceRequest;
 const r=await api('devices');if(key!==deviceRequest)return;
 deviceList=r.devices;
 const current=deviceList.find(d=>d.uid===pref.uid);
 const select=root.querySelector('[data-key=uid]');
 if(select){
  const items=[['','Mặc định hệ thống'],...deviceList.map(d=>[d.uid,d.name])];
  if(pref.uid&&!current)items.push([pref.uid,'Thiết bị đã ngắt']);
  select.replaceChildren(...items.map(([value,name])=>new Option(name,value,false,value===pref.uid)));
  const pair=root.querySelector('[data-key=pair]');
  const count=Math.max(1,Math.floor((current?.channels||2)/2));
  if(current&&pref.pair>=count*2)pref.pair=0;
  if(pair)pair.replaceChildren(...Array.from({length:count},(_,i)=>new Option('Out '+(i*2+1)+'–'+(i*2+2),i*2,false,pref.pair===i*2)));
 }
 if(manual)notify('Đã tải lại · '+deviceList.length+' đầu ra'+(pref.uid&&!current?' · Thiết bị đã chọn đang ngắt kết nối':''),!!pref.uid&&!current)
}
const transforms=[
 ['x','Ngang','px',-8192,8192,1,0],['y','Dọc','px',-8192,8192,1,0],
 ['zoom','Zoom chung','%',1,450,1,100],['zoomX','Zoom ngang','%',1,450,1,100],
 ['zoomY','Zoom dọc','%',1,450,1,100],['angle','Xoay','°',-360,360,1,0]
];
const isZoom=key=>key.startsWith('zoom');
const transformSpec=key=>transforms.find(row=>row[0]===key);
function transformValue(key,value){
 const [,, ,min,max,step,initial]=transformSpec(key);
 const scale=isZoom(key)?100:1;
 const n=typeof value==='number'&&Number.isFinite(value)?value*scale:initial;
 return +clamp(Math.round(n/step)*step,min,max).toFixed(1)/scale
}
for(const [key] of transforms)pref[key]=transformValue(key,pref[key]);
function shownValue(key,value){return +(value*(isZoom(key)?100:1)).toFixed(1)}
function arrowField(scope,key,label,value,min,max,step,unit=''){
 return `<div class="imageNumber" data-image-number="${scope}-${key}">
 <input type="number" aria-label="${label}" data-image-field="${scope}" data-n="${key}" min="${min}" max="${max}" step="${step}" value="${value}">
 <span class="imageArrows">
 <button type="button" data-act="imageStep" data-n="${scope}/${key}/1" aria-label="Tăng ${label}" title="Tăng ${label}" ${value>=max?'disabled':''}>▴</button>
 <button type="button" data-act="imageStep" data-n="${scope}/${key}/-1" aria-label="Giảm ${label}" title="Giảm ${label}" ${value<=min?'disabled':''}>▾</button>
 </span></div>${unit?'<small>'+unit+'</small>':''}`
}
function updateNumber(scope,key,value){
 const wrap=root.querySelector('[data-image-number="'+scope+'-'+key+'"]');
 if(!wrap)return;
 const field=wrap.querySelector('input');
 field.value=value;
 const slider=wrap.closest('.clipField')?.querySelector('[data-clip-slider]');
 if(slider)slider.value=value;
 const [up,down]=wrap.querySelectorAll('button');
 up.disabled=value>=+field.max;down.disabled=value<=+field.min
}
function transformPanel(){
 const rows=transforms.map(([key,label,unit,min,max,step,initial])=>{
  const span=key==='angle'?360:Math.max(Math.abs(pref[key]),Math.min(8192,session?.options?.config?.[key==='x'?'w':'h']||pref[key==='x'?'w':'h']));
  return `<div class="moveLine"><span>${label}</span><input aria-label="${label}" data-slide="${key}" data-reset-value="${initial}" type="range" min="${isZoom(key)?min:-span}" max="${isZoom(key)?max:span}" step="1" value="${shownValue(key,pref[key])}">${arrowField('output',key,label,shownValue(key,pref[key]),min,max,step,unit)}</div>`
 }).join('');
 return '<details class="moveBox"><summary>Vị trí · Thu phóng · Xoay</summary>'+rows+'<div class="spread"><small>Kéo để chỉnh · Nhấp đúp để đặt lại</small>'+btn('resetTransform','Đặt lại')+'</div></details>'
}
function moveOutput(values){
 Object.assign(pref,values);
 for(const [key,value] of Object.entries(values)){
  const slider=root.querySelector('[data-slide="'+key+'"]');
  if(!slider)continue;
  const pos=shownValue(key,value);
  if(!isZoom(key)&&Math.abs(pos)>+slider.max){slider.min=-Math.abs(pos);slider.max=Math.abs(pos)}
  slider.value=pos;
  updateNumber('output',key,shownValue(key,value))
 }
 if(session){
  Object.assign(session.options.config,values);
  api('adjust',{transform:values,seq:session.seq}).catch(fail)
 }
 applyClipPreview()
}
root.addEventListener('dblclick',e=>{
 const line=transforms.find(([k])=>k===e.target.dataset.slide)
 if(line){moveOutput({[line[0]]:transformValue(line[0],undefined)});savePrefs()}
})

const gradeControls=[
 ['brightness','Độ sáng',-100,100,0,'%'],
 ['contrast','Tương phản',0,200,100,'%'],
 ['temperature','Nhiệt độ màu',-100,100,0,''],
 ['red','Red',0,255,255,''],
 ['green','Green',0,255,255,''],
 ['blue','Blue',0,255,255,'']
];
const defaultGrade=Object.fromEntries(gradeControls.map(([key,,,,value])=>[key,value]));
function gradeValue(key,value){
 const spec=gradeControls.find(([name])=>name===key);
 if(!spec)return;
 const [,,min,max,initial]=spec;
 return typeof value==='number'&&Number.isFinite(value)?clamp(Math.round(value),min,max):initial
}
pref.outputGrade=Object.fromEntries(gradeControls.map(([key])=>[key,gradeValue(key,pref.outputGrade?.[key])]));
function colorPanel(){
 const rows=gradeControls.map(([key,label,min,max,initial,unit])=>{
  const v=pref.outputGrade[key],id='grade-'+key;
  return `<div class="gradeRow grade-${key}" data-grade-row="${key}">
   <label for="${id}">${label}</label>
   <input type="range" data-grade-slider="${key}" data-reset-value="${initial}" aria-label="${label}" min="${min}" max="${max}" value="${v}">
   ${arrowField('grade',key,label,v,min,max,1)}
   ${key==='temperature'?'<small class="gradeTempHint"><span>Lạnh</span><span>Ấm</span></small>':''}</div>`
 }).join('');
 return '<details class="gradeBox"><summary>Màu đầu ra</summary><div class="gradeControls">'+rows+
  '<div class="spread gradeFooter"><small>Chỉ áp dụng cho màn hình ngoài</small>'+btn('resetGrade','Đặt lại')+'</div></div></details>'
}
function setGrade(values){
 pref.outputGrade={...pref.outputGrade,...values};
 for(const [key,value] of Object.entries(values)){
  const row=root.querySelector('[data-grade-row='+key+']');
  if(!row)continue;
  row.querySelector('input[type=range]').value=value;
  updateNumber('grade',key,value)
 }
 syncGrade()
}
let gradeBusy=false;
async function syncGrade(){
 const active=session,grade=pref.outputGrade;
 if(!active||pending||gradeBusy||status.route!=='Display'||active.options.config.grade===grade)return;
 gradeBusy=true;
 try{
  const result=await api('adjust',{grade,seq:active.seq});
  if(result.error)throw Error(result.error);
 }catch(e){fail(e)}
 finally{
  gradeBusy=false;
  if(session===active)active.options.config.grade=grade
 }
}
const fitModes=['Fit','Fill','Stretch'];
const neutralTransform=Object.fromEntries(transforms.map(([key,,,,,,initial])=>[key,initial/(isZoom(key)?100:1)]));
function normalizeClipLook(value){
 if(!value||typeof value!=='object')return undefined;
 const look=Object.fromEntries(transforms.map(([key])=>[key,transformValue(key,value[key])]));
 if(fitModes.includes(value.fit))look.fit=value.fit;
 if(value.grade&&typeof value.grade==='object'){
  look.grade=Object.fromEntries(gradeControls.map(([key])=>[key,gradeValue(key,value.grade[key])]))
 }
 return look
}
function clipSlider(scope,key,label,value,min,max,step,unit,initial){
 return `<div class="clipField"><span>${label}</span>
 <input type="range" aria-label="${label}" data-clip-slider="${scope}" data-reset-value="${initial}" data-n="${key}" min="${min}" max="${max}" step="${step}" value="${value}">
 ${arrowField(scope,key,label,value,min,max,step,unit)}</div>`
}
function clipProperties(item){
 if(!item)return '';
 const look=item.look||neutralTransform;
 const geometry=transforms.map(([key,label,unit,min,max,step,initial])=>
  clipSlider('clip',key,label,shownValue(key,look[key]),min,max,step,unit,initial)).join('');
 const colors=gradeControls.map(([key,label,min,max,initial,unit])=>
  clipSlider('clipGrade',key,label,look.grade?.[key]??initial,min,max,1,unit,initial)).join('');
 return '<details class="clipProperties" data-entry="'+playlist.indexOf(item)+'"><summary>Thuộc tính '+(item.still?'ảnh':'clip')+'</summary>'+
 '<div class="clipPropertyColumns"><section><h4>Vị trí · Thu phóng · Xoay</h4>'+
 seg('clipFit',fitModes,look.fit||pref.fit)+'<div class="clipFieldGrid">'+geometry+'</div></section>'+
 '<section><h4>Màu '+(item.still?'ảnh':'clip')+'</h4><div class="clipFieldGrid">'+colors+'</div></section></div>'+
 '<div class="spread clipPropertyFoot"><small>Áp dụng cho mục đang chọn</small>'+btn('resetClipLook','Đặt lại')+'</div></details>'
}
let clipLookBusy=false;
async function syncClipLook(){
 const live=session;
 if(!live||pending||clipLookBusy||live.kind===4)return;
 const appearance=liveItem()?.look;
 if(live.options.config.clip===appearance)return;
 clipLookBusy=true;
 try{
  const r=await api('adjust',{seq:live.seq,transform:{clip:appearance||{}}});
  if(r.error)throw Error(r.error)
 }catch(e){fail(e)}
 finally{
  if(session===live)live.options.config.clip=appearance;
  clipLookBusy=false
 }
}
const previewFilter=document.createElementNS('http://www.w3.org/2000/svg','svg');
previewFilter.setAttribute('width','0');previewFilter.setAttribute('height','0');
previewFilter.setAttribute('aria-hidden','true');
previewFilter.style.position='absolute';
previewFilter.innerHTML='<filter id="hsClipColor" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix"/></filter>';
document.body.append(previewFilter);
function applyClipPreview(){
 const node=mode===2&&!inspectingProgram&&!camView?(preview===webVideo?webVideo:pvImage):mode===3?by('stillLook'):null;
 if(!node)return;
 const look=selected()?.look||neutralTransform;
 const fit=look.fit||pref.fit;
 const {x,y,zoom,zoomX,zoomY,angle}=look;
 const canvas=session?.options.config||pref;
 node.style.objectFit=fit==='Fill'?'cover':fit==='Stretch'?'fill':'contain';
 node.style.transform=`translate(${x/(canvas.w||1920)*100}%, ${y/(canvas.h||1080)*100}%) rotate(${angle}deg) scale(${zoom*zoomX}, ${zoom*zoomY})`;
 const grade=look.grade;
 if(!grade||gradeControls.every(([key,,,,initial])=>grade[key]===initial)){node.style.filter='none';return}
 const exposure=1+grade.brightness/100,temp=grade.temperature/100,contrast=grade.contrast/100;
 const gains=[grade.red/255*(1+.22*temp),grade.green/255,grade.blue/255*(1-.22*temp)].map(gain=>gain*exposure);
 const matrix=gains.flatMap((gain,i)=>[0,1,2].map(j=>i===j?gain*contrast:0).concat(0,gain*.18*(1-contrast)));
 previewFilter.querySelector('feColorMatrix').setAttribute('values',[...matrix,0,0,0,1,0].join(' '));
 node.style.filter='url(#hsClipColor)'
}
function editImageValue(scope,key,raw,delta=0,persist=true){
 const item=mode===3?currentDoc():source();
 const spec=scope==='grade'||scope==='clipGrade'?gradeControls.find(row=>row[0]===key):transformSpec(key);
 if(!spec)return;
 const color=scope==='grade'||scope==='clipGrade';
 const geometry=scope==='output'||scope==='clip';
 if(!color&&!geometry)return;
 const sourceLook=scope==='output'?pref:scope==='grade'?pref.outputGrade:scope==='clip'?item?.look||neutralTransform:item?.look?.grade||defaultGrade;
 if(!sourceLook)return;
 const current=sourceLook[key]??(color?defaultGrade[key]:neutralTransform[key]);
 const scale=!color&&isZoom(key)?100:1;
 const stepped=raw??(current*scale+delta*(color?1:spec[5]));
 const value=color?gradeValue(key,stepped):transformValue(key,stepped/scale);
 if(scope==='output'){moveOutput({[key]:value});savePrefs();return}
 if(scope==='grade'){setGrade({[key]:value});savePrefs();return}
 if(!item)return;
 item.look=scope==='clip'?{...neutralTransform,...item.look,[key]:value}:{...neutralTransform,...item.look,grade:{...defaultGrade,...item.look?.grade,[key]:value}};
 updateNumber(scope,key,color?value:shownValue(key,value));
 applyClipPreview();if(persist)saveShow();syncClipLook()
}
function output(){
 const dev=deviceList.find(d=>d.uid===pref.uid),pairs=Array.from({length:Math.max(1,Math.floor((dev?.channels||2)/2))},(_,i)=>[i*2,'Out '+(i*2+1)+'–'+(i*2+2)]);
 return `<h3>Đầu ra hình</h3>${seg('route',['Syphon','NDI','Màn hình'],pref.route)}
 ${pref.route==='Màn hình'?screenSettings():`
 ${label('Nguồn',`<input type="text" data-key="name" maxlength="60" value="${esc(pref.name)}">`)}
 <div class="spread">Canvas ${pick('preset',[['','Tùy chỉnh'],['src','Gốc'],['1920×1080','Full HD'],['3840×2160','4K'], '4096×1152','3840×1080'],pref.w+'×'+pref.h)}</div>
 <div class="flex">${field('w',pref.w,16)}×${field('h',pref.h,16)}${pick('fps',[24,25,30,50,60].map(x=>[x,x+' fps']),pref.fps)}</div>
 `}
 ${seg('fit',['Fit','Fill','Stretch'],pref.fit)}
 ${session?outputButtons():''}
 ${transformPanel()}
 ${pref.route==='Màn hình'?colorPanel():''}
 <div class="spread audioTitle"><h3>Đầu ra âm thanh</h3>${btn('reloadDevices','↻ Tải lại','flat')}</div>${pick('uid',[['','Mặc định hệ thống'],...deviceList.map(d=>[d.uid,d.name]),...(!dev&&pref.uid?[[pref.uid,'Thiết bị đã ngắt']]:[])],pref.uid)}${pick('pair',pairs,pref.pair)}${meter()}
 <div class="spread">Bù trễ (ms) <div style="width:45%">${field('delay',pref.delay,-2000,2000)}</div></div>

 <details><summary>MIDI · OSC · HS Control</summary>${label('OSC · 127.0.0.1',field('port',pref.port,1024,65535))}
 ${btn('remote',remote?'Tắt điều khiển':'Bật điều khiển','wide')}<small>HS File · MIDI 60–67, CC7<br>/hsfile/take · /hsfile/next</small></details>
 `;
}
const row=(id,n,active,html,live=false)=>btn(id,html,'item '+(active?'sel ':'')+(live?'live':''),n);
let stillDoc=null;
let programImage=new Image(),requestedFrame=-1;
programImage.alt="";programImage.id="outMonitor";
function monitorUpdate(){
 if(!session)return;
 programImage.style.visibility=status.black?'hidden':'visible';
 const id=status.frameID,seq=session.seq;
 if(!status.thumb||id===requestedFrame)return;
 requestedFrame=id;
 const next=new Image();
 next.onload=()=>{
  if(!session||seq!==session.seq||+programImage.dataset.frame>=id)return;
  next.id='outMonitor';next.alt='Program';next.hidden=!programMonitorRate();next.dataset.frame=id;
  next.style.visibility=status.black?'hidden':'visible';
  if(programImage.isConnected)programImage.replaceWith(next);
  programImage=next
 };
 next.src='data:image/jpeg;base64,'+status.thumb
}
function clearMonitor(){
 requestedFrame=-1;programImage.removeAttribute('src');delete programImage.dataset.frame
}
const currentDoc=()=>mode===3&&stillDoc?stillDoc:docs[docIndex];
let playlist=[],filter='Tất cả',playMode=2,displays=[];
const still=x=>/\.(png|jpe?g)$/i.test(x?.path);
const isDoc=x=>Array.isArray(x?.pages);
const selected=()=>mode===3?currentDoc():videos[videoIndex];
const liveItem=()=>session?.doc||session?.item;
const nextItem=x=>ordered()[ordered().indexOf(x)+1];
const thumb=x=>isDoc(x)?(x.pages.length?tile(x,0).replace('<img','<img data-doc="'+playlist.indexOf(x)+'"'):''):('<img data-art="'+videos.indexOf(x)+'" alt="" '+(x.art?'src="'+x.art+'"':'')+'>');
const lengthLabel=x=>isDoc(x)?(x.still?durationFor(x)+' giây':x.pages.length+' trang'+(x.report?.renderer?' · '+x.report.renderer:'')):time(x.seconds);
const groups=[];
let targetGroup=null,queued=null,camView=false,cam=null,camDevices=[],camSlot=0;
const cams=Array(4).fill(null),letters='ABCD';
let pairSlot=1;
let camLayout='single',corner=0,ratio=.3;
const liveInput=c=>!!c&&(session?.options?.camera===c.uid||session?.options?.second?.camera===c.uid||session?.options?.cameraGrid?.some(t=>t?.camera===c.uid));
const partners=()=>cams.filter(c=>c&&!c.suspended&&!c.switching&&c!==cam);
const otherCam=()=>['pip','split'].includes(camLayout)?partners().find(c=>c.slot===pairSlot)||partners()[0]:null;
const stageCams=()=>(camLayout==='grid'?cams:[cam,otherCam()]).filter(c=>c&&!c.suspended&&!c.switching);
const members=g=>playlist.filter(x=>(x.group||null)===g);
const kvItem=()=>playlist.find(x=>x.kv);
const ordered=()=>{
 const kv=kvItem(),items=[...groups,null].flatMap(playable).filter(x=>x!==kv);
 return kv&&!kv.offline?[kv,...items]:items
};
const durationFor=(x,index)=>x?.pageSeconds?.[index]||x?.secondsPerPage||pref.interval;
Object.assign(paths,{camera:'M2 5h13v14H2z M15 10l7-4v12l-7-4z',lines:'M3 5h18M3 12h18M3 19h18',tiles:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'});
// Persist source paths and show settings only. Document handles, thumbnails,
// device streams, queued actions and live outputs belong to this process.
const showKey='hs-file.playlist.v1';
let storedShow='',showError='',restoring=false,showFocus=null,focusPage=0;
const playable=g=>members(g).filter(x=>!x.offline);
function entryData(x){
 return {path:x.path,group:groups.indexOf(x.group),in:x.in,out:x.out,kv:x.kv||undefined,look:x.look,
  secondsPerPage:x.secondsPerPage,pageSeconds:x.pageSeconds,preferPowerpoint:x.preferPowerpoint}
}
function saveShow(){
 if(!native||showError==='invalid')return;
 if(!restoring&&mode>=2&&!camView&&!inspectingProgram&&selected()){
  showFocus=selected();focusPage=isDoc(showFocus)?page:0
 }
 try{
  const json=JSON.stringify({version:1,groups:groups.map(g=>({name:g.name,closed:!!g.closed,loop:!!g.loop})),
   items:playlist.map(entryData),focus:playlist.indexOf(showFocus),page:focusPage,target:groups.indexOf(targetGroup)});
  if(json===storedShow||(!storedShow&&!playlist.length&&!groups.length))return;
  localStorage.setItem(showKey,json);
  storedShow=json;showError=''
 }catch{showError='write';notify('Không thể tự lưu danh sách. Kiểm tra dung lượng lưu trữ.',true)}
}
function showState(){
 if(showError)return '<small class="warn">Không thể '+(showError==='invalid'?'đọc bản lưu':'tự lưu')+'</small>';
 if(restoring)return '<small>Đang khôi phục…</small>';
 return storedShow?'<small class="savedShow" title="Danh sách và thư mục đã lưu trên máy này">✓ Đã lưu</small>':''
}
async function readEntry(path,preferPowerpoint=true){
 if(still({path})){
  await api('access',{path});
  return {path,still:true,id:path,pages:[true],layout:[],cache:{},skip:new Set(),images:[],media:[]}
 }
 if(!/\.(pptx?|docx?|pdf)$/i.test(path)){
  const info=await call('info',{path});
  if(!info.res||info.audioOnly)throw Error('Chọn file video');
  return {...info,path}
 }
 const d=await native('document_open',{path,preferPowerpoint});
 Object.assign(d,{path,preferPowerpoint,cache:{},skip:new Set(),images:[],media:[],layout:[]});
 if(/\.pptx?$/i.test(path)){
  const failed=e=>{d.mediaError=String(e);return []};
  d.media=await native('document_media_info',{id:d.id}).catch(failed);
  d.layout=await native('slide',{id:d.id,index:0,op:'layout',edge:0}).catch(failed)
 }
 return d
}
function registerEntry(x){
 if(!isDoc(x))videos.push(x);
 else if(!x.still)docs.push(x)
}
async function reopenEntry(slot,path){
 const fresh=await readEntry(path,slot.preferPowerpoint!==false);
 if(!playlist.includes(slot))return;
 if(!isDoc(fresh)){
  if(slot.in>=fresh.seconds)delete slot.in;
  if(slot.out>fresh.seconds||slot.out<=(slot.in||0))delete slot.out
 }
 Object.assign(slot,fresh,{offline:false});
 registerEntry(slot)
}
function restorePreview(x){
 if(!x||camView||session)return;
 if(isDoc(x)){
  stillDoc=x.still?x:null;
  if(!x.still)docIndex=docs.indexOf(x);
  page=clamp(x===showFocus?focusPage:0,0,Math.max(0,x.pages.length-1));
  playMode=3
 }else{videoIndex=videos.indexOf(x);playMode=2}
 if(mode>=2)tab(playMode)
}
async function restoreShow(){
 let data;
 try{
  storedShow=localStorage.getItem(showKey)||'';
  if(!storedShow)return;
  data=JSON.parse(storedShow);
  if(data.version!==1||!Array.isArray(data.items)||!Array.isArray(data.groups)||
   !data.items.every(x=>typeof x?.path==='string')||!data.groups.every(g=>typeof g?.name==='string'))throw Error();
 }catch{showError='invalid';notify('Không đọc được danh sách cũ. Bản lưu vẫn được giữ.',true);return}
 groups.push(...data.groups.map(g=>({name:g.name,closed:!!g.closed,loop:!!g.loop})));
 targetGroup=groups[data.target]||null;
 const slots=data.items.map(x=>({path:x.path,group:groups[x.group]||null,offline:'loading',
  in:x.in,out:x.out,kv:x.kv===true,look:normalizeClipLook(x.look),preferPowerpoint:x.preferPowerpoint,secondsPerPage:x.secondsPerPage,pageSeconds:x.pageSeconds}));
 playlist.push(...slots);
 showFocus=slots[data.focus]||null;focusPage=data.page||0;
 restoring=true;
 for(const slot of slots){
  try{await reopenEntry(slot,slot.path)}
  catch{slot.offline='missing'}
 }
 restoring=false;
 const missing=slots.filter(x=>x.offline).length;
 const chosen=showFocus&&!showFocus.offline?showFocus:ordered()[0];
 if(slots.length)notify(missing?'Có '+missing+' tệp chưa mở được. Nhấn vào tệp để tìm lại.':'Đã khôi phục '+slots.length+' mục',!!missing);
 restorePreview(chosen);
 if(mode)draw()
}
function missingMenu(x){
 const i=playlist.indexOf(x),anchor=one('.rail [data-act=offline][data-n="'+i+'"]');
 if(!anchor||x.offline==='loading')return;
 pop('<b>Không mở được tệp</b><small style="overflow-wrap:anywhere">'+esc(x.path)+'</small>'+
  btn('retryEntry','Thử lại','',i)+btn('linkEntry','Chọn lại tệp…','hot',i)+btn('forgetEntry','Bỏ khỏi danh sách','',i),anchor)
}
window.addEventListener('pagehide',saveShow);
root.addEventListener('change',()=>queueMicrotask(saveShow));

const railViews=[
 ['large','tiles','Ảnh lớn'],['compact','lines','Danh sách gọn'],
 ['two','twoColumns','Hai cột'],['three','threeColumns','Ba cột']
];
Object.assign(paths,{
 twoColumns:'M3 4h18v16H3zM12 4v16',
 threeColumns:'M2 4h20v16H2zM9 4v16M15 4v16'
});
const railView=()=>railViews.some(([key])=>key===pref.railView)?pref.railView:pref.compact?'compact':'large';
function rail(){
 const view=railView(),kv=kvItem();
 const grid=view==='two'||view==='three';
 const modes=railViews.map(([key,icon,label])=>`<button data-act="railView" data-n="${key}" class="${view===key?'hot':''}" title="${label}" aria-label="${label}" aria-pressed="${view===key}">${ic(icon)}</button>`).join('');
 const renderItems=(list,pinned=false)=>list.filter(x=>pinned||x.offline||filter==='Tất cả'||isDoc(x)===(filter==='Slide')).map((x,i)=>{
  const marker='<small class="ordinal'+(pinned?' kvMark':'')+'">'+(pinned?'Kv':pad(i+1))+'</small>';
  const dense=pinned||view==='compact',card=dense?'denseRow':grid?'tileRow':'';
  const classes=card+(pinned?' kvPinned':'');
  if(x.offline){
   const caption=x.offline==='loading'?'Đang mở…':'Tìm lại';
   return btn('offline',marker+'<span class="railThumb">'+ic('folder')+'</span><b>'+esc(base(x.path))+'</b><small class="railDuration">'+caption+'</small>','item offline '+classes,playlist.indexOf(x))
  }
  const desc=esc(lengthLabel(x)),name=esc(base(x.path));
  const image=thumb(x);
  const length=isDoc(x)?desc.split(' · ')[0]:desc.replace(/^00:/,'');
  const details=card?'<span class="railThumb">'+(image||ic('slides'))+'</span><b title="'+name+'">'+name+'</b><small class="railDuration">'+length+'</small>':image+'<div><b title="'+name+'">'+name+'</b><small>'+desc+'</small></div>';
  return btn('cue',marker+details,'item '+classes+(!camView&&x===selected()?' sel':'')+(x===liveItem()?' live':''),playlist.indexOf(x))
 }).join('');
 const items=g=>renderItems(members(g).filter(x=>x!==kv));
 const folders=groups.map((g,i)=>{
  const playing=session?.group===g;
  return '<section class="playlistGroup tint-'+(i%4)+' '+(targetGroup===g?'chosen':'')+'"><div class="groupHead '+(targetGroup===g?'chosen':'')+'" data-group="'+i+'">'+
   btn('fold',(g.closed?'▸ ':'▾ ')+ic('folder')+'<b class="ell">'+esc(g.name)+'</b>','flat',i)+
   '<small data-group-status class="'+(playing?'red':'')+'" '+(!playing&&queued!==g?'hidden':'')+'>'+(playing?'●':'Tiếp')+'</small>'+
   '<button data-act="runGroup" data-n="'+i+'" class="folderPlay folderIcon" title="Phát thư mục" aria-label="Phát thư mục">'+ic('play')+'</button>'+
   '<button data-act="repeatGroup" data-n="'+i+'" class="folderIcon '+(g.loop?'hot':'')+'" title="Lặp thư mục" aria-label="Lặp thư mục" aria-pressed="'+!!g.loop+'">'+ic('loop')+'</button>'+
   btn('inGroup','＋','flat',i)+btn('groupMenu','•••','flat',i)+'</div>'+
   (g.closed?'':'<div class="groupItems">'+items(g)+'</div>')+'</section>'
 }).join('');
 const current=selected();
 return '<div class="col rail" style="--digits:'+Math.max(3,String(playlist.length).length+1)+'ch">'+title('Danh sách phát',showState()+'<div class="segments railModes" role="group" aria-label="Chế độ danh sách">'+modes+'</div>')+
 '<div class="railTools">'+btn('add','＋ Thêm')+btn('groupNew',ic('folder')+' Thư mục')+btn('cameras',ic('camera')+' Capture')+'</div>'+
 '<div class="list view-'+view+'">'+(kv?renderItems([kv],true):'')+folders+
 (groups.length?btn('ungrouped','Ngoài thư mục','flat '+(!targetGroup?'cyan':'')):'')+ '<div class="railUngrouped">'+items(null)+'</div></div>'+
 '<div class="railEdit">'+pick('fileFilter',['Tất cả','Video','Slide'],filter)+
 (current&&!camView?btn('up','↑')+btn('down','↓')+btn('remove','Bỏ'):'')+'</div>'+
 captureDock()+'</div>'
}
function pop(content,anchor){
 by('showPop')?.remove();
 const el=document.createElement('div');el.id='showPop';el.innerHTML=content;root.append(el);
 const r=anchor.getBoundingClientRect();
 el.style.left=Math.max(5,Math.min(r.left,innerWidth-el.offsetWidth-8))+'px';
 el.style.top=Math.max(5,Math.min(r.bottom,innerHeight-el.offsetHeight-8))+'px';
 return el
}
function folderForm(g){
 const el=pop('<b>'+(g?'Đổi tên':'Tạo thư mục')+'</b><input maxlength="80" placeholder="Tên thư mục"><div class="flex">'+btn('closePop','Hủy')+btn('saveGroup','Lưu','hot')+'</div>',one('[data-act=groupNew]'));
 const input=el.querySelector('input');input.value=g?.name||'';input.focus();input.select();
 el.querySelector('[data-act=saveGroup]').onclick=e=>{
  e.stopPropagation();const name=input.value.trim();if(!name)return input.focus();
  if(!g){g={loop:false};groups.push(g)}
  g.name=name;g.closed=false;targetGroup=g;el.remove();draw();one('.rail .list').scrollTop=one('[data-group="'+groups.indexOf(g)+'"]').offsetTop-one('.rail .list').offsetTop
 };
 input.onkeydown=e=>{if(e.key==='Enter')el.querySelector('[data-act=saveGroup]').click()}
}
function groupMenu(i,anchor){
 const g=groups[i];
 pop('<b class="ell">'+esc(g.name)+'</b>'+btn('runGroup','▶ Phát ngay','',i)+btn('queueGroup',queued===g?'Hủy phát tiếp theo':'Phát tiếp theo','',i)+
 btn('onceGroup','Dừng sau khi phát hết thư mục','',i)+btn('inGroup','Thêm tệp vào thư mục','',i)+btn('renameGroup','Đổi tên','',i)+btn('dissolve','Bỏ thư mục, giữ tệp','',i),anchor)
}
function moveItem(x,g,before){
 if(x===before)return;
 if(session?.group&&x===liveItem())throw Error('Không di chuyển mục đang phát trong thư mục');
 playlist.splice(playlist.indexOf(x),1);
 x.group=g;targetGroup=g;if(g)g.closed=false;
 playlist.splice(before?playlist.indexOf(before):playlist.length,0,x);draw()
}
async function removeEntry(item){
 if(!item||!playlist.includes(item))return;
 if(liveItem()===item||pending)throw Error('Hãy chuyển Program sang nguồn khác trước');
 if(docs.includes(item)){
  if(exporting||videos.some(x=>x.path.includes('/hs-document-'))||music.some(x=>x.path.includes('/hs-document-')))throw Error('Tài liệu đang được dùng');
  await native('document_close',{ids:[item.id]})
 }
 const index=playlist.indexOf(item);
 if(index<0)return;
 const current=selected(),video=videos[videoIndex],doc=docs[docIndex];
 playlist.splice(index,1);
 const vi=videos.indexOf(item),di=docs.indexOf(item);
 if(vi>=0)videos.splice(vi,1);
 if(di>=0)docs.splice(di,1);
 videoIndex=Math.max(0,videos.indexOf(video));
 docIndex=Math.max(0,docs.indexOf(doc));
 if(stillDoc===item)stillDoc=null;
 if(showFocus===item){showFocus=null;focusPage=0}
 if(current===item){
  const replacement=playlist.slice(index).find(x=>!x.offline)||playlist.slice(0,index).reverse().find(x=>!x.offline);
  if(replacement){cue(replacement);return}
  page=0;preview.pause()
 }
 draw()
}
root.oncontextmenu=e=>{
 const h=e.target.closest('[data-group]'),b=e.target.closest('.item[data-act=cue],.item[data-act=offline]');
 const pageButton=e.target.closest('.pageStrip [data-act=page]');
 if(pageButton){
  e.preventDefault();
  const d=currentDoc(),index=+pageButton.dataset.n;
  const el=pop('<b>Thời lượng trang '+(index+1)+'</b><label>Giây <input type="number" min="1" max="3600" value="'+durationFor(d,index)+'"></label>'+btn('resetSeconds','Dùng thời lượng chung'),pageButton);
  const input=el.querySelector('input');
  input.onchange=()=>{d.pageSeconds??={};input.value=d.pageSeconds[index]=clamp(+input.value||1,1,3600)};
  el.querySelector('button').onclick=e=>{e.stopPropagation();if(d.pageSeconds)delete d.pageSeconds[index];saveShow();el.remove()};
  return
 }
 if(!h&&!b)return;
 e.preventDefault();e.stopPropagation();
 if(h&&!b)return groupMenu(+h.dataset.group,h);
 const x=playlist[+b.dataset.n];
 const el=pop('<b class="ell">'+esc(base(x.path))+'</b>'+(isDoc(x)?'<label>Giây mỗi '+(x.still?'ảnh':'trang')+' <input type="number" min="1" max="3600" value="'+durationFor(x)+'"></label>':'')+
 ((!isDoc(x)||x.still)?btn('markKv',x.kv?'Bỏ đánh dấu Kv':'Đặt làm Kv','',playlist.indexOf(x)):'')+
 '<small>Chuyển đến</small>'+groups.map((g,i)=>btn('moveTo',esc(g.name),'',i)).join('')+btn('moveTo','Ngoài thư mục','',-1)+btn('removeEntry','Xóa khỏi danh sách','danger',playlist.indexOf(x)),b);
 el.querySelector('input')?.addEventListener('change',e=>{x.secondsPerPage=clamp(+e.target.value||1,1,3600);e.target.value=x.secondsPerPage;if(x.still){const duration=b.querySelector('.railDuration, div small');if(duration)duration.textContent=lengthLabel(x)}});
 el.querySelectorAll('[data-act=moveTo]').forEach(t=>t.onclick=e=>{e.stopPropagation();el.remove();try{moveItem(x,groups[t.dataset.n]||null)}catch(err){fail(err)}})
};
let dragItem;
document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#showPop'))by('showPop')?.remove();
 const b=e.target.closest('.rail [data-act=cue]');
 if(b&&e.button===0)dragItem={x:playlist[b.dataset.n],y:e.clientY}
});
function dropTarget(t){
 const h=t?.closest('[data-group],[data-act=ungrouped],.rail [data-act=cue]');
 if(!h)return;
 const before=h.dataset.act==='cue'?playlist[+h.dataset.n]:null;
 return {h,g:groups[h.dataset.group]||before?.group||null,before}
}
root.ondragstart=e=>{if(e.target.closest('.rail'))e.preventDefault()};
document.addEventListener('pointermove',e=>{
 if(!dragItem||!(e.buttons&1))return;
 if(Math.abs(e.clientY-dragItem.y)>5)dragItem.moved=true;
 if(dragItem.moved){one('.dropHere')?.classList.remove('dropHere');dropTarget(document.elementFromPoint(e.clientX,e.clientY))?.h.classList.add('dropHere')}
});
document.addEventListener('pointerup',e=>{
 const drag=dragItem;dragItem=null;one('.dropHere')?.classList.remove('dropHere');
 if(!drag?.moved)return;
 const dst=dropTarget(document.elementFromPoint(e.clientX,e.clientY));
 if(dst)try{moveItem(drag.x,dst.g,dst.before)}catch(err){fail(err)}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')by('showPop')?.remove()});
async function runGroup(g){
 const first=playable(g)[0];
 if(!first)throw Error('Thư mục trống');
 if(pending)throw Error('Đang chuyển nguồn');
 g.closed=false;
 await playMember(first,g,0);
 if(session?.group===g){queued=null;notify('Đang phát thư mục · '+g.name)}
 draw()
}
function playMember(x,g,index){
 return isDoc(x)?take(3,index,x,true,g):take(2,videos.indexOf(x),null,true,g)
}
async function followGroup(delta){
 const s=session,g=s.group,x=liveItem();
 if(s.doc&&s.doc.pages[s.page+delta])return playMember(x,g,s.page+delta);
 const list=g?playable(g):[x];
 let next=list[list.indexOf(x)+delta];
 if(!next&&delta>0&&queued)return runGroup(queued);
 if(!next&&g?.loop)next=delta>0?list[0]:list.at(-1);
 if(!next){if(delta>0)await stop();return}
 return playMember(next,g,delta>0?0:(next.pages?.length||1)-1)
}
function idleCaptureSources(){
 const staged=camView?stageCams():[];
 return cams.filter(c=>c&&!c.suspended&&!c.switching&&!liveInput(c)&&!staged.includes(c))
}
const cameraIcons={
 power:'M12 2v10M6 5a9 9 0 1 0 12 0',
 change:paths.convert,
 remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
};
function cameraTile(c,slot){
 const label=letters[slot];
 if(!c)return btn('pickCam','＋ Capture '+label,'cyan',slot);
 const live=liveInput(c);
 const selected=camView&&cam===c;
 const action=(op,name,icon,disabled=false)=>{
  const title=disabled&&live?'Chuyển Program sang nguồn khác trước':name;
  return `<button type="button" data-act="${op}" data-n="${slot}" aria-label="${name} Capture ${label}" title="${title}" ${disabled?'disabled':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${cameraIcons[icon]}"/></svg></button>`
 };
 const blocked=live||c.switching;
 const poster=c.src?` src="${c.src}" data-id="${c.id??0}"`:'';
 return `<div class="cameraTile ${c.suspended?'sleepingCam':live?'camLive':selected?'camPV':''}">
 ${btn('cameraPV',`<img class="camPic" alt="" data-slot="${slot}"${poster}><b>${label} · ${esc(c.name)}</b><small id="signal${slot}">${c.suspended?'Tạm tắt':''}</small>`,'cameraSource',slot)}
 <div class="cameraActions">
 ${action(c.suspended?'cameraPV':'cameraSuspend',c.suspended?'Bật lại':'Tạm tắt','power',blocked)}
 ${action('pickCam','Đổi nguồn','change',blocked)}
 ${action('cameraOff','Xóa','remove',blocked)}
 </div></div>`
}
function captureDock(){
 const closed=pref.captureDockClosed??railView()!=='large';
 const active=cams.filter(c=>c&&liveInput(c)).length;
 const idle=idleCaptureSources();
 return '<div class="captureDock '+(closed?'dockClosed':'')+'"><div class="captureDockHead">'+
 '<button class="dockToggle" data-act="captureDock" aria-expanded="'+!closed+'">'+(closed?'▸ ':'▾ ')+'Nguồn Capture'+(active?' <small class="red">● '+active+'</small>':'')+'</button>'+
 (idle.length?'<button class="captureSleep" data-act="cameraSuspendIdle" title="Tạm tắt Capture không dùng ở Preview hoặc Program" aria-label="Tạm tắt Capture rảnh">Tắt '+idle.length+' rảnh</button>':'')+
 '</div><div class="camSlots" '+(closed?'hidden':'')+'>'+cams.map(cameraTile).join('')+'</div></div>'
}
async function suspendCapture(c){
 if(!c||c.suspended||c.switching||pending||liveInput(c))return false;
 c.switching=true;
 try{
  const result=await api('cameraSuspend',{slot:c.slot});
  if(result.error)throw Error(result.error);
  if(cams[c.slot]!==c)return false;
  if(result.thumb)c.src='data:image/jpeg;base64,'+result.thumb;
  c.suspended=true;c.ready=false;
  if(cam===c){cam=null;camView=false}
  if(['pip','split'].includes(camLayout)&&(!cam||!otherCam()))camLayout='single';
  return true
 }finally{c.switching=false}
}
async function resumeCapture(c){
 if(!c.suspended||c.switching)return !c.suspended;
 c.switching=true;
 try{
  const result=await api('cameraOpen',{slot:c.slot,uid:c.uid});
  if(result.error)throw Error(result.error);
  c.suspended=false;c.ready=false;c.error='';c.start=Date.now();c.lastCameraPoll=0;c.id=0;
  return true
 }finally{c.switching=false}
}
function paintCamera(){
 for(const c of cams){
  if(!c||c.suspended)continue;
  const el=by('signal'+c.slot);
  if(!el)continue;
  const state=c.ready?'Có tín hiệu':c.error?'Lỗi':Date.now()-c.start>5000?'Mất tín hiệu':'Đang kết nối';
  el.textContent=liveInput(c)&&c.ready?'● Program':state;
  el.style.color=c.ready?liveInput(c)?'#ff7777':'#68e7ac':'#ffc875';
  for(const im of root.querySelectorAll('.camPic[data-slot="'+c.slot+'"]'))if(c.src&&im.dataset.id!==String(c.id)){im.src=c.src;im.dataset.id=c.id}
  if(cam===c&&by('camInfo')){
   by('camInfo').textContent=c.error||state+(c.ready?' · '+c.w+'×'+c.h+(c.fps?' · '+c.fps+' fps':''):'');
   transformCapture()
  }
 }
}
async function pollCamera(){
 if(mode<2)return;
 const staged=camView?stageCams():[],dockVisible=!!root.querySelector('.captureDock .camSlots:not([hidden])');
 const now=Date.now();
 await Promise.all(cams.map(async c=>{
  if(!c||c.busy||c.suspended||c.switching)return;
  const stage=staged.includes(c),thumbnail=stage||dockVisible;
  const interval=stage?Math.max(60,camLayout==='grid'?120:70):dockVisible?260:500;
  if(now-(c.lastCameraPoll||0)<interval&&c.thumbnailWanted===thumbnail)return;
  c.lastCameraPoll=now;c.thumbnailWanted=thumbnail;c.busy=true;
  try{
   const result=await api('cameraStatus',{slot:c.slot,last:c.id||0,compact:!stage,grid:camLayout==='grid',thumbnail});
   if(cams[c.slot]!==c||c.suspended||c.switching||result.uid!==c.uid)return;
   if(result.thumb)c.src='data:image/jpeg;base64,'+result.thumb;
   Object.assign(c,result)
  }finally{c.busy=false}
 }));paintCamera()
}
function cameraTransform(c=cam){
 const pos=pref.captureOffsets?.[c.uid];
 return {cameraZoom:clamp(Number(pref.captureZooms?.[c.uid])||1,.25,4.5),cameraX:pos?.x||0,cameraY:pos?.y||0}
}
function transformCapture(){
 const stage=by('camStage');if(!stage)return;
 const cfg=configure(),k=Math.min(stage.parentNode.clientWidth/cfg.w,stage.parentNode.clientHeight/cfg.h);
 stage.style.width=cfg.w*k+'px';stage.style.height=cfg.h*k+'px';
 const split=camLayout==='split',grid=camLayout==='grid';
 for(const c of stageCams()){
  if(!c)continue;
  const im=stage.querySelector('[data-slot="'+c.slot+'"]');if(!im)continue;
  im.style.visibility=grid&&!c.ready?'hidden':'visible';
  const r=(grid||split)?.5:c===cam?1:ratio;
  const {cameraZoom:z,cameraX:x,cameraY:y}=cameraTransform(c);
  Object.assign(im.parentNode.style,{width:r*100+'%',height:r*100+'%',
   left:(grid?c.slot%2*50:split?(c===cam?0:50):c===cam?0:corner&1?3:97-r*100)+'%',
   top:(grid?Math.floor(c.slot/2)*50:split?25:c===cam?0:corner&2?3:97-r*100)+'%'});
  im.style.objectFit=cfg.fit==='Stretch'?'fill':cfg.fit==='Fill'?'cover':'contain';
  im.style.transform='translate('+x*k*r+'px,'+y*k*r+'px) scale('+z+')'
 }
}
function cameraLayoutControls(){
 const other=otherCam();
 return '<div class="flex wrap camLayout"><div class="segments">'+
 [['single','Đơn'],['pip','PiP'],['split','Chia đôi'],['grid','2×2']].map(([key,name])=>btn('layoutCam',name,camLayout===key?'hot':'',key)).join('')+'</div>'+
 (other?btn('pairCam','+ '+letters[other.slot]):'')+
 (other&&camLayout==='pip'?btn('cornerCam',['↘','↙','↗','↖'][corner])+btn('sizeCam',Math.round(ratio*100)+'%'):'')+'</div>'
}
function cameraEdit(t,commit){
 if(!cam)return;
 const fields=['captureZoom','captureX','captureY'].map(by);
 const old=cameraTransform();
 if(!t){
  fields.forEach((f,i)=>f.value=i?0:100)
 }else if(!t.value||!t.validity.valid){
  if(!commit)return;
  t.value=t.value?clamp(Math.round(+t.value),+t.min,+t.max):[Math.round(old.cameraZoom*100),old.cameraX,old.cameraY][fields.indexOf(t)]
 }
 const [z,x,y]=fields.map(f=>Number(f.value));
 pref.captureZooms={...pref.captureZooms,[cam.uid]:z/100};
 pref.captureOffsets={...pref.captureOffsets,[cam.uid]:{x,y}};
 transformCapture();savePrefs();
 if(liveInput(cam)){
  const values=cameraTransform();
  const opt=session.options;
  Object.assign(opt.cameraGrid?.[cam.slot]||(opt.camera===cam.uid?opt:opt.second),values);
  api('adjust',{...values,cameraId:cam.uid}).catch(fail)
 }
}
function cameraDesk(){
 const {cameraZoom:z,cameraX:x,cameraY:y}=cameraTransform(),cut=pref.captureMode==='cut';
 const num=(id,title,value,min=-8192,max=8192)=>'<label>'+title+' <input data-cam-number id="capture'+id+'" type="number" step="1" min="'+min+'" max="'+max+'" value="'+value+'"></label>';
 return '<div class="grid showDesk">'+rail()+'<div class="col center">'+heading(letters[cam.slot]+' · '+cam.name)+
 '<div class="screen"><div id="camStage">'+stageCams().map(c=>'<div><img '+(c===cam?'id="captureImage" ':'')+'class="camPic" data-slot="'+c.slot+'"></div>').join('')+'</div></div><small id="camInfo"></small>'+
 cameraLayoutControls()+
 '<div class="flex wrap camScale">'+num('Zoom','Zoom %',Math.round(z*100),25,450)+num('X','X',x)+num('Y','Y',y)+btn('camReset','Đặt lại')+'</div>'+
 '<div class="flex wrap camTransition"><b>TAKE Capture</b><div class="segments">'+btn('camCut','Cut',cut?'hot':'')+btn('camFade','Fade',cut?'':'hot')+'</div>'+
 (cut?'':field('captureFade',pref.captureFade,.1,10,.1)+' giây')+'</div>'+
 '<div class="flex wrap">'+btn('cameraBack','← Danh sách')+btn('pickCam','Đổi nguồn','',cam.slot)+btn('cameraSuspend','Tạm tắt','',cam.slot)+btn('cameraOff','Ngắt Capture')+'</div></div>'+monitor()+'</div>'
}
async function takeCamera(){
 const primary=camLayout==='grid'&&!cam?.ready?cams.find(c=>c?.ready&&!c.suspended&&!c.switching):cam;
 if(!primary?.ready||primary.switching||primary.suspended)throw Error('Capture chưa có tín hiệu');
 if(pending)return;
 pending=true;
 const other=otherCam();
 if(['pip','split'].includes(camLayout)&&!other?.ready){pending=false;throw Error('Cần hai nguồn Capture có tín hiệu')}
 const version=++takeVersion,title=camLayout==='grid'?'Capture 2×2 · '+cams.filter(c=>c?.ready&&!c.suspended&&!c.switching).map(c=>letters[c.slot]).join(' '):letters[cam.slot]+' · '+cam.name+(other?' + '+other.name:'');
 try{
  const options={camera:primary.uid,...cameraTransform(primary),title,config:{...configure(),clip:undefined},fade:pref.captureMode==='cut'?0:pref.captureFade};
  if(camLayout==='grid')options.cameraGrid=cams.map(c=>c?.ready&&!c.suspended&&!c.switching?{camera:c.uid,...cameraTransform(c)}:null);
  if(other)options.second={camera:other.uid,...cameraTransform(other),layout:camLayout,corner,ratio};
  const r=await command('take',options);
  if(version!==takeVersion)return;
  queued=null;session={kind:4,title,seq:r.seq,at:Date.now(),options};notify('Program · '+title);draw()
 }finally{pending=false}
}
function cue(x){
 if(!x||x.offline)return;
 if(restoring){showFocus=x;focusPage=0}
 camView=false;targetGroup=x.group||null;
 if(filter!=='Tất cả'&&isDoc(x)!==(filter==='Slide'))filter='Tất cả';
 preview.pause();inspectingProgram=false;
 if(isDoc(x)){stillDoc=x.still?x:null;if(!x.still)docIndex=docs.indexOf(x);page=0;x.track=undefined;tab(3)}
 else{videoIndex=videos.indexOf(x);tab(2)}
}
function kvButton(){
 const item=kvItem();
 const hint=item?(item.offline?'Tệp Kv chưa mở được: ':'Phát Kv: ')+base(item.path):'Nhấp chuột phải vào clip để đặt Kv';
 return '<button class="kvButton" data-act="takeKv" title="'+esc(hint)+'" '+(!item||item.offline?'disabled':'')+'>Kv</button>'
}
function heading(name,pg=false){
 return '<div class="spread cueHead">'+btn('pv','● Preview',pg?'flat':'flat cyan')+'<h2 class="ell stretch">'+esc(name||'')+'</h2>'+kvButton()+btn('take','TAKE →','hot')+'</div>'
}
function coming(){
 const x=nextItem(selected());
 return x?'<div class="flex coming"><b>Tiếp theo</b>'+thumb(x)+btn('cue',esc(base(x.path))+' · '+lengthLabel(x),'flat ell',playlist.indexOf(x))+'</div>':''
}
async function scanDisplays(){
 displays=(await api('screens')).screens.filter(d=>!d.main);
 if(mode>=2&&pref.route==='Màn hình'){queueOutputConfig();draw()}
}
function outputButtons(){
 return status.route==='Display'?btn('detach','Ngắt màn hình','wide'):''
}
function outputRate(limit=60){return Math.min(limit||60,pref.outputFPS||60)}
function measuredOutput(){
 return session&&status.route==='Display'&&Number.isFinite(status.outputFPS)?String(status.outputFPS):'—'
}
function screenSettings(){
 const d=displays.find(x=>x.id===pref.display);
 return '<div class="flex">'+pick('display',[['','Chọn màn hình ngoài'],...displays.map((x,i)=>[x.id,'Màn hình '+(i+2)+' · '+x.name])],pref.display)+btn('screens','↻')+'</div>'+
 (d?'<small>'+d.w+' × '+d.h+' · '+(d.hz||d.fps)+' Hz</small>':'<small class="warn">TAKE vẫn chạy Program. Kết nối màn hình ngoài rồi nhấn ↻ để xuất hình.</small>')+
 '<div class="spread screenRates"><span title="FPS macOS đã trình chiếu">FPS đầu ra <b id="outputReading">'+measuredOutput()+'</b></span>'+
 '<label>Giới hạn '+pick('outputFPS',[[0,'Tự động'],...[24,25,30,50,60].map(n=>[n,n+' fps'])],pref.outputFPS)+'</label></div>'
}
function monitor(){
 const pg=session?.kind===2;
 return '<div class="outputs"><div class="pinned"><div class="spread">'+btn(pg?'pg':'monitor','● Program','flat red')+'<b id="onAir"></b></div>'+
 '<div class="monitor '+(session?'active':'')+'">'+(session?'<img id="outMonitor" alt="Program">':'Chưa phát')+'</div>'+
 '<div class="spread programReadings"><span id="renderReading">Render —</span>'+label('Hình xem',pick('monitorRate',[[10,'Nhẹ · 10 FPS'],[30,'Mượt · 30 FPS'],[0,'Tắt']],programMonitorRate()))+'</div>'+
 '<input hidden id="pgSeek" type="range" min="0" max="1" step="0.000001" value="0" aria-label="Tua Program" title="Tua Program">'+
 '<div class="spread"><b class="ell">'+esc(session?.title||'')+'</b><small id="pgTime"></small></div>'+
 (session?'<div class="flex quick">'+(session.kind===4?btn('freeze',status.freeze?'Tiếp tục':'Freeze'):btn('livePrev','◀')+btn('liveToggle',status.paused||status.ended?'Phát':'Dừng tạm')+btn('liveNext','▶'))+btn('black','Màn đen',status.black?'danger':'')+'</div>':'')+
 (session?.path?'<label class="spread programVolume"><small>Âm lượng Program</small>'+volumeSlider(true,'pgVol')+'</label>':'')+
 '</div><div class="col side">'+output()+'</div></div>'
}
function fxControls(){
 return '<span class="fxEdit">'+pick('videoMode',['Cut','Fade'],pref.fade?'Fade':'Cut')+
 '<span '+(pref.fade?'':'hidden')+'>'+field('fadeTime',pref.fadeTime,.05,30,.01)+' s</span></span>'
}
function trimFields(v){
 return '<span class="trimFields" title="Tính bằng giây · Enter hoặc rời ô để áp dụng">In '+field('in',v.in||0,0,v.seconds,'any')+' Out '+field('out',v.out||+v.seconds.toFixed(3),0,Math.max(v.seconds,+v.seconds.toFixed(3)),'any')+' s '+btn('resetTrim','Reset')+'</span>'
}
function deck(playlistMarkup=rail()){
 const v=videos[videoIndex],pg=inspectingProgram&&session,cur=pg?session.item:v;
 return `<div class="grid showDesk">${playlistMarkup}<div class="col center">${pg?'<div class="spread cueHead"><b class="red">● Program</b><h2 class="ell stretch">'+esc(session.title)+'</h2>'+kvButton()+btn('pv','← Preview','hot')+'</div>':heading(base(v?.path))}
 <div class="screen" id="display">${pg?'<img id="program" alt="Program">':v?'':empty('play','Thả video, ảnh hoặc tài liệu')}</div>
 <div class="spread"><small class="ell">${cur?.res?esc(cur.video+' · '+cur.res+' · Nguồn '+Number(cur.fps).toFixed(2)+' FPS'):''}</small><b id="clock5" title="Nhấn để nhập giờ:phút:giây" tabindex="0" role="button"></b></div>
 ${transport(pg)}
 <div class="flex wrap trim">${v&&!pg?trimFields(v):''}${ck('next','Phát tiếp',pref.next)}${fxControls()}${btn('freeze',status.freeze?'Bỏ giữ hình':'Freeze',status.freeze?'hot':'')}</div>
 ${v&&!pg?clipProperties(v):''}
 ${coming()}</div>${monitor()}</div>`;

}
const formats={wav:['16','24','32'],aiff:['16','24'],flac:['16','24'],mp3:['128','192','256','320'],m4a:['128','192','256'],opus:['96','128','160','192']};
const folder=k=>btn(k,ic('folder')+'<span class="ell">'+esc(pref[k]||'Chọn thư mục')+'</span>','wide');
function audioPanel(){
 const a=music[audioIndex],f=pref.format;
 return `<div class="grid music"><div class="col"><div class="tracks"><div class="track muted"><span>#</span><span>Tên file</span><span>Nguồn</span><span>Thời lượng</span><span>Trạng thái</span></div>
 ${music.map((x,i)=>btn('track',`<span>${i+1}</span><b class="ell">${esc(base(x.path))}</b><span class="ell muted">${esc(x.path)}</span><span>${time(x.duration_sec)}</span><span id="job${i}" class="ell">${x.error?'Lỗi':'Chờ'}</span>`,'track '+(audioIndex===i?'sel':''),i)).join('')||empty('sound','Thả nhạc hoặc video để tách tiếng')}</div>
 ${a?`<div class="spread"><b class="ell">${esc(base(a.path))}</b><small>${esc(a.format)} · ${a.sample_rate/1000} kHz · ${a.channels} kênh</small><b id="clock5" title="Nhấn để nhập giờ:phút:giây" tabindex="0" role="button"></b></div>${transport()}<div class="flex">${btn('compare',a.comparing?'Nghe bản gốc':'Nghe bản xuất')}${btn('remove','Bỏ khỏi danh sách')}${btn('clear','Xóa danh sách')}</div>`:''}
 </div><div class="col side"><h2>Thiết lập xuất</h2>${seg('format',['WAV','AIFF','FLAC','MP3','M4A','Opus'],f==='opus'?'Opus':f.toUpperCase(),'format')}
 ${label('Chất lượng',pick('quality',[['original','Gốc'],...formats[f].map(q=>[q,q+(+q<=32?' bit':' kbps')])],pref.quality))}
 ${label('Tần số mẫu',pick('hz',[[0,'Gốc'],[44100,'44.1 kHz'],[48000,'48 kHz'],[96000,'96 kHz']],pref.hz))}
 ${ck('keep_metadata','Giữ metadata',pref.keep_metadata)}${ck('keep_cover','Giữ ảnh bìa',pref.keep_cover)}${ck('keep_structure','Giữ thư mục con',pref.keep_structure)}${ck('lufs','Chuẩn hóa −16 LUFS',pref.lufs)}${ck('trim','Cắt lặng đầu và cuối',pref.trim)}
 ${label('Trùng tên',pick('on_conflict',[['rename','Tự đổi tên'],['skip','Bỏ qua'],['overwrite','Ghi đè']],pref.on_conflict))}
 ${label('Thư mục xuất',folder('out_dir'))}${ck('reveal_when_done','Mở khi hoàn tất',pref.reveal_when_done)}
 <div class="stretch"></div><div id="startAudio"></div></div></div>`;
}
function jobs5(){
 if(!by('startAudio'))return;
 music.forEach((a,i)=>{let p=batch.progress?.[a.id],el=by('job'+i);if(!el)return;
 el.textContent=a.error?'Lỗi':p?({done:'✓ Hoàn tất',running:Math.round(p.percent)+'%',error:'Lỗi',skipped:'Bỏ qua',cancelled:'Đã hủy'}[p.status]||'Chờ'):'Chờ';
 el.title=a.error||p?.message||'';el.classList.toggle('good',p?.status==='done');if(p?.status==='done')a.output=p.message});
 const html=batch.running?`<div class="flex">${btn('pauseAudio',batch.paused?'Tiếp tục':'Tạm dừng','hot stretch')}${btn('cancelAudio','Hủy')}</div>`:btn('start','Chuyển đổi ('+music.length+')','hot wide');
 if(by('startAudio').dataset.state!==html){by('startAudio').innerHTML=html;by('startAudio').dataset.state=html}
}

const docArgs=()=>({mode:pref.docMode,format:pref.fmt.toLowerCase(),sizing:pref.edge==='dpi'?{kind:'dpi',dpi:pref.dpi}:pref.edge==='custom'?{kind:'canvas',width:pref.dw,height:pref.dh}:{kind:'long_edge',pixels:+pref.edge}});
const pagesFor=d=>pref.docMode==='images'?d.images:pref.docMode==='media'?d.media:d.pages;
const tile=(d,i,k='pages')=>`<img data-page="${i}" data-kind="${k}" alt="Trang ${i+1}" ${d.cache[k+i]?'src="'+d.cache[k+i]+'"':''}>`;
function fontReport(d){
 const r=d?.report;
 if(!r?.renderer)return '';
 const lines=[];
 if(r.notice)lines.push(r.notice);
 if(r.missing.length)lines.push('Thiếu font '+r.missing.join(', ')+'. Có thể bị thay kiểu chữ hoặc xuống dòng.');
 if(r.bundled.length)lines.push((r.renderer==='PowerPoint'?'PowerPoint có thể thay font chưa cài trên Mac. Bản LibreOffice có sẵn ':'Font đi kèm HS File · ')+r.bundled.join(', '));
 const note=lines.join(' ');
 return '<div class="fontReport"><div class="spread"><b>'+esc(r.renderer)+'</b>'+btn('compareFont',r.renderer==='PowerPoint'?'Thêm bản LibreOffice':'Thêm bản PowerPoint','flat')+'</div>'+
 (note?'<div class="fontNote '+(r.missing.length||r.notice||r.renderer==='PowerPoint'?'warn':'')+'" role="status">'+esc(note)+'</div>':'')+'</div>'
}
let pptId=null,pptPage=0,pptRange=false,pptDone=null;
const pdfItems=()=>docs.filter(d=>/\.pdf$/i.test(d.path)&&!d.offline);
const currentPdf=()=>pdfItems().find(d=>d.id===pptId)||pdfItems()[0];
const pptTile=(d,i)=>tile(d,i).replace('<img','<img data-doc="'+playlist.indexOf(d)+'"');
function pptPanel(){
 const d=currentPdf(),count=d?.pages.length||0;
 const index=clamp(pptPage,0,Math.max(0,count-1));
 const start=Math.max(0,Math.min(index-1,count-4));
 const thumbnails=count?Array.from({length:Math.min(4,count)},(_,i)=>{
  const page=start+i;
  return row('pptPage',page,page===index,pptTile(d,page)+'<small>'+Number(page+1)+'</small>')
 }).join(''):'';
 const resolution=pick('pptEdge',[[1280,'Nhẹ · 1280 px'],[1920,'Full HD · 1920 px'],[2560,'Cao · 2560 px']],pref.pptEdge||2560);
 const sources=pdfItems().map(item=>row('pptSelect',item.id,item===d,
  '<span class="ext">PDF</span><div class="documentSourceText"><b title="'+esc(base(item.path))+'">'+esc(base(item.path))+'</b><small>'+item.pages.length+' trang</small></div>')).join('');
 const filename=d?.pptName??(d?base(d.path).replace(/\.pdf$/i,'.pptx'):'');
 return `<div class="grid pdfPpt">
 <div class="col rail">${title('Tệp PDF')}${btn('addPdfPpt','＋ Thêm PDF')}<div class="list documentSources">${sources}</div></div>
 <div class="col"><h2>Xem trước</h2>
 ${count?`<div class="screen">${pptTile(d,index)}</div>
 <div class="spread pptPager">${btn('pptPage','‹','',index-1)}<b>Trang ${index+1} / ${count}</b>${btn('pptPage','›','',index+1)}</div>
 <div class="pageStrip pptThumbs">${thumbnails}</div>`:empty('slides','Thả PDF để xem trước')}</div>
 <div class="col side"><h2>Xuất PowerPoint</h2>
 ${label('Trang xuất',pick('pptRange',[['all','Tất cả'+(count?' '+count+' trang':'')],['some','Chọn trang']],pptRange?'some':'all'))}
 ${pptRange?`<input id="pptPages" data-key="pptPages" aria-label="Số trang xuất" placeholder="Ví dụ 1-5, 8" value="${esc(d?.pptPages||'')}">`:''}
 ${label('Chất lượng ảnh',resolution)}
 ${label('Thư mục xuất',folder('directory'))}
 ${label('Tên tệp',`<input id="pptName" data-key="pptName" aria-label="Tên tệp PowerPoint" value="${esc(filename)}" maxlength="205">`)}
 <small>Mỗi trang PDF thành một slide ảnh.</small>
 ${exporting?btn('cancelExport','Hủy xuất','danger'):count?btn('exportPptx','Xuất PPTX','hot wide'):'<button class="hot wide" disabled>Xuất PPTX</button>'}
 ${pptDone?`<small class="ell" title="${esc(pptDone.path)}">Đã xuất ${pptDone.count} slide · ${esc(base(pptDone.path))}</small>${btn('reveal','Mở thư mục xuất')}`:''}</div></div>`
}
async function exportPptx(){
 if(exporting)return;
 const item=currentPdf();
 if(!item?.pages.length)return;
 const selection=pptRange?by('pptPages')?.value.trim():null;
 if(pptRange&&!selection)throw Error('Nhập trang cần xuất, ví dụ 1-5, 8.');
 const filename=by('pptName')?.value.trim();
 if(!filename)throw Error('Nhập tên tệp PPTX.');
 const directory=pref.directory||await native('pick_folder');
 if(!directory||exporting)return;
 pref.directory=directory;savePrefs();
 item.pptName=filename;
 if(pptRange)item.pptPages=selection;
 pptDone=null;exporting=true;draw();
 try{
  const result=await native('document_export_pptx',{id:item.id,directory,filename,edge:+pref.pptEdge||2560,selection});
  if(result.cancelled){notify('Đã hủy xuất PowerPoint');return}
  pptDone=result;notify('Đã xuất '+result.count+' slide · '+base(result.path))
 }finally{exporting=false;draw()}
}
function docPanel(){
 const d=currentDoc(),pages=d?pagesFor(d):[],select=pref.docMode==='pages';
 return `<div class="grid"><div class="col rail">${title('Tệp nguồn')}${plus()}<div class="list documentSources">${docs.map((x,i)=>row('document',i,i===docIndex,`<span class="ext">${esc(x.path.split('.').pop().toUpperCase())}</span><div class="documentSourceText"><b title="${esc(base(x.path))}">${esc(base(x.path))}</b><small>${x.pages.length} trang</small></div>`)).join('')}</div>${d?btn('remove','Bỏ tệp'):''}</div>
 <div class="col">${d?`<div>${title(base(d.path),btn('slides','Trình chiếu'))}<small>${d.pages.length} trang · ${d.images.length} ảnh nhúng · ${d.media.length} video / âm thanh</small></div>
 ${fontReport(d)}
 ${d.page_error?'<p class="warn">'+esc(d.page_error)+'</p>':''}
 ${d.media.length&&select?'<p class="warn">Ảnh tĩnh không phát video nhúng.</p>':''}
 ${pref.docMode==='media'?d.media.map((v,i)=>row('embedded',i,false,ic('play')+esc(v.name)+' · '+(v.bytes/1e6).toFixed(1)+' MB')).join(''):`<div class="tiles">${pages.map((x,i)=>`<label>${tile(d,i,pref.docMode)}<span class="flex">${select?`<input type="checkbox" data-pagepick="${i}" ${d.skip.has(i)?'':'checked'}>`:''}${select?'Trang':'Ảnh'} ${i+1} ${d.layout[i]?.media?.length&&select?' · Video':''}</span></label>`).join('')}</div>`}
 ${pages.length?'':'<p class="muted">Không có nội dung phù hợp.</p>'}`:empty('slides','Thả PDF, Word hoặc PowerPoint')}</div>
 <div class="col side"><h2>Nội dung xuất</h2>${[['pages','Từng trang'],['images','Ảnh nhúng gốc'],['media','Video và âm thanh']].map(([k,s])=>btn('docMode',(k===pref.docMode?'◉  ':'○  ')+s,k===pref.docMode?'hot':'',k)).join('')}
 ${select?`<hr><h3>Định dạng</h3>${seg('fmt',['PNG','JPG'],pref.fmt)}
 ${label('Kích thước',pick('edge',[[1920,'Cạnh dài 1920 px'],[3840,'Cạnh dài 3840 px'],['dpi','Theo DPI'],['custom','Canvas tùy chỉnh']],pref.edge))}
 ${pref.edge==='custom'?`<div class="flex">${field('dw',pref.dw,1,16384)}×${field('dh',pref.dh,1,16384)}</div>`:pref.edge==='dpi'?field('dpi',pref.dpi,24,600):''}${btn('choosePages','Chọn tất cả / Bỏ chọn')}`:''}
 ${ck('allDocs','Xuất tất cả tệp và trang',pref.allDocs)}${label('Thư mục xuất',folder('directory'))}<div class="stretch"></div>
 ${exporting?btn('cancelExport','Hủy xuất','danger'):btn('export',pref.allDocs?'Xuất tất cả tệp':'Xuất '+(pages.length-(select&&d?d.skip.size:0))+' mục','hot wide')}
 ${pref.directory?btn('reveal','Mở thư mục xuất'):''}${select?btn('sendDXV','Xuất và đưa vào DXV3'):''}</div></div>`;
}
const layout=d=>d?.layout[page]?.media||[];
function transitionControls(){
 const buttons=[['cut','Cut'],['fade','Fade'],['source','Theo file']].map(([k,label])=>
  '<button data-act="slideMode" data-n="'+k+'" aria-pressed="'+(pref.slideMode===k)+'" class="'+(pref.slideMode===k?'hot':'')+'">'+label+'</button>').join('');
 return '<div class="slideFX"><div class="segments" role="group" aria-label="Chuyển trang">'+buttons+'</div>'+
  (pref.slideMode==='fade'?field('slideFade',pref.slideFade,.1,10,.1)+' giây':'')+'</div>'
}
function slides(){
 const d=currentDoc(),pg=session?.kind===3,ppt=d&&/\.pptx?$/i.test(d.path),nativePPT=ppt&&pref.engine==='PowerPoint gốc';
 return `<div class="grid showDesk">${rail()}<div class="col center">
 ${heading(base(d?.path))}
 ${fontReport(d)}
 ${d?.page_error?'<p class="warn">'+esc(d.page_error)+'</p>':''}
 <div class="screen">${d?.pages.length?(d.still?tile(d,page).replace('<img','<img id="stillLook"'):tile(d,page)):empty('slides','Thêm video, ảnh hoặc tài liệu')}</div>
 ${d?`<div class="spread"><small>${esc(d.path.split('.').pop().toUpperCase())}</small><b>Trang ${page+1} / ${d.pages.length}</b></div>
 <div class="pageStrip">${d.pages.map((x,i)=>row('page',i,i===page,tile(d,i)+'<span>'+pad(i+1)+'</span>',pg&&session.doc===d&&session.page===i)).join('')}</div>
 <div class="flex wrap paging">${btn('prev','← Trang trước')}${btn('next','Trang sau →','hot')}${nativePPT?'':transitionControls()}</div>
 <div class="flex paging autoSlide">${ck('slideAuto','Tự chuyển',pref.slideAuto)}${field('interval',pref.interval,1,3600)} giây</div>
 ${pg&&(session.path||session.options.scroll)?`<div class="slideMedia"><div class="spread"><b id="embedLabel"></b><span id="clock5"></span></div>${transport(true)}</div>`:''}
 <details><summary>Media · Thu phóng</summary>${ppt?seg('engine',['HS Player','PowerPoint gốc'],pref.engine):''}
 ${nativePPT?`${btn('ppt','Mở PowerPoint')}<small>Bật trình chiếu cửa sổ trong PowerPoint, sau đó chọn cửa sổ. PowerPoint tự phát tiếng và điều khiển slide.</small>${btn('scan','Tìm cửa sổ')}${pick('window',[[0,'Chọn cửa sổ'],...(status.windows||[]).map(x=>[x.id,x.name])],pref.window)}`:
 `${ppt?ck('autoMedia','Tự phát video nhúng',pref.autoMedia):''}${!ppt?ck('scroll','Cuộn dọc khi chiếu',pref.scroll):''}${layout(d).length?label('Media nhúng',pick('track',[[0,'Chỉ ảnh'],...layout(d).map((x,i)=>[i+1,x.name.split('/').pop()])],d.track??1)):''}${ck('next','Chuyển trang khi hết video',pref.next)}`}
 ${pg&&!session.win?'<div class="flex"><label>Zoom<input aria-label="Zoom" id="pageZoom" type="range" data-reset-value="1" min="1" max="4.5" step=".01" value="'+(session.zoom||1)+'"></label><label>Cuộn<input id="pan" aria-label="Cuộn" type="range" min="-3000" max="3000" value="'+(session.pan||0)+'"></label></div>':''}</details>`:''}${d?.still?clipProperties(d):''}${coming()}</div>${monitor()}</div>`;
}
let observer;
function syncRailSelection(){
 const railNode=root.querySelector('.showDesk .rail');
 if(!railNode)return;
 for(const node of railNode.querySelectorAll('.item.sel,.item.live'))node.classList.remove('sel','live');
 for(const [item,className] of [[selected(),'sel'],[liveItem(),'live']]){
  if(item)railNode.querySelector('[data-act=cue][data-n="'+playlist.indexOf(item)+'"]')?.classList.add(className);
 }
 for(const head of railNode.querySelectorAll('.groupHead')){
  const group=groups[head.dataset.group],playing=session?.group===group;
  head.classList.toggle('chosen',targetGroup===group);
  head.closest('.playlistGroup')?.classList.toggle('chosen',targetGroup===group);
  const label=head.querySelector('[data-group-status]');
  label.hidden=!playing&&queued!==group;
  label.classList.toggle('red',playing);label.textContent=playing?'●':'Tiếp';
 }
}
function draw({keepRail=false,keepCenter=false}={}){
 keepRail=keepRail&&mode===2&&!camView&&!!root.querySelector('.showDesk .rail');
 keepCenter=keepRail&&keepCenter;
 saveShow();
 if(!mode)return;
 const popup=by('showPop'),focus=popup?.contains(document.activeElement)?document.activeElement:null;
 warmSlide();
 const oldClip=root.querySelector('.clipProperties[open]')?.dataset.entry;
 const openDetails=[...root.querySelectorAll('details[open]:not(.clipProperties) summary')].map(el=>el.textContent);
 let saved=[...root.querySelectorAll('.col,.tracks,.rail .list')].map(x=>x.scrollTop);
 let resume=preview.parentElement&&!preview.paused;
 const stats=by('machineStats');
 const top=mode===1?`<div class="bar">${['DXV3','Nhạc','PDF · Word · PPT','PDF → PowerPoint'].map((x,i)=>btn('sub',x,i===sub?'hot':'',i)).join('')}<div class="stretch"></div>${sub===1?btn('folderMusic','Thư mục')+plus():''}</div>`:'';
 const footer=`<span id="studioMessage"></span><b id="liveStatus"></b><div id="statsSlot"></div>${session?btn('stop','Dừng Program','danger'):''}`;
 if(keepRail){
  if(!keepCenter){
   const view=document.createElement('template');
   view.innerHTML=deck('');
   root.querySelector('.showDesk .center').replaceWith(view.content.querySelector('.center'));
  }
  root.querySelector('.showDesk .outputs').outerHTML=monitor();
  root.querySelector('.feedback').innerHTML=footer;
  syncRailSelection();
 }else{
  root.innerHTML=top+(mode===1?sub===1?audioPanel():sub===3?pptPanel():docPanel():camView?cameraDesk():mode===2?deck():slides())+
   '<div class="feedback">'+footer+'</div>';
 }
 root.querySelectorAll('details summary').forEach(el=>{if(openDetails.includes(el.textContent))el.parentElement.open=true});
 const clipPanel=root.querySelector('.clipProperties');
 if(clipPanel&&clipPanel.dataset.entry===oldClip)clipPanel.open=true;
 if(stats)by('statsSlot').replaceWith(stats);
 if(by('outMonitor')){programImage.hidden=!programMonitorRate();by('outMonitor').replaceWith(programImage)}
 if(popup&&mode>=2){root.append(popup);focus?.focus()}
 paintCamera();notify(msg,tabError);jobs5();
 root.querySelectorAll('.col,.tracks,.rail .list').forEach((x,i)=>x.scrollTop=saved[i]||0);
 if(mode===3){
  const tile=root.querySelector('.pageStrip .sel');
  if(tile)tile.parentElement.scrollLeft=tile.offsetLeft-tile.parentElement.clientWidth/2+tile.offsetWidth/2;
 }
 if(mode>=2){
  const sel=root.querySelector('.rail .item.sel');
  if(sel){const list=sel.closest('.rail .list'),b=sel.getBoundingClientRect(),r=list.getBoundingClientRect();
   if(b.top<r.top)list.scrollTop+=b.top-r.top;else if(b.bottom>r.bottom)list.scrollTop+=b.bottom-r.bottom}
 }
 if(!keepCenter&&(mode===2&&!inspectingProgram&&!camView||mode===1&&sub===1)){
  if(by('display'))mountPV();else{webVideo.hidden=true;root.append(webVideo)}
  preview.hidden=mode===1;loadMedia(source(),resume).catch(fail);
 }else if(!keepCenter)preview.pause();

 if(by('wave')&&!keepCenter)paintWave((mode===3||inspectingProgram?session?.item:source())?.wave);
 if(!keepCenter&&inspectingProgram&&mode===2&&by('film'))for(const src of session?.item?.film||[]){if(src){let im=new Image();im.src=src;by('film').append(im)}}
 if(mode===3&&by('film'))by('film').hidden=true;
 if(mode===3&&session?.kind===3&&session?.path&&session.item?.audio!=='—'&&!session.item?.wave){const item=session.item;api('wave',{path:item.path,duration:item.seconds}).then(arr=>{item.wave=arr;if(mode===3&&item===session?.item)paintWave(arr)}).catch(fail)}
 applyClipPreview();
 observer?.disconnect();
 if(typeof IntersectionObserver!=='undefined'){
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting)continue;
    const image=entry.target;
    observer.unobserve(image);
    if(image.dataset.art!=null){
     const i=+image.dataset.art,item=videos[i];
     if(item&&!item.art)art(item,i).catch(fail)
    }else loadPage(image,playlist[image.dataset.doc]||currentDoc()).catch(fail)
   }
  },{rootMargin:'140px'});
  root.querySelectorAll('img[data-page]:not([src]),img[data-art]:not([src])').forEach(el=>observer.observe(el));
 }else if(mode>=2){
  root.querySelectorAll('.rail img[data-art]:not([src])').forEach(el=>{
   const i=+el.dataset.art;if(videos[i])art(videos[i],i).catch(fail)
  })
 }
 refresh();
}
let chain=Promise.resolve();
function serialWork(f){const p=chain.then(f);chain=p.catch(()=>{});return p}
async function loadPage(el,d){
 let {page:i,kind:k}=el.dataset;if(!d)return;
 let key=k+i;
 await serialWork(async()=>{if(!el.isConnected)return;
 if(d.still){d.url??=api('access',{path:d.path}).then(path=>window.__TAURI__.core.convertFileSrc(path));el.src=d.cache[key]=await d.url;return}
 if(!d.cache[key])d.cache[key]=(await native('document_preview',{id:d.id,index:+i,settings:{mode:k,format:'png',sizing:{kind:'long_edge',pixels:720}}})).url;
 el.src=d.cache[key]});
}
async function art(v,i){
 if(v.pending)return;v.pending=true;
 try{v.art=await serialWork(()=>api('thumb',{path:v.path,time:Math.min(1,v.seconds/4)}));if(v.art&&videos[i]===v)root.querySelectorAll('[data-art="'+i+'"]').forEach(el=>el.src=v.art)}finally{v.pending=false}
}
function paintWave(arr){
 let c=by('wave');if(!c)return;let ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);if(!arr)return;
 ctx.fillStyle='#20dfd1';let max=Math.max(100,...arr);
 arr.forEach((v,i)=>{let h=Math.max(1,100*v/max);ctx.fillRect(i,(110-h)/2,1,h)});
}
// AVFoundation fallback is a separate local player, with no broadcast route.
const pvImage=document.createElement('img');pvImage.alt='Preview';
let pvTail=Promise.resolve(),pvState={},pvVersion=0,pvBusy=false;
function pvSend(op,args={}){
 const epoch=pvVersion;
 const run=pvTail.then(()=>api(op,{...args,preview:true})).then(r=>{
  if(epoch!==pvVersion)return;
  if(r.error)throw Error(r.error);
  pvState=r;
  if(r.thumb)pvImage.src='data:image/jpeg;base64,'+r.thumb;
 });
 pvTail=run.catch(fail);return pvTail
}
const localPV={
 get parentElement(){return pvImage.parentElement},
 get currentTime(){return pvState.time||0},set currentTime(time){pvSend('seek',{time})},
 get duration(){return pvState.duration||source()?.seconds||0},
 get paused(){return !!(pvState.paused||pvState.ended)},get ended(){return pvState.ended},
 set playbackRate(speed){pvSend('adjust',{speed})},set loop(loop){pvSend('adjust',{loop})},
 play(){return pvSend('play')},pause(){if(!this.paused)pvSend('pause')}
};
function mountPV(){
 if(by('display'))by('display').replaceChildren(preview===localPV?pvImage:webVideo);
 applyClipPreview()
}
function closePV(){
 if(preview===localPV){pvVersion++;pvSend('stop');preview=webVideo;pvImage.removeAttribute('src');pvState={}}
}
async function localPreview(v,path){
 if(activePreview!==path||mode!==2||inspectingProgram)return;
 webVideo.pause();webVideo.onerror=null;webVideo.removeAttribute('src');webVideo.load();
 const version=previewVersion;
 previewReady=false;pvVersion++;preview=localPV;pvState={paused:true};mountPV();
 await pvSend('take',{path,title:base(path),config:{w:960,h:540,route:'Preview',name:'Preview',fit:'Fit',uid:'',pair:0,delay:0,fps:30},volume:webVideo.muted?0:webVideo.volume,startPaused:true,speed:pref.speed,time:v.position??v.in??0,in:v.in||0,out:v.out||0,loop:pref.loop});
 if(version===previewVersion&&activePreview===path&&preview===localPV&&pvState.title){
  finishPreviewLoad(null);notify('Preview · AVFoundation')
 }
}
let previewReady=false,queuedPreviewSeek=null;
function timelineDuration(pg){
 return pg?(status.duration||0):((previewReady&&Number.isFinite(preview.duration)?preview.duration:0)||source()?.seconds||source()?.duration_sec||0)
}
function finishPreviewLoad(initial){
 previewReady=true;
 const requested=queuedPreviewSeek;
 queuedPreviewSeek=null;
 if(requested?.version===previewVersion)seekTo(requested.time,false).catch(fail);
 else if(initial!=null)preview.currentTime=initial;
 refresh()
}
for(const event of ['timeupdate','seeking','seeked','pause','play']){
 webVideo.addEventListener(event,()=>{if(preview===webVideo&&by('scrub'))refresh()})
}
async function loadMedia(v,resume=false){
 if(!v){closePV();preview.pause();preview.removeAttribute('src');activePreview=null;return}
 const path=v.comparing?v.output:v.path;
 if(activePreview!==path){
  const version=++previewVersion;previewReady=false;queuedPreviewSeek=null;preview.pause();activePreview=path;
  const canonical=await api('access',{path});if(version!==previewVersion)return;
  closePV();mountPV();
  if(mode===2&&(v.nativeOnly||v.size>268435456)){
   await localPreview(v,path)
  }else{
   webVideo.onloadedmetadata=()=>{if(version===previewVersion&&activePreview===path)finishPreviewLoad(v.position??v.in??0)};
   webVideo.onerror=()=>{
    if(version!==previewVersion||activePreview!==path)return;
    if(mode===2){v.nativeOnly=true;localPreview(v,path).catch(fail)}
    else notify('Không xem trực tiếp được nguồn này. Hãy kiểm tra codec.',true)
   };
   webVideo.src=window.__TAURI__.core.convertFileSrc(canonical);
  }
 }
 preview.playbackRate=pref.speed;
 if(resume)preview.play().catch(()=>{});
 if(by('film')&&mode===2){
  const film=by('film');
  for(let i=0;i<10;i++){let image=new Image();film.append(image);v.film??=[];
   serialWork(async()=>{if(!film.isConnected)return;if(!preview.paused)await new Promise(r=>setTimeout(r,160));if(!film.isConnected)return;v.film[i]??=await api('thumb',{path,time:v.seconds*(i+.2)/10});if(v.film[i])image.src=v.film[i]}).catch(fail)}
 }
 if(!v.wave&&!v.analyzing&&v.audio!=='—'){
  v.analyzing=true;
  try{v.wave=await api('wave',{path,duration:v.seconds||v.duration_sec})}finally{v.analyzing=false}
 }
 if(source()===v&&!inspectingProgram)paintWave(v.wave)
}
function programTime(t){
 if(!session?.item?.out)return time(t);
 const ms=Math.round(t*1000);
 return time(ms/1000)+(ms%1000?'.'+String(ms%1000).padStart(3,'0').replace(/0+$/,''):'')
}
function programBounds(){
 const d=status.duration||0,v=session?.item;
 const end=Math.min(v?.out||d,d),start=clamp(v?.in||0,0,end);
 return {start,end,span:end-start}
}
async function applyTrim(v,reset=false,rewind=false){
 const lo=v.in||0,hi=v.out||v.seconds;
 const trim={in:lo,out:hi,reset};
 saveShow();
 refresh();
 if(activePreview===(v.comparing?v.output:v.path)){
  if(preview===localPV){
   await pvSend('adjust',{trim,seq:pvState.seq});
   if(rewind)await pvSend('seek',{time:lo})
  }else if(preview.readyState>0&&(reset||rewind||preview.currentTime>=hi||preview.currentTime<lo)){
   preview.currentTime=lo
  }
 }
 const live=session;
 if(live?.item===v&&!pending){
  const applied=await api('adjust',{trim,seq:live.seq});
  if(applied.error)throw Error(applied.error);
  if(session===live&&applied.seq===live.seq){
   Object.assign(live.options,{in:lo,out:reset?0:hi});
   status=applied;refresh()
  }
 }
}
function refresh(){
 if(!mode)return;
 syncGrade();syncClipLook();
 let pg=mode===3||mode===2&&inspectingProgram;
 const duration=timelineDuration(pg);
 let t=(pg?status.time:previewReady?preview.currentTime:0)||0;
 if(!pg&&queuedPreviewSeek?.version===previewVersion)t=queuedPreviewSeek.time;
 const mask=by('trimMask');
 if(mask){
  const v=mode===2&&!pg?source():null;
  const key=v?.seconds&&(v.in||v.out)?[v.seconds,v.in,v.out].join('/'):'';
  if(mask.dataset.range!==key){
   mask.dataset.range=key;mask.hidden=!key;
   if(key){
    mask.style.setProperty('--lo',(v.in||0)/v.seconds*100+'%');
    mask.style.setProperty('--hi',(v.out||v.seconds)/v.seconds*100+'%')
   }
  }
 }
 const scrub=by('scrub'),scrubbing=!!scrub&&scrubDrag?.control===scrub;
 if(seekLock&&seekLock.owner===(pg?session:activePreview))t=seekLock.time;
 if(scrub&&!scrubbing)scrub.value=duration?clamp(t/duration,0,1):0;
 if(!scrubbing&&by('clock5')&&!by('timeEdit')){
  const text=time(t)+' / '+time(duration)+'  ·  −'+time(Math.max(0,duration-t));
  if(by('clock5').textContent!==text)by('clock5').textContent=text
 }
 if(!scrubbing&&by('needle'))by('needle').style.left=(duration?clamp(t/duration*100,0,100):0)+'%';
 const play=by('playButton'),idle=pg?status.paused||status.ended:preview.paused;
 if(play){
  const glyph=idle?'▶':'Ⅱ';
  if(play.textContent!==glyph)play.textContent=glyph;
  play.title=idle?(pg&&status.ended?'Phát lại':'Phát'):'Tạm dừng'
 }
 if(by('embedLabel'))by('embedLabel').textContent=status.ended?'Phát lại video':status.paused?'Video nhúng · Nhấn ▶ để phát':'Video nhúng';
 if(by('onAir')){
  by('onAir').textContent=!session?'':status.error?'LỖI':status.black?'MÀN ĐEN':status.freeze?'FREEZE':status.ended?'ĐÃ HẾT':status.paused?'TẠM DỪNG':'ĐANG PHÁT';
  const bar=by('pgSeek'),{start,end,span}=programBounds();
  bar.hidden=!(session&&span>0);
  const at=clamp(bar.dataset.drag?start+bar.value*span:seekLock&&seekLock.owner===session?seekLock.time:status.ended?end:status.time||0,start,end);
  if(!bar.hidden&&!bar.dataset.drag)bar.value=(at-start)/span;
  bar.style.setProperty('--played',(+bar.value*100)+'%');
  by('pgTime').textContent=bar.hidden?'':(at===end?programTime(at):time(at))+' / '+programTime(end);
  bar.setAttribute('aria-valuetext',programTime(at));
  const toggle=root.querySelector('[data-act=liveToggle]');
  const label=status.paused||status.ended?'Phát':'Tạm dừng';
  if(toggle&&toggle.textContent!==label)toggle.textContent=label;
  for(const button of root.querySelectorAll('[data-act=freeze]')){
   const text=status.freeze?'Bỏ giữ hình':'Freeze';
   if(button.textContent!==text)button.textContent=text;
   button.classList.toggle('hot',!!status.freeze);
   button.title='Giữ khung hình Program trong khi clip và âm thanh tiếp tục chạy';
   button.setAttribute('aria-pressed',String(!!status.freeze));
  }
 }
 if(by('outputReading'))by('outputReading').textContent=measuredOutput();
 if(by('renderReading'))by('renderReading').textContent='Render '+(session&&Number.isFinite(status.fps)?status.fps+' FPS':'—');
 if(by('liveStatus'))by('liveStatus').textContent=session?`● ${status.route==='Program'?'Program nội bộ':(status.route||'Program')+' · '+(status.clients||0)+' nhận'} · ${status.route==='Display'?measuredOutput()+' FPS đầu ra':(status.fps||0)+' fps render'} · ${status.drop||0} rớt`:'';
 for(let k of ['L','R'])if(by('meter'+k))by('meter'+k).style.width=clamp(100*Math.sqrt(status[k]||0),0,100)+'%';
 monitorUpdate();
 for(let id of ['program'])if(by(id)&&session){
 let im=by(id);im.hidden=false;im.style.visibility=status.black?'hidden':'visible';if(status.thumb&&im.dataset.frame!==String(status.frameID)){im.dataset.frame=status.frameID;im.src='data:image/jpeg;base64,'+status.thumb;}
 }
 if(!seekLock&&!pg&&mode===2&&!preview.paused){const v=source();if(v?.out&&t>=v.out&&preview!==localPV){preview.pause();if(pref.loop){preview.currentTime=v.in||0;preview.play()}}}
}
async function add(paths,preferPowerpoint=true,compare=false,dest=targetGroup){
 if(!paths?.length)return;
 if(mode>=2&&dest)dest.closed=false;
 const here=mode,section=sub,before=playlist.length;let issues=0;
 if(!here)return addReal(false,paths);
 if(here===1&&section===1){
  const rows=await native('convert_probe',{paths,recursive:true});
  for(const r of rows)if(!music.some(x=>x.id===r.id))music.push(r);
  notify('Đã đọc '+rows.length+' file');draw();return
 }
 for(const path of paths){
  try{
   if(here===1&&section===3){
    if(!/\.pdf$/i.test(path))throw Error('Chọn tệp PDF để chuyển sang PowerPoint.');
    const existing=pdfItems().find(item=>item.path===path);
    if(existing){pptId=existing.id;pptPage=0;continue}
   }
   notify('Đang đọc '+base(path));
   if(here===1&&!/\.(pptx?|docx?|pdf)$/i.test(path))throw Error('Chọn PDF, Word hoặc PowerPoint');
   const d=await readEntry(path,preferPowerpoint);
   d.group=here>=2&&groups.includes(dest)?dest:null;
   registerEntry(d);playlist.push(d);saveShow();
   if(isDoc(d)&&!d.still){
    if(here===1){docIndex=docs.length-1;page=0;if(section===3){pptId=d.id;pptPage=0;}}
    if(pref.docMode==='images')d.images=await native('document_images_info',{id:d.id});
    if(d.page_error)throw Error(d.page_error);
    if(d.mediaError)throw Error(d.mediaError);
    if(d.report?.renderer){
     const r=d.report;
     if(r.missing.length||r.notice||r.renderer==='PowerPoint'&&r.bundled.length)issues++;
     notify(r.renderer+' · '+base(path)+(issues?' · Kiểm tra thông báo font':'') ,!!issues);
     continue
    }
   }
   notify('Đã mở '+base(path));
  }catch(e){fail(e)}
 }
 if(issues&&paths.length>1)notify(issues+' tài liệu có cảnh báo. Chọn từng tệp để xem font.',true);
 if(compare&&mode===here&&playlist.length>before&&here>=2)return cue(playlist.at(-1));
 if(here>=2&&mode>=2&&playlist.length>before){filter='Tất cả';if(!camView&&(!before||!selected()))return cue(playlist[before])}
 draw()
}

async function command(op,data={}){
 const result=await api(op,data);if(!result.error)status=result;
 if(result.error)throw Object.assign(Error(result.error),{mediaFailed:!!result.mediaFailed});refresh();return result
}
function configure(){
 const {route,name,w,h,fps,fit,zoom,zoomX,zoomY,x,y,angle,uid,pair,delay}=pref;
 const geometry={fit,zoom,zoomX,zoomY,x,y,angle};
 const audio={uid,pair,delay};
 if(route==='Màn hình'){
  const d=displays.find(x=>x.id===pref.display);
  if(d)return {route:'Display',display:d.id,w:d.w,h:d.h,refreshLimit:d.fps,fps:outputRate(d.fps),...geometry,...audio,grade:pref.outputGrade};
  return {route:'Program',name:'Program',w,h,fps:outputRate(),...geometry,...audio}
 }
 return {route,name:name.trim()||'HS File',w,h,fps,...geometry,...audio}
}
let outputConfigRequested=false,outputConfigBusy=false;
function queueOutputConfig(){
 outputConfigRequested=true;
 flushOutputConfig().catch(fail)
}
async function flushOutputConfig(){
 if(outputConfigBusy||pending||!outputConfigRequested)return;
 outputConfigRequested=false;
 const active=session;
 if(!active)return;
 const config={...configure(),clip:liveItem()?.look};
 if(JSON.stringify(config)===JSON.stringify(active.options.config))return;
 outputConfigBusy=true;
 try{
  const result=await api('config',{config,seq:active.seq});
  if(session!==active)return;
  if(result.error)throw Error(result.error);
  if(result.seq!==active.seq)return;
  active.options.config=config;
  status=result;draw()
 }finally{
  outputConfigBusy=false;
  if(outputConfigRequested)queueOutputConfig()
 }
}
// Reuse the in-flight render if TAKE arrives during preloading.
const prepared=new Map();
function prepareSlide(d,index,track,edge){
 if(d.still)return Promise.resolve({slide:d.path});
 const key=[d.id,index,track,edge].join('/');
 if(prepared.has(key))return prepared.get(key);
 const args={id:d.id,index,edge};
 const media=d.layout[index]?.media?.[track-1];
 const promise=Promise.all([native('slide',{...args,op:'render'}),(async()=>{
  if(!media)return {};
  if(media.index==null)throw Error('Media liên kết ngoài. Chọn PowerPoint gốc hoặc chỉ ảnh.');
  const path=await native('slide',{...args,index:media.index,op:'track'});
  return {path,box:media.rect,item:{path,...await call('info',{path})}}
 })()]).then(([slide,src])=>({slide,...src}));
 prepared.set(key,promise);
 if(prepared.size>24)prepared.delete(prepared.keys().next().value);
 promise.catch(()=>prepared.delete(key));return promise
}
function slideEdge(){const d=pref.route==='Màn hình'&&displays.find(x=>x.id===pref.display);return d?Math.max(d.w,d.h):Math.max(pref.w,pref.h)}
let warmTimer,warmGeneration=0;
async function stagePage(d,index,track,edge){
 if(!d?.pages[index])return;
 const ready=await prepareSlide(d,index,track,edge);
 if(ready.slide)await api('preload',{slide:ready.slide})
}
function warmSlide(){
 clearTimeout(warmTimer);
 const d=currentDoc(),index=page,generation=++warmGeneration,live=session;
 const previewDoc=mode===3&&d&&!(pref.engine==='PowerPoint gốc'&&/\.pptx?$/i.test(d.path));
 warmTimer=setTimeout(async()=>{
  const edge=slideEdge(),tasks=[];
  if(live?.doc&&!live.win)tasks.push([live.doc,live.page+1,1]);
  if(previewDoc)tasks.push([d,index,d.track??1],[d,index+1,1]);
  const seen=new Set();
  for(const [doc,i,track] of tasks){
   if(generation!==warmGeneration)return;
   const key=doc.id+'/'+i+'/'+track;
   if(seen.has(key))continue;
   seen.add(key);
   try{await stagePage(doc,i,track,edge)}catch{/* TAKE reports foreground errors. */}
  }
 },40)
}
let programLoopQueue=Promise.resolve();
function syncProgramLoop(){
 const active=session;
 if(!active?.path)return;
 const update=programLoopQueue.then(async()=>{
  if(session!==active)return;
  const loop=!!pref.loop&&!active.group&&!queued;
  if(active.options.loop===loop)return;
  const result=await api('adjust',{loop,seq:active.seq});
  if(result.error)throw Error(result.error);
  if(session===active&&result.seq===active.seq)active.options.loop=loop;
 });
 programLoopQueue=update.catch(()=>{});
 return update
}
let takeVersion=0;
async function take(kind=mode,index=kind===2?videoIndex:page,d=currentDoc(),automatic=false,group=null,direct=false){
 if(pending||![2,3].includes(kind))return;
 pending=true;
 const version=++takeVersion,previous=liveItem(),previewBefore=selected(),wasInspecting=inspectingProgram;
 try{
  let item=kind===2?videos[index]:null,title='',path='',slide='',box=[],win=0;
  let start=item?.in||0;
  const overlap=automatic&&session?.autoFade>0;
  if(kind===2){
   if(!item)throw Error('Hãy chọn video trước');
   if((item.in||0)>=(item.out||item.seconds))throw Object.assign(Error('Điểm Out phải sau In'),{mediaFailed:true});
   path=item.path;title=base(path);
   if(!automatic&&!direct&&!inspectingProgram&&path===activePreview)start=seekLock?.owner===path?seekLock.time:preview.currentTime;
   if(item.in!=null||item.out!=null||start>=(item.out||item.seconds)-.05)start=item.in||0;
  }else{
   if(!d)throw Error('Hãy chọn tài liệu');
   title=base(d.path)+' · '+pad(index+1)+' / '+d.pages.length;
   if(!group&&pref.engine==='PowerPoint gốc'&&/\.pptx?$/i.test(d.path)){
    win=+pref.window;if(!win)throw Error('Chọn cửa sổ trình chiếu PowerPoint');
    title='PowerPoint · '+base(d.path)
   }else{
    if(!d.pages[index])throw Error('Không có trang');
    notify('Đang chuẩn bị trang '+(index+1));
    const ready=await prepareSlide(d,index,d.track??1,slideEdge()).catch(error=>{
     throw Object.assign(Error(error?.message||String(error)),{mediaFailed:true})
    });
    slide=ready.slide;path=ready.path||'';box=ready.box||[];item=ready.item||null;
   }
  }
  const transition=slide&&pref.slideMode==='source'&&session?.doc===d&&session.page!==index?d.layout[index]?.transition:null;
  const slideFade=pref.slideMode==='fade'?pref.slideFade:transition?.seconds??0;
  const config={...configure(),clip:(kind===2?item:d)?.look};
  const options={path,slide,box,title,transition,overlap,startPaused:!!(!group&&slide&&path&&!pref.autoMedia),scroll:kind===3&&!path&&!win&&pref.scroll?durationFor(d,index):0,time:start,window:win,config,volume:pref.volume,speed:pref.speed,fade:overlap?session.autoFade:kind===3?slideFade:pref.fade,loop:group?false:pref.loop,in:item?.in||0,out:item?.out||0};
  if(version!==takeVersion)return;
  if(!automatic&&!direct&&!preview.paused){preview.pause();if(preview===localPV)await pvTail}
  const result=await command('take',options);
  if(version!==takeVersion){await command('stop');return}
  if(!automatic&&!direct)preview.pause();
  // Keep Program visible until the next decoded frame is ready.
  if(!group)queued=null;
  session={kind,group,item,doc:kind===3?d:null,page:index,title,path,win,seq:result.seq,at:Date.now(),options};
  syncProgramLoop()?.catch(fail);
  let keepRail=mode===2&&!camView&&kind===2;
  if(automatic&&!camView&&mode>=2&&selected()===previous&&previous!==(kind===2?item:d)){
   if(keepRail)videoIndex=index;
   else cue(kind===2?item:d);
  }
  inspectingProgram=false;
  if(!direct&&mode===3&&kind===3&&d===currentDoc()&&(!automatic||page===index||d!==previous)){page=Math.min(index+1,d.pages.length-1);d.track=undefined;}
  if(kind===2&&!automatic&&!direct&&mode===2)videoIndex=index;
  notify('Program · '+title);draw({keepRail,keepCenter:keepRail&&!wasInspecting&&selected()===previewBefore})
 }finally{pending=false}
}
async function stop(){
 queued=null;
 ++takeVersion;
 await command('stop');session=null;clearMonitor();inspectingProgram=false;notify('Đã ngắt hình và tiếng');draw()
}
function stepItem(delta,live){
 const list=ordered(),i=list.indexOf(live?liveItem():selected()),x=list[i+delta];
 if(i<0||!x)return;
 if(!live)return cue(x);
 return isDoc(x)?take(3,delta>0?0:x.pages.length-1,x,true):take(2,videos.indexOf(x),null,true)
}
async function advance(delta,live){
 if(live&&delta===1&&session&&[2,3].includes(session.kind))return advanceAutomatically(session);
 if(live&&session&&(session.group||queued))return followGroup(delta);
 if(!live&&camView)return;
 const kind=live?session?.kind:mode;
 if(kind===3){
  const d=live?session.doc:currentDoc();if(!d)return;
  const target=(live?session.page:page)+delta;
  if(target<0||target>=d.pages.length)return stepItem(delta,live);
  if(live)return take(3,target,d,true);
  page=target;d.track=undefined
 }else if(kind===2){
  return stepItem(delta,live)
 }else if(kind===1){audioIndex=clamp(audioIndex+delta,0,Math.max(music.length-1,0))}
 preview.pause();draw()
}
async function exportDocs(dxv){
 if(exporting)return;const d=currentDoc();if(!d)return;
 if(!pref.directory)await action('directory');
 if(!pref.directory)return;
 const items=pref.allDocs?docs:[d],settings=docArgs();
 const selection=!pref.allDocs&&settings.mode==='pages'?d.pages.map((_,i)=>i).filter(i=>!d.skip.has(i)):[];
 if(!pref.allDocs&&settings.mode==='pages'&&!selection.length)throw Error('Chưa chọn trang');
 exporting=true;draw();
 try{
  let paths=[],count=0;
  for(const item of items){
   const r=await native('document_export',{ids:[item.id],settings,directory:pref.directory,selection});
   if(r.cancelled){notify('Đã hủy xuất');return}
   if(r.errors.length)throw Error(r.errors.join(' · '));
   count+=r.count;
   if(dxv&&r.directory)paths.push(...await api('rendered',{path:r.directory}))
  }
  notify('Đã xuất '+count+' mục vào '+pref.directory);
  if(paths.length){tab(0);await addReal(false,paths)}
 }finally{exporting=false;draw()}
}
async function action(id,n,remoteCommand=false){
 let pg=remoteCommand||mode===3||mode===2&&inspectingProgram;
 const current=source(),d=currentDoc();
 switch(id){
 case 'imageStep':{
  const [scope,key,delta]=n.split('/');
  editImageValue(scope,key,null,+delta);return
 }
 case 'clipFit':case 'resetClipLook':{
  const item=selected();if(!item)return;
  if(id==='resetClipLook')delete item.look;
  else item.look={...neutralTransform,...item.look,fit:n};
  saveShow();applyClipPreview();syncClipLook();
  const panel=root.querySelector('.clipProperties');
  if(panel){
   panel.outerHTML=clipProperties(item);
   root.querySelector('.clipProperties').open=true
  }
  return
 }
 case 'resetGrade':setGrade(defaultGrade);savePrefs();return;
 case 'resetTransform':moveOutput(neutralTransform);savePrefs();return;
 case 'closePop':by('showPop')?.remove();return;
 case 'railView':
  if(railViews.some(([key])=>key===n))pref.railView=n;
  break;
 case 'captureDock':pref.captureDockClosed=!(pref.captureDockClosed??railView()!=='large');break;
 case 'offline':return missingMenu(playlist[+n]);
 case 'forgetEntry':{
  const slot=playlist[+n];
  if(slot?.offline==='missing')playlist.splice(+n,1);
  break
 }
 case 'retryEntry':case 'linkEntry':{
  const x=playlist[+n];
  if(x?.offline!=='missing')return;
  const path=id==='retryEntry'?x.path:(await api('open'))?.[0];
  if(!path)return;
  x.offline='loading';draw();
  try{await reopenEntry(x,path);saveShow();notify('Đã kết nối lại '+base(path));return cue(x)}
  catch(err){x.offline='missing';draw();throw err}
 }
 case 'groupNew':return folderForm(null);
 case 'renameGroup':return folderForm(groups[n]);
 case 'fold':targetGroup=groups[n];targetGroup.closed=!targetGroup.closed;break;
 case 'ungrouped':targetGroup=null;break;
 case 'groupMenu':return groupMenu(n,one('[data-group="'+n+'"]'));
 case 'inGroup':targetGroup=groups[n];targetGroup.closed=false;draw();return action('add');
 case 'runGroup':return runGroup(groups[n]);
 case 'repeatGroup':groups[n].loop=!groups[n].loop;break;
 case 'onceGroup':{
  const g=groups[n];g.loop=false;
  if(session?.group!==g){notify(g.name+' sẽ dừng sau một lượt');break}
  queued=null;notify('Sẽ dừng khi hết '+g.name);break
 }
 case 'queueGroup':{
  const g=groups[n];
  if(!playable(g).length)throw Error('Thư mục trống');
  if(!session)return runGroup(g);
  if(session.kind===4||session.win)throw Error('Nguồn trực tiếp không có điểm kết thúc. Chọn Phát ngay.');
  queued=queued===g?null:g;
  await syncProgramLoop();
  session.advanced=false;notify(queued?'Tiếp theo · '+g.name:'Đã hủy phát tiếp theo');break
 }
 case 'dissolve':{
  const g=groups[n];if(session?.group===g)throw Error('Thư mục đang phát');
  for(const x of members(g))x.group=null;
  if(targetGroup===g)targetGroup=null;if(queued===g)queued=null;
  groups.splice(+n,1);break
 }
 case 'cameras':return action('pickCam',cams.includes(null)?cams.indexOf(null):camView?cam.slot:0);
 case 'pickCam':{
  camSlot=+n;
  if(cams[camSlot]?.switching)return;
  if(liveInput(cams[camSlot]))throw Error('Chuyển Program sang nguồn khác trước');
  camDevices=(await api('cameraList')).devices||[];
  if(mode<2)return;
  pop('<b>Capture '+letters[camSlot]+'</b>'+(camDevices.map((c,i)=>cams.some(x=>x&&x.slot!==camSlot&&x.uid===c.uid)?'':btn('cameraOpen',esc(c.name),'',i)).join('')||'<small>Không có nguồn khác</small>')+btn('pickCam','Tải lại','',camSlot),
  one('.camSlots [data-act=pickCam][data-n="'+camSlot+'"]')||one('[data-act=cameras]'));return
 }
 case 'cameraOpen':{
  const slot=camSlot,c=camDevices[n];if(cams[slot]?.switching)return;
  const r=await api('cameraOpen',{uid:c.uid,slot});if(r.error)throw Error(r.error);
  cams[slot]={...c,slot,start:Date.now()};return action('cameraPV',slot)
 }
 case 'cameraSuspendIdle':{
  const candidates=idleCaptureSources();let count=0;
  for(const c of candidates)if(await suspendCapture(c))count++;
  if(count)notify('Đã tạm tắt '+count+' nguồn Capture. Bấm ô nguồn để bật lại.');
  draw();return
 }
 case 'cameraSuspend':{
  const c=cams[n];if(!c)return;
  if(liveInput(c))throw Error('Nguồn này đang phát trên Program');
  if(await suspendCapture(c))notify('Đã tạm tắt Capture '+letters[c.slot]);
  draw();return
 }
 case 'cameraPV':if(!cams[n]||!await resumeCapture(cams[n]))return;if(cam&&+n===pairSlot&&cam!==cams[n])pairSlot=cam.slot;cam=cams[n];preview.pause();closePV();activePreview=null;previewVersion++;camView=true;inspectingProgram=false;return tab(2);
 case 'cameraOff':{
  const c=n===''?cam:cams[n];
  if(!c||c.switching||pending)return;
  if(liveInput(c))throw Error('Chuyển Program sang nguồn khác trước');
  c.switching=true;
  try{
   const r=await api('cameraClose',{slot:c.slot});if(r.error)throw Error(r.error);
   if(cams[c.slot]!==c)return;
   cams[c.slot]=null;
   if(cam===c){cam=null;camView=false}
   if(['pip','split'].includes(camLayout)&&(!cam||!otherCam()))camLayout='single';
   notify('Đã xóa Capture '+letters[c.slot]);
  }finally{c.switching=false}
  break
 }
 case 'layoutCam':
  if(['pip','split'].includes(n)&&!partners().length)throw Error('Chọn thêm nguồn Capture thứ hai');
  camLayout=n;break;
 case 'pairCam':{
  const list=partners();pairSlot=list[(list.indexOf(otherCam())+1)%list.length].slot;break
 }
 case 'cornerCam':corner=(corner+1)%4;break;
 case 'sizeCam':ratio=ratio===.3?.4:ratio===.4?.5:ratio===.5?.2:.3;break;
 case 'camReset':cameraEdit(null,true);return;
 case 'camCut':case 'camFade':pref.captureMode=id==='camCut'?'cut':'fade';break;
 case 'cameraBack':camView=false;break;
 case 'compareFont':if(d?.report?.renderer)return add([d.path],d.report.renderer!=='PowerPoint',true);return;
 case 'reloadDevices':return reloadDevices(true);
 case 'sub':sub=+n||1;preview.pause();tab(+n?1:0);return;
 case 'addPdfPpt':return add(await api('openPdf'));
 case 'pptSelect':pptId=+n;pptPage=0;break;
 case 'pptPage':pptPage=clamp(+n,0,Math.max(0,(currentPdf()?.pages.length||1)-1));break;
 case 'exportPptx':return exportPptx();
 case 'add':{const dest=targetGroup;return add(await api('open'),true,false,dest)}
 case 'folderMusic':{let path=await native('pick_folder');if(path)return add([path]);return}
 case 'cue':return cue(playlist[+n]);
 case 'markKv':{
  const item=playlist[+n];
  if(!item||item.offline||isDoc(item)&&!item.still)return;
  const previous=kvItem();
  if(previous)delete previous.kv;
  if(previous===item){notify('Đã bỏ đánh dấu Kv');draw();return}
  item.kv=true;
  playlist.splice(playlist.indexOf(item),1);
  playlist.unshift(item);
  notify('Kv · '+base(item.path));draw();
  one('.rail .list').scrollTop=0;return
 }
 case 'takeKv':{
  const item=kvItem();
  if(!item||item.offline||pending)return;
  if(item===liveItem()&&!status.ended&&!status.black)return;
  return isDoc(item)?take(3,0,item,false,null,true):take(2,videos.indexOf(item),null,false,null,true)
 }
 case 'slideMode':pref.slideMode=n;break;
 case 'filter':filter=n;break;
 case 'screens':return scanDisplays();
 case 'route':pref.route=n;if(n==='Màn hình')scanDisplays().catch(fail);queueOutputConfig();break;
 case 'liveNext':case 'livePrev':return advance(id==='liveNext'?1:-1,true);
 case 'liveToggle':return programPlayback('togglePlayback');
 case 'monitor':if(session?.kind===4){
  const extra=session.options.second;
  camLayout=session.options.cameraGrid?'grid':extra?.layout||'single';
  if(extra){pairSlot=cams.findIndex(c=>c?.uid===extra.camera);corner=extra.corner;ratio=extra.ratio}
  return action('cameraPV',cams.findIndex(c=>c?.uid===session.options.camera))
 }if(session?.doc){cue(session.doc);page=session.page;draw()}return;
 case 'up':case 'down':{
  const list=members(current?.group||null),i=playlist.indexOf(current),j=playlist.indexOf(list[list.indexOf(current)+(id==='up'?-1:1)]);
  if(i<0||!playlist[j])return;
  [playlist[i],playlist[j]]=[playlist[j],playlist[i]];break
 }
 case 'track':preview.pause();audioIndex=+n;break;
 case 'document':docIndex=+n;page=0;if(pref.docMode==='images')currentDoc().images=await native('document_images_info',{id:currentDoc().id});break;
 case 'page':page=+n;d.track=undefined;break;
 case 'slides':stillDoc=null;filter='Tất cả';page=0;tab(3);return;
 case 'pg':camView=false;if(session?.kind!==2)throw Error('Program chưa phát video');preview.pause();videoIndex=videos.indexOf(session.item);return tab(2,true);
 case 'pv':inspectingProgram=false;break;
 case 'previousLive':if(session?.kind===3&&session.doc===d&&session.page>0&&!session.win)return advance(-1,true);return;
 case 'take':if(camView)return takeCamera();if(inspectingProgram&&!remoteCommand)throw Error('Chọn Preview để TAKE');return take();
 case 'detach':pref.display='';queueOutputConfig();break;
 case 'stop':return stop();
 case 'resetTrim':{
  const v=source();if(!v)return;
  delete v.in;delete v.out;delete v.position;
  const fields=root.querySelector('.trimFields');
  if(fields)fields.outerHTML=trimFields(v);
  await applyTrim(v,true);notify('Đã bỏ In và Out · Phát toàn bộ video');return
 }
 case 'freeze':case 'black':if(!session)throw Error('Program chưa phát');await command(id);break;
 case 'play':case 'pause':return programPlayback(id);
 case 'toggle':if(pg)return programPlayback('togglePlayback');
 if(preview.paused){if(!activePreview)return;if(preview.ended||current?.out&&preview.currentTime>=current.out-.03)preview.currentTime=current?.in||0;await preview.play()}else preview.pause();return;
 case 'back':case 'forward':return seekTo((pg?status.time:preview.currentTime)+(id==='back'?-5:5),pg);
 case 'prev':case 'previous':case 'next':return advance(id==='next'?1:-1,remoteCommand||pg&&mode===2);
 case 'loop':
  pref.loop=!pref.loop;preview.loop=pref.loop;savePrefs();draw();
  await syncProgramLoop();return;
 case 'mute':{
  if(pg){await setProgramVolume(pref.volume?0:(pref.lastVolume||.65));savePrefs()}
  else setPreviewVolume(webVideo.muted?(webVideo.volume||lastPreviewVolume):webVideo.volume,!webVideo.muted);
  notify((pg?!pref.volume:webVideo.muted)?'Đã tắt tiếng':'Đã bật tiếng');return
 }
 case 'fit':pref.fit=n;queueOutputConfig();break;
 case 'engine':case 'fmt':pref[id]=n;break;
 case 'format':pref.format=n.toLowerCase();pref.quality='original';break;
 case 'docMode':pref.docMode=n;if(d&&n==='images')d.images=await native('document_images_info',{id:d.id});break;
 case 'choosePages':if(d)d.skip=d.skip.size?new Set():new Set(d.pages.map((_,i)=>i));break;
 case 'embedded':{const path=await native('slide',{id:d.id,index:+n,edge:0,op:'track'});if(d.media[n].kind==='video'){tab(2);videoIndex=videos.length}else{sub=1;tab(1);audioIndex=music.length}return add([path])}
 case 'export':case 'sendDXV':return exportDocs(id==='sendDXV');
 case 'cancelExport':return native('document_cancel_export');
 case 'reveal':return native('document_reveal',{directory:pref.directory});
 case 'out_dir':case 'directory':{const path=await native('pick_folder');if(path)pref[id]=path;break}
 case 'removeEntry':return removeEntry(playlist[+n]);
 case 'remove':case 'clear':{
  if(mode>=2)return removeEntry(selected());
  if(mode===1&&sub===1){if(batch.running)return;await native('convert_clear',{ids:(id==='clear'?music:[current]).map(x=>x.id)});music=await native('convert_files');audioIndex=0}
  else{if(session?.doc===d||exporting||videos.some(x=>x.path.includes('/hs-document-'))||music.some(x=>x.path.includes('/hs-document-')))throw Error('Tài liệu đang được dùng');await native('document_close',{ids:[d.id]});docs.splice(docIndex,1);docIndex=page=0}
  if(sub!==1){const i=playlist.indexOf(d);if(i>=0)playlist.splice(i,1)}
  preview.pause();break
 }
 case 'start':if(!music.length)throw Error('Thêm file trước');if(!pref.out_dir)await action('out_dir');if(!pref.out_dir)return;
 if(pref.on_conflict==='overwrite'&&!confirm('Ghi đè các bản xuất trùng tên?'))return;
 await native('convert_start',{options:pref,fileIds:music.map(x=>x.id)});batch=await native('convert_snapshot')||{};notify('Đang chuyển đổi');break;
 case 'pauseAudio':return native(batch.paused?'convert_resume':'convert_pause');
 case 'cancelAudio':return native('convert_cancel');
 case 'compare':if(!current?.output)throw Error('Chưa có bản xuất');current.comparing=!current.comparing;current.position=preview.currentTime;break;
 case 'ppt':return api('ppt',{path:d.path});
 case 'scan':await command('scan');notify('Đang tìm cửa sổ PowerPoint');setTimeout(()=>command('status').then(draw).catch(fail),1200);return;
 case 'remote':remote=await api('remote',{enable:!remote,port:pref.port});notify(remote?'MIDI HS File · OSC 127.0.0.1:'+pref.port:'Đã tắt MIDI / OSC');break;
 }
 savePrefs();draw()
}
let seekLock=null,seekQueue=Promise.resolve(),seekRevision=0;
async function seekTo(t,pg){
 const owner=pg?session:activePreview,duration=timelineDuration(pg);
 if(!owner||!duration||!Number.isFinite(t))return;
 const clip=pg?session?.item:mode===2?source():null;
 const end=Math.min(clip?.out||duration,duration);
 const time=clamp(t,Math.min(clip?.in||0,end),end);
 if(!pg&&!previewReady){
  queuedPreviewSeek={version:previewVersion,time};refresh();return
 }
 const lock=seekLock={time,owner};
 refresh();
 try{
  if(pg){
   seekRevision++;
   const send=seekQueue.then(async()=>{
    if(owner!==session||pending||seekLock!==lock)return;
    const r=await api('seek',{time});
    if(r.error)throw Error(r.error);
    if(owner===session&&r.seq===owner.seq)status=r
   });
   seekQueue=send.catch(()=>{});await send
  }else if(preview===localPV)await pvSend('seek',{time});
  else preview.currentTime=time
 }finally{
  if(pg)seekRevision++;
  if(seekLock===lock)seekLock=null;
  refresh()
 }
}
let toggles=Promise.resolve(),programTransport=Promise.resolve();
let controlVersion=0,programControlsPending=0;
function programPlayback(op){
 const target=session;
 if(!target)return;
 controlVersion++;programControlsPending++;
 const request=programTransport.then(async()=>{
  if(session!==target)return;
  const result=await api(op,{seq:target.seq});
  if(session!==target||result.seq!==target.seq)return;
  if(result.error)throw Error(result.error);
  status=result;refresh()
 }).finally(()=>{controlVersion++;programControlsPending--});
 programTransport=request.catch(()=>{});
 return request
}
function toggleTransport(){
 if(mode===3||inspectingProgram){programPlayback('togglePlayback')?.catch(fail);return}
 const version=previewVersion,view=mode;
 toggles=toggles.then(async()=>{
  if(version!==previewVersion||view!==mode||inspectingProgram)return;
  await action('toggle');refresh()
 }).catch(fail)
}
root.addEventListener('pointerdown',e=>{
 const b=e.target.closest('#playButton');
 if(b&&e.button===0)b.setPointerCapture?.(e.pointerId)
});
function editClock(){
 const clock=by('clock5');if(!clock||by('timeEdit')||mode!==2)return;
 const pg=inspectingProgram,input=document.createElement('input');
 input.id='timeEdit';input.type='text';input.value=clock.textContent.slice(0,8);
 input.setAttribute('aria-label','Giờ:phút:giây');
 input.onkeydown=e=>{
  if(e.key==='Escape'){input.blur();return}
  if(e.key!=='Enter')return;
  e.preventDefault();e.stopPropagation();
  const m=/^(\d+):([0-5]\d):([0-5]\d)$/.exec(input.value.trim());
  if(!m){notify('Nhập dạng 00:24:46',true);return}
  seekTo(+m[1]*3600 + +m[2]*60 + +m[3],pg).catch(fail);input.blur()
 };
 input.onblur=()=>{input.remove();refresh()};
 clock.replaceChildren(input);input.focus();input.select()
}
root.onclick=e=>{if(e.target.id==='clock5')return editClock();const b=e.target.closest('[data-act]');if(b?.dataset.act==='toggle'){toggleTransport();return}if(b){if(b.closest('#showPop'))by('showPop').remove();action(b.dataset.act,b.dataset.n).catch(fail)}};
let scrubDrag=null;
function scrubPosition(drag,x){
 const rect=drag.control.getBoundingClientRect();
 if(rect.width<1)return;
 const fraction=clamp((x-rect.left)/rect.width,0,1);
 drag.control.value=fraction;
 const needle=by('needle'),clock=by('clock5');
 if(needle)needle.style.left=fraction*100+'%';
 if(clock&&!by('timeEdit'))clock.textContent=time(fraction*timelineDuration(drag.pg))
}
root.addEventListener('pointerdown',event=>{
 if(event.target.id!=='scrub'||event.button!==0)return;
 const pg=mode===3||inspectingProgram,owner=pg?session:activePreview;
 if(!owner||!timelineDuration(pg))return;
 event.preventDefault();
 event.target.focus({preventScroll:true});
 event.target.setPointerCapture?.(event.pointerId);
 scrubDrag={control:event.target,pointer:event.pointerId,pg,owner,version:previewVersion};
 scrubPosition(scrubDrag,event.clientX)
});
root.addEventListener('pointermove',event=>{
 if(scrubDrag?.pointer===event.pointerId&&scrubDrag.control===event.target)scrubPosition(scrubDrag,event.clientX)
});
function endScrub(event,apply=false){
 const drag=scrubDrag;
 if(drag?.pointer!==event.pointerId)return;
 scrubDrag=null;
 if(apply&&drag.control.isConnected&&(drag.pg?session===drag.owner:activePreview===drag.owner&&previewVersion===drag.version)){
  scrubPosition(drag,event.clientX);
  seekTo(+drag.control.value*timelineDuration(drag.pg),drag.pg).catch(fail)
 }else refresh()
}
root.addEventListener('pointerup',event=>endScrub(event,true));
root.addEventListener('lostpointercapture',event=>endScrub(event));
root.addEventListener('pointercancel',event=>endScrub(event));
root.addEventListener('pointercancel',e=>{if(e.target.id==='pgSeek'){delete e.target.dataset.drag;refresh()}});
let lastPreviewVolume=.25;
function syncVolumeControls(pg,level,muted){
 const transport=by('vol');
 const transportIsProgram=mode===3||inspectingProgram;
 const controls=[transportIsProgram===pg?transport:null,pg?by('pgVol'):null];
 for(const control of controls){
  if(!control)continue;
  control.value=level;
  const percent=Math.round(level*100)+'%';
  control.setAttribute('aria-valuetext',percent);
  const readout=by(control.id+'Percent');
  if(readout)readout.textContent=percent;
 }
 if(transportIsProgram===pg){
  const button=root.querySelector('[data-act=mute]');
  if(button){
   button.innerHTML=volumeIcon(muted);
   button.setAttribute('aria-pressed',String(muted));
  }
 }
}
function setPreviewVolume(level,muted=level===0){
 if(level>0)lastPreviewVolume=level;
 webVideo.volume=level;
 webVideo.muted=muted;
 if(preview===localPV)pvSend('adjust',{volume:muted?0:level});
 syncVolumeControls(false,level,muted);
}
let programVolumeRequest=Promise.resolve();
function setProgramVolume(level){
 pref.volume=level;
 if(level>0)pref.lastVolume=level;
 syncVolumeControls(true,level,level===0);
 const target=session;
 programVolumeRequest=programVolumeRequest.catch(()=>{}).then(async()=>{
  if(!target||session!==target||pref.volume!==level)return;
  const result=await api('adjust',{volume:level});
  if(result.error)throw Error(result.error);
 });
 return programVolumeRequest;
}
root.oninput=e=>{
 const clipScope=e.target.dataset.clipSlider;
 if(clipScope){editImageValue(clipScope,e.target.dataset.n,+e.target.value,0,false);return}
 const gradeKey=e.target.dataset.gradeSlider;
 if(gradeKey){setGrade({[gradeKey]:gradeValue(gradeKey,+e.target.value)});return}
 if(e.target.hasAttribute('data-cam-number'))return cameraEdit(e.target,false)
 if(e.target.dataset.slide){
  const k=e.target.dataset.slide,n=+e.target.value
  moveOutput({[k]:transformValue(k,isZoom(k)?n/100:n)})
  return
 }
 if(e.target.id==='pgSeek'){e.target.dataset.drag='1';refresh();return}
 const t=e.target,pg=mode===3||inspectingProgram;
 if(t.id==='pan'||t.id==='pageZoom'){session[t.id==='pan'?'pan':'zoom']=+t.value;api('adjust',{[t.id]:+t.value}).catch(fail)}
 if(t.id==='scrub'){
  if(by('needle'))by('needle').style.left=t.value*100+'%';
  if(by('clock5'))by('clock5').textContent=time(t.value*timelineDuration(pg));
 }
 if(t.id==='pgVol'||t.id==='vol'&&pg)setProgramVolume(+t.value).catch(fail);
 else if(t.id==='vol')setPreviewVolume(+t.value);
};
root.onchange=e=>{
 if(e.target.dataset.clipSlider){saveShow();return}
 const pptKey=e.target.dataset.key;
 if(pptKey==='pptRange'){pptRange=e.target.value==='some';draw();return}
 if(pptKey==='pptName'||pptKey==='pptPages'){const d=currentPdf();if(d)d[pptKey]=e.target.value;return}
 if(pptKey==='pptEdge'){pref.pptEdge=+e.target.value;savePrefs();return}
 const {gradeSlider,imageField,n}=e.target.dataset;
 if(gradeSlider){savePrefs();return}
 if(imageField){
  const value=e.target.value.trim()&&Number.isFinite(+e.target.value)?+e.target.value:null;
  editImageValue(imageField,n,value);return
 }
 if(e.target.hasAttribute('data-cam-number'))return cameraEdit(e.target,true)
 if(e.target.dataset.key==='captureFade'){
  const t=e.target;
  if(!t.value||!t.checkValidity()){t.value=pref.captureFade;return}
  pref.captureFade=+t.value;savePrefs();return
 }
 if(e.target.dataset.slide){savePrefs();return}
 if(e.target.closest('.moveBox')&&e.target.type==='number'){
  const t=e.target,k=t.dataset.key
  if(!t.value||!t.checkValidity()){t.value=pref[k];return}
  moveOutput({[k]:+t.value});savePrefs();return
 }
 if(e.target.id==='pgSeek'){
  delete e.target.dataset.drag;
  if(!pending){const {start,span}=programBounds();seekTo(start+e.target.value*span,true).catch(fail)}
  return
 }
 const t=e.target,k=t.dataset.key,d=currentDoc();
 if(t.id==='pgVol'||t.id==='vol'){
  if(t.id==='pgVol'||mode===3||inspectingProgram)savePrefs();
  return
 }
 if(k==='in'||k==='out'){
  const v=source(),n=+t.value,lo=k==='in'?n:v.in||0,hi=k==='out'?n:v.out||v.seconds;
  if(!t.value||lo<0||hi<=lo||hi>v.seconds+.0005||lo>=v.seconds){
   t.value=v[k]??(k==='in'?0:+v.seconds.toFixed(3));notify('Cần 0 ≤ In < Out ≤ '+v.seconds.toFixed(3)+' giây',true);return
  }
  v[k]=Math.min(n,v.seconds);
  applyTrim(v,false,k==='in').then(()=>notify('Đã áp dụng · In '+lo+' s · Out '+(+hi.toFixed(3))+' s')).catch(fail);
  return
 }
 if(k==='videoMode'){
  pref.fade=t.value==='Fade'?pref.fadeTime:0;
  t.nextElementSibling.hidden=!pref.fade;savePrefs();return
 }
 if(k==='fadeTime'){
  if(!t.value||!t.checkValidity()){t.value=pref.fadeTime;return}
  pref.fadeTime=+t.value;if(pref.fade)pref.fade=pref.fadeTime;savePrefs();return
 }
 if(k==='outputFPS'){
  pref.outputFPS=+t.value;savePrefs();queueOutputConfig();return
 }
 if(k==='monitorRate'){pref.monitorRate=+t.value;savePrefs();if(by('outMonitor'))by('outMonitor').hidden=!programMonitorRate();return}
 if(k==='fileFilter'){filter=t.value;draw();return}
 if(t.id==='scrub'){
  const pg=mode===3||inspectingProgram;
  seekTo(t.value*timelineDuration(pg),pg).catch(fail);return
 }
 if(t.dataset.pagepick!=null){d.skip[t.checked?'delete':'add'](+t.dataset.pagepick);draw();return}
 if(!k)return;
 if(t.type==='number'&&!t.checkValidity()){t.reportValidity();return}
 let value=t.type==='checkbox'?t.checked:t.value;
 if(k==='document'){action(k,value).catch(fail);return}
 if(k==='preset'){let size=value==='src'?source()?.res:value;if(size?.includes('×'))[pref.w,pref.h]=size.split('×').map(Number)}
 else if(k==='track')d.track=+value;
 else pref[k]=typeof pref[k]==='number'&&Number.isFinite(+value)||['edge','fps','pair','hz','speed','fade','window'].includes(k)&&Number.isFinite(+value)?+value:value;
 if(k==='slideFade'&&(!Number.isFinite(pref.slideFade)||pref.slideFade<.1)){t.value=pref.slideFade=.5}
 if(k==='uid')pref.pair=0;
 if(k==='speed'){if(inspectingProgram||mode===3)api('adjust',{speed:pref.speed}).catch(fail);else preview.playbackRate=pref.speed}
 if(['display','name','preset','w','h','fps','uid','pair','delay'].includes(k))queueOutputConfig();
 savePrefs();if(['display','slideMode','uid','preset','edge','track','allDocs'].includes(k))draw()
};
document.addEventListener('keydown',e=>{
 if(by('showPop')||!mode||e.target.closest('input,select,textarea')||by('dialog')?.open)return;
 if(e.target.id==='clock5'&&e.key==='Enter'){e.preventDefault();editClock();return}
 const key={ArrowLeft:'prev',ArrowRight:'next',Enter:'take',' ':mode===3&&!session?.path?'take':'toggle'}[e.key];
 if(key){e.preventDefault();if(!e.repeat){if(key==='toggle')toggleTransport();else action(key).catch(fail)}}
});
function autoCandidates(live){
 const current=live.doc||live.item, group=live.group;
 const candidates=[];
 if(live.doc?.pages[live.page+1])candidates.push({item:current,group,page:live.page+1});
 const list=group?playable(group):queued?[current]:ordered();
 const index=list.indexOf(current);
 const append=(items,folder)=>items.forEach(item=>candidates.push({item,group:folder,page:0}));
 if(index>=0)append(list.slice(index+1),group);
 if(queued)append(playable(queued),queued);
 else if(group?.loop&&index>=0)append(list.slice(0,index+1),group);
 return candidates
}
function autoCandidateKey(item,page){
 return JSON.stringify([item.path,isDoc(item)?page:0])
}
async function advanceAutomatically(live,mediaFailed=false){
 let version=takeVersion;
 const failures=mediaFailed?new Set(live.autoFailures):new Set();
 if(mediaFailed)failures.add(autoCandidateKey(live.doc||live.item,live.page));
 for(const {item,group,page} of autoCandidates(live)){
  if(session!==live||pending||takeVersion!==version)return;
  const key=autoCandidateKey(item,page);
  if(failures.has(key))continue;
  try{
   if(isDoc(item))await take(3,page,item,true,group);
   else await take(2,videos.indexOf(item),null,true,group);
   if(session===live)return;
   if(group&&session?.group===group&&group===queued){queued=null;syncRailSelection()}
   if(session)session.autoFailures=failures;
   return
  }catch(error){
   if(!error.mediaFailed)throw error;
   if(session!==live||takeVersion!==version+1)return;
   failures.add(key);
   live.autoFade=0;
   version=takeVersion
  }
 }
 if(session!==live)return;
 if(failures.size){notify('Đã bỏ qua '+failures.size+' mục lỗi · Không còn mục phát tiếp');return}
 if(live.group||queued)await stop()
}
function nextProgramVideo(live){
 const first=autoCandidates(live)[0]?.item;
 return first&&!isDoc(first)?first:null
}
function autoFadeReady(s,r){
 if(s.kind!==2||!(pref.next||s.group||queued)||s.options.loop||!pref.fade||r.transitioning||r.black||!r.decoded||r.error)return false;
 const end=Math.min(s.item.out||Infinity,r.duration||s.item.seconds);
 const speed=r.speed||1,left=(end-r.time)/speed;
 if(left>pref.fade+1.5)return false;
 const next=nextProgramVideo(s);
 if(!next)return false;
 const length=Math.min(pref.fade,(end-(s.item.in||0))/(2*speed),((next.out||next.seconds)-(next.in||0))/(2*pref.speed));
 if(!(length>0))return false;
 if(left<=length+1.5){
  const key=JSON.stringify([next.path,next.in||0]);
  if(s.primeKey!==key){
   s.primeKey=key;
   api('warm',{path:next.path,prime:true,in:next.in||0}).catch(()=>{if(session===s)s.primeKey=null})
  }
 }
 if(left>length+.012)return false;
 s.autoFade=length;return true
}
let lastPoll=0,checking=false,cycles=0,lastLocal=0;
async function update(){
 if(checking)return;checking=true;
 try{
  cycles++;
  await flushOutputConfig();
  if(session&&!pending&&!programControlsPending){
   const old=session,rev=controlVersion,seekRev=seekRevision;
   const monitorHz=programMonitorRate();
   const r=await api('status',{monitor:!!monitorHz&&!document.hidden&&!!(mode>=2&&by('outMonitor')),monitorHz,lastFrame:requestedFrame<0?0:requestedFrame});
   if(seekRev!==seekRevision||seekLock?.owner===old||rev!==controlVersion||programControlsPending||old.seq!==r.seq&&r.title)return;
   if(old===session&&!pending){
    old.autoFade=0;
    const lostDisplay=status.route==='Display'&&r.route==='Program';
    status=r;
    const canAdvance=pref.next||old.group||queued;
    const skipFailed=r.mediaFailed&&canAdvance&&!old.win;
    if(r.error&&!skipFailed)notify(r.error,true);
    if(lostDisplay){notify('Đã ngắt màn hình · Program vẫn chạy');scanDisplays().catch(fail);draw()}
    if(!r.title){queued=null;session=null;clearMonitor();inspectingProgram=false;notify('Đầu ra đã ngừng',true);draw()}
    else if(!old.advanced&&!old.win&&(skipFailed||!r.seeking&&!r.paused&&!r.freeze&&
     ((r.ended&&canAdvance&&old.path)||autoFadeReady(old,r)||(old.kind===3&&!old.path&&(pref.slideAuto||old.group||queued)&&r.time>=durationFor(old.doc,old.page))))){
     old.advanced=true;
     try{await advanceAutomatically(old,skipFailed)}catch(error){fail(error)}
    }
   }
  }
  if(remote&&cycles%3===0)for(const ev of await api('events')){
   const [id,v]=ev.split(':');if(id==='seek')await seekTo(+v,true);
   else if(id==='volume'){await setProgramVolume(clamp(+v,0,1));savePrefs()}
   else if(id==='speed'){pref.speed=clamp(+v,.25,4);await command('adjust',{speed:pref.speed})}
   else await action(id,null,true)
  }
  if(cycles%15===0&&(batch.running||mode===1&&sub===1)){
   const was=batch.running;batch=await native('convert_snapshot')||{};
   if(was&&!batch.running&&batch.finished)notify('Hoàn tất '+batch.finished.done+' · Lỗi '+batch.finished.error+' · Hủy '+batch.finished.cancelled);
   jobs5()
  }
  refresh()
 }finally{checking=false}
}
if(native){
 restoreShow().catch(fail);
 setInterval(()=>pollCamera().catch(fail),80);
 reloadDevices().catch(fail);
 window.__TAURI__.event?.listen('tauri://drag-drop',e=>{const p=e.payload.position,d=p&&dropTarget(document.elementFromPoint(p.x/devicePixelRatio,p.y/devicePixelRatio));add(e.payload.paths,true,false,d?d.g:targetGroup).catch(fail)}).catch(fail);
 window.__TAURI__.event?.listen('document-image-progress',e=>notify('Đang xuất '+e.payload.completed+' / '+e.payload.total)).catch(fail);
 setInterval(()=>{
  if(!mode&&!session&&!remote&&!batch.running)return;
  const local=!camView&&preview===localPV&&mode===2&&!inspectingProgram;
  if(local&&!pvBusy&&performance.now()-lastLocal>=30){
   lastLocal=performance.now();
   pvBusy=true;pvSend('status',{monitor:true,lastFrame:pvState.frameID||0}).finally(()=>{pvBusy=false;refresh()})
  }
  const active=local||session&&(mode===2||mode===3);
  const nearEnd=session?.kind===2&&(pref.next||session.group||queued)&&
   !status.paused&&!status.ended&&(Math.min(session.item.out||Infinity,status.duration||session.item.seconds)-status.time)/(status.speed||1)<pref.fade+.65;
  const interval=!active?110:nearEnd?14:(session?.kind===3||session?.kind===4)&&(status.transitioning||Date.now()-session.at<700)?14:29;
  if(performance.now()-lastPoll>=interval){lastPoll=performance.now();update().catch(fail)}
 },16)
}
window.addEventListener('DOMContentLoaded',()=>{
 const bar=document.createElement('div')
 bar.id='machineStats'
 const labels={cpu:'CPU toàn máy',ram:'RAM ước tính đang dùng, gồm bộ nhớ ứng dụng, hệ thống và bộ nhớ nén',gpu:'Mức sử dụng GPU do macOS báo cáo',fps:'FPS macOS trình chiếu khi xuất màn hình. Các tuyến khác hiển thị FPS render của Program.'}
 for(const [key,label] of Object.entries(labels)){
  const cell=document.createElement('div')
  cell.title=label
  cell.innerHTML='<span>'+key.toUpperCase()+'</span><b>—</b>'
  cell.dataset.stat=key;bar.append(cell)
 }
 (by('statsSlot')||document.body).append(bar)
 async function sample(){
  const values=await api('machineStats').catch(()=>({}))
  values.fps=session?(status.route==='Display'?status.outputFPS:status.fps):null
  for(const cell of bar.children){
   const key=cell.dataset.stat,n=values[key],valid=Number.isFinite(n)
   cell.querySelector('b').textContent=valid?n+(key==='fps'?'':'%'):'—'
   cell.title=labels[key]+(!valid?' · Không có dữ liệu':'')
   cell.classList.toggle('high',valid&&n>=90)
  }
 }
 sample().finally(function again(){setTimeout(()=>sample().finally(again),1000)})
})
})();
