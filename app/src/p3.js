// Phase 3: attendance (view, client sheet, daily marking, bulk import), on-job training,
// refresher courses and residence management (on top of the Phase 2 residence service).
import { get, mutate, me, can, audit, rows, live, byId, setting, inScope, myOffices } from './store.js'
import { today, dayDiff, daysInMonth } from './core.js'
import { R, need, toCsv, fileError, uploadGuardDoc, saveResidence, assignResidence, revokeResidence, openAssignment, residences } from './p2b.js'
import { openSup } from './p2d.js'
import { completeExports } from './p2e.js'

const norm=(v)=>String(v??'').trim().toLowerCase()
const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])
const stamp=()=>new Date().toISOString()
const addDays=(d,n)=>{ const x=new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10) }
const roleType=(u)=>get().roles.find(r=>r.id===u?.roleId)?.type
const userName=(id)=>get().users.find(u=>u.id===id)?.name||''
const guardBySop=(sop)=>rows('guards').find(g=>!g._deleted&&norm(g['Secure Ops ID'])===norm(sop))
const branchOffice=(d)=>byId('branches',d.Branch)?.['Regional Office']||d._office
const covers=(d,date)=>d['Deployment Date']<=date&&(!d['End Date']||d['End Date']>=date)
const depsOn=(guard,date)=>live('deployments').filter(d=>d.Guard===guard&&covers(d,date))
export const supervisorOn=(g,date)=>{ const h=g?._supHist?.find(x=>x.start<=date&&(!x.end||x.end>date)); return h?h.user:openSup(g) }
export const managerOn=(sup,date)=>(get().mgrSup||[]).find(m=>m.supervisor===sup&&(!m.start||m.start<=date)&&(!m.end||m.end>date))?.manager||null

// ---------- queued exports (shared) ----------
export function exportFile(kind,head,body,{filters={},perm}={}){ if(perm){ const d=need(perm); if(d) return d }
  const queued=body.length>Number(setting('exportQueueRows')); const job={_id:nid('EX'),by:me().id,name:`${kind}_${today()}.csv`,rows:body.length,filters,state:(queued&&setTimeout(()=>completeExports(),2000),queued)?'Queued':'Ready',expires:new Date(Date.now()+Number(setting('tempFileHours'))*36e5).toISOString(),csv:toCsv(head,body)}
  mutate(()=>{ list('exportJobs').push(job); audit('export',kind,null,{by:me().email,rows:body.length,...filters}) }); return R(true,{job,queued,csv:job.csv}) }

// ---------- 3.1 guard attendance ----------
const history=(entity,id,prev,next,channel)=>list('hist').push({_id:nid('HS'),entity,ref:id,prev:prev&&{...prev},next:next&&{...next},actor:me().email,at:stamp(),channel})
export const historyFor=(entity,id)=>list('hist').filter(h=>h.entity===entity&&h.ref===id)
const reportRange=(start,end)=>{ if(!start||!end) return 'Start Date and End Date are mandatory.'; if(end<start) return 'End Date cannot be before Start Date.'; if(dayDiff(start,end)+1>Number(setting('reportRangeDays'))) return `The range is limited to ${setting('reportRangeDays')} days.`; return null }
const visibleDeps=()=>live('deployments').filter(d=>!d.removeFromAttendance&&!byId('guards',d.Guard)?._deleted)
const overlaps=(d,start,end)=>(!d['End Date']||d['End Date']>=start)&&d['Deployment Date']<=end
const rowsOfDep=(d,start,end)=>live('attendance').filter(a=>a.Deployment===d._id&&a.Date>=start&&a.Date<=end).sort((a,b)=>a.Date.localeCompare(b.Date))
export function guardAttendance(sop,start,end){ const d=need('viewGuardAttendance'); if(d) return d; if(!sop) return R(false,{error:'Secure Ops ID is mandatory.'}); const e=reportRange(start,end); if(e) return R(false,{error:e}); const g=guardBySop(sop); if(!g||!inScope(g._office)) return R(false,{error:'Selected Secure Ops ID is invalid'})
  const groups=visibleDeps().filter(x=>x.Guard===g._id&&overlaps(x,start,end)).sort((a,b)=>a['Deployment Date'].localeCompare(b['Deployment Date'])||((a['Duty Type']==='Overtime')-(b['Duty Type']==='Overtime'))).map(x=>({deployment:x,attendance:rowsOfDep(x,start,end)}))
  return R(true,{guard:g,groups,years:[...new Set(groups.flatMap(x=>x.attendance.map(a=>a.Date.slice(0,4))))]}) }
