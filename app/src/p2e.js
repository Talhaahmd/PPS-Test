// Phase 2E: guard search, listing, branch deployment index, profile tabs, computed indicators,
// inline edit, export and statistics. One filter and result definition serves screen, table and export.
import { get, mutate, me, can, audit, rows, live, byId, setting, inScope, myOffices, notify } from './store.js'
import { today, dayDiff } from './core.js'
import { R, need, toCsv, currentPhoto, checklistStatus, storeEligibility, liveDocs, listBanks, latestVerifs, activeHid } from './p2b.js'
import { statusAttr, openSup, age, historyOf, blacklisted } from './p2d.js'
import { historyTab, profileCard } from './p2c.js'

const norm=(v)=>String(v??'').trim().toLowerCase()
const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])

// ---------- 2E.7 computed indicators ----------
export const ageOf=(g)=>age(g)
export const overAge=(g)=>{ const a=age(g); return a!=null&&a>Number(setting('maxGuardAge')) }
export function completeness(g){ const items=[['Photograph',!currentPhoto(g._id).missing],['CNIC front',(g.docs||[]).includes('CNIC front')],['CNIC back',(g.docs||[]).includes('CNIC back')],['Verification',(g.law||0)>0],['Bank account',!!g['Bank Account']],['Phone',!!g.Phone],['Date of birth',!!g['Date of Birth']]]; const have=items.filter(x=>x[1]).length; return {percent:Math.round(have*100/items.length),missing:items.filter(x=>!x[1]).map(x=>x[0])} }

// ---------- 2E.1 one filter definition ----------
const lastRevoke=()=>{ const m={}; rows('deployments').forEach(d=>{ if(d['End Date']&&!d._deleted&&(!m[d.Guard]||d['End Date']>m[d.Guard])) m[d.Guard]=d['End Date'] }); return m }
const firstOpen=()=>{ const m={}; live('deployments').forEach(d=>{ if(d._status==='Open'&&(!m[d.Guard]||d['Deployment Date']<m[d.Guard])) m[d.Guard]=d['Deployment Date'] }); return m }
export const NUM_OPS=['equals','above','below','between']
const num=(v,op,a,b)=>v!=null&&v!==''&&(op==='equals'?v===+a:op==='above'?v>+a:op==='below'?v<+a:v>=+a&&v<=+b)
export const FILTERS=[
 {name:'name',type:'text',ops:['contains'],source:'Full Name',test:(g,f)=>norm(g['Full Name']).includes(norm(f.value))},
 {name:'sop',type:'text',ops:['contains'],source:'Secure Ops ID',test:(g,f)=>norm(g['Secure Ops ID']).includes(norm(f.value))},
 {name:'cnic',type:'text',ops:['contains'],source:'CNIC',test:(g,f)=>norm(g.CNIC).includes(norm(f.value))},
 {name:'office',type:'select',ops:['equals'],source:'Regional Office',test:(g,f)=>g._office===f.value},
 {name:'status',type:'select',ops:['equals'],source:'Status',test:(g,f)=>g._status===f.value},
 {name:'category',type:'select',ops:['equals'],source:'Category',test:(g,f)=>g.Category===f.value},
 {name:'designation',type:'select',ops:['equals'],source:'Designation',test:(g,f)=>g.Designation===f.value},
 {name:'age',type:'number',ops:NUM_OPS,source:'Date of Birth (derived)',test:(g,f)=>num(age(g),f.op,f.value,f.value2)},
 {name:'height',type:'number',ops:NUM_OPS,source:'Height',test:(g,f)=>num(g.Height,f.op,f.value,f.value2)},
 {name:'weight',type:'number',ops:NUM_OPS,source:'Weight',test:(g,f)=>num(g.Weight,f.op,f.value,f.value2)},
 {name:'overstaying',type:'flag',ops:['is'],source:'System Settings overstaying period',test:(g,f,x)=>!!x.open[g._id]&&dayDiff(x.open[g._id],today())>Number(setting('overstayDays'))},
]
export const officeOptions=()=>myOffices()
// unknown names, legacy -1 and empty values are not filters
export const applied=(filters)=>(filters||[]).filter(f=>FILTERS.some(d=>d.name===f.name)&&f.value!==''&&f.value!=null&&String(f.value)!=='-1')
export const chips=(filters)=>applied(filters).map(f=>({key:f.name,label:`${f.name} ${f.op||'='} ${f.value}${f.value2?'–'+f.value2:''}`}))
export const removeChip=(filters,name)=>filters.filter(f=>f.name!==name)
export const COLUMNS={full:['Secure Ops ID','Full Name','CNIC','Regional Office','Status','Designation','Category','Supervisor','Last revoke date'],short:['Secure Ops ID','Full Name','Regional Office','Status'],optional:['Completeness','Over age','Phone']}
function query(filters){ const d=need('viewGuard'); if(d) return d; const act=applied(filters); const x={open:firstOpen()}; const rv=lastRevoke()
  const out=live('guards').filter(g=>inScope(g._office)&&act.every(f=>FILTERS.find(q=>q.name===f.name).test(g,f,x))).map(g=>({id:g._id,g,'Secure Ops ID':g['Secure Ops ID'],'Full Name':g['Full Name'],CNIC:g.CNIC,'Regional Office':g._office,Status:g._status,Designation:g.Designation,Category:g.Category,Supervisor:get().users.find(u=>u.id===openSup(g))?.name||'','Last revoke date':rv[g._id]||'',Completeness:completeness(g).percent+'%','Over age':overAge(g)?'Yes':'No',Phone:g.Phone||''}))
  return R(true,{rows:out,filters:act}) }
