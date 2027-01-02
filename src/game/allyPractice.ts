import type { Basin } from './basin'
import type { Scar } from './chronicle'
import { TYPES, type HazardKind, type Kind } from './content'
import type { SparringRound } from './gauntlet'
import { HERO_HP, facing, type Vec } from './model'
import { RANKS, SKILLS } from './skillRules'
import { STARFALL_RADIUS } from './wilderness'
import { roleRadius } from './weapons'

// The first three encounters teach crossing allied fire, stepping into
// healing, and empowering a counterattack. Later ones mix the signals.
const pairs = {
  tank:       ['volley','ward'],
  wizard:     ['bolt','grove'],
  troll:      ['titan','horn'],
  ufo:        ['beam','ward'],
  volley:     ['tank','grove'],
  titan:      ['catapult','aura'],
  fireDrake:  ['sunwing','ward'],
  bolt:       ['fireDrake','horn'],
  catapult:   ['dragon','grove'],
  tower:      ['tower','aura'],
  sunwing:    ['wizard','ward'],
  starfall:   ['volley','grove'],
  quake:      ['starfall','aura'],
  axe:        ['shockwave','rage'],
  heavy:      ['volley','ward'],
  rush:       ['trap','horn'],
  bash:       ['troll','grove'],
  light:      ['bolt','aura'],
  trap:       ['trap','ward'],
  crossfire:  ['dragon','grove'],
  dragonfire: ['beam','ward'],
} as const satisfies Record<SparringRound, readonly [string,string]>
type Pair = typeof pairs[SparringRound]
export type Support = {attack:Pair[0]; gift:Pair[1]; healed:number}

const weapons:Record<Pair[0],[Kind,HazardKind,number]> = {
  volley:['archer','volley',74], bolt:['archer','bolt',18], tower:['archer','towerShot',62],
  trap:['archer','trap',SKILLS.trapRadius], beam:['ufo','beam',25], tank:['tank','charge',32],
  titan:['titan','slam',roleRadius('titan')], troll:['troll','slam',roleRadius('troll')],
  fireDrake:['fireDrake','shell',roleRadius('fireDrake')], sunwing:['sunwing','shell',roleRadius('sunwing')],
  catapult:['catapult','shell',roleRadius('catapult')], wizard:['wizard','spell',roleRadius('wizard')],
  dragon:['dragon','dive',92],
  starfall:['mage','spell',STARFALL_RADIUS], shockwave:['knight','slam',105],
}

export function allyPractice(b:Basin){
  const j=b.journey!, h=b.game.heroes[0], team=b.teams[0]
  const slot=team.muster!.entered
  j.join(h,'archer')
  const actor=b.units(0)[slot]
  team.mastery=3
  team.renown=RANKS[2]
  team.plan={...team.plan,specialty:'guardian'}
  let grove:Scar|undefined
  const at=(dx:number,dy:number)=>({x:h.x+dx,y:h.y+dy})
  return (name:SparringRound,enemy:Vec,wind:number):Support=>{
    const [attack,gift]=pairs[name]
    if(grove){
      const i=j.history.sites.indexOf(grove)
      if(i!==-1)j.history.sites.splice(i,1)
      grove=undefined
    }
    for(const z of b.zones)if(z.owner===0&&(z.kind==='ward'||z.kind==='trap'||z.kind==='fire'))z.left=0
    team.ward=0
    team.rageUntil=0
    team.horn=100
    h.horn=h.bash=h.rush=0
    if(gift==='ward'){
      // One roll away. Against the jaws the only clear route is sideways.
      const p=name==='trap'?at(139,0):at(0,-135)
      b.fight.warn('ward',0,p,p,SKILLS.wardRadius,wind+2,0)
    }else if(gift==='grove'){
      // Use the actual Memorial Garden, including its one-second heal tick.
      h.hp=HERO_HP-165
      const site=name==='starfall'?at(0,-222):name==='crossfire'?at(-215,42):at(218,32)
      grove={...site,id:-1,at:b.game.tick,town:0,kind:'battle',stage:'grove',
        fallen:0,blue:0,red:0,resting:0,dragon:false,tracks:[],claimed:b.game.tick}
      j.history.sites.push(grove)
    }else if(gift==='aura')team.ward=wind+2
    else if(gift==='rage'){
      h.dir=Math.PI
      team.rageUntil=b.game.tick+SKILLS.rageTime*60
    }

    const [unit,kind,r]=weapons[attack]
    // The blue shot follows just behind the red one, so it can still hit
    // the attacker after the player has rolled out of the way.
    let target:Vec=enemy
    if(name==='tank')target=at(127,73)
    if(name==='rush')target=at(65,-12)
    if(name==='starfall')target=at(-142,87)
    if(name==='quake')target=at(205,-13)
    if(name==='axe')target=at(-136,-40)
    if(name==='dragonfire')target=at(-195,-38)
    if(name==='tower')target=at(212,-46)
    if(name==='trap')target=at(-132,0)
    const side=target.x>h.x?-1:1
    const from=at(side*202,attack==='tower'?-105:attack==='tank'?42:90)
    if(attack==='beam'&&name==='ufo')Object.assign(from,at(-192,-89))
    if(attack==='titan'||attack==='troll')Object.assign(from,{x:target.x-side*96,y:target.y+112})
    if(name==='tank')Object.assign(from,at(-202,138))
    if(name==='wizard')Object.assign(from,at(162,129))
    if(name==='dragonfire')Object.assign(from,at(205,17))
    b.fight.stop(actor)
    team.major=-1
    actor.hp=TYPES[actor.kind].hp
    b.train(actor,unit)
    Object.assign(actor,from,{dir:facing(from,target),wait:8,stun:0,retiring:0,hurt:0,swing:0})
    if(TYPES[unit].major){
      team.major=actor.slot
      team.majorState={mode:'windup',deployed:-1,impact:-1,openUntil:-1}
    }
    if(kind==='towerShot'||attack==='starfall'||attack==='shockwave')b.fight.warn(kind,0,from,target,r,wind,32)
    else b.fight.warn(kind,0,actor,target,r,kind==='trap'?wind+1.5:wind,32,actor)
    return {attack,gift,healed:0}
  }
}
