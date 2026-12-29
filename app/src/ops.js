// Record operations shared by the screens and by the automated test console.
import { mutate, get, me, can, canWrite, canRead, inScope, myOffices, audit, rows, live, byId, dataKeyOf, setting, notify } from './store.js'
import { CORE, MODBYID, CAP_KEYS } from './core.js'
import { fieldsOf, validate, hasApproval, statusList } from './schema.js'
import { PH1 } from './p1.js'
import { changeGuardStatus, statusFailures, enrollmentCheck } from './p2d.js'

export const fieldMap=(m)=>Object.fromEntries(fieldsOf(m).map(f=>[f.name,f]))
export function visibleRows(m,u=me(),{deleted=false}={}){
  const key=dataKeyOf(m)
  return rows(key).filter(r=>(deleted?r._deleted:!r._deleted)&&inScope(r._office,u)&&!(m.id==='1:3'&&r._default))
}
const norm=(v)=>String(v??'').trim().toLowerCase()
export function openDeployments(guardId){ return live('deployments').filter(d=>d.Guard===guardId&&d._status==='Open') }

// module specific rules (each returns an error string or null)
export const RULES={
 '1:4':{
  save(m,rec){ const sum=CAP_KEYS.reduce((a,k)=>a+(rec['Limit '+k]===''||rec['Limit '+k]==null?0:Number(rec['Limit '+k])),0); const ov=rec['Overall Guard Capacity']; if(ov!==''&&ov!=null&&sum>Number(ov)) return `The role limits add up to ${sum}, above the Overall Guard Capacity ${ov} (FR-CAP-04).`
    for(const k of CAP_KEYS){ const v=rec['Limit '+k]; if(v!==''&&v!=null&&(!Number.isInteger(Number(v))||Number(v)<0)) return k+' must be a whole number, minimum 0 (FR-CAP-02).' } return null },
  after(rec){ const b=byId('branches',rec.Branch); if(!b) return; const before={...(b.cap||{})}; b.cap=b.cap||{}; CAP_KEYS.forEach(k=>{ const v=rec['Limit '+k]; if(v===''||v==null) delete b.cap[k]; else b.cap[k]=Number(v) }); rec._applied=true; audit('update','Branch capacity '+(b['Branch Name']||b._id),before,b.cap) }},
 '1:1':{
  save(m,rec,old){
    const terr=rec['Operational Territories']||[]
    const prov={Lahore:'Punjab',Faisalabad:'Punjab',Multan:'Punjab',Karachi:'Sindh',Hyderabad:'Sindh',Peshawar:'Khyber Pakhtunkhwa',Quetta:'Balochistan',Islamabad:'Islamabad Capital Territory',Rawalpindi:'Punjab'}
    if(rec.City&&terr.length&&!terr.includes(prov[rec.City])) return `City '${rec.City}' is outside the selected operational territories (FR-CLM-05).`
    const bl=(get().data.blacklist||[]).map(x=>norm(x)); if(bl.includes(norm(rec['Client Email']))) return 'This email is on the client email blacklist (FR-CLM-03).'
    const dup=live('clients').find(c=>c._id!==rec._id&&norm(c['Client Email'])===norm(rec['Client Email'])); if(dup) return 'Client email is already used by another client, including deleted ones (CF-12).'
    if(rec.Branchless&&(rec.Latitude==null)) return null
    return null },
  del(m,r){ if(live('branches').some(b=>b.Client===r._id)) return 'Client has branches; deactivate it instead (FR-CLM-17).'; if(live('contracts').some(b=>b.Client===r._id)) return 'Client has contracts; deactivate it instead (FR-CLM-17).'; if(live('deployments').some(d=>d.Client===r._id)) return 'Client has deployments; deactivate it instead (FR-CLM-17).'; return null },
  status(m,r,to){ if(to!=='Active'&&live('deployments').some(d=>d.Client===r._id&&d._status==='Open')) return 'Guards are still deployed at this client; close the deployments first (Module 11).'; return null }},
 '1:3':{
  save(m,rec){ const dup=live('branches').find(b=>b._id!==rec._id&&b.Client===rec.Client&&norm(b['Branch Name'])===norm(rec['Branch Name'])); if(dup) return 'Branch name already exists for this client (CF-26).'
    const cl=byId('clients',rec.Client); if(cl&&cl._status!=='Active') return 'Branches can only be created for an active client.'; return null },
  del(m,r){ if(live('deployments').some(d=>d.Branch===r._id&&d._status==='Open')) return 'Guards are deployed at this branch (FR-BRN).'; return null },
  status(m,r,to){ if(to!=='Active'&&live('deployments').some(d=>d.Branch===r._id&&d._status==='Open')) return 'Deactivation refused: guards are deployed at this branch (CF-25).'; return null }},
 '1:6':{ save(m,rec){ if(rec['Contract End']<rec['Contract Start']) return 'Contract end cannot be before the start date.'; return null }},
 '1:7':{ save(m,rec){ if(rec['Rate Expiry Date']&&rec['Rate Expiry Date']<rec['Rate Start Date']) return 'Rate expiry cannot be before the start date (CF-22).'
    const ct=byId('contracts',rec.Contract); if(ct&&rec['Rate Start Date']<ct['Contract Start']) return 'Rate start cannot be before the contract start.'
    if(ct&&ct['Contract End']&&rec['Rate Start Date']>ct['Contract End']) return 'Rate start is after the contract end.'; return null }},
 '2:2A':{
  del(m,r){ if(openDeployments(r._id).length) return 'Guard has an open deployment; revoke it first (FR-SDR-01).'; return null },
  status(m,r,to){ const f=statusFailures(r,to,new Date().toISOString().slice(0,10)); return f.length?f.join(' '):null },
  save(m,rec,old){ if(!old){ const e=enrollmentCheck(rec.CNIC); if(!e.ok) return e.error } return null }},
}
Object.assign(RULES,PH1)
export function genericUnique(m){ return CORE[m.id]?.unique||null }

