import type { Blade } from '../game/treasures'
import { footBearer } from './footArt'
import { mountedBearer } from './beastArt'
import {TILT,dist2,type Frame,type Vec} from '../game/model'
import {loose,pieces,type Legacy} from '../game/relics'
import {patron} from '../game/princes'
import {winch} from '../game/crossing'
import {chroniclePrompt} from '../game/chronicle'
import {closestPact} from '../game/travelers'
import {visibility} from '../game/vision'
import {say} from '../i18n'
import {oval,rect,type Brush} from './art'
import {shine,light,itemArt,wield} from './treasureArt'
import {itemName} from './treasureText'
import {travelersHint} from './travelersArt'
import {chronicleHint} from './chronicleArt'

const {sin,cos,round,atan2,PI}=Math
const ice='#87ecff',white='#fffad1',mint='#60ffbc',gold='#ffcb55',ink='#121933'
export function encounter(f:Frame){
  const j=f.basin?.journey,h=f.heroes[0]
  if(!j||!h.hp||h.back)return
  if(j.relic&&h.slot<0&&loose(j.relic,h))return 'relic'
  if(j.history&&chroniclePrompt(j.history,h,!!j.opening))return 'history'
  if(j.wanderers&&closestPact(j.wanderers,h))return 'travelers'
}
export function worldHint(f:Frame){
  const b=f.basin!,j=b.journey!,v=j.relic,h=f.heroes[0]
  if(!v||h.back||!h.hp)return
  const r=v.bow
  const action=encounter(f)
  if(action==='relic')return [itemName(loose(v,h)!.id),say('F   Recover the relic','F   取回神器')]
  if(winch(h,b)){
    if(v.trial==='lost'&&f.tick<470){
      if(!j.road?.timber)return [say('King’s Crossing','国王渡口'),say('Watch the medics race the hearse','留意医师和灵车的动向')]
      if(f.tick<220)return [say('Rowan · Far bank','罗温 · 对岸'),say('F   Repair or let the hearse pass','F   修桥或让灵车通过')]
    }
    if(v.trial==='iceRescue'&&f.tick<350)return [say('The last quiver','最后一筒箭'),say('Watch the fletcher at the ford','留意浅滩旁的制箭师')]
    if(v.trial==='wolfRescue'&&f.tick<355)return [say('Lantern wolves','灯狼'),say('Watch the pine south of the bridge','留意桥南的倒松')]
    if(!v.trial)return
  }
  if(action==='travelers')return travelersHint(f)
  if(action==='history')return chronicleHint(f)
  const prize=pieces(v).find(a=>a.holder==='courier')
  if(prize)return [itemName(prize.id)+' · '+say('Recovered','小队拾获'),say('Meet them or hold 1 to recall','前去会合或长按 1 召回')]
  const rival=pieces(v).find(a=>a.holder==='enemy'&&visibility(f,0,a)===2&&dist2(h,a)<555**2)
  if(rival)return [itemName(rival.id)+' · '+say('Enemy bearer','敌军携带'),say('Defeat the bearer to recover it','击败携带者即可取回')]
  const knight=pieces(v).find(a=>a.holder==='knight'&&visibility(f,0,a)===2)
  if(knight){
    const m=b.creatures.find(m=>m.id===knight.mob)
    return [knight.name+' · '+itemName(knight.id),m?.undead?.broken?say('Move close · R   Recall','靠近后按 R 唤回'):
      say('Break the black banner · R   Recall','击破黑旗 · R 唤回')]
  }
  if(r.holder==='you'&&v.officers.length&&f.tick-r.at<590)return [itemName(r.id),say('U   Entrust to a captain','U   托付给队长')]
  if(r.holder==='merchant'&&j.wealth&&patron(j.wealth.princes,h)?.id===r.merchant&&
    !j.wealth.princes.merchants.some(m=>m.contract!==undefined))
    return [r.name+' · '+itemName(r.id),(j.opening?'F':'Enter')+say('   Escort to earn the bow','   护送商队获得长弓')]
  if(r.holder==='raider'&&visibility(f,0,r)===2)return [r.name+' · '+itemName(r.id),say('Dodge between the five arrows','从冰箭间隙闪避')]
  return travelersHint(f)??chronicleHint(f)
}

