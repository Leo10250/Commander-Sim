import type { Basin } from './basin'
import { TYPES, type Kind } from './content'
import { HERO_HP, SIDES, dist2, facing, neutral, type Side, type Vec } from './model'
import { RANKS, SKILLS } from './skillRules'
import { roleRadius } from './weapons'
import { STARFALL_RADIUS } from './wilderness'

// A sustained clash for testing the normal combat renderer. Only the
// deployment, reserves, captain recovery and barrage schedule are staged.
export const COMPANY = 100
const center={x:1110,y:860}
const at=(x:number,y:number)=>({x:center.x+x,y:center.y+y})
const wings=[
  ['dragon','ufo','troll','wizard','tank','titan'],
  ['dragon','tank','wizard','ufo','titan','troll'],
] as const
const ranks:Kind[]=[
  'knight','shield','armored','knight','warrior','axe','drakeGuard','cavalry','giant','shield',
  'archer','healer','archer','rifle','mage','fireBow','healer','wolfRider','knight','orc',
]
const artillery:Kind[]=['catapult','sunwing','fireDrake','artillery','catapult','siegeMage']
export type IndicatorMode='auto'|'simple'|'full'
export type BattleSwitch=IndicatorMode|'swap'|'frozen'|'slow'
export type Onslaught={
  mode:IndicatorMode
  frozen:boolean
  slow:boolean
  // Derived on the displayed frame. No hint is an input to combat.
  focus:boolean
  threats?:number
  lastOverlap?:number
  landing?:Vec
}

export function startOnslaught(b:Basin){
  const g=b.game, [h,rival]=g.heroes
  b.onslaught={mode:'auto',focus:false,frozen:false,slow:false}
  const reserves=[new Map<number,number>(),new Map<number,number>()]
  const sign=(s:Side)=>s?1:-1
  const field=(s:Side,slot:number,first:boolean)=>{
    const u=b.units(s)[slot], row=Math.floor(slot/15), col=slot%15
    const kind=slot<6?wings[s][slot]:slot<12?artillery[slot-6]:
      ranks[(slot*7+row)%ranks.length]
    const offset=(slot*17+s*7)%11-5
    const flank=slot<6?[185,-198,-70,116,60,-146][slot]:(col-7)*32+offset
    const depth=first?(slot<6?236:slot<12?285:24+(row-1)*34+offset):315+slot%5*15
    const p=at(sign(s)*depth,flank)
    if(first)b.enlist(u,p)
    else{
      b.arrive(u,slot,p)
      b.teams[s].muster!.paid++
    }
    b.train(u,kind)
    b.constrain(u,s)
    u.dir=facing(u,center)
    u.wait=slot<6?1.6+.12*slot:.25+(slot%11)*.09
  }
  for(const s of SIDES){
    const team=b.teams[s]
    Object.assign(g.heroes[s],at(s?123:-26,0),{dir:s?Math.PI:0,order:'follow'})
    team.era=2
    team.mastery=3
    team.renown=RANKS[2]
    team.horn=100
    team.muster!.entered=COMPANY
    for(let i=0;i<COMPANY;i++)field(s,i,true)
    b.strengths[s]=COMPANY
    team.ground=b.onGround(s)
  }
  b.teams[0].plan={...b.teams[0].plan,specialty:'guardian'}
  h.hp=HERO_HP-110
  const grove=at(-203,124)
  b.journey!.history.sites.push({...grove,id:-1,at:g.tick,town:0,kind:'battle',stage:'grove',
    fallen:0,blue:0,red:0,resting:0,dragon:false,tracks:[],claimed:g.tick})
  const ward=(p:Vec)=>b.fight.warn('ward',0,p,p,SKILLS.wardRadius,5.4,0)
  function broadside(s:Side,slot:number,target:Vec,wind:number){
    const u=b.units(s)[slot]
    if(!u.hp||u.stun>0||b.fight.locked(u))return
    const k=TYPES[u.kind].attack
    if(k!=='dive'&&k!=='charge'&&k!=='beam'&&k!=='slam'&&k!=='shell'&&k!=='spell')return
    if(b.fight.warn(k,s,u,target,roleRadius(u.kind),wind,TYPES[u.kind].damage,u)){
      u.dir=facing(u,target)
      u.wait=wind+1.5
    }
  }
  function barrage(n:number){
    const i=n%6
    const mark=dist2(h,center)<420**2?h:center
    if(i===0){
      ward(at(-88,-133))
      b.teams[0].horn=100
      h.horn=0
      b.teams[0].rageUntil=g.tick+SKILLS.rageTime*60
    }
    if(i===3){
      ward(at(46,140))
      b.teams[0].ward=2.7
      b.fight.warn('towerShot',1,at(331,-179),at(-41,-193),62,1.55,32)
      b.fight.warn('towerShot',0,at(-344,168),at(51,171),62,1.55,32)
    }
    // Aimed attacks are snapshots. Walking or rolling after the tell
    // appears still escapes them, even during a subsequent crossfire.
    broadside(1,i,mark,2.25)
    broadside(0,i,at(48,i%2?83:-78),1.86)
    if(i%2===0){
      const y=i===4?-180:176
      b.fight.warn('volley',1,at(225,y),at(-88,y),82,1.82,28)
      b.fight.warn('volley',0,at(-235,-y),at(26,-y),77,1.53,32)
    }
    if(i===0||i===3){
      const y=i?-1:1
      b.fight.warn('trap',1,center,at(123,-178*y),43,4,22)
      b.fight.warn('trap',0,center,at(-142,30*y),48,4,24)
      b.fight.warn('bolt',0,at(-267,180*y),at(204,-78*y),18,1.65,28)
      b.fight.warn('spell',1,center,at(-189,-80*y),STARFALL_RADIUS,2,25)
    }
    if(i===2||i===5){
      const y=i===2?1:-1
      b.fight.warn('beam',1,at(257,-159*y),at(-270,147*y),25,1.8,32)
      b.fight.warn('spell',0,center,at(189,-91*y),STARFALL_RADIUS,1.42,37)
    }
  }
  barrage(0)
  for(const s of SIDES)b.survey[s].refresh(b,s)
  return ()=>{
    for(const s of SIDES){
      const hero=g.heroes[s]
      if(hero.hp>0&&hero.hp<140&&!hero.back){
        hero.hp=HERO_HP
        hero.invuln=1
      }
      if(g.tick%12!==0)continue
      for(let i=0;i<COMPANY;i++){
        const u=b.units(s)[i]
        if(u.hp||hero.slot===i)continue
        const due=reserves[s].get(i)
        if(!due)reserves[s].set(i,g.tick+126+i%7*6)
        else if(g.tick>=due){
          field(s,i,false)
          reserves[s].delete(i)
        }
      }
    }
    if(g.tick%48===0)barrage(g.tick/48)
    // Keep the opposing captain in the scrum, with real attack and
    // recovery windows. Their followers choose their own targets.
    const chase=dist2(h,center)<196**2?h:center
    const aim=facing(rival,chase),walk=dist2(rival,chase)>58**2
    const cmd=neutral()
    cmd.aim=aim
    if(walk){cmd.dx=Math.cos(aim)*.48;cmd.dy=Math.sin(aim)*.48}
    g.input(1,cmd)
    if(g.tick%108===72&&rival.act==='idle'){
      const move=walk?'rush':(['heavy','bash','light'] as const)[Math.floor(g.tick/108)%3]
      Object.assign(rival,{act:move,wind:move==='heavy'?1:.68,time:0,dir:aim})
    }
  }
}
