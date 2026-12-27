import type { Evacuation } from './content'

export const EVACUATE = 2 * 60
export const QUIET = 12 * 60
export const RETURN = 3 * 60

export function activity(a: Evacuation | undefined, tick: number) {
  if (!a) return 'productive'
  if (tick < a.start + EVACUATE) return 'evacuating'
  if (a.clear === undefined || tick < a.clear + QUIET) return 'disrupted'
  return tick < a.clear + QUIET + RETURN ? 'returning' : 'productive'
}

export function resumeAt(a?: Evacuation) {
  return a?.clear === undefined ? undefined : a.clear + QUIET + RETURN
}

// A second alarm while the residents are on the way back turns them
// around. The settlement can regain service only after a full quiet spell.
export function alarm(site: { evacuation?: Evacuation }, tick: number, danger: boolean) {
  const a = site.evacuation
  if (danger) {
    if (!a || (a.clear !== undefined && tick >= a.clear + QUIET)) site.evacuation = { start: tick }
    else if (a.clear !== undefined) delete a.clear
  } else if (a) {
    if (a.clear === undefined) a.clear = tick
    if (tick >= a.clear + QUIET + RETURN) delete site.evacuation
  }
}