export function search({filters=[],sort='Secure Ops ID',dir=1,page=1,size=25}={}){ if(get().data.searchFault){ mutate(()=>audit('error','Guard search',null,{message:'server error'})); return R(false,{error:'The search could not be completed.',errorRow:true,rows:[]}) }
  const q=query(filters); if(!q.ok) return q; const sorted=q.rows.sort((a,b)=>String(a[sort]).localeCompare(String(b[sort]),undefined,{numeric:true})*dir); return R(true,{total:sorted.length,page,size,rows:sorted.slice((page-1)*size,page*size),chips:chips(filters)}) }
export const guardList=(o={})=>search({...o,filters:[]})
export function setColumns(cols){ const u=me(); if(!u) return R(false,{error:'Sign in first.'}); const ok=cols.filter(c=>COLUMNS.optional.includes(c)); mutate(s=>{ (s.data.columnPrefs||(s.data.columnPrefs={}))[u.id]=ok }); return R(true) }
export const columnsFor=(set='full')=>set==='short'?COLUMNS.short:[...COLUMNS.full,...((get().data.columnPrefs||{})[me()?.id]||[])]

// ---------- 2E.9 export ----------
export const SENSITIVE={'Bank account':'viewBankDetail'}
export function exportGuards({filters=[],set='full',sensitive=[]}={}){ const d=need('exportGuards'); if(d) return d; const q=query(filters); if(!q.ok) return q; for(const s of sensitive){ const p=need(SENSITIVE[s]||'viewGuard'); if(p) return p }
  const cols=[...columnsFor(set),...sensitive,'Relatives','Cases']; const body=q.rows.map(r=>cols.map(c=>c==='Bank account'?r.g['Bank Account']||'':c==='Relatives'?(r.g.relatives||[]).map(x=>x.name).join('; '):c==='Cases'?(r.g.cases||[]).map(x=>x.ref).join('; '):r[c]))
  const queued=q.rows.length>Number(setting('exportQueueRows')); const job={_id:nid('EX'),by:me().id,name:`guards_${today()}.csv`,rows:q.rows.length,filters:q.filters,state:(queued&&setTimeout(()=>completeExports(),2000),queued)?'Queued':'Ready',expires:new Date(Date.now()+Number(setting('tempFileHours'))*36e5).toISOString(),csv:toCsv(cols,body)}
  mutate(()=>{ list('exportJobs').push(job); audit('export','Guard list',null,{rows:job.rows,filters:q.filters,queued}) }); return R(true,{job,queued}) }
export function openExport(id,at=new Date().toISOString()){ const j=list('exportJobs').find(x=>x._id===id); if(!j||j.by!==me()?.id) return R(false,{error:'File not found.'}); if(j.expires<at) return R(false,{error:'The file has expired.'}); return R(true,{job:j}) }

