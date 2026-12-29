import { insuredDeployed } from './p2b.js'
// Phase 1: clients, branches, capacity, contracts, rates, masters, insurance, extra guards, lifecycle, documents.
import { get, mutate, me, can, audit, rows, live, byId, setting, notify, inScope, myOffices } from './store.js'
import { today, dayDiff, PROVINCES, CAP_KEYS, CITY_OFFICE } from './core.js'
import { provinceOf , resolveRate } from './engines.js'

const R=(ok,extra={})=>({ok,...extra})
const norm=(v)=>String(v??'').trim().toLowerCase()
const need=(perm,u=me())=>{ if(!u) return R(false,{error:'Sign in first.'}); return (u.superuser||can(perm,u))?null:R(false,{error:`Permission denied: ${perm} is required.`,denied:perm}) }
const roleType=(u)=>get().roles.find(r=>r.id===u?.roleId)?.type
export const PHONE_RE=/^(\+92-3\d{2}-\d{7}|0\d{2,3}-?\d{6,8}|03\d{2}-?\d{7})$/
export const CNIC_RE=/^\d{5}-\d{7}-\d$/
const addDays=(d,n)=>{ const x=new Date(d); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10) }
const rnd=(n)=>{ const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<n;i++) s+=c[Math.floor(Math.random()*c.length)]; return s }
export function newKey(st){ const used=new Set([...st.data.clients,...st.data.branches].map(x=>x._key)); let k; do{ k=rnd(setting('keyLength')||7) }while(used.has(k)); return k }
export const boundary=()=>({latMin:setting('latMin'),latMax:setting('latMax'),lonMin:setting('lonMin'),lonMax:setting('lonMax')})
export function geoError(lat,lon){ const b=boundary(); const la=Number(lat),lo=Number(lon); if(lat===''||lat==null||lon===''||lon==null) return 'Latitude and Longitude are mandatory.'
  if(!/^-?\d+(\.\d{1,6})?$/.test(String(lat))||!/^-?\d+(\.\d{1,6})?$/.test(String(lon))) return 'Coordinates allow up to 6 decimals.'
  if(la<b.latMin||la>b.latMax||lo<b.lonMin||lo>b.lonMax) return `Coordinates are outside the country boundary (${b.latMin} to ${b.latMax}, ${b.lonMin} to ${b.lonMax}).`; return null }
export const parseList=(s)=>String(s||'').split(';').map(x=>x.trim()).filter(Boolean)

// ---------- eligibility of supervisors and managers (FR-BMA-02) ----------
export function eligiblePeople(kind,office){ return get().users.filter(u=>u.active&&!u.deleted&&roleType(u)===kind&&(!office||u.office===office||(u.extraOffices||[]).includes(office))) }
const eligibleErr=(id,kind,office)=>{ if(id===''||id==null) return null; const u=get().users.find(x=>x.id===Number(id)); if(!u||!u.active||roleType(u)!==kind) return `${kind} must be an active ${kind}-type user.`; if(office&&!(u.office===office||(u.extraOffices||[]).includes(office))&&!u.superuser) return `${kind} must belong to the office ${office}.`; return null }

// ---------- association writing used by the forms (FR-CLM-11, FR-BRN-08, FR-BMA-03) ----------
export function openAssoc(s,{client,branch=null,user,kind,date=today(),sync=true}){
  s.assoc.filter(a=>a.client===client&&(a.branch||null)===(branch||null)&&a.kind===kind&&!a.end).forEach(a=>{ a.end=date })
  if(user!=null&&user!=='') s.assoc.push({id:'AS'+(++s.assocSeq),client,branch:branch||null,user:Number(user),kind,start:date,end:null})
  if(sync) syncAssoc(s)
}
export function syncAssoc(s){
  s.data.clients.forEach(c=>{ const a=s.assoc.find(x=>x.client===c._id&&!x.branch&&!x.end&&x.kind==='Supervisor'); c.Supervisor=a?a.user:null; const m=s.assoc.find(x=>x.client===c._id&&!x.branch&&!x.end&&x.kind==='Manager'); c.Manager=m?m.user:null })
  s.data.branches.forEach(b=>{ const a=s.assoc.find(x=>x.branch===b._id&&!x.end&&x.kind==='Supervisor'); b['Branch Supervisor']=a?a.user:null; const m=s.assoc.find(x=>x.branch===b._id&&!x.end&&x.kind==='Manager'); b['Branch Manager']=m?m.user:null })
}
export const assocAsAt=(date,f={})=>get().assoc.filter(a=>a.start<=date&&(!a.end||a.end>date)&&(!f.branch||a.branch===f.branch)&&(!f.client||a.client===f.client)&&(!f.user||a.user===f.user))
export function changeAssoc({client,branch=null,user,kind='Supervisor',confirm=false}){
  const d=need(kind==='Manager'?'assignClientManager':'assignClientSupervisor'); if(d) return d
  const c=byId('clients',client); if(!c) return R(false,{error:'Choose a client.'}); if(branch&&byId('branches',branch)?.Client!==client) return R(false,{error:'The branch does not belong to the client.'})
  const e=eligibleErr(user,kind,branch?byId('branches',branch)['Regional Office']:c._office); if(e||user==null||user==='') return R(false,{error:e||'Choose a person.'})
  const cur=get().assoc.find(a=>a.client===client&&(a.branch||null)===(branch||null)&&a.kind===kind&&!a.end); if(cur&&cur.user===Number(user)) return R(false,{error:'That person already holds this association.'})
  if(cur&&!confirm) return R(false,{error:'Confirm to close the current association and open the new one.',needsConfirm:true})
  mutate(s=>{ openAssoc(s,{client,branch,user,kind}); audit('assign',(branch?'Branch ':'Client ')+c['Client Name'],{kind,was:cur?.user},{kind,user}) }); return R(true)
}
export function resolveWho(client,branch,kind,date=today()){
  const a=get().assoc; const f=(b)=>a.find(x=>x.kind===kind&&x.client===client&&(x.branch||null)===(b||null)&&x.start<=date&&(!x.end||x.end>date))
  const br=branch&&f(branch); if(br) return {user:br.user,level:'branch'}; const cl=f(null); if(cl) return {user:cl.user,level:'client'}
  return {user:null,level:null,message:`This location has no ${kind.toLowerCase()} assigned.`}
}

