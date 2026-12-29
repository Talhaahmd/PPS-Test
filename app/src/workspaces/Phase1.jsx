import React, { useState } from 'react'
import { useStore, me, can, live, rows, byId, usersByRoleType, setting } from '../store.js'
import { today } from '../core.js'
import { Pill, Fld, toast } from '../ui.jsx'
import * as P1 from '../p1.js'

const done=(r,ok='Saved.')=>{ if(r.ok){ toast(ok); return true } toast(r.error||'Refused.',true); return false }
const nm=(id)=>get_users().find(u=>u.id===id)?.name||'—'
import { get } from '../store.js'
import { saveCsv } from '../xlsx.js'
const get_users=()=>get().users

// ---- masters (Modules 2 and 8) ----
export function MastersWs({kinds}){
  useStore(); const [k,setK]=useState(kinds[0]); const [f,setF]=useState({}); const M=P1.MASTERS[k]
  const cols={ cities:['City Name','Province'], taxRates:['Tax Name','Tax Percentage','Effective From'], invoiceHeaders:['Office','Header'], defaultPricing:['Client Type','Guard Type','Equipment','Day','Night'] }[k]||[M.key]
  const free=(c)=>({'Tax Percentage':'number','Effective From':'date',Day:'number',Night:'number'}[c]||'text')
  return <div className="card"><h3>Masters</h3><div className="row">{kinds.map(x=><button key={x} className={'btn sm '+(k===x?'':'sec')} onClick={()=>{ setK(x); setF({}) }}>{P1.MASTERS[x].label}</button>)}</div>
    <div className="row" style={{marginTop:8}}>{cols.map(c=><Fld key={c} label={c}>{c==='Province'?<select value={f[c]||''} onChange={e=>setF({...f,[c]:e.target.value})}><option value=""></option>{P1.masterOptions('provinces').map(p=><option key={p}>{p}</option>)}</select>:<input type={free(c)} value={f[c]??''} onChange={e=>setF({...f,[c]:e.target.value})}/>}</Fld>)}<button className="btn" onClick={()=>{ if(done(P1.masterSave(k,f),'Saved and audited.')) setF({}) }}>{f._id?'Update':'Add'}</button>{f._id&&<button className="btn sec" onClick={()=>setF({})}>Cancel</button>}</div>
    <table className="tb"><thead><tr>{cols.map(c=><th key={c}>{c}</th>)}<th>State</th><th></th></tr></thead><tbody>{rows(k).map(r=><tr key={r._id}>{cols.map(c=><td key={c}>{String(r[c]??'')}</td>)}<td><Pill v={r._status||'Active'}/></td><td><button className="btn lt sm" onClick={()=>setF({...r})}>Edit</button> <button className="btn lt sm" onClick={()=>done(P1.masterActive(k,r._id,r._status==='Inactive'),'Saved.')}>{r._status==='Inactive'?'Activate':'Deactivate'}</button> <button className="btn lt sm" onClick={()=>done(P1.masterDelete(k,r._id),'Deleted.')}>Delete</button></td></tr>)}</tbody></table>
    <p className="small muted">Deleting is refused while a record uses the value<span className="ref"> (FR-INV-03, FR-INV-04, FR-DOC-04)</span>. Every change is audited.</p></div>
}

// ---- coverage checker and expiry alerts (Modules 6, 7) ----
export function CoverageWs(){
  const st=useStore(); const [c,setC]=useState(live('clients')[0]?._id); const [city,setCity]=useState('Lahore'); const [g,setG]=useState('Guard'); const [d,setD]=useState(today())
  const r=P1.coverage(c,city,g,d)
  return <div className="card"><h3>Rate coverage checker</h3><div className="grid g3"><Fld label="Client"><select value={c} onChange={e=>setC(e.target.value)}>{live('clients').map(x=><option key={x._id} value={x._id}>{x['Client Name']}</option>)}</select></Fld><Fld label="City"><select value={city} onChange={e=>setCity(e.target.value)}>{P1.masterOptions('cities').map(x=><option key={x}>{x}</option>)}</select></Fld><Fld label="Guard type"><select value={g} onChange={e=>setG(e.target.value)}>{P1.masterOptions('guardTypes').map(x=><option key={x}>{x}</option>)}</select></Fld><Fld label="Date"><input type="date" value={d} onChange={e=>setD(e.target.value)}/></Fld></div>
    <div className="frdbar"><b>{r.ok?'Rate applies':'No rate applies'}</b><span>{r.why}</span>{r.ok&&P1.canSeeRates()&&<span>Day {r.rate['Day Rate']} · Night {r.rate['Night Rate']}</span>}</div>
    <h4>Expiring within {setting('alertLeadDays')} days</h4><table className="tb"><tbody>{P1.expiringContracts().map(x=><tr key={x._id}><td>Contract</td><td>{x['Contract Name']}</td><td>{x['Contract End']}</td></tr>)}{P1.expiringRates().map(x=><tr key={x._id}><td>Rate</td><td>{x['Rate Name']}</td><td>{x['Rate Expiry Date']}</td></tr>)}{P1.expiringPolicies().map(x=><tr key={x._id}><td>Insurance</td><td>{x['Insurance Name']}</td><td>{x['End Date']}</td></tr>)}</tbody></table></div>
}

