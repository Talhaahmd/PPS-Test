import React from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import './newlook.css'
import App from './App.jsx'
import { installFileGuard } from './filecheck.js'
import { toast } from './ui.jsx'
installFileGuard(m=>toast(m,true))
createRoot(document.getElementById('root')).render(<App/>)
import * as ops from './ops.js'
import * as store from './store.js'
import * as core from './core.js'
import * as seed from './seed.js'
window.__app={ops,store,core,seed}
import * as tests from './tests.js'; window.__app.tests=tests