// ---------- rate coverage (FR-BRN-04, FR-RAT-03, FR-RAT-12) ----------
const rateCovers=(r,prov,city)=>(!r.Province||r.Province==='All provinces'||r.Province===prov)&&(!r.City||r.City==='All cities'||r.City===city)
export function coverage(clientId,city,guardType,date=today(),category='Civilian'){
  const cons=live('contracts').filter(c=>c.Client===clientId&&c._status==='Active'&&c['Contract Start']<=date&&(!c['Contract End']||c['Contract End']>=date))
  if(!cons.length) return {ok:false,why:'This client does not contain a contract covering '+date+'.'}
  const prov=provinceOf(city); const rs=live('rates').filter(r=>cons.some(c=>c._id===r.Contract)&&r._status==='Active'&&r['Rate Start Date']<=date&&(!r['Rate Expiry Date']||r['Rate Expiry Date']>=date))
  const byGuard=rs.filter(r=>!guardType||r['Guard Type']===guardType||(r['Guard Type Rates']||'').includes(guardType+'='))
  if(!byGuard.length) return {ok:false,why:`No active rate for ${guardType||'any guard type'} on ${date}.`}
  const geo=byGuard.filter(r=>rateCovers(r,prov,city)); if(!geo.length) return {ok:false,why:`No rate covers ${city} (${prov}); rates exist only for other cities or provinces.`}
  const score=(r)=>(r.City&&r.City!=='All cities'?4:0)+(r.Province&&r.Province!=='All provinces'?2:0)+(r['Ex-service Category']===category?1:0)
  const best=geo.slice().sort((a,b)=>score(b)-score(a)||b['Rate Start Date'].localeCompare(a['Rate Start Date']))[0]
  return {ok:true,rate:best,why:`${best['Rate Name']} applies: ${best.City&&best.City!=='All cities'?'exact city':best.Province&&best.Province!=='All provinces'?'province':'all-cities'} match; the most specific, latest-starting rate wins.`}
}
export const prefillRate=(clientId,guardType,equipment='')=>{ const c=byId('clients',clientId); const p=(get().data.defaultPricing||[]).find(x=>norm(x['Client Type'])===norm(c?.['Client Type'])&&norm(x['Guard Type'])===norm(guardType)&&norm(x.Equipment||'')===norm(equipment)); return p?{day:p.Day,night:p.Night}:null }
export const expiring=(key,field,days=setting('alertLeadDays'))=>{ const t=today(),lim=addDays(t,days); return live(key).filter(r=>r._status==='Active'&&r[field]&&r[field]>=t&&r[field]<=lim) }
export const expiringContracts=()=>expiring('contracts','Contract End')
export const expiringRates=()=>expiring('rates','Rate Expiry Date')
export const expiringPolicies=()=>expiring('m_1:9','End Date')