// ---------- 2E.5 branch deployment index ----------
export function branchIndex({from,to,offices=null,includeEmpty=false}){ const d=need('viewDeploymentReports'); if(d) return d; if(!from||!to||to<from) return R(false,{error:'Choose a valid date window.'}); const offs=offices||myOffices(); const bad=offs.filter(o=>!myOffices().includes(o)); if(bad.length) return R(false,{error:'Office not available to you: '+bad.join(', ')})
  const agg={}; live('deployments').forEach(x=>{ const s=x['Deployment Date']>from?x['Deployment Date']:from; const e=x['End Date']&&x['End Date']<to?x['End Date']:to; if(s>e||x.removeFromAttendance) return; const n=dayDiff(s,e)+1; const a=agg[x.Branch]||(agg[x.Branch]={regular:0,overtime:0,extra:0}); if(x['Extra Guard']) a.extra+=n; else a[x['Duty Type']==='Overtime'?'overtime':'regular']+=n })
  return R(true,{rows:live('branches').filter(b=>offs.includes(b['Regional Office'])&&(includeEmpty||agg[b._id])).map(b=>({id:b._id,branch:b['Branch Name'],client:byId('clients',b.Client)?.['Client Name'],office:b['Regional Office'],...(agg[b._id]||{regular:0,overtime:0,extra:0})}))}) }
export function exportBranchIndex(o){ const d=need('exportReports'); if(d) return d; const r=branchIndex(o); if(!r.ok) return r; mutate(()=>audit('export','Branch deployment index',null,{rows:r.rows.length})); return R(true,{csv:toCsv(['Client','Branch','Office','Present days','Double duty days','Extra days'],r.rows.map(x=>[x.client,x.branch,x.office,x.regular,x.overtime,x.extra]))}) }

// ---------- 2E.6 profile tabs ----------
export const TABS=[['Overview','viewGuard',(g)=>profileCard(g)],['Documents','viewGuardDocument',(g)=>({docs:liveDocs(g),checklist:checklistStatus(g)})],['Bank','viewBankDetail',(g)=>listBanks(g)],['Verification','viewGuardVerification',(g)=>latestVerifs(g)],['Deployments','viewDeploymentHistory',(g)=>historyTab(g)],['Status history','viewGuard',(g)=>historyOf(g)],['On-job Trainings','viewOnJobTraining',(g)=>rows('ojt').filter(s=>!s._deleted&&s.guards.some(x=>x.guard===g)).map(s=>({date:s.date,branch:byId('branches',s.branch)?.['Branch Name'],conductedBy:s.conductedBy,due:s.due}))],['Service history','viewGuard',(g)=>serviceHistory(g)],['Insurance','manageGuardInsurance',(g)=>activeHid(g)||null],['Store','viewGuard',(g)=>storeTab(g)],['PBA','generateGuardDocuments',(g)=>list('issued').filter(x=>x.guard===g&&x.kind==='PBA')]]
export function openProfile(guard,tab){ const d=need('viewGuard'); if(d) return d; const g=byId('guards',guard); if(!g||!inScope(g._office)) return R(false,{error:'Guard not found.'}); const tabs=TABS.filter(t=>!need(t[1])).map(t=>t[0]); const mem=get().data.tabMemory||{}; const active=tabs.includes(tab)?tab:tabs.includes(mem[me().id])?mem[me().id]:'Overview'; (get().data.tabMemory||(get().data.tabMemory={}))[me().id]=active; /* no store notification: this runs while the screen renders */ const def=TABS.find(t=>t[0]===active)
  return R(true,{tabs,active,data:def[2](guard),banner:g._deleted?`Deleted on ${String(g._deletedAt||g.deletedAt||'').slice(0,10)} by ${g._deletedBy||g.deletedBy||'unknown'}. Actions are restricted.`:'',actions:g._deleted?['view','reactivate']:['view','edit','deploy'],blacklisted:!!blacklisted(g.CNIC)}) }
