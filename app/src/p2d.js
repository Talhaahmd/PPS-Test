// Phase 2D: guard statuses, the single status service, history, bulk routes, training periods,
// blacklist, soft delete, requisition decisions and single-guard transfer.
import { get, mutate, me, audit, rows, live, byId, setting, inScope } from './store.js'
import { today, dayDiff, GUARD_STATUS_ATTR } from './core.js'
import { unreturnedFor } from './engines.js'
import { R, need, toCsv } from './p2b.js'
import { transferGuardsOp } from './p0.js'

const norm=(v)=>String(v??'').trim().toLowerCase()
const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])
export const ATTRS=['deployable','terminal','releasesCnic','clearance','inventory','stopsPayroll','endsSupervision','blacklisting','training','bulkOffered','inactiveList']
export const statuses=()=>list('guardStatuses')
export const statusByName=(n)=>statuses().find(s=>s.name===n)
export const statusAttr=(n)=>statusByName(n)||GUARD_STATUS_ATTR[n]||{}
export const palette=()=>list('palette')
export const colourFree=(c,exceptId)=>!statuses().some(s=>s._id!==exceptId&&s.colour===c)
export function saveStatus(rec){ const d=need('manageGuardStatuses'); if(d) return d; const name=String(rec.name||'').trim(); if(!name) return R(false,{error:'The display value is mandatory.'}); if(statuses().some(s=>s._id!==rec._id&&norm(s.name)===norm(name))) return R(false,{error:'The display value must be unique.'})
  if(rec.colour&&!palette().includes(rec.colour)) return R(false,{error:'Choose a colour from the palette.'}); if(rec.colour&&!colourFree(rec.colour,rec._id)) return R(false,{error:`That colour already belongs to the status '${statuses().find(s=>s._id!==rec._id&&s.colour===rec.colour)?.name}'.`})
  let out; mutate(s=>{ const old=rec._id&&statusByName(statuses().find(x=>x._id===rec._id)?.name); if(old){ const b={...old}; const was=old.name; Object.assign(old,rec,{name,code:old.code}); if(was!==name) s.data.guards.forEach(g=>{ if(g._status===was) g._status=name }); out=old; audit('update','Guard status '+name,b,old) }
    else { out={...Object.fromEntries(ATTRS.map(a=>[a,false])),...rec,name,_id:nid('ST'),code:'S'+(statuses().length+1),retired:false}; statuses().push(out); audit('create','Guard status '+name,null,out) } }); return R(true,{rec:out}) }
const referenced=(n)=>rows('guards').some(g=>g._status===n)||list('statusHist').some(h=>h.to===n||h.from===n)
export function deleteStatus(id){ const d=need('manageGuardStatuses'); if(d) return d; const s=statuses().find(x=>x._id===id); if(!s) return R(false,{error:'Not found.'}); if(referenced(s.name)){ mutate(()=>{ s.retired=true; audit('update','Guard status '+s.name,{retired:false},{retired:true}) }); return R(false,{retired:true,error:`Cannot delete: ${rows('guards').filter(g=>g._status===s.name).length} guards hold this status. '${s.name}' could not be deleted and has been retired; it is no longer offered.`}) }
  mutate(st=>{ st.data.guardStatuses=st.data.guardStatuses.filter(x=>x._id!==id); audit('delete','Guard status '+s.name,s,null) }); return R(true) }

export const openSup=(g)=>g._supHist?g._supHist.find(h=>!h.end)?.user??null:g.Supervisor||null
export const supervisorCount=(user)=>live('guards').filter(g=>openSup(g)===user).length
export const docPurpose=(type)=>rows('docTypes').find(t=>t.Name===type)?.purpose||''
const holds=(guard,purpose)=>list('gdocs').some(x=>x.guard===guard&&!x.removed&&docPurpose(x.type)===purpose)

