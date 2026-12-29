import React, { useState } from 'react'
import { useStore, rows, userLabel, me } from '../store.js'
import { today } from '../core.js'
import { toast, Fld } from '../ui.jsx'
import { Act, Table, Btn, sel } from './Phase2.jsx'
import * as Q from '../p6.js'
import { saveTable } from '../xlsx.js'
import { noPhase } from '../review.js'

const say=(r,ok='Done.')=>{ if(!r) return false; if(r.ok===false){ toast(r.error,true); return false } toast(ok); return true }
const save=(name,text)=>saveTable(name,text).catch(e=>toast(e.message,true))
const items=(e,q)=>{ const r=Q.lookup(e,q); return r.ok?r.items:[] }
const OPTS={shift:['Day','Night'],role:['CPO','Supervisor','Guard','SO','ASO','LSO','CCTV','Receptionist'],kind:['Guards','Hired','Terminated','Verified'],tab:Object.keys(Q.GCD_TABS),level:['detailed','summary'],view:['own','live','history','all'],status:['recovered','partial','not recovered']}
const LOOK={office:'offices',client:'clients',branch:'branches',manager:'managers',supervisor:'supervisors',user:'users'}
const LABEL={office:'Regional office',client:'Client',branch:'Branch',manager:'Manager',supervisor:'Supervisor',user:'User',shift:'Shift',role:'Role',kind:'Report',tab:'Tab',level:'Level',view:'View',status:'Recovery',rotation:'Rotation limit (days)',shortOnly:'Shortfalls only'}

function Result({r}){ return <><p className="small muted">{noPhase(r.grain)} · {noPhase(r.basis)} · calculated {r.at.slice(0,19).replace('T',' ')} · offices {r.scope.join(', ')}</p>{(r.notes||[]).map(n=><p key={n} className="small muted">{n}</p>)}
  {r.summary&&<p className="small">{r.summary.map(([t,n])=>`${t}: ${n}`).join(' · ')}</p>}{r.totals&&<p className="small">{Object.entries(r.totals).map(([k,v])=>`${k}: ${typeof v==='object'?Object.entries(v).map(([a,b])=>a+' '+b).join(', '):v}`).join(' · ')}</p>}
  {(r.sheets?Object.entries(r.sheets):[['',r]]).map(([name,s])=><div key={name}>{name&&<h3>{name}</h3>}<Table cols={s.cols.map((c,i)=>[c,x=>x[i]])} data={s.rows}/></div>)}<p className="small muted">{r.rows.length} row(s)</p></> }
