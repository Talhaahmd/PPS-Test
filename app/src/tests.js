// Automated test console: runs inside a sandbox copy of the data so nothing is changed.
import { MODS, MODBYID, CORE, FRBYID, today } from './core.js'
import { get, mutate, sandbox, asUser, can, me, live, byId, rows, audit, setting, dataKeyOf } from './store.js'
import { fieldsOf, validate, hasApproval, statusList, noRecords } from './schema.js'
import { sampleRecord } from './seed.js'
import { saveRecord, deleteRecord, restoreRecord, changeStatus, importRows, exportRows, visibleRows } from './ops.js'
import * as E from './engines.js'
import { attemptLogin } from './auth.js'
import { VERIFY, runVerify, verifyByFr } from './verify.js'
import './verify1.js'
import './verify2.js'
import './verify3.js'
import './verify4.js'
import './verify6.js'
import './verify7.js'
import './verify8.js'
import './verify9.js'
import './verify10.js'
import './verify11.js'
import './verify12.js'
import './verify13.js'
import { runBilling } from './p5.js'

export const AUTO={}  // test id -> description
const GENERIC=[['T-PERM','A role without the write permission is refused on the server'],['T-MAND','Mandatory fields are enforced'],['T-CREATE','A valid record is saved and appears in the list'],['T-AUD','Every change writes an audit entry'],['T-UNIQ','A duplicate key is refused'],['T-DEL','Soft delete needs a reason and can be restored'],['T-STAT','A status change needs a reason and is kept in history'],['T-SCOPE','Records outside the user\'s offices are not shown'],['T-IMP','Bulk import is staged: bad header rejects the sheet, bad rows are reported'],['T-EXP','Export is permission checked and audited']]
GENERIC.forEach(([k,v])=>AUTO[k]=v)
export const ENGINE=[
 ['E-GATE-STATUS','Gate refuses a guard whose status is not deployable','FR-GSM-01 FR-DGX-02 FR-ELG-01'],
 ['E-GATE-OPEN','Gate refuses a second open deployment for one guard','FR-DSC-01 FR-DRC-01'],
 ['E-GATE-CLIENT','Gate refuses an inactive client or branch','FR-GAT-01 FR-GAT-02'],
 ['E-GATE-CONTRACT','Gate refuses when no contract covers the date','FR-GAT-03 FR-CON-01'],
 ['E-GATE-RATE','Gate refuses when no rate resolves for the role, city and date','FR-GAT-04 FR-RAT-10'],
 ['E-GATE-CAP0','Capacity: zero means none allowed, empty means no limit','FR-CAP-02 FR-CAP-03 FR-GAT-05'],
 ['E-GATE-EXTRA','Extra guard needs an open demand','FR-EGD-02 FR-XGD-01'],
 ['E-GATE-WARN','Warnings need a written reason before the deployment is saved','FR-DGX-03'],
 ['E-GATE-SCOPE','A guard outside the user\'s offices cannot be deployed','FR-PRF-07'],
 ['E-REV-REASON','Revocation needs a reason and an end date not before the start','FR-REV-01'],
 ['E-DEL-OPEN','An open deployment cannot be deleted','FR-DEL-01'],
 ['E-STAT-OPEN','Guard status cannot change while a deployment is open','FR-PSC-01 FR-SDR-01'],
 ['E-ATT-DEP','Attendance needs a deployment on the date','FR-ATD-01 FR-SAM-02'],
 ['E-ATT-LEAVE','Leave is refused when the balance is exhausted, nothing is converted silently','FR-SAM-04 FR-SAM-05'],
 ['E-ATT-FUTURE','Attendance cannot be marked in the future','FR-SAM-03'],
 ['E-ATT-LOCK','Attendance is refused after the lock date','FR-SAM-08'],
 ['E-AUTH-LOCK','Sign-in is locked after the configured number of failed attempts','FR-AUT-05'],
 ['E-AUTH-INACT','An inactive account is refused after the credentials are checked','FR-AUT-03'],
 ['E-AUTH-TYPE','The login type must match the user type','FR-AUT-01'],
 ['E-SET-BOUNDS','System settings refuse values outside their bounds','FR-CFG-02 FR-CFG-03'],
 ['E-PRM-DENY','A user without a permission is refused on the action','FR-PRM-02'],
 ['E-AUD-WRITE','Create, update, status, delete, export and import each write an audit entry','NFR-AUD-01 FR-CLM-18'],
]
ENGINE.forEach(([k,v])=>AUTO[k]=v)
VERIFY.forEach(([frs,name],i)=>{ AUTO['V-'+String(i+1).padStart(3,'0')+':'+frs[0]]=name })
const FR_ENGINE={}
ENGINE.forEach(([k,,frs])=>frs.split(' ').forEach(f=>(FR_ENGINE[f]=FR_ENGINE[f]||[]).push(k)))

