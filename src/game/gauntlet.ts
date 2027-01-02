import type { Basin } from './basin'
import { allyPractice, type Support } from './allyPractice'
import { TYPES, type HazardKind, type Kind } from './content'
import { HERO_HP, dist2, facing, type Vec } from './model'
import { DIVE_FIRE } from './skirmish'
import { roleRadius } from './weapons'
import { STARFALL_RADIUS } from './wilderness'

// A local sparring circuit. The workers use normal hit tests, movement,
// interrupts and dodges. Only the casting schedule and recovery are staged.
export const rounds = [
  'tank', 'wizard', 'troll', 'ufo', 'volley', 'titan', 'fireDrake', 'bolt',
  'catapult', 'tower', 'sunwing', 'starfall', 'quake', 'axe', 'heavy', 'rush',
  'bash', 'light', 'trap', 'crossfire', 'dragonfire',
] as const
export type SparringRound = typeof rounds[number]
export type PracticeAction = -1 | 1 | 'loop' | {index:number}
export type Gauntlet = {
  index: number
  total: number
  pattern: SparringRound
  loop: boolean
  jump?: number
  result?: number
  support?: Support
}

export function choosePattern(s:Gauntlet,action:PracticeAction){
  if(action==='loop')s.loop=!s.loop
  else if(typeof action==='number')s.jump=((s.jump??s.index)+action+s.total)%s.total
  else if(Number.isInteger(action.index)&&action.index>=0&&action.index<s.total)s.jump=action.index
}

