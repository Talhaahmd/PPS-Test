// Phase 2B: guard records — photographs, documents, pledged documents, verifications, mental health,
// bank details, rate panel, health identifiers, residences, SIM, Store eligibility, location readiness.
import { get, mutate, me, can, audit, rows, live, byId, setting, inScope } from './store.js'
import { today, dayDiff } from './core.js'
import { resolveRate, unreturnedFor } from './engines.js'
import { resolveWho } from './p1.js'

export const R=(ok,extra={})=>({ok,...extra})
const norm=(v)=>String(v??'').trim().toLowerCase()
export const need=(perm,u=me())=>{ if(!u) return R(false,{error:'Sign in first.'}); return (u.superuser||can(perm,u))?null:R(false,{error:`Permission denied: ${perm} is required.`,denied:perm}) }
const guardFor=(id,perm)=>{ const d=need(perm); if(d) return {err:d}; const g=byId('guards',id); if(!g) return {err:R(false,{error:'Guard not found.'})}; if(!inScope(g._office)) return {err:R(false,{error:'Guard is outside your regional offices.'})}; return {g} }
const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const stamp=()=>new Date().toISOString()
const list=(k)=>get().data[k]||(get().data[k]=[])
const FILE_TYPES=['application/pdf','image/jpeg','image/png']
export function fileError(f,types=FILE_TYPES,maxMB=setting('maxFileMB')){ if(!f) return 'Choose a file.'; if(!types.includes(f.type)) return `Only ${types.map(t=>t.split('/')[1].toUpperCase()).join(', ')} files are accepted.`; if(f.sizeKB>maxMB*1024) return `The file is larger than ${maxMB} MB.`; return null }
// private store: random reference per guard folder; served only through openFile
const putFile=(s,guard,folder,f,perm)=>{ const ref=`guards/${guard}/${folder}/${nid('')}-${Math.floor(Math.random()*1e9).toString(36)}`; (s.data.files||(s.data.files={}))[ref]={name:f.name,type:f.type,sizeKB:f.sizeKB,perm,guard}; return ref }
export function openFile(ref){ const f=(get().data.files||{})[ref]; if(!f) return R(false,{error:'File not found.'}); const {err}=guardFor(f.guard,f.perm); if(err) return err; mutate(()=>audit('download','Guard file '+ref,null,{by:me().email})); return R(true,{file:f}) }
export function toCsv(head,body){ const q=(v)=>`"${String(v??'').replace(/"/g,'""')}"`; return [head,...body].map(r=>r.map(q).join(',')).join('\n') }
const bulk=(rowsIn,max,each)=>{ if(rowsIn.length>max) return R(false,{error:`The import limit is ${max} rows per file.`}); const report=rowsIn.map((r,i)=>{ const x=each(r); return {line:i+2,ok:x.ok,reason:x.ok?'imported':x.error} }); return R(true,{report,imported:report.filter(x=>x.ok).length,failed:report.filter(x=>!x.ok).length,errorCsv:toCsv(['Row','Reason'],report.filter(x=>!x.ok).map(x=>[x.line,x.reason]))}) }
export const PLEDGE_HEADER=['Secure Ops ID','Type','Receipt date','Receiver']
export const VERIF_HEADER=['Secure Ops ID','Type','Status','Comments','Date']
const bySop=(sop)=>live('guards').find(g=>norm(g['Secure Ops ID'])===norm(sop))

// ---------- 2B.1 photographs ----------
export const PHOTO_PLACEHOLDER='placeholder-guard.png'
export function uploadPhoto(guard,f){ const {g,err}=guardFor(guard,'updateGuard'); if(err) return err
  const e=fileError(f,['image/jpeg','image/png'],2); if(e) return R(false,{error:e}); if(!(f.w>=300&&f.h>=400)) return R(false,{error:'The photograph must be at least 300 × 400 pixels.'}); if(f.h<=f.w) return R(false,{error:'The photograph must be portrait.'})
  let rec; mutate(s=>{ const cur=list('photos').find(p=>p.guard===guard&&p.state==='Current'); if(cur){ cur.state='Retired'; cur.retiredBy=me().email; cur.retiredAt=stamp(); audit('retire','Photograph '+cur._id,null,{by:me().email}) }
    rec={_id:nid('PH'),guard,ref:putFile(s,guard,'photo',f,'viewGuard'),name:f.name,state:'Current',by:me().email,at:stamp()}; list('photos').push(rec); byId('guards',guard).Photograph={name:f.name,ref:rec.ref}; audit(cur?'replace':'upload','Photograph of '+g['Secure Ops ID'],cur?{ref:cur.ref}:null,{ref:rec.ref}) })
  return R(true,{rec}) }
export function currentPhoto(guard){ const p=list('photos').find(x=>x.guard===guard&&x.state==='Current'); const g=byId('guards',guard); const has=!!(p||g?.Photograph); return {src:p?.name||g?.Photograph?.name||PHOTO_PLACEHOLDER,missing:!has,rec:p||null} }
export function photoVersions(guard){ const {err}=guardFor(guard,'updateGuard'); return err||R(true,{versions:list('photos').filter(p=>p.guard===guard)}) }

