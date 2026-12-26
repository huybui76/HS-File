const {app,BrowserWindow,ipcMain,screen,dialog,shell}=require('electron')
const path=require('path'),fs=require('fs'),{execFile}=require('child_process')
const {promisify}=require('util'),run=promisify(execFile),p=fs.promises
const slash=x=>x.replaceAll('\\','/')
const perf=require('./performance')
app.on('before-quit',perf.close)
let main,wall,target,tmp,office
const screens=()=>screen.getAllDisplays().filter(x=>x.id!==screen.getPrimaryDisplay().id)
const closeWall=()=>{if(wall&&!wall.isDestroyed())wall.destroy();wall=null;target=null}
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')
app.on('web-contents-created',(_,contents)=>{
 contents.on('before-input-event',(event,input)=>{
  if(input.key==='F5'||input.key==='BrowserRefresh'||((input.control||input.meta)&&!input.alt&&input.code==='KeyR'))event.preventDefault()
 })
})
app.whenReady().then(()=>{
 tmp=fs.mkdtempSync(path.join(app.getPath('temp'),'hs-file-'))
 office=require('./documents')(tmp,process.platform==='darwin'&&!app.isPackaged?path.join(app.getPath('home'),'Applications','LibreOffice.app','Contents','MacOS','soffice'):path.resolve(__dirname,'..','LibreOffice','program','soffice.com'))
 main=new BrowserWindow({width:1380,height:860,minWidth:900,minHeight:620,backgroundColor:'#101c2d',icon:path.join(__dirname,'icon.ico'),autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.js'),backgroundThrottling:false,contextIsolation:true,sandbox:true}})
 main.removeMenu()
 main.webContents.on('will-attach-webview',e=>e.preventDefault())
 main.webContents.on('will-navigate',e=>e.preventDefault())
 main.webContents.setWindowOpenHandler(({url})=>{
  const d=screens().find(x=>x.id===target)
  if(!d||url!=='about:blank')return {action:'deny'}
  return {action:'allow',overrideBrowserWindowOptions:{...d.bounds,show:false,frame:false,hasShadow:false,fullscreenable:true,alwaysOnTop:true,skipTaskbar:true,focusable:false,backgroundColor:'#000000',webPreferences:{backgroundThrottling:false,preload:undefined,contextIsolation:true,sandbox:true}}}
 })
 main.webContents.on('did-create-window',w=>{
  wall=w;w.removeMenu();w.setIgnoreMouseEvents(true)
  const d=screens().find(x=>x.id===target)
  if(!d){closeWall();return}
  w.setBounds(d.bounds)
  if(process.platform==='win32'){
   w.setFullScreen(true)
   w.setAlwaysOnTop(true,'screen-saver')
  }
  w.showInactive()
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.on('closed',()=>{if(wall===w)wall=null})
 })
 screen.on('display-removed',(_,d)=>{if(d.id===target)closeWall()})
 screen.on('display-metrics-changed',(_,d,changes)=>{
  if(!wall)return
  if(!screens().some(x=>x.id===target))return closeWall()
  if(d.id===target&&changes.some(k=>['bounds','scaleFactor','rotation'].includes(k)))closeWall()
 })
 main.on('closed',()=>{closeWall();app.quit()})
 main.loadFile(path.join(__dirname,'ui','index.html'))
})
app.on('will-quit',()=>{if(tmp)fs.rmSync(tmp,{recursive:true,force:true,maxRetries:1})})
const tool=name=>process.platform==='win32'?path.join(__dirname,'bin',name+'.exe'):'/opt/homebrew/bin/'+name
const opts={windowsHide:true,encoding:'buffer',maxBuffer:128*1024*1024}
const probe=async path=>{
 const {stdout}=await run(tool('ffprobe'),['-v','error','-protocol_whitelist','file,pipe','-show_streams','-show_format','-of','json',path],opts)
 const {streams,format}=JSON.parse(stdout),v=streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic),a=streams.find(s=>s.codec_type==='audio')
 const [n,d]=(v?.avg_frame_rate||'0/1').split('/'),fps=n/d||0,seconds=Number(format.duration)||0
 return {path,stamp:stamp(path),video:v?.codec_name==='dxv'?'DXV3':v?.codec_name.toUpperCase()||'—',audio:a?.codec_name.toUpperCase()||'—',audioOnly:!v,res:v?v.width+'×'+v.height:'',fps,seconds,frames:+v?.nb_frames||Math.round(seconds*fps),size:+format.size,alpha:/^(yuva|gbrap|rgba|bgra|argb|abgr)/.test(v?.pix_fmt),hdr:['smpte2084','arib-std-b67'].includes(v?.color_transfer),channels:a?.channels,sample_rate:+a?.sample_rate||0,format:a?.codec_name||'—',duration_sec:seconds}
}
function stamp(x){try{const s=fs.statSync(x);return s.size+'-'+s.mtimeMs}catch{return ''}}
const jobs={},progress={},music=new Map()
let batch={},serial=0
async function ff(args,token,watch){
 const task=run(tool('ffmpeg'),['-nostdin','-v','error','-n','-protocol_whitelist','file,pipe',...args],opts)
 if(token)jobs[token]=task.child
 if(watch)task.child.stdout.on('data',b=>watch(b.toString()))
 try{return (await task).stdout}catch(e){throw Error(e.stderr?.toString().slice(-600)||'Không xử lý được tệp')}finally{if(token)delete jobs[token]}
}
function dest(dir,src,ext){
 const name=path.parse(src).name
 let out=path.join(dir,name+ext)
 for(let i=2;fs.existsSync(out);i++)out=path.join(dir,name+' ('+i+')'+ext)
 return slash(out)
}
async function convert(a){
 const f=await probe(a.path)
 if(f.stamp!==a.stamp&&a.stamp)throw Error('Tệp đã thay đổi')
 const alpha=a.alpha===1||a.alpha===0&&f.alpha
 if(alpha)throw Error('Bản Windows chưa hỗ trợ xuất DXV có alpha')
 const dir=a.dir||path.join(path.dirname(a.path),'DXV3');await p.mkdir(dir,{recursive:true});const out=dest(dir,a.path,' DXV3.mov')
 const args=['-i',a.path,'-map','0:v:0','-vf','scale='+a.w+':'+a.h+',format=rgba','-c:v','dxv']
 if(a.audio)args.push('-map','0:a:0?','-c:a','pcm_s16le')
 else args.push('-an')
 await ff([...args,'-progress','pipe:1',out],a.token,b=>{const m=/frame=(\d+)/.exec(b);if(m)progress[a.path]={n:+m[1]}})
 const verified=await probe(out)
 if(verified.video!=='DXV3')throw Error('Không xác minh được DXV3')
 return {out,verified:verified.stamp,n:verified.frames,alpha:false}
}
async function audioBatch(ids,o){
 batch={running:true,progress:{},paused:false}
 let done=0,error=0
 for(const id of ids){
  if(batch.cancelled)break
  const item=music.get(id),f=o.format
  if(!['wav','aiff','flac','mp3','opus','m4a'].includes(f))break
  const out=dest(o.out_dir,item.path,'.'+f),pr=batch.progress[id]={status:'running',percent:0}
  if(o.on_conflict==='skip'&&fs.existsSync(path.join(o.out_dir,path.parse(item.path).name+'.'+f))){pr.status='skipped';continue}
  const a=['-i',item.path,'-vn','-map_metadata',o.keep_metadata?'0':'-1']
  if(o.hz)a.push('-ar',String(o.hz))
  if(o.lufs)a.push('-af','loudnorm=I=-16')
  if(['wav','aiff'].includes(f))a.push('-c:a','pcm_s'+(Number(o.quality)||16)+(f==='wav'?'le':'be'))
  else if(f!=='flac')a.push('-b:a',(Number(o.quality)||160)+'k')
  else if(o.quality==='16')a.push('-sample_fmt','s16')
  try{await ff([...a,'-progress','pipe:1',out],'audio',b=>{const m=/out_time_us=(\d+)/.exec(b);if(m)pr.percent=100*m[1]/1e6/item.duration_sec})
   pr.status='done';pr.message=out;done++
  }catch{pr.status='error';error++}
 }
 batch.running=false;batch.finished={done,error,cancelled:ids.length-done-error}
 if(o.reveal_when_done)shell.showItemInFolder(o.out_dir)
}
async function openFiles(folder=false){
 const q=await dialog.showOpenDialog(main,{properties:folder?['openDirectory']:['openFile','multiSelections']})
 return q.filePaths.map(slash)
}
ipcMain.handle('hs',async(e,cmd,a)=>{
 if(e.sender!==main.webContents)throw Error('Cửa sổ không hợp lệ')
 switch(cmd){
 case 'machineStats':return perf.stats()
 case 'pick_folder':return (await openFiles(true))[0]
 case 'open':case 'files':return openFiles()
 case 'info':return probe(a.path)
 case 'access':await p.access(a.path,fs.constants.R_OK);return a.path
 case 'preview':return a.path
 case 'screens':return {screens:screens().map(d=>({id:String(d.id),name:d.label||'LED',w:Math.round(d.bounds.width*d.scaleFactor),h:Math.round(d.bounds.height*d.scaleFactor),fps:Math.round(d.displayFrequency)||60}))}
 case 'wall':{
  const d=screens().find(x=>String(x.id)===a.display)
  if(!d)throw Error('Không tìm thấy màn hình ngoài')
  closeWall();target=d.id;return true
 }
 case 'hide':closeWall();return
 case 'pdf':{
  const src=/\.pdf$/i.test(a.path)?a.path:await office(a.path)
  return new Uint8Array(await p.readFile(src))
 }
 case 'save':{
  const out=dest(a.directory,'Trang '+String(a.index+1).padStart(3,'0'),a.jpg?'.jpg':'.png')
  await p.writeFile(out,Buffer.from(a.data,'base64'),{flag:'wx'});return out
 }
 case 'thumb':{
  const b=await ff(['-ss',String(a.time||0),'-i',a.path,'-frames:v','1','-vf','scale=240:135:force_original_aspect_ratio=decrease','-f','image2pipe','-c:v','mjpeg','pipe:1'])
  return b.length?'data:image/jpeg;base64,'+b.toString('base64'):null
 }
 case 'wave':{
  const b=await ff(['-i',a.path,'-vn','-ac','1','-ar','2000','-f','s16le','pipe:1'])
  const wave=Array(1100).fill(0)
  for(let i=0;i<b.length-1;i+=2){const j=Math.floor(1100*i/b.length);wave[j]=Math.max(wave[j],Math.abs(b.readInt16LE(i)))}
  return wave
 }
 case 'stamps':return Object.fromEntries(a.paths.map(x=>[x,stamp(x)]))
 case 'progress':return progress
 case 'convert':return convert(a)
 case 'cancel':jobs[a.token]?.kill();return
 case 'reveal':case 'document_reveal':return shell.showItemInFolder(a.path||a.directory)
 case 'convert_probe':{
  const items=[]
  for(const file of a.paths){
   const list=fs.statSync(file).isDirectory()?(await p.readdir(file)).map(x=>slash(path.join(file,x))):[file]
   for(const src of list){try{const data=await probe(src);if(data.audio==='—')continue;data.id=++serial;music.set(serial,data);items.push(data)}catch{}}
  }
  return items
 }
 case 'convert_files':return [...music.values()]
 case 'convert_clear':a.ids.forEach(x=>music.delete(x));return
 case 'convert_start':if(!batch.running)audioBatch(a.fileIds,a.options);return
 case 'convert_snapshot':return batch
 case 'convert_cancel':batch.cancelled=true;jobs.audio?.kill();return
 case 'hosts':return []
 default:throw Error('Chưa hỗ trợ trên Windows: '+cmd)
 }
})