export function statusFailures(g,to,date){ const f=[]; if(!g||g._deleted) return ['The guard does not exist or is deleted.']; if(!inScope(g._office)) return ['The guard is outside your regional offices.']
  if(live('deployments').some(d=>d.Guard===g._id&&d._status==='Open')) f.push('Guard is Currently Deployed. Status Cannot be changed')
  const s=statusByName(to); if(!s||s.retired) f.push('The new status does not exist or is retired.'); const a=s||{}
  if(a.clearance){ if(!holds(g._id,'clearance')) f.push('A clearance document is required.'); if(!holds(g._id,'affidavit')) f.push('A clearance affidavit is required.') }
  if(a.inventory){ const it=unreturnedFor(g._id); if(it.length) f.push('Inventory not returned: '+it.map(i=>(byId('products',i.Product)?.Name||i.Product)+' × '+(i.Qty||1)).join(', ')+'.') }
  if(s&&!a.releasesCnic){ const other=rows('guards').find(x=>x._id!==g._id&&x.CNIC===g.CNIC&&!x._deleted&&!statusAttr(x._status).releasesCnic); if(other) f.push(`Another guard (${other['Secure Ops ID']}) holds this CNIC as ${other._status}.`) }
  if(date>today()) f.push('The status date cannot be in the future.'); if(date<(g._enrolled||g._created||'')) f.push('The status date cannot be before enrollment.')
  return f }
// writes status, history, training, supervisor link and audit. Caller must already be inside mutate.
export function applyStatus(s,g,to,date,{channel,reason='',system=false}){ const from=g._status; const a=statusAttr(to); g._status=to
  list('statusHist').push({_id:nid('SH'),guard:g._id,sop:g['Secure Ops ID'],from,to,date,at:new Date().toISOString(),actor:system?'System':me().email,system,triggeredBy:me()?.email,channel,reason})
  const open=list('trainingRec').find(t=>t.guard===g._id&&!t.end); if(open&&!a.training){ open.end=date; open.after=to } if(a.training&&!open) list('trainingRec').push({_id:nid('TR'),guard:g._id,start:date,end:null,before:from,after:null})
  if(a.endsSupervision){ g._supHist=g._supHist||[{user:g.Supervisor,start:g._created,end:null}]; const o=g._supHist.find(h=>!h.end); if(o) o.end=date; g.Supervisor=null }
  if(to==='Terminated') g.terminationDate=date; if(to==='Resigned') g.resignationDate=date
  audit('status','Guard '+g['Secure Ops ID'],{status:from},{status:to,date,channel,reason}) }
export function changeGuardStatus({guard,to,date=today(),reason='',channel='profile'}){ const d=need('changeGuardStatus'); if(d) return d; const g=byId('guards',guard); if(!g) return R(false,{error:'Guard not found.'}); if(g._status===to) return R(false,{error:'The guard already has this status.'})
  const f=statusFailures(g,to,date); if(f.length) return R(false,{error:f.join(' '),failures:f}); mutate(s=>applyStatus(s,byId('guards',guard),to,date,{channel,reason})); return R(true,{inventorySkipped:false}) }
export const historyOf=(guard)=>list('statusHist').filter(h=>h.guard===guard).slice().reverse()
export function statusHistoryTab(guard){ const d=need('viewGuard'); return d||R(true,{rows:historyOf(guard)}) }
export function statusAsAt(guard,date){ const h=list('statusHist').filter(x=>x.guard===guard&&x.date<=date); return h.length?h[h.length-1].to:(list('statusHist').find(x=>x.guard===guard)?.from||byId('guards',guard)?._status) }

// ---------- leaving checklist (2D.7) ----------
export function leavingChecklist(guard,to,date=today()){ const g=byId('guards',guard); const a=statusAttr(to); return [['Deployment closed',!live('deployments').some(d=>d.Guard===guard&&d._status==='Open')],...(a.clearance?[['Clearance document held',holds(guard,'clearance')],['Clearance affidavit held',holds(guard,'affidavit')]]:[]),...(a.inventory?[['Inventory returned',!unreturnedFor(guard).length]]:[]),...(a.endsSupervision?[['Supervisor released',true]]:[]),['Status date valid',date<=today()&&date>=(g._created||'')]] }