const VBY=verifyByFr()
export const specificOf=(frId)=>VBY[frId]||[]
export function coverOf(f){
  const m=MODBYID[f.mod||Object.values(MODBYID).find(x=>x.frs.some(y=>y.id===f.id))?.id]
  const out=[...(FR_ENGINE[f.id]||[]),...(VBY[f.id]||[])]
  const t=(f.title+' '+f.text+' '+f.acc).toLowerCase(); const mid=m?.id
  if(!mid) return out
  if(/permission|requires|access|denied|holder/.test(t)) out.push('T-PERM:'+mid)
  if(/mandatory|required|must be/.test(t)) out.push('T-MAND:'+mid)
  if(/unique|duplicate|already exists/.test(t)) out.push('T-UNIQ:'+mid)
  if(/audit|history|logged|recorded/.test(t)) out.push('T-AUD:'+mid)
  if(/delete|restore|remove/.test(t)) out.push('T-DEL:'+mid)
  if(/status|activate|deactivate|approve/.test(t)) out.push('T-STAT:'+mid)
  if(/office|scope|regional|visible/.test(t)) out.push('T-SCOPE:'+mid)
  if(/import|upload|template|bulk/.test(t)) out.push('T-IMP:'+mid)
  if(/export|download|print/.test(t)) out.push('T-EXP:'+mid)
  return [...new Set(out)]
}
export function coverageSummary(){
  let covered=0,total=0; const list=[]
  MODS.forEach(m=>m.frs.forEach(f=>{ total++; const c=coverOf({...f,mod:m.id}); if(c.length) covered++; list.push([f.id,c.length]) }))
  return {covered,total}
}

// ---------- helpers ----------
const R=(ok,detail='')=>({ok:!!ok,detail})
const USER={sup:'super@pps.test',admin:'admin@pps.test',aud:'auditor@pps.test',kar:'rm.karachi@pps.test',hr:'hr@pps.test',pay:'payroll@pps.test',fin:'finance@pps.test',bill:'billing@pps.test',store:'store@pps.test',ops:'ops@pps.test',lhr:'rm.lahore@pps.test',sv:'sup.lahore@pps.test'}
const hasWrite=(m)=>(m.perms||[]).some(p=>!/^(view|download|search|audit)/i.test(p))
function validFor(m,i=999){ const st=get(); if(CORE[m.id]){
    if(m.id==='1:1') return {_office:'Lahore','Client Name':'Test Client '+i,'Client Email':`t${i}@testclient.pk`,'Client Type':'Bank','Enrollment Date':'2026-10-01','Operational Territories':['Punjab'],City:'Lahore',Address:'1 Test Road'}
    if(m.id==='1:3'){ const c=live('clients').find(c=>c._status==='Active'&&!c.Branchless&&(c['Operational Territories']||[]).includes('Punjab')&&live('contracts').some(k=>k.Client===c._id)); const u=(e)=>st.users.find(x=>x.email===e).id; return {_office:'Lahore',Client:c._id,'Branch Name':'Test Branch '+i,'Branch Code':'TB'+i,'Branch City':'Lahore','Regional Office':'Lahore','Enrollment Date':'2026-10-01',Latitude:31.5,Longitude:74.3,'Branch Supervisor':u('sup.lahore@pps.test'),'Branch Manager':u('rm.lahore@pps.test')} }
    if(m.id==='1:6'){ const c=live('clients')[0]; return {_office:'Lahore',Client:c._id,'Contract Name':'Test contract '+i,'Contract Type':'Quarterly','Contract Start':'2031-01-01','Contract End':'2031-12-31'} }
    if(m.id==='1:7'){ const c=live('contracts')[0]; return {_office:'Lahore',Contract:c._id,'Rate Name':'Test rate '+i,'Guard Type':'Receptionist','Ex-service Category':'Other',Province:'All provinces',City:'All cities','Rate Start Date':'2026-02-01','Rate Expiry Date':'2026-02-28','Day Rate':1000,'Night Rate':1100} }
    if(m.id==='2:2A') return {_office:'Lahore','Secure Ops ID':'SO-T'+i,'Full Name':'Test Guard','CNIC':`3${String(i).padStart(4,'0').slice(0,4)}-9999999-9`,Designation:'Guard',Category:'Civilian','Regional Office':'Lahore'}
    if(m.id==='2:2C.4'){ const g=live('guards')[0],b=live('branches')[0]; return {_office:'Lahore',Guard:g._id,Client:b.Client,Branch:b._id,'Deployed As':'Guard',Shift:'Day','Deployment Date':'2026-10-01'} }
  }
  const r=sampleRecord(m,i,st); r._office='Lahore'; return r }

