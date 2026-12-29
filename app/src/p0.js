// Phase 0: access, users, roles, permissions, relationships, regions and offices, settings, reset requests.
import { get, mutate, me, can, audit, setting, roleOf, live, rows, byId, myOffices, notify } from './store.js'
import { pwOk, setPw } from './hash.js'
import { today } from './core.js'

const R=(ok,extra={})=>({ok,...extra})
const deny=(perm)=>R(false,{error:`Permission denied: ${perm} is required.`,denied:perm})
const need=(perm)=>{ const u=me(); if(!u) return R(false,{error:'Sign in first.'}); return (u.superuser||can(perm))?null:deny(perm) }
const nowIso=()=>new Date().toISOString()
const emailKey=(e)=>String(e||'').trim().toLowerCase()
export const CONTACT_RE=/^\+92-3\d{2}-\d{7}$/
export const GENERIC_FAIL='Invalid email or password.'

// ---------- password policy (FR-USR-04, FR-CFG-02) ----------
export function passwordPolicy(pw){
  const min=setting('passwordMin'),max=setting('passwordMax')
  if(!pw||pw.length<min||pw.length>max) return `Password must be ${min} to ${max} characters.`
  if(!/[A-Za-z]/.test(pw)||!/\d/.test(pw)) return 'Password needs at least one letter and one digit.'
  return null
}

// ---------- sessions and sign-in (FR-AUT-*) ----------
export function attemptLogin(email,password,loginType,ctx={}){
  const ip=ctx.ip||'10.0.0.77', ua=ctx.ua||(typeof navigator!=='undefined'?navigator.userAgent.slice(0,60):'test-agent')
  const errs={}; if(!String(email||'').trim()) errs.email='Email is mandatory.'; if(!password) errs.password='Password is mandatory.'
  if(Object.keys(errs).length) return R(false,{error:'Please complete the fields marked.',errs,noAttempt:true})
  const st=get(); const u=st.users.find(x=>emailKey(x.email)===emailKey(email)); const nowMs=Date.now()
  const logFail=(known)=>mutate(s=>{ if(known){ s.failedAttempts=s.failedAttempts||[]; s.failedAttempts.unshift({email:emailKey(email),loginType:Number(loginType),at:nowIso(),ip,ua}) } s.loginHistory.unshift({at:nowIso(),email:emailKey(email),ok:false,msg:'Sign-in refused'}) })
  const failCount=(uid)=>mutate(s=>{ const x=s.users.find(y=>y.id===uid); const win=setting('lockoutWindowMinutes')*60000; x.failTimes=(x.failTimes||[]).filter(t=>nowMs-t<win); x.failTimes.push(nowMs); x.failed=x.failTimes.length; if(x.failTimes.length>=setting('lockoutAttempts')){ x.lockedUntil=new Date(nowMs+setting('lockoutMinutes')*60000).toISOString(); x.failTimes=[]; x.failed=0; audit('lockout','User '+x.email,null,{until:x.lockedUntil}) } })
  if(!u||u.deleted){ logFail(false); return R(false,{error:GENERIC_FAIL}) }
  if(u.lockedUntil&&new Date(u.lockedUntil)>new Date(nowMs)){ logFail(true); return R(false,{error:`This account is locked. Try again after ${u.lockedUntil.slice(11,16)} (FR-AUT-05).`,locked:true}) }
  if(!pwOk(u,password)){ logFail(true); failCount(u.id); return R(false,{error:GENERIC_FAIL}) }
  if(!u.active){ logFail(true); return R(false,{error:GENERIC_FAIL}) }   // active flag checked only after credentials pass (FR-AUT-03)
  if(Number(loginType)!==u.loginType){ logFail(true); return R(false,{error:GENERIC_FAIL}) }
  let sid
  mutate(s=>{ const x=s.users.find(y=>y.id===u.id); x.failed=0; x.failTimes=[]; x.lockedUntil=null; x.lastLogin=nowIso(); sid='S'+Date.now().toString(36)+Math.floor(Math.random()*999)
    s.session={userId:u.id,sid,at:nowMs,last:nowMs}; s.sessions.unshift({sid,userId:u.id,email:u.email,role:s.roles.find(r=>r.id===u.roleId)?.name,loginAt:x.lastLogin,ip,logoutAt:null,reason:null})
    s.loginHistory.unshift({at:x.lastLogin,email:u.email,ok:true,msg:'Signed in'}); audit('login','User '+u.email,null,{loginType:Number(loginType)}) })
  return R(true,{user:u,sid})
}
function closeSessionRow(s,sid,reason){ const row=s.sessions.find(r=>r.sid===sid&&!r.logoutAt); if(row){ row.logoutAt=nowIso(); row.reason=reason } }
export function signOut(reason='Signed out'){ mutate(s=>{ if(s.session) closeSessionRow(s,s.session.sid,reason); audit('logout','Session',null,{reason}); s.session=null }) }
export function endSessionsOf(s,userId,reason,exceptSid){ s.sessions.forEach(r=>{ if(r.userId===userId&&!r.logoutAt&&r.sid!==exceptSid){ r.logoutAt=nowIso(); r.reason=reason } }) }
// every request: the session must still be open for an active account (FR-PRF-04)
export function sessionValid(){ const st=get(); const ss=st.session; if(!ss) return false; const u=st.users.find(x=>x.id===ss.userId); if(!u||!u.active||u.deleted) return false; const row=st.sessions.find(r=>r.sid===ss.sid); return !row||!row.logoutAt }
export function idleLimitMinutes(enrollment){ return enrollment?setting('enrollIdleMinutes'):setting('idleMinutes') }
export function idleExpired(enrollment,u=me(),last=get().session?.last,nowMs=Date.now()){ if(!u) return false; if(u.superuser&&setting('superuserIdleExempt')===1) return false; return nowMs-last>idleLimitMinutes(enrollment)*60000 }
export function unlockUser(id){ const d=need('updateUser'); if(d) return d; mutate(s=>{ const x=s.users.find(y=>y.id===id); x.lockedUntil=null; x.failed=0; x.failTimes=[]; audit('unlock','User '+x.email,null,{unlocked:true}) }); return R(true) }

