// Phase 6: reports. One definition per report, one scope rule, one export mechanism, one lookup service.
import { get, mutate, me, audit, rows, live, byId, setting, myOffices, can, roleOf, userLabel, notify } from './store.js'
import { sessionCount } from './p2c.js'
import { today, dayDiff, CAP_KEYS } from './core.js'
import { R, need, toCsv } from './p2b.js'
import { openSup } from './p2d.js'
import { supervisorOn, managerOn } from './p3.js'
import { resolveRate } from './engines.js'
import * as B from './p5.js'

const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])
const stamp=()=>new Date().toISOString()
const norm=(v)=>String(v??'').toLowerCase()
const addDays=(d,n)=>{ const x=new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10) }
const G=(id)=>byId('guards',id)||{}
const cn=(id)=>byId('clients',id)?.['Client Name']||'—'
const bn=(id)=>byId('branches',id)?.['Branch Name']||'—'
const br=(id)=>byId('branches',id)||{}
const gr2=(n)=>Math.round(n*100)/100
const inR=(d,a,b)=>!!d&&d.slice(0,10)>=a&&d.slice(0,10)<=b
const has=(sel,v)=>!sel||(Array.isArray(sel)?!sel.length||sel.includes(v):sel===v)

// ---------- scope ----------
export const allOffices=()=>me()?.superuser||can('viewAllOffices')
export const offices=()=>allOffices()?(get().offices||[]).map(o=>o.name):myOffices()
const isSupervisor=()=>!me()?.superuser&&roleOf(me())?.type==='Supervisor'
export const guardVisible=(g)=>!!g&&!g._deleted&&offices().includes(g._office)&&(!isSupervisor()||openSup(g)===me().id)
const depVisible=(d)=>offices().includes(d._office)&&(!isSupervisor()||openSup(G(d.Guard))===me().id)
const chain=(g,date=today())=>{ const s=supervisorOn(g,date); return {supervisor:s,manager:managerOn(s,date)} }
const deps=(f={})=>live('deployments').filter(d=>{ if(!depVisible(d)) return false; const g=G(d.Guard); const c=chain(g,d['Deployment Date']); return has(f.office,d._office)&&has(f.client,d.Client)&&has(f.branch,d.Branch)&&has(f.manager,c.manager)&&has(f.supervisor,c.supervisor) })
const onDate=(d,date)=>d['Deployment Date']<=date&&(!d['End Date']||d['End Date']>=date)
const inPeriod=(d,a,b)=>d['Deployment Date']<=b&&(!d['End Date']||d['End Date']>=a)
const daysWithin=(d,a,b)=>{ const s=d['Deployment Date']>a?d['Deployment Date']:a, e=d['End Date']&&d['End Date']<b?d['End Date']:b; return s>e?0:dayDiff(s,e)+1 }

// ---------- periods ----------
export function preset(name,on=today()){ const [y,m]=on.split('-').map(Number); const first=(yy,mm)=>`${yy}-${String(mm).padStart(2,'0')}-01`
  if(name==='last week') return {start:addDays(on,-7),end:on}
  if(name==='last month'){ const py=m===1?y-1:y, pm=m===1?12:m-1; return {start:first(py,pm),end:addDays(first(y,m),-1)} }
  if(name==='this month') return {start:first(y,m),end:on}
  return null }
export const PRESETS=['last week','last month','this month','custom']
export function periodError(a,b){ if(!a||!b) return 'Start Date and End Date are mandatory.'; if(b<a) return 'End Date is before Start Date.'; if(dayDiff(a,b)+1>Number(setting('reportRangeDays'))) return `The period may not exceed ${setting('reportRangeDays')} days.`; return null }

// ---------- capacity history ----------
const capOf=(rec)=>{ const c={}; CAP_KEYS.forEach(k=>{ const v=rec['Limit '+k]; if(v!==''&&v!=null) c[k]=Number(v) }); return c }
const capHistory=(branch)=>{ const byDay={}; rows('m_1:4').filter(r=>r.Branch===branch&&r._at&&!r._deleted).sort((a,b)=>a._at.localeCompare(b._at)).forEach(r=>{ byDay[r._at.slice(0,10)]=capOf(r) }); return Object.entries(byDay) }
export const capOn=(branch,date)=>capHistory(branch).filter(([d])=>d<=date).at(-1)?.[1]||null
const total=(cap)=>cap?Object.values(cap).reduce((s,v)=>s+v,0):0
const closedIn=(x,a,b)=>(x._statusHist||[]).filter(h=>h.to!=='Active'&&inR(h.date,a,b)).at(-1)

// ---------- report definitions ----------
const DEP_COLS=['Guard','Secure Ops ID','Client','Branch','Shift','Deployed As','Deployment date','End date','Supervisor','Manager']
const depRow=(d)=>{ const g=G(d.Guard), c=chain(g,d['Deployment Date']); return [g['Full Name'],g['Secure Ops ID'],cn(d.Client),bn(d.Branch),d.Shift,d['Deployed As'],d['Deployment Date'],d['End Date']||'—',userLabel(c.supervisor)||'—',userLabel(c.manager)||'—'] }
const count=(arr,key)=>arr.reduce((m,x)=>{ const k=key(x); m[k]=(m[k]||0)+1; return m },{})
const tbl=(cols,body,extra={})=>({cols,rows:body,...extra})
const DEF={}
const def=(code,o)=>{ DEF[code]={code,filters:[],...o} }

