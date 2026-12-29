import React, { useState, useEffect } from 'react'
import { MODS, PHASES } from './core.js'
import { useStore, me, canRead, roleOf, resetAll } from './store.js'
import { signOut } from './p0.js'
import { useReview, setReview } from './review.js'
import { setNewLook } from './look.js'

const P={ home:'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', log:'M6 3h9l4 4v14H6zM9 12h7M9 16h7', bell:'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  0:'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', 1:'M4 21V5l8-2v18M12 9h8v12H4M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2', 2:'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', 3:'M5 5h14v16H5zM9 3v4M15 3v4M5 10h14M9 15l2 2 4-4',
  4:'M3 7h18v11H3zM12 9.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6M6 10v5M18 10v5', 5:'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', 6:'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3', 7:'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', 8:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  plus:'M12 5v14M5 12h14', alert:'M12 4l9 16H3zM12 10v4M12 17v.01', key:'M14 10a4 4 0 1 0-3.500 4L9 16H7v2H5v2H3v-3l7-7a4 4 0 0 0 4 0z', ticket:'M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z', users:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-6 7-6s7 2 7 6M17 5a3.500 3.500 0 0 1 0 6M22 20c0-3-1.500-5-4-5.500',
  view:'M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6-10-6-10-6M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5', edit:'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', swap:'M4 8h13l-3-3M20 16H7l3 3', trash:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', undo:'M9 8H5V4M5 8a8 8 0 1 1-1 7', search:'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500L20 20', chevron:'M9 6l6 6-6 6' }
export const Icon=({n,s=18})=><svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]}/></svg>
export const initials=(t)=>String(t||'?').split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()

const clean=(t)=>t.replace(/ \(sub-phase.*\)/,'')
function Search(){
  const [q,setQ]=useState('')
  const hits=q.trim()?MODS.filter(m=>!(m.cross&&!m.frs.length)&&canRead(m)&&clean(m.title).toLowerCase().includes(q.trim().toLowerCase())).slice(0,8):[]
  const go=(m)=>{ location.hash='#/m/'+encodeURIComponent(m.id); setQ('') }
  return <div className="nl-search"><Icon n="search" s={16}/><input placeholder="Search screens…" aria-label="Search screens" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter'&&hits[0]) go(hits[0]); if(e.key==='Escape') setQ('') }}/>
    {q.trim()&&<div className="nl-pop">{hits.map(m=><button key={m.id} onClick={()=>go(m)}><span>{clean(m.title)}</span><small>{PHASES[m.phase]?.[2]}</small></button>)}{!hits.length&&<p>No screen matches.</p>}</div>}</div>
}
const SHORT=['Access','Clients','Guards','Operations','Payroll','Billing','Reports','Support','Store']
export function NewShell({children,route}){
  const st=useStore(); const u=me(); const review=useReview()
  const cur=route.startsWith('/m/')?decodeURIComponent(route.slice(3)):null
  const curPhase=MODS.find(m=>m.id===cur)?.phase
  const [open,setOpen]=useState(null); const [menu,setMenu]=useState(false)
  useEffect(()=>{ setOpen(null); setMenu(false) },[route])
  useEffect(()=>{ const f=(e)=>{ if(e.key==='Escape'){ setOpen(null); setMenu(false) } }; window.addEventListener('keydown',f); return()=>window.removeEventListener('keydown',f) },[])
  const unseen=st.notifications.filter(n=>!n.seen&&(!n.to||n.to===u.id)).length
  const link=(key,href,label,icon)=><a className={'rail-item'+(route===key&&open==null?' on':'')} href={href} onClick={()=>setOpen(null)}><Icon n={icon} s={20}/><span>{label}</span></a>
  const tools=[['tests','Test console'],['audit2','Specification audit'],['trace','Requirement traceability'],['conflicts','Conflicts'],['openitems','Open items'],['accounts','Demo accounts']]
  return <div className="nl-app">
    <aside className="rail"><a className="mark" href="#/" aria-label="PPS Guard home"><Icon n="2" s={24}/></a>
      <nav>{link('/','#/','Home','home')}
        {PHASES.map(([n])=><button key={n} className={'rail-item'+(open===n||(open==null&&curPhase===n)?' on':'')} aria-expanded={open===n} onClick={()=>setOpen(open===n?null:n)}><Icon n={n} s={20}/><span>{SHORT[n]}</span></button>)}
        {link('/t/audit','#/t/audit','Audit','log')}
        {review&&<button className={'rail-item'+(open==='tools'?' on':'')} onClick={()=>setOpen(open==='tools'?null:'tools')}><Icon n="search" s={20}/><span>Review</span></button>}
      </nav></aside>
    {open!=null&&<><div className="scrim" onClick={()=>setOpen(null)}/><div className="fly" role="navigation">
      <h3>{open==='tools'?'Review tools':open===0?'Access and users':PHASES[open][2]}</h3>
      {open==='tools'?tools.map(([k,l])=><a key={k} className={route==='/t/'+k?'on':''} href={'#/t/'+k}>{l}</a>)
        :MODS.filter(m=>m.phase===open&&!(m.cross&&!m.frs.length)).map(m=><a key={m.id} className={cur===m.id?'on':''} href={'#/m/'+encodeURIComponent(m.id)}>{review&&<em>{m.phase===0?'0.'+m.num:m.num.replace('X5','§5')} </em>}{clean(m.title)}{!canRead(m)&&' 🔒'}{review&&<em> · p.{m.page}</em>}</a>)}</div></>}
    <div className="nl-main"><header className="nl-top"><b className="brand">PPS Guard</b><span style={{flex:1}}/><Search/>
        <a className="round" href="#/t/notes" aria-label={'Notifications, '+unseen+' unread'}><Icon n="bell" s={19}/>{unseen>0&&<b>{unseen}</b>}</a>
        <div className="nl-user"><button onClick={()=>setMenu(!menu)} aria-expanded={menu}><span className="av">{initials(u.name)}</span><span className="who"><b>{u.name}</b><small>{roleOf(u)?.name}</small></span></button>
          {menu&&<div className="nl-pop right"><p>{roleOf(u)?.name}{u.superuser?' · superuser':''}<br/>{u.office}{u.extraOffices?.length?' +'+u.extraOffices.length+' offices':''}</p>
            <label><input type="checkbox" checked={review} onChange={e=>setReview(e.target.checked)}/> Review mode</label>
            <label><input type="checkbox" checked onChange={()=>setNewLook(false)}/> New look</label>
            <button onClick={()=>{ if(confirm('Reset all mock data to the original seed?')){ resetAll(); location.hash='#/' } }}>Reset data</button>
            <button onClick={()=>signOut()}>Sign out</button></div>}</div></header>
      <div className="content">{children}</div></div></div>
}
