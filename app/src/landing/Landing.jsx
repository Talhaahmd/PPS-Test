import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import './hero.css'
import DOTS from './dots.js'
import Guard from './Guard.jsx'

const LINKS=['Clients','Guards','Operations','Payroll']
const calm=()=>!Element.prototype.animate||matchMedia('(prefers-reduced-motion: reduce)').matches

// Entrance sequence: the same order and timing as the supplied design.
function useIntro(root){
  useLayoutEffect(()=>{
    if(calm()) return
    const all=[]; const $=(s)=>[...root.current.querySelectorAll(s)]
    const add=(el,from,delay,duration)=>{ if(el) all.push(el.animate([{opacity:0,...from},{opacity:1,transform:'none',...(from.clipPath?{clipPath:'inset(0 0 0 0)'}:{})}],{delay,duration,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'})) }
    const down={transform:'translateY(-6px)'}, up=(n)=>({transform:`translateY(${n}px)`})
    add($('.lp-brand')[0],down,40,480); $('.lp-links li').forEach((e,i)=>add(e,down,150+i*55,420)); add($('.lp-menu-btn')[0],down,200,430)
    $('.lp-copy h1 span').forEach((e,i)=>add(e,{clipPath:'inset(0 0 100% 0)',...up(12)},280+i*160,800))
    add($('.lp-copy p')[0],up(8),720,570); $('.lp-ctas .lp-btn').forEach((e,i)=>add(e,up(8),1000+i*95,540))
    add($('.lp-eq')[0],{},850,650); add($('.lp-guard')[0],up(14),880,850)
    return ()=>all.forEach(a=>a.cancel())
  },[])
}

// The dot equaliser moves like someone speaking.
function useVoice(root){
  useEffect(()=>{
    if(calm()) return
    const svg=root.current.querySelector('.lp-eq')
    const NS='http://www.w3.org/2000/svg', STEP=7, TOP=301.1, GROW=4
    const cols=new Map(); const added=[]
    svg.querySelectorAll('rect').forEach(r=>{ const x=+r.getAttribute('x'); if(!cols.has(x)) cols.set(x,[]); cols.get(x).push({r,y:+r.getAttribute('y')}) })
    const xs=[...cols.keys()].sort((a,b)=>a-b)
    const fillAt=(xi,y)=>{ for(let d=0;d<xs.length;d++) for(const k of [xi-d,xi+d]){ const hit=cols.get(xs[k])?.find(o=>Math.abs(o.y-y)<.5); if(hit) return hit.r.getAttribute('fill') } return '#e8f0ff' }
    const columns=xs.map((x,xi)=>{
      const dots=[...cols.get(x)].sort((a,b)=>b.y-a.y), base=dots.length, bottom=dots[0].y, rects=dots.map(o=>o.r)
      for(let k=base;k<base+GROW;k++){ const y=+(bottom-STEP*k).toFixed(2); if(y<TOP-.1) break
        const r=document.createElementNS(NS,'rect'); Object.entries({x,y,width:3.8,height:3.8,rx:.9,fill:fillAt(xi,y),visibility:'hidden'}).forEach(([n,v])=>r.setAttribute(n,v)); svg.appendChild(r); added.push(r); rects.push(r) }
      return {x,xi,base,rects,shown:base}
    })
    const h=n=>{ const s=Math.sin(n*127.1+311.7)*43758.5453; return s-Math.floor(s) }
    const noise=t=>{ const i=Math.floor(t),f=t-i,u=f*f*(3-2*f); return h(i)*(1-u)+h(i+1)*u }
    const phrase=t=>{ let p=0,s=0; for(;;p++){ const len=1.6+h(p*3.1)*1.2, gap=.22+h(p*5.7)*.3; if(t<s+len+gap) return {on:t<s+len,u:(t-s)/len}; s+=len+gap } }
    const voice=t=>{ if(t<0) return 0; const P=phrase(t%60); const edge=P.on?Math.min(1,P.u*6,(1-P.u)*5):0; return .12+.88*edge*(.35+.65*Math.pow(noise(t*6.2),1.4)*(.75+.25*noise(t*1.7+9))) }
    const t0=performance.now(); let id
    const frame=(now)=>{
      const t=(now-t0)/1000-1.1
      for(const c of columns){
        const v=voice(t-Math.abs(c.x-478)/2600), band=.55+.45*noise(c.xi*.31+t*1.6)
        const n=Math.max(1,Math.min(c.rects.length,Math.round(c.base*(t<0?1:.45+.95*v*band))))
        if(n!==c.shown){ c.rects.forEach((r,k)=>r.setAttribute('visibility',k<n?'visible':'hidden')); c.shown=n }
      }
      id=requestAnimationFrame(frame)
    }
    id=requestAnimationFrame(frame)
    return ()=>{ cancelAnimationFrame(id); added.forEach(r=>r.remove()) }
  },[])
}

const Shield=()=><svg viewBox="0 0 15 19" aria-hidden="true"><rect width="15" height="19" rx="6.8" fill="#5b91ff"/><path d="M7.5 4.4l4 1.5v3.4q-.5 3.4-4 5.2-3.5-1.8-4-5.2V5.9z" fill="#09131F"/></svg>

export default function Landing({onSignIn,onDemo}){
  const root=useRef(null); const [menu,setMenu]=useState(false)
  useIntro(root); useVoice(root)
  useEffect(()=>{ const f=e=>{ if(e.key==='Escape') setMenu(false) }; document.addEventListener('keydown',f); return()=>document.removeEventListener('keydown',f) },[])
  const open=(e)=>{ e.preventDefault(); setMenu(false); onSignIn() }
  return <div className="lp-root" ref={root}><main className="lp-hero" aria-labelledby="lp-title">
    <div className="lp-bg lp-bg-a"/><div className="lp-bg lp-bg-b"/><div className="lp-bg lp-bg-c"/>
    <header className="lp-nav">
      <a className="lp-brand" href="#/" aria-label="PPS Guard home"><Shield/><span>PPS Guard</span></a>
      <nav aria-label="Primary"><ul className="lp-links">{LINKS.map((l,i)=><li key={l} style={{left:`calc(${[367,424,482,558][i]} * var(--st))`}}><a href="#/" onClick={open}>{l}</a></li>)}</ul></nav>
      <button className="lp-menu-btn" aria-label={menu?'Close menu':'Open menu'} aria-expanded={menu} onClick={()=>setMenu(!menu)}><i/><i/></button>
    </header>
    <div className={'lp-sheet'+(menu?' lp-open':'')}>{[...LINKS,'Sign in'].map(l=><a key={l} href="#/" onClick={open}>{l}</a>)}</div>
    <section className="lp-copy">
      <h1 id="lp-title"><span>Every guard, every post,</span> <span>accounted for every shift</span></h1>
      <p>Clients, deployment, attendance, payroll and billing in one system.</p>
      <div className="lp-ctas">
        <button className="lp-btn lp-btn-primary" onClick={onSignIn}>Sign in</button>
        <button className="lp-btn lp-btn-ghost" onClick={onDemo}>Demo logins</button>
      </div>
    </section>
    <div className="lp-stage">
      <svg className="lp-eq" viewBox="-957 290 2871 160" preserveAspectRatio="none" aria-hidden="true" dangerouslySetInnerHTML={{__html:DOTS}}/>
      <Guard className="lp-person lp-guard"/>
    </div>
  </main></div>
}