// ---------- 2B.2 documents ----------
export const guardDocTypes=()=>live('docTypes').filter(t=>t._status!=='Inactive'&&['guard','both'].includes(t.applies))
export const checklistFor=(cat)=>(get().data.checklist||{})[cat]||(get().data.checklist||{}).Civilian||[]
export function setChecklist(cat,types){ const d=need('manageMasterData'); if(d) return d; const known=guardDocTypes().map(t=>t.Name); if(types.some(t=>!known.includes(t))) return R(false,{error:'Unknown guard document type.'}); mutate(s=>{ const before=(s.data.checklist||(s.data.checklist={}))[cat]; s.data.checklist[cat]=types; audit('update','Required documents '+cat,before,types) }); return R(true) }
export const liveDocs=(guard)=>list('gdocs').filter(x=>x.guard===guard&&!x.removed)
export const hasDoc=(guard,type)=>liveDocs(guard).some(x=>x.type===type)
export const duplicateOfType=(guard,type)=>hasDoc(guard,type)
const syncDocs=(s,guard)=>{ const g=s.data.guards.find(x=>x._id===guard); g.docs=[...new Set(s.data.gdocs.filter(x=>x.guard===guard&&!x.removed).map(x=>x.type))] }
export function uploadGuardDoc(guard,type,f,{replace=false}={}){ const {g,err}=guardFor(guard,'createGuardDocument'); if(err) return err
  const t=guardDocTypes().find(x=>x.Name===type); if(!t) return R(false,{error:'Choose a guard document type from the master.'}); const e=fileError(f); if(e) return R(false,{error:e}); if(duplicateOfType(guard,type)&&!t.multi&&!replace) return R(false,{error:`A ${type} document already exists for this guard.`,duplicate:true})
  let rec; mutate(s=>{ const old=!t.multi?liveDocs(guard).find(x=>x.type===type):null; if(old){ old.removed=true; old.superseded=true; old.removedBy=me().email; old.removedAt=stamp(); audit('replace','Guard document '+old._id,{name:old.name},{name:f.name}) } rec={_id:nid('GD'),version:list('gdocs').filter(x=>x.guard===guard&&x.type===type).length+1,guard,type,name:f.name,ext:f.name.split('.').pop(),ref:putFile(s,guard,'documents',f,'downloadGuardDocument'),by:me().email,at:stamp()}; list('gdocs').push(rec); syncDocs(s,guard); audit('create','Guard document '+type+' '+g['Secure Ops ID'],null,rec) }); return R(true,{rec}) }
export function bulkUploadDocs(guard,items){ const d=need('guardBulkOperations'); if(d) return d; const results=items.map(it=>{ const r=uploadGuardDoc(guard,it.type,it.file); return {name:it.file?.name,ok:r.ok,reason:r.error||''} }); return R(true,{results,stored:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok)}) }
export function checklistStatus(guard){ const g=byId('guards',guard); return checklistFor(g?.Category).map(type=>{ const d=liveDocs(guard).find(x=>x.type===type); return {type,held:!!d,date:d?String(d.at||'').slice(0,10):''} }) }
export function deleteGuardDoc(id){ const r=list('gdocs').find(x=>x._id===id&&!x.removed); if(!r) return R(false,{error:'Document not found.'}); const {err}=guardFor(r.guard,'deleteGuardDocument'); if(err) return err
  mutate(s=>{ r.removed=true; r.removedBy=me().email; r.removedAt=stamp(); r.keepUntil=new Date(Date.now()+Number(setting('docRetentionDays')||2555)*864e5).toISOString().slice(0,10); syncDocs(s,r.guard); audit('delete','Guard document '+id,null,{by:me().email,keptUntil:r.keepUntil}) }); return R(true) }
export const docHistory=(guard)=>list('gdocs').filter(x=>x.guard===guard)

// ---------- 2B.3 pledged documents ----------
export const heldPledges=(guard)=>list('pledges').filter(p=>p.guard===guard&&p.state==='Held')
export function receivePledge({guard,type,date=today(),scan=null,receiver=null,source='Screen'}){ const {g,err}=guardFor(guard,'managePledgedDocument'); if(err) return err
  if(!live('pledgeTypes').some(t=>t.Name===type&&t._status!=='Inactive')) return R(false,{error:'Choose a pledgeable type.'}); if(heldPledges(guard).some(p=>p.type===type)) return R(false,{error:'Failed : Document Is Already Pledged'}); if(date>today()) return R(false,{error:'The receipt date cannot be in the future.'})
  if(scan){ const e=fileError(scan,FILE_TYPES,10); if(e) return R(false,{error:e}) }
  const who=source==='Screen'?me().email:(receiver||me().email)
  let rec; mutate(s=>{ rec={_id:nid('PL'),guard,type,state:'Held',received:date,receiver:who,system:who==='System',scan:scan?putFile(s,guard,'pledged-documents',scan,'viewPledgedDocument'):null,source}; list('pledges').push(rec); audit('create','Pledged document '+type+' '+g['Secure Ops ID'],null,rec) }); return R(true,{rec}) }
