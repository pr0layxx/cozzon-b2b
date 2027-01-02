import './popup'
// Use the active CSS theme for browser chrome and external checkout.
export function primaryColour() {
  return getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
}

function updateBrowserColour() {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', primaryColour())
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', updateBrowserColour, { once: true })
} else {
  updateBrowserColour()
}
