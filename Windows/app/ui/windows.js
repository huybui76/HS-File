'use strict';
(()=>{
const rpc=window.hsWin.invoke
const url=path=>new URL('file://'+(path.startsWith('/')?'':'/')+path.split('/').map((part,i)=>!i&&/^[a-z]:$/i.test(part)?part:encodeURIComponent(part)).join('/')).href
let pg=null,wall=null,wallCtx,screenId,seq=0,frameID=0,last=0,encoded='',library,cancel=false
const docs=new Map(),exportsByDir=new Map()
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
const monitor=document.createElement('canvas')
const correctedWall=document.createElement('canvas')
const clock=()=>performance.now()/1000
const elapsed=()=>pg.v?pg.v.currentTime:pg.offset+(pg.paused?0:clock()-pg.start)
// Keep the selected camera running independently of playlist Preview.
const cameras=Array(4).fill(null),opening=Array(4).fill(null)
const onProgram=c=>c&&(pg?.cam===c||pg?.tiles?.some(t=>t.cam===c))
let camFrame=0
const camCanvas=document.createElement('canvas')
function releaseCamera(c){
 if(!c)return
 c.stream.getTracks().forEach(t=>t.stop())
 c.video.srcObject=null
}
function signal(c){
 return !!(c&&c.track.readyState==='live'&&!c.track.muted&&c.video.readyState>=2&&c.video.videoWidth&&clock()-c.at<1.6)
}
async function input(a){
 const slot=a.slot??0,camera=cameras[slot]
 if(!Number.isInteger(slot)||slot<0||slot>=cameras.length)return {error:'Ô Capture không hợp lệ'}
 const devices=navigator.mediaDevices
 if(a.op==='cameraList'){
  const all=await devices.enumerateDevices()
  return {devices:all.filter(x=>x.kind==='videoinput').map((x,i)=>({uid:x.deviceId||'default',name:x.label||'Camera '+(i+1)}))}
 }
 if(a.op==='cameraStatus'){
  const c=camera
  if(!c)return {}
  const {video:v,track}=c,ready=signal(c),w=v.videoWidth,h=v.videoHeight
  const result={uid:c.uid,w,h,ready,id:c.id,fps:c.fps||Math.round(track.getSettings().frameRate||0)}
  if(a.thumbnail!==false&&ready&&a.last!==c.id){
   const width=Math.min(a.compact?240:a.grid?448:800,w)
   if(camCanvas.width!==width||camCanvas.height!==Math.round(h*width/w)){
    camCanvas.width=width;camCanvas.height=Math.round(h*width/w)
   }
   camCanvas.getContext('2d').drawImage(v,0,0,width,camCanvas.height)
   result.thumb=camCanvas.toDataURL('image/jpeg',.82).split(',')[1]
  }
  return result
 }
 if(onProgram(camera))return {error:'Hãy chuyển Program sang nguồn khác trước'}
 if(opening[slot])return {error:'Đang kết nối Capture'}
 if(a.op==='cameraClose'){releaseCamera(camera);cameras[slot]=null;return {}}
 if(camera?.uid===a.uid&&signal(camera))return {}
 if(cameras.some((c,i)=>i!==slot&&c?.uid===a.uid)||opening.includes(a.uid))return {error:'Nguồn này đang dùng ở ô khác'}
 opening[slot]=a.uid
 let c
 try{
  if(camera?.uid===a.uid){releaseCamera(camera);cameras[slot]=null}
  const video=document.createElement('video')
  video.muted=true;video.playsInline=true
  const stream=await devices.getUserMedia({audio:false,video:{deviceId:a.uid==='default'?undefined:{exact:a.uid},width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60}}})
  c={video,stream,uid:a.uid,track:stream.getVideoTracks()[0],id:0,at:-Infinity}
  video.srcObject=stream
  let timeout
  try{await Promise.race([video.play(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('timeout')),8000)})])}
  finally{clearTimeout(timeout)}
  if(onProgram(camera)){releaseCamera(c);return {error:'Capture đang phát'}}
  releaseCamera(camera);cameras[slot]=c
  let begin=clock(),count=0
  function frame(){
   if(cameras[slot]!==c)return
   c.at=clock();c.id=++camFrame;count++
   if(c.at-begin>=1){c.fps=Math.round(count/(c.at-begin));begin=c.at;count=0}
   video.requestVideoFrameCallback(frame)
  }
  video.requestVideoFrameCallback(frame)
  return {}
 }catch(e){
  releaseCamera(c)
  return {error:e.name==='NotAllowedError'?'Cho phép ứng dụng máy tính dùng Camera trong cài đặt quyền riêng tư Windows.':'Không mở được Capture. Kiểm tra kết nối hoặc ứng dụng đang dùng thiết bị.'}
 }finally{opening[slot]=null}
}
window.addEventListener('pagehide',()=>cameras.forEach(releaseCamera))

