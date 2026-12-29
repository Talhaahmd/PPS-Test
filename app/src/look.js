// The current design is the default; "New look" can be switched off to see the earlier one.
import { useSyncExternalStore } from 'react'

const KEY='pps.look'
const subs=new Set()
const paint=()=>{ if(typeof document!=='undefined') document.body.classList.toggle('nl',isNewLook()) }
export function isNewLook(){ try{ return localStorage.getItem(KEY)!=='old' }catch(e){ return true } }
export function setNewLook(on){ localStorage.setItem(KEY,on?'new':'old'); paint(); subs.forEach(f=>f()) }
export const useNewLook=()=>useSyncExternalStore(f=>{ subs.add(f); return()=>subs.delete(f) },isNewLook)
paint()