export function returnPledge(id,{date=today(),collectedBy=''}={}){ const p=list('pledges').find(x=>x._id===id); if(!p||p.state!=='Held') return R(false,{error:'Only a held document can be returned.'}); const {err}=guardFor(p.guard,'managePledgedDocument'); if(err) return err; if(date<p.received) return R(false,{error:'The return date cannot be before receipt.'})
  mutate(()=>{ const b={...p}; Object.assign(p,{state:'Returned',returned:date,returnedBy:me().email,collectedBy}); audit('update','Pledged document '+id,b,p) }); return R(true,{rec:p}) }
export function attachPledgeScan(id,scan){ const p=list('pledges').find(x=>x._id===id); if(!p) return R(false,{error:'Not found.'}); const {err}=guardFor(p.guard,'managePledgedDocument'); if(err) return err; const e=fileError(scan,FILE_TYPES,10); if(e) return R(false,{error:e}); mutate(s=>{ p.scan=putFile(s,p.guard,'pledged-documents',scan,'viewPledgedDocument'); audit('update','Pledged scan '+id,null,{scan:p.scan}) }); return R(true) }
export function importPledges(rowsIn){ const d=need('guardBulkOperations'); if(d) return d; return bulk(rowsIn,500,(r)=>{ const g=bySop(r.sop); if(!g) return R(false,{error:'Unknown Secure Ops ID.'}); return receivePledge({guard:g._id,type:r.type,date:r.date,receiver:r.receiver||'System',source:'Import'}) }) }

// ---------- 2B.4 verifications ----------
export const verifTypes=()=>live('verifTypes').filter(x=>x._status!=='Inactive')
export const verifStatuses=()=>live('verifStatuses').filter(x=>x._status!=='Inactive')
export function saveVerifMaster(kind,rec){ const d=need('manageMasterData'); if(d) return d; const key=kind==='type'?'verifTypes':'verifStatuses'; const name=String(rec.Name||'').trim(); if(!name) return R(false,{error:'Name is mandatory.'}); if(live(key).some(x=>x._id!==rec._id&&norm(x.Name)===norm(name))) return R(false,{error:'Name must be unique.'})
  mutate(()=>{ const old=rec._id&&byId(key,rec._id); if(old){ const b={...old}; Object.assign(old,rec,{Name:name}); audit('update',key+' '+name,b,old) } else { rows(key).push({...rec,_id:nid('VM'),Name:name,_status:'Active'}); audit('create',key+' '+name,null,rec) } }); return R(true) }
export const verifHistory=(guard)=>list('verifs').filter(v=>v.guard===guard)
export function latestVerifs(guard){ const m={}; verifHistory(guard).forEach(v=>{ m[v.type]=v }); return Object.values(m) }
export const acceptedCount=(guard)=>latestVerifs(guard).filter(v=>verifStatuses().find(s=>s.Name===v.status)?.accepted).length
export function recordVerification({guard,type,status,comments='',scan=null,date=today(),source='Screen'}){ const {g,err}=guardFor(guard,'manageGuardVerification'); if(err) return err
  if(!verifTypes().some(x=>x.Name===type)) return R(false,{error:'Choose a verification type from the master.'}); const st=verifStatuses().find(x=>x.Name===status); if(!st) return R(false,{error:'Choose a status from the master.'}); if(date>today()) return R(false,{error:'The date cannot be in the future.'}); if(scan){ const e=fileError(scan); if(e) return R(false,{error:e}) }
  let rec; mutate(s=>{ rec={_id:nid('VF'),guard,type,status,comments,date,source,by:me().email,scan:scan?putFile(s,guard,'verification',scan,'viewGuardVerification'):null}; list('verifs').push(rec); byId('guards',guard).law=acceptedCount(guard); if(st.closes) list('verifRequests').filter(q=>q.guard===guard&&q.type===type&&q.open).forEach(q=>{ q.open=false; q.closedOn=date }); audit('create','Verification '+type+' '+g['Secure Ops ID'],null,rec) }); return R(true,{rec}) }