const ATT_COLS=['Secure Ops ID','Date','Status','Shift','Evening Hours','Extra Hours','Client','Branch','Supervisor','Manager','Regional Office','Marked By','Marked At','Source']
const attLine=(a)=>[byId('guards',a.Guard)?.['Secure Ops ID'],a.Date,a.Mark,a.Night?'Night':'Day',a.EveningHours||0,a.Hours||0,byId('clients',a.Client)?.['Client Name'],byId('branches',a.Branch)?.['Branch Name'],userName(a.Supervisor),userName(a.Manager),a._office,userName(a._by),a.at||'',a.Source||'']
export function exportAttendance(sop,start,end){ const v=guardAttendance(sop,start,end); if(!v.ok) return v; return exportFile('Guard attendance',ATT_COLS,v.groups.flatMap(x=>x.attendance).map(attLine),{filters:{sop,start,end},perm:'exportReports'}) }
export const unlinked=()=>{ const d=need('correctAttendance'); return d||R(true,{rows:live('attendance').filter(a=>!a.Deployment&&inScope(a._office))}) }
export function linkAttendance(id,depId){ const d=need('correctAttendance'); if(d) return d; const a=byId('attendance',id); const dep=byId('deployments',depId); if(!a||a.Deployment) return R(false,{error:'Not an unlinked row.'}); if(!dep||dep.Guard!==a.Guard||!covers(dep,a.Date)) return R(false,{error:'Choose a deployment of this guard that covers the date.'})
  const same=live('attendance').find(x=>x._id!==a._id&&x.Guard===a.Guard&&x.Date===a.Date&&x.Deployment===dep._id); if(same) return R(false,{error:`A row already exists for this guard, date and deployment (${same._id}, ${same.Mark}).`})
  mutate(()=>{ const before={...a}; const next={Deployment:dep._id,Client:dep.Client,Branch:dep.Branch,_office:branchOffice(dep)}; history('attendance',a._id,before,{...a,...next},'correction'); Object.assign(a,next); audit('update','Attendance '+a._id,before,a) }); return R(true) }
export function attendanceCounts({offices=null,from,to}){ const offs=(offices||myOffices()).filter(o=>myOffices().includes(o)); const out={day:{},guard:{},branch:{},client:{}}; live('attendance').filter(a=>a.Deployment&&offs.includes(a._office)&&a.Date>=from&&a.Date<=to).forEach(a=>{ for(const [k,v] of [['day',a.Date],['guard',a.Guard],['branch',a.Branch],['client',a.Client]]){ const o=out[k][v]||(out[k][v]={Present:0,Absent:0,Leave:0}); o[a.Mark]++ } }); return out }

// ---------- 3.2 client attendance ----------
export const branchChoices=()=>live('branches').filter(b=>inScope(b['Regional Office']))
export function clientSheet(branch,start,end){ const d=need('viewGuardAttendance'); if(d) return d; if(!branch) return R(false,{error:'Branch is mandatory.'}); const e=reportRange(start,end); if(e) return R(false,{error:e}); const b=byId('branches',branch); if(!b||!inScope(b['Regional Office'])) return R(false,{error:'Branch is outside your regional offices.'})
  const deps=visibleDeps().filter(x=>x.Branch===branch&&overlaps(x,start,end)); const sheets=[]; let m=start.slice(0,7)
  while(m<=end.slice(0,7)){ const n=daysInMonth(m); const by={}; deps.filter(x=>overlaps(x,m+'-01',m+'-'+String(n).padStart(2,'0'))).forEach(x=>{ const key=x.Guard+'|'+(x['Duty Type']||'Regular'); const g=byId('guards',x.Guard)
      const row=by[key]||(by[key]={guard:g['Secure Ops ID'],name:g['Full Name'],category:g.Category,duty:x['Duty Type']||'Regular',status:g._status,client:byId('clients',x.Client)?.['Client Name'],branch:b['Branch Name'],days:Array(31).fill(''),Present:0,Absent:0,Leave:0,evening:0,extra:0})
      rowsOfDep(x,start,end).filter(a=>a.Date.startsWith(m)).forEach(a=>{ row.days[+a.Date.slice(8)-1]=a.Mark[0]+(a.Night?' N':x.Shift==='Night'?' N':''); row[a.Mark]++; row.evening+=a.EveningHours||0; row.extra+=a.Hours||0; row.category=a.category||row.category; row.client=a.clientName||row.client; row.branch=a.branchName||row.branch }) })
    sheets.push({month:m,rows:Object.values(by)}); const [y,mm]=m.split('-').map(Number); m=mm===12?`${y+1}-01`:`${y}-${String(mm+1).padStart(2,'0')}` }
  return R(true,{branch:b,sheets}) }
export function exportClientSheet(branch,start,end){ const v=clientSheet(branch,start,end); if(!v.ok) return v; const head=['Month','Guard','Name','Category','Duty','Current status','Client','Branch',...Array.from({length:31},(_,i)=>String(i+1)),'Present','Absent','Leave','Evening hours','Extra hours']
  return exportFile('Client attendance',head,v.sheets.flatMap(s=>s.rows.map(r=>[s.month,r.guard,r.name,r.category,r.duty,r.status,r.client,r.branch,...r.days,r.Present,r.Absent,r.Leave,r.evening,r.extra])),{filters:{branch:v.branch['Branch Name'],start,end},perm:'exportReports'}) }

