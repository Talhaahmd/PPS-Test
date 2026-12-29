// Real .xlsx reading and writing (ExcelJS). The old .xls format is not supported.
import { parseCsv } from './ui.jsx'

const lib=async()=>{ const m=await import('exceljs'); return m.default||m }
const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
// Plain numbers become numbers; codes with leading zeros, long digit strings and dates stay text.
const typed=(c,formulas)=>formulas&&/^=/.test(c)?{formula:c.slice(1)}:/^-?(0|[1-9]\d{0,10})(\.\d+)?$/.test(c)?Number(c):c
const text=(v)=>{ if(v==null) return ''; if(v instanceof Date) return v.toISOString().slice(0,10); if(typeof v!=='object') return String(v)
  if(v.richText) return v.richText.map(t=>t.text).join(''); if('formula' in v||'sharedFormula' in v) return text(v.result); return text(v.text??v.error??'') }

// A line "Sheet: Name" starts a new worksheet.
export async function toXlsx(csv,{formulas=false}={}){ const X=await lib(); const wb=new X.Workbook(); let ws=null
  for(const r of parseCsv(String(csv))){ const m=r.length===1&&/^Sheet: (.+)$/.exec(r[0]); if(m){ ws=wb.addWorksheet(m[1].slice(0,31)); continue } if(!ws) ws=wb.addWorksheet('Data'); ws.addRow(r.map(c=>typed(String(c),formulas))) }
  if(!ws) wb.addWorksheet('Data'); return new Uint8Array(await wb.xlsx.writeBuffer()) }

export function saveBytes(name,bytes,type=MIME){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([bytes],{type})); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000) }
// Every table export goes through here and is written as a real workbook.
export async function saveTable(name,csv){ saveBytes(name.replace(/\.csv$/i,'')+'.xlsx',await toXlsx(csv,{formulas:/formula/i.test(name)})) }
export const saveCsv=(name,csv)=>saveBytes(name,csv,'text/csv')

async function load(bytes){ const X=await lib(); const wb=new X.Workbook(); try{ await wb.xlsx.load(bytes) }catch(e){ throw new Error('Not a valid workbook.') } return wb }
export async function readSheets(file){ if(/\.xls$/i.test(file.name)) throw new Error('The old .xls format cannot be read. Save the file as .xlsx and upload it again.')
  if(!/\.xlsx$/i.test(file.name)) return [{name:'',rows:parseCsv(await file.text())}]
  const wb=await load(await file.arrayBuffer())
  return wb.worksheets.map(ws=>{ const rows=[]; ws.eachRow({includeEmpty:false},row=>{ const r=[]; for(let i=1;i<=row.cellCount;i++) r.push(text(row.getCell(i).value)); while(r.length&&r[r.length-1]==='') r.pop(); if(r.length) rows.push(r) })
    const width=rows.reduce((n,r)=>Math.max(n,r.length),0); rows.forEach(r=>{ while(r.length<width) r.push('') }); return {name:ws.name,rows} }) }
export const readRows=async(file)=>(await readSheets(file))[0]?.rows||[]

// ---- client workbook templates (FR-CWB) ----
const b64=(bytes)=>{ let s=''; for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(s) }
const unb64=(s)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const plain=(v)=>v&&typeof v==='object'&&v.formula?'='+v.formula:v instanceof Date||typeof v==='object'?text(v):v
export async function readTemplate(file){ if(!/\.xlsx$/i.test(file.name)) throw new Error('Upload an .xlsx template.'); const bytes=new Uint8Array(await file.arrayBuffer()); if(bytes.length>1024*1024) throw new Error('The template is larger than 1 MB.'); const wb=await load(bytes)
  return { source:b64(bytes), definedNames:[], sheets:wb.worksheets.map(ws=>{ const cells={}; ws.eachRow(row=>row.eachCell(c=>{ cells[c.address]=plain(c.value) })); return {name:ws.name,hidden:ws.state!=='visible',cells} }) } }
// Writes only the cells the mapping changed into the original file.
export async function fillTemplate(model){ const wb=model.source?await load(unb64(model.source)):new (await lib()).Workbook()
  for(const s of model.sheets){ const ws=wb.getWorksheet(s.name)||wb.addWorksheet(s.name); for(const [ref,v] of Object.entries(s.cells)){ const cell=ws.getCell(ref); if(plain(cell.value)!==v&&!(typeof v==='string'&&v.startsWith('='))) cell.value=v } }
  return new Uint8Array(await wb.xlsx.writeBuffer()) }
