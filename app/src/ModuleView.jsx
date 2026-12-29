import React, { useState } from 'react'
import { MODBYID, FRD_FILE, PHASES, cfsOf } from './core.js'
import { useStore, canRead, mutate } from './store.js'
import { fieldsOf, noRecords, noRecordsNote } from './schema.js'
import { SrcTag, CfBadge, CfList, OiBadge, FrdBar, Denied } from './ui.jsx'
import { WORKSPACES } from './workspaces/index.jsx'
import { coverOf } from './tests.js'
import { FD } from './fieldsFD.js'
import { Records } from './Records.jsx'
import { useReview } from './review.js'

class Guarded extends React.Component{ constructor(p){ super(p); this.state={err:null} } static getDerivedStateFromError(err){ return {err} } render(){ return this.state.err?<div className="card"><h3>This screen failed to load</h3><p className="err">{this.state.err.message}</p></div>:this.props.children } }
function Requirements({m}){
  const st=useStore(); const [q,setQ]=useState('')
  const set=(id,v)=>mutate(s=>{ s.tests[id]=v })
  const frs=m.frs.filter(f=>!q||(f.id+f.title+f.text).toLowerCase().includes(q.toLowerCase()))
  return <div>
    <div className="row"><input placeholder="Filter requirements…" value={q} onChange={e=>setQ(e.target.value)}/><span className="muted small">Tester status is saved in this browser. "Auto" shows the result of the Test Console for the checks that cover the requirement.</span></div>
    {frs.map(f=>{ const cov=coverOf(f); const t=st.tests[f.id]||''; const auto=cov.length?cov.map(c=>st.autoResults?.[c]).filter(Boolean):[]; const autoState=!cov.length?'manual':auto.length<cov.length?'not run':auto.every(x=>x.ok)?'pass':'fail'
      return <div key={f.id} className={'fr '+(t==='Pass'?'p':t==='Fail'?'f':'')}>
        <div className="row" style={{marginBottom:2}}><h4 style={{margin:0}}>{f.id} — {f.title}</h4><span className="chip">{f.pri}</span><span className="chip gr">FRD p.{f.page}</span><CfList ids={f.cf}/>{f.oi.map(o=><OiBadge key={o} id={o}/>)}<span style={{flex:1}}/><span className="small">Auto: <b>{autoState}</b></span><select value={t} onChange={e=>set(f.id,e.target.value)}><option value="">Not tested</option><option>Pass</option><option>Fail</option></select></div>
        <div className="small">{f.text}</div><div className="small muted"><b>Acceptance:</b> {f.acc}</div>{cov.length>0&&<div className="small muted">Covered by checks: {cov.join(', ')}</div>}
      </div> })}
    {!frs.length&&<p className="muted">No requirements.</p>}
  </div>
}
function RulesTab({m}){
  const cfs=cfsOf(m)
  return <div>
    <div className="card"><h3>Purpose</h3><p>{m.kv.Purpose}</p><p className="small"><b>Users & permissions:</b> {m.kv['Users & permissions']}</p>{m.kv['Screens delivered']&&<p className="small"><b>Screens:</b> {m.kv['Screens delivered']}</p>}{m.kv['Screens / outputs']&&<p className="small"><b>Screens / outputs:</b> {m.kv['Screens / outputs']}</p>}<p className="small muted">Source: {m.kv.Source||'FRD Parwest'} · {FRD_FILE} p.{m.page}</p></div>
    <div className="card"><h3>Business rules</h3>{m.rules.length?<ul>{m.rules.map((r,i)=><li key={i} className="small">{r}</li>)}</ul>:<p className="muted">None listed.</p>}</div>
    <div className="card"><h3>Conflicts in this module</h3>{cfs.length?cfs.map(c=><div key={c} className="small" style={{marginBottom:6}}><CfBadge id={c}/></div>):<p className="muted">None.</p>}</div>
  </div>
}
function FieldsTab({m}){
  const fl=fieldsOf(m)
  return <div><p className="small muted">Field schema used by the Records screen. Source: {m.fsrc==='workbook'?'the phase workbook / document field tables':m.fsrc==='text'?'field names stated in the requirement text':m.fsrc==='core'?'core master':FD[m.id]?'curated from the requirement text of this module (the FRD gives no field table; each rule names its FR)':'generic fields (the FRD gives no field list for this module)'}.</p>
    <div className="tw"><table className="tb"><thead><tr><th>Field</th><th>Kind</th><th>Mandatory</th><th>Rule</th></tr></thead><tbody>{fl.map(f=><tr key={f.name}><td>{f.name}</td><td>{f.kind}</td><td>{f.req?'Yes':'No'}</td><td>{f.rule}</td></tr>)}</tbody></table></div></div>
}
export default function ModuleView({id}){
  const m=MODBYID[id]; const [tab,setTab]=useState(WORKSPACES[id]?'Workspace':'Records'); useStore(); const review=useReview()
  if(!m) return <p>Module not found.</p>
  const WS=WORKSPACES[id]
  const tabs=review?[...(WS?['Workspace']:[]),'Records','Requirements','Rules & conflicts','Fields']:[...(WS?['Workspace']:[]),...(WS&&noRecords(m)?[]:['Records'])]
  const cur=tabs.includes(tab)?tab:tabs[0]
  return <div>
    <p className="crumb">{m.phase===0?'Access and users':PHASES[m.phase]?.[2]}</p>
    <h2 className="t">{review?m.title:m.title.replace(/ \(sub-phase.*\)/,'')}</h2>
    <FrdBar m={m}/>
    {tabs.length>1&&<div className="tabs">{tabs.map(t=><button key={t} className={cur===t?'on':''} onClick={()=>setTab(t)}>{t}{t==='Requirements'?` (${m.frs.length})`:''}</button>)}</div>}
    {cur==='Workspace'&&WS&&(canRead(m)?<><SrcTag m={m} what="this workspace"/><Guarded key={id}><WS m={m}/></Guarded></>:<Denied what={m.title}/>)}
    {cur==='Records'&&(noRecords(m)?<div className="card"><h3>No records of its own</h3><p className="ref">{noRecordsNote(m)}</p>{!review&&<p>Nothing is stored on this screen.</p>}<p className="small muted ref">This is the FRD's own design for this module (see Rules & conflicts), not a gap in the prototype.</p></div>:<Records m={m}/>)}
    {cur==='Requirements'&&<Requirements m={m}/>}
    {cur==='Rules & conflicts'&&<RulesTab m={m}/>}
    {cur==='Fields'&&<FieldsTab m={m}/>}
  </div>
}