function mark(g:Brush,p:Vec,dy:number,name:string,c:string){
  g.save()
  const x=round(p.x),y=round(p.y*TILT)-dy
  g.font='800 14px Barlow,Microsoft YaHei,sans-serif';g.textAlign='center'
  const w=round(g.measureText(name).width/2)+7
  rect(g,ink,x-w,y-15,w*2,21)
  rect(g,c,x-w,y+5,w*2,2)
  g.fillStyle=c;g.fillText(name,x,y)
  g.restore()
}
function star(g:Brush,x:number,y:number,r:number,c:string){
  rect(g,c,x-r,y,2*r+1,2);rect(g,c,x,y-r,2,2*r+1)
}
function volley(g:Brush,f:Frame,r:Legacy,quiet:boolean,wind:boolean){
  const q=wind?r.draw:r.shot
  if(!q)return
  const p='source' in q?q.source:r
  if(visibility(f,0,p)!==2)return
  const bow=r.id==='glacier',glow=r.tainted?mint:shine(r.id),age=f.tick-q.at
  const k=Math.min(1,age/(bow?42:33)),t=quiet?.7:1-(1-Math.min(age/19,1))**3
  const enemy=r.holder==='raider'||r.holder==='knight'||r.holder==='hunter'||r.holder==='enemy'
  for(const end of q.ends){
    const dx=end.x-p.x,dy=(end.y-p.y)*TILT,len=Math.hypot(dx,dy)
    g.save()
    g.translate(p.x,p.y*TILT-15)
    g.rotate(atan2(dy,dx))
    if(wind){
      const advance=len*(quiet?1:Math.min(1,k*2.7))
      g.globalAlpha=.38+k*.48
      rect(g,ink,17,-2,advance,4)
      rect(g,enemy?'#ff8f79':glow,17,-1,advance,2)
      for(let i=0;i<6;i++)rect(g,white,19+(advance-20)*i/6,-1,6,2)
      star(g,advance,0,3,light(r.id))
    }else{
      g.globalAlpha=Math.min(1,(42-age)/20)
      const x=len*t
      g.beginPath();g.moveTo(8,0);g.lineTo(x,bow?5:21);g.lineTo(x,-(bow?5:21));g.fillStyle=glow+'88';g.fill()
      rect(g,glow,22,-2,x-18,4)
      rect(g,white,22,-1,x-16,2)
      if(bow){
        for(let d=0;d<10;d++)rect(g,d<5?white:ice,x+10-d*2,-d,3,2*d+2)
        for(let n=0;n<9;n++){
          const px=(n+1)*x*.1
          star(g,px,quiet?1:sin(n*9)*age*.4,n%3?1:3,n%2?white:glow)
        }
      }else{
        g.lineWidth=9;g.strokeStyle=gold
        g.beginPath();g.arc(x-49,0,60,-1.27,1.27);g.stroke()
        g.lineWidth=3;g.strokeStyle=white;g.stroke()
      }
    }
    g.restore()
  }
}
// Follow the interpolated actor used by the atlas. A loan replaces the
// ordinary weapon on that body, even when the player takes over its slot.
export function relicBearers(f:Frame,drawn:Frame){
  const v=f.basin?.journey?.relic
  if(!v)return
  const byBody=new Map<Vec,{weapon:Blade;aim?:number;released?:boolean}>()
  const byBlade=new Map<Blade,Vec & {dir:number;kind?:string}>()
  for(const r of pieces(v)){
    if(r.id==='phoenix')continue
    let body
    if(r.holder==='captain'||r.holder==='enemy'){
      const side=r.holder==='captain'?0:1
      // The officer list is limited to handoff range. Farther away use
      // the bearer position in the simulation snapshot, before smoothing.
      const slot=side?r.enemy?.slot:v.officers.find(o=>o.serial===r.serial)?.slot??
        f.armies[0].findIndex(u=>u.hp&&dist2(u,r)<1)
      if(slot===undefined||slot<0)continue
      body=drawn.heroes[side].slot===slot?drawn.heroes[side]:drawn.armies[side][slot]
    }else if(r.holder==='raider'||r.holder==='hunter'){
      body=drawn.basin?.creatures.find(m=>m.id===r.mob)
    }else if(r.holder==='ally'||r.holder==='knight'){
      const group=r.holder==='ally'?drawn.basin?.journey?.afterlife?.allies:drawn.basin?.creatures
      body=group?.find(m=>m.id===r.mob&&m.undead?.role==='knight')
    }
    if(!body?.hp||!body.kind||byBody.has(body))continue
    if(r.holder!=='ally'&&r.holder!=='knight'&&!footBearer(body.kind)&&!mountedBearer(body.kind))continue
    const shot=r.shot&&f.tick-r.shot.at<9?r.shot:undefined
    const end=shot?.ends[Math.floor(shot.ends.length/2)]
    const aim=r.draw?.ang??(shot&&end?atan2(end.y-shot.source.y,end.x-shot.source.x):undefined)
    byBody.set(body,{weapon:r.id,aim,released:!!shot})
    byBlade.set(r.id,body)
  }
  return {byBody,byBlade}
}