def('GDR',{title:'Guard Deployment Report',perm:'viewDeploymentReports',family:'deployment',grain:'one row per deployment',basis:'Deployments open in the period',period:true,filters:['office','client','branch','manager','supervisor'],
  run:(f)=>tbl(DEP_COLS,deps(f).filter(d=>inPeriod(d,f.start,f.end)).map(depRow))})
def('DDR',{title:'Daily Deployment Report',perm:'viewDeploymentReports',family:'deployment',grain:'one row per deployment',basis:'Counts postings open on the date, not presence; attendance is not read',date:true,filters:['office','client','branch'],
  run:(f)=>{ const ds=deps(f).filter(d=>onDate(d,f.date)); return tbl(DEP_COLS,ds.map(depRow),{totals:{byShift:count(ds,d=>d.Shift),byClient:count(ds,d=>cn(d.Client))}}) }})
def('DNG',{title:'Day & Night Duty Guards',perm:'viewDeploymentReports',family:'deployment',grain:'one row per guard and shift',basis:'Shift recorded on the deployment',period:true,filters:['office','client','branch'],schedulable:true,
  run:(f)=>{ const out={}; deps(f).filter(d=>inPeriod(d,f.start,f.end)).forEach(d=>{ const k=d.Guard+'|'+d.Shift; const from=d['Deployment Date']>f.start?d['Deployment Date']:f.start, to=d['End Date']&&d['End Date']<f.end?d['End Date']:f.end; (out[k]=out[k]||[d.Shift,G(d.Guard)['Full Name'],G(d.Guard)['Secure Ops ID'],[]])[3].push(`${from} to ${to}`) }); return tbl(['Shift','Guard','Secure Ops ID','Dates'],Object.values(out).map(r=>[r[0],r[1],r[2],r[3].join('; ')]).sort((a,b)=>a[0].localeCompare(b[0]))) }})
def('SHD',{title:'Short Deployment Report',perm:'viewDeploymentReports',family:'deployment',grain:'one row per branch, role and shift',basis:'Phase 1 capacity against deployments open on the date',date:true,filters:['office','client','branch','shift','role','shortOnly'],
  run:(f)=>{ const out=[]; live('branches').filter(b=>offices().includes(b['Regional Office'])&&has(f.office,b['Regional Office'])&&has(f.client,b.Client)&&has(f.branch,b._id)).forEach(b=>{ CAP_KEYS.forEach(k=>{ const i=k.lastIndexOf(' '), role=k.slice(0,i), shift=k.slice(i+1); if(!has(f.role,role)||!has(f.shift,shift)) return; const n=live('deployments').filter(d=>d.Branch===b._id&&d.Shift===shift&&onDate(d,f.date)&&(d['Deployed As']===role||(role==='CCTV'&&d['Deployed As']==='CCTV Operator'))).length; const lim=b.cap?.[k]; if(lim==null&&!n) return; const short=lim==null?'':Math.max(0,lim-n); if(f.shortOnly&&!(short>0)) return; out.push([cn(b.Client),b['Branch Name'],role,shift,lim==null?'not set':lim,n,short]) }) }); return tbl(['Client','Branch','Role','Shift','Agreed','Deployed','Shortfall'],out,{totals:{shortfall:out.reduce((s,r)=>s+(r[6]||0),0)}}) }})
def('SDD',{title:'Soft-Deleted Deployments',perm:'viewDeletedDeployments',family:'deployment',grain:'one row per deleted deployment',basis:'Deployments carrying a deletion',filters:['office'],sensitive:true,
  run:(f)=>tbl(['Guard','Client','Branch','From','To','Deleted by','Deleted at','Reason','Flag'],rows('deployments').filter(d=>d._deleted&&depVisible(d)&&has(f.office,d._office)).map(d=>{ const a=get().audit.find(x=>x.action==='delete'&&x.entity==='Deployment '+d._id); return [G(d.Guard)['Full Name'],cn(d.Client),bn(d.Branch),d['Deployment Date'],d['End Date']||'—',d.deletedBy||a?.user||'—',d.deletedAt||a?.at||'—',d.deleteReason||'—',d._status==='Open'||!d['End Date']?'STILL DEPLOYED OR BILLABLE':''] }))})
def('TSR',{title:'Total Strength Report',perm:'viewStrengthReports',family:'strength',grain:'totals by region, client type and client',basis:'Two bases: average deployed guards (deployment days ÷ days) and guards deployed at the end date',period:true,filters:['office','client'],
  run:(f)=>{ const days=dayDiff(f.start,f.end)+1; const ds=deps(f).filter(d=>inPeriod(d,f.start,f.end)); const agg=(label,key)=>{ const m={}; ds.forEach(d=>{ const k=key(d); const r=(m[k]=m[k]||[label,k,0,0]); r[2]+=daysWithin(d,f.start,f.end); if(onDate(d,f.end)) r[3]++ }); return Object.values(m).map(r=>[r[0],r[1],r[2],gr2(r[2]/days),r[3]]) }; return tbl(['Group','Name','Deployment days','Average deployed guards','Deployed at end date'],[...agg('Region',d=>d._office),...agg('Client type',d=>byId('clients',d.Client)?.['Client Type']||'—'),...agg('Client',d=>cn(d.Client))]) }})