// ---------- users (FR-USR-*, FR-PRF-*) ----------
const officeBelongs=(office,region)=>{ const o=get().offices.find(x=>x.name===office); return !!o&&o.region===region }
export function validateUserFields(f,{isNew,id}={}){
  const e={}; const st=get()
  if(!String(f.name||'').trim()) e.name='Name is mandatory.'
  if(!String(f.email||'').trim()) e.email='Email is mandatory.'; else if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email='Enter a valid email.'
  else if(st.users.some(u=>u.id!==id&&emailKey(u.email)===emailKey(f.email))) e.email='Email is already registered (deleted accounts keep their email reserved).'
  if(isNew||f.password){ const pe=passwordPolicy(f.password); if(pe) e.password=pe }
  if(!f.roleId||!st.roles.some(r=>r.id===f.roleId)) e.roleId='Role is mandatory.'
  if(!f.region) e.region='Region is mandatory.'; if(!f.office) e.office='Regional Office is mandatory.'
  if(f.region&&f.office&&!officeBelongs(f.office,f.region)) e.office='That office does not belong to the selected region.'
  if(!f.contact) e.contact='Contact number is mandatory.'; else if(!CONTACT_RE.test(f.contact)) e.contact='Use the format +92-3XX-XXXXXXX.'
  if(![1,2].includes(Number(f.loginType))) e.loginType='User type is mandatory.'
  if(f.linkedGuard){ if(!byId('guards',f.linkedGuard)) e.linkedGuard='Guard not found.'; else if(st.users.some(u=>u.id!==id&&u.linkedGuard===f.linkedGuard&&!u.deleted)) e.linkedGuard='That guard already has an account.' }
  return e
}
export function createUser(f,channel='form'){
  const d=need('createUser'); if(d) return d
  const e=validateUserFields(f,{isNew:true}); if(Object.keys(e).length) return R(false,{error:'Please correct the fields marked.',errs:e})
  let nu; mutate(s=>{ nu={id:Math.max(0,...s.users.map(u=>u.id))+1,email:f.email.trim(),name:f.name.trim(),roleId:f.roleId,superuser:false,office:f.office,region:f.region,extraOffices:[],active:true,loginType:Number(f.loginType),failed:0,lockedUntil:null,created:today(),lastLogin:null,contact:f.contact,address:f.address||'',skype:f.skype||'',deleted:false,linkedGuard:f.linkedGuard||null,statusHistory:[],overrides:{grant:[],revoke:[]},queue:f.linkedGuard?[]:['Approvals','Reminders'],pic:null}
    setPw(nu,f.password); s.users.push(nu); audit('create','User '+nu.email,null,{name:nu.name,role:nu.roleId,office:nu.office,loginType:nu.loginType,linkedGuard:nu.linkedGuard},{channel}); s.audit[0].channel=channel })
  return R(true,{user:nu})
}
export function bulkCreateUsers(table){
  const d=need('userBulkOperations'); if(d) return d
  if(table.length>500) return R(false,{error:'At most 500 rows per import.'})
  const created=[],errors=[]
  table.forEach((r,i)=>{ const f={name:r.Name,email:r.Email,password:r.Password,roleId:get().roles.find(x=>x.name===r.Role)?.id,region:r.Region,office:r.Office,contact:r['Contact Number'],loginType:r['User Type']==='Employee'?2:1}; const e=validateUserFields(f,{isNew:true}); const dup=created.find(c=>emailKey(c)===emailKey(f.email))
    if(dup) e.email='email already registered'; if(Object.keys(e).length) errors.push({row:i+2,reason:Object.values(e).join('; ')}); else { const x=createUser(f,'bulk'); if(x.ok) created.push(f.email); else errors.push({row:i+2,reason:x.error}) } })
  return R(true,{created:created.length,errors})
}
export function workloadOf(u){
  const st=get(); const r=roleOf(u); const out={clients:0,branches:0,guards:0,supervisors:0}
  if(r?.type==='Supervisor'){ const act=st.assoc.filter(a=>!a.end&&a.user===u.id&&a.kind==='Supervisor'); act.forEach(a=>{ const c=byId('clients',a.client); const b=a.branch?byId('branches',a.branch):null; if(c&&c._status==='Active'&&!c._deleted&&(!b||(b._status==='Active'&&!b._deleted))) { if(a.branch) out.branches++; else out.clients++ } })
    out.guards=live('guards').filter(g=>g.Supervisor===u.id&&live('deployments').some(d=>d.Guard===g._id&&d._status==='Open')).length }
  if(r?.type==='Manager'){ out.supervisors=st.mgrSup.filter(m=>!m.end&&m.manager===u.id).length; st.assoc.filter(a=>!a.end&&a.user===u.id&&a.kind==='Manager').forEach(a=>{ const c=byId('clients',a.client); const b=a.branch?byId('branches',a.branch):null; if(c&&c._status==='Active'&&!c._deleted&&(!b||(b._status==='Active'&&!b._deleted))){ if(a.branch) out.branches++; else out.clients++ } }) }
  return out
}
const workloadBlock=(u)=>{ const w=workloadOf(u); const n=w.clients+w.branches+w.guards+w.supervisors; return n?`Transfer the workload first: ${w.clients} client and ${w.branches} branch assignments, ${w.guards} deployed guards, ${w.supervisors} supervisors.`:null }
export function setActive(id,active,reason=''){
  const d=need('updateUser'); if(d) return d
  const u=get().users.find(x=>x.id===id); if(!u) return R(false,{error:'User not found.'})
  if(!active){ if(u.superuser&&get().users.filter(x=>x.superuser&&x.active&&!x.deleted).length<2) return R(false,{error:'At least one active superuser must remain (FR-PRM-07).'}); const w=workloadBlock(u); if(w) return R(false,{error:w,workload:workloadOf(u)}) }
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const old=x.active; x.active=!!active; x.statusHistory.unshift({at:nowIso(),from:old?'Active':'Inactive',to:active?'Active':'Inactive',by:me().email,reason}); if(!active) endSessionsOf(s,id,'Account deactivated'); audit('status','User '+x.email,{active:old},{active:!!active,reason}) })
  return R(true)
}
export function deleteUser(id,reason=''){
  const d=need('deleteUser'); if(d) return d
  const u=get().users.find(x=>x.id===id); if(!u) return R(false,{error:'User not found.'}); if(u.superuser&&get().users.filter(x=>x.superuser&&x.active&&!x.deleted).length<2) return R(false,{error:'At least one active superuser must remain (FR-PRM-07).'})
  const w=workloadBlock(u); if(w) return R(false,{error:w})
  mutate(s=>{ const x=s.users.find(y=>y.id===id); x.deleted=true; x.active=false; x.deletedAt=nowIso(); x.deletedBy=me().email; endSessionsOf(s,id,'Account deleted'); audit('delete','User '+x.email,{active:true},{deleted:true,reason}) })
  return R(true)
}
export function updatePersonal(id,patch){
  const own=me()?.id===id; if(!own){ const d=need('updateUser'); if(d) return d }
  const e={}; if(patch.contact!==undefined&&patch.contact&&!CONTACT_RE.test(patch.contact)) e.contact='Use the format +92-3XX-XXXXXXX.'
  if(patch.picSizeKB!==undefined&&patch.picSizeKB>2048) e.pic='The picture is over 2 MB.'; if(patch.picType&&!/^(image\/jpeg|image\/png)$/.test(patch.picType)) e.pic='Only JPG or PNG pictures are accepted.'
  if(Object.keys(e).length) return R(false,{error:Object.values(e)[0],errs:e})
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const b={address:x.address,skype:x.skype,contact:x.contact}; ['address','skype','contact'].forEach(k=>{ if(patch[k]!==undefined) x[k]=patch[k] }); if(patch.picName) x.pic={name:patch.picName,kb:patch.picSizeKB}; audit('update','User '+x.email,b,{address:x.address,skype:x.skype,contact:x.contact}) })
  return R(true)
}
export function adminSetPassword(id,pw){
  const d=need('updateUserPassword'); if(d) return d; const pe=passwordPolicy(pw); if(pe) return R(false,{error:pe})
  mutate(s=>{ const x=s.users.find(y=>y.id===id); setPw(x,pw); x.failTimes=[]; x.lockedUntil=null; endSessionsOf(s,id,'Password set by administrator'); audit('password','User '+x.email,null,{by:'administrator'}) }); return R(true)
}
export function changeOwnPassword(cur,next){
  const u=me(); if(!u) return R(false,{error:'Sign in first.'}); if(!pwOk(u,cur)) return R(false,{error:'The current password is wrong.'})
  const pe=passwordPolicy(next); if(pe) return R(false,{error:pe})
  mutate(s=>{ const x=s.users.find(y=>y.id===u.id); setPw(x,next); endSessionsOf(s,u.id,'Password changed',s.session?.sid); audit('password','User '+x.email,null,{by:'self'}) }); return R(true)
}
export function changeRole(id,roleId){
  const d=need('updateUserRole'); if(d) return d; const u=get().users.find(x=>x.id===id); const nr=get().roles.find(r=>r.id===roleId); if(!u||!nr) return R(false,{error:'User or role not found.'})
  const oldT=roleOf(u)?.type; if(oldT!==nr.type&&['Supervisor','Manager'].includes(oldT)){ const w=workloadBlock(u); if(w) return R(false,{error:w}) }
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const old=x.roleId; x.roleId=roleId; audit('role','User '+x.email,{role:old},{role:roleId}) }); return R(true)
}
export function assignOffices(id,offices){
  const d=need('updateUserPermissions'); if(d) return d; const valid=get().offices.filter(o=>o.active).map(o=>o.name)
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const b=[...x.extraOffices]; x.extraOffices=[...new Set(offices.filter(o=>valid.includes(o)&&o!==x.office))]; audit('offices','User '+x.email,{extra:b},{extra:x.extraOffices}) }); return R(true)
}
export function setSuperuser(id,flag){
  const u=me(); if(!u?.superuser) return R(false,{error:'Only a superuser can change the superuser flag.'})
  const t=get().users.find(x=>x.id===id); if(!flag&&t.superuser&&get().users.filter(x=>x.superuser&&x.active&&!x.deleted).length<2) return R(false,{error:'Removing the flag from the last active superuser is refused (FR-PRM-07).'})
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const b=x.superuser; x.superuser=!!flag; audit('superuser','User '+x.email,{superuser:b},{superuser:!!flag}) }); return R(true)
}
export function setOverride(id,perm,on){
  const d=need('updateUserPermissions'); if(d) return d
  mutate(s=>{ const x=s.users.find(y=>y.id===id); const g=new Set(x.overrides.grant); on?g.add(perm):g.delete(perm); x.overrides.grant=[...g].sort(); audit('override','User '+x.email,{perm,was:!on},{perm,now:!!on}) }); return R(true)
}
export const permSource=(u,perm)=>{ if(u.superuser) return 'superuser'; if(roleOf(u)?.perms.includes(perm)) return 'role'; if(u.overrides?.grant?.includes(perm)) return 'override'; return 'not held' }