export function requestVerification(guard,type,formKind){ const {err}=guardFor(guard,'manageGuardVerification'); if(err) return err; let rec; mutate(()=>{ rec={_id:nid('VQ'),guard,type,form:formKind,date:today(),by:me().email,open:true}; list('verifRequests').push(rec); audit('create','Verification request '+type,null,rec) }); return R(true,{rec}) }
export const outstandingRequests=()=>list('verifRequests').filter(q=>q.open&&inScope(byId('guards',q.guard)?._office))
export function exportVerification(guard){ const {g,err}=guardFor(guard,'viewGuardVerification'); if(err) return err; const stampText=`CONTROLLED DOCUMENT · ${g['Secure Ops ID']} · printed by ${me().email} on ${stamp().slice(0,16)}`; mutate(()=>audit('export','Verification record '+g['Secure Ops ID'],null,{by:me().email})); return R(true,{stamp:stampText,csv:toCsv(['Type','Status','Date','Comments'],verifHistory(guard).map(v=>[v.type,v.status,v.date,v.comments]))+'\n'+toCsv([stampText],[])}) }
export function importVerifications(rowsIn){ const d=need('guardBulkOperations'); if(d) return d; return bulk(rowsIn,500,(r)=>{ const g=bySop(r.sop); if(!g) return R(false,{error:'Unknown Secure Ops ID.'}); return recordVerification({guard:g._id,type:r.type,status:r.status,comments:[r.comments,'bulk, no scan'].filter(Boolean).join(' · '),date:r.date,source:'Import'}) }) }

// ---------- 2B.5 mental health ----------
export function recordMentalCheck({guard,date,result,attachment=null,remarks=''}){ const {g,err}=guardFor(guard,'recordMentalHealthCheck'); if(err) return err; if(!date) return R(false,{error:'The clearance date is mandatory.'}); if(date>today()) return R(false,{error:'The clearance date cannot be in the future.'}); if(!result) return R(false,{error:'The result is mandatory.'}); if(attachment){ const e=fileError(attachment); if(e) return R(false,{error:e}) }
  mutate(s=>{ list('mhc').push({_id:nid('MH'),guard,date,result,remarks,attachment:attachment?putFile(s,guard,'medical',attachment,'viewGuard'):null,by:me().email,at:stamp()}); const gg=byId('guards',guard); const before=gg['Mental Fitness Date']; if(!before||date>=before) gg['Mental Fitness Date']=date; audit('create','Mental health check '+g['Secure Ops ID'],{last:before},{date,result}) }); return R(true) }
export function mentalStatus(guard){ const g=byId('guards',guard); const last=g?.['Mental Fitness Date']; if(!last) return {state:'No check recorded',last:null,due:null,overdue:false}; const d=new Date(last); d.setDate(d.getDate()+Number(setting('mentalWindowDays'))); const due=d.toISOString().slice(0,10); return {state:today()>due?'Overdue':'Up to date',last,due,overdue:today()>due} }
export function overdueList(){ const d=need('viewGuard'); if(d) return d; return R(true,{list:live('guards').filter(g=>inScope(g._office)).map(g=>({g,m:mentalStatus(g._id)})).filter(x=>x.m.overdue||!x.m.last)}) }
export function exportOverdue(){ const d=need('exportGuards'); if(d) return d; const r=overdueList(); if(!r.ok) return r; mutate(()=>audit('export','Overdue mental health list',null,{rows:r.list.length})); return R(true,{csv:toCsv(['Secure Ops ID','Name','Last check','Due','State'],r.list.map(x=>[x.g['Secure Ops ID'],x.g['Full Name'],x.m.last,x.m.due,x.m.state]))}) }

// ---------- 2B.6 bank details ----------
export const BANK_LISTS={'Account type':['Current','Saving','Wallet'],'Opening status':['Applied','Opened','Rejected'],'Account status':['Active','Closed','Dormant','Suspended'],'Card status':['Active','Pending','Blocked','Not issued']}
export const bankList=(k)=>(get().data.bankLists||BANK_LISTS)[k]
export const activeBank=(guard)=>list('banks').find(b=>b.guard===guard&&b.accountStatus==='Active')
const mask=(n)=>'•••• '+String(n).slice(-4)
export function saveBank(rec){ const perm=rec._id?'updateBankDetail':'createBankDetail'; const {g,err}=guardFor(rec.guard,perm); if(err) return err
  for(const [k,l] of [['bank','Bank name'],['title','Account title'],['number','Account number'],['type','Account type'],['openingStatus','Account opening status'],['accountStatus','Bank account status']]) if(!String(rec[k]||'').trim()) return R(false,{error:l+' is mandatory.'})
  if(!bankList('Account type').includes(rec.type)||!bankList('Opening status').includes(rec.openingStatus)||(rec.accountStatus&&!bankList('Account status').includes(rec.accountStatus))||(rec.cardStatus&&!bankList('Card status').includes(rec.cardStatus))) return R(false,{error:'Choose a status from the master.'})
  if(rec.cardStatus==='Active'&&['Closed','Suspended'].includes(rec.accountStatus)) return R(false,{error:'A card cannot be Active while the account is Closed or Suspended.'}); if(rec.openingStatus==='Opened'&&!rec.openedOn) return R(false,{error:'The opened date is required once the opening status is Opened.'})
  if(rec.iban&&!/^PK\d{2}[A-Z]{4}\d{10,16}$/.test(rec.iban)) return R(false,{error:'IBAN format is PKkk BBBB and 10 to 16 digits.'}); if(rec.openedOn&&rec.openedOn>today()) return R(false,{error:'Opened date cannot be in the future.'}); if(rec.file){ const e=fileError(rec.file); if(e) return R(false,{error:e}) }
  const act=activeBank(rec.guard); if((rec.accountStatus||'Active')==='Active'&&act&&act._id!==rec._id) return R(false,{error:`${act.bank} account ${mask(act.number)} is already active. Close it first.`,offerClose:act._id})
  let out; mutate(s=>{ const data={...rec,accountStatus:rec.accountStatus||'Active'}; if(data.file){ data.fileRef=putFile(s,rec.guard,'bank',data.file,'viewBankDetail'); delete data.file }
    const old=rec._id&&list('banks').find(b=>b._id===rec._id); if(old){ const b={...old}; Object.assign(old,data); out=old; audit('update','Bank detail '+g['Secure Ops ID'],b,old) } else { out={...data,_id:nid('BK'),by:me().email}; list('banks').push(out); audit('create','Bank detail '+g['Secure Ops ID'],null,out) }
    const gg=byId('guards',rec.guard); const a=activeBank(rec.guard); gg['Bank Account']=a?(a.iban||a.number):'' }); return R(true,{rec:out}) }
