import { say } from '../i18n'
import './construction.css'

export function constructionHeader() {
  return `<header class="construction-header">
    <h2 id="road-title">${say('Build', '建设')}</h2>
    <div role="group" aria-labelledby="road-title">
      <button data-desk="town" aria-pressed="true">${say('Town', '城镇')}<kbd>B</kbd></button>
      <button data-desk="office" aria-pressed="false">${say('Kingdom', '王国')}<kbd>R</kbd></button>
    </div>
    <button data-road="close">${say('Back', '返回')} <kbd>Esc</kbd></button>
  </header>`
}

// The title and the sheet padding sit outside the scrollable office.
// Forward only vertical wheel motion there. Inside, native scrolling
// handles the site strip, details, touch and trackpad momentum.
function scrollKingdom(event: WheelEvent) {
  const desk = event.currentTarget as HTMLElement
  const office = desk.querySelector<HTMLElement>('#office')
  if (!office || office.contains(event.target as Node) || office.scrollHeight <= office.clientHeight ||
      event.defaultPrevented || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
  const line = Number.parseFloat(getComputedStyle(office).lineHeight) || 16
  const unit = event.deltaMode === 1 ? line : event.deltaMode === 2 ? office.clientHeight : 1
  event.preventDefault()
  office.scrollTop += event.deltaY * unit
}

// Keep the town DOM mounted, including its scroll position and selected branch.
export function showKingdom(desk: HTMLElement, shown: boolean) {
  desk.classList.toggle('kingdom-desk', shown)
  if (shown) desk.addEventListener('wheel', scrollKingdom, { passive: false })
  else desk.removeEventListener('wheel', scrollKingdom)
  for (const button of desk.querySelectorAll<HTMLButtonElement>('.construction-header [data-desk]'))
    button.setAttribute('aria-pressed', String(shown === (button.dataset.desk === 'office')))
}
