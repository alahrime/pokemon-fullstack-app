import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { preloadScreen } from './screens/chunks'
import { screenFromHash } from './lib/route'

// The address already says which screen is opening, so its chunk need not wait for the first render to ask.
preloadScreen(screenFromHash(window.location.hash))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