// ---------- module rules, merged into ops.RULES ----------
const parseContacts=(s)=>parseList(s).map(x=>{ const [name,phone,cnic]=x.split('|').map(y=>(y||'').trim()); return {name,phone,cnic} })
const rateUsed=(rate,ct)=>live('invoices').some(i=>(i.lines||[]).some(l=>l.rateVersion===rate._id))||live('deployments').some(d=>{ if(d.Client!==ct.Client) return false; const b=byId('branches',d.Branch); return b&&resolveRate(d.Client,d['Deployed As'],b['Branch City'],d['Deployment Date']).rate?._id===rate._id })
export const PH1={
 '1:1':{
  save(m,rec,old){
    const terr=rec['Operational Territories']||[]; if(!terr.length) return 'Select at least one operational province (FR-CLM-04).'
    if(rec['Client Name']&&String(rec['Client Name']).length>100) return 'Client name is limited to 100 characters.'
    if(rec.City&&!terr.includes(provinceOf(rec.City))) return `City '${rec.City}' is outside the selected operational territories (FR-CLM-05).`
    const bl=(get().data.blacklist||[]).map(x=>norm(typeof x==='string'?x:x.email)); if(bl.includes(norm(rec['Client Email']))&&(!old||norm(old['Client Email'])!==norm(rec['Client Email'])||true)) return 'This email is on the client email blacklist (FR-CLM-03, FR-LCY-10).'
    const dup=rows('clients').find(c=>c._id!==rec._id&&norm(c['Client Email'])===norm(rec['Client Email'])); if(dup) return 'Client email is already used by another client, including deleted ones (FR-CLM-03).'
    if(rec.Branchless){ const g=geoError(rec.Latitude,rec.Longitude); if(g) return 'A branchless client needs coordinates: '+g+' (FR-CLM-06).' }
    const cs=rec['Contract Start'],ce=rec['Contract End'],rs=rec['Rate Start'],re=rec['Rate End']
    if(cs||ce||rs||re||rec['Day Rate']||rec['Night Rate']){
      if(cs&&ce&&ce<cs) return 'Contract end cannot be before the contract start (FR-CLM-07).'
      if(rs&&re&&rs>re) return 'Rate start cannot be after the rate end (FR-CLM-07).'
      if(rs&&cs&&rs<cs) return 'Rate start cannot be before the contract start (FR-CLM-07).'
      if(re&&ce&&re>ce) return 'Rate end cannot be after the contract end (FR-CLM-07).'
      if((rec['Day Rate']||rec['Night Rate'])&&(Number(rec['Day Rate'])<=0||Number(rec['Night Rate'])<=0)) return 'Day and night rates must be greater than zero.'
    }
    for(const c of parseContacts(rec.Contacts)){ if(!c.name) return 'Each contact needs a name (FR-CLM-08).'; if(c.phone&&!PHONE_RE.test(c.phone)) return `Contact phone '${c.phone}' must be +92-3XX-XXXXXXX or a landline (FR-CLM-08).`; if(c.cnic&&!CNIC_RE.test(c.cnic)) return `Contact CNIC '${c.cnic}' must be ##### - ####### - # (FR-CLM-08).` }
    if(rec['Introducer CNIC']&&!CNIC_RE.test(rec['Introducer CNIC'])) return 'Introducer CNIC must be ##### - ####### - #.'
    if(!String(rec['Introducer Name']||'').trim()){ rec['Introducer Contact']=''; rec['Introducer CNIC']=''; rec['Introducer Address']='' }
    for(const w of parseList(rec['Weapon Licence / Serial'])){ const [l,sn]=w.split('/').map(x=>x.trim()); if(!l&&!sn) return 'A weapon entry needs a licence number or a serial number (FR-CLM-10).' }
    const eS=eligibleErr(rec.Supervisor,'Supervisor',rec._office); if(eS&&(!old||String(old.Supervisor)!==String(rec.Supervisor))) return eS
    const eM=eligibleErr(rec.Manager,'Manager',rec._office); if(eM&&(!old||String(old.Manager)!==String(rec.Manager))) return eM
    for(const k of ['Day Guard','Night Guard','Day Supervisor','Night Supervisor','CPO']){ const v=rec[k]; if(v!==''&&v!=null&&(!Number.isInteger(Number(v))||Number(v)<0)) return `${k} must be a whole number, not negative (FR-CLM-12).` }
    if(old&&!!old.Branchless!==!!rec.Branchless){ const n=live('deployments').filter(d=>d.Client===old._id&&d._status==='Open').length; if(n) return `A client cannot change between branchless and branched while ${n} guard(s) are deployed (FR-CLM-06).` }
    if(old){ rec._key=old._key; const removed=(old['Operational Territories']||[]).filter(p=>!terr.includes(p)); if(removed.length){ const used=[...live('branches').filter(b=>b.Client===old._id&&removed.includes(provinceOf(b['Branch City']))).map(b=>'branch '+b['Branch Name']),...live('rates').filter(r=>live('contracts').some(c=>c._id===r.Contract&&c.Client===old._id)&&removed.includes(r.Province)).map(r=>'rate '+r['Rate Name'])]; if(used.length) return `Removing ${removed.join(', ')} is refused; still used by: ${used.join(', ')} (FR-CLM-15).` } }
    return null },
  post(rec,isNew,u){ const s=get()
    if(isNew){ rec._key=newKey(s); rec._enrolledBy=u.email; openAssoc(s,{client:rec._id,user:rec.Supervisor,kind:'Supervisor',sync:false}); openAssoc(s,{client:rec._id,user:rec.Manager,kind:'Manager'})
      if(rec['Contract Start']&&rec['Contract End']){ const cid='CN-'+Date.now().toString(36); s.data.contracts.unshift({_id:cid,Client:rec._id,'Contract Name':rec['Client Name']+' contract','Contract Type':'Annual','Contract Start':rec['Contract Start'],'Contract End':rec['Contract End'],_office:rec._office,_status:'Active',_created:today(),_by:u.id,_fromClientForm:true})
        if(rec['Rate Start']&&rec['Rate End']&&rec['Day Rate']&&rec['Night Rate']) s.data.rates.unshift({_id:'R-'+Date.now().toString(36),Contract:cid,'Rate Name':'Default rate','Guard Type':'Guard','Rate Start Date':rec['Rate Start'],'Rate Expiry Date':rec['Rate End'],'Day Rate':Number(rec['Day Rate']),'Night Rate':Number(rec['Night Rate']),Province:'All provinces',City:'All cities',_office:rec._office,_status:'Active',_created:today(),_by:u.id}) }
      if(rec.Branchless){ const cap={}; const map={'Day Guard':'Guard Day','Night Guard':'Guard Night','Day Supervisor':'Supervisor Day','Night Supervisor':'Supervisor Night'}; Object.entries(map).forEach(([k,v])=>{ if(rec[k]!==''&&rec[k]!=null) cap[v]=Number(rec[k]) }); if(rec.CPO!==''&&rec.CPO!=null){ cap['CPO Day']=Number(rec.CPO) }
        const bid='B-'+Date.now().toString(36); s.data.branches.unshift({_id:bid,Client:rec._id,'Branch Name':rec['Client Name']+' (default location)','Branch Code':'DEF-'+rnd(4),'Branch City':rec.City,'Regional Office':rec._office,Latitude:rec.Latitude,Longitude:rec.Longitude,'Locker Branch':false,cap,_default:true,_key:newKey(s),_office:rec._office,_status:'Active',_created:today(),_by:u.id}) } } },
  del(m,r){ if(live('branches').some(b=>b.Client===r._id&&!b._default)) return 'Client has branches; deactivate it instead (FR-CLM-17).'; if(live('contracts').some(b=>b.Client===r._id)) return 'Client has contracts; deactivate it instead (FR-CLM-17).'; if(live('deployments').some(d=>d.Client===r._id)) return 'Client has deployments; deactivate it instead (FR-CLM-17).'; if(live('m_1:12').some(d=>d.Client===r._id)) return 'Client has documents; deactivate it instead (FR-CLM-17).'; return null },
  status(m,r,to){ return statusRefusal('client',r,to) }},
 '1:3':{
  save(m,rec,old){
    const cl=byId('clients',rec.Client); if(!cl) return 'Choose a client.'
    if(cl._status!=='Active') return 'Branches can only be created for an active client.'
    if(!(cl['Operational Territories']||[]).length) return 'The client has no operational territories yet (FR-BRN-03).'
    if(!(cl['Operational Territories']||[]).includes(provinceOf(rec['Branch City']))) return `City '${rec['Branch City']}' is outside the client's operational territories (FR-BRN-03).`
    const dup=live('branches').find(b=>b._id!==rec._id&&b.Client===rec.Client&&norm(b['Branch Name'])===norm(rec['Branch Name'])); if(dup) return 'Branch name already exists for this client (FR-BRN-05).'
    if(rec['Branch Code']){ const dc=live('branches').find(b=>b._id!==rec._id&&b.Client===rec.Client&&norm(b['Branch Code'])===norm(rec['Branch Code'])); if(dc) return 'Branch code already exists for this client (FR-BRN-05).' }
    const g=geoError(rec.Latitude,rec.Longitude); if(g) return g+' (FR-BRN-06)'
    const o=get().offices.find(x=>x.name===rec['Regional Office']); if(!o||!o.active) return 'Regional Office must be an active office (FR-BRN-07).'; if(!inScope(rec['Regional Office'])) return 'The regional office is outside your scope (FR-BRN-07).'
    if(!rec['Branch Supervisor']||!rec['Branch Manager']) return 'Branch Supervisor and Branch Manager are mandatory (FR-BRN-08).'
    const eS=eligibleErr(rec['Branch Supervisor'],'Supervisor',rec['Regional Office']); if(eS) return eS; const eM=eligibleErr(rec['Branch Manager'],'Manager',rec['Regional Office']); if(eM) return eM
    if(rec['Contact CNIC']&&!CNIC_RE.test(rec['Contact CNIC'])) return 'Contact CNIC must be ##### - ####### - #.'
    if(rec['Contact Phone']&&!PHONE_RE.test(rec['Contact Phone'])) return 'Contact phone format is invalid.'
    for(const k of ['Branch Manager Email','Ops Manager Email']) if(rec[k]&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rec[k])) return k+' is not a valid email.'
    if(!old||old['Branch City']!==rec['Branch City']||!old){ const date=rec['Enrollment Date']||today(); const cv=coverage(rec.Client,rec['Branch City'],null,date); if(!cv.ok) return 'No current contract rate covers this city on the enrollment date: '+cv.why+' (FR-BRN-04)' }
    if(old) rec._key=old._key
    return null },
  post(rec,isNew,u,old){ const s=get()
    if(isNew){ rec._key=newKey(s); rec._enrolledBy=u.email; openAssoc(s,{client:rec.Client,branch:rec._id,user:rec['Branch Supervisor'],kind:'Supervisor',sync:false}); openAssoc(s,{client:rec.Client,branch:rec._id,user:rec['Branch Manager'],kind:'Manager'}) }
    else { const keys=['Branch Name','Branch Code','Branch City','Regional Office','Latitude','Longitude','Locker Branch','Contact Person','Contact Phone']; rec._fieldHist=rec._fieldHist||[]; keys.forEach(k=>{ if(old&&String(old[k]??'')!==String(rec[k]??'')) rec._fieldHist.push({field:k,old:old[k],new:rec[k],by:u.email,at:new Date().toISOString()}) })
      if(old&&String(old['Branch Supervisor'])!==String(rec['Branch Supervisor'])) openAssoc(s,{client:rec.Client,branch:rec._id,user:rec['Branch Supervisor'],kind:'Supervisor'}); if(old&&String(old['Branch Manager'])!==String(rec['Branch Manager'])) openAssoc(s,{client:rec.Client,branch:rec._id,user:rec['Branch Manager'],kind:'Manager'}) } },
  del(m,r){ if(live('deployments').some(d=>d.Branch===r._id)||rows('deployments').some(d=>d.Branch===r._id)) return 'A guard has been deployed to this branch; deactivate it instead (FR-BRN-14).'; if((get().data['m_1:4']||[]).some(x=>x.Branch===r._id)) return 'Capacity history needs this branch; deactivate it instead (FR-BRN-14).'; return null },
  status(m,r,to){ return statusRefusal('branch',r,to) }},
 '1:4':{
  save(m,rec){ if(!rec.Branch||!byId('branches',rec.Branch)) return 'Choose a branch.'; const sum=CAP_KEYS.reduce((a,k)=>a+(rec['Limit '+k]===''||rec['Limit '+k]==null?0:Number(rec['Limit '+k])),0); const ov=rec['Overall Guard Capacity']; if(ov!==''&&ov!=null&&sum>Number(ov)) return `The role limits add up to ${sum}, above the Overall Guard Capacity ${ov} (FR-CAP-04).`
    for(const k of CAP_KEYS){ const v=rec['Limit '+k]; if(v!==''&&v!=null&&(!Number.isInteger(Number(v))||Number(v)<0)) return k+' must be a whole number, minimum 0 (FR-CAP-01).' } return null },
  after(rec){ const b=byId('branches',rec.Branch); if(!b) return; const before={...(b.cap||{})}; rec._prev=before; rec._at=new Date().toISOString(); b.cap=b.cap||{}; const warns=[]
    CAP_KEYS.forEach(k=>{ const v=rec['Limit '+k]; if(v===''||v==null) delete b.cap[k]; else { b.cap[k]=Number(v); const [role,shift]=[k.replace(/ (Day|Night)$/,''),k.split(' ').pop()]; const cnt=live('deployments').filter(d=>d.Branch===b._id&&d._status==='Open'&&(({'CCTV Operator':'CCTV'})[d['Deployed As']]||d['Deployed As'])===role&&d.Shift===shift).length; if(cnt>Number(v)) warns.push(`${k}: ${cnt} deployed, new limit ${v}`) } })
    rec._warnings=warns; rec._applied=true; audit('update','Branch capacity '+(b['Branch Name']||b._id),before,b.cap) }},
 '1:6':{
  save(m,rec,old){ if(!String(rec['Contract Name']||'').trim()) return 'Contract Name is mandatory (FR-CON-02).'; if(rec['Contract End']<rec['Contract Start']) return 'Contract start must not be later than expiry (FR-CON-03).'
    const types=live('contractTypes').map(t=>t.Name); if(types.length&&!types.includes(rec['Contract Type'])) return 'Contract Type must come from the maintained master list (FR-CON-04).'
    const ov=live('contracts').find(c=>c._id!==rec._id&&c.Client===rec.Client&&c['Contract Type']===rec['Contract Type']&&c['Contract Start']<=rec['Contract End']&&rec['Contract Start']<=c['Contract End']); if(ov) return `Contracts of the same type for this client may not overlap; ${ov['Contract Name']||ov._id} already covers part of this window (FR-CON-05).`
    if(old){ const out=live('rates').filter(r=>r.Contract===old._id&&(r['Rate Start Date']<rec['Contract Start']||(r['Rate Expiry Date']&&r['Rate Expiry Date']>rec['Contract End']))); if(out.length) return 'These rates would fall outside the new window: '+out.map(r=>r['Rate Name']).join(', ')+' (FR-CON-06).' }
    return null }},
 '1:7':{
  save(m,rec,old){
    const ct=byId('contracts',rec.Contract); if(!ct) return 'Choose a contract.'
    for(const k of ['Rate Name','Rate Start Date','Rate Expiry Date','Province','City']) if(!String(rec[k]||'').trim()) return k+' is mandatory (FR-RAT-02).'
    if(rec['Rate Expiry Date']<rec['Rate Start Date']) return 'Rate start must not be after rate expiry (FR-RAT-04).'
    if(rec['Rate Start Date']<ct['Contract Start']) return 'Rate start cannot be before the contract start (FR-RAT-04).'
    if(rec['Rate Expiry Date']>ct['Contract End']) return 'Rate expiry cannot exceed the contract expiry (FR-RAT-04).'
    const cl=byId('clients',ct.Client); const terr=cl?.['Operational Territories']||[]
    if(rec.Province!=='All provinces'&&!terr.includes(rec.Province)) return `Province ${rec.Province} is outside the client's operational territories (FR-RAT-03).`
    if(rec.Province==='All provinces'&&terr.length<1) return 'The client has no operational territories.'
    if(rec.City!=='All cities'){ if(!terr.includes(provinceOf(rec.City))) return `City ${rec.City} is outside the client's operational territories (FR-RAT-03).`; if(rec.Province!=='All provinces'&&provinceOf(rec.City)!==rec.Province) return `City ${rec.City} does not belong to ${rec.Province} (FR-RAT-03).` }
    const amt=(v)=>/^\d+(\.\d{1,2})?$/.test(String(v)); const cat=rec['Rate by Guard Category']
    if(cat){ const gt=parseList(rec['Guard Type Rates']); if(!gt.length) return 'Rate by guard category needs a rate for every selected guard type (FR-RAT-07).'; for(const x of gt){ const [g,v]=x.split('='); if(!g||!amt(v)||Number(v)<=0) return `Guard type rate '${x}' needs an amount greater than zero (FR-RAT-07).` } }
    else { if(!(Number(rec['Day Rate'])>0)||!(Number(rec['Night Rate'])>0)) return 'Day and night rate must be greater than zero (FR-RAT-11).'; if(!amt(rec['Day Rate'])||!amt(rec['Night Rate'])) return 'Amounts allow 2 decimal places (FR-RAT-11).' }
    for(const k of ['Weapon Rate','Extra Hours Rate']) if(rec[k]!==''&&rec[k]!=null&&(!amt(rec[k])||Number(rec[k])<0)) return k+' must be a non-negative amount with 2 decimals (FR-RAT-11).'
    const over=live('rates').find(r=>r._id!==rec._id&&r._status==='Active'&&r.Contract===rec.Contract&&r['Guard Type']===rec['Guard Type']&&(r['Ex-service Category']||'')===(rec['Ex-service Category']||'')&&(r.Province===rec.Province||r.Province==='All provinces'||rec.Province==='All provinces')&&(r.City===rec.City||r.City==='All cities'||rec.City==='All cities')&&r['Rate Start Date']<=rec['Rate Expiry Date']&&rec['Rate Start Date']<=(r['Rate Expiry Date']||'9999-12-31'))
    if(rec['Overtime Type']==='Monthly'&&rec['Overtime Rate']!==''&&rec['Overtime Rate']!=null&&Number(rec['Overtime Rate'])!==Number(old?.['Overtime Rate']??NaN)) return 'Monthly overtime is derived from base salary and cannot be typed in (FR-DRT-04).'
    if(old&&(Number(old['Day Rate'])!==Number(rec['Day Rate'])||Number(old['Night Rate'])!==Number(rec['Night Rate']))&&rateUsed(old,ct)) return 'This rate has already been used, so its amounts cannot be edited. Create a new version: add a rate with the new amounts and set it as current (FR-RAT-06).'
    if(over&&!rec._supersede) return `An active rate (${over['Rate Name']}) already covers part of this period for the same scope (FR-RAT-05).`
    return null },
  post(rec,isNew,u){ const s=get(); if(!isNew) return; if(!rec._supersede) return
    s.data.rates.filter(r=>r._id!==rec._id&&r._status==='Active'&&r.Contract===rec.Contract&&r['Guard Type']===rec['Guard Type']&&(r.Province===rec.Province||r.Province==='All provinces'||rec.Province==='All provinces')&&(r.City===rec.City||r.City==='All cities'||rec.City==='All cities')&&r['Rate Start Date']<=rec['Rate Expiry Date']&&(!r['Rate Expiry Date']||r['Rate Expiry Date']>=rec['Rate Start Date'])).forEach(r=>{ r['Rate Expiry Date']=addDays(rec['Rate Start Date'],-1); r._superseded=rec._id; audit('update','Rate '+r._id,null,{endedBy:rec._id}) }) }},
 '1:9':{
  save(m,rec,old){ const start=rec['Start Date'],end=rec['End Date']; if(end<start) return 'End Date must not be before Start Date (FR-INS-03).'
    if(inForce(rec)){ const dup=live('m_1:9').find(p=>p._id!==rec._id&&p.Client===rec.Client&&p['Regional Office']===rec['Regional Office']&&inForce(p)); if(dup) return 'A client may have only one policy in force per regional office (FR-INS-04).' }
    if(old&&(String(rec.Status)!==String(old.Status)||rec['End Date']!==old['End Date'])&&(rec.Status!=='Active'||rec['End Date']<today())&&(insuredDeployed(old._id)||live('deployments').some(d=>d.Client===rec.Client&&d._status==='Open'&&byId('guards',d.Guard)?.['Health ID']))) return 'The policy cannot be switched off or end-dated while a guard holding a health identifier has an open deployment (FR-INS-06).'
    return null }},
 '1:10':{
  save(m,rec){ if(!byId('branches',rec.Branch)) return 'Choose a branch.'; if(!String(rec['Demand Note']||rec.Note||'').trim()) return 'The demand note is mandatory (FR-EGD-06).'; return null }},
}
export const inForce=(p,d=today())=>(p.Status==='Active'||p.Status===true||p.Status==='On')&&p['Start Date']<=d&&d<=p['End Date']
export const policyInForce=(client,office)=>live('m_1:9').find(p=>p.Client===client&&(!office||p['Regional Office']===office)&&inForce(p))||null

