// Phase 2F: forms, cards, certificates, verification requests, checklist, PBA sheets, issue sheet,
// archive and the one download route. Every output goes through one renderer and stamp.
import { get, mutate, me, audit, rows, live, byId, setting, inScope } from './store.js'
import { today, dayDiff } from './core.js'
import { R, need, currentPhoto, liveDocs, checklistFor, hasDoc, latestVerifs, requestVerification, openFile, fileError } from './p2b.js'
import { openSup, statusAttr, age } from './p2d.js'

const nid=(p)=>p+Date.now().toString(36)+Math.floor(Math.random()*1e6).toString(36)
const list=(k)=>get().data[k]||(get().data[k]=[])
const esc=(v)=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const plus=(days)=>new Date(Date.now()+days*864e5).toISOString().slice(0,10)
const guard=(id,perm='generateGuardDocuments')=>{ const d=need(perm); if(d) return {err:d}; const g=byId('guards',id); if(!g||g._deleted) return {err:R(false,{error:'Guard not found.'})}; if(!inScope(g._office)) return {err:R(false,{error:'Guard is outside your regional offices.'})}; return {g} }
export const stampText=()=>`Printed by ${me().email} on ${new Date().toISOString().slice(0,16).replace('T',' ')} · controlled document`
// the one renderer: same HTML for screen and print; no remote content
export function render(title,sections){ const s=stampText(); return {title,stamp:s,html:`<article><h1>${esc(title)}</h1>${sections.map(([h,b])=>`<section><h2>${esc(h)}</h2>${b.map(([k,v])=>`<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join('')}</section>`).join('')}<footer>${esc(s)}</footer></article>`} }
const nextNumber=(s,series,prefix)=>{ s.seq[series]=(s.seq[series]||0)+1; return prefix+String(s.seq[series]).padStart(5,'0') }
const record=(g,kind,extra,doc)=>{ let out; mutate(s=>{ out={_id:nid('IS'),guard:g._id,kind,issued:today(),by:me().email,...(typeof extra==='function'?extra(s):extra),doc}; list('issued').push(out); audit('generate',kind+' '+g['Secure Ops ID'],null,{id:out._id,number:out.number}) }); return out }
export const issuedFor=(g,kind)=>list('issued').filter(x=>x.guard===g&&(!kind||x.kind===kind))
const identity=(g)=>[['Secure Ops ID',g['Secure Ops ID']],['Name',g['Full Name']],['CNIC',g.CNIC],['Designation',g.Designation],['Office',g._office],['Age',age(g)??'—']]

// ---------- 2F.1 Form A, 2F.2 Form B ----------
export const salaryBands=()=>list('salaryBands')
export function formA(id){ const {g,err}=guard(id); if(err) return err; const ph=currentPhoto(id); const doc=render('Form A',[['Guard',identity(g)],['Photograph',[['File',ph.missing?'(blank)':ph.src]]],['Salary categories',salaryBands().map(b=>[b.category,`${b.from} to ${b.to}`])]])
  return R(true,{doc,rec:record(g,'Form A',{},doc),warning:ph.missing?'Photograph missing: a blank image was printed.':''}) }
export function formB(id){ const {g,err}=guard(id); if(err) return err; const doc=render('Form B',[['Guard',identity(g)],['Relatives',(g.relatives||[]).map(r=>[r.relation,r.name])]]); return R(true,{doc,rec:record(g,'Form B',{signed:false},doc)}) }
export function attachSigned(issueId,file){ const x=list('issued').find(i=>i._id===issueId); if(!x) return R(false,{error:'Document not found.'}); const {err}=guard(x.guard); if(err) return err; const e=fileError(file); if(e) return R(false,{error:e}); mutate(()=>{ x.signedScan=file.name; x.signed=true; audit('update',x.kind+' signed scan',null,{file:file.name}) }); return R(true) }

// ---------- 2F.3 employment card ----------
export function issueCard(id){ const {g,err}=guard(id); if(err) return err; if(currentPhoto(id).missing) return R(false,{error:'Photograph required: no card can be issued without one.'}); if(statusAttr(g._status).terminal) return R(false,{error:'The guard has left; no card is issued.'}); const prev=issuedFor(id,'Employment Card').filter(c=>c.state==='Active'); if(prev.length) mutate(()=>prev.forEach(c=>{ c.state='Superseded'; audit('update','Card '+c.number,{state:'Active'},{state:'Superseded'}) }))
  const doc=render('Employment Card',[['Holder',identity(g)]]); return R(true,{rec:record(g,'Employment Card',(s)=>({number:nextNumber(s,'card','EC-'),expiry:plus(Number(setting('cardValidDays'))),state:'Active'}),doc),doc}) }
export function withdrawCardsOnLeaving(){ let n=0; mutate(()=>{ list('issued').filter(c=>c.kind==='Employment Card'&&c.state==='Active').forEach(c=>{ const g=byId('guards',c.guard); if(g&&(statusAttr(g._status).terminal||g._deleted)){ c.state='Withdrawn'; c.withdrawnOn=today(); n++; audit('update','Employment Card '+c.number,{state:'Active'},{state:'Withdrawn'}) } }) }); return n }
export function returnCard(id){ const c=list('issued').find(i=>i._id===id&&i.kind==='Employment Card'); if(!c) return R(false,{error:'Card not found.'}); const {err}=guard(c.guard); if(err) return err; if(c.returned) return R(false,{error:'Already returned.'}); mutate(()=>{ c.returned=today(); c.returnedBy=me().email; c.state='Returned'; audit('update','Employment Card '+c.number,null,{returned:c.returned}) }); return R(true) }

// ---------- 2F.4 iqrar nama ----------
export const wordings=()=>list('iqrarWordings')
export function saveWording(text){ const d=need('manageSystemSettings'); if(d) return d; if(!String(text||'').trim()) return R(false,{error:'Wording is mandatory.'}); mutate(()=>{ const v=wordings().length+1; wordings().push({version:v,text,at:today(),by:me().email}); audit('create','Iqrar Nama wording v'+v,null,{v}) }); return R(true) }
export function iqrar(id){ const {g,err}=guard(id); if(err) return err; const w=wordings()[wordings().length-1]; const doc=render('Iqrar Nama',[['Guard',identity(g)],['Undertaking (version '+w.version+')',[['Text',w.text]]]]); const rec=record(g,'Iqrar Nama',{version:w.version},doc); mutate(()=>{ byId('guards',id).iqrarVersion=w.version }); return R(true,{rec,doc}) }

// ---------- 2F.5 character certificate (O-32 default: verification held and no open judicial case) ----------
export function characterCertificate(id){ const {g,err}=guard(id,'issueGuardCertificates'); if(err) return err; if(!latestVerifs(id).some(v=>v.status==='Verified')) return R(false,{error:'No accepted verification is on record.'}); if((g.cases||[]).some(c=>!c.closed)) return R(false,{error:'An open judicial case is on record.'})
  let rec; mutate(s=>{ const number=nextNumber(s,'character','CC-'); const doc=render('Character Certificate '+number,[['Guard',identity(g)]]); rec={_id:nid('IS'),guard:id,kind:'Character Certificate',number,issued:today(),by:me().email,state:'Issued',doc}; list('issued').push(rec); audit('generate','Character Certificate '+number,null,{guard:g['Secure Ops ID']}) }); return R(true,{rec}) }
export function verifyCertificate(number){ const c=list('issued').find(x=>x.number===number); return c?R(true,{state:c.state,issued:c.issued,guard:byId('guards',c.guard)?.['Secure Ops ID']}):R(false,{error:'No certificate with that number.'}) }
export function withdrawCertificate(number,reason){ const d=need('issueGuardCertificates'); if(d) return d; if(!String(reason||'').trim()) return R(false,{error:'A reason is mandatory.'}); const c=list('issued').find(x=>x.number===number&&x.state==='Issued'); if(!c) return R(false,{error:'No issued certificate with that number.'}); mutate(()=>{ c.state='Withdrawn'; c.withdrawReason=reason; audit('update',c.kind+' '+number,{state:'Issued'},{state:'Withdrawn',reason}) }); return R(true) }

// ---------- 2F.6 medical form, 2F.7 training certificate ----------
export function issueMedicalForm(id){ const {g,err}=guard(id); if(err) return err; const doc=render('Medical Certificate Form',[['Guard',identity(g)]]); return R(true,{rec:record(g,'Medical Form',{returned:null},doc)}) }
export function returnMedicalForm(issueId){ const x=list('issued').find(i=>i._id===issueId&&i.kind==='Medical Form'); if(!x||x.returned) return R(false,{error:'No outstanding form.'}); const {err}=guard(x.guard); if(err) return err; mutate(()=>{ x.returned=today(); x.returnedBy=me().email; audit('update','Medical Form returned',null,{id:issueId}) }); return R(true) }
export const outstandingForms=()=>list('issued').filter(x=>x.kind==='Medical Form'&&!x.returned&&inScope(byId('guards',x.guard)?._office)).map(x=>({...x,age:dayDiff(x.issued,today())}))
export function trainingCertificate(id,{course,from,to,signatory}){ const {g,err}=guard(id,'issueGuardCertificates'); if(err) return err; const tr=rows('trainingRec').find(t=>t.guard===id)||live('guardCourses').find(c=>c.guard===id); if(!tr) return R(false,{error:'A training record is required before a certificate is issued.'}); if(!course||!from||!to||!signatory||to<from) return R(false,{error:'Course, dates and signatory are required.'})
  const rec=record(g,'Training Certificate',(s)=>{ const number=nextNumber(s,'training','TC-'); return {number,state:'Issued'} },null); const doc=render('Training Certificate '+rec.number,[['Guard',identity(g)],['Training',[['Course',course],['Dates',from+' to '+to],['Number',rec.number],['Signatory',signatory]]]]); mutate(()=>{ rec.doc=doc }); return R(true,{rec,doc}) }

// ---------- 2F.8 antecedents form ----------
export function antecedentsForm(id,authority='Special Branch'){ const {g,err}=guard(id); if(err) return err; const q=requestVerification(id,authority,'antecedents'); if(!q.ok) return q; const doc=render('Antecedents Verification Form',[['Guard',identity(g)],['Authority',[['To',authority]]]]); return R(true,{request:q.rec,rec:record(g,'Antecedents Form',{},doc),doc}) }
export const overdueRequests=()=>list('verifRequests').filter(q=>q.open&&dayDiff(q.date,today())>Number(setting('verifOverdueDays'))&&inScope(byId('guards',q.guard)?._office))

// ---------- 2F.9 guarantor (police verification of relatives) ----------
export function relativesForm(id){ const {g,err}=guard(id); if(err) return err; const q=requestVerification(id,'DPO','guarantor'); if(!q.ok) return q; const rel=g.relatives||[]; const doc=render(`Police Verification of Nearest Relatives (${rel.length})`,[['Guard',identity(g)],['Nearest relatives',rel.map(r=>[r.relation,r.name+(r.cnic?' · '+r.cnic:'')])]]); return R(true,{doc,rec:record(g,'Relatives Verification',{},doc)}) }

// ---------- 2F.10 document checklist ----------
export function guardChecklist(id){ const {g,err}=guard(id,'viewGuard'); if(err) return err; const items=checklistFor(g.Category).map(type=>({type,held:hasDoc(id,type)})); return R(true,{items,print:render('Document Checklist',[['Guard',identity(g)],['Items',items.map(i=>[i.type,i.held?'Held':'Missing'])]])}) }

// ---------- 2F.11 PBA sheets ----------
export const PBA_SHEETS=['PBA Data Sheet','PBA Verification Sheet','PBA Guard Profile']
export function pbaSheet(id,sheet){ const {g,err}=guard(id); if(err) return err; if(!PBA_SHEETS.includes(sheet)) return R(false,{error:'Unknown sheet.'}); const doc=render(sheet,[['Guard',identity(g)],['Verification',latestVerifs(id).map(v=>[v.type,v.status])]]); return R(true,{doc,rec:record(g,'PBA',{sheet},doc)}) }

// ---------- 2F.12 issue sheet (inventory from the Phase 8 interface) ----------
export const stockHistory=(id)=>rows('issues').filter(i=>i.Guard===id)
export function managerOf(id){ const g=byId('guards',id); const sup=openSup(g); const ms=(get().mgrSup||[]).find(x=>x.supervisor===sup&&!x.end); if(ms) return ms.manager; const d=live('deployments').find(x=>x.Guard===id&&x._status==='Open'); return d?byId('branches',d.Branch)?.['Branch Manager']||null:null }
export function issueSheet(id){ const {g,err}=guard(id); if(err) return err; const items=stockHistory(id); const mgr=get().users.find(u=>u.id===managerOf(id))?.name||'—'; const doc=render('Issue Sheet',[['Guard',identity(g)],['Manager',[['Name',mgr]]],['Items',items.map(i=>[byId('products',i.Product)?.Name||i.Product,`${i.Qty||1}${i.returned?' (returned)':''}`])]]); return R(true,{doc,items,manager:mgr,rec:record(g,'Issue Sheet',{},doc)}) }

// ---------- 2F.13 archive, 2F.14 one download route ----------
export function buildArchive(id,{generated=[],docIds=null}={}){ const {g,err}=guard(id,'downloadGuardDocument'); if(err) return err; const all=liveDocs(id); const chosen=docIds?docIds.map(x=>all.find(d=>d._id===x)):all; if(chosen.some(x=>!x)) return R(false,{error:'Only the guard\'s own documents are accepted.'})
  const entries=chosen.map(d=>`${d.type}.${d.ext||'pdf'}`); const seen={}; const names=entries.map(n=>{ seen[n]=(seen[n]||0)+1; return seen[n]>1?n.replace(/(\.\w+)$/,` (${seen[n]})$1`):n })
  for(const k of generated){ const r=k==='Form A'?formA(id):k==='Form B'?formB(id):k==='Checklist'?guardChecklist(id):null; if(!r?.ok) return r||R(false,{error:'Unknown generated document.'}); names.push(k+'.html') }
  let a; mutate(()=>{ a={_id:nid('AR'),guard:id,entries:names,by:me().id,expires:new Date(Date.now()+Number(setting('tempFileHours'))*36e5).toISOString()}; list('archives').push(a); audit('generate','Document archive '+g['Secure Ops ID'],null,{entries:names.length}) }); return R(true,{rec:a}) }
export function download(kind,ref,at=new Date().toISOString()){ if(kind==='file') return openFile(ref); if(kind==='archive'){ const a=list('archives').find(x=>x._id===ref); if(!a) return R(false,{error:'File not found.'}); const {err}=guard(a.guard,'downloadGuardDocument'); if(err) return err; if(a.by!==me().id) return R(false,{error:'This file belongs to another user.'}); if(a.expires<at) return R(false,{error:'The file has expired.'}); mutate(()=>audit('download','Archive '+ref,null,{by:me().email})); return R(true,{archive:a}) } return R(false,{error:'Unknown file.'}) }
export function purgeExpired(at=new Date().toISOString()){ let n=0; mutate(s=>{ for(const k of ['archives','exportJobs']){ const before=(s.data[k]||[]).length; s.data[k]=(s.data[k]||[]).filter(x=>x.expires>=at); n+=before-s.data[k].length } if(n) audit('delete','Expired temporary files',null,{n}) }); return n }

export function p2fSeed(st){
  st.data.salaryBands=[{category:'Civilian',from:32000,to:38000},{category:'Army',from:35000,to:42000},{category:'Police',from:34000,to:40000},{category:'Mujahid',from:33000,to:39000}]
  st.data.iqrarWordings=[{version:1,text:'I undertake to follow the standing orders of the company.',at:'2026-09-01',by:'System'}]; st.data.archives=[]; st.data.verifRequests=st.data.verifRequests||[]
  st.data.guards.forEach((g,i)=>{ g.relatives=g.relatives||[{relation:'Father',name:'Abdul '+(i+1)},{relation:'Brother',name:'Kashif '+(i+1)}]; g.cases=g.cases||[] })
  st.settings.cardValidDays={value:365,min:30,max:1825,label:'Employment card validity (days)'}
  st.settings.verifOverdueDays={value:30,min:1,max:365,label:'Verification request overdue after (days)'}
}