export function serviceHistory(guard){ const g=byId('guards',guard); return rows('guards').filter(x=>x.CNIC===g.CNIC).map(x=>({id:x._id,sop:x['Secure Ops ID'],status:x._status,enrolled:x._created,deleted:!!x._deleted})) }
export function storeTab(guard){ const s=storeEligibility(guard,null,null); return s.down?{state:'error',error:s.error,timeoutSeconds:5}:{state:'ok',timeoutSeconds:5,...s} }

export function completeExports(){ const done=list('exportJobs').filter(j=>j.state==='Queued'); if(done.length) mutate(()=>done.forEach(j=>{ j.state='Ready'; notify(j.by,'export',`Your export ${j.name} (${j.rows} rows) is ready.`,'2:2E.9') })); return done.length }
// ---------- 2E.8 inline edit ----------
export const INLINE={Phone:(v)=>/^(\+92-3\d{2}-\d{7}|0\d{2,3}-?\d{6,8}|03\d{2}-?\d{7})$/.test(v)?null:'Phone format is invalid.',Height:(v)=>+v>=120&&+v<=230?null:'Height must be 120 to 230 cm.',Weight:(v)=>+v>=35&&+v<=200?null:'Weight must be 35 to 200 kg.',Address:(v)=>String(v).trim()&&String(v).length<=250?null:'Address is required, up to 250 characters.','Date of Birth':(v)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&v<today()?null:'Date of birth must be a past date.'}
export function inlineEdit(guard,key,value,version){ const d=need('updateGuard'); if(d) return {...d,status:403}; const g=byId('guards',guard); if(!g||g._deleted||!inScope(g._office)) return R(false,{status:404,error:'Guard not found.'}); if(!Object.prototype.hasOwnProperty.call(INLINE,key)){ mutate(()=>audit('refused','Inline edit '+g['Secure Ops ID'],null,{key})); return R(false,{status:400,error:'This field cannot be edited here.'}) }
  const e=INLINE[key](value); if(e) return R(false,{status:422,error:e}); if((g._version||1)!==version) return R(false,{status:409,error:'The record changed since you opened it.',current:g[key]??'',version:g._version||1})
  mutate(()=>{ const b={[key]:g[key]}; g[key]=['Height','Weight'].includes(key)?+value:value; g._version=(g._version||1)+1; audit('update','Guard '+g['Secure Ops ID'],b,{[key]:g[key]}) }); return R(true,{status:200,value:g[key],version:g._version}) }

// ---------- 2E.10 statistics ----------
let cache={}
export function statistics(at=Date.now()){ const d=need('viewGuardStatistics'); if(d) return d; const key=me().id+':'+myOffices().join(); const c=cache[key]; if(c&&at-c.at<60000&&c.stamp===get().generated) return R(true,{...c.data,cached:true})
  const byStatus={}, byAttr={}; live('guards').filter(g=>inScope(g._office)).forEach(g=>{ byStatus[g._status]=(byStatus[g._status]||0)+1; const a=statusAttr(g._status); ['deployable','terminal','stopsPayroll'].forEach(k=>{ if(a[k]) byAttr[k]=(byAttr[k]||0)+1 }) })
  const from=new Date(at-6*864e5).toISOString().slice(0,10), mine=new Set(live('guards').filter(g=>inScope(g._office)).map(g=>g._id)); const weekPresent=live('attendance').filter(a=>a.Mark==='Present'&&a.Date>=from&&a.Date<=today()&&mine.has(a.Guard)).length
  const data={byStatus,byAttr,weekPresent,total:Object.values(byStatus).reduce((x,y)=>x+y,0)}; cache[key]={at,data,stamp:get().generated}; return R(true,{...data,cached:false}) }
export const clearStats=()=>{ cache={} }

export function p2eSeed(st){
  st.data.guards.forEach((g,i)=>{ g['Date of Birth']=g['Date of Birth']||`${1965+(i*7)%40}-0${1+i%9}-15`; g.Height=g.Height||165+i%20; g.Weight=g.Weight||60+i%30 })
  st.data.exportJobs=[]; st.data.issued=[]
  st.settings.overstayDays=st.settings.overstayDays||{value:180,min:1,max:3650,label:'Overstaying period (days)'}
  st.settings.tempFileHours={value:24,min:1,max:720,label:'Temporary file life (hours)'}
}