// ---------- lifecycle: status with effective dates, blacklist (Module 11) ----------
function statusRefusal(kind,r,to){
  if(to==='Active') return null
  if(kind==='client'){ const by={}; live('deployments').filter(d=>d.Client===r._id&&d._status==='Open').forEach(d=>{ const b=byId('branches',d.Branch); const n=b?.['Branch Name']||d.Branch; by[n]=(by[n]||0)+1 }); const t=Object.values(by).reduce((a,b)=>a+b,0); if(t) return `Revoke all guards first: ${t} deployed — ${Object.entries(by).map(([k,v])=>k+' '+v).join(', ')}.` }
  else { const n=live('deployments').filter(d=>d.Branch===r._id&&d._status==='Open').length; if(n) return `Revoke all guards first: ${n} deployed at this branch.` }
  return null
}
export const estateHooks=[]
export function setEstateStatus(kind,id,to,{date=today(),reason=''}={}){
  const d=need('updateClientStatus'); if(d) return d; const r=byId(kind==='client'?'clients':'branches',id); if(!r) return R(false,{error:'Record not found.'})
  if(!['Active','Inactive'].includes(to)) return R(false,{error:'Status is Active or Inactive.'}); if(r._status===to) return R(false,{error:'The record already has this status.'})
  if(!date) return R(false,{error:'An effective date is mandatory.'}); if(date>today()) return R(false,{error:'The effective date cannot be in the future.'}); if(dayDiff(date,today())>setting('backdateDays')) return R(false,{error:`The effective date may be backdated by at most ${setting('backdateDays')} days.`})
  const e=statusRefusal(kind,r,to); if(e) return R(false,{error:e})
  mutate(()=>{ const b=r._status; r._status=to; (r._statusHist=r._statusHist||[]).push({from:b,to,date,by:me().email,at:new Date().toISOString(),reason}); audit('status',(kind==='client'?'Client ':'Branch ')+(r['Client Name']||r['Branch Name']),{status:b},{status:to,date,reason}); estateHooks.forEach(h=>h(kind,id,to)) }); return R(true)
}
export function estateAt(date){ const st=(r)=>{ const h=(r._statusHist||[]).filter(x=>x.date<=date).sort((a,b)=>a.date.localeCompare(b.date)||a.at.localeCompare(b.at)); return h.length?h[h.length-1].to:(r._created<=date?'Active':'Not yet created') }; return {clients:live('clients').map(c=>[c._id,st(c)]),branches:live('branches').map(b=>[b._id,st(b)])} }
export function blacklistAdd(email,reason){ const d=need('manageClientBlacklist'); if(d) return d; const e=String(email||'').trim(); if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return R(false,{error:'Enter a valid email.'}); if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'})
  const list=get().data.blacklist||[]; if(list.some(x=>norm(typeof x==='string'?x:x.email)===norm(e))) return R(false,{error:'The email is already on the blacklist.'})
  mutate(s=>{ s.data.blacklist=(s.data.blacklist||[]).map(x=>typeof x==='string'?{email:x,reason:'Seeded',by:'System',at:'2026-09-25'}:x); s.data.blacklist.push({email:e,reason,by:me().email,at:new Date().toISOString()}); audit('create','Blacklist '+e,null,{reason}) }); return R(true) }