// ---- lifecycle and blacklist (Module 11) ----
export function LifecycleWs(){
  const st=useStore(); const [kind,setKind]=useState('client'); const [id,setId]=useState(live('clients')[0]?._id); const [date,setDate]=useState(today()); const [reason,setReason]=useState(''); const [em,setEm]=useState(''); const [why,setWhy]=useState(''); const [at,setAt]=useState(today())
  const list=kind==='client'?live('clients'):live('branches'); const rec=byId(kind==='client'?'clients':'branches',id)
  return <div className="card"><h3>Client and branch lifecycle</h3><div className="grid g3"><Fld label="Subject"><select value={kind} onChange={e=>{ setKind(e.target.value); setId((e.target.value==='client'?live('clients'):live('branches'))[0]?._id) }}><option value="client">Client</option><option value="branch">Branch</option></select></Fld><Fld label="Record"><select value={id} onChange={e=>setId(e.target.value)}>{list.map(x=><option key={x._id} value={x._id}>{x['Client Name']||x['Branch Name']} ({x._status})</option>)}</select></Fld><Fld label="Effective date"><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></Fld></div>
    <Fld label="Reason (optional)"><input value={reason} onChange={e=>setReason(e.target.value)}/></Fld>
    <div className="row"><button className="btn" onClick={()=>done(P1.setEstateStatus(kind,id,'Inactive',{date,reason}),'Deactivated and recorded in the status history.')}>Deactivate</button><button className="btn sec" onClick={()=>done(P1.setEstateStatus(kind,id,'Active',{date,reason}),'Reactivated.')}>Reactivate</button></div>
    {rec&&<table className="tb"><thead><tr><th>Effective</th><th>From</th><th>To</th><th>By</th><th>Reason</th></tr></thead><tbody>{(rec._statusHist||[]).map((h,i)=><tr key={i}><td>{h.date}</td><td>{h.from}</td><td>{h.to}</td><td>{h.by}</td><td>{h.reason}</td></tr>)}</tbody></table>}
    <h4>Client email blacklist</h4><div className="row"><input placeholder="email" value={em} onChange={e=>setEm(e.target.value)}/><input placeholder="reason" value={why} onChange={e=>setWhy(e.target.value)}/><button className="btn" onClick={()=>{ if(done(P1.blacklistAdd(em,why),'Added.')){ setEm(''); setWhy('') } }}>Add</button></div>
    <table className="tb"><tbody>{(st.data.blacklist||[]).map((b,i)=>{ const o=typeof b==='string'?{email:b}:b; return <tr key={i}><td>{o.email}</td><td>{o.reason}</td><td>{o.by}</td><td>{String(o.at||'').slice(0,10)}</td><td><button className="btn lt sm" onClick={()=>done(P1.blacklistRemove(o.email),'Removed and audited.')}>Remove</button></td></tr> })}</tbody></table>
    <h4>Estate at a past date</h4><div className="row"><input type="date" value={at} onChange={e=>setAt(e.target.value)}/><span className="small">{P1.estateAt(at).clients.filter(x=>x[1]==='Active').length} clients and {P1.estateAt(at).branches.filter(x=>x[1]==='Active').length} branches active on {at}</span></div></div>
}

