import React, { useState } from 'react'
import { MODS, MODBYID, FRD, FRD_FILE, FRBYID, CFBYID, PHASES } from './core.js'
import { useStore, me, get, mutate, roleOf } from './store.js'
import { runAll, AUTO, ENGINE, coverOf, coverageSummary } from './tests.js'
import { Pill, CfBadge, OiBadge, csvDownload, toast, Fld } from './ui.jsx'
import { runSpecAudit } from './qa.js'
import { USER_DEFS, ROLE_DEFS } from './seed.js'

export function TestConsole(){
  const st=useStore(); const [busy,setBusy]=useState(false); const [f,setF]=useState('fail')
  const res=st.autoResults||{}; const keys=Object.keys(res)
  const run=()=>{ setBusy(true); setTimeout(()=>{ const r=runAll(); mutate(s=>{ s.autoResults=r; s.autoRunAt=new Date().toISOString() }); setBusy(false); const bad=Object.values(r).filter(x=>!x.ok).length; toast(bad?`${bad} check(s) failed.`:'All checks passed.',!!bad) },30) }
  const pass=keys.filter(k=>res[k].ok).length, fail=keys.length-pass
  const eng=ENGINE.map(([id,d,frs])=>({id,d,frs,r:res[id]}))
  const gen=Object.keys(AUTO).filter(k=>k.startsWith('T-'))
  const mods=MODS.filter(m=>!(m.cross&&!m.frs.length))
  const cov=coverageSummary()
  return <div><h2 className="t">Test console</h2><div className="frdbar"><b>Automated checks</b><span>Run in a sandbox copy of the data; nothing you entered is changed.</span><span>Last run: {st.autoRunAt?st.autoRunAt.slice(0,19).replace('T',' '):'never'}</span></div>
    <div className="row"><button className="btn" onClick={run} disabled={busy}>{busy?'Running…':'Run all checks'}</button><select value={f} onChange={e=>setF(e.target.value)}><option value="fail">Show failures</option><option value="all">Show all</option></select><button className="btn sec" disabled={!keys.length} onClick={()=>csvDownload('test_results.csv',['Check','Result','Detail'],keys.map(k=>[k,res[k].ok?'Pass':'Fail',res[k].detail]))}>Export results</button></div>
    <div className="grid g4"><div className="kpi"><div className="n">{keys.length}</div><div className="l">Checks run</div></div><div className="kpi"><div className="n">{pass}</div><div className="l">Passed</div></div><div className="kpi"><div className="n">{fail}</div><div className="l">Failed</div></div><div className="kpi"><div className="n">{cov.covered}/{cov.total}</div><div className="l">Requirements covered by at least one automated check</div></div></div>
    <div className="card" style={{marginTop:12}}><h3>Business-rule checks ({ENGINE.length})</h3><div className="tw"><table className="tb"><thead><tr><th>Check</th><th>What it proves</th><th>Requirements</th><th>Result</th><th>Detail</th></tr></thead><tbody>{eng.filter(e=>f==='all'||(e.r&&!e.r.ok)||!e.r).map(e=><tr key={e.id}><td className="mono">{e.id}</td><td>{e.d}</td><td className="small">{e.frs}</td><td>{e.r?<Pill v={e.r.ok?'Pass':'Fail'}/>:<span className="muted">not run</span>}</td><td className="small">{e.r?.detail}</td></tr>)}</tbody></table></div></div>
    <div className="card"><h3>Module checks ({mods.length} modules × {gen.length} checks)</h3><div className="tw"><table className="tb"><thead><tr><th>Module</th>{gen.map(g=><th key={g} title={AUTO[g]}>{g.replace('T-','')}</th>)}</tr></thead><tbody>{mods.filter(m=>f==='all'||gen.some(g=>res[g+':'+m.id]&&!res[g+':'+m.id].ok)||!keys.length).map(m=><tr key={m.id}><td><a href={'#/m/'+encodeURIComponent(m.id)}>{m.phase===0?'0.'+m.num:m.num}</a> {m.title.slice(0,40)}</td>{gen.map(g=>{ const r=res[g+':'+m.id]; return <td key={g} title={r?.detail}>{r?(r.ok?'✓':'✗'):'·'}</td> })}</tr>)}</tbody></table></div><p className="small muted">{gen.map(g=>g.replace('T-','')+' = '+AUTO[g]).join(' · ')}</p></div></div>
}
export function Traceability(){
  const st=useStore(); const [ph,setPh]=useState(''); const [q,setQ]=useState(''); const [stt,setStt]=useState(''); const [page,setPage]=useState(1)
  const all=MODS.flatMap(m=>m.frs.map(f=>({...f,mod:m})))
  const list=all.filter(r=>(!ph||String(r.mod.phase)===ph)&&(!q||(r.id+r.title+r.mod.title).toLowerCase().includes(q.toLowerCase()))&&(!stt||(st.tests[r.id]||'Not tested')===stt))
  const counts={Pass:0,Fail:0,'Not tested':0}; all.forEach(r=>counts[st.tests[r.id]||'Not tested']++)
  return <div><h2 className="t">Requirement traceability</h2><div className="frdbar"><b>{all.length} requirements</b><span>Pass {counts.Pass} · Fail {counts.Fail} · Not tested {counts['Not tested']}</span><span className="muted">Each row links to its module and to the page of {FRD_FILE}.</span></div>
    <div className="row"><select value={ph} onChange={e=>{setPh(e.target.value);setPage(1)}}><option value="">All phases</option>{PHASES.map(p=><option key={p[0]} value={p[0]}>{p[1]}</option>)}</select><select value={stt} onChange={e=>{setStt(e.target.value);setPage(1)}}><option value="">Any tester status</option><option>Pass</option><option>Fail</option><option>Not tested</option></select><input placeholder="Search…" value={q} onChange={e=>{setQ(e.target.value);setPage(1)}}/><span style={{flex:1}}/><button className="btn sec" onClick={()=>csvDownload('traceability.csv',['Requirement','Title','Phase','Module','FRD page','Priority','Conflicts','Auto checks','Tester status'],list.map(r=>[r.id,r.title,r.mod.phase,r.mod.title,r.page,r.pri,r.cf.join(' '),coverOf({...r,mod:r.mod.id}).join(' '),st.tests[r.id]||'Not tested']))}>Export CSV</button></div>
    <div className="tw"><table className="tb"><thead><tr><th>ID</th><th>Title</th><th>Module</th><th>FRD page</th><th>Pri</th><th>Conflicts</th><th>Tester</th></tr></thead><tbody>{list.slice((page-1)*30,page*30).map(r=><tr key={r.id}><td><b>{r.id}</b></td><td>{r.title}</td><td><a href={'#/m/'+encodeURIComponent(r.mod.id)}>{r.mod.phase===0?'0.'+r.mod.num:r.mod.num}</a> {r.mod.title.slice(0,34)}</td><td>{r.page}</td><td>{r.pri}</td><td>{r.cf.map(c=><CfBadge key={c} id={c}/>)}</td><td><select value={st.tests[r.id]||''} onChange={e=>mutate(s=>{ s.tests[r.id]=e.target.value })}><option value="">Not tested</option><option>Pass</option><option>Fail</option></select></td></tr>)}</tbody></table></div>
    <div className="pg"><button className="btn sec sm" disabled={page<=1} onClick={()=>setPage(page-1)}>Prev</button><span className="small">Page {page} of {Math.max(1,Math.ceil(list.length/30))} · {list.length} requirements</span><button className="btn sec sm" disabled={page*30>=list.length} onClick={()=>setPage(page+1)}>Next</button></div></div>
}
export function ConflictsPage(){
  const [q,setQ]=useState(''); const [ph,setPh]=useState('')
  const list=FRD.confs.filter(c=>(!ph||String(c.phase)===ph)&&(!q||(c.id+c.text+c.res).toLowerCase().includes(q.toLowerCase())))
  const where=(id)=>MODS.filter(m=>m.frs.some(f=>f.cf.includes(id))||m.rules.join(' ').includes(id)).map(m=>m.id)
  return <div><h2 className="t">Conflicts and resolutions ({FRD.confs.length})</h2><div className="frdbar"><b>Part C.1 of {FRD_FILE}</b><span>Each conflict is shown as written in the FRD, with the resolution built into the screens.</span></div>
    <div className="row"><select value={ph} onChange={e=>setPh(e.target.value)}><option value="">All phases</option>{PHASES.slice(1).map(p=><option key={p[0]} value={p[0]}>{p[1]}</option>)}</select><input placeholder="Search…" value={q} onChange={e=>setQ(e.target.value)} style={{width:260}}/></div>
    <div className="tw"><table className="tb"><thead><tr><th>ID</th><th>Type</th><th>Conflict</th><th>Resolution</th><th>FRD page</th><th>Modules</th></tr></thead><tbody>{list.map(c=><tr key={c.id}><td><span className="cf">{c.id}</span></td><td>{c.type}</td><td>{c.text}</td><td>{c.res}</td><td>{c.page}</td><td>{where(c.id).slice(0,4).map(m=><a key={m} href={'#/m/'+encodeURIComponent(m)} style={{marginRight:4}}>{MODBYID[m].phase===0?'0.'+MODBYID[m].num:MODBYID[m].num}</a>)}</td></tr>)}</tbody></table></div></div>
}
export function OpenItemsPage(){
  const [q,setQ]=useState('')
  const list=FRD.ois.filter(o=>!q||(o.id+o.q+o.owner).toLowerCase().includes(q.toLowerCase()))
  return <div><h2 className="t">Open items ({FRD.ois.length})</h2><div className="frdbar"><b>Part C.2 of {FRD_FILE}</b><span>Each default applies until PPS answers.</span></div><div className="row"><input placeholder="Search…" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className="tw"><table className="tb"><thead><tr><th>ID</th><th>Question</th><th>Owner</th><th>Default applied</th><th>FRD page</th></tr></thead><tbody>{list.map(o=><tr key={o.id}><td><b>{o.id.replace(/\*/g,'')}</b></td><td>{o.q}</td><td>{o.owner}</td><td>{o.default}</td><td>{o.page}</td></tr>)}</tbody></table></div></div>
}
export function Accounts(){
  const st=useStore()
  return <div><h2 className="t">Demo accounts</h2><div className="frdbar"><b>Mock credentials</b><span>For this prototype only. Passwords are stored in the browser's local storage as part of the mock data.</span></div>
    <div className="tw"><table className="tb"><thead><tr><th>Name</th><th>Email</th><th>Password</th><th>Login type</th><th>Role</th><th>Office</th></tr></thead><tbody>{USER_DEFS.map(([em,p,n,r,o,t])=><tr key={em}><td>{n}</td><td>{em}</td><td className="mono">{p}</td><td>{t===1?'System User':'Employee'}</td><td>{r==='superuser'?'Administrator + superuser flag':ROLE_DEFS.find(x=>x[0]===r)[1]}</td><td>{o}</td></tr>)}</tbody></table></div>
    <h3 style={{marginTop:14}}>Roles</h3><table className="tb"><thead><tr><th>Role</th><th>Type</th><th>Permissions</th><th>What it can do</th></tr></thead><tbody>{st.roles.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.type}</td><td>{r.perms.length}</td><td>{r.desc}</td></tr>)}</tbody></table></div>
}