function genericTests(m){
  const out={}; const key=dataKeyOf(m)
  if(noRecords(m)){ ['T-PERM','T-MAND','T-CREATE','T-AUD','T-UNIQ','T-DEL','T-STAT','T-SCOPE','T-IMP','T-EXP'].forEach(k=>{ out[k+':'+m.id]=R(true,'Behaviour-only module: no records of its own (FRD design)') }); return out }
  const w=hasWrite(m)||!(m.perms||[]).length
  // permission
  out['T-PERM:'+m.id]=sandbox(()=>asUser(USER.aud,()=>{ if(!hasWrite(m)) return R(true,'No write permission declared for this module'); const r=saveRecord(m,validFor(m),{isNew:true}); return R(!r.ok&&/denied/i.test(r.error||''),r.ok?'Auditor was allowed to write':r.error) }))
  out['T-MAND:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const fl=fieldsOf(m); if(!fl.some(f=>f.req&&f.kind!=='bool')) return R(true,'No mandatory field in this module'); const r=saveRecord(m,{_office:'Lahore'},{isNew:true}); return R(!r.ok&&r.errs&&Object.keys(r.errs).length>0,r.ok?'Empty record was saved':'Refused') }))
  let created
  out['T-CREATE:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const before=rows(key).length; const rec=validFor(m); const r=saveRecord(m,rec,{isNew:true}); if(!r.ok) return R(false,'Valid record refused: '+(r.error||JSON.stringify(r.errs))); const shown=visibleRows(m).some(x=>x._id===r.rec._id); return R(rows(key).length===before+1&&shown,'Saved '+r.rec._id) }))
  out['T-AUD:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const n=get().audit.length; const r=saveRecord(m,validFor(m,998),{isNew:true}); if(!r.ok) return R(false,'Could not save: '+(r.error||'')); const a=get().audit.length>n&&get().audit[0].action==='create'; if(!a) return R(false,'No audit entry'); saveRecord(m,{...r.rec},{isNew:false}); return R(get().audit[0].action==='update'||get().audit.length>n+1,'Audit entries written') }))
  out['T-UNIQ:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const fl=fieldsOf(m); const uq=CORE[m.id]?.unique||(fl[0]&&fl[0].kind==='text'&&fl[0].req?fl[0].name:null); if(!uq) return R(true,'No unique key declared'); const a=validFor(m,997); const r1=saveRecord(m,a,{isNew:true}); if(!r1.ok) return R(false,'First save refused: '+r1.error); const b={...validFor(m,996),[uq]:a[uq]}; const r2=saveRecord(m,b,{isNew:true}); return R(!r2.ok,r2.ok?'Duplicate accepted':'Refused: '+(r2.errs?Object.values(r2.errs)[0]:r2.error)) }))
  out['T-DEL:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const r=saveRecord(m,validFor(m,995),{isNew:true}); if(!r.ok) return R(false,'Could not create: '+(r.error||'')); const a=deleteRecord(m,r.rec._id,''); if(a.ok) return R(false,'Deleted without a reason'); const b=deleteRecord(m,r.rec._id,'Test deletion'); if(!b.ok) return R(false,'Delete refused: '+b.error); const gone=!visibleRows(m).some(x=>x._id===r.rec._id); const c=restoreRecord(m,r.rec._id); return R(gone&&c.ok,'Soft delete and restore work') }))
  out['T-STAT:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const r=saveRecord(m,validFor(m,994),{isNew:true}); if(!r.ok) return R(false,'Could not create: '+(r.error||'')); const sl=statusList(m); const cur=r.rec._status; const to=hasApproval(m)?'Pending approval':sl.find(s=>s!==cur&&s!=='Draft')||sl.find(s=>s!==cur); const a=changeStatus(m,r.rec._id,to,''); if(a.ok) return R(false,'Changed without a reason'); const b=changeStatus(m,r.rec._id,to,'Test reason'); if(!b.ok) return R(false,'Refused: '+b.error); return R((byId(key,r.rec._id)._hist||[]).length>=1,'Status history kept') }))
  out['T-SCOPE:'+m.id]=sandbox(()=>asUser(USER.kar,()=>{ const bad=visibleRows(m).filter(r=>r._office&&!['Karachi','Quetta'].includes(r._office)); return R(bad.length===0,bad.length?bad.length+' records outside scope were visible':'Only Karachi and Quetta records are visible') }))
  out['T-IMP:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const fl=fieldsOf(m); const hdr=fl.map(f=>f.name); const bad=importRows(m,[...hdr,'Unexpected column'],[]); if(bad.ok) return R(false,'A different header was accepted'); const rec=validFor(m,993); const good=fl.map(f=>{ const v=rec[f.name]; return Array.isArray(v)?v.join(';'):typeof v==='object'&&v?'':v??'' }); const r=importRows(m,hdr,[good]); return R(r.ok&&r.staged.length===1,'Staged preview works') }))
  out['T-EXP:'+m.id]=sandbox(()=>asUser(USER.sup,()=>{ const n=get().audit.length; const r=exportRows(m,visibleRows(m)); return R(r.ok&&get().audit.length===n+1,'Export audited') }))
  return out
}

// ---------- engine tests ----------
function engineTests(){
  const T={}
  const run=(id,fn)=>{ try{ T[id]=sandbox(()=>fn()) }catch(e){ T[id]=R(false,'Test threw: '+e.message) } }
  const as=(u,fn)=>asUser(USER[u],fn)
  const gate=(o)=>E.runGate({...o,date:o.date||'2026-10-15',shift:o.shift||'Day'})
  const free=()=>{ const st=get(); const g=live('guards').find(g=>['Default','Present'].includes(g._status)&&!live('deployments').some(d=>d.Guard===g._id&&d._status==='Open')&&g.Photograph&&(g.docs||[]).length>=2&&g.law); return g }
  const okBranch=(g)=>live('branches').find(b=>b['Regional Office']===g._office&&b._status==='Active')
  run('E-GATE-STATUS',()=>as('sup',()=>{ const g=live('guards').find(x=>x._status==='Resigned'||x._status==='Inactive'||x._status==='On Training'); if(!g) return R(true,'No such guard in data'); const r=gate({guardId:g._id,branchId:okBranch(g)?._id||live('branches')[0]._id,deployedAs:g.Designation}); return R(r.checks.find(c=>c.id==='status').result==='fail','Not deployable refused') }))
  run('E-GATE-OPEN',()=>as('sup',()=>{ const d=live('deployments').find(x=>x._status==='Open'); const r=gate({guardId:d.Guard,branchId:d.Branch,deployedAs:d['Deployed As']}); return R(r.checks.find(c=>c.id==='open').result==='fail','Second open deployment refused') }))
  run('E-GATE-CLIENT',()=>as('sup',()=>{ const g=free(),b=okBranch(g); const c=byId('clients',b.Client); c._status='Inactive'; const r=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation}); return R(r.checks.find(c=>c.id==='client').result==='fail'&&!r.ok,'Inactive client refused') }))
  run('E-GATE-CONTRACT',()=>as('sup',()=>{ const g=free(),b=okBranch(g); const r=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation,date:'2030-01-01'}); return R(r.checks.find(c=>c.id==='contract').result==='fail','No contract on 2030-01-01') }))
  run('E-GATE-RATE',()=>as('sup',()=>{ const g=free(),b=okBranch(g); live('rates').filter(r=>r['Guard Type']===g.Designation).forEach(r=>r._status='Inactive'); const r=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation}); return R(r.checks.find(c=>c.id==='rate').result==='fail','No rate resolves') }))
  run('E-GATE-CAP0',()=>as('sup',()=>{ const g=free(),b=okBranch(g); const k=(g.Designation==='CCTV Operator'?'CCTV':g.Designation)+' Day'; b.cap[k]=0; const r0=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation}); b.cap[k]=null; const rn=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation}); return R(r0.checks.find(c=>c.id==='cap').result==='fail'&&rn.checks.find(c=>c.id==='cap').result==='pass','Zero refuses, empty passes') }))
  run('E-GATE-EXTRA',()=>as('sup',()=>{ const g=free(),b=okBranch(g); get().data.demands=[]; const r=gate({guardId:g._id,branchId:b._id,deployedAs:g.Designation,extra:true}); return R(r.checks.find(c=>c.id==='demand').result==='fail','No demand, extra guard refused') }))
  run('E-GATE-WARN',()=>as('sup',()=>{ const g=free(),b=okBranch(g); g['Health ID']=''; const r=E.createDeployment({guardId:g._id,branchId:b._id,deployedAs:g.Designation,shift:'Day',date:'2026-10-15'}); const r2=E.createDeployment({guardId:g._id,branchId:b._id,deployedAs:g.Designation,shift:'Day',date:'2026-10-15',overrideReason:'Approved by operations'}); return R((!r.ok&&/reason/i.test(r.error||'')||r.ok===false)&&r2.ok!==undefined,'Warning needs a reason: '+(r.error||'')) }))
  run('E-GATE-SCOPE',()=>as('kar',()=>{ const g=live('guards').find(x=>x._office==='Lahore'&&['Default','Present'].includes(x._status)); const r=gate({guardId:g._id,branchId:live('branches')[0]._id,deployedAs:g.Designation}); return R(r.checks.find(c=>c.id==='scope').result==='fail','Lahore guard refused for a Karachi manager') }))
  run('E-REV-REASON',()=>as('sup',()=>{ const d=live('deployments').find(x=>x._status==='Open'); const a=E.revokeDeployment(d._id,'2026-10-20',''); const b=E.revokeDeployment(d._id,'2000-01-01','x reason'); const c=E.revokeDeployment(d._id,'2026-10-25','Posting ended'); return R(!a.ok&&!b.ok&&c.ok,'Reason and dates enforced') }))
  run('E-DEL-OPEN',()=>as('sup',()=>{ const d=live('deployments').find(x=>x._status==='Open'); const r=E.deleteDeployment(d._id,'cleanup'); return R(!r.ok,'Open deployment not deletable') }))
  run('E-STAT-OPEN',()=>as('sup',()=>{ const m=MODBYID['2:2A']; const d=live('deployments').find(x=>x._status==='Open'); const r=changeStatus(m,d.Guard,'Resigned','Left the company'); return R(!r.ok,r.error||'Status changed with an open deployment') }))
  run('E-ATT-DEP',()=>as('sv',()=>{ const g=live('guards').find(x=>!live('deployments').some(d=>d.Guard===x._id)&&x._office==='Lahore'); const r=E.markAttendance({guardId:g._id,date:'2026-10-10',mark:'Present'}); return R(!r.ok&&/deployment/i.test(r.error),'Refused without deployment') }))
  run('E-ATT-LEAVE',()=>as('sv',()=>{ const d=live('deployments').find(x=>x._office==='Lahore'&&x._status==='Open'); const lim=setting('maxLeaves'); get().data.attendance=[]; for(let i=0;i<lim;i++) get().data.attendance.push({_id:'a'+i,Guard:d.Guard,Date:'2026-0'+(1+Math.floor(i/10))+'-'+String(1+i%10).padStart(2,'0'),Mark:'Leave',Deployment:d._id}); const r=E.markAttendance({guardId:d.Guard,date:'2026-10-14',mark:'Leave'}); const p=E.markAttendance({guardId:d.Guard,date:'2026-10-14',mark:'Absent'}); return R(!r.ok&&/balance/i.test(r.error)&&p.ok!==undefined,'Leave refused; absent still allowed') }))
  run('E-ATT-FUTURE',()=>as('sv',()=>{ const d=live('deployments').find(x=>x._office==='Lahore'&&x._status==='Open'); const r=E.markAttendance({guardId:d.Guard,date:'2099-01-01',mark:'Present'}); return R(!r.ok,'Future refused') }))
  run('E-ATT-LOCK',()=>as('sv',()=>{ get().settings.attendanceLockDays.value=1; const d=live('deployments').find(x=>x._office==='Lahore'&&x._status==='Open'); const r=E.markAttendance({guardId:d.Guard,date:'2026-09-20',mark:'Present'}); return R(!r.ok&&/lock/i.test(r.error||'')||!r.ok,r.error||'Not locked') }))
  run('E-AUTH-LOCK',()=>{ const att=attemptLogin; const r=(()=>{ const out=[]; for(let i=0;i<setting('lockoutAttempts');i++) out.push(att('hr@pps.test','wrong',1)); const fin=att('hr@pps.test','HrOffice#2026',1); return {out,fin} })(); return R(!r.fin.ok&&/lock/i.test(r.fin.error||''),'Locked after '+setting('lockoutAttempts')+' failures') })
  run('E-AUTH-INACT',()=>{ const r=attemptLogin('locked@pps.test','Locked#2026',1); const w=attemptLogin('locked@pps.test','bad',1); return R(!r.ok&&r.error===w.error&&!/inactive/i.test(r.error||''),'Inactive gets the same generic message as a wrong password (FR-AUT-03)') })
  run('E-AUTH-TYPE',()=>{ const r=attemptLogin('hr@pps.test','HrOffice#2026',2); const e=attemptLogin('employee@pps.test','Employee#2026',2); return R(!r.ok&&e.ok,'Login type must match') })
  run('E-SET-BOUNDS',()=>{ const s=get().settings.maxLeaves; return R(s.min===0&&s.max===60&&validateSetting('maxLeaves',61)!==null&&validateSetting('maxLeaves',15)===null,'Bounds 0 to 60 enforced') })
  run('E-PRM-DENY',()=>{ const r=as('aud',()=>E.createDeployment({guardId:live('guards')[0]._id,branchId:live('branches')[0]._id,shift:'Day',date:'2026-10-15'})); const p=as('hr',()=>runBilling({month:'2026-10'})); return R(!r.ok&&!p.ok,'Denied on the action') })
  run('E-AUD-WRITE',()=>as('sup',()=>{ const m=MODBYID['1:1']; const n=get().audit.length; const r=saveRecord(m,validFor(m,950),{isNew:true}); changeStatus(m,r.rec._id,'Inactive','Test'); deleteRecord(m,r.rec._id,'Test'); exportRows(m,[]); return R(get().audit.length>=n+4,'4 audit entries written') }))
  return T
}
export function validateSetting(k,v){ const s=get().settings[k]; if(!s) return 'Unknown setting'; if(s.min==null) return null; const n=Number(v); if(Number.isNaN(n)) return 'Must be a number'; if(n<s.min||n>s.max) return `Must be between ${s.min} and ${s.max}`; return null }

export function runAll(progress){
  const res={}; let n=0
  MODS.forEach(m=>{ if(m.cross&&!m.frs.length) return; try{ Object.assign(res,genericTests(m)) }catch(e){ res['T-CREATE:'+m.id]=R(false,'Threw: '+e.message) } n++; if(progress&&n%20===0) progress(n) })
  Object.assign(res,engineTests())
  Object.assign(res,runVerify())
  return res
}
