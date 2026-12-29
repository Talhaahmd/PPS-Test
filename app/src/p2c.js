// Phase 2C: deployment screen, lookup, backdating, shift change, extra guard, revoke, delete/restore,
// supervisor visit sessions, session reports and rate view. All saves go through the one gate.
import { get, mutate, me, can, audit, rows, live, byId, setting, inScope, myOffices } from './store.js'
import { today } from './core.js'
import { runGate, createDeployment, resolveRate } from './engines.js'
import { R, need, toCsv, activeHid, mentalStatus, currentPhoto, storeEligibility, checklistStatus } from './p2b.js'
import { openSup, statusAttr } from './p2d.js'

const norm=(v)=>String(v??'').trim().toLowerCase()
const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])
const nowIso=()=>new Date().toISOString()
export const addDay=(d,n=1)=>{ const x=new Date(d); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10) }

// ---------- 2C.1 screen ----------
export function screenMode(){ if(!need('createGuardDeployment')) return 'edit'; if(!need('viewDeploymentHistory')) return 'view'; return 'none' }
export function deployOptions(){ const offs=myOffices(); return {offices:offs,clients:live('clients').filter(c=>c._status==='Active'&&offs.includes(c._office)),branches:(clientId)=>{ const all=live('branches').filter(b=>b.Client===clientId&&b._status==='Active'&&offs.includes(b['Regional Office'])); const real=all.filter(b=>!b._default); return real.length?real:all }} }
export const depStatuses=()=>list('depStatuses')
export function saveDepStatus(name){ const d=need('manageMasterData'); if(d) return d; const n=String(name||'').trim(); if(!n) return R(false,{error:'Name is mandatory.'}); if(depStatuses().some(x=>norm(x)===norm(n))) return R(false,{error:'Name must be unique.'}); mutate(s=>{ s.data.depStatuses.push(n); audit('create','Deployment status '+n,null,{n}) }); return R(true) }
export const preselect=(branchId)=>{ const b=byId('branches',branchId); return {clientId:b?.Client,branchId,office:b?.['Regional Office']} }
export function backdateInfo(guardId,branchId,date){ const g=byId('guards',guardId), b=byId('branches',branchId); const applies=!!g&&date<(g._enrolled||g._created||''); if(!applies) return {applies,allowed:true,reasonRequired:false}; const exempt=!!get().offices?.find(o=>o.name===g._office)?.backdateExempt; const perm=!need('backdateGuardDeployment'); const win=openWindowFor(b?.['Regional Office']); return {applies,exempt,perm,window:win,allowed:exempt||(perm&&!!win),reasonRequired:true} }
export function success(rec,gate){ return {message:'Guard Deployed Successfully',record:rec,supervisor:rec.supervisor,warnings:gate.checks.filter(c=>c.result==='warn').map(c=>c.msg)} }

// ---------- 2C.2 lookup and profile card ----------
export function lookup(sop){ const k=norm(sop); const g=rows('guards').find(x=>norm(x['Secure Ops ID'])===k&&inScope(x._office)); if(!g||g._deleted) return R(false,{error:'not present'}); if(!statusAttr(g._status).deployable) return R(false,{error:'not deployable: status '+g._status}); return R(true,{guard:g}) }
export function profileCard(guardId,clientId){ const g=byId('guards',guardId); const open=live('deployments').filter(d=>d.Guard===guardId&&d._status==='Open'); const s=storeEligibility(guardId,clientId,null); const sup=openSup(g); const h=activeHid(guardId)
  const has=(t)=>(g.docs||[]).includes(t); const items=[['Photograph',!currentPhoto(guardId).missing],['CNIC front',has('CNIC front')],['CNIC back',has('CNIC back')],['Law-enforcement verification',(g.law||0)>=setting('minLawVerifications')],['Mental health clearance',!mentalStatus(guardId).overdue&&!!mentalStatus(guardId).last],['Assigned supervisor',!!sup],['Required documents',checklistStatus(guardId).every(x=>x.held)]].map(([label,ok])=>({label,state:ok?'green':['Photograph','CNIC front','CNIC back','Assigned supervisor'].includes(label)?'missing':'warning'}))
  return {name:g['Full Name'],photo:currentPhoto(guardId).src,designation:g.Designation,category:g.Category,status:g._status,items,store:s.exemption?{text:'Store check not required: '+s.exemption}:{held:s.held||[],missing:s.missing||[],text:s.down?s.error:s.eligible?'Eligible':'Missing '+(s.missing||[]).join(', ')},
    current:open.map(d=>({client:byId('clients',d.Client)?.['Client Name'],branch:byId('branches',d.Branch)?.['Branch Name'],shift:d.Shift,duty:d['Duty Type']||'Regular',start:d['Deployment Date']})),supervisor:sup,insurance:h?{healthId:h.healthId,client:h.client,refused:!!clientId&&clientId!==h.client}:null} }