export function closeBank(id){ const b=list('banks').find(x=>x._id===id); if(!b) return R(false,{error:'Not found.'}); return saveBank({...b,accountStatus:'Closed',cardStatus:b.cardStatus==='Active'?'Blocked':b.cardStatus}) }
export function saveBankList(name,values){ const d=need('manageMasterData'); if(d) return d; const v=[...new Set((values||[]).map(x=>String(x).trim()).filter(Boolean))]; if(!BANK_LISTS[name]||!v.length) return R(false,{error:'Choose a list and give at least one value.'}); mutate(s=>{ const all=s.data.bankLists||(s.data.bankLists=structuredClone(BANK_LISTS)); audit('update','Bank list '+name,all[name],v); all[name]=v }); return R(true) }
export function listBanks(guard){ const {err}=guardFor(guard,'viewBankDetail'); if(err) return err; const full=me().superuser||can('updateBankDetail'); return R(true,{list:list('banks').filter(b=>b.guard===guard).map(b=>full?b:{...b,number:mask(b.number),iban:b.iban?mask(b.iban):''})}) }
export function importBanks(rowsIn){ const d=need('bulkImportBankDetail'); if(d) return d; return bulk(rowsIn,500,(r)=>{ const g=bySop(r.sop); if(!g) return R(false,{error:'Unknown Secure Ops ID.'}); return saveBank({guard:g._id,bank:r.bank,title:r.title,number:r.number,type:r.type,openingStatus:r.openingStatus,accountStatus:r.accountStatus||'Active',openedOn:r.openedOn}) }) }
export const payrollBankCheck=(guard)=>activeBank(guard)?R(true):R(false,{error:'No usable bank account: payroll refuses this guard.'})

// ---------- 2B.7 rate panel (read only) ----------
export function ratePanel({branch,guardType,date=today()}){ if(!me()) return need('viewContractRates'); const full=!need('viewContractRates'); const b=byId('branches',branch); if(!b||!guardType) return R(false,{error:'Choose a branch and at least one guard type.'}); const r=resolveRate(b.Client,guardType,b['Branch City'],date)
  if(r.error) return R(false,{error:/contract/i.test(r.error)?msgText('NO_CONTRACT'):msgText('NO_RATE'),detail:r.error}); if(!full) return R(true,{found:true,hidden:true}); const x=r.rate; const monthly=x['Overtime Type']==='Monthly'
  return R(true,{rate:x,base:x['Day Rate'],night:x['Night Rate'],overtime:monthly?Math.round(Number(x['Base Salary']||x['Day Rate']*26)/26):x['Overtime Rate']||0,overtimeDerived:monthly,extraHours:x['Extra Hours Rate']||0,postAllowance:x['Post Allowance']||0}) }
export const RATE_EDIT_MODULE='1:7'

// ---------- gate message texts with stable codes (FR-DGX-10, FR-DRT-06) ----------
export const GATE_TEXT={NO_CONTRACT:'This client does not contain a contract covering the date.',NO_RATE:'No rate for the branch city, guard type and date.',STATUS:'Only Default, Present OR Pending guard can be Deploy',STORE_DOWN:'Store unavailable, try again',NO_MANAGER:'This location has no manager assigned',NO_SUPERVISOR:'This location has no supervisor assigned',INSURED_ELSEWHERE:"This guard's health identifier restricts deployment to the policy's client."}
export function msgText(code){ return (get().data.gateTexts||{})[code]||GATE_TEXT[code]||code }
export function setGateText(code,text){ const d=need('manageSystemSettings'); if(d) return d; if(!String(text||'').trim()) return R(false,{error:'Text is mandatory.'}); mutate(s=>{ const b=msgText(code); (s.data.gateTexts||(s.data.gateTexts={}))[code]=text; audit('update','Message '+code,{text:b},{text}) }); return R(true) }

