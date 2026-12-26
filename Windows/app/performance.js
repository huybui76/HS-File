'use strict'
const os=require('node:os')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
function cpuTimes(){
 let idle=0,total=0
 for(const {times} of os.cpus()){
  idle+=times.idle
  total+=times.user+times.nice+times.sys+times.idle+times.irq
 }
 return {idle,total}
}
// The same physical engine has one counter per client process. Sum those
// counters, then report the busiest engine rather than adding different engines.
function busiest(rows){
 const engines=new Map()
 for(const row of rows){
  const m=row.Name?.match(/luid_.*?_phys_\d+_eng_\d+/i)
  if(!m||row.UtilizationPercentage==null)continue
  const value=Number(row.UtilizationPercentage)
  if(Number.isFinite(value))engines.set(m[0],(engines.get(m[0])||0)+value)
 }
 return engines.size?Math.round(Math.min(100,Math.max(0,...engines.values()))):null
}
let prev=cpuTimes(),gpu=null,stamp=0,worker,pending=false,retry=0
// One hidden Windows worker. A request at a time, EOF on parent exit.
const script=`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
while ($null -ne [Console]::ReadLine()) {
 try {
  $rows = @(Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Property Name,UtilizationPercentage | Select-Object Name,UtilizationPercentage)
  [Console]::WriteLine((ConvertTo-Json -InputObject $rows -Compress))
 } catch { [Console]::WriteLine('[]') }
}
`
function sampleGPU(){
 if(process.platform!=='win32'||pending||Date.now()<retry)return
 if(!worker){
  worker=spawn(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,stdio:['pipe','pipe','ignore']})
  const child=worker
  const end=()=>{if(child===worker){worker=null;pending=false;gpu=null;retry=Date.now()+30000;child.stdin.end()}}
  child.on('error',end);child.on('close',end);child.stdin.on('error',end)
  createInterface({input:child.stdout}).on('line',line=>{
   if(child!==worker)return
   pending=false
   try{gpu=busiest(JSON.parse(line.trim()))}catch{gpu=null}
   stamp=Date.now()
   if(gpu==null)retry=stamp+15000
  })
 }
 pending=true
 worker.stdin.write('sample\n')
}
function stats(){
 const t=cpuTimes(),dt=t.total-prev.total
 const cpu=dt>0?Math.min(100,Math.max(0,Math.round(100*(1-(t.idle-prev.idle)/dt)))):null
 prev=t
 sampleGPU()
 return {cpu,ram:Math.round(100*(1-os.freemem()/os.totalmem())),gpu:Date.now()-stamp<5000?gpu:null}
}
module.exports={stats,busiest,close:()=>worker?.stdin.end()}