// ---------- 2C.3 branch side: same gate, same save ----------
export const deployFromBranch=(branchId,opts)=>createDeployment({...opts,branchId})

// ---------- 2C.5 backdating ----------
export function expireWindows(){ const t=nowIso(); list('backdateWindows').forEach(w=>{ if(w.state==='Active'&&w.until<=t){ w.state='Expired'; w.closedAt=w.until } }) }
export function openWindowFor(office){ expireWindows(); return list('backdateWindows').find(w=>w.state==='Active'&&(w.offices==='All'||w.offices.includes(office)))||null }
export function openBackdateWindow({offices,until,reason,requester}){ const d=need('manageSystemSettings'); if(d) return d; if(!offices||(offices!=='All'&&!offices.length)) return R(false,{error:'Choose at least one office.'}); if(!until||new Date(until).toISOString()<=nowIso()) return R(false,{error:'Valid-until must be in the future.'}); if(!String(reason||'').trim()||!String(requester||'').trim()) return R(false,{error:'Reason and requester are mandatory.'})
  let w; mutate(()=>{ w={_id:nid('BW'),offices,until:new Date(until).toISOString(),reason,requester,by:me().email,state:'Active',at:nowIso()}; list('backdateWindows').push(w); audit('create','Backdate window',null,w) }); return R(true,{rec:w}) }
export function cancelWindow(id){ const d=need('manageSystemSettings'); if(d) return d; const w=list('backdateWindows').find(x=>x._id===id); if(!w||w.state!=='Active') return R(false,{error:'No active window.'}); mutate(()=>{ w.state='Cancelled'; audit('update','Backdate window',{state:'Active'},{state:'Cancelled'}) }); return R(true) }
export const windows=()=>{ expireWindows(); return list('backdateWindows') }
export function backdateHistory({guard='',office='',from='',to='',page=1}={}){ const all=live('deployments').filter(d=>d.Backdated&&inScope(d._office)&&(!guard||d.Guard===guard)&&(!office||d._office===office)&&(!from||d['Deployment Date']>=from)&&(!to||d['Deployment Date']<=to)).sort((a,b)=>b['Recorded At'].localeCompare(a['Recorded At'])); return {total:all.length,pageSize:50,rows:all.slice((page-1)*50,page*50).map(d=>({id:d._id,guard:d.Guard,user:d._by,reason:d.backdateReason,window:d.backdateWindow,date:d['Deployment Date']}))} }

// ---------- 2C.6 shift change ----------
export function shiftChange({deploymentId,changeDate,nextDay=false,shift,dutyType,branchId,overrideReason='',backdateReason=''}){ const d0=need('createGuardDeployment'); if(d0) return d0; const old=byId('deployments',deploymentId); if(!old||old._status!=='Open') return R(false,{error:'Choose an open deployment.'}); if(changeDate<old['Deployment Date']) return R(false,{error:'The change date cannot be before the deployment start date.'}); if(changeDate>today()) return R(false,{error:'The change date cannot be in the future.'})
  const start=nextDay?addDay(changeDate):changeDate; const duty=dutyType||old['Duty Type']||'Regular'
  if(!nextDay&&duty==='Regular'&&(old['Duty Type']||'Regular')==='Regular') return R(false,{error:'A new regular shift cannot start on the day the previous one ends; choose next day.'})
  return createDeployment({guardId:old.Guard,branchId:branchId||old.Branch,deployedAs:old['Deployed As'],shift:shift||old.Shift,date:start,dutyType:duty,depStatus:old['Deployment Status'],overrideReason,backdateReason,replaces:old._id,closeDate:changeDate}) }

// ---------- 2C.7 extra guards ----------
export const openDemandsFor=(branchId,date=today())=>live('demands').concat([]).filter(d=>d.Branch===branchId&&!d.Removed&&(!d.To||d.To>=date))
export function extraGuardCounts(branchId){ const all=live('deployments').filter(d=>d.Branch===branchId&&d['Extra Guard']); const civ=all.filter(d=>byId('guards',d.Guard)?.Category==='Civilian').length; return {total:all.length,civilian:civ,exService:all.length-civ} }
export const demandRemarks=(branchId,from,to)=>live('demands').filter(d=>d.Branch===branchId&&(!to||d.From<=to)&&(!from||!d.To||d.To>=from)).map(d=>({date:d.From,note:d.Note}))

