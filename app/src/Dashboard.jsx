import React from 'react'
import { useStore, me, rows, live, setting, inScope, myOffices, roleOf } from './store.js'
import { today } from './core.js'
import { dashboard, canSee, mapData } from './p7.js'
import { useNewLook } from './look.js'
import NewDash from './DashboardNew.jsx'
import { expiringContracts, expiringRates, expiringPolicies } from './p1.js'

export const scoped=(k)=>live(k).filter(r=>inScope(r._office))
export const count=(a)=>a.length.toLocaleString('en-US')
const tally=(list,of)=>{ const t={}; list.forEach(x=>{ const k=of(x); if(k) t[k]=(t[k]||0)+1 }); return Object.entries(t).sort((a,b)=>b[1]-a[1]) }
export const openTickets=()=>live('tickets').filter(t=>canSee(t)&&rows('m_7:7.6').concat(rows('ticketStatuses')).find(s=>s.name===t.status)?.type!=='closed'&&!/closed|resolved/i.test(t.status||''))
export const expiring=()=>[
  ...expiringContracts().filter(x=>inScope(x._office)).map(x=>({kind:'Contract',name:x['Contract Name'],date:x['Contract End'],href:'#/m/1%3A6'})),
  ...expiringRates().filter(x=>inScope(x._office)).map(x=>({kind:'Rate',name:x['Rate Name'],date:x['Rate Expiry Date'],href:'#/m/1%3A7'})),
  ...expiringPolicies().filter(x=>inScope(x._office)).map(x=>({kind:'Policy',name:x['Policy Number']||x['Policy Name']||x['Insurance Company']||'Insurance policy',date:x['End Date'],href:'#/m/1%3A9'}))
].sort((a,b)=>String(a.date).localeCompare(String(b.date)))

// One card per dashboard option the signed-in user is allowed to see.
const CARDS={
  guards:()=>({n:count(scoped('guards')),label:'Guards',sub:count(scoped('deployments').filter(d=>d._status==='Open'))+' deployed now',href:'#/m/2%3A2A'}),
  estate:()=>({n:count(scoped('clients')),label:'Clients',sub:count(scoped('branches'))+' branches',href:'#/m/1%3A1'}),
  attendance:()=>({n:count(rows('attendance').filter(a=>a.Date===today())),label:'Attendance marks today',href:'#/m/3%3A3.1'}),
  expiry:()=>({n:count(expiring()),label:'Expiring soon',sub:'within '+setting('alertLeadDays')+' days',href:'#/m/1%3A6'}),
  payroll:()=>({n:count(scoped('salaryRuns')),label:'Salary runs',href:'#/m/4%3A4.8'}),
  billing:()=>({n:count(scoped('invoices')),label:'Invoices',href:'#/m/5%3A5.3'}),
  tickets:()=>({n:count(openTickets()),label:'Open tickets',href:'#/m/7%3A7.1'}),
  approvals:()=>({n:count(rows('resets').filter(r=>!r.done)),label:'Password requests',href:'#/m/0%3A11'}),
  stock:()=>({n:count(rows('issues').filter(i=>!i.returned&&!i.lost)),label:'Store items issued',href:'#/m/8%3A8.10'}),
  reports:()=>({n:count(rows('artefacts')),label:'Saved exports',href:'#/m/6%3A6.1'}),
  map:()=>{ const m=mapData(); return m.ok?{n:count(m.placed),label:'Branches on the map',sub:m.notPlaced.length+' not placed',href:'#/m/7%3A7.15'}:null }
}
export const visibleCards=()=>{ const order=Object.keys(CARDS); return dashboard().map(p=>{ const c=CARDS[p.key]?.(); return c&&{...c,key:p.key} }).filter(Boolean).sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key)) }
export function Cards(){
  const cards=visibleCards()
  return <div className="stats">{cards.map(c=><a key={c.key} className="stat" href={c.href}><span className="n">{c.n}</span><span className="l">{c.label}</span>{c.sub&&<span className="s">{c.sub}</span>}</a>)}</div>
}
function Bars({title,data,unit,empty='No data yet.'}){
  const max=Math.max(1,...data.map(d=>d[1])); const total=data.reduce((s,d)=>s+d[1],0)
  return <div className="card chart"><h3>{title}</h3>{!data.length&&<p className="muted">{empty}</p>}
    {data.map(([k,v])=><div className="bar" key={k} title={`${k}: ${v} ${unit} (${Math.round(v*100/total)}% of those shown)`}><span className="k">{k}</span><span className="t"><i style={{width:`${v*100/max}%`}}/></span><span className="v">{v}</span></div>)}</div>
}
function Charts({keys}){
  const guards=scoped('guards'); const open=scoped('deployments').filter(d=>d._status==='Open')
  const branch=Object.fromEntries(rows('branches').map(b=>[b._id,b])); const client=Object.fromEntries(rows('clients').map(c=>[c._id,c['Client Name']]))
  return <>
    {keys.has('guards')&&<Bars title="Guards by regional office" unit="guards" data={tally(guards,g=>g['Regional Office']||g._office)}/>}
    {keys.has('guards')&&<Bars title="Guards by status" unit="guards" data={tally(guards,g=>g._status||'Active')}/>}
    {keys.has('guards')&&keys.has('estate')&&<Bars title="Deployed guards by client (top 8)" unit="guards" data={tally(open,d=>client[branch[d.Branch]?.Client]).slice(0,8)} empty="No guards are deployed."/>}
  </>
}
function Attention({keys}){
  const items=[]
  if(keys.has('expiry')) expiring().forEach(x=>items.push({tag:x.kind+' expiring',text:x.name,note:'ends '+x.date,href:x.href}))
  if(keys.has('approvals')) rows('resets').filter(r=>!r.done).forEach(r=>items.push({tag:'Password request',text:r.name||r.email||'A user',note:r.at?String(r.at).slice(0,10):'',href:'#/m/0%3A11'}))
  if(keys.has('tickets')) openTickets().forEach(t=>items.push({tag:'Open ticket',text:t.number+' · '+t.subject,note:t.priority||'',href:'#/m/7%3A7.1'}))
  const kinds=[keys.has('expiry')&&'expiring contracts, rates or policies',keys.has('approvals')&&'password requests',keys.has('tickets')&&'open tickets'].filter(Boolean)
  if(!kinds.length) return null
  return <div className="card attn"><h3>Needs attention {items.length>0&&<span className="chip nv">{items.length}</span>}</h3>
    {!items.length&&<p className="muted">Nothing is waiting. There are no {kinds.join(', no ')}.</p>}
    {items.slice(0,12).map((x,i)=><a key={i} href={x.href}><span className="tag">{x.tag}</span><span className="x">{x.text}</span><span className="muted small">{x.note}</span></a>)}
    {items.length>12&&<p className="muted small">and {items.length-12} more</p>}</div>
}
export default function Dashboard(){
  useStore(); const u=me(); const newLook=useNewLook(); const keys=new Set(dashboard().map(p=>p.key))
  if(newLook) return <NewDash keys={keys}/>
  return <div className="dash"><h2 className="t">Dashboard</h2><p className="muted">Welcome, {u.name} · {roleOf(u)?.name} · {myOffices().join(', ')}</p><Cards/><div className="dgrid"><Attention keys={keys}/><Charts keys={keys}/></div></div>
}
