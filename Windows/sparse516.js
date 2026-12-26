const fs=require('fs');const {app}=require('electron'),assert=require('node:assert/strict')
app.setPath('userData',__dirname+'/v516/profile')
app.commandLine.appendSwitch('use-fake-device-for-media-stream','device-count=4')
app.commandLine.appendSwitch('use-fake-ui-for-media-stream')
app.on('web-contents-created',(_,c)=>{
 c.on('console-message',e=>console.log(e.message?.slice(0,200)))
 c.on('did-finish-load',async()=>{
 if(!c.getURL().endsWith('index.html'))return
 const js=s=>c.executeJavaScript(s,true),wait=t=>new Promise(r=>setTimeout(r,t))
 const act=(a,n)=>js(`document.querySelector('[data-act="${a}"]${n==null?'':'[data-n="'+n+'"]'}').click()`)
 const state=()=>js(`[document.querySelector('#studioMessage')?.textContent,document.querySelector('#onAir')?.textContent,document.querySelector('#signal0')?.textContent,document.querySelector('.rail .list')?.innerText.slice(0,165)]`)
 const until=async test=>{for(let i=0;i<90;i++){if(await js(test))return;await wait(100)}throw Error(test+' '+JSON.stringify(await state()))}
 try{
  await act('tab',2)

  for(let i=0;i<4;i++){
   await act('pickCam',i);await until("!!document.querySelector('[data-act=cameraOpen]')");await act('cameraOpen')
   await until("document.getElementById('signal"+i+"')?.innerText.includes('Có tín hiệu')")
   await act('layoutCam','grid');await act('take');await wait(720)
   assert.equal(await js("document.querySelectorAll('.camLive').length"),i+1)
   console.log('PASS grid TAKE',i+1)
  }
  for(const layout of ['grid','split','pip','single']){
   await act('layoutCam',layout);await act('take');await wait(850)
   assert.equal(await js("document.querySelectorAll('.camLive').length"),layout==='grid'?4:layout==='single'?1:2)
   assert(await js("document.querySelector('#outMonitor').naturalWidth>0"))
   console.log('PASS '+layout)
  }
  assert.equal(await js("document.querySelectorAll('.moveBox [type=range]').length"),4)
  assert.equal(await js("document.querySelectorAll('#machineStats>div').length"),4)
  console.log('PASS sliders and stats')
 }catch(e){console.error(e,await state());process.exitCode=1}finally{app.quit()}
 })
})
setTimeout(()=>app.quit(),50000)
require('./app/main.js')
