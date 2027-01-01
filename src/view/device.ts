// iOS can pan the visual viewport as well as shrink it for the keyboard.
// Keep menus in that window without moving the canvas or following pinch zoom.
const viewport = window.visualViewport
if (viewport) {
  const root = document.documentElement
  const followKeyboard = () => {
    const top = viewport.scale === 1 ? Math.max(0, viewport.offsetTop) : 0
    const bottom = viewport.scale === 1 ? Math.max(0, root.clientHeight - top - viewport.height) : 0
    root.style.setProperty('--view-top', top + 'px')
    root.style.setProperty('--view-bottom', bottom + 'px')
  }
  viewport.addEventListener('resize', followKeyboard)
  viewport.addEventListener('scroll', followKeyboard)
  followKeyboard()
}
