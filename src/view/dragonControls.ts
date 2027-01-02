import { say } from '../i18n'
import './dragonControls.css'

export function dragonControls() {
  const touch = matchMedia('(pointer: coarse)').matches
  const skills = touch ? `
    <button type="button" data-deck="attack">${say('Hold to fire','长按喷火')}</button>
    <button type="button" data-deck="bash" id="wing-gust">${say('Wingbeat','振翅')}</button>
    <button type="button" data-deck="dash" id="wing-dash">${say('Surge','加速')}</button>
    <button type="button" data-deck="horn" id="wing-call" aria-label="${say('Sound the horn','吹响号角')}"><strong></strong></button>` : `
    <span>${say('Breathe fire','喷火')}<kbd>${say('Hold click','长按鼠标')}</kbd></span>
    <span id="wing-gust">${say('Wingbeat','振翅')}<kbd>Q</kbd></span>
    <span id="wing-dash">${say('Surge','加速')}<kbd>${say('Space','空格')}</kbd></span>
    <span id="wing-call"><strong></strong><kbd>R</kbd></span>`
  return `<div class="wing-controls dragon-controls" hidden>${skills}</div>`
}
