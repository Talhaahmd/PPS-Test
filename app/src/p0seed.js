import { p8Seed } from './p8.js'
import { p7Seed } from './p7.js'
import { p6Seed } from './p6.js'
import { p5Seed } from './p5.js'
import { p4Seed } from './p4.js'
import { p3Seed } from './p3.js'
import { p2eSeed } from './p2e.js'
import { p2fSeed } from './p2f.js'
import { p2cSeed } from './p2c.js'
import { p2dSeed } from './p2d.js'
import { p2bSeed } from './p2b.js'
// Phase 0 seed additions: hashed passwords, regions and offices, associations, sessions, reset queue.
import { setPw } from './hash.js'
export const REGIONS=['Punjab','Sindh','Khyber Pakhtunkhwa','Balochistan','Islamabad Capital Territory']
const OFFICE_DEFS=[['Lahore','Punjab','L',31.5497,74.3436],['Multan','Punjab','M',30.1575,71.5249],['Islamabad','Islamabad Capital Territory','I',33.6844,73.0479],['Karachi','Sindh','K',24.8607,67.0011],['Peshawar','Khyber Pakhtunkhwa','P',34.0151,71.5249],['Quetta','Balochistan','Q',30.1798,66.975]]
export function p0Seed(st,passwords){
  st.regions=REGIONS.map((n,i)=>({id:'R'+(i+1),name:n,active:true}))
  st.offices=OFFICE_DEFS.map(([n,r,c,la,lo],i)=>({id:'O'+(i+1),region:r,name:n,code:c,fax:'',lat:la,lon:lo,address:n+' regional office',contacts:[{name:'Front desk',number:'+92-300-100'+(1000+i),ext:'10'+i}],active:true,nextGuardNo:1001,codeLocked:false}))
  st.sessions=[]; st.deactLog=[]; st.mgrSup=[]; st.assoc=[]; st.assocSeq=0
  const officeRegion=Object.fromEntries(OFFICE_DEFS.map(d=>[d[0],d[1]]))
  st.users.forEach((u,i)=>{ setPw(u,passwords[u.email]); u.region=officeRegion[u.office]||'Punjab'; u.contact='+92-300-'+String(1000000+i*7); u.address=u.office+' office'; u.skype=''; u.deleted=false; u.linkedGuard=null; u.statusHistory=[]; u.overrides={grant:[],revoke:[]}; u.queue=u.loginType===1?['Approvals','Reminders']:[]; u.pic=null })
  const uid=(e)=>st.users.find(u=>u.email===e)?.id
  const mg=(m,s)=>st.mgrSup.push({id:'MS'+(st.mgrSup.length+1),manager:uid(m),supervisor:uid(s),start:'2026-09-25',end:null})
  mg('rm.lahore@pps.test','sup.lahore@pps.test'); mg('rm.karachi@pps.test','sup.karachi@pps.test')
  const add=(client,branch,user,kind)=>{ if(!user) return; st.assoc.push({id:'AS'+(++st.assocSeq),client,branch,user,kind,start:'2026-09-25',end:null}) }
  st.data.clients.forEach(c=>{ add(c._id,null,c.Supervisor,'Supervisor'); add(c._id,null,c.Manager,'Manager') })
  st.data.branches.forEach(b=>{ add(b.Client,b._id,b['Branch Supervisor'],'Supervisor'); add(b.Client,b._id,b['Branch Manager'],'Manager') })
  const S=(k,v,min,max,label)=>{ st.settings[k]={value:v,min,max,label} }
  S('passwordMax',64,16,128,'Maximum password length (FR-CFG-02)'); S('lockoutWindowMinutes',15,1,240,'Window in which failed attempts count (FR-AUT-05)')
  S('superuserIdleExempt',0,0,1,'Superusers exempt from the idle timeout (O-09)'); S('ageMin',18,16,70,'Minimum guard age (FR-CFG-04)')
  S('mentalWindowDays',30,1,365,'Mental-health check window in days (FR-CFG-05)'); S('logoMain','',null,null,'Main logo (FR-CFG-06)'); S('logoGuard','',null,null,'Guard logo (FR-CFG-06)')
  st.data.resets=[]
  p1Seed(st); p2bSeed(st); p2cSeed(st); p2dSeed(st); p2eSeed(st); p2fSeed(st); p3Seed(st); p4Seed(st); p5Seed(st); p6Seed(st); p7Seed(st); p8Seed(st)
}
function p1Seed(st){
  const D=st.data; const S=(k,v,min,max,label)=>{ st.settings[k]={value:v,min,max,label} }
  S('keyLength',7,4,16,'Length of client and branch unique keys (FR-CLM-13)'); S('backdateDays',30,0,365,'Status-change backdating limit in days (FR-LCY-04)'); S('alertLeadDays',30,1,365,'Expiry alert lead time in days (FR-CON-08)')
  S('latMin',23.5,-90,90,'Country boundary: minimum latitude'); S('latMax',37.1,-90,90,'Country boundary: maximum latitude'); S('lonMin',60.8,-180,180,'Country boundary: minimum longitude'); S('lonMax',77.9,-180,180,'Country boundary: maximum longitude')
  const mk=(kind,key,names,extra={})=>{ D[kind]=names.map((n,i)=>({_id:kind+'-'+(i+1),[key]:n,_status:'Active',_created:'2026-09-25',...extra})) }
  mk('provinces','Province Name',['Punjab','Sindh','Khyber Pakhtunkhwa','Balochistan','Islamabad Capital Territory'])
  const cityProv={Lahore:'Punjab',Faisalabad:'Punjab',Multan:'Punjab',Rawalpindi:'Punjab',Karachi:'Sindh',Hyderabad:'Sindh',Peshawar:'Khyber Pakhtunkhwa',Quetta:'Balochistan',Islamabad:'Islamabad Capital Territory'}
  D.cities=Object.entries(cityProv).map(([c,p],i)=>({_id:'cities-'+(i+1),'City Name':c,Province:p,_status:'Active',_created:'2026-09-25'}))
  mk('guardTypes','Guard Type Name',['Guard','Supervisor','CPO','SO','ASO','LSO','CCTV Operator','Receptionist'])
  mk('exServiceCats','Name',['Civilian','Army','Navy','Air Force','Other']); mk('contractTypes','Name',['Annual','Six Monthly','Quarterly','Open Ended']); mk('equipmentTypes','Name',['Weapon','Vehicle','Radio','Metal detector'])
  mk('docTypes','Name',['Contract copy','Tax certificate','Site survey','Introducer letter','Other']); mk('locations','Location Name',['Head office','Branch','Warehouse'])
  D.taxRates=[{_id:'tax-1','Tax Name':'Sales tax on services (Punjab)','Tax Percentage':16,'Effective From':'2026-07-01',_status:'Active'},{_id:'tax-2','Tax Name':'Sales tax on services (Sindh)','Tax Percentage':13,'Effective From':'2026-07-01',_status:'Active'}]
  D.invoiceHeaders=st.offices.map((o,i)=>({_id:'hdr-'+(i+1),Office:o.name,Header:'Parwest Security Services — '+o.name+' office',_status:'Active'}))
  D.defaultPricing=[{_id:'dp-1','Client Type':'Bank','Guard Type':'Guard',Equipment:'',Day:1400,Night:1500,_status:'Active'}]
  D.blacklist=(D.blacklist||[]).map(x=>typeof x==='string'?{email:x,reason:'Seeded entry',by:'System',at:'2026-09-25'}:x)
  D.contracts.forEach((c,i)=>{ c['Contract Name']=c['Contract Name']||('Service agreement '+(i+1)) })
  D.rates.forEach(r=>{ if(!r.Province) r.Province='All provinces'; if(!r.City) r.City='All cities'; const ct=D.contracts.find(c=>c._id===r.Contract); if(!r['Rate Expiry Date']&&ct) r['Rate Expiry Date']=ct['Contract End'] })
  D.branches.forEach(b=>{ b['Enrollment Date']=b['Enrollment Date']||b._created; b._key=b._key||('BK'+Math.random().toString(36).slice(2,7).toUpperCase()) })
  D.clients.forEach(c=>{ c._key=c._key||('CK'+Math.random().toString(36).slice(2,7).toUpperCase()); c._enrolledBy=c._enrolledBy||'admin@pps.test' })
  D['m_1:12']=D['m_1:12']||[]
  const seen=new Set(); (D['m_1:9']||[]).forEach(x=>{ const k=x.Client+'|'+x['Regional Office']; x['Start Date']=x['Start Date']||'2026-01-01'; x['End Date']=x['End Date']||'2027-01-01'; if(x['End Date']<x['Start Date']) x['End Date']=x['Start Date']; x['Regional Office']=x['Regional Office']||x.Office; const live=x.Status==='Active'&&x['Start Date']<='2026-12-31'&&x['End Date']>='2026-12-21'; if(live){ if(seen.has(k)) x.Status='Inactive'; else seen.add(k) } })
}