// ---------- 3.3 daily marking ----------
export function leaveYear(date){ const start=String(setting('leaveYearStart')||'01-01'); const y=+date.slice(0,4); const from=date.slice(5)>=start?`${y}-${start}`:`${y-1}-${start}`; return {from,to:addDays(`${+from.slice(0,4)+1}-${start}`,-1)} }
export function leaveAvailed(guard,date,exceptId){ const y=leaveYear(date); return live('attendance').filter(a=>a.Guard===guard&&a.Mark==='Leave'&&a._id!==exceptId&&a.Date>=y.from&&a.Date<=y.to).length }
export const leaveBalance=(guard,date=today())=>Number(setting('maxLeaves'))-leaveAvailed(guard,date)
export const lockDateOf=(office)=>(get().data.attLocks||{})[office]||''
export function setAttendanceLock(office,date,reason=''){ const d=need('closeAttendanceMonth'); if(d) return d; if(!inScope(office)) return R(false,{error:'Office is outside your scope.'}); const old=lockDateOf(office); if(old&&(!date||date<old)&&!String(reason).trim()) return R(false,{error:'Reopening needs a reason.'}); if(date>today()) return R(false,{error:'The lock date cannot be in the future.'}); mutate(s=>{ (s.data.attLocks||(s.data.attLocks={}))[office]=date; audit('update','Attendance lock '+office,{date:old},{date,reason}) }); return R(true) }
export function markingList(date,supervisor){ const u=me(); const d=need('viewGuardAttendance'); if(d&&need('markAttendance')) return d; const sup=roleType(u)==='Supervisor'?u.id:Number(supervisor)||null; if(!sup) return R(false,{error:'Choose a supervisor.'})
  const mine=live('guards').filter(g=>inScope(g._office)&&supervisorOn(g,date)===sup); const listed=[]; let excluded=0
  mine.forEach(g=>{ const ds=depsOn(g._id,date); if(!ds.length) excluded++; ds.forEach(x=>listed.push({guard:g,deployment:x,client:byId('clients',x.Client)?.['Client Name'],branch:byId('branches',x.Branch)?.['Branch Name'],shift:x.Shift,row:live('attendance').find(a=>a.Guard===g._id&&a.Date===date&&a.Deployment===x._id)||null,balance:leaveBalance(g._id,date)})) })
  return R(true,{rows:listed,excluded,note:excluded?`${excluded} guard(s) of this supervisor are not listed because they have no deployment on ${date}.`:''}) }
const hoursOk=(v)=>v>=0&&v<=24&&Math.abs(v*100-Math.round(v*100))<1e-9
export function markAttendance({guardId,date,mark,deployment='',hours=0,evening=0,reason='',source='marking screen'}){
  const u=me(); if(!u) return R(false,{error:'Sign in first.'}); const perm=source==='bulk import'?'importAttendance':'markAttendance'; const pd=need(perm); if(pd) return pd
  const g=byId('guards',guardId); if(!g||g._deleted) return R(false,{error:'Guard not found.'}); if(!inScope(g._office)) return R(false,{error:'Guard is outside your regional offices.'})
  if(!['Present','Absent','Leave'].includes(mark)) return R(false,{error:'Status is Present, Absent or Leave.'}); if(!date||date>today()) return R(false,{error:'Attendance cannot be marked for a future date.'})
  const ds=depsOn(guardId,date); const dep=deployment?ds.find(x=>x._id===deployment):ds[0]; if(!dep) return R(false,{error:'The guard has no deployment on this date; attendance needs a deployment reference.'})
  if(!inScope(branchOffice(dep))) return R(false,{error:'The branch is outside your regional offices.'})
  const sup=supervisorOn(g,date); const t=roleType(u)
  if(source!=='bulk import'&&!u.superuser&&t==='Supervisor'&&sup!==u.id) return R(false,{error:'A supervisor marks only their own guards.'})
  if(source!=='bulk import'&&!u.superuser&&t==='Manager'&&managerOn(sup,date)!==u.id) return R(false,{error:'A manager marks only for the supervisors who report to them.'})
  const lock=lockDateOf(branchOffice(dep)); if(lock&&date<=lock) return R(false,{error:`Attendance is locked up to ${lock} for ${branchOffice(dep)}.`})
  const window=Number(setting('attendanceEditDays')); if(dayDiff(date,today())>window){ if(need('correctAttendance')) return R(false,{error:`The date is older than the ${window}-day edit window; correctAttendance is required.`}); if(!String(reason).trim()) return R(false,{error:'A reason is mandatory for a change outside the edit window.'}) }
  hours=+hours||0; evening=+evening||0; if(!hoursOk(hours)||!hoursOk(evening)) return R(false,{error:'Hours are 0 to 24 with up to two decimals.'})
  const other=live('attendance').filter(a=>a.Guard===guardId&&a.Date===date&&a.Deployment!==dep._id).reduce((s,a)=>s+(a.Hours||0)+(a.EveningHours||0),0); if(other+hours+evening>24) return R(false,{error:'Total hours of one day may not exceed 24.'})
  const dup=live('attendance').find(a=>a.Guard===guardId&&a.Date===date&&a.Deployment===dep._id)
  if(mark==='Leave'){ const used=leaveAvailed(guardId,date,dup?._id); const max=Number(setting('maxLeaves')); if(used>=max) return R(false,{error:`No leave balance left (availed ${used} of ${max}). Mark Absent or another status.`}) }
  const next={Mark:mark,Night:dep.Shift==='Night',Hours:hours,EveningHours:evening}
  if(dup&&['Mark','Night','Hours','EveningHours'].every(k=>(dup[k]??0)===next[k])) return R(true,{unchanged:true,rec:dup})
  let rec; mutate(()=>{ if(dup){ const before={...dup}; history('attendance',dup._id,before,{...dup,...next},source); Object.assign(dup,next,{_by:u.id,at:stamp(),reason}); rec=dup; audit('update','Attendance '+dup._id,before,dup) }
    else { rec={_id:nid('A'),Guard:guardId,Date:date,Deployment:dep._id,Client:dep.Client,Branch:dep.Branch,Supervisor:sup,Manager:managerOn(sup,date),clientName:byId('clients',dep.Client)?.['Client Name'],branchName:byId('branches',dep.Branch)?.['Branch Name'],category:g.Category,_office:branchOffice(dep),_status:'Active',_by:u.id,at:stamp(),Source:dayDiff(date,today())>window?'correction':source,reason,...next}; rows('attendance').unshift(rec); audit('create','Attendance '+rec._id,null,rec) } })
  return R(true,{rec}) }