function Report({code}){ const d=Q.REPORTS[code]; const [f,setF]=useState({date:today(),month:today().slice(0,7),start:'2026-10-01',end:today(),preset:'custom'}); const [res,setRes]=useState(null)
  const set=(k,v)=>setF({...f,[k]:v})
  const go=()=>{ const r=Q.runReport(code,f); if(say(r,'Report ready.')) setRes(r); else setRes(null) }
  const choice=(k)=>LOOK[k]?items(LOOK[k],{clients:f.client,offices:f.office}).map(i=>[i.id,i.name]):(OPTS[k]||[]).map(x=>[x,x])
  return <div className="card"><h3>{d.title}</h3><p className="small muted">{noPhase(d.basis)}</p><div className="row" style={{flexWrap:'wrap',alignItems:'flex-end'}}>
    {d.period&&<><Fld label="Preset"><select value={f.preset} onChange={e=>setF({...f,preset:e.target.value,...(Q.preset(e.target.value)||{})})}>{Q.PRESETS.map(p=><option key={p}>{p}</option>)}</select></Fld><Fld label="Start date"><input type="date" value={f.start} onChange={e=>setF({...f,start:e.target.value,preset:'custom'})}/></Fld><Fld label="End date"><input type="date" value={f.end} onChange={e=>setF({...f,end:e.target.value,preset:'custom'})}/></Fld></>}
    {d.date&&<Fld label="Date"><input type="date" value={f.date} onChange={e=>set('date',e.target.value)}/></Fld>}{d.month&&<Fld label="Month"><input type="month" value={f.month} onChange={e=>set('month',e.target.value)}/></Fld>}
    {d.filters.filter(k=>LABEL[k]).map(k=>k==='shortOnly'?<label key={k}><input type="checkbox" checked={!!f[k]} onChange={e=>set(k,e.target.checked)}/> {LABEL[k]}</label>:k==='rotation'?<Fld key={k} label={LABEL[k]}><input type="number" value={f[k]||''} onChange={e=>set(k,e.target.value)}/></Fld>:<Fld key={k} label={LABEL[k]}><select value={f[k]??''} onChange={e=>set(k,['manager','supervisor','user'].includes(k)&&e.target.value?+e.target.value:e.target.value)}>{!['kind','tab','level','view'].includes(k)&&<option value="">All</option>}{choice(k).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Fld>)}
    <button className="btn" onClick={go}>Run</button><button className="btn sec" onClick={()=>{ const r=Q.exportReport(code,f); if(say(r,'Export stored.')) save(code+'.csv',r.rec.csv) }}>Export</button><button className="btn sec" onClick={()=>window.print()}>Print</button></div>
    {res&&<Result r={res}/>}</div> }
function Exports(){ const a=Q.myArtefacts(); return <><h3>My stored exports</h3><Table cols={[['Report','title'],['At','at'],['Rows','rows'],['Checksum','checksum'],['State','state']]} data={a} actions={x=><button className="btn lt sm" onClick={()=>{ const r=Q.download(x._id); if(say(r,'Downloaded.')) save(x.kind+'.csv',r.csv) }}>Download</button>}/></> }
function Schedules(){ return <><Act title="Scheduled report" fields={[{k:'name',label:'Name'},sel('type','Type',Q.scheduleTypes().map(c=>[c,Q.REPORTS[c].title])),sel('region','Region',items('offices').map(i=>i.id),{blank:true}),sel('category','Inventory category',['Uniform','Weapon','Equipment'],{blank:true}),sel('frequency','Frequency',Q.FREQUENCIES),{k:'time',label:'Time',def:'08:00'},sel('format','Format',['CSV','PDF']),{k:'to',label:'Recipients (comma separated)',def:me().email}]} run={x=>Q.saveSchedule({...x,recipients:x.to.split(',')})}/>
  <Table cols={[['Name','name'],['Type','type'],['Frequency','frequency'],['Time','time'],['Status','status'],['Recipients',s=>s.recipients.map(r=>r.address+(r.active?'':' (off)')).join(', ')],['Owner',s=>userLabel(s.owner)]]} data={Q.schedules()} actions={s=><><Btn on={()=>Q.runSchedule(s._id)}>Run now</Btn> <Btn on={()=>Q.saveSchedule({...s,status:s.status==='Active'?'Paused':'Active'})}>{s.status==='Active'?'Pause':'Resume'}</Btn> <Btn on={()=>Q.saveSchedule({...s,recipients:s.recipients.map(r=>({...r,active:!r.active}))})}>Toggle recipients</Btn></>}/>
  <h3>Runs</h3><Table cols={[['At','at'],['Report','name'],['Outcome','outcome'],['Recipients',r=>r.recipients.map(x=>x.address+': '+x.outcome).join('; ')]]} data={Q.scheduleRuns()} actions={r=>r.file&&<button className="btn lt sm" onClick={()=>save(r.name+'.csv',r.file)}>Stored file</button>}/></> }
function Lookups(){ const [e,setE]=useState('clients'); const r=Q.lookup(e); return <><div className="card"><h3>Filter lookups</h3><select value={e} onChange={x=>setE(x.target.value)}>{['clients','branches','managers','supervisors','users','offices'].map(k=><option key={k}>{k}</option>)}</select>{r.ok?<Table cols={[['Name','name'],['Identifier','id']]} data={r.items}/>:<p className="err">{r.error}</p>}</div><Report key="CHN" code="CHN"/><Report key="DUR" code="DUR"/></> }
export default function ReportWs({m}){ useStore(); if(m.code==='SCH') return <Schedules/>; if(m.code==='FLK') return <Lookups/>; if(m.code==='RPT') return <><p>Each report checks its permission, is limited to your offices, states its grain and basis, and exports through one stored mechanism.</p><Table cols={[['Report','title'],['Permission',r=>r.perm||'own or all sessions'],['Grain','grain'],['Basis',r=>noPhase(r.basis)]]} data={Object.values(Q.REPORTS).map(r=>({...r,_id:r.code}))}/><Exports/></>
  return Q.REPORTS[m.code]?<><Report key={m.code} code={m.code}/><Exports/></>:<p>No report definition.</p> }
