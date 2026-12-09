import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/chewy'
import '@fontsource/patrick-hand'
import '@fontsource/cabin-sketch/400.css'
import '@fontsource/cabin-sketch/700.css'
import './index.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