export function relicArt(g:Brush,f:Frame,time:number,quiet:boolean,held?:ReturnType<typeof relicBearers>){
  const v=f.basin!.journey!.relic!,h=f.heroes[0],t=quiet?0:time
  if(v.seeker!==undefined&&v.bow.holder==='vault'){
    const m=f.basin!.creatures.find(q=>q.id===v.seeker)
    if(m&&visibility(f,0,m)===2)mark(g,m,68,say('Vika · Relic hunter','维卡 · 寻宝猎人'),gold)
  }
  const relics=pieces(v)
  for(const [index,r] of relics.entries()){
    volley(g,f,r,quiet,false)
    if(r.holder==='vault'||visibility(f,0,r)!==2)continue
    const age=f.tick-r.at,c=r.tainted?mint:shine(r.id)
    const stacked=(r.holder==='ground'||r.holder==='courier'||r.holder==='enemy')&&
      relics.slice(0,index).filter(a=>a.holder===r.holder&&dist2(a,r)<32**2).length||0
    const body=r.id==='phoenix'?undefined:held?.byBlade.get(r.id)
    const x=round(body?.x??r.x)+stacked*28,y=round((body?.y??r.y)*TILT)
    if(age<47&&!quiet&&r.transfer){
      const k=age/47
      g.save();g.translate(x+(r.transfer.x-x)*(1-k),y+(r.transfer.y-r.y)*TILT*(1-k)-40-85*sin(PI*k))
      for(let a=0;a<12;a++)star(g,cos(a*PI/6+2*k)*52*sin(k*PI),sin(a*PI/6+2*k)*38*sin(k*PI),a%2?2:4,a%2?c:white)
      g.scale(1.7,1.7);itemArt(g,r.id);g.restore()
    }
    if(r.holder==='you'){
      const worn=f.basin!.journey!.hoard.worn
      if(r.tainted&&h.hp&&!h.back&&h.slot<0&&(worn.weapon===r.id||worn.armor===r.id)){
        for(let n=0;n<7;n++){
          const age=(t*.64+n*8)%56,dx=n%2?1:-1
          const px=x+dx*(17+4*sin(n+age*.18)),py=y-11-age
          rect(g,'#23779c9a',px-3,py-4,6,10)
          star(g,px,py,n%3?1:2,n%2?mint:white)
        }
      }
      continue
    }
    const floor=r.holder==='ground',delivery=r.holder==='courier',high=delivery||r.holder==='merchant'||r.holder==='hearse'
    const bearer=r.holder==='captain'||r.holder==='ally'||r.holder==='knight'||r.holder==='hunter'||r.holder==='raider'||r.holder==='enemy'
    const metal=r.id==='phoenix',u=r.draw
    if(u)volley(g,f,r,quiet,true)
    g.save()
    if(floor){
      oval(g,ink,x,y,29,10);oval(g,c,x,y,27,9);oval(g,ink,x,y,23,7)
      for(let i=0;i<14;i++)rect(g,c+'4d',x+i*4-27,y-80+(i*27+t*1.2)%77,2,17)
    }
    const dir=u?.ang??body?.dir??(x>h.x?PI:0)
    const d=cos(dir)>0?1:-1
    const mounted=body?.kind&&(mountedBearer(body.kind)||r.holder==='ally'||r.holder==='knight')
    const lift=high?74:floor?37:bearer?(metal?25:mounted?23:11):47
    g.translate(x+(bearer?d*(metal?-12:mounted?5:10):0),y-lift+(bearer?0:round(sin(t*.09)*4)))
    const radius=bearer&&!metal?16:34
    const glow=g.createRadialGradient(0,0,1,0,0,radius)
    glow.addColorStop(0,c+(body?'58':'bc'));glow.addColorStop(1,c+'00')
    g.fillStyle=glow;g.fillRect(-radius,-radius,radius*2,radius*2)
    const scale=high?1.1:floor?1.78:metal?.9:bearer?.8:1.35
    g.scale(d*scale,scale)
    if(r.tainted||u||floor)for(let i=0;i<8;i++)
      star(g,cos(i*5+t*.043)*18,18-((i*13+t*.7)%44),i%3?1:2,i%2?white:c)
    if(bearer&&r.id!=='phoenix'){
      if(!body){
        if(u)g.rotate(atan2(sin(dir)*TILT,Math.abs(cos(dir))))
        if(r.id!=='glacier')g.rotate(u?-.65:.6)
        wield(g,r.id,u?'lift':'idle')
      }
    }else itemArt(g,r.id)
    g.restore()
    if(!delivery&&metal&&r.serial&&relics.some(a=>a!==r&&a.serial===r.serial&&a.holder===r.holder))continue
    if(floor||dist2(h,r)<545**2||age<100){
      const name=delivery?'◆ '+itemName(r.id):floor||r.holder==='enemy'?itemName(r.id):r.name
      if(name)mark(g,r,(high?106:floor?83:bearer?90:76)+stacked*24,name,c)
    }
  }
}