// ---------- bulk screen and import (2D.5, 2D.6) ----------
export function inactiveListing(){ const d=need('viewGuard'); if(d) return d; return R(true,{rows:live('guards').filter(g=>inScope(g._office)&&statusAttr(g._status).inactiveList).map(g=>{ const ends=live('deployments').filter(x=>x.Guard===g._id&&x['End Date']).map(x=>x['End Date']).sort(); const last=ends[ends.length-1]||''; const inv=unreturnedFor(g._id); return {g,lastRevoke:last,days:last?dayDiff(last,today()):null,inventory:inv.length,items:inv} }).sort((a,b)=>b.lastRevoke.localeCompare(a.lastRevoke))}) }
export const bulkTargets=()=>{ const u=me(); const full=!need('manageGuardStatuses'); return statuses().filter(s=>!s.retired&&(full||s.bulkOffered)).map(s=>s.name) }
export function bulkStatus(guardIds,to,date=today(),reason=''){ const d=need('changeGuardStatus'); if(d) return d; const max=Number(setting('bulkStatusLimit')||500); if(guardIds.length>max) return R(false,{error:`A batch is limited to ${max} guards; use the import for larger lists.`}); if(!bulkTargets().includes(to)) return R(false,{error:'That status is not offered on the bulk screen.'})
  return R(true,{results:guardIds.map(id=>{ const r=changeGuardStatus({guard:id,to,date,reason,channel:'bulk screen'}); return {guard:byId('guards',id)?.['Secure Ops ID']||id,updated:r.ok,reason:r.ok?'updated':r.error} })}) }
export const IMPORT_HEADER=['Secure Ops ID','Status','Effective date','Reason']
export const importTemplate=()=>toCsv(IMPORT_HEADER,[])
export function importStatuses(header,data,{batchDate=today()}={}){ const d=need('guardBulkOperations')||need('changeGuardStatus'); if(d) return d; const alias={'parwest id':'secure ops id',status:'status'}; const keys=header.map(h=>alias[norm(h)]||norm(h)); if(!keys.includes('secure ops id')||!keys.includes('status')) return R(false,{error:'The template needs Secure Ops ID and Status columns.'}); if(data.length>Number(setting('importMaxRows')||500)) return R(false,{error:'The file exceeds the import row limit.'})
  let blank=0; const report=data.map((r,i)=>{ const v=Object.fromEntries(keys.map((k,j)=>[k,r[j]])); if(r.every(x=>!String(x??'').trim())){ blank++; return null } const g=live('guards').find(x=>norm(x['Secure Ops ID'])===norm(v['secure ops id'])&&inScope(x._office)); if(!g) return {row:i+2,ok:false,reason:'Guard not found in your offices.'}; const s=statuses().find(x=>norm(x.name)===norm(v.status)); if(!s) return {row:i+2,ok:false,reason:'Status does not exist.'}; const c=changeGuardStatus({guard:g._id,to:s.name,date:v['effective date']||batchDate,reason:v.reason||'',channel:'import'}); return {row:i+2,ok:c.ok,reason:c.ok?'updated':c.error} }).filter(Boolean)
  mutate(()=>audit('import','Guard status file',null,{rows:report.length,updated:report.filter(x=>x.ok).length}))
  return R(true,{report,blank,progress:100,errorCsv:toCsv(['Row','Reason'],report.filter(x=>!x.ok).map(x=>[x.row,x.reason]))}) }

// ---------- blacklist (2D.9) ----------
const CNIC=/^\d{5}-\d{7}-\d$/
export const blacklisted=(cnic,date=today())=>list('guardBlacklist').find(e=>e.cnic===String(cnic).trim()&&!e.removed&&(!e.expiry||e.expiry>date))
export function addBlacklist({cnic,reason,expiry='',review=''}){ const d=need('manageGuardBlacklist'); if(d) return d; const c=String(cnic||'').trim(); if(!CNIC.test(c)) return R(false,{error:'CNIC must be #####-#######-#.'}); if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'}); if(blacklisted(c)) return R(false,{error:'This CNIC is already blacklisted.'})
  const holders=rows('guards').filter(g=>!g._deleted&&g.CNIC===c); if(holders.some(g=>!statusAttr(g._status).blacklisting)) return R(false,{error:'Guard is currently active. Please terminate the guard first to blacklist'})
  mutate(()=>{ const e={_id:nid('BL'),cnic:c,reason,expiry,review,by:me().email,at:today(),office:holders[0]?._office||''}; list('guardBlacklist').push(e); audit('create','Blacklist '+c,null,e) }); return R(true) }