export function blacklistRemove(email){ const d=need('manageClientBlacklist'); if(d) return d; mutate(s=>{ s.data.blacklist=(s.data.blacklist||[]).filter(x=>norm(typeof x==='string'?x:x.email)!==norm(email)); audit('delete','Blacklist '+email,{email},null) }); return R(true) }

// ---------- masters (Module 8, Module 2) ----------
export const MASTERS={ provinces:{label:'Provinces',key:'Province Name',perm:'manageMasterData'}, cities:{label:'Cities',key:'City Name',perm:'manageMasterData'}, guardTypes:{label:'Guard types',key:'Guard Type Name',perm:'manageMasterData'}, exServiceCats:{label:'Ex-service categories',key:'Name',perm:'manageMasterData'}, contractTypes:{label:'Contract types',key:'Name',perm:'manageMasterData'}, equipmentTypes:{label:'Vehicle / equipment types',key:'Name',perm:'manageMasterData'}, docTypes:{label:'Client document types',key:'Name',perm:'manageMasterData'}, locations:{label:'Locations',key:'Location Name',perm:'addClientType'}, clientTypes:{label:'Client types',key:'Name',perm:'addClientType'}, taxRates:{label:'Tax rates',key:'Tax Name',perm:'manageMasterData'}, invoiceHeaders:{label:'Invoice headers',key:'Office',perm:'manageMasterData'}, defaultPricing:{label:'Default pricing',key:'Client Type',perm:'manageMasterData'} }
const usedBy=(kind,rec)=>{ const n=rec[MASTERS[kind].key]
  if(kind==='guardTypes') return live('rates').filter(r=>r['Guard Type']===n).length
  if(kind==='provinces') return live('cities').filter(c=>c.Province===n).length+live('clients').filter(c=>(c['Operational Territories']||[]).includes(n)).length
  if(kind==='cities') return live('branches').filter(b=>b['Branch City']===n).length+live('clients').filter(c=>c.City===n).length+live('rates').filter(r=>r.City===n).length
  if(kind==='contractTypes') return live('contracts').filter(c=>c['Contract Type']===n).length
  if(kind==='docTypes') return live('m_1:12').filter(c=>c['Document Type']===n).length
  if(kind==='clientTypes') return live('clients').filter(c=>c['Client Type']===n).length+live('defaultPricing').filter(p=>p['Client Type']===n).length
  if(kind==='exServiceCats') return live('rates').filter(r=>r['Ex-service Category']===n).length
  return 0 }