// ---------- 2C.8 revoke ----------
export const insuredReasons=()=>list('insuredReasons')
export function revoke(id,date,reason,{insuredReason='',removeFromAttendance=false}={}){ const p=need('revokeGuardDeployment'); if(p) return p; const d=byId('deployments',id); if(!d||d._status!=='Open') return R(false,{error:'Only an open deployment can be revoked.'}); if(!inScope(d._office)) return R(false,{error:'Outside your regional offices.'}); if(!reason||reason.trim().length<3) return R(false,{error:'A reason is mandatory.'})
  if(date>today()||date<d['Deployment Date']) return R(false,{error:`Revoke date ${date} is invalid: it must not be in the future or before the deployment date ${d['Deployment Date']}.`})
  const regular=(d['Duty Type']||'Regular')==='Regular'; const ot=regular?live('deployments').filter(x=>x.Guard===d.Guard&&x._status==='Open'&&x['Duty Type']==='Overtime'):[]
  const later=ot.find(x=>x['Deployment Date']>date); if(later) return R(false,{error:`Revocation refused: an overtime deployment at ${byId('branches',later.Branch)?.['Branch Name']} starts on ${later['Deployment Date']}, after the revoke date.`})
  if(activeHid(d.Guard)&&!insuredReasons().includes(insuredReason)) return R(false,{error:'Choose the insured revoking reason.'})
  const posted=list('salaryRuns').filter(r=>['Posted','Locked'].includes(r.state)&&r.month>=d['Deployment Date'].slice(0,7)&&r.month<=date.slice(0,7)).map(r=>r.month)
  mutate(s=>{ [d,...ot].forEach(x=>{ const b={...x}; Object.assign(x,{'End Date':date,_status:'Closed',currentlyDeployed:false,_revokeReason:reason,revokedBy:me().email,revokedAt:nowIso(),insuredReason:insuredReason||'',removeFromAttendance}); audit('revoke','Deployment '+x._id,b,x); if(removeFromAttendance) audit('update','Attendance exclusion '+x._id,{removeFromAttendance:false},{removeFromAttendance:true}) })
    const g=byId('guards',d.Guard); if(g&&regular&&!s.data.deployments.some(x=>x.Guard===g._id&&x._status==='Open'&&!x._deleted&&(x['Duty Type']||'Regular')==='Regular')) statusByDeployment(g,'Default',date,'revocation')
    countInSession(d,'revoke') })
  return R(true,{posted,closed:1+ot.length}) }
export function statusByDeployment(g,to,date,channel){ if(g._status===to) return; const from=g._status; g._status=to; list('statusHist').push({_id:nid('SH'),guard:g._id,sop:g['Secure Ops ID'],from,to,date,at:nowIso(),actor:'System',system:true,triggeredBy:me()?.email,channel:'deployment',reason:channel}); audit('status','Guard '+g['Secure Ops ID'],{status:from},{status:to,system:true}) }

// ---------- 2C.9 delete and restore ----------
export function softDelete(id,reason=''){ const p=need('deleteGuardDeployment'); if(p) return p; const d=byId('deployments',id); if(!d||d._deleted) return R(false,{error:'Deployment not found.'}); if(!d['End Date']||d._status==='Open') return R(false,{error:'Please revoke the guard deployment first.'}); if(!inScope(d._office)) return R(false,{error:'Outside your regional offices.'})
  mutate(()=>{ const b={...d}; Object.assign(d,{_deleted:true,deletedBy:me().email,deletedAt:nowIso(),deleteReason:reason,statusBeforeDelete:byId('guards',d.Guard)?._status}); audit('delete','Deployment '+id,b,d) }); return R(true) }
export function restoreDeployment(id){ const p=need('restoreGuardDeployment'); if(p) return p; const d=byId('deployments',id); if(!d?._deleted) return R(false,{error:'The deployment is not deleted.'}); if(!inScope(d._office)) return R(false,{error:'Outside your regional offices.'})
  mutate(s=>{ const b={...d}; d._deleted=false; d.restoredBy=me().email; d.restoredAt=nowIso(); if(d._status==='Open'&&(d['Duty Type']||'Regular')==='Regular'){ const g=byId('guards',d.Guard); statusByDeployment(g,d.statusBeforeDelete,today(),'restore') } audit('restore','Deployment '+id,b,d) }); return R(true) }
