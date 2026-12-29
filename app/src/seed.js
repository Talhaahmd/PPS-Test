import { p0Seed } from './p0seed.js'
import { FRD, MODS, CORE, OFFICES, CITIES, CITY_OFFICE, DESIGNATIONS, PROVINCES, CAP_KEYS, today } from './core.js'
import { fieldsOf, statusList, hasApproval,noRecords} from './schema.js'

let s=1234567
const rnd=()=>{ s=(s*1664525+1013904223)%4294967296; return s/4294967296 }
const pick=(a)=>a[Math.floor(rnd()*a.length)]
const int=(a,b)=>a+Math.floor(rnd()*(b-a+1))
const FIRST=['Ahmed','Bilal','Imran','Usman','Hamza','Zubair','Tariq','Naveed','Kamran','Faisal','Adnan','Shahid','Waqas','Rashid','Salman','Asif','Irfan','Nadeem','Javed','Farhan','Arif','Zahid','Khalid','Rizwan','Sohail']
const LAST=['Khan','Ali','Hussain','Malik','Butt','Sheikh','Raza','Iqbal','Chaudhry','Mirza','Qureshi','Siddiqui','Baig','Abbasi','Gill']
const person=()=>pick(FIRST)+' '+pick(LAST)
const WORDS=['Review the record','Confirmed with the supervisor','Awaiting documents','Reported by the regional office','Corrected after audit','Verified on site','Handed over to the branch','Closed after follow-up']
const clientNames=['Habib Metro Bank','Allied Telecom','Crescent Textiles','Indus Pharma','National Retail Mart','Karakoram Cement','Lahore Grammar Schools','Pearl Continental Hotels','Meezan Capital','Gulf Logistics','Sunrise Foods','Orient Steel Works']
const clientTypes=['Bank','Telecom','Industrial','Retail','Education','Hospitality','Logistics']