export function deleteAttendance(id,reason){ const d=need('correctAttendance'); if(d) return d; const a=byId('attendance',id); if(!a||a._deleted) return R(false,{error:'Not found.'}); const lock=lockDateOf(a._office); if(lock&&a.Date<=lock) return R(false,{error:`Attendance is locked up to ${lock}.`}); mutate(()=>{ history('attendance',id,{...a},null,'correction'); a._deleted=true; audit('delete','Attendance '+id,null,{reason}) }); return R(true) }

// ---------- 3.4 bulk import ----------
export const BAI_HEADER=['Guard Identifier','Manager','Supervisor','Location','Attendance Month','Attendance Year','Regional Office Short Key',...Array.from({length:31},(_,i)=>'day_'+(i+1))]
export const shortKey=(o)=>o.short||o.code||o.name.slice(0,3).toUpperCase()
const userBy=(v,type)=>get().users.find(u=>u.active&&roleType(u)===type&&(norm(u.email)===norm(v)||norm(u.name)===norm(v)))
export const baiTemplate=()=>toCsv(BAI_HEADER,[])
export function importAttendance(data,{replace=false,hoursSheet=null,sizeKB=1}={}){ const d=need('importAttendance'); if(d) return d; const [header=[],...body]=data
  const diff=BAI_HEADER.findIndex((h,i)=>header[i]!==h); if(header.length<38||diff>=0) return R(false,{error:`The file is rejected: column ${(diff<0?header.length:diff)+1} should be '${BAI_HEADER[diff<0?header.length:diff]}', found '${header[diff<0?header.length:diff]??'nothing'}'.`})
  if(body.length>Number(setting('attImportRows'))) return R(false,{error:`The import is limited to ${setting('attImportRows')} rows.`}); if(sizeKB>Number(setting('maxFileMB'))*1024) return R(false,{error:`The file is larger than ${setting('maxFileMB')} MB.`})
  const leaveOn=!!setting('attImportLeave'); const report=[]; let written=0, replaced=0, progress=0
  body.forEach((r,i)=>{ const line=i+2; const bad=(column,reason)=>report.push({row:line,column,reason}); progress=Math.round((i+1)*100/body.length)
    const g=guardBySop(r[0]); if(!g) return bad('Guard Identifier','Unknown or deleted guard.'); const mgr=userBy(r[1],'Manager'); if(!mgr) return bad('Manager','Not an active manager.'); const sup=userBy(r[2],'Supervisor'); if(!sup) return bad('Supervisor','Not an active supervisor.')
    const b=live('branches').find(x=>norm(x['Branch Name'])===norm(r[3])&&x._status==='Active'); if(!b) return bad('Location','Not an active branch.'); const month=+r[4], year=+r[5]; if(!(month>=1&&month<=12)) return bad('Attendance Month','Month is 1 to 12.'); if(!(year>=1950&&year<=2100)) return bad('Attendance Year','Year is 1950 to 2100.')
    const off=(get().offices||[]).find(o=>norm(shortKey(o))===norm(r[6])); if(!off||!inScope(off.name)) return bad('Regional Office Short Key','Not an office in your scope.'); if(!inScope(b['Regional Office'])) return bad('Location','Branch is outside your regional offices.')
    const ym=`${year}-${String(month).padStart(2,'0')}`
    for(let day=1;day<=31;day++){ const cell=String(r[6+day]??'').trim(); if(!cell) continue; const col='day_'+day; const date=`${ym}-${String(day).padStart(2,'0')}`; if(day>daysInMonth(ym)){ bad(col,'No such date.'); continue }
      const m=cell.match(leaveOn?/^([PAL])\s*,\s*([DN])$/i:/^([PA])\s*,\s*([DN])$/i); if(!m){ bad(col,!leaveOn&&/^L\s*,\s*[DN]$/i.test(cell)?'leave is not enabled in the template':`'${cell}' is not P or A, a comma and D or N.`); continue }
      if(supervisorOn(g,date)!==sup.id){ bad(col,`${date}: not the guard's supervisor.`); continue } if(managerOn(sup.id,date)!==mgr.id){ bad(col,`${date}: the supervisor did not report to that manager.`); continue }
      const dep=depsOn(g._id,date).find(x=>x.Branch===b._id); if(!dep){ bad(col,`${date}: the guard was not deployed at this location.`); continue }
      if((m[2].toUpperCase()==='N')!==(dep.Shift==='Night')){ bad(col,`${date}: shift letter does not match the deployment.`); continue }
      const have=live('attendance').find(a=>a.Guard===g._id&&a.Date===date&&a.Deployment===dep._id); if(have&&!replace){ bad(col,`${date}: already marked; not overwritten.`); continue }
      const h=hoursSheet?.[i]?.[day]||{}; const x=markAttendance({guardId:g._id,date,deployment:dep._id,mark:{P:'Present',A:'Absent',L:'Leave'}[m[1].toUpperCase()],hours:h.extra||0,evening:h.evening||0,reason:'bulk import',source:'bulk import'}); if(!x.ok) bad(col,`${date}: ${x.error}`); else if(!x.unchanged){ have?replaced++:written++ } } })
  mutate(()=>audit('import','Attendance file',null,{rows:body.length,written,replaced,errors:report.length}))
  return R(true,{written,replaced,report,progress,errorCsv:toCsv(['Row','Column','Reason'],report.map(x=>[x.row,x.column,x.reason]))}) }