export function deletedReport(){ const p=need('viewDeploymentHistory'); if(p) return p; return R(true,{rows:rows('deployments').filter(d=>d._deleted&&inScope(d._office)).map(d=>({id:d._id,guard:d.Guard,by:d.deletedBy,at:d.deletedAt,statusBefore:d.statusBeforeDelete}))}) }
export const historyTab=(guard)=>rows('deployments').filter(d=>d.Guard===guard).map(d=>({id:d._id,from:d['Deployment Date'],to:d['End Date'],shift:d.Shift,duty:d['Duty Type']||'Regular',client:byId('clients',d.Client)?.['Client Name'],deleted:!!d._deleted}))

// ---------- 2C.10 sessions ----------
export const activeSession=(user=me()?.id)=>list('visits').find(s=>s.user===user&&!s.end)||null
const openVisit=(s)=>s.visits.find(v=>!v.end)
const closeVisit=(s,action)=>{ const v=openVisit(s); if(v){ v.end=nowIso(); if(action) v.action=action } }
export function startDay(){ if(!me()) return R(false,{error:'Sign in first.'}); if(activeSession()) return R(false,{error:'A session is already running.'}); let s; mutate(()=>{ s={_id:nid('SS'),user:me().id,office:me().office,start:nowIso(),end:null,paused:0,pausedAt:null,visits:[],deployments:0,revocations:0}; list('visits').push(s); audit('create','Work session',null,{id:s._id}) }); return R(true,{rec:s}) }
const sess=(fn)=>{ const s=activeSession(); if(!s) return R(false,{error:'Start the day first.'}); let out; mutate(()=>{ out=fn(s) }); return out||R(true,{rec:s}) }
export const pause=(at=nowIso())=>sess(s=>{ if(s.pausedAt) return R(false,{error:'Already paused.'}); s.pausedAt=at })
export const resume=(at=nowIso())=>sess(s=>{ if(!s.pausedAt) return R(false,{error:'Not paused.'}); s.paused+=Math.max(0,Math.round((new Date(at)-new Date(s.pausedAt))/1000)); s.pausedAt=null })
export const eligibleSupervisors=()=>get().users.filter(u=>u.active&&get().roles.find(r=>r.id===u.roleId)?.type==='Supervisor'&&(!need('viewAllOffices')||myOffices().includes(u.office)))
export function selectSupervisor(id){ if(!eligibleSupervisors().some(u=>u.id===id)) return R(false,{error:'Choose an active supervisor in your offices.'}); return sess(s=>{ closeVisit(s,'deployment'); s.visits.push({id:nid('V'),supervisor:id,start:nowIso(),end:null,action:null,deployments:0,revocations:0,reason:''}) }) }
export function noAction(supervisor,reason){ if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'}); if(reason.length>500) return R(false,{error:'The reason is limited to 500 characters.'}); return sess(s=>{ closeVisit(s); const t=nowIso(); s.visits.push({id:nid('V'),supervisor,start:t,end:t,action:'no action',deployments:0,revocations:0,reason}) }) }
export function endDay(at=nowIso()){ return sess(s=>{ if(s.pausedAt){ s.paused+=Math.max(0,Math.round((new Date(at)-new Date(s.pausedAt))/1000)); s.pausedAt=null } closeVisit(s,'deployment'); s.end=at; s.duration=Math.max(0,Math.round((new Date(at)-new Date(s.start))/1000)-s.paused); audit('update','Work session',null,{id:s._id,duration:s.duration}) }) }
// Session counters are derived from the deployment rows, never stored as totals (NFR-INT-08).
export const sessionCount=(s,type,visit)=>rows('deployments').reduce((n,d)=>n+(d.sessionRefs||[]).filter(r=>r.session===s._id&&r.type===type&&(visit===undefined||r.visit===visit)).length,0)
export function countInSession(d,type){ const s=activeSession(); if(!s) return; const v=openVisit(s); (d.sessionRefs=d.sessionRefs||[]).push({type:type==='revoke'?'revoke':'deployment',session:s._id,visit:v?.id||null,deployment:d._id}) }
export function summaryOf(s,at=nowIso()){ const end=s.end||at; const elapsed=Math.round((new Date(end)-new Date(s.start))/1000); const working=Math.max(0,elapsed-s.paused); const visiting=s.visits.reduce((a,v)=>a+Math.round((new Date(v.end||end)-new Date(v.start))/1000),0); return {deployments:sessionCount(s,'deployment'),revocations:sessionCount(s,'revoke'),supervisors:[...new Set(s.visits.map(v=>v.supervisor))].length,working,paused:s.paused,idle:Math.max(0,working-visiting),active:!s.end} }
export function daySummary(user=me()?.id){ const s=activeSession(user)||list('visits').filter(x=>x.user===user&&x.end).sort((a,b)=>b.end.localeCompare(a.end))[0]; return s?summaryOf(s):null }
export function backfill(sessionId){ const p=need('backfillDeploymentSessions'); if(p) return p; const s=list('visits').find(x=>x._id===sessionId); if(!s) return R(false,{error:'Session not found.'}); let n=0,skip=0; mutate(()=>{ live('deployments').filter(d=>d._by===s.user&&d['Recorded At']>=s.start&&d['Recorded At']<=(s.end||nowIso())).forEach(d=>{ if((d.sessionRefs||[]).some(r=>r.session===s._id)){ skip++; return } const v=s.visits.find(v=>d['Recorded At']>=v.start&&d['Recorded At']<=(v.end||nowIso())); if(!v){ skip++; return } (d.sessionRefs=d.sessionRefs||[]).push({type:'deployment',session:s._id,visit:v.id,deployment:d._id}); n++ }); audit('update','Session backfill',null,{session:s._id,attributed:n,skipped:skip}) }); return R(true,{attributed:n,skipped:skip}) }

// ---------- 2C.11 reports ----------
export const mySessions=()=>list('visits').filter(s=>s.user===me()?.id)
export function reportSessions({live:liveOnly=false}={}){ const p=need('viewDeploymentSessionReports'); if(p) return p; return R(true,{rows:list('visits').filter(s=>myOffices().includes(s.office)&&(!liveOnly||!s.end)),refreshSeconds:Number(setting('liveRefreshSeconds')||30),refreshedAt:nowIso()}) }
export function sessionDetail(id){ const s=list('visits').find(x=>x._id===id); if(!s) return R(false,{error:'Session not found.'}); if(s.user!==me()?.id){ const p=need('viewDeploymentSessionReports'); if(p) return p } return R(true,{session:s,...countsFromRecords(id)}) }
export function countsFromRecords(sessionId){ const refs=rows('deployments').flatMap(d=>(d.sessionRefs||[]).filter(r=>r.session===sessionId)); return {deployments:refs.filter(r=>r.type==='deployment').length,revocations:refs.filter(r=>r.type==='revoke').length} }
export function exportSessions(){ const p=need('exportGuards'); if(p) return p; const t=nowIso().slice(0,16).replace(/[:T]/g,'-'); const name=`session-history_${me().email.split('@')[0]}_${t}.csv`; mutate(()=>audit('export','Session history',null,{name})); return R(true,{name,csv:toCsv(['User','Start','End','Visits','Duration s','Deployments','Revocations','Idle s'],list('visits').filter(s=>myOffices().includes(s.office)).map(s=>{ const m=summaryOf(s); return [s.user,s.start,s.end||'',s.visits.length,m.working,m.deployments,m.revocations,m.idle] }))}) }

// ---------- 2C.12 rate shown on the record ----------
export function deploymentRate(id){ const d=byId('deployments',id); const b=byId('branches',d.Branch); const r=resolveRate(d.Client,d['Deployed As'],b['Branch City'],d['Deployment Date']); if(r.error) return R(false,{error:r.error}); const see=!need('viewContractRates'); return R(true,{rateName:r.rate['Rate Name'],version:r.rate['Rate Start Date'],day:see?r.rate['Day Rate']:null,night:see?r.rate['Night Rate']:null,readOnly:true}) }

export function p2cSeed(st){
  const D=st.data; D.depStatuses=['Permanent','Temporary']; D.backdateWindows=[]; D.visits=[]; D.insuredReasons=['Client request','Medical','Disciplinary','End of posting']
  D.deployments.forEach(d=>{ d['Duty Type']=d['Duty Type']||'Regular'; d['Deployment Status']=d['Deployment Status']||'Permanent'; d.currentlyDeployed=d._status==='Open' })
  st.settings.sessionRequired={value:false,label:'Open session required before deployment (O-49)'}
  st.settings.liveRefreshSeconds={value:30,min:5,max:600,label:'Live session screen refresh (seconds)'}
}
