import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import '@fontsource/chewy'
import '@fontsource/patrick-hand'
import '@fontsource/cabin-sketch/400.css'
import '@fontsource/cabin-sketch/700.css'
import './index.css'
import { App } from './App'
import { installUnlock } from './audio/engine'
import { IS_TOUCH } from './device'

installUnlock()
if (IS_TOUCH) document.documentElement.classList.add('touch')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <Analytics />
  </StrictMode>,
)
