// One bounded integer travels in lobby messages, snapshots and old-style
// campaign graphs. The choices are cosmetic, independent of the loadout.
export const lookOptions = { gender:2, hair:6, color:8, top:6, legs:5, boots:5, skin:4 } as const
export const lookSwatches = {
  color: ['#34304d','#945332','#ffc14e','#d45337','#cfdef2','#2bb7a3','#995cdd','#e3679e'],
  top: ['#4281e7','#dd4347','#359d67','#f7e6bf','#9759cd','#50465a'],
  legs: ['#455888','#945139','#eddaa4','#9e4e85','#9cb1ca'],
  boots: ['#9c5938','#43384c','#a1bcd9','#c93b43','#f4ad35'],
  skin: ['#ffcc87','#ffe1bf','#ce8655','#925035'],
}
export type LookKey = keyof typeof lookOptions
export type Look = Record<LookKey, number>
export const lookKeys = Object.keys(lookOptions) as LookKey[]
const combinations = Object.values(lookOptions).reduce<number>((n, size) => n * size, 1)

export function validLook(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < combinations
}

export function encodeLook(l: Look) {
  return lookKeys.reduceRight((n, key) => n * lookOptions[key] + l[key], 0)
}

export function readLook(code = 0): Look {
  const look = {} as Look
  let value = validLook(code) ? code : 0
  for (const k of lookKeys) {
    look[k] = value % lookOptions[k]
    value = Math.floor(value / lookOptions[k])
  }
  return look
}