export const PERM_FAMILIES={
 hr:/Guard|Document|Residence|Status|Bank|Training|Refresher|Pledged|Verification|Mental|Requisition|Transfer|Photo|Health|SIM|Readiness|Enrol|Clearance/i,
 payroll:/Salary|Loan|ExtraHours|Holiday|Holidays|Deduction|Unpaid|Clearance|Payroll|Stop|Slip|Defaults|PaymentMethod|SpecialDuty|Special/i,
 billing:/Invoice|Tax|Billing|Payment|Contract|Rate/i,
 store:/Inventory|Store|Weapon|Stock|Vendor|Purchase|Licen|Repair|Serial|Product|Demand|Adjust|Ammunition|Calibre|Receiv|Revoke|Return|Condition|Variant|issue|assignInventory/i,
 support:/Ticket|Notification|Assistant|Mail|Dashboard|Map|Import|Audit/i,
 ops:/Client|Branch|Capacity|Deployment|Attendance|Supervisor|Manager|ExtraGuard|Blacklist|Insurance|Location|Session|Roster|OnJob|Residence/i,
 report:/Report|Search|Statistic|Export|Download|Schedule|viewAll/i
}
function rolePerms(all,kind){
  const view=all.filter(p=>/^(view|download|search|audit)/i.test(p))
  const fam=(r)=>all.filter(p=>r.test(p))
  switch(kind){
    case 'admin': return all
    case 'manager': return [...new Set([...view,...all.filter(p=>/^(approve|assign|updateClientStatus|transfer|schedule|lock|post)/i.test(p)),'viewAllOffices'].filter(p=>p!=='viewAllOffices'||false))]
    case 'supervisor': return [...new Set(all.filter(p=>/Attendance|OnJob|Training|viewGuard|viewDeployment|viewClient|viewBranch|Residence|createTicket|viewTicket|viewNotification|viewDashboard|operationAttendance|manageAttendance|markAttendance|viewGuardDocument|Refresher/i.test(p)&&!/^delete/i.test(p)))]
    case 'hr': return [...new Set([...view.filter(p=>!/Salary|Invoice|Loan/i.test(p)),...fam(PERM_FAMILIES.hr).filter(p=>!/Salary|Loan|Inventory|Stock/i.test(p)),'createTicket','viewTicket'])]
    case 'ops': return [...new Set([...view.filter(p=>!/Salary|Loan/i.test(p)),...fam(PERM_FAMILIES.ops),...all.filter(p=>/Deployment|Guard(?!Insurance)/.test(p)&&!/delete/i.test(p))])]
    case 'payroll': return [...new Set([...view,...fam(PERM_FAMILIES.payroll).filter(p=>!/^approve|^lock/i.test(p)),'viewSalary'])]
    case 'finance': return [...new Set([...view,...all.filter(p=>/^approve|^lock|^post|undoLoan|finalise/i.test(p)&&/Salary|Loan|Stop|Invoice/i.test(p))])]
    case 'billing': return [...new Set([...view.filter(p=>!/Salary|Loan/i.test(p)),...fam(PERM_FAMILIES.billing)])]
    case 'store': return [...new Set([...view.filter(p=>!/Salary|Loan|Invoice/i.test(p)),...fam(PERM_FAMILIES.store)])]
    case 'support': return [...new Set([...fam(PERM_FAMILIES.support).filter(p=>!/delete/i.test(p)),'viewGuard','viewClient'])]
    case 'auditor': return view
    case 'report': return [...new Set([...view.filter(p=>/Report|Search|Statistic|Download|viewGuard|viewClient|viewBranch|viewDeployment|Dashboard|Summary|viewAll/i.test(p)),...fam(PERM_FAMILIES.report)])]
    case 'employee': return ['viewGuard','viewClient','viewTicket','createTicket']
    default: return view
  }
}
export const ROLE_DEFS=[
 ['r-admin','Administrator','Standard','admin','All permissions except superuser-only screens'],
 ['r-mgr','Regional Manager','Manager','manager','Approvals, assignments and every view'],
 ['r-sup','Field Supervisor','Supervisor','supervisor','Attendance, training, residence and guard views'],
 ['r-hr','HR Officer','Standard','hr','Guard records, documents, status changes'],
 ['r-ops','Operations Officer','Standard','ops','Clients, branches, contracts, deployments'],
 ['r-pay','Payroll Officer','Standard','payroll','Loans, extra hours, salary run (no approval, no lock)'],
 ['r-fin','Finance Approver','Standard','finance','Approve, post and lock salary, loans and invoices'],
 ['r-bill','Billing Officer','Standard','billing','Invoices, tax, payments, contracts and rates'],
 ['r-store','Store Keeper','Standard','store','Inventory, weapons, purchases, issuance'],
 ['r-sup2','Support Desk','Standard','support','Tickets, notifications, imports, assistant'],
 ['r-aud','Auditor','Standard','auditor','Read-only on everything, audit search'],
 ['r-rep','Reports Viewer','Standard','report','Reports, search and exports only'],
 ['r-emp','Employee (Login Type 2)','Standard','employee','Minimal self-service access'],
]
export const USER_DEFS=[
 ['super@pps.test','Super#2026','Sana Superuser','superuser','Lahore',1],
 ['admin@pps.test','Admin#2026','Adeel Administrator','r-admin','Lahore',1],
 ['rm.lahore@pps.test','RegMgr#Lhr26','Rabia Manager (Lahore)','r-mgr','Lahore',1],
 ['rm.karachi@pps.test','RegMgr#Khi26','Raheel Manager (Karachi)','r-mgr','Karachi',1],
 ['sup.lahore@pps.test','Super#Lhr26','Saad Supervisor (Lahore)','r-sup','Lahore',1],
 ['sup.karachi@pps.test','Super#Khi26','Sajid Supervisor (Karachi)','r-sup','Karachi',1],
 ['hr@pps.test','HrOffice#2026','Hina HR','r-hr','Lahore',1],
 ['ops@pps.test','OpsOffice#2026','Omar Operations','r-ops','Lahore',1],
 ['payroll@pps.test','Payroll#2026','Pervaiz Payroll','r-pay','Lahore',1],
 ['finance@pps.test','Finance#2026','Fatima Finance','r-fin','Lahore',1],
 ['billing@pps.test','Billing#2026','Bushra Billing','r-bill','Lahore',1],
 ['store@pps.test','Store#2026','Shahzad Store','r-store','Lahore',1],
 ['support@pps.test','Support#2026','Sumera Support','r-sup2','Lahore',1],
 ['auditor@pps.test','Audit#2026','Asma Auditor','r-aud','Lahore',1],
 ['reports@pps.test','Reports#2026','Rafay Reports','r-rep','Islamabad',1],
 ['employee@pps.test','Employee#2026','Eman Employee','r-emp','Lahore',2],
 ['locked@pps.test','Locked#2026','Inactive Ismail','r-hr','Lahore',1],
]
const SETTINGS={
 maxLeaves:[15,0,60,'Maximum leaves per guard per leave year (CF-P3-01)'],idleMinutes:[30,5,480,'Idle timeout in minutes (FR-AUT-07)'],enrollIdleMinutes:[120,5,480,'Idle timeout on enrollment pages (CF-11)'],
 lockoutAttempts:[5,3,10,'Failed sign-ins before lockout (FR-AUT-05)'],lockoutMinutes:[15,1,240,'Lockout duration (FR-AUT-05)'],passwordMin:[10,8,32,'Minimum password length'],
 maxGuardAge:[55,40,70,'Over-age indicator: strictly greater than this value (CF-P2-07)'],maxFileMB:[10,1,50,'Maximum upload size in MB'],trainingIntervalWeeks:[12,1,104,'On-job training interval (CF-P3-19)'],
 extraHoursIncrement:[0.25,0.05,1,'Extra-hour increment (FR-EXH-01)'],extraHoursMax:[24,1,24,'Maximum extra hours per entry'],uniformPenaltyOn:[1,0,1,'Uniform non-return penalty enabled (CF-P4-43)'],uniformPenalty:[5000,0,100000,'Uniform penalty amount (CF-P4-43)'],
 paymentTermsDays:[30,0,180,'Default invoice payment terms (FR-INR-02)'],monthDaysDivisor:[0,0,31,'0 = calendar days of the month, otherwise fixed divisor (O-111)'],minLawVerifications:[1,0,3,'Minimum accepted law-enforcement verifications (CF-P2-32)'],
storeCutoffDate:['2026-09-10',null,null,'Store uniform cutoff date (CF-P2-13)'],loanMax:[100000,1000,1000000,'Maximum single loan (O-110)'],holidayPay:[1,0,3,'Holiday pay multiplier'],
 attendanceLockDays:[0,0,60,'Attendance lock: days after month end (CF-P3-28), 0 = no lock'],exportQueueRows:[5000,100,100000,'Exports above this many rows are queued (FR-RPT-04)'],
}
function mkSettings(){ const o={}; for(const [k,v] of Object.entries(SETTINGS)) o[k]={value:v[0],min:v[1],max:v[2],label:v[3]}; return o }