// ---------- 2B.8 health identifiers ----------
export const activeHid=(guard)=>list('hids').find(h=>h.guard===guard&&h.state==='Active')
const policyOn=(id)=>live('m_1:9').find(p=>p._id===id)
export function issueHealthId({guard,healthId,policy}){ const {g,err}=guardFor(guard,'manageGuardInsurance'); if(err) return err; if(!String(healthId||'').trim()) return R(false,{error:'Health ID is mandatory.'}); const p=policyOn(policy); const t=today(); if(!p||!['Active','On',true].includes(p.Status)||p['Start Date']>t||p['End Date']<t) return R(false,{error:'Choose a client policy that is in force.'}); if(activeHid(guard)) return R(false,{error:`The guard already has an active health identifier (${activeHid(guard).healthId}); deactivate it first.`}); if(list('hids').some(h=>h.state==='Active'&&norm(h.healthId)===norm(healthId))) return R(false,{error:'That Health ID is already active on another guard.'})
  mutate(()=>{ list('hids').push({_id:nid('HI'),guard,healthId,policy,client:p.Client,state:'Active',issued:t,by:me().email}); const gg=byId('guards',guard); gg['Health ID']=healthId; gg['Health Client']=p.Client; audit('create','Health identifier '+g['Secure Ops ID'],null,{healthId,policy}) }); return R(true) }
export function deactivateHealthId(id,reason=''){ const h=list('hids').find(x=>x._id===id); if(!h||h.state!=='Active') return R(false,{error:'No active identifier.'}); const {err}=guardFor(h.guard,'manageGuardInsurance'); if(err) return err; mutate(()=>{ h.state='Inactive'; h.deactivatedOn=today(); h.reason=reason; const g=byId('guards',h.guard); g['Health ID']=''; g['Health Client']=''; audit('update','Health identifier '+h.healthId,{state:'Active'},{state:'Inactive',reason}) }); return R(true) }
export const insuredDeployed=(policy)=>list('hids').filter(h=>h.policy===policy&&h.state==='Active'&&live('deployments').some(d=>d.Guard===h.guard&&d._status==='Open')).length

// ---------- 2B.9 residences ----------
const visibleResidence=(r)=>{ const u=me(); if(!u) return false; if(u.superuser) return true; if(!inScope(r._office,u)) return false; const t=get().roles.find(x=>x.id===u.roleId)?.type; if(t==='Supervisor') return r.supervisor===u.id; if(t==='Manager') return (get().mgrSup||[]).some(x=>x.manager===u.id&&x.supervisor===r.supervisor&&!x.end)||r.supervisor===u.id; return true }
export const residences=()=>{ const d=need('viewResidence'); if(d) return d; return R(true,{list:live('residences').filter(visibleResidence)}) }
export function saveResidence(rec){ const d=need(rec._id?'updateResidence':'createResidence'); if(d) return d; for(const [k,l] of [['address','Address'],['owner','Owner name'],['supervisor','Responsible supervisor']]) if(!String(rec[k]??'').trim()) return R(false,{error:l+' is mandatory.'})
  const sup=get().users.find(u=>u.id===Number(rec.supervisor)); if(!sup||!sup.active||get().roles.find(r=>r.id===sup.roleId)?.type!=='Supervisor') return R(false,{error:'The responsible supervisor must be an active supervisor.'}); if(!String(rec.phone||'').trim()) return R(false,{error:'Owner phone is mandatory.'}); if(live('residences').some(x=>x._id!==rec._id&&norm(x.address)===norm(rec.address))) return R(false,{error:'A residence with this address already exists.'}); if(rec.phone&&!/^(\+92-3\d{2}-\d{7}|0\d{2,3}-?\d{6,8}|03\d{2}-?\d{7})$/.test(rec.phone)) return R(false,{error:'Owner phone format is invalid.'})
  let out; mutate(()=>{ const old=rec._id&&byId('residences',rec._id); if(old){ const b={...old}; Object.assign(old,rec,{supervisor:Number(rec.supervisor)}); out=old; audit('update','Residence '+old.address,b,old) } else { out={...rec,supervisor:Number(rec.supervisor),_id:nid('RS'),_office:sup.office,assignments:[]}; rows('residences').push(out); audit('create','Residence '+out.address,null,out) } }); return R(true,{rec:out}) }
export const openAssignment=(guard)=>live('residences').map(r=>({r,a:r.assignments.find(a=>a.guard===guard&&!a.revoked)})).find(x=>x.a)||null
export function assignResidence(res,guard,date=today()){ const {g,err}=guardFor(guard,'updateResidence'); if(err) return err; const r=byId('residences',res); if(!r||r._deleted) return R(false,{error:'Residence not found.'}); if(date>today()) return R(false,{error:'Assigned-on cannot be in the future.'}); if(date<(g._enrolled||g._created||'')) return R(false,{error:'Assigned-on cannot be before enrollment.'}); if(openAssignment(guard)) return R(false,{error:'The guard already has an open residence assignment.'})
  mutate(()=>{ r.assignments.push({id:nid('RA'),guard,assigned:date,revoked:null}); audit('assign','Residence '+r.address,null,{guard:g['Secure Ops ID'],date}) }); return R(true) }