export function blacklistList({q='',page=1,size=20}={}){ const all=list('guardBlacklist').filter(e=>!e.removed&&(!e.office||inScope(e.office))).map(e=>({...e,name:rows('guards').find(g=>g.CNIC===e.cnic)?.['Full Name']||''})).filter(e=>!q||norm(e.cnic+e.reason+e.name).includes(norm(q))); return {total:all.length,rows:all.slice((page-1)*size,page*size)} }
export function removeBlacklist(id,reason){ const d=need('manageGuardBlacklist'); if(d) return d; if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'}); const e=list('guardBlacklist').find(x=>x._id===id&&!x.removed); if(!e) return R(false,{error:'Entry not found.'}); mutate(()=>{ e.removed={by:me().email,at:today(),reason}; audit('update','Blacklist '+e.cnic,{active:true},{removed:e.removed}) }); return R(true) }
export const reviewDue=()=>list('guardBlacklist').filter(e=>!e.removed&&(e.review||e.expiry)&&dayDiff(today(),e.review||e.expiry)<=Number(setting('alertLeadDays'))&&(e.review||e.expiry)>=today())
export const enrollmentCheck=(cnic,override=false)=>{ const e=blacklisted(cnic); if(!e) return R(true); if(override&&!need('manageGuardBlacklist')) return R(true,{blacklisted:true,overridden:true}); return R(false,{blacklisted:true,error:'This CNIC is blacklisted: '+e.reason+'. Enrollment is refused.'}) }

// ---------- soft delete and reactivate (2D.10) ----------
export function deleteGuard(id,reason){ const d=need('deleteGuard'); if(d) return d; const g=byId('guards',id); if(!g||g._deleted) return R(false,{error:'Guard not found.'}); if(!inScope(g._office)) return R(false,{error:'Outside your regional offices.'}); if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'}); if(live('deployments').some(x=>x.Guard===id&&x._status==='Open')) return R(false,{error:'The guard has an open deployment; revoke it first.'})
  mutate(()=>{ g._deleted=true; g._deletedAt=today(); g._deletedBy=me().email; g._deletedReason=reason; (g._events=g._events||[]).push({event:'deleted',at:today(),by:me().email,reason}); audit('delete','Guard '+g['Secure Ops ID'],{deleted:false},{deleted:true,reason}) }); return R(true) }
export function deletedGuards(){ const d=need('viewGuard'); if(d) return d; return R(true,{rows:rows('guards').filter(g=>g._deleted&&inScope(g._office)).map(g=>({g,by:g._deletedBy,at:g._deletedAt,reason:g._deletedReason}))}) }
export function reactivateGuard(id,{date=today(),reason='',status='Default'}={}){ const d=need('restoreGuard'); if(d) return d; const g=byId('guards',id); if(!g?._deleted) return R(false,{error:'The guard is not deleted.'}); if(!inScope(g._office)) return R(false,{error:'Outside your regional offices.'}); if(date>today()||date<g._deletedAt) return R(false,{error:'The activation date must be between the delete date and today.'}); if(!String(reason).trim()) return R(false,{error:'A reason is mandatory.'}); if(!statuses().some(s=>s.name===status&&!s.retired&&!s.terminal)) return R(false,{error:'Choose an allowed status.'})
  mutate(s=>{ g._deleted=false; (g._events=g._events||[]).push({event:'reactivated',at:date,by:me().email,reason}); applyStatus(s,g,status,date,{channel:'profile',reason}); audit('restore','Guard '+g['Secure Ops ID'],{deleted:true},{deleted:false,reason}) }); return R(true) }
export const guardEvents=(id)=>byId('guards',id)?._events||[]

// ---------- requisition (2D.11) ----------
export const approvalStates=()=>list('approvalStates')
export const requisitionOf=(g)=>g.requisition||'Pending'
export function decideRequisition(guard,state,comment=''){ const d=need('updateRequisitions'); if(d) return d; const g=byId('guards',guard); if(!g) return R(false,{error:'Guard not found.'}); if(!inScope(g._office)) return R(false,{error:'Outside your regional offices.'}); if(!approvalStates().includes(state)) return R(false,{error:'Choose an approval state.'}); if(state==='Rejected'&&!String(comment).trim()) return R(false,{error:'A comment is mandatory for Rejected.'})
  mutate(()=>{ const b=g.requisition||'Pending'; g.requisition=state; (g.reqHist=g.reqHist||[]).push({author:me().email,at:new Date().toISOString(),state,comment}); audit('update','Requisition '+g['Secure Ops ID'],{state:b},{state,comment}) }); return R(true) }
export const age=(g,at=today())=>g['Date of Birth']?Math.floor((dayDiff(g['Date of Birth'],at))/365.25):null
export function requisitionList({state='',q='',page=1,size=20}={}){ const d=need('viewGuard'); if(d) return d; const max=Number(setting('maxGuardAge')||60); const all=live('guards').filter(g=>inScope(g._office)&&(!state||requisitionOf(g)===state)&&(!q||norm(g['Secure Ops ID']+' '+g['Full Name']).includes(norm(q)))); return R(true,{total:all.length,rows:all.slice((page-1)*size,page*size).map(g=>({g,state:requisitionOf(g),introducer:g['Introducer Name']||g.introducer||'',overAge:age(g)!=null&&age(g)>max}))}) }

// ---------- single-guard reassignment through the P0 transfer (2D.12) ----------
export const reassignGuard=(guard,to)=>{ const g=byId('guards',guard); const from=openSup(g); return transferGuardsOp(from,to,[guard]) }

export function p2dSeed(st){
  const D=st.data; const no=Object.fromEntries(ATTRS.map(a=>[a,false]))
  const S=(name,colour,on,i)=>({_id:'ST'+(i+1),code:'S'+(i+1),name,colour,retired:false,...no,...Object.fromEntries(on.map(a=>[a,true]))})
  D.palette=['navy','blue','light-blue','grey','dark-grey','black','white','steel','slate','ice','charcoal','sky']
  D.guardStatuses=[['Present','navy',['deployable']],['Default','blue',['deployable','bulkOffered']],['Pending','light-blue',['deployable','inactiveList']],['On Training','sky',['training']],['Inactive','grey',['bulkOffered','inactiveList']],['Resigned','dark-grey',['terminal','clearance','stopsPayroll','endsSupervision']],['Terminated','black',['terminal','releasesCnic','clearance','inventory','stopsPayroll','endsSupervision','blacklisting']],['Blacklisted','charcoal',['stopsPayroll','blacklisting']]].map(([n,c,on],i)=>S(n,c,on,i))
  const legacy={Present:1,Default:12,Pending:17}; D.guardStatuses.forEach(x=>{ if(legacy[x.name]) x.legacyId=legacy[x.name] }); [['Status 2 (unnamed, O-36)','steel',2],['Status 15 (unnamed, O-36)','slate',15]].forEach(([n,c,l])=>D.guardStatuses.push({...S(n,c,[],D.guardStatuses.length),legacyId:l}))
  D.statusHist=[]; D.trainingRec=[]; D.guardBlacklist=[]; D.approvalStates=['Pending','Accepted','Rejected']
  const dep=new Set(D.deployments.filter(d=>d._status==='Open').map(d=>d.Guard)); D.guards.forEach(g=>{ if(g._status==='Active') g._status=dep.has(g._id)?'Present':'Default'; if(!D.guardStatuses.some(s=>s.name===g._status)) g._status='Inactive' })
  D.docTypes.push({_id:'gdt-p',Name:'Pension book',applies:'guard',purpose:'pension',_status:'Active'},{_id:'gdt-c',Name:'Clearance certificate',applies:'guard',purpose:'clearance',_status:'Active'},{_id:'gdt-a',Name:'Clearance affidavit',applies:'guard',purpose:'affidavit',_status:'Active'})
  D.docTypes.forEach(t=>{ if(t.Name==='Discharge book') t.purpose='discharge' })
  st.settings.bulkStatusLimit={value:500,min:1,max:5000,label:'Bulk status change batch limit'}
  st.settings.importMaxRows=st.settings.importMaxRows||{value:5000,min:1,max:5000,label:'Import row limit'}
}
