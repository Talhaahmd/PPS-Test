import React from 'react'
import DeploymentWs from './Deployment.jsx'
import P5W from './Phase5.jsx'
import P6W from './Phase6.jsx'
import P7W from './Phase7.jsx'
import P8W from './Phase8.jsx'
import * as A from './Admin.jsx'
import * as P1W from './Phase1.jsx'
import * as P2W from './Phase2.jsx'
import * as P3W from './Phase3.jsx'
import P4W from './Phase4.jsx'
import { MODS } from '../core.js'

const W={}
W['0:1']=A.AuthWs; W['0:2']=A.UsersWs; W['0:3']=A.UsersWs; W['0:4']=A.RolesWs; W['0:5']=A.PermWs; W['0:6']=A.MsrWs; W['0:7']=A.TransferWs; W['0:8']=A.ClientSupWs; W['0:9']=A.OfficesWs; W['0:10']=A.SettingsWs; W['0:11']=A.ResetWs
W['1:2']=()=><P1W.MastersWs kinds={['clientTypes','locations']}/>; W['1:8']=()=><P1W.MastersWs kinds={['provinces','cities','guardTypes','exServiceCats','contractTypes','equipmentTypes','docTypes','taxRates','invoiceHeaders','defaultPricing']}/>; W['1:5']=P1W.AssocWs; W['1:7']=P1W.CoverageWs; W['1:10']=P1W.DemandsWs; W['1:11']=P1W.LifecycleWs; W['1:12']=P1W.ClientDocsWs; W['1:3']=P1W.ReadinessWs
W['1:X5']=(p)=><><P1W.ReadinessWs/><DeploymentWs {...p}/></>; W['2:2B.14']=DeploymentWs; W['2:2C.1']=DeploymentWs; W['2:2C.4']=DeploymentWs; W['2:2C.8']=DeploymentWs
MODS.filter(m=>m.phase===2).forEach(m=>{ const [sub,n]=[m.num.replace(/\..*/,''),+m.num.split('.')[1]]
  if(sub==='2B') W[m.id]=n===9?P2W.ResidenceWs:n>=13?((p)=><><P1W.ReadinessWs/><DeploymentWs {...p}/></>):P2W.GuardRecordWs
  if(sub==='2C') W[m.id]=[1,2,3,4,7,12].includes(n)?((p)=><><DeploymentWs {...p}/>{(n===1||n===4)&&<P2W.DeployOpsWs {...p}/>}</>):P2W.DeployOpsWs
  if(sub==='2D') W[m.id]=P2W.StatusAdminWs
  if(sub==='2E') W[m.id]=P2W.SearchWs
  if(sub==='2F') W[m.id]=P2W.FormsWs })
W['3:3.1']=P3W.GuardAttendanceWs; W['3:3.2']=P3W.ClientAttendanceWs; W['3:3.3']=P3W.MarkingWs; W['3:3.4']=P3W.ImportWs
;['5','6','7'].forEach(n=>W['3:3.'+n]=P3W.TrainingWs); W['3:3.8']=P3W.CoursesWs; W['3:3.9']=P3W.HousesWs; W['3:3.10']=P3W.HousesWs
MODS.filter(m=>m.phase===4).forEach(m=>{ W[m.id]=P4W })
MODS.filter(m=>m.phase===5).forEach(m=>{ W[m.id]=P5W })
MODS.filter(m=>m.phase===6).forEach(m=>{ W[m.id]=P6W })
MODS.filter(m=>m.phase===7).forEach(m=>{ W[m.id]=P7W })
MODS.filter(m=>m.phase===8).forEach(m=>{ W[m.id]=P8W })
export const WORKSPACES=W