// Records hold master values by name, so a rename is carried to every record that shows it (FR-CTL-03).
const REFS={clientTypes:[['clients','Client Type'],['defaultPricing','Client Type']],guardTypes:[['rates','Guard Type'],['defaultPricing','Guard Type']],provinces:[['cities','Province'],['clients','Operational Territories'],['rates','Province']],cities:[['branches','Branch City'],['clients','City'],['rates','City']],contractTypes:[['contracts','Contract Type']],docTypes:[['m_1:12','Document Type']],exServiceCats:[['rates','Ex-service Category']]}
const renameRefs=(s,kind,from,to)=>{ if(!from||from===to) return; (REFS[kind]||[]).forEach(([key,f])=>(s.data[key]||[]).forEach(r=>{ if(r[f]===from) r[f]=to; else if(Array.isArray(r[f])) r[f]=r[f].map(v=>v===from?to:v) })) }
export const masterRows=(kind)=>rows(kind)
export function masterSave(kind,rec){
  const M=MASTERS[kind]; if(!M) return R(false,{error:'Unknown master.'}); const d=need(M.perm); if(d) return d
  const name=String(rec[M.key]??'').trim(); if(!name) return R(false,{error:`${M.key} is mandatory.`})
  const e={}; rec={...rec,[M.key]:name}
  if(kind==='cities'){ if(!live('provinces').some(p=>p['Province Name']===rec.Province)) return R(false,{error:'A city belongs to exactly one province.'}); const dup=rows('cities').find(c=>c._id!==rec._id&&norm(c['City Name'])===norm(name)&&c.Province===rec.Province); if(dup) return R(false,{error:'The city already exists in this province.'})
    if(rec._id){ const old=byId('cities',rec._id); if(old.Province!==rec.Province&&usedBy('cities',old)) return R(false,{error:'The city is used by a client territory, branch or rate and cannot move to another province.'}) } }
  else if(kind==='taxRates'){ const p=Number(rec['Tax Percentage']); if(rec['Tax Percentage']===''||isNaN(p)||p<0||p>100||!/^\d+(\.\d{1,2})?$/.test(String(rec['Tax Percentage']))) return R(false,{error:'Tax Percentage is 0 to 100 with up to 2 decimals.'}); if(!rec['Effective From']) return R(false,{error:'Each tax rate is effective-dated.'}) }
  else if(kind==='defaultPricing'){ if(!rec['Guard Type']) return R(false,{error:'Guard Type is mandatory.'}); if(rec.Day!==''&&rec.Day!=null&&!(Number(rec.Day)>=0)) return R(false,{error:'Amounts cannot be negative.'}) }
  else { const dup=rows(kind).find(r=>r._id!==rec._id&&norm(r[M.key])===norm(name)); if(dup) return R(false,{error:`${M.key} must be unique.`}) }
  mutate(s=>{ s.data[kind]=s.data[kind]||[]; if(rec._id){ const o=s.data[kind].find(x=>x._id===rec._id); const b={...o}; renameRefs(s,kind,b[MASTERS[kind].key],rec[MASTERS[kind].key]); Object.assign(o,rec); audit('update',MASTERS[kind].label+' '+o._id,b,o) } else { const n={...rec,_id:kind+'-'+Date.now().toString(36)+Math.floor(Math.random()*99),_status:'Active',_created:today()}; s.data[kind].push(n); audit('create',MASTERS[kind].label+' '+n._id,null,n) } }); return R(true) }