// ---------- roles (FR-ROL-*, FR-PRM-*) ----------
export function createRole({name,type='Standard',perms=[],desc=''}){
  const d=need('addNewUserTypes'); if(d) return d; const n=String(name||'').trim(); if(!n) return R(false,{error:'Role name is mandatory.'})
  if(get().roles.some(r=>r.name.toLowerCase()===n.toLowerCase())) return R(false,{error:'A role with that name already exists.'})
  if(type!=='Standard'&&!me().superuser) return R(false,{error:'Only a superuser can set a role type other than Standard.'})
  const all=new Set(get().data?null:null); let role
  mutate(s=>{ role={id:'r-'+Date.now().toString(36),name:n,type,desc,perms:[...new Set(perms)].sort()}; s.roles.push(role); audit('create','Role '+n,null,{type,perms:role.perms.length}) }); return R(true,{role})
}
export function renameRole(id,name){ const d=need('manageUserTypes'); if(d) return d; const n=String(name||'').trim(); if(!n) return R(false,{error:'Role name is mandatory.'}); if(get().roles.some(r=>r.id!==id&&r.name.toLowerCase()===n.toLowerCase())) return R(false,{error:'A role with that name already exists.'})
  mutate(s=>{ const r=s.roles.find(x=>x.id===id); const b=r.name; r.name=n; audit('rename','Role '+b,{name:b},{name:n}) }); return R(true) }
