import React, { useState } from 'react'
import { me, rows, live, myOffices, setting } from './store.js'
import { today } from './core.js'
import { Icon } from './NewLook.jsx'
import { scoped, count, openTickets, expiring, visibleCards } from './Dashboard.jsx'

const nice=(d)=>new Date(d+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const pct=(a,b)=>b?Math.round(a*100/b):0

function Kpi({icon,title,value,chip,note,href}){
  return <a className="d-card d-kpi" href={href}><h3><Icon n={icon} s={19}/>{title}</h3><div><span className="big">{value}</span>{chip&&<span className="chip-k">{chip}</span>}{note&&<span className="note">{note}</span>}</div></a>
}
// Dark feature panel: who is deployed where, split by shift.
function ByClient(){
  const [shift,setShift]=useState('All')
  const branch=Object.fromEntries(rows('branches').map(b=>[b._id,b])); const names=Object.fromEntries(rows('clients').map(c=>[c._id,c['Client Name']]))
  const t={}; scoped('deployments').filter(d=>d._status==='Open').forEach(d=>{ const c=names[branch[d.Branch]?.Client]; if(!c) return; const r=t[c]||(t[c]={Day:0,Night:0}); r[d.Shift==='Night'?'Night':'Day']++ })
  const val=(r)=>shift==='All'?r.Day+r.Night:r[shift]
  const data=Object.entries(t).map(([k,r])=>[k,r,val(r)]).filter(x=>x[2]).sort((a,b)=>b[2]-a[2]).slice(0,8); const max=Math.max(1,...data.map(x=>x[2]))
  return <section className="d-card d-dark">
    <header><div><h3>Deployed guards by client</h3><p>Top {data.length} clients today</p></div>
      <div className="seg" role="group" aria-label="Shift">{['All','Day','Night'].map(s=><button key={s} aria-pressed={shift===s} onClick={()=>setShift(s)}>{s}</button>)}</div></header>
    {!data.length&&<p className="empty">No guards are deployed.</p>}
    <div className="colchart">{data.map(([k,r,v])=><div key={k} className="col" title={`${k}: ${r.Day} day, ${r.Night} night`}><b>{v}</b><div className="stack" style={{height:`${v*100/max}%`}}>{shift!=='Day'&&r.Night>0&&<i className="night" style={{flex:r.Night}}/>}{shift!=='Night'&&r.Day>0&&<i className="day" style={{flex:r.Day}}/>}</div><span>{k}</span></div>)}</div>
    <div className="keys"><span><i className="day"/>Day shift</span><span><i className="night"/>Night shift</span></div>
  </section>
}
const SHADES=['#1c3d6e','#5b8fd9','#a9c8f0','#111318','#6b7280','#c3c8d0']
function Strength(){
  const guards=scoped('guards'); const t={}; guards.forEach(g=>{ const k=g._status||'Active'; t[k]=(t[k]||0)+1 })
  let parts=Object.entries(t).sort((a,b)=>b[1]-a[1]); if(parts.length>6) parts=[...parts.slice(0,5),['Other',parts.slice(5).reduce((s,x)=>s+x[1],0)]]
  return <section className="d-card d-strength"><header><h3>Guard strength</h3><a className="pill-btn" href="#/m/2%3A2A"><Icon n="plus" s={15}/>Enrol</a></header>
    <div className="hero">{count(guards)}<small>guards on record</small></div>
    <h4>By status</h4>
    <div className="segbar">{parts.map(([k,v],i)=><i key={k} style={{flex:v,background:SHADES[i]}} title={`${k}: ${v}`}/>)}</div>
    <ul>{parts.map(([k,v],i)=><li key={k}><i style={{background:SHADES[i]}}/><span>{k}<small>{pct(v,guards.length)}%</small></span><b>{v}</b></li>)}</ul>
    <a className="wide-btn" href="#/m/2%3A2A">Manage guards</a></section>
}
// One square per branch, shaded by how many guards are there now.
function Coverage(){
  const at={}; scoped('deployments').filter(d=>d._status==='Open').forEach(d=>{ at[d.Branch]=(at[d.Branch]||0)+1 })
  const branches=scoped('branches'); const empty=branches.filter(b=>!at[b._id]).length
  const level=(n)=>n>=3?'l3':n===2?'l2':n===1?'l1':'l0'
  return <section className="d-card"><header><h3>Branch coverage</h3>{empty>0&&<span className="chip-k">{empty} unstaffed</span>}</header>
    <div className="big">{count(branches.filter(b=>at[b._id]))}<span className="note">of {branches.length} branches staffed</span></div>
    <div className="cover">{myOffices().map(o=>{ const bs=branches.filter(b=>(b['Regional Office']||b._office)===o).sort((a,b)=>(at[b._id]||0)-(at[a._id]||0)); return bs.length?<div key={o}><span>{o}</span><p>{bs.map(b=><i key={b._id} className={level(at[b._id]||0)} title={`${b['Branch Name']}: ${at[b._id]||0} guard(s)`}/>)}</p></div>:null })}</div>
    <div className="keys light"><span><i className="l0"/>None</span><span><i className="l1"/>1</span><span><i className="l2"/>2</span><span><i className="l3"/>3 or more</span></div></section>
}
function Attention({keys}){
  const items=[]
  if(keys.has('expiry')) expiring().forEach(x=>items.push({icon:'alert',title:x.kind+' '+x.name,sub:'Expiring soon',right:nice(x.date),href:x.href}))
  if(keys.has('approvals')) rows('resets').filter(r=>!r.done).forEach(r=>items.push({icon:'key',title:r.name||r.email||'A user',sub:'Password request',right:'',href:'#/m/0%3A11'}))
  if(keys.has('tickets')) openTickets().forEach(t=>items.push({icon:'ticket',title:t.subject,sub:t.number,right:t.priority||'',href:'#/m/7%3A7.1'}))
  return <section className="d-card"><header><h3>Needs attention</h3>{items.length>0&&<span className="chip-k">{items.length}</span>}</header>
    {!items.length&&<p className="note">Nothing is waiting for you.</p>}
    <div className="feed">{items.slice(0,5).map((x,i)=><a key={i} href={x.href}><span className="dot"><Icon n={x.icon} s={17}/></span><span className="t"><b>{x.title}</b><small>{x.sub}</small></span><span className="note">{x.right}</span></a>)}</div></section>
}
export default function NewDash({keys}){
  const cards=Object.fromEntries(visibleCards().map(c=>[c.key,c]))
  const open=scoped('deployments').filter(d=>d._status==='Open'); const guards=scoped('guards')
  const marked=rows('attendance').filter(a=>a.Date===today()).length
  const also=['payroll','billing','tickets','approvals','stock','reports'].map(k=>cards[k]).filter(Boolean)
  return <div className="d">
    <div className="d-title"><h2>Dashboard</h2><span>{nice(today())} · {myOffices().length>1?myOffices().length+' offices':myOffices()[0]} · {me().name}</span></div>
    <div className="d-grid">
      <div className="d-left">
        <div className="d-kpis">
          {cards.guards&&<Kpi icon="2" title="Deployed now" value={count(open)} chip={pct(open.length,guards.length)+'%'} note="of all guards" href="#/m/2%3A2A"/>}
          {cards.estate&&<Kpi icon="1" title="Clients" value={count(scoped('clients'))} note={count(scoped('branches'))+' branches'} href="#/m/1%3A1"/>}
          {cards.attendance&&<Kpi icon="3" title="Attendance today" value={count(rows('attendance').filter(a=>a.Date===today()))} note={'of '+open.length+' marked'} chip={marked<open.length?'Pending':''} href="#/m/3%3A3.1"/>}
        </div>
        {keys.has('guards')&&keys.has('estate')&&<ByClient/>}
        <div className="d-two">{keys.has('estate')&&<Coverage/>}<Attention keys={keys}/></div>
      </div>
      <div className="d-right">{keys.has('guards')&&<Strength/>}
        {also.length>0&&<section className="d-card"><header><h3>Work in progress</h3></header><div className="tiles">{also.map(c=><a key={c.key} href={c.href}><b>{c.n}</b><span>{c.label}</span></a>)}</div></section>}</div>
    </div></div>
}