export function masterDelete(kind,id){ const M=MASTERS[kind]; const d=need(M.perm); if(d) return d; const r=byId(kind,id); if(!r) return R(false,{error:'Not found.'}); const n=usedBy(kind,r); if(n) return R(false,{error:`In use by ${n} record(s); it cannot be deleted. Deactivate it instead.`,uses:n}); mutate(s=>{ s.data[kind]=s.data[kind].filter(x=>x._id!==id); audit('delete',M.label+' '+id,r,null) }); return R(true) }
export function masterActive(kind,id,active){ const d=need(MASTERS[kind].perm); if(d) return d; mutate(()=>{ const r=byId(kind,id); const b=r._status; r._status=active?'Active':'Inactive'; audit('status',MASTERS[kind].label+' '+id,{status:b},{status:r._status}) }); const used=!active&&kind==='clientTypes'?live('defaultPricing').filter(p=>p['Client Type']===byId(kind,id).Name).length:0; return R(true,used?{warnings:[`This type is used by ${used} default pricing row(s); they are kept.`]}:{}) }
export const masterOptions=(kind)=>live(kind).filter(r=>r._status!=='Inactive').map(r=>r[MASTERS[kind].key])
export const taxAt=(date=today())=>live('taxRates').filter(t=>t['Effective From']<=date).sort((a,b)=>b['Effective From'].localeCompare(a['Effective From']))[0]||null

// ---------- extra guard demands (Module 10) ----------
export function raiseDemand({branch,note,from,to='',role='',shift='',qty=1}){ const d=need('manageExtraGuardDemands'); if(d) return d; if(!byId('branches',branch)) return R(false,{error:'Choose a branch.'}); if(!String(note||'').trim()) return R(false,{error:'The demand note is mandatory.'}); if(to&&to<from) return R(false,{error:'To cannot be before From.'})
  let rec; mutate(s=>{ rec={_id:'DM'+Date.now().toString(36),Branch:branch,Note:note,'Demand Note':note,From:from,To:to,Role:role,Shift:shift,Quantity:qty,Removed:false,_office:byId('branches',branch)._office,_status:'Active',_created:today(),_by:me().id}; s.data.demands.unshift(rec); audit('create','Demand '+rec._id,null,rec) }); return R(true,{rec}) }