export function setRoleType(id,type){ if(!me()?.superuser) return R(false,{error:'Only a superuser can set the role type.'}); if(!['Standard','Supervisor','Manager'].includes(type)) return R(false,{error:'Role type must be Standard, Supervisor or Manager.'})
  mutate(s=>{ const r=s.roles.find(x=>x.id===id); const b=r.type; r.type=type; audit('roletype','Role '+r.name,{type:b},{type}) }); return R(true) }
export function deleteRole(id){ const d=need('manageUserTypes'); if(d) return d; const n=get().users.filter(u=>u.roleId===id&&!u.deleted).length; if(n) return R(false,{error:`The role is held by ${n} user(s); reassign them first.`,count:n})
  mutate(s=>{ const r=s.roles.find(x=>x.id===id); s.roles=s.roles.filter(x=>x.id!==id); audit('delete','Role '+r.name,r,null) }); return R(true) }
export function permDiff(roleId,next){ const r=get().roles.find(x=>x.id===roleId); const cur=new Set(r.perms); const nx=new Set(next); return {add:[...nx].filter(p=>!cur.has(p)),remove:[...cur].filter(p=>!nx.has(p))} }
export function updateRolePerms(roleId,next,{confirmed=false,typedName=''}={}){
  const d=need('updateUserPermissions'); if(d) return d; const r=get().roles.find(x=>x.id===roleId); const diff=permDiff(roleId,next)
  if(!confirmed) return R(false,{error:'Confirm the summary of changes before saving.',needsConfirm:true,diff})
  if(next.length===0&&typedName!==r.name) return R(false,{error:'Removing every permission requires typing the role name.',needsName:true,diff})
  mutate(s=>{ const x=s.roles.find(y=>y.id===roleId); x.perms=[...new Set(next)].sort(); audit('permissions','Role '+x.name,{removed:diff.remove},{added:diff.add}) }); return R(true,{diff})
}