// ---------- 3.5 to 3.7 on-job training ----------
export const TRAINING_TYPES=['Firefighting','First Aid','Weapon Handling','Environmental Health & Safety (EHS)','Scenario Drilling']
export const intervals=()=>get().data.ojtIntervals||(get().data.ojtIntervals={})
export const officesWithoutInterval=()=>(get().offices||[]).map(o=>o.name).filter(o=>!intervals()[o])
export function setInterval_(office,weeks){ const d=need('manageTrainingIntervals'); if(d) return d; if(!office) return R(false,{error:'Regional Office is mandatory.'}); const max=Number(setting('ojtIntervalMax')); if(!Number.isInteger(+weeks)||+weeks<1||+weeks>max) return R(false,{error:`The interval is a whole number of weeks from 1 to ${max}.`}); mutate(()=>{ const old=intervals()[office]||null; intervals()[office]=+weeks; audit('update','Training interval '+office,{weeks:old},{weeks:+weeks}) }); return R(true) }
export const setOfficeInterval=setInterval_
export const sessions=()=>live('ojt').filter(s=>inScope(s.office))
export const eligibleTrainees=(branch,date)=>live('deployments').filter(d=>d.Branch===branch&&covers(d,date)).map(d=>byId('guards',d.Guard)).filter(g=>g&&!g._deleted).map(g=>({g,last:sessionsOfGuard(g._id)[0]?.date||''}))
export const searchTrainees=(branch,date,q='')=>eligibleTrainees(branch,date).filter(x=>!q||norm(x.g['Secure Ops ID']+' '+x.g['Full Name']).includes(norm(q)))
export const sessionsOfGuard=(guard)=>live('ojt').filter(s=>s.guards.some(x=>x.guard===guard)).sort((a,b)=>b.date.localeCompare(a.date))
export const nextDue=(guard)=>sessionsOfGuard(guard)[0]?.due||''
const OJT_FILES=['application/pdf','image/jpeg','image/png']
function checkHeader(h){ for(const [k,l] of [['office','Regional Office'],['client','Client'],['branch','Branch'],['date','Date'],['conductedBy','Conducted By'],['remarks','Remarks']]) if(!String(h[k]??'').trim()) return l+' is mandatory.'
  if(!inScope(h.office)) return 'Office is outside your scope.'; const b=byId('branches',h.branch); if(!b||b.Client!==h.client||b._status!=='Active'||b['Regional Office']!==h.office) return 'Choose an active branch of the client in this office.'
  if(h.armourerToggle&&!String(h.armourer||'').trim()) return 'Armourer is mandatory when the Armourer toggle is on.'; if(h.date>today()) return 'The date may not be in the future.'; if(dayDiff(h.date,today())>Number(setting('ojtBackdateDays'))) return `The date may not be earlier than ${setting('ojtBackdateDays')} days ago.`; return null }