export function amendDemand(id,patch){ const d=need('manageExtraGuardDemands'); if(d) return d; const r=byId('demands',id); if(!r||r.Removed) return R(false,{error:'Only an open demand can be amended.'}); mutate(()=>{ const b={...r}; Object.assign(r,patch); audit('update','Demand '+id,b,r) }); return R(true) }
export function withdrawDemand(id){ const d=need('manageExtraGuardDemands'); if(d) return d; const r=byId('demands',id); if(!r||r.Removed) return R(false,{error:'Only an open demand can be withdrawn.'}); mutate(()=>{ const b={...r}; r.Removed=true; r['Removed On']=today(); audit('delete','Demand '+id,b,{Removed:true,'Removed On':r['Removed On']}) }); return R(true) }
export function extraGuardCsv(branch){ const ds=live('deployments').filter(d=>d.Branch===branch&&d['Extra Guard']); const dm=live('demands').filter(x=>x.Branch===branch)
  const head='Guard,Deployment Date,Revoke Date,Demand Note,Requested By'; const body=ds.map(d=>[byId('guards',d.Guard)?.['Full Name']||d.Guard,d['Deployment Date'],d['End Date']||d['Revoke Date']||'',(dm[0]?.Note||''),get().users.find(u=>u.id===dm[0]?._by)?.email||''].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')); return [head,...body].join('\n') }

// ---------- client documents (Module 12) ----------
const OK_TYPES=['application/pdf','image/jpeg','image/png']
export function uploadDocs(client,type,files,{expiry=''}={}){
  const d=need('createClientDocument'); if(d) return d; const c=byId('clients',client); if(!c) return R(false,{error:'Client is mandatory.'}); if(!type) return R(false,{error:'Document Type is mandatory.'}); if(!files?.length) return R(false,{error:'Choose at least one file.'})
  if(!inScope(c._office)) return R(false,{error:'The client is outside your regional scope.'})
  const ok=[],failed=[]; files.forEach(f=>{ if(!OK_TYPES.includes(f.type)) failed.push({name:f.name,reason:'Only PDF, JPG or PNG are accepted.'}); else if(f.sizeKB>setting('maxFileMB')*1024) failed.push({name:f.name,reason:`The file is over ${setting('maxFileMB')} MB.`}); else ok.push(f) })
  mutate(s=>{ s.data['m_1:12']=s.data['m_1:12']||[]; ok.forEach(f=>{ const rec={_id:'DOC'+Date.now().toString(36)+Math.floor(Math.random()*999),Client:client,'Document Type':type,File:f.name,'Expiry date':expiry||'',_files:[{name:f.name,type:f.type,sizeKB:f.sizeKB,at:new Date().toISOString(),by:me().email}],_office:c._office,_status:'Active',_created:today(),_by:me().id}; s.data['m_1:12'].unshift(rec); audit('create','Client document '+rec._id,null,{client,type,file:f.name,by:me().email}) }) }); return R(true,{uploaded:ok.length,failed}) }
export function downloadDoc(id){ const d=need('downloadClientDocument'); if(d) return d; const r=byId('m_1:12',id); if(!r||r._deleted) return R(false,{error:'Document not found.'}); if(!inScope(r._office)) return R(false,{error:'Outside your regional scope.'}); mutate(()=>audit('download','Client document '+id,null,{by:me().email})); const file=r._files?.[r._files.length-1]; return file?R(true,{file}):R(false,{error:'No file is attached to this document.'}) }
export function downloadAllDocs(client,capMB=50){ const d=need('downloadClientDocument'); if(d) return d; const c=byId('clients',client); if(!c||!inScope(c._office)) return R(false,{error:'Outside your regional scope.'}); const ds=live('m_1:12').filter(x=>x.Client===client); const kb=ds.reduce((a,x)=>a+(x._files?.[x._files.length-1]?.sizeKB||0),0); if(kb>capMB*1024) return R(false,{error:`The archive would be over the ${capMB} MB cap.`}); mutate(()=>audit('download','Client documents '+client,null,{count:ds.length})); return R(true,{count:ds.length,sizeKB:kb}) }
export function replaceDoc(id,file,newType){ const d=need('updateClientDocument'); if(d) return d; const r=byId('m_1:12',id); if(!r||r._deleted) return R(false,{error:'Document not found.'}); if(file&&!OK_TYPES.includes(file.type)) return R(false,{error:'Only PDF, JPG or PNG are accepted.'}); if(file&&file.sizeKB>setting('maxFileMB')*1024) return R(false,{error:'The file is too large.'})
  mutate(()=>{ const b={type:r['Document Type'],files:r._files.length}; if(file){ r._files.push({name:file.name,type:file.type,sizeKB:file.sizeKB,at:new Date().toISOString(),by:me().email}); r.File=file.name } if(newType) r['Document Type']=newType; audit('update','Client document '+id,b,{type:r['Document Type'],files:r._files.length}) }); return R(true) }
export function deleteDoc(id){ const d=need('deleteClientDocument'); if(d) return d; const r=byId('m_1:12',id); if(!r||r._deleted) return R(false,{error:'Document not found.'}); mutate(()=>{ r._deleted=true; r._deletedAt=new Date().toISOString(); audit('delete','Client document '+id,null,{softDeleted:true,by:me().email}) }); return R(true) }
export const docsExpiring=(client)=>live('m_1:12').filter(x=>x.Client===client&&x['Expiry date']&&x['Expiry date']<=addDays(today(),setting('alertLeadDays')))

// ---------- search (FR-CLM-14, FR-BRN-13, FR-CON-09, FR-INS-08) ----------
export function searchClients(f={}){ const st=get(); return live('clients').filter(c=>inScope(c._office)).filter(c=>(!f.q||(c['Client Name']+c['Client Email']).toLowerCase().includes(f.q.toLowerCase()))&&(!f.type||c['Client Type']===f.type)&&(!f.status||c._status===f.status)&&(!f.province||(c['Operational Territories']||[]).includes(f.province))&&(!f.city||c.City===f.city)&&(!f.office||c._office===f.office)&&(!f.supervisor||resolveWho(c._id,null,'Supervisor').user===f.supervisor)) }
export function searchBranches(f={}){ return live('branches').filter(b=>!b._default&&inScope(b._office)).filter(b=>(!f.client||b.Client===f.client)&&(!f.q||(b['Branch Name']+b['Branch Code']).toLowerCase().includes(f.q.toLowerCase()))&&(!f.city||b['Branch City']===f.city)&&(!f.office||b['Regional Office']===f.office)&&(!f.supervisor||resolveWho(b.Client,b._id,'Supervisor').user===f.supervisor)&&(!f.manager||resolveWho(b.Client,b._id,'Manager').user===f.manager)&&(!f.status||b._status===f.status)) }
export function searchContracts(f={}){ return live('contracts').filter(c=>{ const cl=byId('clients',c.Client); return cl&&inScope(cl._office) }).filter(c=>(!f.client||c.Client===f.client)&&(!f.q||String(c['Contract Name']||'').toLowerCase().includes(f.q.toLowerCase()))&&(!f.type||c['Contract Type']===f.type)&&(!f.status||c._status===f.status)&&(!f.expiringBy||c['Contract End']<=f.expiringBy)) }
export function searchPolicies(f={}){ return live('m_1:9').filter(p=>inScope(p._office)&&inScope(p['Regional Office'])).filter(p=>(!f.client||p.Client===f.client)&&(!f.office||p['Regional Office']===f.office)&&(!f.status||p.Status===f.status)&&(!f.expiringBy||p['End Date']<=f.expiringBy)) }

// ---------- location readiness (FR-GAT-06) ----------
export function branchReadiness(branchId,date=today()){ const b=byId('branches',branchId); if(!b) return []; const cl=byId('clients',b.Client); const cv=coverage(b.Client,b['Branch City'],null,date)
  const sup=resolveWho(b.Client,b._id,'Supervisor'),mgr=resolveWho(b.Client,b._id,'Manager'); const pol=policyInForce(b.Client,b['Regional Office']); const hasCap=Object.values(b.cap||{}).some(v=>v!=null)
  return [['Client active',cl?._status==='Active'],['Branch active',b._status==='Active'],['Contract in force',cv.ok||!/contract/.test(cv.why)],['Rate covers the city',cv.ok],['Supervisor resolves',!!sup.user],['Manager resolves',!!mgr.user],['Capacity set',hasCap],['Insurance policy in force',!!pol]].map(([label,ok])=>({label,ok})) }

// ---------- capacity history (FR-CAP-05) and rate visibility (FR-RAT-01) ----------
export function capAt(branchId,date=new Date().toISOString()){ const h=rows('m_1:4').filter(r=>r.Branch===branchId&&r._at).sort((a,b)=>a._at.localeCompare(b._at)); const upto=h.filter(r=>r._at<=date); if(!upto.length) return h.length?(h[0]._prev||{}):(byId('branches',branchId)?.cap||{}); const last=upto[upto.length-1]; const o={}; CAP_KEYS.forEach(k=>{ if(last['Limit '+k]!==''&&last['Limit '+k]!=null) o[k]=Number(last['Limit '+k]) }); return o }
export const canSeeRates=(u=me())=>!!u&&(u.superuser||can('viewContractRates',u))
export const RATE_FIELDS=['Day Rate','Night Rate','Weapon Rate','Extra Hours Rate','Overtime Rate','Post Allowance','Guard Type Rates']