// Measure Program frames actually painted, separately from the UI refresh rate.
let paintCount=0,paintEpoch=clock(),paintFps=0
function measureFrames(){
 const now=clock(),dt=now-paintEpoch
 if(dt>=.95){paintFps=Math.round(paintCount/dt);paintCount=0;paintEpoch=now}
 return pg?paintFps:0
}
window.addEventListener('DOMContentLoaded',()=>{
 const bar=document.createElement('div')
 bar.id='machineStats'
 const labels={cpu:'CPU toàn máy',ram:'Bộ nhớ vật lý đang sử dụng',gpu:'Mức sử dụng cao nhất trong các bộ xử lý của GPU',fps:'Số khung hình Program được vẽ mỗi giây'}
 for(const [key,label] of Object.entries(labels)){
  const cell=document.createElement('div')
  cell.title=label
  cell.innerHTML='<span>'+key.toUpperCase()+'</span><b>—</b>'
  cell.dataset.stat=key;bar.append(cell)
 }
 ;(document.getElementById('statsSlot')||document.body).append(bar)
 async function sample(){
  const values=await rpc('machineStats').catch(()=>({}))
  values.fps=pg?(wall?outputRate:measureFrames()):null
  for(const cell of bar.children){
   const key=cell.dataset.stat,n=values[key],valid=Number.isFinite(n)
   cell.querySelector('b').textContent=valid?n+(key==='fps'?'':'%'):'—'
   cell.title=labels[key]+(!valid?' · Không có dữ liệu':'')
   cell.classList.toggle('high',valid&&n>=90)
  }
 }
 sample();setInterval(sample,1000)
})

