// Every chosen file is checked by its first bytes before any screen reads it (a renamed .exe or .csv is refused).
const SIG={pdf:[[0x25,0x50,0x44,0x46]],png:[[0x89,0x50,0x4E,0x47]],jpg:[[0xFF,0xD8,0xFF]],jpeg:[[0xFF,0xD8,0xFF]],docx:[[0x50,0x4B]],xlsx:[[0x50,0x4B]],ods:[[0x50,0x4B]],zip:[[0x50,0x4B]],doc:[[0xD0,0xCF,0x11,0xE0]],xls:[[0xD0,0xCF,0x11,0xE0]]}
const starts=(b,s)=>s.every((v,i)=>b[i]===v)
export function contentProblem(name,bytes){
  const ext=(String(name).split('.').pop()||'').toLowerCase()
  if(starts(bytes,[0x4D,0x5A])||starts(bytes,[0x7F,0x45,0x4C,0x46])||starts(bytes,[0x23,0x21])) return 'it is a program or script, whatever its name says'
  if(SIG[ext]&&!SIG[ext].some(s=>starts(bytes,s))) return ext==='xlsx'?'not a valid workbook':`its content is not a ${ext.toUpperCase()} file`
  if(['csv','txt'].includes(ext)&&(bytes.includes(0)||starts(bytes,[0x50,0x4B])||starts(bytes,[0x25,0x50,0x44,0x46]))) return 'it is not a text file'
  return ''
}
export function installFileGuard(report){
  const passed=new WeakSet()
  window.addEventListener('change',async e=>{
    const el=e.target
    if(!(el instanceof HTMLInputElement)||el.type!=='file'||passed.has(e)||!el.files?.length) return
    e.stopImmediatePropagation()
    const good=new DataTransfer(), bad=[]
    for(const f of [...el.files]){ const why=contentProblem(f.name,new Uint8Array(await f.slice(0,512).arrayBuffer())); why?bad.push(`${f.name}: ${why}`):good.items.add(f) }
    const tell=()=>{ if(bad.length) setTimeout(()=>report('Refused. '+bad.join('; ')),300) } // after the screen's own message
    if(!good.files.length){ el.value=''; tell(); return }
    el.files=good.files
    const again=new Event('change',{bubbles:true}); passed.add(again); el.dispatchEvent(again); tell()
  },true)
}
