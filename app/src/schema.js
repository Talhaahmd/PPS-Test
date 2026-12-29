import { STATUS_GUARD } from './core.js'
import { get } from './store.js'
import { FD } from './fieldsFD.js'
import { CORE, OFFICES, CITIES, PROVINCES, DESIGNATIONS } from './core.js'

const LISTS=[
 [/gender/i,['Male','Female']],[/shift/i,['Day','Night']],[/priority/i,['Low','Medium','High','Urgent']],
 [/payment method|pay method/i,['Bank','Cash']],[/condition/i,['New','Used','Damaged','Condemned','Stolen']],
 [/designation|guard type|deployed as|role\b/i,DESIGNATIONS],[/ex-?service|army|civilian/i,['Civilian','Army','Navy','Air Force','Other']],
 [/province/i,PROVINCES],[/office|region/i,OFFICES],[/\bcity\b|location/i,CITIES],
 [/frequency/i,['Daily','Weekly','Monthly']],[/type|category|kind/i,['Standard','Special','Regulatory','Operational']],
 [/verification status|verification result/i,['Pending','Accepted','Rejected','Expired']],[/result|outcome/i,['Pass','Fail','Pending']],
 [/mode|method/i,['Manual','Automatic','Import']],[/source/i,['Screen','Import','Mail']],[/level|grade/i,['Level 1','Level 2','Level 3']],
 [/unit/i,['Piece','Pair','Set','Box']],[/size/i,['S','M','L','XL']],[/colou?r/i,['Khaki','Black','Navy','White']],
]
const STAT={ticket:['Open','In Progress','Resolved','Closed'],invoice:['Draft','Posted','Partially Paid','Paid','Overdue'],default:['Active','Inactive','Closed']}
export function inferKind(f){
  const n=f.name, nl=n.toLowerCase()
  if(f.type&&!['text','textarea','select'].includes(f.type)&&f.type!=='number') return f.type
  if(/e-?mail/.test(nl)) return 'email'
  if(/cnic/.test(nl)) return 'cnic'
  if(/phone|mobile|contact no/.test(nl)) return 'phone'
  if(/\bguard\b|secure ops id|parwest id/.test(nl)&&!/type|count|capacity|status|designation/.test(nl)) return 'ref:guards'
  if(/^client\b|\bclient$/.test(nl)&&!/type|count|summary/.test(nl)) return 'ref:clients'
  if(/^branch\b|\bbranch$/.test(nl)&&!/type|code|name|city|count|manager|supervisor/.test(nl)) return 'ref:branches'
  if(/supervisor|manager|assignee|approved by|created by|updated by|enrolled by|received by|handler|requested by|approver|user$/.test(nl)) return 'user'
  if(/\bdate\b|\bon$|from$|\bto$|expiry|valid until|issued on|start|end\b/.test(nl)&&!/rate|percent|count/.test(nl)) return f.type==='number'?'number':'date'
  if(/flag|is |enabled|active\?|required\?|yes\/no/.test(nl)) return 'bool'
  if(/file|attachment|scan|photo|document upload|image|certificate copy/.test(nl)) return 'file'
  if(/amount|rate|price|salary|wage|hours|quantity|qty|days|count|percent|%|balance|total|limit|capacity|weeks|months|number of|size mb|value/.test(nl)) return 'number'
  if(/comment|remark|reason|note|description|message|details|address/.test(nl)) return 'textarea'
  if(f.type==='number') return 'number'
  if(f.type==='select') return 'select'
  return f.type||'text'
}
export function optionsOf(f){
  if(f.options) return f.options
  const m=(f.rule||'').match(/\(([A-Za-z0-9 ]{1,18}(?:\s*[\/|]\s*[A-Za-z0-9 ]{1,18}){1,6})\)/)
  if(m) return m[1].split(/\s*[\/|]\s*/)
  if(/\bstatus\b/i.test(f.name)) return f.statusList||STAT.default
  for(const [re,l] of LISTS) if(re.test(f.name)) return l
  return null
}
export function fieldsOf(m){
  if(FD[m.id]&&!CORE[m.id]){ if(FD[m.id].none) return []; return FD[m.id].fields.map(f=>({...f,kind:f.type==='ref'?'ref':(f.type||'text'),opts:f.options||null})) }
  if(CORE[m.id]) return CORE[m.id].fields.map(f=>{ const kind=f.type==='ref'?'ref':(f.type||'text'); let opts=f.options||(kind==='select'?optionsOf(f):null); if(kind==='select'&&f.ref) opts=((get().data[f.ref])||[]).filter(r=>!r._deleted).map(r=>r.Name); return {...f,kind,opts} })
  const base=m.fields&&m.fields.length?m.fields:[{name:'Name',type:'text',req:true},{name:'Status',type:'select',req:true}]
  const seen=new Set()
  const out=[]
  for(const f of base){
    const nm=f.name.replace(/\s+/g,' ').trim(); if(!nm||seen.has(nm.toLowerCase())) continue; seen.add(nm.toLowerCase())
    const g={...f,name:nm}; g.kind=inferKind(g); g.opts=g.kind==='select'||(g.kind==='text'&&optionsOf(g))?optionsOf(g)||['Option A','Option B','Option C']:optionsOf(g)
    if(g.kind==='text'&&g.opts) g.kind='select'
    out.push(g)
  }
  return out
}
export const hasApproval=(m)=>/approv/i.test(m.title+' '+(m.perms||[]).join(' '))||m.frs.some(f=>/maker.?checker|approved by|pending approval/i.test(f.text))
export const statusList=(m)=>m.id==='2:2A'?STATUS_GUARD:hasApproval(m)?['Draft','Pending approval','Approved','Rejected','Closed']:(/ticket/i.test(m.title)?STAT.ticket:['Active','Inactive','Closed'])
export function listCols(m,fields){
  if(FD[m.id]?.cols) return FD[m.id].cols
  if(CORE[m.id]?.cols) return CORE[m.id].cols
  return fields.filter(f=>f.kind!=='textarea'&&f.kind!=='file').slice(0,6).map(f=>f.name)
}
export function validate(f,v){
  const s=v==null?'':String(v).trim()
  if(f.req&&f.kind!=='bool'&&(s===''||(Array.isArray(v)&&!v.length))) return `${f.name} is mandatory.`
  if(s==='') return null
  const rule=f.rule||''
  switch(f.kind){
    case 'email': if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return 'Enter a valid email address.'; if(s.length>50) return 'Email is limited to 50 characters.'; break
    case 'phone': if(!/^(\+92-?3\d{2}-?\d{7}|0\d{2,3}-?\d{6,8}|03\d{2}-?\d{7})$/.test(s)) return 'Phone must be +92-3XX-XXXXXXX or a landline number.'; break
    case 'cnic': if(!/^\d{5}-\d{7}-\d$/.test(s)) return 'CNIC must be ##### - ####### - # (e.g. 35202-1234567-1).'; break
    case 'number': { const n=Number(s); if(Number.isNaN(n)) return `${f.name} must be a number.`
      if(/greater than 0|> ?0|positive/i.test(rule)&&n<=0) return `${f.name} must be greater than 0.`
      if(n<0&&!/can be negative|adjust/i.test(rule)) return `${f.name} cannot be negative.`
      if(f.name==='Latitude'&&(n<get().settings.latMin.value||n>get().settings.latMax.value)) return `Latitude is outside the country boundary (${get().settings.latMin.value} to ${get().settings.latMax.value}).`
      if(f.name==='Longitude'&&(n<get().settings.lonMin.value||n>get().settings.lonMax.value)) return `Longitude is outside the country boundary (${get().settings.lonMin.value} to ${get().settings.lonMax.value}).`
      const mm=rule.match(/(\d+)\s*(?:to|–|-)\s*(\d+)/); if(mm&&/range|between|bounds|minimum/i.test(rule)&&(n<+mm[1]||n>+mm[2])) return `${f.name} must be between ${mm[1]} and ${mm[2]}.`
      break }
    case 'date': if(Number.isNaN(Date.parse(s))) return 'Enter a valid date.'; if(/not in the future/i.test(rule)&&s>new Date().toISOString().slice(0,10)) return `${f.name} cannot be in the future.`; break
    default: { const mx=rule.match(/(?:up to|at most|maximum|max)\s+(\d+)\s+characters/i); if(mx&&s.length>+mx[1]) return `${f.name} is limited to ${mx[1]} characters.` }
  }
  if(f.name==='Zip Code'&&!/^\d{5}$/.test(s)) return 'Zip code is 5 digits.'
  return null
}

export const noRecords=(m)=>!!(FD[m.id]&&FD[m.id].none)
export const noRecordsNote=(m)=>FD[m.id]?.none
