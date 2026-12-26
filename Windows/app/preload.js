const {contextBridge,ipcRenderer,webUtils}=require('electron')
contextBridge.exposeInMainWorld('hsWin',{
 invoke:(cmd,a={})=>ipcRenderer.invoke('hs',cmd,a),
 files:cb=>window.addEventListener('drop',e=>{e.preventDefault();cb(Array.from(e.dataTransfer.files,f=>webUtils.getPathForFile(f).replaceAll('\\','/')).filter(Boolean),{x:e.clientX,y:e.clientY})})
})
window.addEventListener('dragover',e=>e.preventDefault())
