import React, { useState, useEffect } from 'react'
import { MODS, MODBYID, PHASES, FRD_FILE, FRD, CFBYID } from './core.js'
import { useStore, me, canRead, roleOf, mutate, get, resetAll, setting, rows } from './store.js'
import { attemptLogin, signOut, raiseReset, sessionValid, idleExpired } from './p0.js'
import { Toaster, toast, Pill, Fld, CfBadge, OiBadge } from './ui.jsx'
import ModuleView from './ModuleView.jsx'
import { Audit, Notices } from './workspaces/Phase7.jsx'
import Dashboard from './Dashboard.jsx'
import { NewShell } from './NewLook.jsx'
import Landing from './landing/Landing.jsx'
import { useNewLook, setNewLook } from './look.js'
import { useReview, setReview } from './review.js'
import { SpecAudit, TestConsole, Traceability, ConflictsPage, OpenItemsPage, Accounts } from './Tools.jsx'
import { USER_DEFS } from './seed.js'

function Login(){
  useStore()
  const [lt,setLt]=useState(localStorage.getItem('pps.lt')||'1'); const [email,setEmail]=useState(localStorage.getItem('pps.email')||''); const [pw,setPw]=useState(''); const [rem,setRem]=useState(!!localStorage.getItem('pps.email')); const [err,setErr]=useState(''); const [show,setShow]=useState(false); const [panel,setPanel]=useState(false); const newLook=useNewLook()
  useEffect(()=>{ if(!panel) return; const f=e=>{ if(e.key==='Escape') setPanel(false) }; document.addEventListener('keydown',f); return()=>document.removeEventListener('keydown',f) },[panel])
  const go=(e)=>{ e&&e.preventDefault(); const r=attemptLogin(email,pw,lt); if(!r.ok){ setErr(r.error); return } if(rem){ localStorage.setItem('pps.lt',lt); localStorage.setItem('pps.email',email) } else { localStorage.removeItem('pps.lt'); localStorage.removeItem('pps.email') } location.hash='#/' }
  const forgot=()=>{ const r=raiseReset(email,lt); if(!r.ok) return setErr(r.error); setErr(r.message) }
  const box=<div className="box">{newLook&&<button type="button" className="btn sec sm login-close" onClick={()=>setPanel(false)}>Close</button>}<span className="login-mark" aria-hidden="true">PPS</span><h1>PPS Guard Management ERP</h1><div className="muted small" style={{marginBottom:12}}>Prototype · mock data only</div>
    <form onSubmit={go}><Fld label="Login type"><select value={lt} onChange={e=>setLt(e.target.value)}><option value="1">System User</option><option value="2">Employee</option></select></Fld>
      <Fld label="Email"><input autoFocus value={email} onChange={e=>setEmail(e.target.value)}/></Fld><Fld label="Password"><input type="password" value={pw} onChange={e=>setPw(e.target.value)}/></Fld>
      <label className="small"><input type="checkbox" checked={rem} onChange={e=>setRem(e.target.checked)}/> Remember me (stores only the login type and email)</label>
      {err&&<div className="err" style={{margin:'8px 0'}}>{err}</div>}
      <div className="row" style={{marginTop:10}}><button className="btn" type="submit">Sign in</button><a onClick={forgot}>Forgot password</a></div></form>
    <div className="sep"/><a onClick={()=>setShow(!show)} className="small">{show?'Hide':'Show'} demo accounts</a>
    {show&&<table className="tb small" style={{marginTop:6}}><tbody>{USER_DEFS.map(([em,p,n,r,o,t])=><tr key={em} onClick={()=>{ setEmail(em); setPw(p); setLt(String(t)) }} style={{cursor:'pointer'}}><td>{n}</td><td>{em}</td><td className="mono">{p}</td></tr>)}</tbody></table>}
  </div>
  if(!newLook) return <div className="login">{box}</div>
  return <><Landing onSignIn={()=>setPanel(true)} onDemo={()=>{ setShow(true); setPanel(true) }}/>
    {panel&&<div className="login login-panel" role="dialog" aria-modal="true" aria-label="Sign in" onMouseDown={e=>{ if(e.target===e.currentTarget) setPanel(false) }}>{box}</div>}</>
}
function Shell({children,route}){
  const review=useReview(); const st=useStore(); const u=me(); const [open,setOpen]=useState({0:true,1:true}); const [q,setQ]=useState('')
  const unseen=st.notifications.filter(n=>!n.seen&&(!n.to||n.to===u.id)).length
  const cur=route.startsWith('/m/')?decodeURIComponent(route.slice(3)):null
  const match=(m)=>!q||(m.title+m.num+m.code).toLowerCase().includes(q.toLowerCase())
  return <div className="app"><aside className="side"><h1>PPS Guard ERP</h1><div className="sub">{review?'Prototype · FRD Parwest v1.0':'Guard management'}</div>
    <div style={{padding:'0 12px 8px'}}><input style={{width:'100%'}} placeholder="Find module…" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <a className={'nav'+(route==='/'?' on':'')} href="#/">Dashboard</a>
    <div className="grp">{review?'Tools':'General'}</div>
    {[['tests','Test console'],['audit2','Specification audit'],['trace','Requirement traceability'],['conflicts','Conflicts (289)'],['openitems','Open items (175)'],['accounts','Demo accounts'],['audit','Audit log'],['notes','Notifications']].filter(([k])=>review||k==='audit'||k==='notes').map(([k,l])=><a key={k} className={'nav'+(route==='/t/'+k?' on':'')} href={'#/t/'+k}>{l}{k==='notes'&&unseen>0?` (${unseen})`:''}</a>)}
    {PHASES.map(([n,t,d])=>{ const ms=MODS.filter(m=>m.phase===n&&match(m)&&!(m.cross&&!m.frs.length)); if(!ms.length) return null; const o=open[n]||!!q||ms.some(m=>m.id===cur)
      return <div key={n}><div className="grp" onClick={()=>setOpen({...open,[n]:!open[n]})}><span>{review?`${t} · ${d}`:n===0?'Access and users':d}</span><span>{o?'−':'+'}</span></div>{o&&ms.map(m=><a key={m.id} className={'nav'+(cur===m.id?' on':'')} href={'#/m/'+encodeURIComponent(m.id)}>{review&&<small>{m.phase===0?'0.'+m.num:m.num.replace('X5','§5')}</small>}{m.title.replace(/ \(sub-phase.*\)/,'')}{review&&<em className="pg">p.{m.page}</em>}{!canRead(m)&&' 🔒'}</a>)}</div> })}
  </aside>
  <div className="main"><div className="top"><b style={{color:'var(--navy)'}}>PPS Guard Management ERP</b><span className="sp"/><label className="switch" title="Show module numbers, FRD pages and conflict flags"><input type="checkbox" role="switch" checked={review} onChange={e=>setReview(e.target.checked)}/><i/>Review mode</label><label className="switch" title="Preview the new design"><input type="checkbox" role="switch" checked={false} onChange={()=>setNewLook(true)}/><i/>New look</label><span className="chip">{u.name}</span><span className="chip nv">{roleOf(u)?.name}{u.superuser?' · superuser':''}</span><span className="chip gr">{u.office}{u.extraOffices?.length?' +'+u.extraOffices.length:''}</span><button className="btn sec sm" onClick={()=>{ if(confirm('Reset all mock data to the original seed?')) { resetAll(); location.hash='#/' } }}>Reset data</button><button className="btn sm" onClick={()=>signOut()}>Sign out</button></div>
    <div className="content">{children}</div></div></div>
}
export default function App(){
  const st=useStore(); const [route,setRoute]=useState(location.hash.slice(1)||'/')
  useEffect(()=>{ const f=()=>setRoute(location.hash.slice(1)||'/'); window.addEventListener('hashchange',f); return()=>window.removeEventListener('hashchange',f) },[])
  useReview(); const newLook=useNewLook()
  const u=me()
  useEffect(()=>{ if(!u) return; const touch=()=>{ const s=get().session; if(s) s.last=Date.now() }; ['click','keydown','mousemove'].forEach(e=>window.addEventListener(e,touch)); const id=setInterval(()=>{ const s=get().session; if(s&&!sessionValid()){ signOut('Session ended'); toast('Your session has ended. Please sign in again.',true) } else if(s&&idleExpired(location.hash.includes('enroll'))){ signOut('Idle timeout'); toast('Signed out after '+setting('idleMinutes')+' minutes without activity.',true) } },10000); return()=>{ ['click','keydown','mousemove'].forEach(e=>window.removeEventListener(e,touch)); clearInterval(id) } },[u?.id])
  if(!u) return <><Login/><Toaster/></>
  let body
  if(route==='/') body=<Dashboard/>
  else if(route.startsWith('/m/')) body=<ModuleView id={decodeURIComponent(route.slice(3))} key={route}/>
  else if(route==='/t/tests') body=<TestConsole/>
  else if(route==='/t/audit2') body=<SpecAudit/>
  else if(route==='/t/trace') body=<Traceability/>
  else if(route==='/t/conflicts') body=<ConflictsPage/>
  else if(route==='/t/openitems') body=<OpenItemsPage/>
  else if(route==='/t/accounts') body=<Accounts/>
  else if(route==='/t/audit') body=<><h2 className="t">Audit log</h2><div className="frdbar ref"><b>Module 7.11 · Audit Search</b><span>FRD page {MODBYID['7:7.11']?.page} ({FRD_FILE})</span></div><Audit/></>
  else if(route==='/t/notes') body=<><h2 className="t">Notifications</h2><Notices/></>
  else body=<p>Not found.</p>
  return <>{newLook?<NewShell route={route}>{body}</NewShell>:<Shell route={route}>{body}</Shell>}<Toaster/></>
}
