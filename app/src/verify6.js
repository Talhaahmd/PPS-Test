// Phase 2 clauses from the full requirement text (second pass).
import { V, R, as } from './verify.js'
import { get, mutate, me, live, rows, byId } from './store.js'
import { today } from './core.js'
import * as P2 from './p2b.js'
import * as F from './p2f.js'
import * as D from './p2d.js'
import { fresh } from './verify2.js'

const su=(fn)=>as('super@pps.test',fn)
const all=(o)=>{ const bad=Object.entries(o).filter(([,v])=>!v).map(([k])=>k); return R(!bad.length,bad.join(', ')) }
const pdf=(n='a.pdf')=>({name:n,type:'application/pdf',sizeKB:100})
const supL=()=>get().users.find(u=>u.email==='sup.lahore@pps.test').id
const BK=(g,o={})=>P2.saveBank({guard:g._id,bank:'HBL',title:'T',number:'0011223344',type:'Saving',openingStatus:'Opened',openedOn:'2026-01-01',accountStatus:'Active',...o})
V('FR-DDC-03',"A second single-type document replaces the first as a new version, keeping the old",()=>su(()=>{ const g=fresh(); P2.uploadGuardDoc(g._id,'CNIC front',pdf()); const r=P2.uploadGuardDoc(g._id,'CNIC front',pdf('b.pdf'),{replace:true}); const h=P2.docHistory(g._id); return all({v:r.ok&&r.rec.version===2,one:P2.liveDocs(g._id).length===1,kept:h.length===2&&h[0].superseded}) }))
V('FR-DDC-05',"Checklist shows the date each document was held",()=>su(()=>{ const g=fresh(); P2.uploadGuardDoc(g._id,'CNIC front',pdf()); const c=P2.checklistStatus(g._id); return all({date:/^\d{4}-/.test(c.find(x=>x.type==='CNIC front').date),missing:c.find(x=>x.type==='CNIC back').date===''}) }))
V('FR-DDC-01',"System-purpose attributes are on the types the system must find",()=>su(()=>{ const p=rows('docTypes').map(t=>t.purpose); return all({p:['cnic-front','cnic-back','discharge','pension','clearance','affidavit','regulatory'].every(x=>p.includes(x))}) }))
V('FR-PLG-06 FR-VER-07',"Published templates, error report, and imports without evidence marked bulk, no scan",()=>su(()=>{ const g=fresh(); const r=P2.importVerifications([{sop:g['Secure Ops ID'],type:'DPO',status:'Verified'},{sop:'x'}]); return all({tpl:P2.PLEDGE_HEADER.length===4&&P2.VERIF_HEADER.length===5,err:r.errorCsv.split('\n').length===2,mark:P2.verifHistory(g._id)[0].comments.includes('bulk, no scan')}) }))
V('FR-BNK-01 FR-BNK-03',"Account status mandatory; card and opened-on combination rules; lists are masters",()=>su(()=>{ const g=fresh(); const s=P2.saveBankList('Account type',['Current','Saving','Wallet','Salary']); return all({st:!BK(g,{accountStatus:''}).ok,card:!BK(g,{accountStatus:'Suspended',cardStatus:'Active'}).ok,opened:!BK(g,{openedOn:''}).ok,master:s.ok&&P2.bankList('Account type').includes('Salary')}) }))
V('FR-DRT-01',"Without viewContractRates only found or not found is shown",()=>su(()=>{ const b=live('branches')[0]; return as('employee@pps.test',()=>{ mutate(s=>{ s.roles.find(x=>x.id===me().roleId).perms=[] }); const r=P2.ratePanel({branch:b._id,guardType:'Guard'}); return all({noFigures:r.base===undefined&&(r.hidden||!!r.error)}) }) }))
V('FR-RES-01',"Owner phone mandatory and address unique (as amended by Phase 3)",()=>su(()=>{ const x={address:'Unique House 9',owner:'O',phone:'+92-300-1234567',supervisor:supL()}; const a=P2.saveResidence(x); return all({ok:a.ok,dup:!P2.saveResidence({...x,address:' unique house 9 '}).ok,phone:!P2.saveResidence({...x,address:'Other 1',phone:''}).ok}) }))
V('FR-SIM-01',"Seeded networks are created by System",()=>su(()=>all({sys:['Jazz','Telenor','Zong','Ufone'].every(n=>P2.simNetworks().find(x=>x.Name===n)?.createdBy==='System')})))
V('FR-GST-02',"Refusal keeps the legacy wording",()=>su(()=>all({w:P2.msgText('STATUS')==='Only Default, Present OR Pending guard can be Deploy'})))
V('FR-GSM-02',"Legacy identifiers kept; statuses 2 and 15 seeded not deployable; Inactive does not stop payroll",()=>su(()=>{ const l=(n)=>D.statuses().find(x=>x.legacyId===n); return all({keys:l(1).name==='Present'&&l(12).name==='Default'&&l(17).name==='Pending',u:l(2)&&!l(2).deployable&&l(15)&&!l(15).deployable,i:!D.statusByName('Inactive').stopsPayroll}) }))
V('FR-BSI-02',"Blank rows are ignored and counted",()=>su(()=>{ const g=fresh(); const r=D.importStatuses(D.IMPORT_HEADER,[[g['Secure Ops ID'],'Inactive'],['','','','']]); return all({blank:r.blank===1&&r.report.length===1}) }))
V('FR-VER-08',"The guarantor form also records a verification request",()=>su(()=>{ const g=fresh(); F.relativesForm(g._id); return all({req:P2.outstandingRequests().some(q=>q.guard===g._id&&q.form==='guarantor')}) }))