function gidRows(f){ return live('branches').concat(rows('branches').filter(b=>b._deleted)).filter(b=>offices().includes(b['Regional Office'])&&has(f.office,b['Regional Office'])&&has(f.client,b.Client)).map(b=>{ const closed=closedIn(b,f.start,f.end)||(b._deleted?{to:'Removed'}:null); const before=total(capOn(b._id,addDays(f.start,-1))), after=total(capOn(b._id,f.end)); if(!capOn(b._id,f.end)) return null; return {region:b['Regional Office'],client:cn(b.Client),branch:b['Branch Name'],previous:before,current:after,increase:Math.max(0,after-before),decrease:Math.max(0,before-after),net:after-before,state:closed?'closed in the period':''} }).filter(Boolean) }
const GID_COLS=['Previous capacity','New capacity','Increase','Decrease','Net movement']
const gidSum=(rs,key)=>Object.values(rs.reduce((m,r)=>{ const k=r[key]; const s=(m[k]=m[k]||[k,0,0,0,0,0]); [r.previous,r.current,r.increase,r.decrease,r.net].forEach((v,i)=>s[i+1]+=v); return m },{}))
def('GID',{title:'Guard Increase & Decrease Report',perm:'viewStrengthReports',family:'strength',grain:'per branch, region and client',basis:'Capacity history',period:true,filters:['office','client'],
  run:(f)=>{ const rs=gidRows(f); const sheets={Summary:tbl(GID_COLS,[[...['previous','current','increase','decrease','net'].map(k=>rs.reduce((s,r)=>s+r[k],0))]]),'By region':tbl(['Region',...GID_COLS],gidSum(rs,'region')),'By client':tbl(['Client',...GID_COLS],gidSum(rs,'client')),'By branch':tbl(['Region','Client','Branch',...GID_COLS,'State'],rs.map(r=>[r.region,r.client,r.branch,r.previous,r.current,r.increase,r.decrease,r.net,r.state]))}; return {...sheets['By branch'],sheets} }})
const gerRows=(f)=>live('guards').filter(g=>guardVisible(g)&&has(f.office,g._office)&&inR(g._enrolled||g._created,f.start,f.end)).map(g=>{ const c=chain(g); return [g['Secure Ops ID'],g['Full Name'],g._enrolled||g._created,g._status,g._office,userLabel(c.supervisor)||'—',userLabel(c.manager)||'—'] })
def('GER',{title:'Guard Enrolled Report',perm:'viewGuardReports',family:'guard',grain:'one row per guard',basis:'Phase 2A enrolment date',period:true,filters:['office'],schedulable:true,run:(f)=>tbl(['Secure Ops ID','Name','Enrolled','Status','Office','Supervisor','Manager'],gerRows(f))})
def('SBS',{title:'Strength Report by Supervisor',perm:'viewStrengthReports',family:'strength',grain:'one row per deployment under each supervisor',basis:'Branch association (Phase 1) and guard supervisor (Phase 2)',filters:['office'],
  run:(f)=>{ const mine=(sup)=>allOffices()||(isSupervisor()?sup===me().id:roleOf(me())?.type==='Manager'?managerOn(sup,today())===me().id||myOffices().includes(get().users.find(u=>u.id===sup)?.office):true); const out=live('deployments').filter(d=>d._status==='Open'&&offices().includes(d._office)&&has(f.office,d._office)).map(d=>{ const g=G(d.Guard); const a=br(d.Branch)['Branch Supervisor'], b=openSup(g); return {sup:b||a,row:[userLabel(b||a)||'—',g['Full Name'],g['Secure Ops ID'],bn(d.Branch),userLabel(a)||'—',userLabel(b)||'—',a!==b?'sources disagree':'']} }).filter(x=>mine(x.sup)).map(x=>x.row).sort((a,b)=>a[0].localeCompare(b[0])); return tbl(['Supervisor','Guard','Secure Ops ID','Branch','Branch association','Guard record','Marker'],out) }})
const catRows=(f)=>{ const ds=deps(f).filter(d=>onDate(d,today())); return offices().filter(o=>has(f.office,o)).map(o=>{ const l=ds.filter(d=>d._office===o); const army=l.filter(d=>G(d.Guard).Category==='Army').length, civ=l.filter(d=>G(d.Guard).Category==='Civilian').length; return [o,army,civ,l.length,l.length?gr2(army*100/l.length):0] }) }
def('ACR',{title:'Army / Civilian Ratio Report',perm:'viewStrengthReports',family:'strength',grain:'one row per region',basis:'Deployed guards by ex-service category; capacity ratio shown separately',filters:['office','client'],
  run:(f)=>{ const cap=live('branches').filter(b=>offices().includes(b['Regional Office'])&&has(f.office,b['Regional Office'])&&has(f.client,b.Client)&&b.cap).reduce((s,b)=>s+total(b.cap),0); const r=catRows(f); const dep=r.reduce((s,x)=>s+x[3],0); return tbl(['Region','Army','Civilian','Deployed','Army % of deployed'],r,{totals:cap?{capacity:cap,'deployed against capacity (%)':gr2(dep*100/cap)}:{}}) }})