// ---- client documents (Module 12) ----
export function ClientDocsWs(){
  const st=useStore(); const [c,setC]=useState(live('clients')[0]?._id); const [type,setType]=useState('Other'); const [exp,setExp]=useState('')
  const up=(e)=>{ const fs=[...e.target.files].map(f=>({name:f.name,type:f.type,sizeKB:Math.round(f.size/1024)})); const r=P1.uploadDocs(c,type,fs,{expiry:exp}); if(r.ok){ toast(`${r.uploaded} uploaded${r.failed.length?'; failed: '+r.failed.map(x=>x.name+' ('+x.reason+')').join(', '):''}.`,r.failed.length>0) } else toast(r.error,true); e.target.value='' }
  const list=live('m_1:12').filter(x=>x.Client===c)
  return <div className="card"><h3>Client documents</h3><div className="grid g3"><Fld label="Client"><select value={c} onChange={e=>setC(e.target.value)}>{live('clients').map(x=><option key={x._id} value={x._id}>{x['Client Name']}</option>)}</select></Fld><Fld label="Document type"><select value={type} onChange={e=>setType(e.target.value)}>{P1.masterOptions('docTypes').map(x=><option key={x}>{x}</option>)}</select></Fld><Fld label="Expiry date (optional)"><input type="date" value={exp} onChange={e=>setExp(e.target.value)}/></Fld></div>
    <Fld label={`Files (PDF, JPG, PNG, up to ${setting('maxFileMB')} MB each; several allowed)`}><input type="file" multiple onChange={up}/></Fld>
    <div className="row"><button className="btn sec" onClick={()=>{ const r=P1.downloadAllDocs(c); r.ok?toast(`Archive of ${r.count} documents ready (${r.sizeKB} KB), audited.`):toast(r.error,true) }}>Download all</button></div>
    <table className="tb"><thead><tr><th>Type</th><th>File</th><th>Versions</th><th>Expiry</th><th></th></tr></thead><tbody>{list.map(d=><tr key={d._id}><td>{d['Document Type']}</td><td>{typeof d.File==='object'?d.File?.name:d.File}</td><td>{d._files?.length||1}</td><td>{d['Expiry date']||'—'}</td><td><button className="btn lt sm" onClick={()=>{ const r=P1.downloadDoc(d._id); r.ok?toast('Downloaded '+r.file.name+' (audited).'):toast(r.error,true) }}>Download</button> <label className="btn lt sm" style={{cursor:'pointer'}}>Replace<input type="file" hidden onChange={e=>{ const f=e.target.files[0]; if(f) done(P1.replaceDoc(d._id,{name:f.name,type:f.type,sizeKB:Math.round(f.size/1024)}),'Replaced; the previous version is kept.') }}/></label> <button className="btn lt sm" onClick={()=>done(P1.deleteDoc(d._id),'Removed from the list; the file is retained for audit.')}>Delete</button></td></tr>)}</tbody></table>
    {P1.docsExpiring(c).length>0&&<p className="err">Expiring soon: {P1.docsExpiring(c).map(d=>d['Document Type']+' '+d['Expiry date']).join(', ')}</p>}</div>
}