// ---------- manager and supervisor relationship (FR-MSR-*) ----------
export const mgrOf=(sup,date=today())=>get().mgrSup.find(m=>m.supervisor===sup&&m.start<=date&&(!m.end||m.end>date))
export function assignSupToMgr(sup,mgr,{confirm=false,date=today()}={}){
  const d=need('managerSupervisorRelationship'); if(d) return d
  const su=get().users.find(u=>u.id===sup),mu=get().users.find(u=>u.id===mgr); if(roleOf(su)?.type!=='Supervisor'||roleOf(mu)?.type!=='Manager') return R(false,{error:'Choose a Supervisor-type user and a Manager-type user.'})
  const cur=mgrOf(sup); if(cur&&cur.manager===mgr) return R(false,{error:'The supervisor already reports to that manager.'}); if(cur&&!confirm) return R(false,{error:'The supervisor already reports to another manager; confirm to move.',needsConfirm:true})
  mutate(s=>{ const c=s.mgrSup.find(m=>m.supervisor===sup&&!m.end); if(c) c.end=date; s.mgrSup.push({id:'MS'+Date.now(),manager:mgr,supervisor:sup,start:date,end:null}); audit('assign','Manager–supervisor '+su.name,{manager:c?.manager},{manager:mgr}) }); return R(true)
}
export function releaseSup(sup,date=today()){ const d=need('managerSupervisorRelationship'); if(d) return d; const c=get().mgrSup.find(m=>m.supervisor===sup&&!m.end); if(!c) return R(false,{error:'The supervisor has no active manager.'}); mutate(s=>{ s.mgrSup.find(m=>m.id===c.id).end=date; audit('release','Manager–supervisor',{manager:c.manager},{end:date}) }); return R(true) }
export function switchManagers(a,b){ const d=need('managerSupervisorRelationship'); if(d) return d; if(a===b) return R(false,{error:'Choose two different managers.'})
  let moved=0; mutate(s=>{ const t=today(); const A=s.mgrSup.filter(m=>m.manager===a&&!m.end),B=s.mgrSup.filter(m=>m.manager===b&&!m.end); [...A,...B].forEach(m=>{ m.end=t; moved++ }); A.forEach(m=>s.mgrSup.push({id:'MS'+Math.random().toString(36).slice(2,8),manager:b,supervisor:m.supervisor,start:t,end:null})); B.forEach(m=>s.mgrSup.push({id:'MS'+Math.random().toString(36).slice(2,8),manager:a,supervisor:m.supervisor,start:t,end:null})); audit('switch','Managers',{a,b},{closed:moved}) }); return R(true,{closed:moved}) }
export const reportingAsAt=(date)=>get().mgrSup.filter(m=>m.start<=date&&(!m.end||m.end>date))

