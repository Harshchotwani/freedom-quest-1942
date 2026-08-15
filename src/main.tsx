import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { assetUrl } from './assetUrl'
import { paperDataUrl, resolvePaperUrl } from './three/textures'

const root = document.documentElement

// Start on the procedural sheet so nothing flashes, then upgrade to a real
// scanned paper texture if one is present in public/assets/textures.
root.style.setProperty('--paper-url', `url(${paperDataUrl()})`)
void resolvePaperUrl([assetUrl('assets/textures/paper-01.jpg'), assetUrl('assets/textures/paper-02.jpg')]).then((url) => {
  root.style.setProperty('--paper-url', url.startsWith('data:') ? `url(${url})` : `url("${url}")`)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
