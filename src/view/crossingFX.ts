import { BANK, CROSSINGS, crossingWidth } from '../game/atlas'
import { wayside, winch } from '../game/crossing'
import { trunk } from '../game/kingsRoad'
import { obstaclesNear, original } from '../game/landscape'
import { MID, TILT, dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { oval, rect, type Brush } from './art'
import { region } from './regions'

export function bridgeAction(f:Frame){
  const b=f.basin!,j=b.journey!,v=j.road,h=f.heroes[0]
  const y=winch(h,b)
  if(!v||!y)return
  const gap=j.walking?.breaches.find(p=>p.y===y)
  if(v.fuse)return {y,action:say('Fuse lit!','引线已点燃！')}
  if(!gap)return {y,action:say('F   Cut bridge','F   断桥')}
  if((gap.until??gap.at+480)-f.tick<=105)return {y,action:say('Rebuilding…','修复中…')}
  return {y,action:say('F   Repair bridge','F   修桥')}
}
export function crossingHint(f:Frame){
  const b=f.basin!,j=b.journey!,v=j.road,h=f.heroes[0]
  if(!v||!h.hp||j.walking?.aboard||j.dragon.mounted||j.harvest?.flight!==undefined)return
  const road=trunk(),cue=v.event
  if(cue&&f.tick-cue.at<184&&dist2(h,{x:MID.x,y:cue.y})<520**2){
    if(cue.kind==='wood')return [say('Timber needed','需要木材'),j.opening?say('Bring a builder or press F by a tree','带来工匠或在树旁按 F 伐木'):say('Bring a builder or fell a tree with Q','带来工匠或用 Q 砍树')]
    if(cue.kind==='market')return [say('Wayside market','路边集市'),say('Wagons bring food for the wounded','马车送来食物，供伤员疗伤')]
    if(cue.kind==='loot'&&v.watch?.thief!==undefined)return [say('Wagon plundered','马车被劫'),say('Bring down the thief!','追上劫匪！')]
    if(cue.kind==='mend')return j.walking?.breaches.some(g=>g.y===cue.y)?
      [say('Repair crew','修桥队'),say('Laying new planks','正在铺设桥板')]:
      [say('Bridge restored','桥梁已修复'),say('The road is open again','商道恢复通行')]
  }
  if(v.stops.some(s=>s.meal&&dist2(h,wayside(s.y))<133**2))
    return [say('Wayside market','路边集市'),say('Rest here to heal the wounded','伤员在这里休养可恢复生命')]
  if(v.log!==undefined&&Math.abs(h.x-MID.x)<BANK+123&&Math.abs(h.y-v.log)<76)
    return [say('Fallen pine','倒下的松树'),say('Cross on foot · Troops take the road','独木桥仅供你步行通过，部队绕行')]
  const y=winch(h,b)
  if(y){
    if(v.fuse)return [say('Fuse lit!','引线已点燃！'),say('Clear the span','快离开桥面')]
    if(j.walking?.breaches.some(g=>g.y===y)){
      if(road?.bridge===y)return [say('Bridge out','桥梁已断'),road.alternate<y?say('Wagons detour north','马车向北绕行'):say('Wagons detour south','马车向南绕行')]
      return [say('Bridge out','桥梁已断'),say('Bring timber or a builder','带来木材或工匠')]
    }
    if(road?.bridge===y)return [say('King’s Crossing','王道桥'),say('Guard the wagon or cut the bridge','守护马车或切断桥梁')]
  }
  const last=v.felled.at(-1)
  if(v.timber&&last&&f.tick-last.at<148&&original(last.id)&&dist2(h,original(last.id))<253**2)
    return [say('Timber collected','已获得木材'),say('F   Repair a broken bridge','在断桥旁按 F 修桥')]
  if(h.slot===-1&&h.hp&&!h.back&&!j.dragon.mounted&&!j.walking?.aboard&&j.harvest?.flight===undefined){
    const near=obstaclesNear(h,74)
    if(near.some(p=>p.kind==='tree'))
      return [v.timber?say('Heartwood','心木'):say('Timber','木材'),j.opening?say('F · Chop heartwood','F · 伐木'):say('Face the trunk · Q to fell','面向树干 · Q 砍树')]
    const rock=near.find(p=>p.kind==='rock')
    if(rock&&j.opening){
      const left=(j.opening.estate?.rocks[rock.id]??0)-f.tick
      return [say('Sunsteel','日钢'),left>0?say('Ready in '+Math.ceil(left/60)+'s',Math.ceil(left/60)+' 秒后可采'):
        say('F · Mine Sunsteel','F · 采矿')]
    }
  }
}

// Render in world coordinates after the units, before the fog and HUD.
export function crossingPaint(g:Brush,f:Frame,time:number,reduced:boolean){
  const v=f.basin!.journey!.road!
  if(!reduced){
    for(const t of v.felled){
      const u=(f.tick-t.at)/61,p=original(t.id)
      if(!p||u>=1||visibility(f,0,p)!==2)continue
      const pink=region(p.x,p.y)==='orchard'
      for(let i=0;i<29;i++){
        const k=u*1.3-i/110
        if(k<0||k>1)continue
        const x=p.x+k*Math.sin(i)*84+Math.cos(t.dir)*k*47
        const y=p.y*TILT-k*(1-k)*131-(i%5)*14*(1-k)+k*28*Math.cos(i)
        rect(g,i%4===0?'#ffe29a':pink?'#ff97ad':'#9bc82f',x,y,4+2*Math.sin(i+time*.25),4)
      }
      for(let i=0;i<3;i++){
        const x=p.x+Math.sin(i+2)*u*170,y=p.y*TILT-86-u*(103+19*i)
        const flap=Math.round(4*Math.sin(time*.35+i*1.4))
        rect(g,'#21213d',x-2,y,5,3)
        for(const side of [-1,1])rect(g,'#21213d',x+side*4-2,y-1+flap,5,2)
      }
    }
    for(const y of CROSSINGS){
      if(visibility(f,0,{x:MID.x,y})!==2)continue
      for(let j=0;j<25;j++){
        const u=(time/115+j*.341)%1,x=MID.x+(j%2?1:-1)*(BANK-9-j%5*4)
        const py=(y+crossingWidth(y)+12+75*u)*TILT
        rect(g,'#ccfff59e',x,py,2+Math.sin(u*3.14)*7,2)
      }
    }
  }
  if(v.fuse){
    const t=(f.tick-v.fuse.at)/52
    for(const side of [-1,1]){
      const x=MID.x+(BANK+29)*side*(1-t),y=(v.fuse.y-58+37*t)*TILT
      oval(g,'#ff66247d',x,y,13,13)
      oval(g,'#ffea8b',x,y,7,7)
      for(let i=0;!reduced&&i<13;i++){
        const d=(i*7+time*2)%29
        rect(g,i%2?'#fffab1':'#ff930d',x+d*Math.cos(i),y+d*Math.sin(i)-d,4,4)
      }
    }
  }
  // The cargo actually leaves the cart. The moving bundle marks the
  // escaping raider in the melee, even at low zoom.
  const thief=v.watch?.thief
  if(thief!==undefined){
    const carrier=f.basin!.creatures.find(m=>m.id===thief&&m.hp)
    if(carrier&&visibility(f,0,carrier)===2){
      const sway=reduced?0:Math.round(Math.sin(time*.32)*2)
      const x=carrier.x-10*Math.cos(carrier.dir),y=carrier.y*TILT-26+sway
      rect(g,'#341c32',x-9,y-6,19,14)
      rect(g,'#b95a37',x-7,y-4,15,10)
      rect(g,'#ffbb50',x-7,y-3,15,2)
      rect(g,'#ffe493',x-2,y-5,4,12)
      for(const side of [-1,1]){
        oval(g,'#531e31',x+side*4,y-6,5,5)
        oval(g,side>0?'#ffcc42':'#ff6243',x+side*4,y-6,4,4)
        rect(g,'#fff2b0',x+side*4,y-9,2,2)
      }
      if(!reduced)for(let i=0;i<3;i++){
        const t=((time+17*i)%51)/51
        rect(g,'#ffdb61',x+19*Math.cos(i*4)*t,y-8+23*t*t-16*t,3,3)
      }
    }
  }
  if(reduced)return
  for(const gap of f.basin!.journey!.walking?.breaches??[]){
    const age=f.tick-gap.at
    if(age>77||visibility(f,0,{x:MID.x,y:gap.y})!==2)continue
    g.save()
    g.translate(MID.x,gap.y*TILT)
    if(age<12){
      oval(g,'#ffab3ca1',0,0,23+age*5,26+age*4)
      oval(g,'#fff8ba',0,0,18+age*2,21+age*2)
    }
    for(let i=0;i<102;i++){
      const u=(age-i%17)/59
      if(u<0||u>=1)continue
      const wood=i%6===0
      const x=Math.cos(i*3.72)*(9+u*(wood?102:37)),y=(i*13%100)-50+u*75-4*u*(1-u)*(i%43+35)
      g.globalAlpha=1-u**3
      if(wood){
        g.save()
        g.translate(x,y)
        g.rotate(u*(5+i%3)+i)
        rect(g,'#502633',-13,-4,26,10)
        rect(g,'#bb5e36',-13,-4,26,7)
        rect(g,'#ffcf70',-12,-4,20,2)
        g.restore()
      }else oval(g,i%2?'#a2fff3':'#ffffff',x,y,2+i%3,4+i%4)
    }
    g.restore()
  }
}
