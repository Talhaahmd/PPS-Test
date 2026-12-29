// Review mode: off shows a plain ERP, on shows module numbers, FRD pages, requirements and conflict flags.
import { useSyncExternalStore } from 'react'

const KEY='pps.review'
const subs=new Set()
const paint=()=>{ if(typeof document!=='undefined') document.body.classList.toggle('clean',!isReview()) }
export function isReview(){ try{ return localStorage.getItem(KEY)==='1' }catch(e){ return false } }
export function setReview(on){ localStorage.setItem(KEY,on?'1':'0'); paint(); subs.forEach(f=>f()) }
export const useReview=()=>useSyncExternalStore(f=>{ subs.add(f); return()=>subs.delete(f) },isReview)
// Removes FRD references from messages shown to users when review mode is off.
export const tidy=(t)=>isReview()||typeof t!=='string'?t:t
  .replace(/\s*\([^()]*(?:FR-[A-Z]|CF-[0-9P]|\bO-\d|\bFRD\b|Phase \d)[^()]*\)/g,'')
  .replace(/\s*\b(?:FR-[A-Z]{2,4}-\d+|CF-(?:P\d-)?\d+)\b/g,'')
// For stored names and table cells: drops only open-item and conflict tags, so real text such as an address is untouched.
export const plain=(t)=>isReview()||typeof t!=='string'?t:t.replace(/\s*\([^()]*(?:\bO-\d+|CF-(?:P\d-)?\d+|FR-[A-Z]{2,4}-\d+)[^()]*\)/g,'')
// For built-in report and import descriptions, which name the delivery phase.
export const noPhase=(t)=>isReview()||typeof t!=='string'?t:t.replace(/\s*\(Phase \d[A-Z]?\)/g,'').replace(/\bPhase \d[A-Z]?(?: ·)? /g,'')
paint()
