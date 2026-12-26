'use strict'
const fs=require('node:fs/promises')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const run=require('node:util').promisify(require('node:child_process').execFile)
const opts={windowsHide:true,timeout:120000}
async function validPDF(file){
 const f=await fs.open(file,'r')
 try{
  const buf=Buffer.alloc(5)
  await f.read(buf,0,5,0)
  if(buf.toString()!=='%PDF-')throw Error('Không có PDF hợp lệ')
  return file
 }finally{await f.close()}
}
async function office(src,dir){
 const out=path.join(dir,'office-export.pdf')
 const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const script=await fs.readFile(path.join(__dirname,'office.ps1'),'utf8')
 await run(shell,['-NoProfile','-NonInteractive','-STA','-Command',script],{
  ...opts,env:{...process.env,HS_OFFICE_INPUT:src,HS_OFFICE_PDF:out}
 })
 return validPDF(out)
}
async function convert(src,tmp,bin){
 const dir=await fs.mkdtemp(path.join(tmp,'doc-'))
 if(process.platform==='win32'){
  try{return await office(src,dir)}
  catch(err){console.warn('Office unavailable, using bundled converter',err.code)}
 }
 const dest=path.join(dir,'pages')
 await fs.mkdir(dest)
 const filter=/\.pptx?$/i.test(src)?'impress_pdf_Export':'writer_pdf_Export'
 try{
  await run(bin,['-env:UserInstallation='+pathToFileURL(path.join(dir,'profile')).href,
   '--headless','--nologo','--nodefault','--norestore','--nofirststartwizard',
   '--convert-to','pdf:'+filter,'--outdir',dest,src],{...opts,cwd:path.dirname(bin)})
  const pdf=(await fs.readdir(dest)).find(n=>/\.pdf$/i.test(n))
  if(pdf)return await validPDF(path.join(dest,pdf))
 }catch(e){
  if(e.code==='ENOENT')throw Error('Thiếu bộ đọc tài liệu tích hợp. Hãy cài lại HS File.')
  if(e.killed)throw Error('Chuyển tài liệu quá 120 giây. Hãy thử chia nhỏ tài liệu.')
  console.warn('Conversion failed',e.code)
 }finally{
  await fs.rm(path.join(dir,'profile'),{recursive:true,force:true,maxRetries:2}).catch(()=>{})
 }
 throw Error('Không đọc được tài liệu. Kiểm tra mật khẩu, định dạng hoặc quyền đọc file.')
}
module.exports=function reader(tmp,bin){
 const cache=new Map()
 return async input=>{
  const src=path.normalize(input)
  if(!path.isAbsolute(src)||!/^\.(pptx?|docx?)$/i.test(path.extname(src)))throw Error('Chọn PPT, PPTX, DOC, DOCX hoặc PDF.')
  const stat=await fs.stat(src,{bigint:true})
  const rev=[stat.size,stat.mtimeNs,stat.ctimeNs].join(':')
  const hit=cache.get(src)
  if(hit?.rev===rev)return hit.job
  const job=convert(src,tmp,bin)
  cache.set(src,{rev,job})
  try{return await job}
  catch(e){if(cache.get(src)?.job===job)cache.delete(src);throw e}
 }
}
