import { markAttendance as p3Mark } from './p3.js'
// Business engines: deployment gate, payroll run, billing run, stock ledger. Pure functions over the store.
import { get, mutate, me, can, rows, live, byId, setting, audit, nextSeq, notify, nameOfRef, inScope, myOffices } from './store.js'
import { statusAttr, openSup, docPurpose, requisitionOf } from './p2d.js'
import { statusByDeployment, countInSession, backdateInfo, activeSession } from './p2c.js'
import { checklistFor, heldPledges, storeEligibility, activeBank, openAssignment, msgText, logStoreFailure, latestVerifs, verifStatuses, verifTypes } from './p2b.js'
import { GUARD_STATUS_ATTR, CAP_KEYS, daysInMonth, dayDiff, today, CITY_OFFICE } from './core.js'

const prov={Lahore:'Punjab',Faisalabad:'Punjab',Multan:'Punjab',Karachi:'Sindh',Hyderabad:'Sindh',Peshawar:'Khyber Pakhtunkhwa',Quetta:'Balochistan',Islamabad:'Islamabad Capital Territory',Rawalpindi:'Punjab'}
export const provinceOf=(c)=>prov[c]||''
export const TAX={Punjab:16,Sindh:13,'Khyber Pakhtunkhwa':15,Balochistan:15,'Islamabad Capital Territory':16}
export const READINESS_DEFAULT={Photograph:'Enforce','CNIC front':'Enforce','CNIC back':'Enforce','Ex-service papers':'Enforce','Assigned supervisor':'Enforce','Law-enforcement verification':'Enforce','Mental health clearance':'Warn','Bank account':'Warn','Pledged documents':'Warn','Other required documents':'Warn',Insurance:'Warn',Residence:'Record only','SIM network':'Record only','Requisition approval':'Warn'}
export const readiness=()=>get().data.readiness||READINESS_DEFAULT

// ---------------- rate resolution (one service: gate, billing, payroll) ----------------
export function resolveRate(clientId,deployedAs,city,date,category='Civilian'){
  const cons=live('contracts').filter(c=>c.Client===clientId&&c['Contract Start']<=date&&(!c['Contract End']||c['Contract End']>=date))
  if(!cons.length) return {error:'This client does not contain a contract covering '+date+'.'}
  const cands=live('rates').filter(r=>cons.some(c=>c._id===r.Contract)&&r['Guard Type']===deployedAs&&r['Rate Start Date']<=date&&(!r['Rate Expiry Date']||r['Rate Expiry Date']>=date)&&r._status==='Active')
  if(!cands.length) return {error:`No rate for ${deployedAs} on ${date}`}
  const allC=(v)=>!v||v==='All cities'||v==='All provinces'; const score=(r)=>(allC(r.City)?0:r.City===city?4:-9)+(allC(r.Province)?0:r.Province===provinceOf(city)?2:-9)+(r['Ex-service Category']===category?1:0)
  const best=cands.map(r=>[score(r),r]).filter(x=>x[0]>=0).sort((a,b)=>b[0]-a[0]||b[1]['Rate Start Date'].localeCompare(a[1]['Rate Start Date']))[0]
  if(!best) return {error:`No rate covers ${city}`}
  return {rate:best[1],contract:cons[0]}
}
export function resolveAssoc(branch,client,kind){ // FR-BMA-06: branch first, then client
  return branch?.['Branch '+kind]||client?.[kind]||null
}

