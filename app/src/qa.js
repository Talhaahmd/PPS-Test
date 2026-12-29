// Specification audit: checks the app against the FRD data it was built from.
import { cfsOf, FRD, MODS, MODBYID, CFBYID, OIBYID, PHASES } from './core.js'
import { WORKSPACES } from './workspaces/index.jsx'
import { fieldsOf, noRecords } from './schema.js'
import { coverOf, specificOf } from './tests.js'
import { get } from './store.js'

export function runSpecAudit(){
  const out=[]; const add=(id,title,ok,detail,items=[])=>out.push({id,title,ok,detail,items})
  const frs=MODS.flatMap(m=>m.frs.map(f=>({...f,mod:m})))
  // Q1 counts
  const ids=frs.map(f=>f.id); const dup=ids.filter((x,i)=>ids.indexOf(x)!==i)
  add('Q01','Every requirement is present once (959 phase requirements + 93 Phase 0 flags = 1,052)',frs.length===1052&&!dup.length,`${frs.length} requirements, ${dup.length} duplicate ids`,dup)
  add('Q02','Every phase 0 to 8 is present with its modules',PHASES.every(p=>MODS.some(m=>m.phase===p[0])),PHASES.map(p=>`P${p[0]}: ${MODS.filter(m=>m.phase===p[0]).length}`).join(' · '))
  // tags
  const noPage=MODS.filter(m=>!(m.page>=1&&m.page<=439)); add('Q03','Every module carries its source tag: phase, module number, FRD page 1 to 439',!noPage.length,`${MODS.length-noPage.length} of ${MODS.length} modules tagged`,noPage.map(m=>m.id))
  const frNoPage=frs.filter(f=>!(f.page>=1&&f.page<=439)); add('Q04','Every requirement carries its FRD page',!frNoPage.length,`${frs.length-frNoPage.length} of ${frs.length}`,frNoPage.map(f=>f.id))
  const frNoAcc=frs.filter(f=>!f.acc||!f.pri); add('Q05','Every requirement shows acceptance criteria and priority',!frNoAcc.length,`${frs.length-frNoAcc.length} of ${frs.length}`,frNoAcc.map(f=>f.id))
  // conflicts / open items
  const cited=new Set(); MODS.forEach(m=>cfsOf(m).forEach(c=>cited.add(c)))
  const unknown=[...cited].filter(c=>!CFBYID[c]); add('Q06','Every conflict cited on a screen exists in the register',!unknown.length,`${cited.size} cited ids, ${unknown.length} unknown`,unknown)
  const orphan=FRD.confs.filter(c=>!cited.has(c.id)).map(c=>c.id); add('Q07','Every one of the 289 registered conflicts is shown on at least one module screen',orphan.length===0,`${FRD.confs.length-orphan.length} of ${FRD.confs.length} shown; the rest appear only in the Conflicts register page`,orphan)
  const oiCited=new Set(); MODS.forEach(m=>{ (JSON.stringify(m).match(/\bO-\d{1,3}\b/g)||[]).forEach(o=>oiCited.add(o)) })
  const oiUnknown=[...oiCited].filter(o=>!OIBYID[o]); add('Q08','Every open item cited on a screen exists in the register',!oiUnknown.length,`${oiCited.size} cited, ${oiUnknown.length} not in the FRD register (FRD defect: O-06 is cited in Module 2B.2 but the register starts at O-11)`,oiUnknown)
  const oiOrphan=FRD.ois.filter(o=>!oiCited.has(o.id.replace(/\*/g,''))).map(o=>o.id); add('Q09','Open items cited on a module screen',true,`${FRD.ois.length-oiOrphan.length} of ${FRD.ois.length} cited in a module; the other ${oiOrphan.length} are general items shown on the Open items page only`,oiOrphan)
  // screens
  const noScreen=MODS.filter(m=>!(WORKSPACES[m.id]||noRecords(m)||fieldsOf(m).length)); add('Q10','Every module opens a working screen (workspace, record screen, or an explicit behaviour-only note)',!noScreen.length,`${MODS.length-noScreen.length} of ${MODS.length}`,noScreen.map(m=>m.id))
  const ws=MODS.filter(m=>WORKSPACES[m.id]).length, none=MODS.filter(m=>noRecords(m)).length
  add('Q11','Screen types',true,`${ws} modules with a custom workspace · ${none} behaviour-only (no records by FRD design) · ${MODS.length-none} with a record screen`)
  // permissions
  const all=new Set(FRD.allPerms); const badPerm=[]; MODS.forEach(m=>(m.perms||[]).forEach(p=>{ if(!all.has(p)) badPerm.push(m.id+':'+p) }))
  add('Q12','Every permission a module names exists in the permission catalogue',!badPerm.length,`${all.size} permissions in the catalogue; ${badPerm.length} unknown references`,badPerm)
  const roles=get().roles; const unusedPerm=[...all].filter(p=>!roles.some(r=>r.perms.includes(p))); add('Q13','Every permission is granted to at least one role (Administrator holds all)',!unusedPerm.length,`${all.size-unusedPerm.length} of ${all.size}`,unusedPerm)
  // coverage
  const unc=frs.filter(f=>!coverOf({...f,mod:f.mod.id}).length); add('Q14','Requirements covered by at least one automated check',false,`${frs.length-unc.length} of ${frs.length} (${Math.round((frs.length-unc.length)*100/frs.length)}%); the other ${unc.length} need tester sign-off in the app (listed)`,unc.map(f=>f.id))
  const spec=frs.filter(f=>specificOf(f.id).length); const res=get().autoResults||{}; const failing=spec.filter(f=>specificOf(f.id).some(k=>res[k]&&!res[k].ok)); const notrun=spec.filter(f=>specificOf(f.id).some(k=>!res[k])); const unspec=frs.filter(f=>!specificOf(f.id).length&&!(coverOf({...f,mod:f.mod.id}).some(k=>k.startsWith('E-'))))
  add('Q14b','Requirements with a specific, named verification (exact rule from the requirement text, not keyword matching)',unspec.length===0&&!failing.length,`${frs.length-unspec.length} of ${frs.length} (${Math.round((frs.length-unspec.length)*100/frs.length)}%); failing: ${failing.length}; not yet run: ${notrun.length}`,unspec.map(f=>f.id))
  const tested=frs.filter(f=>get().tests[f.id]); add('Q15','Requirements signed off by a tester (Pass/Fail) in this browser',tested.length===frs.length,`${tested.length} of ${frs.length}`)
  // seed data
  const empty=MODS.filter(m=>!noRecords(m)&&!WORKSPACES[m.id]).filter(m=>{ const k=m.id==='x'?'':null; return false }); 
  return out
}
