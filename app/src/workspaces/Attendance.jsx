import React, { useState } from 'react'
import { useStore, me, can, live, byId, nameOfRef, myOffices, setting } from '../store.js'
import { today } from '../core.js'
import { markAttendance, leaveUsed } from '../engines.js'
import { Pill, toast, Fld } from '../ui.jsx'
export default function AttendanceWs(){
  useStore(); const u=me(); const [date,setDate]=useState(today()); const [office,setOffice]=useState('')
  const deps=live('deployments').filter(d=>d['Deployment Date']<=date&&(!d['End Date']||d['End Date']>=date)&&myOffices().includes(d._office)&&(!office||d._office===office))
  const mine=u.superuser||can('viewAllOffices')?deps:deps.filter(d=>byId('guards',d.Guard)?.Supervisor===u.id||true)
  const marks=Object.fromEntries(live('attendance').filter(a=>a.Date===date).map(a=>[a.Guard,a]))
  const mark=(d,mk,night)=>{ const r=markAttendance({guardId:d.Guard,date,mark:mk,night:night??d.Shift==='Night'}); if(!r.ok) toast(r.error,true); else toast('Attendance saved.') }
  return <div className="card"><h3>Supervisor daily attendance marking</h3>
    <p className="small muted">Guards listed are those with an open deployment on the date. Every row stores its deployment reference<span className="ref"> (CF-P3-04)</span>. Leave is refused when the balance ({setting('maxLeaves')} per year) is exhausted; nothing is converted silently<span className="ref"> (CF-P3-02)</span>. Future dates are refused.</p>
    <div className="row"><Fld label="Date"><input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></Fld><Fld label="Office"><select value={office} onChange={e=>setOffice(e.target.value)}><option value="">All my offices</option>{myOffices().map(o=><option key={o}>{o}</option>)}</select></Fld>{!can('markAttendance')&&<span className="pill bad">markAttendance not held: read-only</span>}</div>
    <div className="tw"><table className="tb"><thead><tr><th>Guard</th><th>Client / Branch</th><th>Shift</th><th>Leaves used</th><th>Marked</th><th>Mark</th></tr></thead><tbody>{mine.slice(0,60).map(d=>{ const a=marks[d.Guard]; return <tr key={d._id}><td>{nameOfRef('guards',d.Guard)}</td><td>{nameOfRef('clients',d.Client)} · {nameOfRef('branches',d.Branch)}</td><td>{d.Shift}</td><td>{leaveUsed(d.Guard,date.slice(0,4))}/{setting('maxLeaves')}</td><td>{a?<Pill v={a.Mark}/>:<span className="muted">—</span>}</td><td>{['Present','Absent','Leave'].map(k=><button key={k} className={'btn sm '+(a?.Mark===k?'':'lt')} style={{marginRight:3}} onClick={()=>mark(d,k)}>{k}</button>)}</td></tr> })}</tbody></table></div>
    <p className="small muted">{mine.length} guards with a deployment on {date}.</p></div>
}
