import { echoPower } from '../game/forgotten'
import { PARRY, STEP, facing, type Frame, type Vec } from '../game/model'
import { fanWind, inFan } from '../game/regalia'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import type { Brush } from './art'

// Warn only inside a committed hit. Stepping clear or moving between the
// swords removes the cue. A copied swing comes from the echo, not its owner.
export function duelThreat(f:Frame){
  const h=f.heroes[0],j=f.basin?.journey
  if(!j || !h.hp || h.back || h.slot!==-1 || j.walking?.aboard || j.dragon.mounted || j.harvest?.flight!==undefined)return
  const r=j.regalia,q=r.volley
  if(q && q.at>f.tick && inFan(h,q) && visibility(f,0,q)===2)
    return {from:q,at:q.at,wind:fanWind(q),name:r.name}
  const echo=j.forgotten?.signs.find(o=>o.kind==='echo' && !o.ally && o.at+o.wind>f.tick &&
    echoPower(o,h)>0 && visibility(f,0,o)===2)
  if(echo)return {from:echo,at:echo.at+echo.wind,wind:echo.wind,name:say('echo','镜像')}
}

export function duelCue(g:Brush,f:Frame,screen:(p:Vec)=>Vec){
  const q=duelThreat(f)
  if(!q)return
  const h=f.heroes[0],p=screen(h),until=(q.at-f.tick)*STEP
  const front=Math.cos(h.dir-facing(q.from,h))<-.05
  const guarding=h.act==='block' && h.time+until>=PARRY || h.parry>until
  const now=front && !guarding && until<PARRY
  const hint=!front?say('Face ','面向')+q.name:guarding?say('K   Guard','K   防守'):
    now?say('K   Parry!','K   招架！'):say('K on gold','变金时按 K')
  const gap=Math.round(53*Math.max(0,until-PARRY)/(q.wind*STEP-PARRY))
  const ink='#15122d',gold='#ffcd50'
  g.save()
  g.translate(Math.round(p.x),Math.round(p.y)+33)
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.fillStyle=ink
  g.fillRect(-60,-15,120,34)
  if(now){
    g.fillStyle=gold
    g.fillRect(-58,-13,116,30)
  }
  g.fillStyle=now?ink:front?'#ffffda':'#ffb9a5'
  g.fillText(hint,0,now?7:4)
  if(!now){
    g.fillStyle=front && !guarding?gold:'#ffffda'
    g.fillRect(-3,9,6,5)
    g.fillStyle='#f88b9d'
    for(const side of [-1,1])g.fillRect(side*gap-2,8,4,7)
  }
  g.restore()
}