// generic value generation for module records
function fakeValue(f,i,ctx){
  const n=f.name.toLowerCase()
  switch(f.kind){
    case 'email': return `user${i}.${int(10,99)}@example.pk`
    case 'phone': return `+92-3${int(0,4)}${int(0,9)}-${int(1000000,9999999)}`
    case 'cnic': return `${int(35000,36999)}-${int(1000000,9999999)}-${int(1,9)}`
    case 'bool': return rnd()>.6
    case 'date': { const d=new Date(); const fut=/end|expiry|due|valid|until|next/.test(n); d.setDate(d.getDate()+(fut?int(5,200):-int(2,120))); return d.toISOString().slice(0,10) }
    case 'number': { if(/rate|price|wage|salary/.test(n)) return int(900,2600); if(/amount|total|balance|value/.test(n)) return int(1000,40000); if(/hours/.test(n)) return int(1,6); if(/days/.test(n)) return int(1,30); if(/percent|%/.test(n)) return int(1,18); if(/latitude/.test(n)) return +(24+rnd()*10).toFixed(4); if(/longitude/.test(n)) return +(62+rnd()*13).toFixed(4); return int(1,50) }
    case 'select': return pick(f.opts||['Option A'])
    case 'multi': return [pick(f.opts||PROVINCES)]
    case 'ref:guards': return ctx.guards.length?pick(ctx.guards)._id:''
    case 'ref:clients': return ctx.clients.length?pick(ctx.clients)._id:''
    case 'ref:branches': return ctx.branches.length?pick(ctx.branches)._id:''
    case 'ref': { const L=ctx[f.ref]||[]; return L.length?pick(L)._id:'' }
    case 'user': return ctx.users.length?pick(ctx.users).id:''
    case 'file': return {name:`${f.name.replace(/\W+/g,'_').toLowerCase()}_${i}.pdf`,size:int(40,900)+' KB',mock:true}
    case 'textarea': return pick(WORDS)
    default:
      if(/zip/.test(n)) return String(int(10000,99999))
      if(/name/.test(n)) return /client/.test(n)?pick(clientNames):person()
      if(/address/.test(n)) return `Plot ${int(1,200)}, Block ${pick('ABCDEF')}, ${pick(CITIES)}`
      if(/code|number|no\.?$|reference|identifier|\bid\b/.test(n)) return `${(f.name.match(/[A-Z]/g)||['X']).slice(0,3).join('')}-${String(i+1).padStart(4,'0')}`
      return `${f.name} ${i+1}`
  }
}

