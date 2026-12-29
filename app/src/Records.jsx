import React, { useState, useMemo } from 'react'
import { MODBYID, CORE, OFFICES, CITY_OFFICE, FRD_FILE, modTitle, FRBYID, permsInText } from './core.js'
import { useStore, me, can, canRead, canWrite, mutate, get, rows, live, byId, dataKeyOf, userLabel, usersByRoleType, nameOfRef, myOffices, audit, setting } from './store.js'
import { fieldsOf, listCols, statusList, hasApproval } from './schema.js'
import { canSeeRates, RATE_FIELDS } from './p1.js'
import { saveRecord, deleteRecord, restoreRecord, changeStatus, importRows, exportRows, visibleRows } from './ops.js'
import { SrcTag, Modal, Fld, Pill, CfList, CfBadge, OiBadge, FrdBar, Paginator, csvDownload, parseCsv, toast, Denied } from './ui.jsx'
import { readRows } from './xlsx.js'
import { useNewLook } from './look.js'
import { Icon, initials } from './NewLook.jsx'

export function display(f,v,st){
  if(v==null||v==='') return <span className="muted">—</span>
  if(f.kind==='bool') return v?'Yes':'No'
  if(f.kind==='file') return <span className="chip">📎 {v.name}</span>
  if(f.kind==='multi') return (v||[]).join(', ')
  if(f.kind==='user') return userLabel(v)||String(v)
  if(f.kind==='ref'||/^ref:/.test(f.kind)){ const k=f.kind==='ref'?f.ref:f.kind.split(':')[1]; return k==='contracts'?(()=>{ const c=byId('contracts',v); return c?nameOfRef('clients',c.Client)+' · '+c['Contract Type']:v })():nameOfRef(k,v)||String(v) }
  if(f.kind==='number') return Number(v).toLocaleString('en-PK')
  if(/status/i.test(f.name)) return <Pill v={v}/>
  return String(v)
}
function refOptions(f){
  const k=f.kind==='ref'?f.ref:f.kind.split(':')[1]
  const scope=(r)=>!r._office||myOffices().includes(r._office)
  if(k==='contracts') return live('contracts').filter(scope).map(c=>[c._id,nameOfRef('clients',c.Client)+' · '+c['Contract Type']])
  if(k==='clientTypes') return live('clientTypes').map(c=>[c.Name,c.Name])
  return live(k).filter(scope).map(r=>[r._id,(k==='guards'?r['Secure Ops ID']+' · ':'')+nameOfRef(k,r._id)])
}
export function Input({f,v,set}){
  if(f.kind==='bool') return <label><input type="checkbox" checked={!!v} onChange={e=>set(e.target.checked)}/> Yes</label>
  if(f.kind==='textarea') return <textarea rows={3} value={v||''} onChange={e=>set(e.target.value)}/>
  if(f.kind==='date') return <input type="date" value={v||''} onChange={e=>set(e.target.value)}/>
  if(f.kind==='number') return <input type="number" step="any" value={v??''} onChange={e=>set(e.target.value===''?'':e.target.value)}/>
  if(f.kind==='multi') return <div>{(f.opts||[]).map(o=><label key={o} style={{marginRight:10}}><input type="checkbox" checked={(v||[]).includes(o)} onChange={e=>set(e.target.checked?[...(v||[]),o]:(v||[]).filter(x=>x!==o))}/> {o}</label>)}</div>
  if(f.kind==='select') return <select value={v||''} onChange={e=>set(e.target.value)}><option value="">— select —</option>{(f.opts||[]).map(o=><option key={o}>{o}</option>)}</select>
  if(f.kind==='user'){ const l=f.roleType?usersByRoleType(f.roleType):get().users.filter(u=>u.active); return <select value={v||''} onChange={e=>set(e.target.value===''?'':Number(e.target.value))}><option value="">— select —</option>{l.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select> }
  if(f.kind==='ref'||/^ref:/.test(f.kind)){ const o=refOptions(f); return <select value={v||''} onChange={e=>set(e.target.value)}><option value="">— select —</option>{o.map(([id,l])=><option key={id} value={id}>{l}</option>)}</select> }
  if(f.kind==='file'){ return <div><input type="file" onChange={e=>{ const x=e.target.files[0]; if(!x) return; const ext=(x.name.split('.').pop()||'').toLowerCase(); const mb=x.size/1048576; if(!['pdf','jpg','jpeg','png'].includes(ext)){ toast('Only PDF, JPG or PNG files are accepted.',true); e.target.value=''; return } if(mb>setting('maxFileMB')){ toast(`File is larger than ${setting('maxFileMB')} MB.`,true); e.target.value=''; return } set({name:x.name,size:Math.max(1,Math.round(x.size/1024))+' KB',mock:true}) }}/>{v&&<div className="small">Attached (mock): {v.name} · {v.size}</div>}</div> }
  return <input type="text" value={v||''} onChange={e=>set(e.target.value)} placeholder={f.kind==='cnic'?'35202-1234567-1':f.kind==='phone'?'+92-300-1234567':''}/>
}
export function RecordForm({m,rec,isNew,onDone}){
  const fl=fieldsOf(m); const [v,setV]=useState({...rec}); const [errs,setErrs]=useState({}); const [top,setTop]=useState('')
  const submit=()=>{
    const r={...v}; r._office=r['Regional Office']||r.Office||CITY_OFFICE[r['Branch City']||r.City]||r._office||me().office
    if(r.Guard){ const g=byId('guards',r.Guard); if(g) r._office=g._office } else if(r.Branch&&!r['Regional Office']){ const b=byId('branches',r.Branch); if(b) r._office=b['Regional Office'] }
    const res=saveRecord(m,r,{isNew}); if(!res.ok){ setErrs(res.errs||{}); setTop(res.error||''); toast(res.error||'Not saved',true); return }
    toast(isNew?'Record created.':'Record updated.'); onDone(res.rec)
  }
  return <Modal title={(isNew?'New ':'Edit ')+m.title} onClose={()=>onDone(null)} wide><SrcTag m={m}/>
    {top&&<div className="err" style={{marginBottom:8}}>{top}</div>}
    <div className="grid g2">{fl.map(f=><Fld key={f.name} label={f.name} req={f.req} err={errs[f.name]} hint={f.rule&&!/^FR-/.test(f.rule)?f.rule.slice(0,120):''}><Input f={f} v={v[f.name]} set={x=>setV(p=>({...p,[f.name]:x}))}/></Fld>)}</div>
    <div className="row"><button className="btn" onClick={submit}>Save</button><button className="btn sec" onClick={()=>onDone(null)}>Cancel</button></div>
  </Modal>
}
export function ImportDialog({m,onClose}){
  const fl=fieldsOf(m); const [text,setText]=useState(''); const [res,setRes]=useState(null)
  const template=()=>csvDownload(m.code+'_template.csv',fl.map(f=>f.name),[])
  const stage=()=>{ const t=parseCsv(text); if(t.length<2){ toast('The file has no data rows.',true); return } const r=importRows(m,t[0].map(x=>x.trim()),t.slice(1)); setRes(r); if(!r.ok) toast(r.error,true) }
  const commit=()=>{ const t=parseCsv(text); const r=importRows(m,t[0].map(x=>x.trim()),t.slice(1),{commit:true}); toast(`${r.good} rows imported, ${r.bad} rejected. Batch recorded in the audit log.`); onClose() }
  return <Modal title={'Bulk import — '+m.title} onClose={onClose} wide><SrcTag m={m}/>
    <p className="small muted">Staged import: upload an .xlsx in the published template (or paste CSV text); preview each row; valid rows are committed, the rest are returned in an error report. A header that differs from the template rejects the whole sheet.</p>
    <div className="row"><button className="btn sec sm" onClick={template}>Download template</button><input type="file" accept=".xlsx,.csv" onChange={async e=>{ const x=e.target.files[0]; if(!x) return; try{ setText((await readRows(x)).map(r=>r.map(c=>/[",\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c).join(',')).join('\n')) }catch(err){ toast(err.message,true) } }}/></div>
    <textarea rows={6} style={{width:'100%'}} value={text} onChange={e=>setText(e.target.value)} placeholder={fl.map(f=>f.name).join(',')}/>
    <div className="row"><button className="btn" onClick={stage} disabled={!text}>Preview</button></div>
    {res&&res.ok&&<><p><b>{res.good}</b> valid, <b>{res.bad}</b> with errors.</p><div className="tw"><table className="tb"><thead><tr><th>Line</th><th>Result</th></tr></thead><tbody>{res.staged.map(s=><tr key={s.line}><td>{s.line}</td><td>{s.errs.length?<span className="pill bad">{s.errs.join(' · ')}</span>:<span className="pill ok">Valid</span>}</td></tr>)}</tbody></table></div>
      <div className="row" style={{marginTop:8}}><button className="btn" disabled={!res.good} onClick={commit}>Commit {res.good} valid rows</button>{res.bad>0&&<button className="btn sec" onClick={()=>csvDownload('error_report.csv',['Line','Errors'],res.staged.filter(s=>s.errs.length).map(s=>[s.line,s.errs.join('; ')]))}>Download error report</button>}</div></>}
  </Modal>
}
const plainOf=(f,v)=>{ if(v==null) return ''; if(f.kind==='user') return userLabel(v)||''; if(f.kind==='ref'||/^ref:/.test(f.kind)) return nameOfRef(f.kind==='ref'?f.ref:f.kind.split(':')[1],v)||String(v); if(typeof v==='object') return JSON.stringify(v); return String(v) }
const plain=(fl,r)=>(fl.map(f=>plainOf(f,r[f.name])).join(' ')+' '+r._status+' '+r._office).toLowerCase()
const maskRate=(m,f)=>m.id==='1:7'&&RATE_FIELDS.includes(f.name)&&!canSeeRates()
export function Records({m}){
  useStore(); const newLook=useNewLook()
  const fl=fieldsOf(m); const cols=listCols(m,fl).map(n=>fl.find(f=>f.name===n)).filter(Boolean)
  const [q,setQ]=useState(''),[stf,setStf]=useState(''),[off,setOff]=useState(''),[del,setDel]=useState(false),[page,setPage]=useState(1)
  const [form,setForm]=useState(null),[view,setView]=useState(null),[act,setAct]=useState(null),[imp,setImp]=useState(false)
  const u=me(); const w=canWrite(m); const sl=statusList(m)
  const all=visibleRows(m,u,{deleted:del})
  const list=all.filter(r=>(!stf||r._status===stf)&&(!off||r._office===off)&&(!q||plain(fl,r).includes(q.toLowerCase())))
  const per=10; const pageRows=list.slice((page-1)*per,page*per)
  const doExport=(asCsv)=>{ const r=exportRows(m,list); if(!r.ok){ toast(r.error,true); return } if(r.queued){ toast('Large export queued; it will appear in Export history.'); return } csvDownload(m.code+'_export.csv',fl.map(f=>f.name),list.map(x=>fl.map(f=>{ const v=x[f.name]; return f.kind==='user'?userLabel(v):/^ref/.test(f.kind)?nameOfRef(f.kind==='ref'?f.ref:f.kind.split(':')[1],v):v })),asCsv); toast('Exported '+list.length+' rows (audited).') }
  const op=(res,ok)=>{ if(!res.ok) toast(res.error,true); else { toast(ok); setAct(null) } }
  if(!canRead(m)) return <Denied what={m.title}/>
  return <div>
    {newLook?<div className="nl-head"><input placeholder="Search…" value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/><select value={stf} onChange={e=>{setStf(e.target.value);setPage(1)}}><option value="">All statuses</option>{[...new Set([...sl,...all.map(r=>r._status)].filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select>
      <select value={off} onChange={e=>setOff(e.target.value)}><option value="">All my offices</option>{myOffices().map(o=><option key={o}>{o}</option>)}</select>
      {w&&<label className="small"><input type="checkbox" checked={del} onChange={e=>{setDel(e.target.checked);setPage(1)}}/> Deleted</label>}<span className="count">{list.length} record{list.length===1?'':'s'}</span><span style={{flex:1}}/>
      <details className="nl-more"><summary className="btn sec">More</summary><div className="nl-pop" onClick={e=>e.currentTarget.parentNode.open=false}>{w&&<button onClick={()=>setImp(true)}>Bulk import</button>}<button onClick={()=>doExport(true)}>Export CSV</button><button onClick={()=>doExport(false)}>Export .xlsx</button><button onClick={()=>window.print()}>Print</button></div></details>
      {w&&<button className="btn" onClick={()=>setForm({rec:{_office:u.office},isNew:true})}>+ New</button>}</div>:
    <div className="row"><input placeholder="Search…" value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/><select value={stf} onChange={e=>{setStf(e.target.value);setPage(1)}}><option value="">All statuses</option>{[...new Set([...sl,...all.map(r=>r._status)].filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select>
      <select value={off} onChange={e=>setOff(e.target.value)}><option value="">All my offices</option>{myOffices().map(o=><option key={o}>{o}</option>)}</select>
      {w&&<label className="small"><input type="checkbox" checked={del} onChange={e=>{setDel(e.target.checked);setPage(1)}}/> Deleted</label>}
      <span style={{flex:1}}/>
      {w&&<button className="btn" onClick={()=>setForm({rec:{_office:u.office},isNew:true})}>+ New</button>}
      {w&&<button className="btn sec" onClick={()=>setImp(true)}>Bulk import</button>}
      <button className="btn sec" onClick={()=>doExport(true)}>Export CSV</button><button className="btn sec" onClick={()=>doExport(false)}>Export .xlsx</button><button className="btn sec" onClick={()=>window.print()}>Print</button></div>}
    {!w&&<div className="small muted" style={{marginBottom:6}}>Read-only: your role has no write permission for this module ({(m.perms||[]).join(', ')||'none listed'}).</div>}
    <div className="tw"><table className="tb"><thead><tr>{cols.map(c=><th key={c.name}>{c.name}</th>)}<th>Status</th><th>Office</th><th></th></tr></thead>
      <tbody>{pageRows.map(r=><tr key={r._id}>{cols.map(c=><td key={c.name}>{maskRate(m,c)?'Restricted':newLook&&/^(Full |Client |Branch )?Name$/.test(c.name)&&r[c.name]?<span className="who-cell"><span className="av">{initials(r[c.name])}</span><span>{r[c.name]}</span></span>:display(c,r[c.name])}</td>)}<td><Pill v={r._status}/></td><td>{r._office}</td>
        {newLook?<td className="acts">{[['view','View',()=>setView(r),true],['edit','Edit',()=>setForm({rec:{...r},isNew:false}),w&&!r._deleted],['swap','Change status',()=>setAct({r,kind:'status'}),w&&!r._deleted],['trash','Delete',()=>setAct({r,kind:'delete'}),w&&!r._deleted],['undo','Restore',()=>op(restoreRecord(m,r._id),'Restored.'),w&&r._deleted]].filter(x=>x[3]).map(([i,l,f])=><button key={l} title={l} aria-label={l} onClick={f}><Icon n={i} s={16}/></button>)}</td>:
          <td style={{whiteSpace:'nowrap'}}><button className="btn lt sm" onClick={()=>setView(r)}>View</button>{w&&!r._deleted&&<> <button className="btn lt sm" onClick={()=>setForm({rec:{...r},isNew:false})}>Edit</button> <button className="btn lt sm" onClick={()=>setAct({r,kind:'status'})}>Status</button> <button className="btn lt sm" onClick={()=>setAct({r,kind:'delete'})}>Delete</button></>}{w&&r._deleted&&<> <button className="btn lt sm" onClick={()=>op(restoreRecord(m,r._id),'Restored.')}>Restore</button></>}</td>}</tr>)}
        {!pageRows.length&&<tr><td colSpan={cols.length+3} className="muted">No records match.</td></tr>}</tbody></table></div>
    <Paginator n={list.length} page={page} setPage={setPage} per={per}/>
    {form&&<RecordForm m={m} rec={form.rec} isNew={form.isNew} onDone={()=>setForm(null)}/>}
    {imp&&<ImportDialog m={m} onClose={()=>setImp(false)}/>}
    {view&&<Modal title={'Record — '+(view[cols[0]?.name]||view._id)} onClose={()=>setView(null)} wide><table className="tb"><tbody>{fl.map(f=><tr key={f.name}><td style={{width:'30%'}}><b>{f.name}</b></td><td>{maskRate(m,f)?'Restricted':display(f,view[f.name])}</td></tr>)}<tr><td><b>Status</b></td><td><Pill v={view._status}/></td></tr><tr><td><b>Office</b></td><td>{view._office}</td></tr><tr><td><b>Created</b></td><td>{view._created} by {userLabel(view._by)||'System'}</td></tr></tbody></table><h3 style={{marginTop:12}}>History</h3>{(view._hist||[]).length?<table className="tb"><thead><tr><th>When</th><th>By</th><th>From</th><th>To</th><th>Reason</th></tr></thead><tbody>{view._hist.map((h,i)=><tr key={i}><td>{h.at.slice(0,16).replace('T',' ')}</td><td>{h.by}</td><td>{h.from}</td><td>{h.to}</td><td>{h.reason}</td></tr>)}</tbody></table>:<p className="muted">No status changes yet.</p>}</Modal>}
    {act&&<ActDialog m={m} act={act} sl={sl} onClose={()=>setAct(null)} op={op}/>}
  </div>
}
function ActDialog({m,act,sl,onClose,op}){
  const [reason,setReason]=useState(''); const [to,setTo]=useState(sl.find(s=>s!==act.r._status))
  return <Modal title={act.kind==='delete'?'Delete record (soft delete)':'Change status'} onClose={onClose}>
    {act.kind==='status'&&<Fld label="New status" req><select value={to} onChange={e=>setTo(e.target.value)}>{sl.filter(s=>s!==act.r._status).map(s=><option key={s}>{s}</option>)}</select></Fld>}
    <Fld label="Reason" req><textarea rows={2} value={reason} onChange={e=>setReason(e.target.value)}/></Fld>
    <div className="row"><button className="btn" onClick={()=>op(act.kind==='delete'?deleteRecord(m,act.r._id,reason):changeStatus(m,act.r._id,to,reason),act.kind==='delete'?'Deleted (recoverable).':'Status changed and recorded in history.')}>Confirm</button><button className="btn sec" onClick={onClose}>Cancel</button></div></Modal>
}