function checkFiles(files){ if(files.length>10) return 'Up to 10 files.'; for(const f of files){ const e=fileError(f,OJT_FILES); if(e) return e } return null }
export function saveSession({header,guards=[],attachments=[],validOnly=false,id=null}){ const d=need(id?'updateOnJobTraining':'createOnJobTraining'); if(d) return d; const old=id?byId('ojt',id):null; if(id&&(!old||old._deleted)) return R(false,{error:'Session not found.'})
  const h={...(old||{}),...header}; const e=checkHeader(old&&h.date===old.date?{...h,date:today()}:h)||checkFiles(attachments); if(e) return R(false,{error:e})
  const dup=live('ojt').find(s=>s._id!==id&&s.client===h.client&&s.branch===h.branch&&s.date===h.date); if(dup) return R(false,{error:'A training already exists for this branch on this date',existing:dup._id})
  const weeks=intervals()[h.office]; if(!old&&!weeks) return R(false,{error:`${h.office} has no training interval; ask a holder of manageTrainingIntervals to set one.`})
  if(!guards.length) return R(false,{error:'Select at least one guard.'})
  const failed=[], ok=[]; guards.forEach(x=>{ const g=byId('guards',x.guard); const dep=g&&depsOn(g._id,h.date).find(q=>q.Branch===h.branch); if(!dep){ failed.push({guard:g?.['Secure Ops ID']||x.guard,reason:'No deployment at this branch on that date.'}); return }
    const sup=supervisorOn(g,h.date), mgr=sup?managerOn(sup,h.date):null
    ok.push({guard:g._id,deployment:dep._id,types:(x.types||[]).filter(t=>TRAINING_TYPES.includes(t)),uniform:!!x.uniform,supervisor:sup||'not assigned',manager:mgr||'not assigned',warning:!sup||!mgr?'Supervisor or manager not assigned':''}) })
  if(!ok.length) return R(false,{error:'No valid guard; nothing was saved.',failed}); if(failed.length&&!validOnly) return R(false,{error:'Some guards cannot be added. Remove them or save the valid guards only.',failed,needsConfirm:true})
  let rec; mutate(s=>{ const files=attachments.map(f=>{ const ref=`ojt/${nid('')}`; (s.data.files||(s.data.files={}))[ref]={name:f.name,type:f.type,sizeKB:f.sizeKB,perm:'downloadOnJobTrainingFile',office:h.office}; return {name:f.name,ref} })
    if(old){ const before=JSON.parse(JSON.stringify(old)); Object.assign(old,header,{guards:ok,attachments:[...old.attachments,...files]}); rec=old; history('ojt',id,before,old,'edit'); audit('update','Training session '+id,before,old) }
    else { const due=addDays(h.date,weeks*7); rec={_id:nid('OT'),...header,guards:ok,attachments:files,due,by:me().email}; rows('ojt').push(rec); audit('create','Training session '+rec._id,null,rec) } })
  return R(true,{rec,failed,warnings:ok.filter(x=>x.warning).length}) }
export function deleteSession(id){ const d=need('deleteOnJobTraining'); if(d) return d; const s=byId('ojt',id); if(!s||s._deleted||!inScope(s.office)) return R(false,{error:'Session not found.'}); mutate(()=>{ history('ojt',id,s,null,'delete'); s._deleted=true; audit('delete','Training session '+id,null,{softDeleted:true}) }); return R(true) }
export function openTrainingFile(ref){ const d=need('downloadOnJobTrainingFile'); if(d) return d; const f=(get().data.files||{})[ref]; if(!f||!inScope(f.office)) return R(false,{error:'File not found.'}); mutate(()=>audit('download','Training file '+ref,null,{by:me().email})); return R(true,{file:f}) }
export function searchSessions({client='',branch='',from='',to='',conductedBy='',guard='',due=''}={}){ const d=need('viewOnJobTraining'); if(d) return d; const soon=addDays(today(),14)
  return R(true,{rows:sessions().filter(s=>(!client||s.client===client)&&(!branch||s.branch===branch)&&(!from||s.date>=from)&&(!to||s.date<=to)&&(!conductedBy||norm(s.conductedBy).includes(norm(conductedBy)))&&(!guard||s.guards.some(x=>x.guard===guard))&&(!due||(due==='overdue'?s.due<today()&&!sessions().some(n=>n.branch===s.branch&&n.date>s.date):s.due>=today()&&s.due<=soon)))}) }
export function exportSessions(from,to){ const d=need('exportOnJobTraining'); if(d) return d; const v=searchSessions({from,to}); if(!v.ok) return v
  return exportFile('On-job training',['Date','Office','Client','Branch','Conducted By','Armourer','Remarks','Guards trained',...TRAINING_TYPES,'In uniform','Supervisor in uniform','Due date','Attachments'],v.rows.map(s=>[s.date,s.office,byId('clients',s.client)?.['Client Name'],byId('branches',s.branch)?.['Branch Name'],s.conductedBy,s.armourer||'',s.remarks,s.guards.length,...TRAINING_TYPES.map(t=>s.guards.filter(x=>x.types.includes(t)).length),s.guards.filter(x=>x.uniform).length,s.supervisorUniform?'Yes':'No',s.due,s.attachments.length]),{filters:{from,to}}) }