// ---------- client and branch supervisor associations (FR-CSA-*, FR-SWT-*) ----------
export function resolveAssoc(client,branch,kind='Supervisor',date=today()){
  const st=get(); const act=(b)=>st.assoc.find(a=>a.kind===kind&&a.client===client&&(a.branch||null)===(b||null)&&a.start<=date&&(!a.end||a.end>date))
  const br=branch&&act(branch); if(br) return {user:br.user,level:'branch'}; const cl=act(null); if(cl) return {user:cl.user,level:'client'}
  return {user:null,level:null,message:`This location has no ${kind.toLowerCase()} assigned.`}
}
const syncCache=(s)=>{ s.data.clients.forEach(c=>{ const a=s.assoc.find(x=>x.client===c._id&&!x.branch&&!x.end&&x.kind==='Supervisor'); c.Supervisor=a?a.user:null; const m=s.assoc.find(x=>x.client===c._id&&!x.branch&&!x.end&&x.kind==='Manager'); c.Manager=m?m.user:null }); s.data.branches.forEach(b=>{ const a=s.assoc.find(x=>x.branch===b._id&&!x.end&&x.kind==='Supervisor'); b['Branch Supervisor']=a?a.user:null; const m=s.assoc.find(x=>x.branch===b._id&&!x.end&&x.kind==='Manager'); b['Branch Manager']=m?m.user:null }) }
export function assignSupervisor(client,branch,user,{kind='Supervisor',confirm=true,date=today()}={}){
  const d=need(kind==='Manager'?'assignClientManager':'assignClientSupervisor'); if(d) return d; const c=byId('clients',client); if(!c) return R(false,{error:'Choose a client.'}); if(branch&&byId('branches',branch)?.Client!==client) return R(false,{error:'The branch does not belong to the client.'})
  const u=get().users.find(x=>x.id===user); if(!u||!u.active||roleOf(u)?.type!==kind) return R(false,{error:`Choose an active ${kind}-type user.`})
  mutate(s=>{ s.assoc.filter(a=>a.client===client&&(a.branch||null)===(branch||null)&&a.kind===kind&&!a.end).forEach(a=>{ a.end=date }); s.assoc.push({id:'AS'+(++s.assocSeq),client,branch:branch||null,user,kind,start:date,end:null}); syncCache(s); audit('assign',(branch?'Branch ':'Client ')+(c['Client Name']),{kind},{user,kind}) }); return R(true)
}
export function revokeAssoc(id,date=today()){ const d=need('assignClientSupervisor'); if(d) return d; const a=get().assoc.find(x=>x.id===id&&!x.end); if(!a) return R(false,{error:'Association not found or already closed.'}); if(!a.branch) return R(false,{error:'Only a branch-level assignment can be revoked here; reassign the client instead.'})
  mutate(s=>{ s.assoc.find(x=>x.id===id).end=date; syncCache(s); audit('revoke','Association '+id,{user:a.user},{end:date}) }); return R(true) }
export function switchSupervisors(a,b){
  const d=need('assignClientSupervisor'); if(d) return d; if(a===b) return R(false,{error:'Choose two different supervisors.'})
  const t=today(); let n=0; mutate(s=>{ const act=(u)=>s.assoc.filter(x=>x.user===u&&x.kind==='Supervisor'&&!x.end); const A=act(a),B=act(b); [...A,...B].forEach(x=>{ x.end=t; n++ })
    A.forEach(x=>s.assoc.push({id:'AS'+(++s.assocSeq),client:x.client,branch:x.branch,user:b,kind:'Supervisor',start:t,end:null})); B.forEach(x=>s.assoc.push({id:'AS'+(++s.assocSeq),client:x.client,branch:x.branch,user:a,kind:'Supervisor',start:t,end:null})); syncCache(s); audit('switch','Supervisors',{a,b},{closed:n,guardsMoved:0}) }); return R(true,{swapped:n}) }
export function transferGuardsOp(from,to,only){
  const d=need('transferGuards'); if(d) return d; if(from===to) return R(false,{error:'Choose two different supervisors.'}); const tu=get().users.find(u=>u.id===to); if(!tu?.active) return R(false,{error:'The destination supervisor is inactive.'})
  const guards=live('guards').filter(g=>g.Supervisor===from&&(!only||only.includes(g._id))); const elig=guards.filter(g=>live('deployments').some(x=>x.Guard===g._id&&x._status==='Open')); const skipped=guards.length-elig.length
  mutate(s=>{ const t=nowIso(); elig.forEach(g=>{ const x=s.data.guards.find(y=>y._id===g._id); x._supHist=x._supHist||[{user:from,start:x._created||'2026-09-25',end:null}]; const open=x._supHist.find(h=>!h.end); if(open) open.end=t; x._supHist.push({user:to,start:t,end:null}); x.Supervisor=to }); audit('transfer','Guards',{from},{to,moved:elig.length,skipped,ids:elig.map(g=>g._id)}) })
  return R(true,{moved:elig.length,skipped}) }
export function transferClientsOp(from,to){
  const d=need('transferClients'); if(d) return d; if(from===to) return R(false,{error:'Choose two different supervisors.'}); const t=today(); let moved=0,skipped=0
  mutate(s=>{ s.assoc.filter(a=>a.user===from&&a.kind==='Supervisor'&&!a.end).forEach(a=>{ const c=s.data.clients.find(x=>x._id===a.client); const b=a.branch?s.data.branches.find(x=>x._id===a.branch):null; if(c._status!=='Active'||(b&&b._status!=='Active')){ skipped++; return } a.end=t; s.assoc.push({id:'AS'+(++s.assocSeq),client:a.client,branch:a.branch,user:to,kind:'Supervisor',start:t,end:null}); moved++ }); syncCache(s); audit('transfer','Clients',{from},{to,moved,skipped}) })
  return R(true,{moved,skipped}) }