function layoutInputs(a){
 const grid=!!a.cameraGrid,split=a.second?.layout==='split'
 const list=grid?a.cameraGrid:[a,a.second]
 if(grid&&list.length!==4)throw Error('Cần bốn nguồn Capture')
 const seen=new Set()
 return list.map((t,i)=>{
  if(grid&&!t)return null
  const slot=cameras.findIndex(c=>c?.uid===t.camera),cam=cameras[slot]
  if(!signal(cam)||opening[slot]||seen.has(cam))throw Error('Kiểm tra tín hiệu các nguồn Capture')
  seen.add(cam)
  const r=grid||split?.5:i?t.ratio:1
  const x=grid?(i%2)*.5:split?i*.5:!i?0:t.corner&1?.03:.97-r
  const y=grid?Math.floor(i/2)*.5:split?.25:!i?0:t.corner&2?.03:.97-r
  return {cam,x,y,r,zoom:t.cameraZoom||1,dx:t.cameraX||0,dy:t.cameraY||0}
 }).filter(Boolean)
}
function paintTiles(c,w,h){
 ctx.translate(w/2+c.x,h/2+c.y);ctx.rotate(c.angle*Math.PI/180);ctx.scale(c.zoom*(c.zoomX||1),c.zoom*(c.zoomY||1));ctx.translate(-w/2,-h/2)
 for(const t of pg.tiles){
  if(!signal(t.cam))continue
  const v=t.cam.video,tw=w*t.r,th=h*t.r
  ctx.save();ctx.translate(w*t.x,h*t.y)
  ctx.beginPath();ctx.rect(0,0,tw,th);ctx.clip();ctx.fillRect(0,0,tw,th)
  const k=(c.fit==='Fill'?Math.max:Math.min)(tw/v.videoWidth,th/v.videoHeight)
  const dw=c.fit==='Stretch'?tw:k*v.videoWidth,dh=c.fit==='Stretch'?th:k*v.videoHeight
  ctx.translate(tw/2+t.dx*t.r,th/2+t.dy*t.r);ctx.scale(t.zoom,t.zoom)
  ctx.drawImage(v,-dw/2,-dh/2,dw,dh);ctx.restore()
 }
}
// Use a linear-light color matrix in the Canvas renderer, matching Program on Mac.
const colorFilters=new Map()
function renderColorFilter(id,grade){
 const cached=colorFilters.get(id)
 if(cached&&cached.grade===grade)return cached.url
 const value=(key,fallback,lo,hi)=>Number.isFinite(grade?.[key])?Math.min(hi,Math.max(lo,grade[key])):fallback
 const brightness=value('brightness',0,-100,100),contrast=value('contrast',100,0,200)/100,temp=value('temperature',0,-100,100)/100
 const red=value('red',255,0,255)/255,green=value('green',255,0,255)/255,blue=value('blue',255,0,255)/255
 if(!grade||!brightness&&contrast===1&&!temp&&red===1&&green===1&&blue===1){
  colorFilters.set(id,{grade,url:'none',matrix:cached?.matrix})
  return 'none'
 }
 let matrix=cached?.matrix
 if(!matrix){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('width','0');svg.setAttribute('height','0')
  svg.style.position='absolute'
  svg.innerHTML=`<filter id="${id}" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix"/></filter>`
  document.body.append(svg)
  matrix=svg.querySelector('feColorMatrix')
 }
 const exposure=1+brightness/100
 const gains=[red*(1+.22*temp),green,blue*(1-.22*temp)].map(gain=>gain*exposure)
 const coefficients=gains.flatMap((gain,i)=>[0,1,2].map(j=>i===j?gain*contrast:0).concat(0,gain*.18*(1-contrast)))
 matrix.setAttribute('values',[...coefficients,0,0,0,1,0].join(' '))
 const url=`url(#${id})`
 colorFilters.set(id,{grade,url,matrix})
 return url
}
function drawVideo(layer,video,c,source,w,h,filterId){
 const iw=video?.videoWidth||video?.naturalWidth,ih=video?.videoHeight||video?.naturalHeight
 if(!iw||!ih)return
 const local=c.clip||{},mode=local.fit||c.fit
 const scale=(mode==='Fill'?Math.max:Math.min)(w/iw,h/ih)
 const width=mode==='Stretch'?w:scale*iw,height=mode==='Stretch'?h:scale*ih
 layer.save()
 layer.translate(w/2+c.x+(source.camX||0),h/2+c.y+source.pan+(source.camY||0))
 layer.rotate(c.angle*Math.PI/180)
 layer.scale(c.zoom*source.zoom*(c.zoomX||1),c.zoom*source.zoom*(c.zoomY||1))
 layer.translate(local.x||0,local.y||0)
 layer.rotate((local.angle||0)*Math.PI/180)
 layer.scale((local.zoom||1)*(local.zoomX||1),(local.zoom||1)*(local.zoomY||1))
 layer.filter=renderColorFilter(filterId,local.grade)
 layer.drawImage(video,-width/2,-height/2,width,height)
 layer.restore()
}
function releaseOutgoing(){
 if(pg?.outgoing){pg.outgoing.v.pause();pg.outgoing=null}
}
let outputFrames=0,outputRate=null,outputAt=clock(),nextDraw=0
let wallPreviewFrame=canvas,paintGeneration=0,correctedAt=-1,correctedGrade;
function paint(){
 if(!pg)return
 const {pic,config:c}=pg,v=pg.cam?.video||pg.v
 const img=v||pic,w=c.w,h=c.h
 if(!pg.freeze&&(pg.tiles||((!pg.cam||signal(pg.cam))&&(!v||v.readyState>=2)))){
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.save();ctx.fillStyle='black';ctx.fillRect(0,0,w,h)
  if(pg.tiles)paintTiles(c,w,h)
  else drawVideo(ctx,img,c,pg,w,h,'hsCurrentProgramColor')
  paintCount++;paintGeneration++;ctx.restore()
  if(pg.old){
   const remaining=1-(clock()-pg.fadeStart)/pg.fade
   if(remaining>0){
    const old=pg.outgoing
    if(old&&old.v.readyState>=2&&(!old.out||old.v.currentTime<old.out)){
     const layer=pg.old.getContext('2d')
     layer.fillStyle='black';layer.fillRect(0,0,pg.old.width,pg.old.height)
     drawVideo(layer,old.v,old.config,old,pg.old.width,pg.old.height,'hsOutgoingProgramColor')
    }
    ctx.globalAlpha=remaining;ctx.drawImage(pg.old,0,0,w,h);ctx.globalAlpha=1
   }else{pg.old=null;releaseOutgoing()}
  }
 }
 if(wall&&!wall.closed){
  if(pg.black){wallCtx.fillStyle='black';wallCtx.fillRect(0,0,w,h)}
  else{
   wallPreviewFrame=wallFrame(c);
   wallCtx.drawImage(wallPreviewFrame,0,0,w,h)
  }
  outputFrames++
 }
}
function wallFrame(config){
 const filter=renderColorFilter('hsWallColor',config.grade)
 if(filter==='none')return canvas
 if(correctedWall.width!==canvas.width||correctedWall.height!==canvas.height){
  correctedWall.width=canvas.width;correctedWall.height=canvas.height
 }
 if(correctedAt!==paintGeneration||correctedGrade!==config.grade){
  const layer=correctedWall.getContext('2d',{alpha:false})
  layer.filter=filter
  layer.drawImage(canvas,0,0)
  correctedAt=paintGeneration;correctedGrade=config.grade
 }
 return correctedWall
}
let ticks=0,lastFps=0,fps=0
function loop(){
 requestAnimationFrame(loop)
 if(!pg)return
 if(pg.v&&pg.out&&pg.v.currentTime>=pg.out&&!pg.ended){
  if(pg.loop)pg.v.currentTime=pg.lower
  else{pg.ended=true;pg.v.pause()}
 }
 if(wall?.closed){wall=null;pg.config.route='Program'}
 const now=clock()
 if(wall||pg.old){
  const step=1/(pg.config.fps||60)
  if(now+.002>=nextDraw){
   nextDraw=Math.max(nextDraw+step,now+step*.5)
   paint()
  }
 }
 if(now-outputAt>=1){
  outputRate=wall?Math.round(outputFrames/(now-outputAt)):null
  outputFrames=0;outputAt=now
 }
 if(clock()-lastFps>=1){fps=Math.round(ticks/(clock()-lastFps));lastFps=clock();ticks=0}
 ticks++
}
loop()
async function route(c){
 if(c.route==='Display'){
  if(!wall||wall.closed||screenId!==c.display){
   await rpc('wall',c)
   wall=window.open('about:blank','_blank')
   if(!wall)throw Error('Không mở được màn hình ngoài')
   screenId=c.display
   const surface=wall.document.createElement('canvas')
   surface.style.cssText='width:100vw;height:100vh;display:block'
   wall.document.body.style.cssText='margin:0;background:#000;cursor:none;overflow:hidden'
   wall.document.body.replaceChildren(surface)
   wallCtx=surface.getContext('2d',{alpha:false})
  }
  if(wallCtx.canvas.width!==c.w)wallCtx.canvas.width=c.w
  if(wallCtx.canvas.height!==c.h)wallCtx.canvas.height=c.h
 }else if(wall){wall=null;await rpc('hide')}
}
let standby=null
function primeVideo(path,start){
 if(standby?.path===path&&standby.start===start)return standby
 if(standby){standby.video.removeAttribute('src');standby.video.load()}
 const video=document.createElement('video')
 video.preload='auto';video.muted=true
 const entry={path,start,video}
 entry.ready=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(Error('Quá thời gian mở video')),8000)
  function finish(error){
   clearTimeout(timer);video.onloadeddata=video.onseeked=video.onerror=null
   if(error)reject(error);else resolve(video)
  }
  video.onerror=()=>finish(Error('Không đọc được video. Dùng MP4 H.264/AAC.'))
  video.onloadeddata=()=>{
   if(start>0&&Math.abs(video.currentTime-start)>.001){
    video.onseeked=()=>finish();video.currentTime=start
   }else finish()
  }
  video.src=url(path)
 })
 entry.ready.catch(()=>{if(standby===entry)standby=null})
 standby=entry
 return entry
}
async function media(a){
 const next={title:a.title,config:a.config,start:clock(),offset:0,paused:!!a.startPaused,lower:a.in||0,out:a.out,loop:a.loop,pan:0,zoom:1}
 if(a.camera){
  const camera=cameras.find(c=>c?.uid===a.camera)
  if(opening[cameras.indexOf(camera)]||!signal(camera))throw Error('Capture chưa có tín hiệu')
  if(a.cameraGrid||a.second)next.tiles=layoutInputs(a)
  next.cam=camera;next.camX=a.cameraX||0;next.camY=a.cameraY||0;next.zoom=a.cameraZoom||1
 }else if(a.path){
  const prepared=primeVideo(a.path,a.time||a.in||0)
  const v=next.v=await prepared.ready
  if(standby===prepared)standby=null
  v.volume=a.volume;v.playbackRate=a.speed;v.loop=a.loop&&!a.out&&!a.in
  try{
   if(a.config.uid)await v.setSinkId(a.config.uid)
   if(!a.startPaused)await v.play()
   v.muted=false
  }catch(e){v.pause();throw e}
 }else{
  next.pic=new Image();next.pic.src=a.slide;await next.pic.decode()
 }
 if((pg||next.cam)&&a.fade>0){
  if(pg)paint()
  next.old=document.createElement('canvas')
  next.old.width=pg?canvas.width:next.config.w
  next.old.height=pg?canvas.height:next.config.h
  const old=next.old.getContext('2d',{alpha:false})
  if(pg&&!pg.black)old.drawImage(canvas,0,0)
  next.fade=a.fade
 }
 try{await route(next.config)}catch{next.config.route='Program';await route(next.config)}
 releaseOutgoing()
 const old=pg
 if(next.old&&old?.v&&!old.black&&!old.freeze&&!old.v.paused&&!old.ended){
  old.v.muted=true;old.v.loop=false;next.outgoing=old
  if(a.overlap){
   const end=old.out||old.v.duration
   next.fade=Math.min(next.fade,Math.max(0,(end-old.v.currentTime)/old.v.playbackRate))
  }
 }else old?.v?.pause()
 nextDraw=0;next.fadeStart=next.start=clock();if(!pg){paintCount=0;paintEpoch=clock();paintFps=0}pg=next;seq++;last=0;encoded='';paint()
}
async function player(a){
 const op=a.op
 if(op==='warm'){primeVideo(a.path,a.in||0);return {queued:true}}
 if(op==='take')await media(a)
 if(op==='stop'){releaseOutgoing();pg?.v?.pause();pg=null;await route({})}
 if(!pg)return {title:'',seq}
 const v=pg.v
 if(op==='config'){
  if(v)await v.setSinkId(a.config.uid||'')
  await route(a.config);pg.config=a.config;nextDraw=0;paint()
 }
 if(op==='play'){
  if(v){if(v.ended||pg.ended)v.currentTime=pg.lower;pg.ended=false;await v.play()}
  else if(pg.paused){pg.start=clock();pg.paused=false}
 }
 if(op==='pause'){if(v)v.pause();else{pg.offset=elapsed();pg.paused=true}}
 if(op==='seek'&&v&&Number.isFinite(a.time)){
  pg.ended=false
  const upper=Math.max(pg.lower,Math.min(pg.out||v.duration,v.duration)-.001)
  v.currentTime=Math.max(pg.lower,Math.min(a.time,upper))
  last=0
 }
 if(op==='adjust'){
  if(v&&a.trim&&a.seq===seq){
   const trim=a.trim
   if(trim.reset||trim.in>=0&&trim.out>trim.in){
    const wasEnded=pg.ended||v.ended
    pg.lower=trim.reset?0:trim.in;pg.out=trim.reset?0:trim.out
    v.loop=pg.loop&&!pg.out&&!pg.lower
    if(wasEnded||v.currentTime<pg.lower||pg.out&&v.currentTime>=pg.out){
     v.currentTime=pg.lower;pg.ended=false
    }
   }
  }
  if(a.transform&&(a.seq==null||a.seq===seq)){
   for(const key of ['x','y','angle','zoom','zoomX','zoomY']){
    if(Number.isFinite(a.transform[key]))pg.config[key]=a.transform[key]
   }
   if(a.transform.clip&&typeof a.transform.clip==='object')pg.config.clip=a.transform.clip
   last=0
  }
  if(a.grade&&a.seq===seq&&pg.config.route==='Display'){pg.config.grade=a.grade;last=0}
  if(v&&a.volume!=null)v.volume=a.volume
  if(v&&a.speed)v.playbackRate=a.speed
  if(v&&a.loop!=null){pg.loop=a.loop;v.loop=a.loop&&!pg.out&&!pg.lower}
  if(a.pan!=null)pg.pan=a.pan
  const tile=pg.tiles?.find(t=>t.cam.uid===a.cameraId)
  if(tile&&a.cameraZoom){tile.zoom=a.cameraZoom;tile.dx=a.cameraX||0;tile.dy=a.cameraY||0}
  else if(a.cameraZoom&&pg.cam&&pg.cam.uid===a.cameraId){pg.zoom=a.cameraZoom;pg.camX=a.cameraX||0;pg.camY=a.cameraY||0}
  if(a.pageZoom&&!pg.cam)pg.zoom=a.pageZoom
 }
 if(op==='black'||op==='freeze'){pg[op]=!pg[op];paint()}
 const ended=!!(pg.ended||v?.ended)
 const state={seq,title:pg.title,duration:v?.duration||0,time:elapsed(),paused:v?v.paused&&!ended:pg.paused,ended,black:pg.black,freeze:pg.freeze,seeking:v?.seeking,route:pg.config.route,clients:wall?1:0,fps:measureFrames(),outputFPS:wall?outputRate:null,speed:v?.playbackRate,decoded:v?.readyState>=2,transitioning:!!pg.old}
 if(a.monitor){
  if(clock()-last>1/10){
   if(!paintGeneration)paint()
   monitor.width=480;monitor.height=Math.round(480*canvas.height/canvas.width)
   const layer=monitor.getContext('2d')
   if(pg.black){layer.fillStyle='black';layer.fillRect(0,0,monitor.width,monitor.height)}
   else layer.drawImage(wall?wallPreviewFrame:canvas,0,0,monitor.width,monitor.height)
   encoded=monitor.toDataURL('image/jpeg',.82).split(',')[1];frameID++;last=clock()
  }
  if(a.lastFrame!==frameID){state.frameID=frameID;state.thumb=encoded}
 }
 return state
}
async function page(id,index,edge,jpg=false,settings){
 const p=await docs.get(id).getPage(index+1),v=p.getViewport({scale:1})
 const s=settings?.sizing
 const scale=s?.kind==='dpi'?s.dpi/72:s?.kind==='canvas'?Math.min(s.width/v.width,s.height/v.height):edge/Math.max(v.width,v.height)
 const viewport=p.getViewport({scale}),c=document.createElement('canvas')
 c.width=s?.width||Math.round(viewport.width);c.height=s?.height||Math.round(viewport.height)
 await p.render({canvasContext:c.getContext('2d'),viewport,transform:[1,0,0,1,(c.width-viewport.width)/2,(c.height-viewport.height)/2]}).promise
 return c.toDataURL(jpg?'image/jpeg':'image/png',.95)
}
async function invoke(cmd,args={}){
 const a=args.a||args
 if(cmd==='studio'){
  if(['cameraOpen','cameraClose','cameraList','cameraStatus'].includes(a.op))return input(a)
  if(['warm','status','take','play','pause','stop','config','black','freeze','seek','adjust'].includes(a.op))return player(a)
  if(a.op==='devices')return {devices:(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audiooutput'&&x.deviceId).map(x=>({uid:x.deviceId,name:x.label||'Loa',channels:2}))}
  if(a.op==='rendered')return exportsByDir.get(a.path)||[]
  return rpc(a.op,a)
 }
 if(cmd==='real')return rpc(args.op,a)
 if(cmd==='document_open'){
  library??=await import('../pdf/pdf.min.mjs')
  library.GlobalWorkerOptions.workerSrc='../pdf/pdf.worker.min.mjs'
  const pdf=await library.getDocument({data:await rpc('pdf',args),isEvalSupported:false,cMapUrl:new URL('../pdf/cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('../pdf/standard_fonts/',location.href).href}).promise
  const id=crypto.randomUUID();docs.set(id,pdf);return {id,pages:Array(pdf.numPages).fill(true)}
 }
 if(cmd==='document_preview')return {url:await page(a.id,a.index,900)}
 if(cmd==='document_close'){for(const id of a.ids){docs.get(id)?.destroy();docs.delete(id)}return}
 if(cmd==='document_media_info'||cmd==='document_images_info')return []
 if(cmd==='slide')return a.op==='layout'?[]:page(a.id,a.index,a.edge)
 if(cmd==='document_cancel_export'){cancel=true;return}
 if(cmd==='document_export'){
  const id=a.ids[0],paths=[],jpg=a.settings.format==='jpg';cancel=false
  for(const i of a.selection.length?a.selection:Array.from({length:docs.get(id).numPages},(_,i)=>i)){
   if(cancel)break
   const data=await page(id,i,a.settings.sizing.pixels||1920,jpg,a.settings)
   paths.push(await rpc('save',{directory:a.directory,index:i,jpg,data:data.split(',')[1]}))
  }
  exportsByDir.set(a.directory,paths);return {directory:a.directory,count:paths.length,cancelled:cancel,errors:[]}
 }
 return rpc(cmd,args)
}
window.__TAURI__={core:{invoke,convertFileSrc:url},event:{listen:async(name,cb)=>{if(name==='tauri://drag-drop')hsWin.files((paths,position)=>cb({payload:{paths,position}}))}}}
})()
