import { useSyncExternalStore } from 'react'
import { FRD, MODS, MODBYID, CORE, OFFICES, CITIES, CITY_OFFICE, DESIGNATIONS, PROVINCES, today, CAP_KEYS } from './core.js'
import { buildSeed } from './seed.js'

const KEY='ppserp.state.v3'
let state=null, ver=0
const subs=new Set()
let noPersist=false
function persist(){ if(noPersist) return; try{ localStorage.setItem(KEY,JSON.stringify(state)) }catch(e){ console.warn('persist failed',e) } }
export function boot(){
  if(state) return state
  try{ const raw=localStorage.getItem(KEY); if(raw) state=JSON.parse(raw) }catch(e){}
  if(!state||state.v!==4) state=buildSeed()
  return state
}
boot()
export const get=()=>state
export function mutate(fn){ fn(state); ver++; persist(); subs.forEach(f=>f()) }
export function sandbox(fn){ const real=state; state=JSON.parse(JSON.stringify(real)); noPersist=true; try{ return fn() } finally{ state=real; noPersist=false } }
export function asUser(email,fn){ const real=state.session; const u=state.users.find(x=>x.email===email); state.session={userId:u.id}; try{ return fn(u) } finally{ state.session=real } }
export function resetAll(){ localStorage.removeItem(KEY); state=buildSeed(); ver++; subs.forEach(f=>f()) }
export function useStore(){ useSyncExternalStore(f=>{subs.add(f);return()=>subs.delete(f)},()=>ver); return state }

// ---------- identity and permissions ----------
export const me=()=>state.users.find(u=>u.id===state.session?.userId)||null
export const roleOf=(u)=>state.roles.find(r=>r.id===u?.roleId)
export const can=(perm,u=me())=>{ if(!u||!u.active) return false; if(u.superuser) return true; const r=roleOf(u); return !!r&&r.perms.includes(perm) }
export const canAny=(perms,u=me())=>!perms||!perms.length||perms.some(p=>can(p,u))
export const isWritePerm=(p)=>!/^(view|download|search|audit)/i.test(p)
export const canWrite=(m,u=me())=>{ if(!m.perms||!m.perms.length) return !!u; return m.perms.filter(isWritePerm).some(p=>can(p,u))||(!!u&&u.superuser) }
export const canRead=(m,u=me())=>{ if(!m.perms||!m.perms.length) return !!u; return canAny(m.perms,u) }
export const myOffices=(u=me())=>{ if(!u) return []; if(u.superuser||can('viewAllOffices',u)) return OFFICES; return [u.office,...(u.extraOffices||[])] }
export const inScope=(office,u=me())=>!office||myOffices(u).includes(office)

// ---------- audit and notifications ----------
export function audit(action,entity,before,after,extra={}){
  const u=me()
  state.audit.unshift({id:state.audit.length+1,at:new Date().toISOString(),actor:u?u.email:'System',actorId:u?.id||0,ip:'10.0.0.'+(u?u.id+10:1),channel:'screen',action,entity,before:before==null?null:JSON.stringify(before).slice(0,600),after:after==null?null:JSON.stringify(after).slice(0,600),...extra})
  if(state.audit.length>4000) state.audit.length=4000
}
export function notify(to,type,msg,link){ state.notifications.unshift({id:Date.now()+Math.random(),to,type,msg,link,at:new Date().toISOString(),seen:false,expires:new Date(Date.now()+30*864e5).toISOString()}) }
export const nextSeq=(k,start=1)=>{ state.seq[k]=(state.seq[k]||start-1)+1; return state.seq[k] }
export const setting=(k)=>state.settings[k]?.value
export const rows=(key)=>state.data[key]||(state.data[key]=[])
export const live=(key)=>rows(key).filter(r=>!r._deleted)
export const byId=(key,id)=>rows(key).find(r=>r._id===id)
export const nameOfRef=(key,id)=>{ const r=byId(key,id); if(!r) return ''; return r['Client Name']||r['Full Name']||r['Branch Name']||r['Rate Name']||r['Name']||r._label||r._id }
export function dataKeyOf(m){ return CORE[m.id]?.key||('m_'+m.id) }
export function userLabel(id){ const u=state.users.find(x=>x.id===id); return u?u.name:'' }
export function usersByRoleType(t){ return state.users.filter(u=>u.active&&roleOf(u)?.type===t) }