export function SpecAudit(){
  const [res,setRes]=useState(null); const [open,setOpen]=useState(null)
  return <div><h2 className="t">Specification audit</h2><div className="frdbar"><b>App versus {FRD_FILE}</b><span>Checks that every phase, module, requirement, conflict, open item and permission in the FRD is present, tagged with its source page and reachable.</span></div>
    <div className="row"><button className="btn" onClick={()=>setRes(runSpecAudit())}>Run audit</button>{res&&<button className="btn sec" onClick={()=>csvDownload('spec_audit.csv',['Check','Result','Detail'],res.map(r=>[r.id+' '+r.title,r.ok?'Pass':'Note',r.detail]))}>Export</button>}</div>
    {res&&<table className="tb" style={{marginTop:10}}><thead><tr><th>#</th><th>Check</th><th>Result</th><th>Detail</th></tr></thead><tbody>{res.map(r=><React.Fragment key={r.id}><tr><td>{r.id}</td><td>{r.title}</td><td><Pill v={r.ok?'Pass':'Fail'}/></td><td className="small">{r.detail}{r.items.length>0&&<> · <a onClick={()=>setOpen(open===r.id?null:r.id)}>{open===r.id?'hide':'list '+r.items.length}</a></>}</td></tr>{open===r.id&&<tr><td colSpan={4} className="small mono">{r.items.join(', ')}</td></tr>}</React.Fragment>)}</tbody></table>}</div>
}