export const GCD_TABS={'CNIC expiry':'CNIC expired, or expiring within the warning window',Overage:'Age above the maximum guard age',Rotation:'Deployed at the same branch for more days than the rotation limit','On-job training':'Deployed guard with no on-job training inside the office interval','Default and pending':'Guards in Default or Pending status'}
export function gcdTab(tab,f={},on=today()){ const limit=Number(f.rotation)||Number(setting('rotationLimitDays')); const guards=live('guards').filter(g=>guardVisible(g)&&has(f.office,g._office)); const row=(g,detail)=>[g['Secure Ops ID'],g['Full Name'],g._office,detail]
  if(tab==='CNIC expiry') return guards.filter(g=>g['CNIC Expiry']&&g['CNIC Expiry']<=addDays(on,Number(setting('cnicWarnDays')))).map(g=>row(g,(g['CNIC Expiry']<on?'expired ':'expiring ')+g['CNIC Expiry']))
  if(tab==='Overage') return guards.map(g=>[g,g['Date of Birth']?Math.floor(dayDiff(g['Date of Birth'],on)/365.25):0]).filter(([,a])=>a>Number(setting('maxGuardAge'))).map(([g,a])=>row(g,a+' years'))
  if(tab==='Rotation') return guards.flatMap(g=>live('deployments').filter(d=>d.Guard===g._id&&d._status==='Open'&&dayDiff(d['Deployment Date'],on)>limit).map(d=>row(g,`${bn(d.Branch)}: ${dayDiff(d['Deployment Date'],on)} days`)))
  if(tab==='On-job training') return guards.filter(g=>live('deployments').some(d=>d.Guard===g._id&&d._status==='Open')).filter(g=>{ const last=live('ojt').filter(s=>s.guards?.some(x=>x.guard===g._id)).map(s=>s.date).sort().at(-1); const weeks=get().data.ojtIntervals?.[g._office]||12; return !last||dayDiff(last,on)>weeks*7 }).map(g=>row(g,'training due'))
  return guards.filter(g=>['Default','Pending'].includes(g._status)).map(g=>row(g,g._status)) }
export const GCD_EXPORTS=[['CNIC expiry','summary'],['CNIC expiry','detailed'],['Overage','summary'],['Overage','detailed'],['Rotation','detailed'],['On-job training','detailed'],['Default and pending','summary'],['Default and pending','detailed']]
def('GCD',{title:'Guard Compliance Dashboard',perm:'viewComplianceReports',family:'compliance',grain:'one row per guard',basis:'One definition per tab',filters:['office','tab','rotation','start','end','level'],sensitive:true,
  run:(f)=>{ const tab=f.tab||'CNIC expiry'; if(f.rotation!=null&&f.rotation!==''&&!(+f.rotation>=30&&+f.rotation<=720)) return {error:'The rotation limit override is 30 to 720 days.'}; const summary=Object.keys(GCD_TABS).map(t=>[t,gcdTab(t,f).length]); const detail=gcdTab(tab,f); const override=+f.rotation&&+f.rotation!==Number(setting('rotationLimitDays')); const notes=[GCD_TABS[tab],'Calculated '+today(),...(override?[`Rotation limit overridden: ${f.rotation} days (setting ${setting('rotationLimitDays')})`]:[])]; const t=f.level==='summary'?tbl(['Office','Count'],Object.entries(count(detail,r=>r[2]))):tbl(['Secure Ops ID','Name','Office','Detail'],detail); return {...t,summary,notes} }})
export const VERIFIED_STATUSES=()=>live('verifStatuses').filter(s=>s.accepted).map(s=>s.Name)
def('GSR',{title:'Guard Status Reports',perm:'viewGuardReports',family:'guard',grain:'one row per guard or event',basis:'Phase 2 statuses and verification master',period:true,filters:['office','kind'],
  run:(f)=>{ const kind=f.kind||'Guards'; const gs=live('guards').filter(g=>guardVisible(g)&&has(f.office,g._office))
    if(kind==='Hired') return tbl(['Secure Ops ID','Name','Enrolled','Status'],gerRows(f).map(r=>[r[0],r[1],r[2],r[3]]))
    if(kind==='Terminated'){ const leaving=['Terminated','Resigned']; return tbl(['Secure Ops ID','Name','Leaving date','Status','Reason'],gs.flatMap(g=>list('statusHist').filter(h=>h.guard===g._id&&leaving.includes(h.to)&&inR(h.date,f.start,f.end)).map(h=>[g['Secure Ops ID'],g['Full Name'],h.date,h.to,h.reason||'—']))) }
    if(kind==='Verified'){ const ok=VERIFIED_STATUSES(); return tbl(['Secure Ops ID','Name','Type','Status','Date'],list('verifs').filter(v=>ok.includes(v.status)&&inR(v.date,f.start,f.end)&&gs.some(g=>g._id===v.guard)).map(v=>[G(v.guard)['Secure Ops ID'],G(v.guard)['Full Name'],v.type,v.status,v.date]),{notes:['Verified means: '+ok.join(', ')]}) }
    return tbl(['Secure Ops ID','Name','Status','Office','Enrolled'],gs.filter(g=>(g._enrolled||g._created||'')<=f.end).map(g=>[g['Secure Ops ID'],g['Full Name'],g._status,g._office,g._enrolled||g._created||'—'])) }})
def('FRR',{title:'Family Registration Report',perm:'viewGuardReports',family:'guard',grain:'one row per family member',basis:'Phase 2A family members',filters:['office','client','branch'],sensitive:true,
  run:(f)=>{ const see=me().superuser||can('viewGuardFamily'); const gs=live('guards').filter(g=>guardVisible(g)&&has(f.office,g._office)&&((!f.client&&!f.branch)||live('deployments').some(d=>d.Guard===g._id&&d._status==='Open'&&has(f.client,d.Client)&&has(f.branch,d.Branch)))); if(!see) return tbl(['Secure Ops ID','Guard','Family members recorded'],gs.map(g=>[g['Secure Ops ID'],g['Full Name'],(g.relatives||[]).length])); return tbl(['Secure Ops ID','Guard','Relation','Member'],gs.flatMap(g=>(g.relatives||[]).length?g.relatives.map(r=>[g['Secure Ops ID'],g['Full Name'],r.relation,r.name]):[[g['Secure Ops ID'],g['Full Name'],'none recorded','']])) }})