export function revokeResidence(guard,date=today()){ const {err}=guardFor(guard,'updateResidence'); if(err) return err; const x=openAssignment(guard); if(!x) return R(false,{error:'No open assignment.'}); if(date<x.a.assigned) return R(false,{error:'Revoked-on cannot be before assigned-on.'}); if(date>today()) return R(false,{error:'Revoked-on cannot be in the future.'}); mutate(()=>{ x.a.revoked=date; audit('revoke','Residence '+x.r.address,null,{guard,date}) }); return R(true) }
export function deleteResidence(id){ const d=need('deleteResidence'); if(d) return d; const r=byId('residences',id); if(!r||r._deleted) return R(false,{error:'Not found.'}); if(r.assignments.some(a=>!a.revoked)) return R(false,{error:'Revoke all open assignments before deleting the residence.'}); mutate(()=>{ r._deleted=true; audit('delete','Residence '+r.address,null,{softDeleted:true}) }); return R(true) }
export const residencesLeftBehind=(supervisor)=>live('residences').filter(r=>r.supervisor===Number(supervisor))

// ---------- 2B.10 SIM networks ----------
export const simNetworks=()=>live('simNetworks')
export function saveNetwork(rec){ const d=need('manageSimNetworks'); if(d) return d; const n=String(rec.Name||'').trim(); if(!n) return R(false,{error:'Name is mandatory.'}); if(simNetworks().some(x=>x._id!==rec._id&&norm(x.Name)===norm(n))) return R(false,{error:'Network name must be unique.'}); mutate(()=>{ const old=rec._id&&byId('simNetworks',rec._id); if(old){ audit('update','SIM network',{Name:old.Name},{Name:n}); old.Name=n } else { rows('simNetworks').push({_id:nid('SN'),Name:n,_status:'Active'}); audit('create','SIM network '+n,null,{Name:n}) } }); return R(true) }
export function retireNetwork(id){ const d=need('manageSimNetworks'); if(d) return d; const n=byId('simNetworks',id); if(!n) return R(false,{error:'Not found.'}); mutate(()=>{ n._status='Inactive'; audit('update','SIM network '+n.Name,{_status:'Active'},{_status:'Inactive'}) }); return R(true) }
export function setGuardSim(guard,networkId,number=''){ const {g,err}=guardFor(guard,'updateGuard'); if(err) return err; const n=byId('simNetworks',networkId); if(!n||(n._status==='Inactive'&&g['SIM Network']!==networkId)) return R(false,{error:'Choose an active network.'}); if(number&&!setting('simNumberEnabled')) return R(false,{error:'SIM number capture is switched off (O-55 not confirmed).'}); if(number&&!/^\d{10,13}$/.test(number)) return R(false,{error:'SIM number is 10 to 13 digits.'}); mutate(()=>{ const gg=byId('guards',guard); audit('update','SIM of '+g['Secure Ops ID'],{n:gg['SIM Network'],num:gg['SIM Number']},{n:networkId,num:number}); gg['SIM Network']=networkId; gg['SIM Number']=number }); return R(true) }
export function migrateSimText(){ const d=need('manageSimNetworks'); if(d) return d; const unmatched=[]; let matched=0; mutate(s=>{ s.data.guards.forEach(g=>{ if(!g.simText||g['SIM Network']) return; const n=s.data.simNetworks.find(x=>norm(x.Name)===norm(g.simText)); if(n){ g['SIM Network']=n._id; matched++ } else unmatched.push({guard:g['Secure Ops ID'],text:g.simText}) }); audit('update','SIM free-text migration',null,{matched,unmatched:unmatched.length}) }); return R(true,{matched,unmatched}) }

// ---------- 2B.11 Store eligibility (interface owned by Phase 8) ----------
export const storeRequired=()=>(get().data.storeRules||{required:['Uniform']}).required
export function storeAnswer(sop){ if(get().data.storeDown) return null; const g=bySop(sop); if(!g) return {eligible:false,held:[],missing:storeRequired(),count:0}; const iss=unreturnedFor(g._id); const held=[...new Set(iss.map(i=>byId('products',i.Product)?.Category).filter(Boolean))]; const missing=storeRequired().filter(c=>!held.includes(c)); return {eligible:!missing.length,held,missing,count:iss.length} }
export function storeEligibility(guard,client,branch){ const g=byId('guards',guard)
  const cut=setting('storeCutoffDateTime'); if(cut&&(g._createdAt||g._created||'')<cut) return {eligible:true,exemption:'Legacy cutoff'}
  if((get().offices||[]).find(o=>o.name===g._office)?.storeExempt) return {eligible:true,exemption:'Exempt office'}
  if(g.uniformRequired===false&&client===g.enrollClient&&(!g.enrollBranch||branch===g.enrollBranch)) return {eligible:true,exemption:'Uniform not required at the enrollment location'}
  const a=storeAnswer(g['Secure Ops ID']); if(a&&!a.eligible&&g.uniformRequired===false&&g.enrollBranch&&branch!==g.enrollBranch) a.lock=byId('branches',g.enrollBranch)?.['Branch Name']||g.enrollBranch; if(!a){ return {eligible:false,down:true,error:msgText('STORE_DOWN')} } return {...a,exemption:null} }