// ---------------- deployment gate ----------------
export function runGate({guardId,branchId,deployedAs,shift,date,extra=false,revokeDate='',dutyType='Regular',backdateReason='',replaces='',demandId='',u=me()}){
  const checks=[]; const add=(id,label,result,msg,fr)=>checks.push({id,label,result,msg,fr})
  const g=byId('guards',guardId), b=byId('branches',branchId); const cl=b&&byId('clients',b.Client)
  if(!g){ add('guard','Guard record','fail','Select a guard.','FR-ELG'); return {checks,ok:false} }
  if(!b||!cl){ add('branch','Branch and client','fail','Select a branch.','FR-GAT-01'); return {checks,ok:false} }
  add('scope','Regional scope',inScope(g._office,u)?'pass':'fail',inScope(g._office,u)?'Guard is inside your regional offices.':'Guard belongs to an office outside your scope.','CF-P2-04')
  const attr=statusAttr(g._status)
  add('status','Guard status',attr.deployable?'pass':'fail',attr.deployable?`${g._status} is deployable.`:`${g._status} is not deployable.`,'FR-GSM-01')
  const open=live('deployments').filter(d=>d.Guard===g._id&&d._status==='Open'&&d._id!==replaces&&(d['Duty Type']||'Regular')==='Regular')
  const blocked=dutyType==='Regular'&&open.length
  add('open','One regular duty',blocked?'fail':'pass',blocked?'This guard already has another active regular duty deployment.':'No other regular duty.','FR-DGX-05')
  add('client','Client active',cl._status==='Active'?'pass':'fail',cl._status==='Active'?'Client is active.':'Client is inactive.','FR-GAT-01')
  add('branch','Branch active',b._status==='Active'?'pass':'fail',b._status==='Active'?'Branch is active.':'The branch is inactive','FR-GAT-01')
  const rr=resolveRate(cl._id,deployedAs||g.Designation,b['Branch City'],date,g.Category)
  add('contract','Contract in force',rr.error&&/contract/i.test(rr.error)?'fail':'pass',rr.error&&/contract/i.test(rr.error)?rr.error:'Contract covers the deployment date.','CF-P2-21')
  add('rate','Rate for role, city and date',rr.error&&!/contract/i.test(rr.error)?'fail':rr.error?'fail':'pass',rr.error&&!/contract/i.test(rr.error)?rr.error:rr.rate?`Rate ${rr.rate['Rate Name']} resolves (most specific wins).`:'Contract missing.','FR-RAT-10')
  // capacity
  const key=(DESIG(deployedAs||g.Designation))+' '+shift
  const lim=b.cap?.[key]
  const used=live('deployments').filter(d=>d.Branch===b._id&&d._status==='Open'&&d['Deployed As']===(deployedAs||g.Designation)&&d.Shift===shift&&!d['Extra Guard']).length
  if(extra){
    const dem=live('demands').find(d=>d.Branch===b._id&&!d.Removed&&(!demandId||d._id===demandId))
    add('demand','Extra guard demand',dem?'pass':'fail',dem?'An open demand exists for this branch.':'An extra guard must be posted against an open demand (CF-P2-23).','FR-EGD-06')
    const reg=live('deployments').some(d=>d.Branch===b._id&&d._status==='Open'&&!d['Extra Guard']); add('regular','A regular guard is posted',reg?'pass':'fail',reg?'A regular guard is posted at the branch.':'An extra guard cannot be deployed to a branch with no regular guard posted.','FR-EGD-04')
    add('revoke','Revoke date after deployment date',revokeDate>date?'pass':'fail',revokeDate>date?'Revoke date is later than the deployment date.':'The revoke date must be later than the deployment date.','FR-EGD-05')
  } else if(lim==null||lim===undefined) add('cap','Capacity',`pass`,`No limit set for ${key} (empty means no limit).`,'CF-32')
  else add('cap','Capacity',used<lim?'pass':'fail',used<lim?`${used} of ${lim} used for ${key}.`:`Capacity reached for ${key}: ${used} of ${lim}${lim===0?' (zero means none allowed)':''}.`,'CF-28')
  const sup=resolveAssoc(b,cl,'Supervisor'), mgr=resolveAssoc(b,cl,'Manager')
  add('assoc','Supervisor and manager',sup&&mgr?'pass':'fail',sup&&mgr?'Supervisor and manager resolve at branch or client level.':'No supervisor or manager resolves for this branch (CF-20).','FR-BMA-06')
  { const other=g['Health ID']&&g['Health Client']&&g['Health Client']!==cl._id; const pols=live('m_1:9').filter(p=>p.Client===(g['Health Client']||cl._id)); const expired=g['Health ID']&&pols.length&&!pols.some(p=>p.Status==='Active'&&p['Start Date']<=date&&date<=p['End Date'])&&g['Health Client']===cl._id
    add('ins','Health identifier',other?'fail':expired?'fail':g['Health ID']?'pass':'warn',other?"This guard's health identifier belongs to another client's policy (FR-INS-05).":expired?'The insurance policy has expired; new deployments tied to it are refused (FR-INS-07).':g['Health ID']?'Active health identifier.':'No health identifier recorded.','FR-INS-05') }
  const rd=readiness(); const mode=(n)=>rd[n]||READINESS_DEFAULT[n]||'Warn'
  const pushR=(name,ok,msg)=>{ const md=mode(name); add('rd-'+name,'Readiness: '+name,ok?'pass':md==='Enforce'?'fail':md==='Warn'?'warn':'pass',ok?'Present.':md==='Record only'?msg+' (recorded only)':msg,'CF-P2-31') }
  const off=(get().offices||[]).find(o=>o.name===g._office)||{}; const held=(t)=>(g.docs||[]).includes(t); const ownSup=openSup(g)
  pushR('Photograph',!!g.Photograph,'Profile picture is not uploaded')
  pushR('CNIC front',held('CNIC front'),'Original CNIC (Front Side) not Attached')
  pushR('CNIC back',held('CNIC back'),'Original CNIC (Back Side) not Attached')
  pushR('Ex-service papers',!(get().data.exPapersCategories||['Army','Mujahid']).includes(g.Category)||!!off.exPapersExempt||(g.docs||[]).some(t=>['discharge','pension'].includes(docPurpose(t))),'Discharged Book and pension book not Attached')
  pushR('Assigned supervisor',!!ownSup||!!off.supExempt,'Supervisor Not Assigned To this Guard')
  pushR('Law-enforcement verification',(g.law||0)>=setting('minLawVerifications'),`Police Verification not Attached: ${setting('minLawVerifications')} accepted verification(s) of different types needed; missing ${missingVerifs(g._id).join(', ')}`)
  const mf=g['Mental Fitness Date']; pushR('Mental health clearance',!!mf&&dayDiff(mf,date)<=setting('mentalWindowDays'),mf?`Mental health clearance is overdue; it was due ${dueDate(mf,setting('mentalWindowDays'))}.`:'Mental health clearance is missing.')
  pushR('Bank account',!!activeBank(g._id),'No active bank account on file.')
  pushR('Pledged documents',!heldPledges(g._id).length,'A pledged document is held for this guard.')
  pushR('Other required documents',checklistFor(g.Category).filter(t=>!/^CNIC/.test(t)&&!['discharge','pension'].includes(docPurpose(t))).every(held),'A required document is missing.')
  pushR('Insurance',!!g['Health ID'],'No health identifier.')
  pushR('Residence',b['Regional Office']===g._office||!!openAssignment(g._id),'Posted outside the home office with no residence.')
  pushR('SIM network',!!g['SIM Network'],'No SIM network recorded.')
  pushR('Requisition approval',requisitionOf(g)!=='Rejected','Requisition rejected')
  if(setting('insuranceRequired')) add('insreq','Insurance required',g['Health ID']?'pass':'fail',g['Health ID']?'Health identifier held.':'Insurance is required before deployment and the guard has no health identifier.','FR-HLT-06')
  { const s=storeEligibility(g._id,cl._id,b._id); if(s.down) logStoreFailure(); add('store','Store eligibility',s.eligible?'pass':'fail',s.exemption?'Exempt: '+s.exemption+'.':s.down?s.error:s.eligible?'Required uniform categories held.':'Store: missing '+s.missing.join(', ')+'.'+(s.lock?' This guard can only be deployed at enrollment branch ('+(byId('branches',s.lock)?.['Branch Name']||s.lock)+') without the Store check.':''),'FR-UNI-01') }
  { const all=live('deployments').filter(d=>d.Guard===g._id&&d._id!==replaces)
    const dupShift=all.some(d=>d._status==='Open'&&d.Branch===b._id&&d.Shift===shift&&!!d['Extra Guard']===!!extra)
    add('dupshift','Duplicate shift',dupShift?'fail':'pass',dupShift?'The guard already holds this shift at this branch.':'No duplicate shift.','FR-DGX-05')
    const covers=all.some(d=>d['Deployment Date']<=date&&d['End Date']&&d['End Date']>date), ends=all.some(d=>d['End Date']===date), later=all.some(d=>d['Duty Type']==='Overtime'&&d['Deployment Date']>date)
    add('overlap','Dates and overlaps',covers||ends||later?'fail':'pass',covers?'The guard has already been enrolled on that date':ends?'A deployment of this guard ends on this date.':later?'An overtime deployment starts after this date.':'No overlapping dates.','FR-DGX-06') }
  { const bi=backdateInfo(g._id,b._id,date); if(bi.applies) add('backrule','Backdating before enrollment',bi.allowed&&backdateReason.trim()?'pass':'fail',!bi.allowed?(bi.perm?'No open backdate window covers this office.':'backdateGuardDeployment is required to backdate.'):!backdateReason.trim()?'A backdate reason is mandatory.':'Backdating allowed.','FR-BKD-02') }
  if(setting('sessionRequired')&&!activeSession()) add('session','Open work session','fail','Start a work session before deploying.','FR-SES-08')
  if(date<today()) add('backdate','Backdated deployment','warn','Backdated: the posted payroll month may change; an adjustment would be raised (CF-P4-15).','FR-BKD')
  const texts=get().data.gateTexts||{}; const layer=(i)=>/^(guard|scope|status|open|branch|client)$/.test(i)?(/^(client|branch)$/.test(i)?3:0):i==='store'?1:/^rd-/.test(i)?2:/^(dupshift|overlap)$/.test(i)?4:3
  checks.forEach(c=>{ c.code='GATE-'+c.id.toUpperCase().replace(/[^A-Z0-9]+/g,'_'); if(c.result!=='pass'&&texts[c.code]) c.msg=texts[c.code] })
  checks.sort((a,b)=>layer(a.id)-layer(b.id))
  const ok=!checks.some(c=>c.result==='fail')
  return {checks,ok,guard:g,branch:b,client:cl,supervisor:sup,manager:mgr}
}
const DESIG=(d)=>({'CCTV Operator':'CCTV','Receptionist':'Receptionist'}[d]||d)
const dueDate=(from,days)=>{ const d=new Date(from+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+Number(days)); return d.toISOString().slice(0,10) }
const missingVerifs=(guard)=>{ const ok=new Set(latestVerifs(guard).filter(v=>verifStatuses().find(s=>s.Name===v.status)?.accepted).map(v=>v.type)); return verifTypes().map(t=>t.Name).filter(n=>!ok.has(n)) }
export function createDeployment(opts){
  const {guardId,branchId,deployedAs,shift,date,extra=false,overrideReason,revokeDate='',dutyType='Regular',depStatus='Permanent',backdateReason='',replaces='',closeDate='',demandId='',u=me()}=opts
  const r=runGate({guardId,branchId,deployedAs,shift,date,extra,revokeDate,dutyType,backdateReason,replaces,demandId,u}); if(!r.ok) return {ok:false,error:'The gate refused the deployment.',gate:r}
  const warns=r.checks.filter(c=>c.result==='warn'); if(warns.length&&!(overrideReason||'').trim()) return {ok:false,error:'Warnings need a written reason.',gate:r}
  if(!can('createGuardDeployment',u)&&!u.superuser) return {ok:false,error:'Permission denied.'}
  const g=r.guard, bi=backdateInfo(guardId,branchId,date), dem=extra?live('demands').find(d=>d.Branch===branchId&&!d.Removed&&(!demandId||d._id===demandId)):null
  let rec
  mutate(st=>{
    const old=replaces&&st.data.deployments.find(d=>d._id===replaces); if(old){ const before={...old}; Object.assign(old,{'End Date':closeDate,_status:'Closed',currentlyDeployed:false,revokedBy:u.email,revokedAt:new Date().toISOString(),_updated:new Date().toISOString()}); audit('revoke','Deployment '+old._id,before,old) }
    rec={_id:'D'+(st.data.deployments.length+1)+'-'+Date.now().toString(36),Guard:guardId,Client:r.client._id,Branch:branchId,'Deployed As':deployedAs||g.Designation,Shift:shift,'Duty Type':dutyType,'Deployment Status':depStatus,'Deployment Date':date,'End Date':extra?revokeDate:'','Extra Guard':!!extra,demand:dem?._id||null,'Recorded At':new Date().toISOString(),deployedBy:u.email,currentlyDeployed:true,Backdated:bi.applies,backdateReason:bi.applies?backdateReason:'',backdateWindow:bi.window?._id||null,supervisor:openSup(g),_office:r.branch['Regional Office'],_status:'Open',_created:today(),_by:u.id,_override:overrideReason||''}
    st.data.deployments.unshift(rec)
    const live_=st.data.guards.find(x=>x._id===guardId); if(dutyType==='Regular'&&['Default','Pending'].includes(live_._status)) statusByDeployment(live_,'Present',date,'deployment')
    countInSession(rec,'deployment')
    audit('create','Deployment '+rec._id,null,{...rec,warnings:warns.map(w=>w.label)}) })
  return {ok:true,rec,gate:r}
}
export function revokeDeployment(id,endDate,reason,u=me()){
  if(!can('revokeGuardDeployment',u)&&!u.superuser) return {ok:false,error:'Permission denied: revokeGuardDeployment.'}
  const d=byId('deployments',id); if(!d||d._status!=='Open') return {ok:false,error:'Only an open deployment can be revoked.'}
  if(!reason||reason.trim().length<3) return {ok:false,error:'A reason is mandatory.'}
  if(endDate<d['Deployment Date']) return {ok:false,error:'End date cannot be before the deployment date.'}
  const posted=postedMonthsTouched(d,endDate)
  mutate(()=>{ const b={...d}; d['End Date']=endDate; d._status='Closed'; d._revokeReason=reason; audit('revoke','Deployment '+id,b,d); if(posted.length) notify(null,'adjustment',`Deployment ${id} changed after payroll posted for ${posted.join(', ')}; an adjustment will be raised.`) })
  return {ok:true,posted}
}
function postedMonthsTouched(d,end){ const runs=live('salaryRuns').filter(r=>['Posted','Locked'].includes(r.state)); return runs.filter(r=>r.month>=d['Deployment Date'].slice(0,7)&&r.month<=end.slice(0,7)).map(r=>r.month) }
export function deleteDeployment(id,reason,u=me()){
  if(!can('deleteGuardDeployment',u)&&!u.superuser) return {ok:false,error:'Permission denied: deleteGuardDeployment.'}
  const d=byId('deployments',id); if(!d) return {ok:false,error:'Not found'}
  if(d._status==='Open') return {ok:false,error:'Deletion is refused while a deployment is open (CF-P2-47).'}
  if(!reason||reason.trim().length<3) return {ok:false,error:'A reason is mandatory.'}
  mutate(()=>{ Object.assign(d,{_deleted:true,deleteReason:reason,deletedBy:u.email,deletedAt:new Date().toISOString()}); audit('delete','Deployment '+id,{...d},{deleted:true,reason}) }); return {ok:true}
}

// ---------------- unreturned inventory interface (Phase 8, read by Phase 2/4/6) ----------------
export function unreturnedFor(guardId){ return live('issues').filter(i=>i.Guard===guardId&&!i.returned&&!i.lost) }
export const stockInterface={ unreturned:unreturnedFor }

// ---------------- attendance ----------------
export function leaveUsed(guardId,year){ return live('attendance').filter(a=>a.Guard===guardId&&a.Mark==='Leave'&&a.Date.startsWith(year)).length }
// one marking service (Phase 3 Module 3.3) behind every caller
export const markAttendance=({guardId,date,mark,hours=0})=>p3Mark({guardId,date,mark,hours,reason:'Marked'})

// ---------------- payroll engine: the one service is in p4.js ----------------
const stopsPay=(g)=>!!statusAttr(g._status).stopsPayroll
export function daysIn(d,ym){ const ms=ym+'-01', me2=ym+'-'+String(daysInMonth(ym)).padStart(2,'0'); const s=d['Deployment Date']>ms?d['Deployment Date']:ms; const e=d['End Date']&&d['End Date']<me2?d['End Date']:me2; return s>e?0:dayDiff(s,e)+1 }

// ---------------- billing engine: the one service is in p5.js ----------------

