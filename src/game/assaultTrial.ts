import type { Basin } from './basin'
import { MILESTONES, type Kind } from './content'
import { fieldRole, type FieldRole } from './fieldRoles'
import { layout, portal } from './rampart'
import { deployTrial } from './warTrial'

// Horse on the wings, infantry ahead of the bows, a lane for the ram.
function station(role: FieldRole, i: number, kind: Kind) {
  switch (role) {
    case 'cavalry': return [76 - Math.floor(i / 4) * 30, (i % 2 ? 1 : -1) * (i % 4 < 2 ? 151 : 179)]
    case 'infantry': return [100 - Math.floor(i / 10) * 25, (i % 10 - 4.5) * 26]
    case 'ranged': return [-80 - Math.floor(i / 10) * 26, (i % 10 - 4.5) * 26]
    case 'support': return [-52, (i - 2) * 41]
    case 'siege': return kind === 'ram' ? [136, -55] : [-155, (i - 3) * 42]
  }
}

// A checkpoint after the banners have answered. Leave the same workers,
// town watches, companions and enemy patrols on their campaign assignments.
export function startAssault(b: Basin) {
  const g = b.game, [hero, rival] = g.heroes
  deployTrial(g, 'banners')
  const j = b.journey!, army = j.banners!, gate = layout(-1, 1)!.edges[0]
  const dir = gate.nx
  const approach = (depth: number, across: number) => ({
    x: gate.x + dir * depth, y: gate.y + across,
  })

  const enemy = b.teams[1], muster = enemy.muster!, defenders = b.units(1)
  enemy.era = 1
  enemy.points = MILESTONES[1]
  enemy.cap = b.fieldLimit(1)
  b.land.add(1, -1, 'gate', gate, true)
  const levy: Kind[] = ['shield', 'pike', 'archer', 'knight', 'warrior', 'archer']
  while (muster.entered < 54) {
    const u = defenders[muster.entered++]
    b.enlist(u, gate)
    b.train(u, levy[u.slot % levy.length])
  }
  let n = 0
  for (const u of defenders) if (u.hp && !u.group && !u.duty) {
    Object.assign(u, approach(48 + Math.floor(n / 10) * 29, (n % 10 - 1) * 28))
    b.constrain(u, 1)
    n++
  }
  Object.assign(rival, approach(206, 80), { dir: dir > 0 ? Math.PI : 0 })
  b.strengths[1] = enemy.ground = g.army.count(rival)
  g.army.command(rival, 'hold', g.tick)

  // The commander has scouted the gate and fallen back to the line.
  Object.assign(hero, portal(gate, -1, 66))
  b.survey[0].refresh(b, 0)
  Object.assign(hero, approach(-265, 102), { dir: dir > 0 ? 0 : Math.PI })
  army.order({ action: 'call' })
  g.army.command(hero, 'hold', g.tick)
  const field = b.units(0).filter(u => u.hp && !u.group && !army.homeSlots.includes(u.slot) &&
    !army.unavailable.includes(u.slot))
  const counts = { infantry: 0, cavalry: 0, ranged: 0, support: 0, siege: 0 }
  for (const u of field) {
    const role = fieldRole(u.kind)
    const [x, y] = station(role, counts[role]++, u.kind)
    Object.assign(u, { x: hero.x + dir * x, y: hero.y + y, dir: hero.dir })
    b.constrain(u, 0)
    u.formation = { x: u.x - hero.x, y: u.y - hero.y }
  }
  g.army.refreshRoster(b)
  b.survey[0].refresh(b, 0)
  b.survey[1].refresh(b, 1)
  army.refresh()
  j.reports.length = 0
}