export function logStoreFailure(){ mutate(()=>audit('store-unavailable','Store eligibility',null,{at:stamp()})) }
export function setOfficeStoreExempt(office,flag){ const d=need('manageRegionsOffices'); if(d) return d; const o=get().offices.find(x=>x.name===office); if(!o) return R(false,{error:'Office not found.'}); mutate(()=>{ audit('update','Office '+office,{storeExempt:!!o.storeExempt},{storeExempt:!!flag}); o.storeExempt=!!flag }); return R(true) }

// ---------- 2B.13 location readiness ----------
export function assocSource(branch,kind){ const b=byId('branches',branch); const w=resolveWho(b.Client,branch,kind); return {user:w.user,from:w.level} }

// ---------- seed normalisation (mock data consistent with the rules above) ----------
export function p2bSeed(st){
  const D=st.data; D.files={}
  const mk=(k,l)=>{ D[k]=l.map((x,i)=>({_id:k+'-'+(i+1),_status:'Active',...x})) }
  const guardT=[['CNIC front'],['CNIC back'],['Discharge book'],['Police certificate'],['Medical report',true],['Education certificate',true]]
  D.docTypes.forEach(t=>{ t.applies=t.applies||'client' })
  guardT.forEach(([Name,multi],i)=>D.docTypes.push({_id:'gdt-'+(i+1),Name,applies:'guard',multi:!!multi,_status:'Active'}))
  const base=['CNIC front','CNIC back']; D.checklist={Civilian:base,Army:[...base,'Discharge book'],Police:[...base,'Police certificate'],Mujahid:[...base,'Discharge book']}
  mk('pledgeTypes',[{Name:'Original CNIC'},{Name:'Discharge book'},{Name:'Educational certificate'},{Name:'Passport'}])
  mk('verifTypes',[{Name:'Special Branch'},{Name:'DPO'},{Name:'PBA'},{Name:'Other'}])
  mk('verifStatuses',[{Name:'Requested',accepted:false,closes:false},{Name:'Verified',accepted:true,closes:true},{Name:'Not verified',accepted:false,closes:true},{Name:'Pending response',accepted:false,closes:false}])
  mk('simNetworks',['Jazz','Telenor','Zong','Ufone'].map(Name=>({Name,createdBy:'System'})))
  D.docTypes.forEach(t=>{ if(t.Name==='CNIC front') t.purpose='cnic-front'; if(t.Name==='CNIC back') t.purpose='cnic-back'; if(t.Name==='Police certificate') t.purpose='regulatory' })
  D.photos=[]; D.gdocs=[]; D.pledges=[]; D.verifs=[]; D.verifRequests=[]; D.mhc=[]; D.banks=[]; D.hids=[]; D.residences=[]; D.gateTexts={}; D.storeRules={required:['Uniform']}
  D.guards.forEach((g,i)=>{ (g.docs||[]).forEach((t,k)=>D.gdocs.push({_id:`gd-${i}-${k}`,guard:g._id,type:t,name:t.replace(/ /g,'_')+'.pdf',ext:'pdf',ref:`guards/${g._id}/documents/seed${k}`,by:'System',at:g._created}))
    for(let k=0;k<Math.min(g.law||0,3);k++) D.verifs.push({_id:`vf-${i}-${k}`,guard:g._id,type:['Special Branch','DPO','PBA'][k],status:'Verified',comments:'Seeded',date:g._created,source:'Seed',by:'System'})
    if(g['Bank Account']) D.banks.push({_id:'bk-'+i,guard:g._id,bank:'HBL',title:g['Full Name'],number:g['Bank Account'].slice(-12),iban:g['Bank Account'],type:'Saving',openingStatus:'Opened',openedOn:g._created,accountStatus:'Active',cardStatus:'Active'}) })
  const sup=st.users.find(u=>u.email==='sup.lahore@pps.test'); D.residences=[{_id:'RS1',address:'House 14, Block C, Lahore',owner:'Akram Ali',phone:'+92-300-1112233',supervisor:sup.id,_office:'Lahore',assignments:[]}]
  st.settings.storeCutoffDateTime={value:'2026-10-01',label:'Store check cutoff date and time (blank = no exemption)'}
  st.settings.simNumberEnabled={value:false,label:'Capture SIM number (O-55)'}
  st.settings.insuranceRequired={value:false,label:'Insurance required before deployment (O-53)'}
  st.settings.docRetentionDays={value:2555,min:365,max:3650,label:'Days a removed document is retained (O-06)'}
}