function applyDerived(m,rec){ if(m.id==='2:2A'&&!rec['Secure Ops ID']) rec['Secure Ops ID']='SO-'+(10000+rows('guards').length) }

export function saveRecord(m,rec,{u=me(),isNew}={}){
  if(!canRead(m,u)||!canWrite(m,u)) return {ok:false,error:'Permission denied.'}
  const key=dataKeyOf(m); const fl=fieldsOf(m); const errs={}
  applyDerived(m,rec)
  for(const f of fl){ const e=validate(f,rec[f.name]); if(e) errs[f.name]=e }
  if(Object.keys(errs).length) return {ok:false,errs,error:'Please correct the fields marked.'}
  // start/end pairs
  const sf=fl.find(f=>/start/i.test(f.name)&&f.kind==='date'), ef=fl.find(f=>/(end|expiry)/i.test(f.name)&&f.kind==='date')
  if(sf&&ef&&rec[sf.name]&&rec[ef.name]&&rec[ef.name]<rec[sf.name]) return {ok:false,errs:{[ef.name]:`${ef.name} cannot be before ${sf.name}.`},error:'Dates are inconsistent.'}
  const uq=genericUnique(m)||(fl[0]&&fl[0].kind==='text'&&fl[0].req?fl[0].name:null)
  if(uq){ const d=rows(key).find(r=>r._id!==rec._id&&norm(r[uq])===norm(rec[uq])&&norm(rec[uq])!==''); if(d) return {ok:false,errs:{[uq]:`${uq} must be unique${d._deleted?' (a deleted record already uses it)':''}.`},error:'Duplicate value.'} }
  // reference existence
  for(const f of fl) if(/^ref/.test(f.kind)&&rec[f.name]){ const k=f.kind==='ref'?f.ref:f.kind.split(':')[1]; if(k&&!byId(k,rec[f.name])) return {ok:false,errs:{[f.name]:'Selected record does not exist.'},error:'Invalid reference.'} }
  const rule=RULES[m.id]?.save; if(rule){ const e=rule(m,rec,isNew?null:byId(key,rec._id)); if(e) return {ok:false,error:e} }
  if(!inScope(rec._office,u)) return {ok:false,error:'The record is outside your regional offices.'}
  let out
  mutate(st=>{
    RULES[m.id]?.after&&RULES[m.id].after(rec,isNew)
    if(isNew){ rec._id=key+'-'+(Date.now().toString(36)+Math.floor(Math.random()*1e3)); rec._created=new Date().toISOString().slice(0,10); rec._by=u.id; rec._status=rec._status||(hasApproval(m)?'Draft':m.id==='2:2A'?'Default':'Active'); rows(key).unshift(rec); audit('create',m.title+' '+rec._id,null,rec); out=rec; RULES[m.id]?.post&&RULES[m.id].post(out,true,u,null) }
    else { const old=byId(key,rec._id); const before={...old}; Object.assign(old,rec); old._updated=new Date().toISOString(); audit('update',m.title+' '+old._id,before,old); out=old; RULES[m.id]?.post&&RULES[m.id].post(out,false,u,before) }
  })
  return {ok:true,rec:out,warnings:out._warnings||[]}
}
export function deleteRecord(m,id,reason,{u=me()}={}){
  if(!canWrite(m,u)) return {ok:false,error:'Permission denied.'}
  if(!reason||reason.trim().length<3) return {ok:false,error:'A reason is mandatory.'}
  const r=byId(dataKeyOf(m),id); if(!r) return {ok:false,error:'Record not found.'}
  const e=RULES[m.id]?.del&&RULES[m.id].del(m,r); if(e) return {ok:false,error:e}
  mutate(st=>{ const b={...r}; r._deleted=true; r._deletedReason=reason; r._deletedAt=new Date().toISOString(); (r._hist=r._hist||[]).push({at:r._deletedAt,by:u.email,from:r._status,to:'Deleted',reason}); audit('delete',m.title+' '+id,b,{deleted:true,reason}) })
  return {ok:true}
}
export function restoreRecord(m,id,{u=me()}={}){
  if(!canWrite(m,u)) return {ok:false,error:'Permission denied.'}
  const r=byId(dataKeyOf(m),id); if(!r||!r._deleted) return {ok:false,error:'Record is not deleted.'}
  mutate(()=>{ r._deleted=false; (r._hist=r._hist||[]).push({at:new Date().toISOString(),by:u.email,from:'Deleted',to:r._status,reason:'Restored'}); audit('restore',m.title+' '+id,{deleted:true},{deleted:false}) })
  return {ok:true}
}
export function changeStatus(m,id,to,reason,{u=me()}={}){
  if(!canWrite(m,u)) return {ok:false,error:'Permission denied.'}
  const r=byId(dataKeyOf(m),id); if(!r) return {ok:false,error:'Record not found.'}
  if(r._status===to) return {ok:false,error:'The record already has this status.'}
  if(!reason||reason.trim().length<3) return {ok:false,error:'A reason is mandatory for a status change.'}
  const e=RULES[m.id]?.status&&RULES[m.id].status(m,r,to); if(e) return {ok:false,error:e}
  if(hasApproval(m)){
    const flow={Draft:['Pending approval'],'Pending approval':['Approved','Rejected'],Approved:['Closed'],Rejected:['Draft'],Closed:[]}
    if(flow[r._status]&&!flow[r._status].includes(to)) return {ok:false,error:`Status cannot move from ${r._status} to ${to}.`}
    if(['Approved','Rejected'].includes(to)){ if(r._by===u.id) return {ok:false,error:'The approver must be a different user from the maker (maker–checker).'}; if(!(u.superuser||(m.perms||[]).some(p=>/^approve/i.test(p)&&can(p,u))||can('approve'+m.code,u))) return {ok:false,error:'You do not hold an approval permission for this module.'} }
  }
  if(m.id==='2:2A'){ const from=r._status; const x=changeGuardStatus({guard:id,to,reason,channel:'profile'}); if(x.ok) mutate(()=>{ const g=byId('guards',id); (g._hist=g._hist||[]).push({at:new Date().toISOString(),by:u.email,from,to,reason}) }); return x }
  mutate(()=>{ const b=r._status; r._status=to; (r._hist=r._hist||[]).push({at:new Date().toISOString(),by:u.email,from:b,to,reason}); audit('status',m.title+' '+id,{status:b},{status:to,reason}); if(to==='Pending approval') notify(null,'approval',`${m.title}: record ${id} awaits approval`,'#/m/'+encodeURIComponent(m.id)) })
  return {ok:true}
}
export function importRows(m,header,data,{u=me(),commit=false}={}){
  if(!canWrite(m,u)) return {ok:false,error:'Permission denied.'}
  const fl=fieldsOf(m); const names=fl.map(f=>f.name)
  const missing=fl.filter(f=>f.req&&!header.includes(f.name)).map(f=>f.name)
  if(missing.length) return {ok:false,error:`Header differs from the template: missing ${missing.join(', ')}. The whole sheet is rejected.`}
  const unknown=header.filter(h=>!names.includes(h)); if(unknown.length) return {ok:false,error:`Header differs from the template: unknown column ${unknown.join(', ')}. The whole sheet is rejected.`}
  if(data.length>500) return {ok:false,error:'The import limit is 500 rows per file.'}
  const staged=data.map((r,i)=>{ const rec={}; header.forEach((h,k)=>{ const f=fl.find(x=>x.name===h); let v=r[k]??''; if(f?.kind==='number'&&v!=='') v=Number(v); if(f?.kind==='bool') v=/^(true|yes|1)$/i.test(v); if(f?.kind==='multi') v=String(v).split(';').filter(Boolean); rec[h]=v })
    const errs=[]; fl.forEach(f=>{ if(f.kind==='file') return; const e=validate(f,rec[f.name]); if(e) errs.push(e) }); if(!errs.length&&RULES[m.id]?.save){ rec._office=rec._office||rec['Regional Office']||u.office; const e=RULES[m.id].save(m,rec,null); if(e) errs.push(e) }
    const uq=genericUnique(m)||(fl[0]&&fl[0].kind==='text'&&fl[0].req?fl[0].name:null); if(uq&&rows(dataKeyOf(m)).some(x=>norm(x[uq])===norm(rec[uq]))) errs.push(`${uq} already exists.`)
    return {line:i+2,rec,errs} })
  const good=staged.filter(s=>!s.errs.length)
  if(commit){ mutate(()=>{ const batch='B'+Date.now().toString(36); good.forEach(s=>{ const rec={...s.rec,_id:dataKeyOf(m)+'-'+Math.random().toString(36).slice(2,9),_office:s.rec.Office||s.rec['Regional Office']||me().office,_status:'Active',_created:new Date().toISOString().slice(0,10),_by:u.id,_batch:batch}; rows(dataKeyOf(m)).unshift(rec) }); audit('import',m.title,null,{batch,rows:good.length,rejected:staged.length-good.length}) }) }
  return {ok:true,staged,good:good.length,bad:staged.length-good.length}
}
export function exportRows(m,list,{u=me()}={}){
  if(!canRead(m,u)) return {ok:false,error:'Permission denied.'}
  const queued=list.length>setting('exportQueueRows')
  mutate(()=>audit('export',m.title,null,{rows:list.length,queued}))
  return {ok:true,queued}
}