// ---------- regions and offices (FR-ORG-*) ----------
export function saveRegion(name,id){ const d=need('manageRegionsOffices'); if(d) return d; const n=String(name||'').trim(); if(!n) return R(false,{error:'Region name is mandatory.'}); if(get().regions.some(r=>r.id!==id&&r.name.toLowerCase()===n.toLowerCase())) return R(false,{error:'A region with that name already exists.'})
  mutate(s=>{ if(id){ const r=s.regions.find(x=>x.id===id); const b=r.name; r.name=n; s.offices.forEach(o=>{ if(o.region===b) o.region=n }); audit('update','Region '+b,{name:b},{name:n}) } else { s.regions.push({id:'R'+Date.now(),name:n,active:true}); audit('create','Region '+n,null,{name:n}) } }); return R(true) }
export function saveOffice(f,id){
  const d=need('manageRegionsOffices'); if(d) return d; const e={}; const st=get()
  if(!st.regions.some(r=>r.name===f.region)) e.region='Choose a region.'; if(!String(f.name||'').trim()) e.name='Office name is mandatory.'; else if(st.offices.some(o=>o.id!==id&&o.name.toLowerCase()===f.name.trim().toLowerCase())) e.name='An office with that name already exists.'
  const code=String(f.code||''); const old=id?st.offices.find(o=>o.id===id):null
  if(!/^[A-Z]{1,5}$/.test(code)) e.code='Series code is 1 to 5 capital letters, no digits.'; else if(st.offices.some(o=>o.id!==id&&o.code===code)) e.code='That series code is already used.'
  if(old?.codeLocked&&code!==old.code) e.code='The series code is locked once a guard identifier has been issued.'
  const lat=f.lat===''||f.lat==null?null:Number(f.lat),lon=f.lon===''||f.lon==null?null:Number(f.lon)
  if(lat!=null&&(isNaN(lat)||lat<-90||lat>90||!/^-?\d+(\.\d{1,6})?$/.test(String(f.lat)))) e.lat='Latitude is −90 to 90 with up to 6 decimals.'
  if(lon!=null&&(isNaN(lon)||lon<-180||lon>180||!/^-?\d+(\.\d{1,6})?$/.test(String(f.lon)))) e.lon='Longitude is −180 to 180 with up to 6 decimals.'
  if(Object.keys(e).length) return R(false,{error:'Please correct the fields marked.',errs:e})
  mutate(s=>{ const rec={region:f.region,name:f.name.trim(),code,fax:f.fax||'',lat,lon,address:f.address||'',contacts:f.contacts||[]}; if(id){ const o=s.offices.find(x=>x.id===id); const b={...o}; if(b.name!==rec.name) s.users.forEach(u=>{ if(u.office===b.name) u.office=rec.name }); Object.assign(o,rec); audit('update','Office '+o.name,b,o) } else { const o={id:'O'+Date.now(),...rec,active:true,nextGuardNo:1001,codeLocked:false}; s.offices.push(o); audit('create','Office '+o.name,null,o) } }); return R(true) }
export function deleteOffice(id){ const d=need('manageRegionsOffices'); if(d) return d; const o=get().offices.find(x=>x.id===id); const users=get().users.filter(u=>!u.deleted&&(u.office===o.name||u.extraOffices.includes(o.name))).length; const guards=rows('guards').filter(g=>g._office===o.name).length
  if(users||guards) return R(false,{error:`The office has ${users} user(s) and ${guards} guard(s); it cannot be deleted. Deactivate it instead.`,users,guards}); mutate(s=>{ s.offices=s.offices.filter(x=>x.id!==id); audit('delete','Office '+o.name,o,null) }); return R(true) }
export function setOfficeActive(id,active){ const d=need('manageRegionsOffices'); if(d) return d; mutate(s=>{ const o=s.offices.find(x=>x.id===id); o.active=!!active; audit('status','Office '+o.name,null,{active}) }); return R(true) }
export function deleteRegion(id){ const d=need('manageRegionsOffices'); if(d) return d; const r=get().regions.find(x=>x.id===id); const n=get().offices.filter(o=>o.region===r.name).length; if(n) return R(false,{error:`The region has ${n} office(s); it cannot be deleted.`}); mutate(s=>{ s.regions=s.regions.filter(x=>x.id!==id); audit('delete','Region '+r.name,r,null) }); return R(true) }
// guard identifier series: <CODE>-<n>, per office, never reused (FR-ORG-08)
export function issueGuardId(officeName){ let id=null; mutate(s=>{ const o=s.offices.find(x=>x.name===officeName); id=o.code+'-'+o.nextGuardNo; o.nextGuardNo++; o.codeLocked=true }); return id }

