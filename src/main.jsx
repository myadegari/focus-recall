// The shell bridge must load before the store, which picks its storage backend at import time.
import './shell/tauri'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'
import { registerServiceWorker } from './lib/pwa'
registerServiceWorker()
createRoot(document.getElementById('root')).render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