export function trainingCounts(from,to){ const d=need('viewOnJobTraining'); if(d) return d; const v=searchSessions({from,to}).rows; const group=(key)=>{ const m={}; v.forEach(s=>{ const o=m[s[key]]||(m[s[key]]={sessions:0,guards:new Set()}); o.sessions++; s.guards.forEach(x=>o.guards.add(x.guard)) }); return Object.fromEntries(Object.entries(m).map(([k,o])=>[k,{sessions:o.sessions,guards:o.guards.size}])) }
  const trained=new Set(v.flatMap(s=>s.guards.map(x=>x.guard))); const deployed=new Set(live('deployments').filter(x=>inScope(x._office)&&overlaps(x,from,to)).map(x=>x.Guard)); return R(true,{office:group('office'),client:group('client'),branch:group('branch'),byType:Object.fromEntries(TRAINING_TYPES.map(t=>[t,v.reduce((n,s)=>n+s.guards.filter(x=>x.types.includes(t)).length,0)])),percent:deployed.size?Math.round([...trained].filter(g=>deployed.has(g)).length*100/deployed.size):0}) }
export function branchTraining(branch,from,to){ const d=need('viewOnJobTraining'); if(d) return d; const v=searchSessions({branch,from,to}).rows; const trained=new Set(v.flatMap(s=>s.guards.map(x=>x.guard))); const posted=[...new Set(live('deployments').filter(x=>x.Branch===branch&&overlaps(x,from,to)).map(x=>x.Guard))]; return R(true,{sessions:v,trained:posted.filter(g=>trained.has(g)),untrained:posted.filter(g=>!trained.has(g)),nextDue:v.map(s=>s.due).sort().reverse()[0]||'',lastSession:sessions().filter(s=>s.branch===branch).map(s=>s.date).sort().reverse()[0]||'never trained'}) }

// ---------- 3.8 refresher courses ----------
export const courseTypes=()=>live('courseTypes')
export function saveCourseType(rec){ const d=need('manageMasterData'); if(d) return d; const n=String(rec.name||'').trim(); if(!n) return R(false,{error:'Name is mandatory.'}); if(courseTypes().some(x=>x._id!==rec._id&&norm(x.name)===norm(n))) return R(false,{error:'Name must be unique.'}); if(rec.validity&&(!Number.isInteger(+rec.validity)||+rec.validity<1)) return R(false,{error:'Validity is a whole number of months.'})
  mutate(()=>{ const old=rec._id&&byId('courseTypes',rec._id); if(old){ const b={...old}; Object.assign(old,rec,{name:n}); audit('update','Course '+n,b,old) } else { rows('courseTypes').push({...rec,_id:nid('CT'),name:n,active:true}); audit('create','Course '+n,null,rec) } }); return R(true) }
