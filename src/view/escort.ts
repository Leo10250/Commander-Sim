import type { Mob } from '../game/content'
import type { Merchant } from '../game/princes'
import { say } from '../i18n'
import { stormDelay } from './stormText'

// The marker, journal and compass must agree on who has the load. A raid
// takes priority over escort distance, even while the hero is catching up.
export function escortCue(cart: Merchant, creatures: readonly Mob[]) {
  const thief = cart.thief === undefined ? undefined : creatures.find(m => m.id === cart.thief && m.hp)
  if (thief) return { state: 'stolen', target: thief, action: say('Stop thief!', '拦住劫匪！') } as const
  // Fog can hide a fleeing thief. Keep the alarm at the site of the loss.
  if (!cart.good) return { state: 'stolen', target: cart, action: say('Cargo stolen!', '货物被劫！') } as const
  if (cart.grab || cart.ambushed)
    return { state: 'attacked', target: cart, action: say(`Defend ${cart.name}!`, `保护${cart.name}！`) } as const
  if (cart.storm) return { state: 'storm', target: cart, action: stormDelay() } as const
  if (cart.unguarded) return { state: 'behind', target: cart, action: say('Catch up!', '跟上商车！') } as const
  return { state: 'guarded', target: cart, action: say(`Escort ${cart.name}`, `护送${cart.name}`) } as const
}
export type EscortCue = ReturnType<typeof escortCue>
