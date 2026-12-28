// Each dynasty has two possible final branches. No map coordinates or
// discoveries are consulted to choose the opponent's play style.
export const rivalBranch = (seed: number) => (Math.imul(seed, 1397) >>> 0) % 6
export const RIVALS = [
  {
    name: ['Iron Court', '铁王庭'],
    style: ['Fortifies and lays siege', '筑城围攻'],
    home: ['tower','training','barracks'], frontier: ['smith','tower'],
    attack: 205, raid: 88, scout: 24,
  },
  {
    name: ['Veil Covenant', '幽幕盟约'],
    style: ['Hunts relics and arms its mages', '争夺圣物，武装法师'],
    home: ['smith','training','tower'], frontier: ['smith','barracks'],
    attack: 163, raid: 68, scout: 12,
  },
  {
    name: ['Red Fang', '赤牙部落'],
    style: ['Raids your supply lines', '突袭补给线'],
    home: ['training','smith','barracks'], frontier: ['training','tower'],
    attack: 108, raid: 35, scout: 10,
  },
] as const
export const rival = (seed: number) => RIVALS[rivalBranch(seed) >> 1]
