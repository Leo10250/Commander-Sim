import { encodeLook, lookOptions, lookSwatches, readLook, validLook, type LookKey } from '../game/appearance'
import { defaultPlan, type Loadout } from '../game/content'
import type { Side } from '../game/model'
import { save, say, setting } from '../i18n'
import { miniFigure } from './basinArt'
import { icon } from './icons'
import { playerColor } from './playerColors'

// Two tabs can share preferences while playing different seats. Keep the
// guest's last choice with its rejoin token, including an untouched default.
function rememberGuest(invite: string, look: number) {
  if (!invite) return
  try {
    sessionStorage.setItem('alder-look-' + invite, String(look))
  } catch {
    /* In-memory choices still work in private windows. */
  }
}

export function initialLook(invite: string) {
  if (invite) {
    try {
      const stored = Number(sessionStorage.getItem('alder-look-' + invite) ?? NaN)
      if (validLook(stored)) return stored
    } catch { /* fall back to preferences */ }
  }
  const saved = Number(setting('look', 'NaN'))
  const look = validLook(saved) ? saved :
    invite ? encodeLook({ ...readLook(), gender: 1, hair: 2, color: 1, top: 2 }) : 0
  rememberGuest(invite, look)
  return look
}

const travelKit: Loadout = { ...defaultPlan(), armor: 'lightArmor' }

export function seatBadge(seat: Side) {
  const color = seat ? say('Yellow', '黄色') : say('Blue', '蓝色')
  return `<span class="seat-number" style="background-color:${playerColor(seat).base}" title="${color}">${seat + 1}P</span>`
}

export function seatFigure(host: boolean, expedition: boolean, look?: number, kit = travelKit) {
  // Both expedition heroes use the friendly sprite. Dye only the scarf and cape.
  const seat = host ? 0 : 1
  return look === undefined ? icon('people') :
    miniFigure(kit.weapon, expedition ? 0 : seat, false, 0, true, kit, 0, undefined, undefined, look, expedition ? seat : undefined)
}

// Patch the changed portrait only. A remote edit must leave the other
// player's active control, open picker, scroll position and readiness alone.
export function updatePortrait(host: boolean, expedition: boolean, look: number, ownKit?: Loadout) {
  const portrait = document.querySelector('.two-seats .' + (host ? 'blue' : 'red') + ' .seat-portrait')
  if (portrait) portrait.innerHTML = seatFigure(host, expedition, look)
  const mannequin = document.querySelector('.lobby .mannequin img')
  if (mannequin && ownKit) mannequin.outerHTML = seatFigure(host, expedition, look, ownKit)
}

function choices() {
  return {
    gender: [say('Gender', '性别'), say('Male', '男'), say('Female', '女')],
    hair: [say('Hairstyle', '发型'), say('Tousled', '短碎发'), say('Bob', '短直发'), say('Ponytail', '马尾'),
      say('Topknot', '发髻'), say('Braid', '长辫'), say('Shaved', '光头')],
    color: [say('Hair color', '发色'), say('Ink', '墨黑'), say('Chestnut', '栗棕'), say('Gold', '金黄'),
      say('Auburn', '红棕'), say('Silver', '银白'), say('Jade', '青绿'), say('Violet', '紫色'), say('Rose', '玫红')],
    skin: [say('Skin tone', '肤色'), say('Honey', '蜜色'), say('Fair', '白皙'), say('Tan', '小麦色'), say('Deep', '深棕')],
    top: [say('Top', '上衣'), say('Blue tunic', '蓝色短袍'), say('Crimson coat', '红色外套'),
      say('Green vest', '绿色背心'), say('Ivory robe', '米白长袍'), say('Violet wrap', '紫色披肩'), say('Black leather', '黑色皮衣')],
    legs: [say('Bottoms', '下装'), say('Navy trousers', '深蓝长裤'), say('Leather trousers', '皮裤'),
      say('Ivory trousers', '米白长裤'), say('Violet skirt', '紫色短裙'), say('Steel greaves', '钢制护胫')],
    boots: [say('Shoes', '鞋子'), say('Leather boots', '皮靴'), say('Black boots', '黑靴'),
      say('Steel boots', '钢靴'), say('Red boots', '红靴'), say('Gold boots', '金靴')],
  } satisfies Record<LookKey, string[]>
}

export function editLook(invite: string, expedition: boolean, initial: number, changed: (look: number) => void) {
  const editor = document.createElement('dialog')
  const current = readLook(initial)
  const options = choices()
  const figure = (look: number) => seatFigure(!invite, expedition, look)
  const group = (key: LookKey) => {
    const [label, ...names] = options[key]
    const colors = key !== 'gender' && key !== 'hair' ? lookSwatches[key] : undefined
    return `<fieldset data-part="${key}"><legend>${label}${colors ? `<span>${names[current[key]]}</span>` : ''}</legend>
      <div>${names.map((name, i) => `<label title="${name}">
        <input type="radio" name="${key}" value="${i}" aria-label="${name}" ${current[key] === i ? 'checked' : ''}>
        ${colors ? `<i style="background:${colors[i]}"></i>` : name}</label>`).join('')}</div></fieldset>`
  }
  editor.id = 'appearance'
  editor.className = 'ui-sheet'
  editor.setAttribute('aria-labelledby', 'appearance-title')
  editor.innerHTML = `<header><h2 id="appearance-title">${expedition ? seatBadge(invite ? 1 : 0) : ''}${say('Appearance', '角色外观')}</h2>
    <button type="button" class="ui-button primary">${say('Done', '完成')}</button></header>
    <div class="look-layout">
      <div class="look-preview">${figure(initial)}</div>
      <div class="look-options">${(Object.keys(options) as LookKey[]).map(group).join('')}</div>
    </div>`
  editor.querySelector('button')!.onclick = () => editor.close()
  // Let the native modal trap focus and handle Escape without exiting the room.
  editor.onkeydown = e => { if (e.key === 'Escape') e.stopPropagation() }
  editor.onclose = () => {
    editor.remove()
    document.querySelector<HTMLButtonElement>('[data-act=appearance]')?.focus({ preventScroll: true })
  }
  editor.onchange = e => {
    const input = e.target
    if (!(input instanceof HTMLInputElement) || !input.checked || !Object.hasOwn(options, input.name)) return
    const key = input.name as LookKey, index = Number(input.value)
    if (!Number.isInteger(index) || index < 0 || index >= lookOptions[key]) return
    current[key] = index
    const value = encodeLook(current)
    const title = input.closest('fieldset')?.querySelector('legend span')
    if (title) title.textContent = options[key][index + 1]
    editor.querySelector('.look-preview')!.innerHTML = figure(value)
    rememberGuest(invite, value)
    save('look', String(value))
    changed(value)
  }
  document.querySelector('#app')!.append(editor)
  editor.showModal()
}
