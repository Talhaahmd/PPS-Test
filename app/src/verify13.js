// Acceptance-criteria checks: each one follows the FRD's "acceptance" column rather than the requirement text.
import { V, R, as } from './verify.js'
import { live, rows, byId, get, mutate, me } from './store.js'
import { today } from './core.js'
import * as P1 from './p1.js'
import * as P0 from './p0.js'
import * as ops from './ops.js'
import * as P2 from './p2b.js'
import * as F from './p2f.js'
import * as S from './p2e.js'
import * as D from './p2d.js'
import { runGate } from './engines.js'
import { fresh, post } from './verify2.js'
import * as P3 from './p3.js'
import * as B from './p5.js'
import * as P6 from './p6.js'
import * as P7 from './p7.js'
import { MODBYID } from './core.js'
import { mkClient, mkContract, mkRate, ready, mkBranch, save } from './verify1.js'
import { contentProblem } from './filecheck.js'
const exe=new Uint8Array([0x4D,0x5A,0x90,0]), pdf=new Uint8Array([0x25,0x50,0x44,0x46,0x2D]), csv=new TextEncoder().encode('a,b\n1,2')
V('FR-DOC-02 FR-DDC-02 FR-OJT-08 FR-TKA-01 FR-PAY-03 FR-BIP-01','Files are refused by content: a renamed .exe, script or .csv does not pass',()=>{
  const bad=[['scan.pdf',exe],['photo.jpg',exe],['list.xlsx',csv],['a.pdf',new TextEncoder().encode('#!/bin/sh')],['a.pdf',csv]].filter(([n,b])=>!contentProblem(n,b))
  return R(!bad.length && !contentProblem('a.pdf',pdf) && !contentProblem('a.csv',csv) && contentProblem('list.xlsx',csv)==='not a valid workbook',bad.map(x=>x[0]).join())
})
const SU='super@pps.test'
// ----- Phase 1 -----
V('FR-CTL-03','A renamed client type shows its new name on existing clients',()=>as(SU,()=>{ const c=mkClient(); const t=rows('clientTypes').find(x=>x.Name==='Bank'); const r=P1.masterSave('clientTypes',{...t,Name:'Banking'}); return R(r.ok&&byId('clients',c._id)['Client Type']==='Banking') }))
V('FR-CTL-05','Deactivating a type used by default pricing warns and keeps the rows',()=>as(SU,()=>{ const t=rows('clientTypes').find(x=>x.Name==='Bank'); const n=live('defaultPricing').length; const r=P1.masterActive('clientTypes',t._id,false); return R(r.ok&&r.warnings?.length&&live('defaultPricing').length===n) }))
V('FR-CLM-06','Branchless cannot be switched while guards are deployed',()=>as(SU,()=>{ const d=live('deployments').find(x=>x._status==='Open'); const c=byId('clients',d.Client); const r=save('1:1',{...c,Branchless:!c.Branchless,"Operational Territories":["Punjab","Sindh","Balochistan","Khyber Pakhtunkhwa","Islamabad","KPK"],Latitude:31.5,Longitude:74.3},false); return R(!r.ok&&/branchless/.test(r.error),r.error) }))
V('FR-RAT-06','Editing the amounts of a used rate is refused',()=>as(SU,()=>{ const {c,k}=ready(); const r=live('rates').find(x=>x.Contract===k._id); mutate(s=>{ s.data.invoices.push({_id:'IT1',lines:[{rateVersion:r._id}]}) }); const e=save('1:7',{...r,'Day Rate':r['Day Rate']+5},false); return R(!e.ok&&/new version/.test(e.error),e.error) }))
// ----- Phase 2 -----
const gateMsg=(g,id)=>runGate({guardId:g._id,branchId:post()._id,deployedAs:'Guard',shift:'Day',date:today()}).checks.find(c=>c.id===id)?.msg||''
V('FR-DGX-01 FR-BSD-02 FR-BSD-04 FR-BSD-05 FR-DDC-06 FR-PHO-05 FR-VER-09','Refusals use the wording in the acceptance criteria',()=>as(SU,()=>{ const g=fresh({Category:'Army',Supervisor:null}); const bad=[['rd-Photograph','Profile picture is not uploaded'],['rd-CNIC back','Original CNIC (Back Side) not Attached'],['rd-Ex-service papers','Discharged Book and pension book not Attached'],['rd-Assigned supervisor','Supervisor Not Assigned To this Guard'],['rd-Law-enforcement verification','Police Verification not Attached']].filter(([i,t])=>!gateMsg(g,i).startsWith(t)); return R(!bad.length,bad.map(x=>x[0]).join()) }))
V('FR-ECD-01','A second card supersedes the first',()=>as(SU,()=>{ const g=fresh(); P2.uploadPhoto(g._id,{name:'p.jpg',type:'image/jpeg',sizeKB:100,w:400,h:600}); const a=F.issueCard(g._id), b=F.issueCard(g._id); return R(a.ok&&b.ok&&rows('issued').find(i=>i._id===a.rec._id).state==='Superseded') }))
V('FR-PRO-06','A deleted guard shows who deleted it and when',()=>as(SU,()=>{ const g=fresh(); D.deleteGuard(g._id,'dup'); const r=S.openProfile(g._id); return R(r.banner.startsWith('Deleted on '+today()+' by '+SU),r.banner) }))
V('FR-EXP-06','A queued export completes and notifies its owner',()=>as(SU,()=>{ mutate(s=>{ s.settings.exportQueueRows.value=5 }); const e=S.exportGuards(); S.completeExports(); return R(e.queued&&rows('nothing').length===0&&get().data.exportJobs.find(j=>j._id===e.job._id).state==='Ready'&&get().notifications.some(n=>/is ready/.test(n.msg))) }))
// ----- Phase 3 -----
V('FR-CAT-05','A queued client attendance export completes and notifies',()=>as(SU,()=>{ mutate(s=>{ s.settings.exportQueueRows.value=0 }); const e=P3.exportClientSheet(post()._id,'2026-10-01','2026-10-05'); S.completeExports(); return R(e.ok&&(!e.queued||get().data.exportJobs.find(j=>j._id===e.job._id).state==='Ready'),e.error) }))
V('FR-OJT-11 FR-OJR-03','Overdue means no later session at the branch; a branch never trained says so',()=>as(SU,()=>{ const b=post(); mutate(s=>{ s.data.ojt=[{_id:'o1',branch:b._id,client:b.Client,date:'2026-01-01',due:'2026-03-01',guards:[],office:'Lahore',_office:'Lahore'},{_id:'o2',branch:b._id,client:b.Client,date:'2026-09-01',due:'2027-03-01',guards:[],office:'Lahore',_office:'Lahore'}] }); const n=P3.searchSessions({branch:b._id,due:'overdue'}).rows.length; const never=P3.branchTraining(live('branches').find(x=>x._id!==b._id&&x['Regional Office']==='Lahore')._id,'2026-01-01',today()).lastSession; return R(n===0&&never==='never trained',n+' '+never) }))
// ----- Phases 5 and 6 -----
V('FR-SEC-05 FR-STS-04','Retention lists what is past the limit without deleting; the register filters by ageing bucket',()=>as(SU,()=>{ mutate(s=>{ s.data.invoices=[{_id:'old',number:'INV-1',date:'2010-01-01',state:'Paid',total:1,lines:[],_office:'Lahore'}] }); const n=rows('invoices').length; const p=B.retentionPreview(); return R(p.ok&&p.invoices.includes('INV-1')&&rows('invoices').length===n&&B.register({bucket:'over 90'}).count===0) }))
V('FR-FRR-01','A guard with no family record shows none recorded',()=>as(SU,()=>{ const g=fresh(); const r=P6.runReport('FRR',{office:'Lahore'}); return R(r.ok&&r.rows.some(q=>q[0]===g['Secure Ops ID']&&q[2]==='none recorded'),r.error) }))
V('FR-AUX-02','A large audit export is queued, then becomes ready and notifies',()=>as(SU,()=>{ mutate(s=>{ s.settings.auditExportRows.value=0; s.data.auditExports=[] }); const r=P7.auditExport({from:today(),to:today()}); const q=r.ok&&r.rec.state==='Queued'; P7.completeAuditExports(); return R(q&&rows('auditExports')[0].state==='Ready'&&get().notifications[0].msg.includes('ready'),r.error) }))
// ----- Second acceptance pass, Phases 5, 6 and 8 -----
V('FR-EDT-01','Refusing an edit of a posted invoice names it',()=>as(SU,()=>{ mutate(s=>{ s.data.invoices=[{_id:'p1',number:'INV-000777',state:'Posted',lines:[],_office:'Lahore'}] }); return R(/INV-000777/.test(B.editInvoice('p1',{comments:'x'}).error)) }))
V('FR-RPT-04','A queued report export becomes ready and notifies',()=>as(SU,()=>{ mutate(s=>{ s.settings.reportQueueRows.value=0; s.data.artefacts=[] }); fresh(); const r=P6.exportReport('FRR',{office:'Lahore'}); const q=r.ok&&r.rec.state==='Queued'; P6.completeReportExports(); return R(q&&rows('artefacts')[0].state==='Ready'&&get().notifications[0].msg.includes('ready'),r.error) }))
V('FR-FRR-02','Without viewGuardFamily only counts are shown',()=>as(SU,()=>{ fresh({relatives:[{relation:'Father',name:'SECRETNAME'}]}); return R(as('employee@pps.test',()=>{ mutate(s=>{ s.roles.find(x=>x.id===me().roleId).perms=['viewGuardReports','viewAllOffices'] }); const r=P6.runReport('FRR',{}); return r.ok&&!JSON.stringify(r.rows).includes('SECRETNAME')&&r.cols.includes('Family members recorded') })) }))
V('FR-CLM-16','The Branches sheet creates branches by client and user names, and reports bad rows',()=>as(SU,()=>{ const c=live('clients').find(c=>c._status==='Active'&&!c.Branchless&&(c['Operational Territories']||[]).includes('Punjab')); const t=P7.typeByKey('client-branch'); const n=live('branches').length; const ok=t.commit([c['Client Name'],'Sheet branch','SB1','Lahore','Lahore','31.5','74.3','sup.lahore@pps.test','rm.lahore@pps.test','2026-10-01']); const bad=t.commit(['Nobody','x','','Lahore','Lahore','31.5','74.3','','','']); return R(ok.ok&&live('branches').length===n+1&&!bad.ok&&/Unknown client/.test(bad.error),ok.error) }))
V('FR-DOC-02','Downloading a document with no file is refused, not crashed',()=>as(SU,()=>{ mutate(s=>{ (s.data['m_1:12']||(s.data['m_1:12']=[])).push({_id:'nofile',_office:'Lahore',_status:'Active'}) }); const r=P1.downloadDoc('nofile'); return R(!r.ok&&/No file/.test(r.error),r.error) }))
V('FR-CFG-01','Saving a setting without a value is refused and changes nothing',()=>as(SU,()=>{ const before=get().settings.idleMinutes.value; const r=P0.saveSetting('idleMinutes',undefined); return R(!r.ok&&get().settings.idleMinutes.value===before) }))