function fix14(m,r){ if(m.id==='1:4'){ CAP_KEYS.forEach(k=>{ r['Limit '+k]=Math.abs(Number(r['Limit '+k]))%3 }); r['Overall Guard Capacity']=40 } }
export function sampleRecord(m,i,st){ const ctx={guards:st.data.guards,clients:st.data.clients,branches:st.data.branches,contracts:st.data.contracts,products:st.data.products,stores:st.data.stores,users:st.users}; const fl=fieldsOf(m); const r={_office:'Lahore'}; fl.forEach(f=>{ r[f.name]=fakeValue(f,i,ctx) }); const f1=fl.find(x=>x.kind==='text'&&x.req); if(f1) r[f1.name]='Test '+f1.name+' '+Math.random().toString(36).slice(2,7); fix14(m,r); if(m.id==='1:9'){ r.Status='Inactive'; r['Start Date']='2026-01-01'; r['End Date']='2026-12-31' } return r }
export function buildSeed(){
  s=1234567
  const st={v:4,session:null,users:[],roles:[],settings:mkSettings(),data:{},audit:[],notifications:[],seq:{},tests:{},lockouts:{},loginHistory:[],jobs:[],generated:new Date().toISOString()}
  const all=FRD.allPerms
  st.roles=ROLE_DEFS.map(([id,name,type,kind,desc])=>({id,name,type,desc,perms:[...new Set(rolePerms(all,kind))].sort()}))
  st.users=USER_DEFS.map(([email,pw,name,role,office,lt],i)=>({id:i+1,email,password:pw,name,roleId:role==='superuser'?'r-admin':role,superuser:role==='superuser',office,extraOffices:[],active:email!=='locked@pps.test',loginType:lt,failed:0,lockedUntil:null,created:'2026-09-25',lastLogin:null}))
  st.users.find(u=>u.email==='rm.karachi@pps.test').extraOffices=['Quetta']
  st.users.find(u=>u.email==='reports@pps.test').extraOffices=['Lahore','Karachi']
  const ctx={guards:[],clients:[],branches:[],users:st.users}
  const D=st.data
  D.clientTypes=clientTypes.map((t,i)=>({_id:'CT'+(i+1),Name:t,_status:'Active'}))
  // clients
  D.clients=clientNames.map((nm,i)=>{ const city=CITIES[i%CITIES.length]; return {_id:'C'+(i+1),'Client Name':nm,'Client Email':`ops@${nm.toLowerCase().replace(/[^a-z]/g,'')}.pk`,'Client Type':clientTypes[i%clientTypes.length],'Enrollment Date':`2026-0${int(1,8)}-${String(int(1,28)).padStart(2,'0')}`,'Operational Territories':[PROVINCES[i%4]],City:city,Address:`${int(1,90)} Main Boulevard, ${city}`,'Zip Code':String(int(40000,75000)),Branchless:i===11,'Contact Name':person(),'Contact Phone':`+92-3${int(0,4)}${int(0,9)}-${int(1000000,9999999)}`,Supervisor:i%2?5:6,Manager:i%2?3:4,_office:CITY_OFFICE[city],_status:i===9?'Inactive':'Active',_created:'2026-09-01',_by:2} })
  ctx.clients=D.clients
  D.branches=[]
  D.clients.forEach((c,ci)=>{ if(c.Branchless) return; const nb=int(2,4); for(let b=0;b<nb;b++){ const city=pick(CITIES); D.branches.push({_id:'B'+(D.branches.length+1),Client:c._id,'Branch Name':`${c['Client Name'].split(' ')[0]} ${city} ${pick(['Main','Gulberg','DHA','Saddar','Cantt','Mall Road'])}`,'Branch Code':`BR${String(D.branches.length+1).padStart(3,'0')}`,'Branch City':city,'Regional Office':CITY_OFFICE[city],Latitude:+(24+rnd()*10).toFixed(4),Longitude:+(62+rnd()*13).toFixed(4),'Locker Branch':rnd()>.8,'Branch Supervisor':CITY_OFFICE[city]==='Karachi'?6:5,'Branch Manager':CITY_OFFICE[city]==='Karachi'?4:3,'Client-side Branch Manager':person(),cap:Object.fromEntries(CAP_KEYS.map(k=>[k,/Guard/.test(k)?int(2,6):(/Supervisor/.test(k)?1:null)])),_office:CITY_OFFICE[city],_status:'Active',_created:'2026-09-02',_by:2}) } })
  ctx.branches=D.branches
  D.contracts=D.clients.map((c,i)=>({_id:'CN'+(i+1),Client:c._id,'Contract Type':pick(['Annual','Six Monthly','Open Ended']),'Contract Start':'2026-01-01','Contract End':i%5===4?'2026-10-31':'2027-12-31',_office:c._office,_status:'Active',_created:'2026-09-03',_by:2}))
  D.rates=[]
  D.contracts.forEach(cn=>DESIGNATIONS.slice(0,3).forEach(d=>D.rates.push({_id:'R'+(D.rates.length+1),Contract:cn._id,'Rate Name':`${d} standard`,'Guard Type':d,'Ex-service Category':'Civilian',Province:'',City:'','Rate Start Date':'2026-01-01','Rate Expiry Date':'','Day Rate':d==='Guard'?1400:d==='Supervisor'?1900:2300,'Night Rate':d==='Guard'?1500:d==='Supervisor'?2000:2450,'Overtime Rate':d==='Guard'?180:250,'Overtime Basis':'Per hour','Post Allowance':d==='Guard'?500:0,'Billing Unit':'Per day',_office:cn._office,_status:'Active',_created:'2026-09-03',_by:2})))
  // guards
  D.guards=[]
  for(let i=0;i<72;i++){ const off=OFFICES[i%OFFICES.length]; const d=i%9===0?'Supervisor':i%17===0?'CCTV Operator':'Guard'; D.guards.push({_id:'G'+(i+1),'Secure Ops ID':'SO-'+String(10000+i),'Full Name':person(),CNIC:`${int(35000,36999)}-${int(1000000,9999999)}-${int(1,9)}`,Phone:`+92-3${int(0,4)}${int(0,9)}-${int(1000000,9999999)}`,Designation:d,Category:i%4===0?'Army':'Civilian','Regional Office':off,Supervisor:off==='Karachi'?6:5,'Health ID':i%3?'HI-'+(5000+i):'','Bank Account':'PK'+int(10,99)+'HABB'+int(1e9,9e9),'Payment Method':i%5===0?'Cash':'Bank','Mental Fitness Date':`2026-0${int(1,9)}-1${int(0,9)}`,Photograph:{name:`photo_${i+1}.jpg`,size:'180 KB',mock:true},docs:['CNIC front','CNIC back','Discharge book'].slice(0,int(1,3)),insuranceOk:i%4!==3,law:i%6===5?0:1,_office:off,_status:i<60?'Active':pick(['On Training','Resigned','Terminated','Inactive']),_created:'2026-09-05',_by:2}) }
  ctx.guards=D.guards
  // deployments
  D.deployments=[]
  const activeGuards=D.guards.filter(g=>g._status==='Active')
  activeGuards.slice(0,48).forEach((g,i)=>{ const br=pick(D.branches.filter(b=>b['Regional Office']===g['Regional Office']))||pick(D.branches); const cl=D.clients.find(c=>c._id===br.Client); D.deployments.push({_id:'D'+(i+1),Guard:g._id,Client:cl._id,Branch:br._id,'Deployed As':g.Designation,Shift:i%3===0?'Night':'Day','Deployment Date':`2026-${i%2?'09':'10'}-${String(int(1,20)).padStart(2,'0')}`,'End Date':'','Extra Guard':false,'Recorded At':'2026-09-10T08:00:00',_office:br['Regional Office'],_status:'Open',_created:'2026-09-10',_by:8}) })
  // generic module data
  for(const m of MODS){
    if(CORE[m.id]||noRecords(m)) continue
    const key='m_'+m.id; const fl=fieldsOf(m); const stl=statusList(m)
    D[key]=Array.from({length:8},(_,i)=>{ const r={_id:key+'-'+(i+1),_office:OFFICES[i%OFFICES.length],_status:stl[i%stl.length===0?0:Math.min(i%3,stl.length-1)],_created:'2026-10-0'+(1+i%9),_by:2+(i%4)}; fl.forEach(f=>{ r[f.name]=fakeValue(f,i,ctx) }); fix14(m,r); if(f0(fl)) r[f0(fl)]=(r[f0(fl)]+'').replace(/\d+$/,'')+(i+1); return r })
  }
  // domain collections
  D.attendance=[]; D.loans=[]; D.extraHours=[]; D.salaryRuns=[]; D.invoices=[]; D.payments=[]; D.products=[]; D.ledger=[]; D.leaveUsed={}; D.periods=[{_id:'P1',office:'Lahore',month:'2026-10',state:'Open'},{_id:'P2',office:'Karachi',month:'2026-10',state:'Open'}]
  D.loans=activeGuards.slice(0,10).map((g,i)=>({_id:'L'+(i+1),Guard:g._id,Amount:int(5,40)*1000,'Loan Paid Date':'2026-09-15','Payment Method':'Bank','Monthly Recovery':int(1,4)*1000,Recovered:0,Finalised:false,_office:g['Regional Office'],_status:'Active',_created:'2026-09-15',_by:9}))
  D.extraHours=activeGuards.slice(0,12).map((g,i)=>({_id:'X'+(i+1),Guard:g._id,'Date Worked':`2026-10-${String(int(1,25)).padStart(2,'0')}`,Hours:+(int(1,12)*.25).toFixed(2),_office:g['Regional Office'],_status:'Active',_created:'2026-10-26',_by:9}))
  const prods=[['Uniform shirt','Uniform','Piece',1200],['Uniform trouser','Uniform','Piece',1500],['Shoes','Uniform','Pair',2800],['Cap','Uniform','Piece',450],['Belt','Uniform','Piece',350],['Whistle','Equipment','Piece',150],['Torch','Equipment','Piece',900],['Baton','Equipment','Piece',700],['12-bore shotgun','Weapon','Piece',65000],['Pistol 9mm','Weapon','Piece',90000]]
  D.products=prods.map((p,i)=>({_id:'PR'+(i+1),Name:p[0],Category:p[1],Unit:p[2],Cost:p[3],Weapon:p[1]==='Weapon',Serialised:p[1]==='Weapon',_status:'Active'}))
  D.stores=[{_id:'S1',Name:'Central Store Lahore',Office:'Lahore'},{_id:'S2',Name:'Karachi Store',Office:'Karachi'}]
  D.products.forEach((p,i)=>D.stores.forEach(sx=>{ D.ledger.push({_id:'LG'+(D.ledger.length+1),at:'2026-09-20T09:00:00',Store:sx._id,Product:p._id,Kind:'Receipt',Qty:p.Serialised?4:int(40,120),Condition:'New',Ref:'GRN-'+(D.ledger.length+1),By:12,Serials:p.Serialised?Array.from({length:4},(_,k)=>`${p.Name.slice(0,2).toUpperCase()}${sx._id}${i}${k}`):null}) }))
  D.licences=D.products.filter(p=>p.Weapon).flatMap(p=>D.stores.map((sx,k)=>({_id:'LC'+p._id+sx._id,Product:p._id,Store:sx._id,Number:'LIC-'+int(1000,9999),Expiry:k?'2026-10-01':'2027-12-31'})))
  D.tickets=[]; D.blacklist=['blocked@client.pk']; D.demands=[{_id:'DM1',Branch:D.branches[0]._id,Note:'Festival season cover',From:'2026-10-01',To:'2026-12-31',Removed:false}]; D.holidays=[{_id:'H1',Date:'2026-10-09',Type:'Public',Value:1400},{_id:'H2',Date:'2026-11-09',Type:'Public',Value:1400}]; D.specialDuty=[]; D.payDefaults={apsaa:300,cwf:100,sbv:500}; D.adjustments=[]; D.issues=[]; 
  st.seq={GRN:1,INV:0,SLIP:0,TKT:0,ISSUE:0,ADJ:0}
  // opening audit
  st.audit.push({id:1,at:new Date().toISOString(),actor:'System',actorId:0,ip:'10.0.0.1',channel:'system',action:'seed',entity:'database',before:null,after:'Mock data loaded'})
  p0Seed(st,Object.fromEntries(USER_DEFS.map(d=>[d[0],d[1]])))
  return st
}
const f0=(fl)=>{ const f=fl.find(x=>x.kind==='text'||x.kind==='text'); return f?f.name:null }
