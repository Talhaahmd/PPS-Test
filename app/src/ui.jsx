import React, { useState, useEffect } from 'react'
import { cfsOf, CFBYID, OIBYID, FRBYID, MODBYID, modTitle, FRD_FILE, pageOf } from './core.js'
import { saveTable, saveCsv } from './xlsx.js'
import { tidy } from './review.js'

let toastSet=null
export function toast(msg,bad=false){ if(toastSet) toastSet({msg,bad,t:Date.now()}) }
export function Toaster(){
  const [t,setT]=useState(null); toastSet=setT
  useEffect(()=>{ if(!t) return; const id=setTimeout(()=>setT(null),4200); return()=>clearTimeout(id) },[t])
  return t?<div className={'toast'+(t.bad?' bad':'')} role="status">{tidy(t.msg)}</div>:null
}
export function Modal({title,onClose,children,wide}){
  return <div className={'modal'+(wide?' drawer':'')} onMouseDown={e=>{ if(e.target===e.currentTarget) onClose&&onClose() }}><div className="box" style={wide?{maxWidth:1100}:null}><div className="row" style={{justifyContent:'space-between'}}><h3 style={{margin:0}}>{title}</h3><button className="btn sec sm" onClick={onClose}>Close</button></div>{children}</div></div>
}
export function Fld({label,req,err,children,hint}){
  return <div className="fld"><label className="f">{label}{req&&<i> *</i>}</label>{children}{hint&&<div className="muted small">{tidy(hint)}</div>}{err&&<div className="err">{tidy(err)}</div>}</div>
}
export function Pill({v}){
  const s=String(v||''); const l=s.toLowerCase()
  const k=/^(active|open|approved|paid|posted|locked|pass|accepted|held|resolved|ok|yes|generated|closed)$/.test(l)?'ok':/(reject|fail|overdue|terminated|blacklist|stolen|refused|bad|blocked|expired)/.test(l)?'bad':/(pending|draft|warn|training|partial|in progress)/.test(l)?'warn':/(inactive|deleted|off|cancel|resigned)/.test(l)?'off':''
  return <span className={'pill '+k}>{s||'—'}</span>
}
export function CfBadge({id}){
  const [open,setOpen]=useState(false); const c=CFBYID[id]
  return <><span className="cf" title={c?c.text:id} onClick={e=>{e.stopPropagation();setOpen(true)}}>{id}</span>
    {open&&<Modal title={`Conflict ${id}`} onClose={()=>setOpen(false)}>{c?<><p className="small muted">{c.type} · {FRD_FILE} p.{c.page}</p><div className="card"><b>Conflict</b><p>{c.text}</p></div><div className="card"><b>Resolution built into the FRD</b><p>{c.res}</p></div></>:<p>Conflict {id} is defined in the FRD register.</p>}</Modal>}</>
}
export function OiBadge({id}){
  const [open,setOpen]=useState(false); const o=OIBYID[id]
  return <><span className="chip ref" style={{cursor:'pointer'}} onClick={e=>{e.stopPropagation();setOpen(true)}}>{id}</span>{open&&<Modal title={`Open item ${id}`} onClose={()=>setOpen(false)}>{o?<><p>{o.q}</p><p className="small"><b>Owner:</b> {o.owner} · <b>Default applied:</b> {o.default} · <span className="muted">{FRD_FILE} p.{o.page}</span></p></>:<p>Open item {id}</p>}</Modal>}</>
}
export const CfList=({ids})=><>{(ids||[]).map(i=><CfBadge key={i} id={i}/>)}</>
export function SrcTag({m,what}){ return <div className="srctag" data-src={m.id}>Source: {FRD_FILE} · Phase {m.phase} · Module {m.phase===0?'0.'+m.num:m.num}{m.frs.length?` · ${m.frs[0].id}${m.frs.length>1?' … '+m.frs[m.frs.length-1].id:''}`:''} · FRD p.{m.page}{what?' · '+what:''}</div> }
export function FrdBar({m,extra}){
  const first=m.frs[0],last=m.frs[m.frs.length-1]
  const cfs=cfsOf(m)
  return <div className="frdbar ref">
    <span><b>{modTitle(m)}</b></span>
    <span className="chip nv">Phase {m.phase}</span>
    <span>FRD page <b>{m.page}</b> <span className="muted">({FRD_FILE})</span></span>
    {first&&<span>Requirements <b>{first.id}</b>{last!==first&&<> … <b>{last.id}</b></>} ({m.frs.length})</span>}
    {m.gap&&<span className="chip">sub-phase 2A not supplied</span>}
    {cfs.length>0&&<span>Conflicts: <CfList ids={cfs.slice(0,12)}/>{cfs.length>12&&<span className="muted"> +{cfs.length-12}</span>}</span>}
    {extra}
  </div>
}
export function FrLink({id}){ const f=FRBYID[id]; return f?<a href={'#/m/'+encodeURIComponent(f.mod)} title={f.title}>{id}</a>:<span>{id}</span> }
export function Paginator({n,page,setPage,per=10}){
  const pages=Math.max(1,Math.ceil(n/per))
  return <div className="pg"><span className="muted small">{n} record{n===1?'':'s'}</span><button className="btn sec sm" disabled={page<=1} onClick={()=>setPage(page-1)}>Prev</button><span className="small">Page {page} of {pages}</span><button className="btn sec sm" disabled={page>=pages} onClick={()=>setPage(page+1)}>Next</button></div>
}
export function csvDownload(name,head,rows,asCsv){
  const esc=(v)=>{ const s=v==null?'':typeof v==='object'?JSON.stringify(v):String(v); return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s }
  const text=[head.map(esc).join(','),...rows.map(r=>r.map(esc).join(','))].join('\n')
  if(asCsv) return saveCsv(name,text)
  saveTable(name,text).catch(e=>toast(e.message,true))
}
export function parseCsv(text){
  const out=[];let row=[],cur='',q=false
  for(let i=0;i<text.length;i++){ const c=text[i]
    if(q){ if(c==='"'&&text[i+1]==='"'){cur+='"';i++} else if(c==='"') q=false; else cur+=c }
    else if(c==='"') q=true; else if(c===',') {row.push(cur);cur=''} else if(c==='\n'||c==='\r'){ if(c==='\r'&&text[i+1]==='\n') i++; row.push(cur);cur='';out.push(row);row=[] } else cur+=c }
  if(cur!==''||row.length){row.push(cur);out.push(row)}
  return out.filter(r=>r.some(x=>x.trim()!==''))
}
export const Denied=({what})=><div className="card"><h3>Permission denied</h3><p>Your role does not hold the permission needed for {what||'this screen'}. The check is made on the screen and again when an action is saved <span className="ref"> (Phase 0 FR-PRM-02)</span>.</p></div>