const addMonths=(d,m)=>{ const x=new Date(d+'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth()+m); return x.toISOString().slice(0,10) }
export const coursesOf=(guard)=>live('guardCourses').filter(c=>c.guard===guard).map(c=>({...c,flag:c.validUntil?(c.validUntil<today()?'Expired':dayDiff(today(),c.validUntil)<Number(setting('alertLeadDays'))?'Due soon':''):''}))
export const coursesDue=()=>live('guardCourses').filter(c=>inScope(byId('guards',c.guard)?._office)&&c.validUntil&&dayDiff(today(),c.validUntil)<Number(setting('alertLeadDays')))
export function saveCourse(rec){ const d=need(rec._id?'updateGuardCourse':'createGuardCourse'); if(d) return d; const g=byId('guards',rec.guard); if(!g||g._deleted||!inScope(g._office)) return R(false,{error:'Guard is mandatory and must be in your offices.'}); const t=courseTypes().find(x=>x.name===rec.course&&x.active!==false); if(!t) return R(false,{error:'Choose a course name from the master.'}); if(rec.issueDate&&rec.issueDate>today()) return R(false,{error:'Issue Date may not be in the future.'})
  const {file,...data}=rec; if(file){ const e=fileError(file); if(e) return R(false,{error:e}); const u=uploadGuardDoc(rec.guard,'Refresher certificate',file); if(!u.ok) return u; data.certificate=u.rec.ref }
  data.validUntil=t.validity&&data.issueDate?addMonths(data.issueDate,+t.validity):''
  let out; mutate(()=>{ const old=rec._id&&byId('guardCourses',rec._id); if(old){ const b={...old}; history('course',old._id,b,{...old,...data},'edit'); Object.assign(old,data); out=old; audit('update','Refresher course '+old._id,b,old) } else { out={...data,_id:nid('GC'),by:me().email}; rows('guardCourses').push(out); audit('create','Refresher course '+out._id,null,out) } }); return R(true,{rec:out}) }
export function deleteCourse(id){ const d=need('deleteGuardCourse'); if(d) return d; const c=byId('guardCourses',id); if(!c||c._deleted) return R(false,{error:'Not found.'}); mutate(()=>{ const b={...c}; c._deleted=true; audit('delete','Refresher course '+id,b,c) }); return R(true) }

// ---------- 3.9 and 3.10 residences ----------
export const FREQ=['monthly','quarterly','yearly']
export function saveHouse(rec){ if(!['Rent','Company Residence'].includes(rec.kind)) return R(false,{error:'Flag the residence Rent or Company Residence.'})
  if(!/^(\+92-3\d{2}-\d{7}|0\d{2,3}-?\d{6,8})$/.test(String(rec.phone||''))) return R(false,{error:'Owner Phone is mandatory: +92-3XX-XXXXXXX or a landline.'})
  if(rec.kind==='Rent'){ if(!(+rec.rent>=0)||rec.rent===''||rec.rent==null||Math.round(rec.rent*100)!==rec.rent*100) return R(false,{error:'Monthly rent is a non-negative amount with up to two decimals.'}); if(!FREQ.includes(rec.frequency)) return R(false,{error:'Choose a rent frequency.'}); if(!rec.effective) return R(false,{error:'Effective date is mandatory.'}) }
  const old=rec._id&&byId('residences',rec._id); const before=old&&{rent:old.rent,frequency:old.frequency,effective:old.effective}; const r=saveResidence({...rec,address:String(rec.address||'').trim()}); if(!r.ok) return r
  if(rec.kind==='Rent'&&(!old||before.rent!==+rec.rent||before.frequency!==rec.frequency)) mutate(()=>{ r.rec.rent=+rec.rent; (r.rec.rentHistory=r.rec.rentHistory||[]).push({rent:+rec.rent,frequency:rec.frequency,effective:rec.effective,by:me().email}) })
  return r }
export function searchHouses({q='',supervisor=''}={}){ const v=residences(); if(!v.ok) return v; return R(true,{list:v.list.filter(r=>(!supervisor||r.supervisor===+supervisor)&&(!q||norm(r.address+' '+r.owner+' '+userName(r.supervisor)).includes(norm(q))))}) }
export function placeGuard({sop,residence,date=today(),comment='',move=false}){ const d=need('updateResidence'); if(d) return d; const g=guardBySop(sop); if(!g||!inScope(g._office)) return R(false,{error:'Guard not found'}); const r=byId('residences',residence); if(!r||r._deleted) return R(false,{error:'The residence does not exist.'})
  const open=openAssignment(g._id); if(open&&!move) return R(false,{error:`The guard is already placed at ${open.r.address}.`,placed:open.r._id})
  if(open){ const x=revokeResidence(g._id,date); if(!x.ok) return x; mutate(()=>{ open.a.comment=open.a.comment||''; open.a.revokeComment='Moved' }) }
  const x=assignResidence(residence,g._id,date); if(!x.ok){ if(open) mutate(()=>{ open.a.revoked=null }); return x } mutate(()=>{ r.assignments[r.assignments.length-1].comment=comment }); return R(true) }
export function vacateGuard(guard,date=today(),comment=''){ const open=openAssignment(guard); if(!open) return R(false,{error:'No open placement'}); const r=revokeResidence(guard,date); if(r.ok) mutate(()=>{ open.a.revokeComment=comment }); return r }
export function placedGuards(){ const v=residences(); if(!v.ok) return v; return R(true,{rows:v.list.flatMap(r=>r.assignments.filter(a=>!a.revoked).map(a=>({residence:r.address,guard:byId('guards',a.guard),since:a.assigned}))).filter(x=>x.guard&&inScope(x.guard._office))}) }
export function residenceHistory(guard){ const d=need('viewResidence'); if(d) return d; mutate(()=>audit('view','Residence history',null,{guard})); return R(true,{rows:rows('residences').flatMap(r=>r.assignments.filter(a=>a.guard===guard).map(a=>({residence:r.address,assigned:a.assigned,revoked:a.revoked,comment:a.comment||'',revokeComment:a.revokeComment||'',kind:r.kind||'',rent:r.rent??'',frequency:r.frequency||''})))}) }

export function p3Seed(st){
  const D=st.data; D.hist=[]; D.ojt=[]; D.guardCourses=[]; D.attLocks={}; D.ojtIntervals={Lahore:12,Karachi:12,Islamabad:8}
  D.courseTypes=[{_id:'CT1',name:'Weapon refresher',validity:6,active:true},{_id:'CT2',name:'First aid',validity:12,active:true},{_id:'CT3',name:'Orientation',validity:'',active:true}]
  D.docTypes.push({_id:'gdt-rf',Name:'Refresher certificate',applies:'guard',multi:true,_status:'Active'})
  D.residences.forEach(r=>{ r.kind=r.kind||'Company Residence' })
  const S=st.settings; const n=(value,min,max,label)=>({value,min,max,label})
  S.maxLeaves=S.maxLeaves||n(15,0,365,'Maximum leaves per leave year'); S.leaveYearStart={value:'01-01',label:'Leave year start (MM-DD)'}
  S.reportRangeDays=n(366,1,1100,'Report range limit (days)'); S.attendanceEditDays=n(7,0,366,'Attendance edit window (days)'); S.attImportRows=n(5000,1,20000,'Attendance import row limit'); S.attImportLeave=n(0,0,1,'Attendance import template accepts L for leave (O-78)')
  S.ojtBackdateDays=n(30,0,366,'On-job training backdate window (days)'); S.ojtIntervalMax=n(104,1,520,'Largest training interval (weeks)')
}