export function startGauntlet(b: Basin, mixed=false) {
  const g=b.game,[h,rival]=g.heroes
  // Open ground on the trial seed, away from the ford and raiding parties.
  const home={x:1170,y:750}, camp={x:rival.x,y:rival.y}
  const actors=b.units(1).filter(u=>u.hp).slice(0,mixed?3:2)
  const state:Gauntlet={index:0,total:rounds.length,pattern:rounds[0],loop:false}
  b.gauntlet=state
  Object.assign(h,home,{dir:0})
  const allies=mixed?allyPractice(b):undefined
  const at=(dx:number,dy:number)=>({x:h.x+dx,y:h.y+dy})
  let began=0, end=0, loss=0, hp=h.hp
  let follow: (()=>void) | undefined
  function cast(unit:Kind,kind:HazardKind,from:Vec,to:Vec,r:number,wind:number,power:number,slot=0){
    const u=actors[slot]
    u.hp=TYPES[u.kind].hp
    b.train(u,unit)
    Object.assign(u,from,{dir:facing(from,to),wait:6,stun:0,retiring:0,hurt:0,swing:0})
    if(TYPES[unit].major) {
      b.teams[1].major=u.slot
      b.teams[1].majorState={mode:'windup',deployed:-1,impact:-1,openUntil:-1}
    }
    if(mixed&&slot===0)wind+=unit==='troll'?1.12:.44
    b.fight.warn(kind,1,u,to,r,wind,power,u)
    end=Math.max(end,g.tick+Math.ceil(wind*60)+2)
  }
  function begin(i:number){
    // A wizard or bash can leave a ward behind after its caster exits.
    for(const z of b.zones)if(z.kind==='ward'&&z.owner===1)z.left=0
    for(const u of actors){
      b.fight.stop(u)
      Object.assign(u,camp,{wait:6,stun:0})
    }
    g.army.chops[1]=null
    b.teams[1].major=-1
    Object.assign(rival,camp,{act:'idle',time:0,wind:undefined,dir:Math.PI,hp:HERO_HP})
    if(dist2(h,home)>215**2)Object.assign(h,home)
    h.hp=hp=HERO_HP
    h.stamina=100
    loss=0
    began=end=g.tick
    follow=undefined
    state.index=(i+rounds.length)%rounds.length
    state.pattern=rounds[state.index]
    delete state.result
    delete state.jump
    const name=state.pattern
    switch(name){
      case 'heavy': case 'light': case 'bash': case 'rush': {
        const wind=name==='heavy'?1.2:name==='rush'?0.9:0.75
        const from=at(name==='rush'?-143:name==='heavy'?72:43,name==='rush'?25:-13)
        Object.assign(rival,from,{dir:facing(from,h),act:name,time:0,wind})
        end+=Math.ceil(wind*60)+2
        break
      }
      case 'axe': {
        const u=actors[0]
        u.hp=TYPES[u.kind].hp
        b.train(u,'axe')
        Object.assign(u,at(-60,-25),{stun:0,retiring:0})
        u.dir=facing(u,h)
        g.army.chops[1]={slot:u.slot,dir:u.dir,time:0}
        end+=50
        break
      }
      case 'quake':
        b.fight.warn('slam',-1,at(155,-80),h,148,1.85,38)
        end+=114
        break
      case 'starfall':
        for(const dx of [0,-165,165]){
          const point=at(dx,dx*.36)
          b.fight.warn('spell',-1,point,point,STARFALL_RADIUS,dx?1.9:1.45,32)
        }
        end+=116
        break
      case 'tower':
        b.fight.warn('towerShot',1,at(234,-97),h,62,1.15,38)
        end+=72
        break
      case 'crossfire':
        cast('archer','volley',at(182,-79),h,78,1.65,34)
        follow=()=>cast('tank','charge',at(-175,-75),at(143,61),32,1.62,40,1)
        break
      case 'dragonfire':
        cast('dragon','dive',at(-201,-38),h,92,1.8,42)
        follow=()=>cast('ufo','beam',at(182,-94),at(-172,89),26,1.85,38,1)
        end+=Math.ceil(DIVE_FIRE.duration*60)+12
        break
      case 'trap':
        for(const dy of [-98,98])b.fight.warn('trap',1,h,at(0,dy),45,2.6,22)
        cast('mage','spell',at(mixed?-205:186,-91),h,72,1.6,32)
        end=began+156
        break
      case 'bolt':cast('archer','bolt',at(-188,77),at(164,-67),20,1.32,27);break
      case 'volley':cast('archer','volley',at(184,-90),h,80,1.5,33);break
      case 'ufo':cast(name,'beam',at(172,-99),at(-145,84),26,1.65,38);break
      case 'tank':cast(name,'charge',at(-172,-26),at(132,20),32,1.9,40);break
      case 'troll':case 'titan':
        cast(name,'slam',at(name==='titan'?-130:99,-30),h,roleRadius(name),1.45,TYPES[name].damage)
        if(mixed&&name==='troll'){
          // The second knight is just outside the normal sword arc.
          // Sound the horn and tap J to catch them both before rolling.
          h.dir=0
          for(const [slot,point] of [[1,at(58,12)],[2,at(20,58)]] as const){
            const u=actors[slot]
            u.hp=TYPES[u.kind].hp
            b.train(u,'knight')
            Object.assign(u,point,{dir:facing(point,h),wait:6,stun:2.5,retiring:0,hurt:0,swing:0})
          }
        }
        break
      case 'wizard':cast(name,'spell',at(mixed?-182:182,-68),h,74,1.65,32);break
      default:
        cast(name,'shell',at(name==='sunwing'?186:-193,-39),h,roleRadius(name),1.55,TYPES[name].damage)
        if(name!=='catapult')end+=name==='sunwing'?102:89
    }
    if(allies){
      const duel=name==='heavy'||name==='light'||name==='bash'||name==='rush'
      const enemy=name==='tower'?at(234,-97):duel?rival:actors[0]
      const warning=b.zones.find(z=>z.owner!==0&&z.kind!=='trap'&&z.kind!=='ward'&&
        z.kind!=='shot'&&z.kind!=='arrow'&&dist2({x:z.tx,y:z.ty},h)<240**2)
      const delay=Math.max(1.9,(warning?.left??1.3)+.32)
      state.support=allies(name,enemy,delay)
      hp=h.hp
      end=Math.max(end,began+Math.ceil(delay*60)+10)
    }
    b.survey[0].refresh(b,0)
  }
  begin(0)
  return ()=>{
    if(!h.hp||h.back)return
    // The wild pack that passes through at dusk can kill a staged caster
    // mid-warning. Keep it outside the mixed practice field.
    if(mixed)for(const m of b.creatures)if(m.kind==='wolf'&&dist2(m,home)<540**2)m.x=home.x+660
    loss+=Math.max(0,hp-h.hp)
    if(state.support)state.support.healed+=Math.max(0,h.hp-hp)
    hp=h.hp
    // Preserve the normal 38-tick grace period before a second warning.
    if(follow&&g.tick-began>=44){
      follow()
      follow=undefined
    }
    if(g.tick>=end)state.result=Math.round(loss)
    if(g.tick>=end+(mixed?104:69)||state.jump!==undefined&&g.tick>=end)
      begin(state.jump??(state.index+(state.loop?0:1)))
  }
}
