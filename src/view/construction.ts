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

// Keep the town DOM mounted, including its scroll position and selected branch.
export function showKingdom(desk: HTMLElement, shown: boolean) {
  desk.classList.toggle('kingdom-desk', shown)
  for (const button of desk.querySelectorAll<HTMLButtonElement>('.construction-header [data-desk]'))
    button.setAttribute('aria-pressed', String(shown === (button.dataset.desk === 'office')))
}