const ledgerFor=(i)=>live('ledger').some(e=>e.Kind==='Issue'&&e.Product===i.Product&&e.Store===i.Store&&e.at?.slice(0,10)===i.at)
def('UIN',{title:'Guards Holding Unassigned Inventory',perm:'viewInventoryReports',family:'inventory',grain:'one row per mismatch',basis:'Guard-side issuance without a matching store ledger entry',filters:['office','client'],
  run:(f)=>{ if(!setting('uinReportOn')) return {cols:[],rows:[],notes:['Switched off: guard-side and store-side are one record.']}; const out=live('issues').filter(i=>!i.returned&&!i.lost&&guardVisible(G(i.Guard))&&has(f.office,G(i.Guard)._office)&&(!f.client||live('deployments').some(d=>d.Guard===i.Guard&&d.Client===f.client))&&!ledgerFor(i)).map(i=>[G(i.Guard)['Secure Ops ID'],G(i.Guard)['Full Name'],G(i.Guard)._status,byId('products',i.Product)?.Name||i.Product,i.Qty,['Terminated','Resigned'].includes(G(i.Guard)._status)?'LEAVING STATUS':'']).sort((a,b)=>(b[5]?1:0)-(a[5]?1:0)); return tbl(['Secure Ops ID','Guard','Status','Product','Qty','Highlight'],out) }})
def('EXG',{title:'Extra Guards Report',perm:'viewDeploymentReports',family:'deployment',grain:'one row per extra deployment',basis:'Extra deployments in the period and their demand note',period:true,filters:['office','client'],
  run:(f)=>tbl(['Guard','Client','Branch','From','To','Demand note','Exception'],deps(f).filter(d=>d['Extra Guard']&&inPeriod(d,f.start,f.end)).map(d=>{ const dm=list('demands').find(x=>x.Branch===d.Branch&&!x.Removed&&(d.demandId?x._id===d.demandId:true)); return [G(d.Guard)['Full Name'],cn(d.Client),bn(d.Branch),d['Deployment Date'],d['End Date']||'—',dm?.Note||'—',dm?'':'NO DEMAND NOTE'] }))})
const visits=()=>list('visits').filter(s=>offices().includes(s.office))
const actions=(s)=>s.visits.map(v=>`${userLabel(v.supervisor)||'—'}: ${sessionCount(s,'deployment',v.id)} deployed, ${sessionCount(s,'revoke',v.id)} revoked`).join('; ')
def('DSR',{title:'Deployment Session Reports',perm:null,family:'sessions',grain:'one row per session',basis:'Recorded deployment sessions',filters:['view','user'],
  run:(f)=>{ const view=f.view||'own'; const others=me().superuser||can('viewAllDeploymentSessions')||can('viewDeploymentSessionHistory'); const own=me().superuser||can('viewOwnDeploymentSessions'); if(view==='own'&&!own) return {error:'Permission denied: viewOwnDeploymentSessions is required.'}; if(view!=='own'&&!others) return {error:'Permission denied: viewAllDeploymentSessions is required.'}
    const l=view==='own'?list('visits').filter(s=>s.user===me().id):visits().filter(s=>view==='live'?!s.end:view==='history'?!!s.end:true).filter(s=>has(f.user,s.user))
    return tbl(['User','Office','Start','End','Last action','Deployments','Revocations','Open deployments','Actions'],l.map(s=>[userLabel(s.user),s.office,s.start,s.end||'live',s.visits.at(-1)?.end||s.visits.at(-1)?.start||s.start,sessionCount(s,'deployment'),sessionCount(s,'revoke'),live('deployments').filter(d=>d._status==='Open'&&(d.sessionRefs||[]).some(r=>r.session===s._id)).length,actions(s)])) }})
def('CER',{title:'Client Enrolled Report',perm:'viewClientReports',family:'client',grain:'one row per client',basis:'Enrolment date',period:true,schedulable:true,
  run:(f)=>tbl(['Client','Enrolment date','Region'],live('clients').filter(c=>offices().includes(c._office)&&inR(c['Enrollment Date'],f.start,f.end)).map(c=>[c['Client Name'],c['Enrollment Date'],c._office]))})
def('BOR',{title:'Branch Opening Report',perm:'viewClientReports',family:'client',grain:'one row per branch',basis:'Opening date',period:true,
  run:(f)=>tbl(['Code','Branch','Client','City','Opening date'],live('branches').filter(b=>offices().includes(b['Regional Office'])&&inR(b._opened||b._created,f.start,f.end)).map(b=>[b['Branch Code'],b['Branch Name'],cn(b.Client),b['Branch City'],b._opened||b._created]))})
