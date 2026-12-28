import type { Packet } from './delivery'
import { Battle } from './battle'
import type { Destination, Scenario } from './content'
import { sendFieldOrder } from './fieldCommand'
import { thunderstep } from './thunderstep'
import { STEP, type Army, type Side } from './model'
import { cleanInput, pack, packSeats } from './wire'

export type Control =
  | { type: 'start'; size: Army; solo: boolean; round: number; scenario: Scenario; paused?: boolean }
  | ({ type: 'input'; side: Side } & Packet)
  | { type: 'pause'; paused: boolean }
  | { type: 'field'; round: number; order: { slots: number[]; goal: Destination } | { leap: number } }
  | { type: 'sync' }

export type FieldReply = {
  type: 'field'
  round: number
  result: ReturnType<typeof sendFieldOrder> | 'leap' | 'blocked'
}

let battle: Battle | undefined,
  solo = false,
  paused = false,
  prev = 0,
  lag = 0
const last = [0, 0]
function send() {
  if(solo) {
    const data=pack(battle!)
    self.postMessage(data,{transfer:[data]})
    return
  }
  const seats=packSeats(battle!)
  self.postMessage(seats,{transfer:seats})
}

self.onmessage = ({ data: msg }: MessageEvent<Control>) => {
  switch (msg.type) {
    case 'start':
      battle = new Battle(msg.size, msg.round, msg.scenario, msg.solo)
      solo = msg.solo
      last.fill(0)
      paused = msg.paused ?? false
      prev = performance.now()
      lag = 0
      send()
      break
    case 'input': {
      if (battle && !paused && battle.receive(msg.side, msg, cleanInput(msg.cmd, solo && battle.growth))) {
        last[msg.side] = performance.now()
      }
      break
    }
    case 'pause':
      paused = msg.paused
      battle?.release(0)
      battle?.release(1)
      prev = performance.now()
      lag = 0
      break
    case 'field': {
      if (!solo || !paused || !battle?.basin || !battle.growth || battle.outcome !== null || battle.round !== msg.round) return
      const action = msg.order
      const result = 'leap' in action
        ? thunderstep(battle.basin, action.leap) ? 'leap' : 'blocked'
        : sendFieldOrder(battle.basin, 0, action.slots, action.goal)
      // Thunderstep resumes combat. Settle impact casualties before sending
      // the landing frame. Ordinary orders stay on the paused tick.
      if (result === 'leap') battle.advance(true)
      send()
      self.postMessage({type: 'field', round: msg.round, result} satisfies FieldReply)
      break
    }
    case 'sync':
      if (battle) send()
  }
}

// Never fast-forward through a long browser suspension. Expire stale movement
// if a player's tab stops sending input while an online round is in progress.
setInterval(() => {
  if (!battle || paused || battle.outcome !== null) return
  const now = performance.now()
  lag += Math.min(100, now - prev) / 1000
  prev = now
  for (const side of [0, 1] as const) {
    if (last[side] && now - last[side] > 600) {
      battle.clearHeld(side)
      last[side] = 0
    }
  }
  let due = false
  while (lag >= STEP && battle.outcome === null) {
    lag -= STEP
    battle.advance(solo)
    if (battle.tick % 2 === 0 || battle.outcome !== null) due = true
  }
  if (due) send()
}, 8)
