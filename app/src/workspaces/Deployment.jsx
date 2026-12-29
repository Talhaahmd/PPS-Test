import React, { useState } from 'react'
import { useStore, me, can, live, byId, nameOfRef, myOffices, mutate, get, userLabel, setting, audit } from '../store.js'
import { DESIGNATIONS, today } from '../core.js'
import { runGate, createDeployment, readiness, READINESS_DEFAULT } from '../engines.js'
import { revoke, softDelete, insuredReasons } from '../p2c.js'
import { activeHid, ratePanel } from '../p2b.js'
import { Pill, Fld, toast, Modal } from '../ui.jsx'

export function GateSimulator(){
  const st=useStore(); const u=me()
  const guards=live('guards').filter(g=>myOffices().includes(g._office))
  const [f,setF]=useState({guardId:'',branchId:'',deployedAs:'',shift:'Day',date:today(),extra:false,revokeDate:'',reason:''})
  const set=(k,v)=>setF(p=>({...p,[k]:v}))
  const g=byId('guards',f.guardId)
  const res=f.guardId&&f.branchId?runGate({...f,deployedAs:f.deployedAs||g?.Designation}):null
  const branches=live('branches').filter(b=>myOffices().includes(b['Regional Office']))
  const go=()=>{ const r=createDeployment({...f,deployedAs:f.deployedAs||g?.Designation,overrideReason:f.reason}); if(!r.ok) toast(r.error,true); else { toast('Deployment saved. Audit entry written.'); set('guardId','') } }
  const warns=res?.checks.filter(c=>c.result==='warn').length||0
  return <div className="card"><h3>Deployment screen and consolidated gate</h3>
    <p className="small muted">One gate on every path<span className="ref"> (CF-P2-30, CF-P2-31)</span>: location and policy checks plus guard readiness. Each check shows Pass, Warn or Fail; a Fail blocks the save; a Warn needs a written reason.</p>
    <div className="grid g4">
      <Fld label="Guard" req><select value={f.guardId} onChange={e=>set('guardId',e.target.value)}><option value="">— select —</option>{guards.map(x=><option key={x._id} value={x._id}>{x['Secure Ops ID']} · {x['Full Name']} · {x._status}</option>)}</select></Fld>
      <Fld label="Branch" req><select value={f.branchId} onChange={e=>set('branchId',e.target.value)}><option value="">— select —</option>{branches.map(x=><option key={x._id} value={x._id}>{nameOfRef('clients',x.Client)} · {x['Branch Name']}</option>)}</select></Fld>
      <Fld label="Deployed As" req><select value={f.deployedAs||g?.Designation||''} onChange={e=>set('deployedAs',e.target.value)}>{DESIGNATIONS.map(d=><option key={d}>{d}</option>)}</select></Fld>
      <Fld label="Shift"><select value={f.shift} onChange={e=>set('shift',e.target.value)}><option>Day</option><option>Night</option></select></Fld>
      <Fld label="Deployment Date" req><input type="date" value={f.date} onChange={e=>set('date',e.target.value)}/></Fld>
      <Fld label="Extra guard"><label><input type="checkbox" checked={f.extra} onChange={e=>set('extra',e.target.checked)}/> Posted against a demand</label></Fld>{f.extra&&<Fld label="Revoke date" req><input type="date" value={f.revokeDate} onChange={e=>set('revokeDate',e.target.value)}/></Fld>}
    </div>
    {f.branchId&&g&&(()=>{ const q=ratePanel({branch:f.branchId,guardType:f.deployedAs||g.Designation,date:f.date}); return <p className="small"><b>Rate:</b> {!q.ok?q.error:q.hidden?'Rate found':`base ${q.base} · overtime ${q.overtime}${q.overtimeDerived?' (derived)':''} · extra hours ${q.extraHours} · post allowance ${q.postAllowance}`}</p> })()}{res&&<><div className="tw"><table className="tb"><thead><tr><th>Check</th><th>Result</th><th>Detail</th><th className="ref">FRD</th></tr></thead><tbody>{res.checks.map(c=><tr key={c.id}><td>{c.label}</td><td><Pill v={c.result==='pass'?'Pass':c.result==='warn'?'Warn':'Fail'}/></td><td>{c.msg}</td><td data-ref="1" className="small muted">{c.fr}</td></tr>)}</tbody></table></div>
      {warns>0&&res.ok&&<Fld label="Reason for proceeding with warnings" req><input value={f.reason} onChange={e=>set('reason',e.target.value)}/></Fld>}
      <div className="row" style={{marginTop:8}}><button className="btn" disabled={!res.ok||(warns>0&&!f.reason.trim())} onClick={go}>Deploy guard</button>{!res.ok&&<span className="pill bad">Blocked by the gate</span>}{res.ok&&<span className="pill ok">Gate passed{warns?` with ${warns} warning(s)`:''}</span>}</div></>}
  </div>
}
export function DeploymentList(){
  useStore(); const [a,setA]=useState(null); const [reason,setReason]=useState(''); const [end,setEnd]=useState(today()); const [ins,setIns]=useState('')
  const list=live('deployments').filter(d=>myOffices().includes(d._office))
  const act=()=>{ const r=a.k==='revoke'?revoke(a.d._id,end,reason,{insuredReason:ins}):softDelete(a.d._id,reason); if(!r.ok) toast(r.error,true); else { toast(a.k==='revoke'?'Deployment revoked.'+(r.posted?.length?' Posted payroll months '+r.posted.join(', ')+' will get an adjustment.':''):'Deployment deleted (recoverable).'); setA(null); setReason('') } }
  return <div className="card"><h3>Deployments ({list.length})</h3><div className="tw"><table className="tb"><thead><tr><th>Guard</th><th>Client</th><th>Branch</th><th>As</th><th>Shift</th><th>From</th><th>To</th><th>Status</th><th></th></tr></thead><tbody>{list.slice(0,40).map(d=><tr key={d._id}><td>{nameOfRef('guards',d.Guard)}</td><td>{nameOfRef('clients',d.Client)}</td><td>{nameOfRef('branches',d.Branch)}</td><td>{d['Deployed As']}</td><td>{d.Shift}</td><td>{d['Deployment Date']}</td><td>{d['End Date']||'—'}</td><td><Pill v={d._status}/></td><td>{d._status==='Open'&&<button className="btn lt sm" onClick={()=>setA({k:'revoke',d})}>Revoke</button>} <button className="btn lt sm" onClick={()=>setA({k:'delete',d})}>Delete</button></td></tr>)}</tbody></table></div>
    {a&&<Modal title={a.k==='revoke'?'Revoke deployment':'Delete deployment'} onClose={()=>setA(null)}>{a.k==='revoke'&&<Fld label="End date" req><input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></Fld>}{a.k==='revoke'&&activeHid(a.d.Guard)&&<Fld label="Insured revoking reason" req><select value={ins} onChange={e=>setIns(e.target.value)}><option value="">—</option>{insuredReasons().map(x=><option key={x}>{x}</option>)}</select></Fld>}<Fld label="Reason" req><input value={reason} onChange={e=>setReason(e.target.value)}/></Fld><button className="btn" onClick={act}>Confirm</button></Modal>}
  </div>
}
export function ReadinessSettings(){
  useStore(); const rd=readiness(); const w=can('manageSystemSettings')
  const set=(k,v)=>mutate(s=>{ s.data.readiness={...rd,[k]:v}; audit('update','Readiness mode '+k,{mode:rd[k]||READINESS_DEFAULT[k]},{mode:v}) })
  return <div className="card"><h3>Deployment readiness modes<span className="ref"> (FR-DGX-03)</span></h3><p className="small muted">Each pre-deployment item is set to Enforce (blocks), Warn (needs a reason) or Record only. <span className="ref">The default follows Module 2B.14 until PPS answers O-31.</span> Law-enforcement verifications required: <b>{setting('minLawVerifications')}</b> (System Settings).</p>
    <table className="tb"><thead><tr><th>Item</th><th>Mode</th></tr></thead><tbody>{Object.keys(READINESS_DEFAULT).map(k=><tr key={k}><td>{k}</td><td><select disabled={!w} value={rd[k]||READINESS_DEFAULT[k]} onChange={e=>set(k,e.target.value)}>{['Enforce','Warn','Record only'].map(x=><option key={x}>{x}</option>)}</select></td></tr>)}</tbody></table>{!w&&<p className="small muted">Changing a mode needs manageSystemSettings.</p>}</div>
}
export default function DeploymentWs({m}){
  return <div><GateSimulator/><DeploymentList/>{m.id==='2:2B.14'&&<ReadinessSettings/>}</div>
}