// ---------- settings (FR-CFG-*) ----------
export function saveSetting(key,value){
  const d=need('manageSystemSettings'); if(d) return d; const s0=get().settings[key]; if(!s0) return R(false,{error:'Unknown setting.'})
  if(value===undefined||value===null) return R(false,{error:'Change the value before saving.'})
  if(typeof s0.value==='number'){ const n=Number(value); if(value===''||isNaN(n)) return R(false,{error:'Enter a number.'}); if(s0.min!=null&&(n<s0.min||n>s0.max)) return R(false,{error:`${key} must be between ${s0.min} and ${s0.max}.`}); 
    if(key==='ageMin'&&n>=get().settings.maxGuardAge.value) return R(false,{error:'Minimum age must be lower than the maximum age.'}); if(key==='maxGuardAge'&&n<=get().settings.ageMin.value) return R(false,{error:'Maximum age must be higher than the minimum age.'})
    if(key==='passwordMin'&&n>get().settings.passwordMax.value) return R(false,{error:'Minimum length cannot exceed the maximum length.'})
    mutate(s=>{ const b=s.settings[key].value; s.settings[key].value=n; audit('setting','Setting '+key,{value:b},{value:n}) }); return R(true) }
  mutate(s=>{ const b=s.settings[key].value; s.settings[key].value=value; audit('setting','Setting '+key,{value:b},{value:value}) }); return R(true) }
export function saveLogo(key,{name,type,sizeKB,dataUrl=''}){ const d=need('manageSystemSettings'); if(d) return d; if(!/^(image\/png|image\/jpeg|image\/svg\+xml)$/.test(type)) return R(false,{error:'Logos are PNG, JPG or SVG.'}); if(sizeKB>1024) return R(false,{error:'The logo is over 1 MB.'})
  mutate(s=>{ const b=s.settings[key].value; s.settings[key].value=dataUrl||name; audit('setting','Setting '+key,{value:b?'(logo)':''},{value:name}) }); return R(true) }
export const overdueMentalCount=()=>live('guards').filter(g=>{ const f=g['Mental Fitness Date']; if(!f) return true; return (new Date(today())-new Date(f))/864e5>setting('mentalWindowDays') }).length

// ---------- password reset requests (FR-RST-*) ----------
export function raiseReset(email,loginType,ctx={}){
  const ip=ctx.ip||'10.0.0.77',ua=ctx.ua||'browser'; if(Number(loginType)===2) return R(true,{employee:true,message:'Employees: please contact your administrator.'})
  if(!String(email||'').trim()) return R(false,{error:'Email is mandatory.'})
  const u=get().users.find(x=>emailKey(x.email)===emailKey(email)&&x.loginType===1&&!x.deleted)
  mutate(s=>{ s.data.resets=s.data.resets||[]; const ex=s.data.resets.find(r=>r.email===emailKey(email)&&r.state==='Pending'); if(ex){ ex.at=nowIso(); ex.repeats=(ex.repeats||1)+1; audit('reset','Reset request '+ex._id,null,{repeat:ex.repeats},{}) } else { const r={_id:'RS'+Date.now().toString(36),email:emailKey(email),userId:u?.id||null,noMatch:!u,at:nowIso(),state:'Pending',ip,ua,repeats:1}; s.data.resets.unshift(r); audit('reset','Reset request '+r._id,null,{email:r.email,noMatch:r.noMatch}) } })
  return R(true,{message:'If the address belongs to a System User, an administrator has been asked to help. Nothing else has changed.'}) }   // same response for known and unknown (FR-RST-02)
export function visibleResets(){ const u=me(); const d=need('viewPasswordResetRequests'); if(d) return d; const offs=myOffices(u); const out=rows('resets').filter(r=>{ if(!r.userId) return true; const t=get().users.find(x=>x.id===r.userId); return t&&(offs.includes(t.office)||t.extraOffices.some(o=>offs.includes(o))) }); return R(true,{rows:out}) }
export function completeReset(id,pw,note=''){ const d=need('updatePasswordResetRequests'); if(d) return d; const r=rows('resets').find(x=>x._id===id); if(!r||r.state!=='Pending') return R(false,{error:'The request is not pending.'}); if(!r.userId) return R(false,{error:'No matching account for this request.'}); const pe=passwordPolicy(pw); if(pe) return R(false,{error:pe})
  mutate(s=>{ const x=s.users.find(y=>y.id===r.userId); setPw(x,pw); x.failTimes=[]; x.lockedUntil=null; endSessionsOf(s,x.id,'Password reset'); const q=s.data.resets.find(y=>y._id===id); q.state='Completed'; q.by=me().email; q.doneAt=nowIso(); q.note=note; audit('reset','Reset request '+id,{state:'Pending'},{state:'Completed'}) }); return R(true) }
export function rejectReset(id,reason){ const d=need('updatePasswordResetRequests'); if(d) return d; if(!String(reason||'').trim()) return R(false,{error:'Rejecting needs a reason.'}); const r=rows('resets').find(x=>x._id===id); if(!r||r.state!=='Pending') return R(false,{error:'The request is not pending.'})
  mutate(s=>{ const q=s.data.resets.find(y=>y._id===id); q.state='Rejected'; q.reason=reason; q.by=me().email; q.doneAt=nowIso(); audit('reset','Reset request '+id,{state:'Pending'},{state:'Rejected',reason}) }); return R(true) }