const officeOf=(kind,x)=>kind==='Client'?x._office:x['Regional Office']
const ended=(a,b)=>[['Client','clients','Client Name'],['Branch','branches','Branch Name']].flatMap(([kind,key,nm])=>rows(key).filter(x=>offices().includes(officeOf(kind,x))).flatMap(x=>{ const out=(x._statusHist||[]).filter(h=>h.to!=='Active'&&inR(h.date,a,b)).map(h=>[kind,x[nm],'Deactivated',h.date,h.by,h.reason||'—']); if(x._deleted&&inR(x.deletedAt,a,b)) out.push([kind,x[nm],'Removed',x.deletedAt.slice(0,10),x.deletedBy||'—',x.deleteReason||x._deletedReason||'—']); return out }))
const added=(a,b)=>({Client:rows('clients').filter(x=>offices().includes(x._office)&&inR(x['Enrollment Date'],a,b)).length,Branch:rows('branches').filter(x=>offices().includes(x['Regional Office'])&&inR(x._opened||x._created,a,b)).length})
def('CBD',{title:'Client & Branch Deactivation Report',perm:'viewClientReports',family:'client',grain:'one row per deactivation or removal',basis:'Phase 1 lifecycle history',period:true,run:(f)=>tbl(['Kind','Name','Event','Date','User','Reason'],ended(f.start,f.end))})
def('CBI',{title:'Client & Branch Increase / Decrease Report',perm:'viewClientReports',family:'client',grain:'one row per kind',basis:'Phase 1 lifecycle history',period:true,
  run:(f)=>{ const e=ended(f.start,f.end), a=added(f.start,f.end); return tbl(['Kind','Added','Removed or deactivated','Net movement'],['Client','Branch'].map(k=>{ const n=e.filter(x=>x[0]===k).length; return [k,a[k],n,a[k]-n] }),{detail:e}) }})
def('GCR',{title:'Guard Capacity Report',perm:'viewClientReports',also:'viewContractRates',family:'client',grain:'one row per change of a branch, role and shift',basis:'Capacity history; limits not enforced are informational',period:true,filters:['office','client'],
  run:(f)=>{ const out=[]; live('branches').filter(b=>offices().includes(b['Regional Office'])&&has(f.office,b['Regional Office'])&&has(f.client,b.Client)).forEach(b=>{ let prev=capOn(b._id,addDays(f.start,-1))||{}; capHistory(b._id).filter(([d])=>inR(d,f.start,f.end)).forEach(([d,cap])=>{ CAP_KEYS.forEach(k=>{ const x=prev[k], y=cap[k]; if(x===y) return; out.push([cn(b.Client),b['Branch Name'],k,d,x??'not set',y??'not set',x==null||y==null?'':y-x,['CPO','SO','ASO','LSO'].some(r=>k.startsWith(r+' '))?'informational':'enforced']) }); prev=cap }) }); return tbl(['Client','Branch','Role and shift','Date','From','To','Change','Limit'],out) }})
def('CSR',{title:'Client Summary Report',perm:'viewClientReports',also:'viewContractRates',family:'client',grain:'one row per client',basis:'Shared rate resolution and Phase 5 invoices',filters:['office','client'],sensitive:true,
  run:(f)=>{ const rates=me().superuser||can('viewContractRates'); return tbl(['Client','Branches','Deployed strength','Contract status','From','To','Contracted rate (Guard, day)','Invoiced','Outstanding'],live('clients').filter(c=>offices().includes(c._office)&&has(f.office,c._office)&&has(f.client,c._id)).map(c=>{ const k=live('contracts').find(x=>x.Client===c._id); const branch=live('branches').find(b=>b.Client===c._id); const rr=branch?resolveRate(c._id,'Guard',branch['Branch City'],today()):{error:1}; const inv=live('invoices').filter(i=>i.client===c._id&&i.state!=='Cancelled'); return [c['Client Name'],live('branches').filter(b=>b.Client===c._id).length,live('deployments').filter(d=>d.Client===c._id&&d._status==='Open').length,!k?'none':!k['Contract End']||k['Contract End']>=today()?'current':'expired',k?.['Contract Start']||'—',k?.['Contract End']||'—',!rates?'••••':rr.error?'no rate':rr.rate['Day Rate'],inv.reduce((s,i)=>s+i.total,0),inv.reduce((s,i)=>s+B.balanceOf(i),0)] })) }})
def('FPL',{title:'Finalised Paid Loan Report',perm:'viewPayrollReports',family:'payroll',grain:'one row per loan',basis:'Phase 4 ledger by Loan Paid Date; recovery from stored salary sessions',month:true,filters:['office','status'],sensitive:true,
  run:(f)=>{ const out=live('loans').filter(l=>offices().includes(l._office)&&has(f.office,l._office)&&l.Finalised&&l['Loan Paid Date'].slice(0,7)===f.month).map(l=>{ const by=live('salaryRuns').filter(r=>['Posted','Locked'].includes(r.state)&&r.lines.some(x=>x.loanIds?.[l._id])); const rec=by.flatMap(r=>r.lines).reduce((s,x)=>s+(x.loanIds?.[l._id]||0),0); return [G(l.Guard)['Secure Ops ID'],G(l.Guard)['Full Name'],l['Loan Paid Date'],l.Amount,rec||'—',rec>=l.Amount?'recovered':rec?'partial':'not recovered',by.map(r=>`${r.month} ${r.office||''} (${r._id})`).join('; ')||'—'] }).filter(r=>has(f.status,r[5])); return tbl(['Secure Ops ID','Guard','Paid date','Amount','Recovered','Status','Recovering session'],out) }})
def('CHN',{title:'Reporting chain',perm:'viewStrengthReports',family:'strength',grain:'one row per guard',basis:'Manager, supervisor and guard',filters:['office','manager','supervisor'],
  run:(f)=>tbl(['Manager','Supervisor','Secure Ops ID','Guard'],live('guards').filter(g=>guardVisible(g)&&has(f.office,g._office)).map(g=>({g,c:chain(g)})).filter(x=>has(f.manager,x.c.manager)&&has(f.supervisor,x.c.supervisor)).map(({g,c})=>[userLabel(c.manager)||'—',userLabel(c.supervisor)||'—',g['Secure Ops ID'],g['Full Name']]))})