// ---- associations (Module 5) ----
export function AssocWs(){
  const st=useStore(); const clients=live('clients'); const [c,setC]=useState(clients[0]?._id); const [b,setB]=useState(''); const [kind,setKind]=useState('Supervisor'); const [u,setU]=useState(''); const [asAt,setAsAt]=useState(today())
  const brs=live('branches').filter(x=>x.Client===c); const branch=b?byId('branches',b):null; const elig=P1.eligiblePeople(kind,branch?branch['Regional Office']:byId('clients',c)?._office)
  const cur=P1.resolveWho(c,b||null,kind)
  const go=(confirm)=>{ const r=P1.changeAssoc({client:c,branch:b||null,user:u,kind,confirm}); if(r.needsConfirm&&window.confirm('Close the current association and open the new one?')) return go(true); done(r,'Association changed; the old one is closed and dated.') }
  return <div className="card"><h3>Supervisor and manager associations</h3><div className="grid g3"><Fld label="Client"><select value={c} onChange={e=>{ setC(e.target.value); setB('') }}>{clients.map(x=><option key={x._id} value={x._id}>{x['Client Name']}</option>)}</select></Fld><Fld label="Branch (blank = client level)"><select value={b} onChange={e=>setB(e.target.value)}><option value="">Client level</option>{brs.map(x=><option key={x._id} value={x._id}>{x['Branch Name']}</option>)}</select></Fld><Fld label="Role"><select value={kind} onChange={e=>setKind(e.target.value)}><option>Supervisor</option><option>Manager</option></select></Fld></div>
    <div className="row"><Fld label="Eligible people (active, matching Role Type and office)"><select value={u} onChange={e=>setU(e.target.value)}><option value=""></option>{elig.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Fld><button className="btn" onClick={()=>go(false)}>Assign</button><span className="small">Resolves to <b>{cur.user?nm(cur.user)+' ('+cur.level+' level)':cur.message}</b></span></div>
    <h4>History as at <input type="date" value={asAt} onChange={e=>setAsAt(e.target.value)}/></h4><table className="tb"><thead><tr><th>Level</th><th>Role</th><th>Person</th><th>From</th><th>To</th><th></th></tr></thead><tbody>{st.assoc.filter(a=>a.client===c&&(!b||a.branch===b)).map(a=><tr key={a.id} style={{opacity:a.start<=asAt&&(!a.end||a.end>asAt)?1:.45}}><td>{a.branch?'Branch':'Client'}</td><td>{a.kind}</td><td>{nm(a.user)}</td><td>{a.start}</td><td>{a.end||'open'}</td><td>{a.branch&&!a.end&&<button className="btn lt sm" onClick={()=>{ import('../p0.js').then(P=>done(P.revokeAssoc(a.id),'Revoked; the row stays in history.')) }}>Revoke</button>}</td></tr>)}</tbody></table></div>
}

// ---- extra guard demands (Module 10) ----
export function DemandsWs(){
  const st=useStore(); const branches=live('branches'); const [b,setB]=useState(branches[0]?._id); const [f,setF]=useState({note:'',from:today(),to:''})
  return <div className="card"><h3>Extra guard demands</h3><div className="row"><Fld label="Branch"><select value={b} onChange={e=>setB(e.target.value)}>{branches.map(x=><option key={x._id} value={x._id}>{x['Branch Name']}</option>)}</select></Fld><Fld label="Demand note" req><input value={f.note} onChange={e=>setF({...f,note:e.target.value})}/></Fld><Fld label="From"><input type="date" value={f.from} onChange={e=>setF({...f,from:e.target.value})}/></Fld><Fld label="To"><input type="date" value={f.to} onChange={e=>setF({...f,to:e.target.value})}/></Fld><button className="btn" onClick={()=>{ if(done(P1.raiseDemand({branch:b,note:f.note,from:f.from,to:f.to}),'Demand raised.')) setF({...f,note:''}) }}>Raise</button></div>
    <table className="tb"><thead><tr><th>Branch</th><th>Note</th><th>From</th><th>To</th><th>State</th><th></th></tr></thead><tbody>{live('demands').filter(d=>d.Branch===b).map(d=><tr key={d._id}><td>{byId('branches',d.Branch)?.['Branch Name']}</td><td>{d.Note}</td><td>{d.From}</td><td>{d.To}</td><td>{d.Removed?'Withdrawn '+d['Removed On']:'Open'}</td><td>{!d.Removed&&<><button className="btn lt sm" onClick={()=>{ const n=prompt('Amend the note',d.Note); if(n) done(P1.amendDemand(d._id,{Note:n,'Demand Note':n}),'Amended.') }}>Amend</button> <button className="btn lt sm" onClick={()=>done(P1.withdrawDemand(d._id),'Withdrawn; the record is kept.')}>Withdraw</button></>}</td></tr>)}</tbody></table>
    <div className="row"><button className="btn sec" onClick={()=>{ saveCsv('extra-guard-history.csv',P1.extraGuardCsv(b))}}>Export extra guard history (CSV)</button></div></div>
}

// ---- location readiness (Module X5, Module 3) ----
export function ReadinessWs(){
  useStore(); const brs=live('branches'); const [b,setB]=useState(brs[0]?._id); const r=P1.branchReadiness(b)
  return <div className="card"><h3>Location readiness</h3><Fld label="Branch"><select value={b} onChange={e=>setB(e.target.value)}>{brs.map(x=><option key={x._id} value={x._id}>{x['Branch Name']}</option>)}</select></Fld><table className="tb"><tbody>{r.map(x=><tr key={x.label}><td>{x.label}</td><td><Pill v={x.ok?'Pass':'Fail'}/></td></tr>)}</tbody></table><p className="small muted">The same checks the deployment gate runs; fix the gaps here before deploying<span className="ref"> (FR-GAT-06)</span>.</p></div>
}