def('DUR',{title:'Daily user report',perm:'viewAllDeploymentSessions',family:'sessions',grain:'one row per user',basis:'Audit entries of the date',date:true,sensitive:true,
  run:(f)=>tbl(['User','Actions','First','Last'],Object.entries(get().audit.filter(a=>a.at.slice(0,10)===f.date).reduce((m,a)=>{ (m[a.user]=m[a.user]||[]).push(a.at); return m },{})).map(([u,t])=>[u,t.length,t.slice().sort()[0],t.slice().sort().at(-1)]))})
export const REPORTS=DEF
export const FAMILY_PERM={deployment:'viewDeploymentReports',strength:'viewStrengthReports',compliance:'viewComplianceReports',guard:'viewGuardReports',client:'viewClientReports',payroll:'viewPayrollReports',inventory:'viewInventoryReports',sessions:'viewAllDeploymentSessions'}

// ---------- run and export ----------
export function runReport(code,f={},{log=true}={}){ const d=DEF[code]; if(!d) return R(false,{error:'Unknown report.'}); if(!me()) return R(false,{error:'Sign in first.'}); for(const p of [d.perm,d.also]) if(p){ const x=need(p); if(x) return x }
  f={...f}; if(f.preset&&f.preset!=='custom') Object.assign(f,preset(f.preset))
  if(d.period){ const e=periodError(f.start,f.end); if(e) return R(false,{error:e}) } if(d.date&&!f.date) return R(false,{error:'Date is mandatory.'}); if(d.month&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(f.month||'')) return R(false,{error:'Month is mandatory, in the form YYYY-MM.'})
  const out=d.run(f); if(out.error) return R(false,{error:out.error})
  const at=stamp(); const filters=Object.fromEntries(Object.entries(f).filter(([,v])=>v!==''&&v!=null&&!(Array.isArray(v)&&!v.length)))
  if(log&&d.sensitive) mutate(()=>audit('report',d.title,null,{filters,rows:out.rows.length}))
  return R(true,{code,title:d.title,grain:d.grain,basis:d.basis,filters,at,scope:offices(),...out}) }
const checksum=(s)=>{ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619) } return (h>>>0).toString(16).padStart(8,'0') }
const head=(r)=>[`"${r.title}"`,`"Grain: ${r.grain}"`,`"Basis: ${r.basis}"`,`"Filters: ${JSON.stringify(r.filters).replace(/"/g,"'")}"`,`"Calculated: ${r.at}"`,...(r.notes||[]).map(n=>`"${n}"`)].join('\n')
const body=(r)=>r.sheets?Object.entries(r.sheets).map(([n,s])=>`"Sheet: ${n}"\n`+toCsv(s.cols,s.rows)).join('\n\n'):toCsv(r.cols,r.rows)
export function exportReport(code,f={}){ const d=need('exportReports'); if(d) return d; const r=runReport(code,f,{log:false}); if(!r.ok) return r; const csv=head(r)+'\n'+body(r); const big=r.rows.length>Number(setting('reportQueueRows'))
  const rec={_id:nid('AR'),kind:code,title:r.title,filters:r.filters,by:me().id,at:r.at,checksum:checksum(csv),rows:r.rows.length,sheets:r.sheets?Object.keys(r.sheets):null,state:big?'Queued':'Ready',csv}
  mutate(()=>{ list('artefacts').unshift(rec); audit('export',r.title,null,{filters:r.filters,rows:rec.rows,checksum:rec.checksum}) }); if(big) setTimeout(completeReportExports,2000); return R(true,{rec}) }
// Finishes queued report exports and tells the person who asked.
export function completeReportExports(){ mutate(()=>{ list('artefacts').filter(a=>a.state==='Queued').forEach(a=>{ a.state='Ready'; notify(a.by,'report',`${a.title} export of ${a.rows} rows is ready to download.`,'') }) }) }
export const myArtefacts=()=>list('artefacts').filter(a=>a.by===me()?.id)
export function download(id){ if(/[\/\\.]/.test(String(id))) return R(false,{error:'Exports are requested by identifier, never by file name.'}); const d=need('exportReports'); if(d) return d; const a=list('artefacts').find(x=>x._id===id); if(!a) return R(false,{error:'Not found.'}); for(const p of [DEF[a.kind]?.perm,DEF[a.kind]?.also]) if(p){ const x=need(p); if(x) return x } if(a.by!==me().id&&!me().superuser) return R(false,{error:'The export belongs to another user.'}); mutate(()=>audit('download',a.title,null,{id,rows:a.rows})); return R(true,{csv:a.csv,valid:checksum(a.csv)===a.checksum}) }

// ---------- 6.25 lookups ----------
const anyReport=()=>me()?.superuser||[...new Set(Object.values(FAMILY_PERM)),'exportReports','viewDeploymentReports'].some(p=>can(p))
export function lookup(entity,q={}){ if(!me()) return R(false,{error:'Sign in first.'}); if(!anyReport()) return R(false,{error:'Permission denied: a report permission is required.'})
  const off=offices(); const item=(id,name)=>({id,name}); const users=(type)=>get().users.filter(u=>u.active&&roleOf(u)?.type===type&&(off.includes(u.office)))
  const clients=()=>live('clients').filter(c=>off.includes(c._office)&&has(q.offices,c._office)&&has(q.clientType,c['Client Type']))
  const L={clients:()=>clients().map(c=>item(c._id,c['Client Name'])),branches:()=>live('branches').filter(b=>off.includes(b['Regional Office'])&&has(q.offices,b['Regional Office'])&&has(q.clients,b.Client)).map(b=>item(b._id,`${b['Branch Name']} (${b['Branch Code']})`)),managers:()=>users('Manager').map(u=>item(u.id,u.name)),supervisors:()=>users('Supervisor').map(u=>item(u.id,u.name)),users:()=>get().users.filter(u=>off.includes(u.office)).map(u=>item(u.id,u.name)),offices:()=>off.map(o=>item(o,o)),guardsBySupervisor:()=>live('guards').filter(g=>guardVisible(g)&&openSup(g)===q.supervisor).map(g=>item(g._id,g['Full Name']))}
  return L[entity]?R(true,{items:L[entity]()}):R(false,{error:'Unknown lookup.'}) }

// ---------- 6.24 scheduled reports ----------
export const FREQUENCIES=['Daily','Weekly','Monthly']
export const scheduleTypes=()=>[...new Set(['GDR','DNG','GER','CER',...Object.keys(DEF)])]
export const schedules=()=>list('schedules')
const emailOk=(e)=>/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)
export function saveSchedule(x){ const d=need('manageScheduledReports'); if(d) return d; if(!String(x.name||'').trim()) return R(false,{error:'Name is mandatory.'}); const t=DEF[x.type]; if(!t) return R(false,{error:'Choose a report type.'}); if(t.perm){ const p=need(t.perm); if(p) return p } if(!FREQUENCIES.includes(x.frequency)) return R(false,{error:'Frequency is daily, weekly or monthly.'}); if(!/^\d\d:\d\d$/.test(x.time||'')) return R(false,{error:'Time is mandatory.'}); if(!['CSV','PDF'].includes(x.format||'CSV')) return R(false,{error:'Choose a format.'})
  const recipients=(x.recipients||[]).map(r=>typeof r==='string'?{address:r.trim(),active:true}:r).filter(r=>r.address); if(!recipients.length) return R(false,{error:'At least one recipient is needed.'}); const bad=recipients.find(r=>!emailOk(r.address)); if(bad) return R(false,{error:`"${bad.address}" is not a valid address.`})
  if(list('schedules').some(s=>s._id!==x._id&&s.name===x.name&&s.frequency===x.frequency)) return R(false,{error:'One row per name and frequency.'})
  let rec; mutate(()=>{ const old=x._id&&list('schedules').find(s=>s._id===x._id); const data={name:x.name.trim(),type:x.type,region:x.region||'',category:x.category||'',frequency:x.frequency,time:x.time,format:x.format||'CSV',status:x.status||'Active',recipients,owner:old?.owner||me().id}; if(old){ const before={...old}; Object.assign(old,data); rec=old; audit('update','Schedule '+rec.name,before,data) } else { rec={_id:nid('SCH'),...data}; list('schedules').push(rec); audit('create','Schedule '+rec.name,null,data) } }); return R(true,{rec}) }
export const permitted=(address,type,region)=>{ const u=get().users.find(v=>norm(v.email)===norm(address)); if(!u||!u.active) return false; if(u.superuser) return true; const t=DEF[type]; return [t.perm,t.also].filter(Boolean).every(p=>can(p,u))&&(!region||u.office===region||(u.extraOffices||[]).includes(region)) }
export function runSchedule(id){ const d=need('manageScheduledReports'); if(d) return d; const s=list('schedules').find(x=>x._id===id); if(!s) return R(false,{error:'Not found.'}); const owner=get().users.find(u=>u.id===s.owner); const real=get().session; let r
  try{ get().session={userId:owner.id}; const t=DEF[s.type]; const f={office:s.region||undefined,date:today(),month:today().slice(0,7),...preset(s.frequency==='Monthly'?'last month':'last week')}; r=runReport(s.type,f,{log:false}); if(r.ok&&t) r.csv=head(r)+'\n'+body(r) } finally{ get().session=real }
  const recipients=s.recipients.filter(x=>x.active).map(x=>!r.ok?{address:x.address,outcome:'failed',reason:r.error}:permitted(x.address,s.type,s.region)?{address:x.address,outcome:'sent (simulated)',reason:''}:{address:x.address,outcome:'not sent',reason:'The recipient may not see this report.'})
  const run={_id:nid('SR'),schedule:s._id,name:s.name,at:stamp(),outcome:r.ok?'complete':'failed',error:r.ok?'':r.error,recipients,file:r.ok?r.csv:null,rows:r.ok?r.rows.length:0}
  mutate(()=>{ list('scheduleRuns').unshift(run); audit('run','Scheduled report '+s.name,null,{outcome:run.outcome,recipients:recipients.length}) }); return R(true,{run}) }
export const scheduleRuns=()=>list('scheduleRuns')
export const LEGACY_SCHEDULE={definitions:10,recipients:9}

export function p6Seed(st){ const D=st.data; D.artefacts=[]; D.schedules=[]; D.scheduleRuns=[]
  D.guards.forEach((g,i)=>{ if(!g['CNIC Expiry']) g['CNIC Expiry']=i%13===0?'2026-11-30':i%11===0?'2027-01-10':'2030-06-30'; if(i%6===0&&!(g.relatives||[]).length) g.relatives=[{relation:'Father',name:'Mock relative '+(i+1)},{relation:'Brother',name:'Mock sibling '+(i+1)}] })
  const S=st.settings; const n=(value,min,max,label)=>({value,min,max,label})
  S.reportQueueRows=n(20000,0,1000000,'Report export rows above which it is queued'); S.rotationLimitDays=n(180,30,720,'Guard rotation limit (days)'); S.cnicWarnDays=n(30,1,365,'CNIC expiry warning window (days)'); S.uinReportOn=n(1,0,1,'Unassigned-inventory reconciliation report switched on')
}
