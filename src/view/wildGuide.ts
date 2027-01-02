import { CAMP_BOW_RANGE } from '../game/perimeter'
import { healingField } from './supportArt'
import { huntingFrom, wildPlaces, wildTier, wildRecruits, wildReward, localStarfall, CLAIM_RADIUS, SPRING_RADIUS, WILD_AGGRO, WILD_ID, type WildPlace, type WildState } from '../game/wilderness'
import { CAMPS, FIELD, TILT, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { hasCamp, online } from '../game/map'
import { say, join } from './insight'
import { t } from '../i18n'
import { chartTownColor, cityAnchor, mapText, townPin } from './mapPlayers'
import { cityNews, knownTown, relations } from './citySigns'
import { independentCity } from '../game/cityStates'
import { captureReadout } from './capture'
import { townName, townOwner } from './frontierText'
import { playerColor, wildSeat } from './playerColors'
import { kingdomBanner } from './townFlags'
import { wildArt } from './wildArt'
import { glowTile } from './art'
import { wildActivation, wildStandard } from './wildActivation'
import { bladeBeacon, crownEffects, crownName, crownReward } from './crown'

type Kind=WildPlace['kind']
const danger='#ff8464', amber='#ffdc74', jade='#88ffda', ink='#101b2b'
const rank=['','I','II','III','IV']
export const riskColor=(kind:Kind)=>[amber,'#ffdb63','#ff9847','#ff6b69','#e497ff'][wildTier[kind]]
const riskName=(kind:Kind)=>[
  '',say('Frontier','边境'),say('Wilderness','荒野'),say('Forbidden','禁地'),say('Calamity','天灾'),
][wildTier[kind]]
export const wildName=(kind:Kind)=>({
  cache:say('Forgotten cache','遗落宝箱'), spring:say('Moonwell','月泉'),
  camp:say('Raider camp','流寇营地'), lair:say('Wolf den','狼穴'), roost:say('Drake roost','火龙巢'),
  stockade:say('Orc stockade','兽人战寨'), caldera:say('Starfall Crater','陨星龙渊'),
})[kind]
export const rankedName=(kind:Kind)=>wildTier[kind]?rank[wildTier[kind]]+' '+wildName(kind):wildName(kind)

export function spoils(kind:Kind, trained?:number, relic=true){
  if(kind==='cache')return say('+10 civilization · +50 horn','文明进度 +10 · 号角 +50')
  if(kind==='spring')return say('Heals your commander and troops here','持续治疗附近的我方统帅和部队')
  const [role, name]=kind==='lair'?['wolf rider','狼骑兵']:kind==='camp'?['motor raider','机动突击兵']:
    kind==='stockade'?['giant','巨人']:['fire drake','火翼龙']
  const count=trained??wildRecruits(kind)
  const change=trained===undefined
    ? say(`Retrain up to ${count} troops as ${role}s`,`最多将 ${count} 名士兵转为${name}`)
    : !count ? say('No eligible troops','无可转训部队')
    : say(count===1 ? `One of your troops became a ${role}` : `${count} of your troops became ${role}s`,
      `我军 ${count} 人转为${name}`)
  return join(kind==='caldera' && say('R calls meteors','R 召唤陨星'),wildTier[kind]>=3 && relic && say('Relic choice','挑选奇珍'),change)
}
export function availableRecruits(f:Frame,kind:Kind){
  const j=f.basin?.journey
  return j?.opening && !j.founded ? 1 : wildRecruits(kind)
}
export function wildRewardText(f:Frame,s:Side,kind:Kind,trained?:number,relic=true) {
  if (kind==='spring' || kind==='cache' || !f.soloGrowth || s!==0) return spoils(kind,trained,relic)
  const size=availableRecruits(f,kind), role=t(wildReward[kind]), plural=role.toLowerCase()+'s'
  if (trained===undefined) return join(
    size===1 ? say(`+1 ${role.toLowerCase()} · More after coronation`,`新增 1 名${role} · 加冕后继续招募`) :
      f.basin?.journey?.opening ? say(`${size} ${plural} over time`,`陆续招募 ${size} 名${role}`) :
      say(`+${size} new ${plural}`,`新增 ${size} 名${role}`),
    kind==='caldera' && say('R calls meteors','R 召唤陨星'),
    wildTier[kind]>=3 && relic && say('Relic choice','挑选奇珍'))
  if (trained>=size) return say(`+${size} ${size===1?role.toLowerCase():plural} joined`,`+${size} 名${role}加入`)
  const waiting=size-trained
  const wounded=f.basin!.frontier?.fellowship?.filter(c=>!f.armies[s][c.index].hp && c.index!==f.heroes[s].slot).length??0
  if (f.count[s]+wounded>=f.basin!.teams[s].cap)
    return say(`Army full · ${waiting} ${waiting===1?role.toLowerCase():plural} waiting`,`兵力已满 · ${waiting} 名${role}待命`)
  if (!trained && f.basin?.journey?.opening) return say(`${role} preparing to join`,`${role}正准备出发`)
  return say(`${role}s joined · ${trained}/${size}`,`${role}加入 · ${trained}/${size}`)
}
export const wildAt=(f:Frame,s:Side,p:Vec)=>wildPlaces(f.basin).findIndex((q,i)=>
  !!f.basin?.wilderness?.[i] && dist2(q,p)<=CLAIM_RADIUS**2 && (visibility(f,s,q)>0||
    (!s&&!!relations(f.basin.frontier?.towns.find(t=>t.wild===i),f.basin.journey)?.known)))

function guarded(kind:Kind,state:WildState,live:boolean){
  return state.owner<0 && (live ? state.guards>0 : wildTier[kind]>0)
}
// The last known camp still carries risk in fog. A visible breach or
// a disabled bastion is a real opening and removes the warning.
function campRisk(f:Frame,s:Side){
  const e=foe(s)
  if(!hasCamp(f.basin,e))return false
  const visibilityAtCamp=visibility(f,s,CAMPS[e])
  if(!visibilityAtCamp)return false
  if(visibilityAtCamp===1)return true
  if(f.exposed[e])return false
  const post=f.basin!.buildings.find(b=>b.owner===e&&b.site<0&&['bastion','fort','castle'].includes(b.kind))
  return !post||visibility(f,s,post)<2||online(post)
}
function color(f:Frame,i:number,p:WildPlace,d:WildState,s:Side,live:boolean){
  if(f.partner && d.owner===0){
    if(!live && f.basin?.journey?.realms)return '#9db6c0'
    const seat=wildSeat(f.basin!,i)
    if(seat!==undefined)return playerColor(seat).base
  }
  return d.owner>=0 ? d.owner===s ? jade : '#f9a696' : guarded(p.kind,d,live)?riskColor(p.kind):p.kind==='spring'?jade:amber
}
function otherClaim(f:Frame,s:Side,i:number){
  const v=f.basin, realms=v?.journey?.realms
  if(!s && v?.wilderness?.[i]?.owner===0 && realms?.otherWild.includes(i))return realms.mode
}

export function wildReport(f:Frame,s:Side,i:number){
  const v=f.basin!, p=wildPlaces(v)[i], d=v.wilderness![i]
  const live=visibility(f,s,p)===2
  const t=v.teams[s]
  const other=live && otherClaim(f,s,i)
  const town=v.frontier?.towns.find(t=>t.city&&t.wild===i)
  if(town){
    if(!knownTown(f,town,s))return {label:say('Uncharted','未知区域'),benefit:'',note:''}
    const free=independentCity(town)
    const capture=!free&&live&&!s?captureReadout(f,town,true):undefined
    return {label:townName(town),benefit:free||live||town.orcs?townOwner(town,v.journey):say('Last seen','上次探查'),
      note:capture?join(capture.title,capture.note):cityNews(f,town)??''}
  }
  if (!live && d.owner===0 && v.journey?.realms)return {
    label:say('Last seen','上次探查'),benefit:say('Send scouts for news','派斥候获取消息'),note:''}
  if(other)return {
    label:other==='war'?say('Rival player','敌对玩家'):say('Partner kingdom','友方王国'),
    benefit:p.kind==='spring'?say('Heals only its owner’s forces','只为所属王国的部队疗伤'):say('Already claimed','已被领取'), note:''}
  if (p.kind==='cache' && d.owner===1 && live && v.journey?.wealth?.riches.caches.some(q=>q.wild===i))return {
    label:say('Raided chest','遭劫的宝箱'),benefit:say('Gear left behind','剩余装备'),note:say('Walk into the circle','进入光圈')}
  if (p.kind==='cache' && v.journey)return {
    label:d.owner===-1?say('Treasure chest','装备宝箱'):say('Chest opened','已开宝箱'),
    benefit:say('New gear · party aid · U to change equipment','获得装备 · 补给队伍 · 按 U 换装'),
    note:d.owner===-1?say('Walk into the circle','进入光圈'):''}
  if (p.kind === 'cache' && f.soloGrowth && s === 0 && d.owner !== 1) return {
    label: d.owner === s ? say('Claimed by you', '我方已领取') : crownName(),
    benefit: d.owner === s ? crownName() + ' × ' + t.crown?.blades : crownReward(!!t.crown),
    note: d.owner === s ? say('Hold attack for a fan of blades.', '长按攻击扇形齐射。') :
      say('Walk in or send ground troops to bring the swords to you.', '亲自走近或派地面部队为你取回飞剑。'),
  }
  if(d.owner!==-1)return {
    label:d.owner===s ? say('Claimed by you','我方已领取') : say('Claimed by rival','敌方已领取'),
    benefit:d.owner!==s ? say('The reward is gone.','奖励已被夺走。') : wildRewardText(f,s,p.kind,d.trained,false),
    note:d.owner===s && p.kind==='caldera' ?
      say('Each horn calls up to ','每次吹响号角最多召唤 ')+localStarfall(v,s)+say(' meteors.',' 颗陨星。') : '',
  }
  const armed=guarded(p.kind,d,live)
  const counter=v.journey && armed && (
    p.kind==='camp' ? say('Avoid the jaws in the smoke.','避开烟中的捕兽夹。') :
    p.kind==='lair' ? say('Change direction as they crouch.','狼群伏低时转向。') :
    p.kind==='stockade' ? say('Stun the drummer or sidestep.','击晕鼓手或侧移。') : '')
  if(v.journey && !v.journey.founded && (p.kind==='camp'||p.kind==='stockade'))return {
    label:armed?join(rank[wildTier[p.kind]]+' '+riskName(p.kind),live && d.guards+say(' guards',' 名守卫')):wildName(p.kind),
    benefit:join(say('Win a settlement','赢得领地'),wildRewardText(f,s,p.kind)),
    note:(counter?counter+' ':'')+say('Clear the square and press F.','清除守军后在广场按 F。')}
  const hold=p.kind==='cache' ? say('Hold for 1s','驻留 1 秒') : say('Hold for 2s','驻留 2 秒')
  const enemy=p.kind==='camp'?say('Dodge arrow volleys.','避开流寇齐射。'):
    p.kind==='lair'?say('Guard your back line from wolves.','提防狼群突袭后排。'):
    p.kind==='stockade'?say('Sidestep the chief’s aftershocks.','侧移躲避酋长的余震。'):
    p.kind==='caldera'?say('Dodge the matriarch’s dive and meteor ring.','躲避龙母俯冲和陨星火环。'):
    say('Two drakes dive in turns. Keep moving.','双龙轮番俯冲，保持移动。')
  return {
    label: armed ? join(rank[wildTier[p.kind]]+' '+riskName(p.kind),live && d.guards+say(' guards',' 名守卫')) : hold,
    benefit:wildRewardText(f,s,p.kind,undefined,!t.legend&&!t.relic),
    note:armed ? (counter||enemy)+' '+say('Clear, then hold for 2s.','消灭守卫后驻留 2 秒。') :
      say('Move your commander or ground troops inside the ring.','派统帅或地面部队进入光圈。'),
  }
}

function ring(g:CanvasRenderingContext2D,p:Vec,r:number,sx:number,sy:number,c:string,stroke:number,amount=1){
  g.beginPath()
  g.ellipse(p.x*sx,p.y*sy,r*sx,r*sy,0,-Math.PI/2,Math.PI*2*amount-Math.PI/2)
  g.lineWidth=stroke
  g.strokeStyle=c
  g.stroke()
}

export function wildMarks(g:CanvasRenderingContext2D,f:Frame,s:Side,w:number,h:number,mini=false){
  const v=f.basin
  if(!v?.wilderness)return
  const sx=w/FIELD.width, sy=h/FIELD.height, camp=CAMPS[foe(s)]
  g.save()
  if(campRisk(f,s)){
    g.setLineDash([5,3])
    ring(g,camp,CAMP_BOW_RANGE,sx,sy,danger,mini?1:2)
    g.setLineDash([])
  }
  for(const [i,p] of wildPlaces(v).entries()){
    const d=v.wilderness[i], seen=visibility(f,s,p)
    if(!d)continue
    const town=v.frontier?.towns.find(t=>t.wild===i)
    if(town?.city){
      if(!knownTown(f,town,s))continue
      const x=p.x*sx,y=p.y*sy
      const a=mini?{x,y}:cityAnchor(f,town,w,h)
      if(Math.hypot(a.x-x,a.y-y)>1){
        g.save()
        g.beginPath();g.moveTo(x,y);g.lineTo(a.x,a.y)
        g.strokeStyle=ink;g.lineWidth=4;g.stroke()
        g.strokeStyle=chartTownColor(f,town);g.lineWidth=2;g.stroke()
        g.restore()
      }
      townPin(g,f,town,a.x,a.y,mini?5:13)
      continue
    }
    if(!seen)continue
    // The chart paints the keep in its ruler's colours. Its camp resource
    // type would otherwise stamp a red raider flag over the captured town.
    if(town?.royalCamp&&!mini)continue
    const live=seen===2,c=town ? chartTownColor(f,town) : color(f,i,p,d,s,live)
    const x=Math.round(p.x*sx),y=Math.round(p.y*sy)
    g.save()
    if(guarded(p.kind,d,live)){
      const risk=riskColor(p.kind)
      if(!mini)g.setLineDash([4,3])
      ring(g,p,WILD_AGGRO,sx,sy,risk+'e8',mini?1:1.8)
      g.setLineDash([])
      g.fillStyle=risk+'32'
      g.fill()
    }
    if(town && mini){
      const r=town.rank>=3 ? 5 : 4
      townPin(g,f,town,x,y,r)
      g.restore()
      continue
    }
    const spent=!town && d.owner!==-1
    const r=mini?(spent?2:3):spent?7:12
    g.fillStyle=ink
    g.beginPath()
    g.arc(x,y,r+1,0,Math.PI*2)
    g.fill()
    g.strokeStyle=c
    g.lineWidth=mini?1:2
    g.stroke()
    if(!live)g.globalAlpha=.77
    if(mini){
      g.fillStyle=c
      g.fillRect(x-1.5,y-1.5,3,3)
    } else {
      const size=r*(p.kind==='cache'?3.1:2.25)
      g.drawImage(wildArt(p.kind,spent),x-size*.5,y-size*(p.kind==='cache' ? .63 : .51),size,size*.89)
    }
    g.restore()
  }
  g.restore()
}

// A new site can come into sight mid-stride. Bake each glow on a small
// software canvas so the overlay only needs its usual image pipeline.
const glows=new Map<string,HTMLCanvasElement>()
function siteGlow(n:number,c:string){
  const key=n+c
  let tile=glows.get(key)
  if(!tile){
    tile=glowTile(n,2,[[0,c+'41'],[1,c+'00']]).canvas
    glows.set(key,tile)
  }
  return tile
}

// One warning per visible hunting party. Never draw a line to an uncharted
// den or publish the next stop of a hunter that slipped back into fog.
function huntingSigns(g:CanvasRenderingContext2D,f:Frame,s:Side,z:number,ox:number,oy:number,w:number,h:number){
  const v=f.basin!,places=wildPlaces(v),hero=f.heroes[s]
  const nearest=new Map<number,typeof v.creatures[number]>()
  for(const m of v.creatures){
    const i=huntingFrom(m,places)
    if(i===undefined||visibility(f,s,m)!==2)continue
    const x=m.x*z+ox,y=m.y*TILT*z+oy
    if(x<0||x>w||y<0||y>h)continue
    const first=nearest.get(i)
    if(!first||dist2(m,hero)<dist2(first,hero))nearest.set(i,m)
  }
  for(const m of nearest.values()){
    const dragon=m.kind==='drake',x=m.x*z+ox,y=m.y*TILT*z+oy
    const close=dist2(m,hero)<340**2
    const name=dragon?say('Hunting drake','巡猎飞龙'):say('Wolf pack','巡猎狼群')
    const advice=close?dragon?say('Sidestep the dive','侧移躲开俯冲'):say('Turn as they crouch','伏低时转向'):
      say('Wait or detour','等它离开或绕行')
    const label=join(name,advice)
    g.save()
    g.font='bold 13px system-ui'
    g.textAlign='center'
    const half=Math.ceil(g.measureText(label).width/2)+11
    const dx=Math.max(half+4,Math.min(w-half-4,x))-x
    g.translate(m.x+dx/z,m.y*TILT)
    g.scale(1/z,1/z)
    g.translate(0,y<100?48:-(dragon?83:62))
    g.beginPath()
    g.roundRect(-half,-13,2*half,25,9)
    g.fillStyle=ink+'ed'
    g.fill()
    g.strokeStyle=dragon?'#ff9e71':'#ffdb78'
    g.lineWidth=1
    g.stroke()
    g.fillStyle=g.strokeStyle
    g.fillText(label,0,4)
    g.restore()
  }
}

// Rings show the actual reach of ambushes. A guarded site never displays
// a capture countdown before the last defender falls.
export function wildEffects(g:CanvasRenderingContext2D,f:Frame,s:Side,z:number,reduced:boolean,ox:number,oy:number,w:number,h:number){
  const v=f.basin
  if(!v?.wilderness)return
  const camp=CAMPS[foe(s)], clock=reduced?0:f.tick/60
  g.save()
  if(campRisk(f,s)){
    g.setLineDash([10,9])
    ring(g,camp,CAMP_BOW_RANGE,1,TILT,'#ff674fd4',2/z)
    g.setLineDash([])
  }
  for(const [i,p] of wildPlaces(v).entries()){
    const x=p.x*z+ox,y=p.y*TILT*z+oy,m=WILD_AGGRO*z
    if(x< -m||x>w+m||y< -m||y>h+m)continue
    const seen=visibility(f,s,p), d=v.wilderness[i]
    if(v.frontier && (p.kind==='camp'||p.kind==='stockade'))continue
    if(!seen||!d)continue
    const other=otherClaim(f,s,i)
    const live=seen===2, c=color(f,i,p,d,s,live)
    const armed=guarded(p.kind,d,live)
    const spent=d.owner!==-1
    const recruits=!other && p.kind in wildReward && d.owner===s && f.soloGrowth && s===0
    if(live && (recruits || other)){
      wildStandard(g,p,s,reduced?0:f.tick,kingdomBanner(v.journey,wildSeat(v,i)))
    }
    if(spent && p.kind!=='spring' && !(recruits && d.trained<availableRecruits(f,p.kind)) && f.tick-d.at>186)continue
    const radius=spent && p.kind==='spring'?SPRING_RADIUS:CLAIM_RADIUS
    if(armed){
      g.setLineDash([11,8])
      ring(g,p,WILD_AGGRO,1,TILT,'#551f25ae',4/z)
      ring(g,p,WILD_AGGRO,1,TILT,c,1.8/z)
      g.setLineDash([])
      // Four groups of teeth on the boundary are readable from any
      // approach. Each tooth is one threat rank, independent of colour.
      const level=wildTier[p.kind]
      for(let k=0;k<4;k++)for(let j=0;j<level;j++){
        const a=k*Math.PI/2+(j-(level-1)/2)*.052
        g.save()
        g.translate(p.x+WILD_AGGRO*Math.cos(a),(p.y+WILD_AGGRO*Math.sin(a))*TILT)
        g.rotate(a)
        g.fillStyle=c
        g.strokeStyle=ink
        g.lineWidth=1.6/z
        g.beginPath()
        g.moveTo(-13,0)
        g.lineTo(4,-6)
        g.lineTo(4,6)
        g.closePath()
        g.fill()
        g.stroke()
        g.restore()
      }
    }
    if(p.kind==='spring'&&d.owner===s&&!other)healingField(g,p,radius,f.tick,reduced)
    else{
      g.setLineDash([7,6])
      ring(g,p,radius,1,TILT,c+'d4',1.8/z)
      g.setLineDash([])
    }
    const ritual=p.kind==='cache' || p.kind==='spring' || p.kind==='roost' || p.kind==='caldera'
    if(live && !ritual && d.progress && !spent)ring(g,p,radius,1,TILT,d.claim===s?jade:danger,5/z,d.progress)
    if(!live)continue
    g.save()
    g.translate(p.x,p.y*TILT)
    if(ritual && !other && !(p.kind==='cache' && f.soloGrowth && !v.journey))
      wildActivation(g,f,s,p,d,reduced)
    if (p.kind === 'cache' && f.soloGrowth && s === 0 && (!spent || d.owner === s)) {
      if (!spent && !v.journey) bladeBeacon(g, !!v.teams[s].crown, clock, z)
      g.restore()
      continue
    }
    if(armed && wildTier[p.kind]>=2){
      const stars=p.kind==='caldera'
      for(let a=0;a<(stars?32:16);a++){
        const phase=a*2.41+i
        const wave=(clock*.36+a*.137)%1
        const radius=(85+(a*111%138))*(stars?1-.25*wave:1)
        const dx=Math.cos(phase+clock*.13)*radius,dy=Math.sin(phase+clock*.13)*radius*TILT-wave*73
        g.globalAlpha=Math.sin(wave*Math.PI)*.95
        g.fillStyle=stars?'#bd6dff':'#ff7b38'
        g.fillRect(dx-3,dy-3,6,6)
        g.fillStyle='#fff8c9'
        g.fillRect(dx-1,dy-2,3,4)
        if(stars){g.fillRect(dx-5,dy,11,1);g.fillRect(dx,dy-5,1,11)}
      }
      g.globalAlpha=1
    }
    if(!spent || p.kind==='spring'){
      const n=p.kind==='cache'?42:84
      g.drawImage(siteGlow(n,c),-n,-n*1.5)
      for(let a=0;a<8;a++){
        const dx=Math.round(Math.cos(i+a*1.9+clock*.74)*(n-5))
        const dy=Math.round(6-((a*47+clock*32)%(n+18)))
        g.fillStyle=a%2?c:'#fff6cf'
        g.fillRect(dx-1,dy-1,3,3)
        if(a%3===1){g.fillRect(dx-3,dy,7,1);g.fillRect(dx,dy-3,1,7)}
      }
    }
    if(!ritual&&spent&&f.tick-d.at<136&&!reduced){
      const r=radius*(.25+1.4*(f.tick-d.at)/136)
      g.globalAlpha=1-(f.tick-d.at)/136
      ring(g,{x:0,y:0},r,1,TILT,c,5/z)
      g.globalAlpha=1
    }
    // Keep the capture hint off the melee and the chief's warning rings.
    const hero=f.heroes[s]
    const approach=hero.hp && hero.y>p.y+62 && Math.abs(hero.x-p.x)<175
    g.translate(0,armed?(approach?-157:129):recruits?73:26)
    g.scale(1/z,1/z)
    g.font='bold 14px system-ui'
    g.textAlign='center'
    const seat=v.journey?.founded===false && (p.kind==='stockade'||p.kind==='camp')
    const claim=seat ? say('Win the square','夺取广场'):p.kind==='cache' ? say('Hold 1s','驻留 1 秒'):say('Hold 2s','驻留 2 秒')
    const label=join(armed?rankedName(p.kind):wildName(p.kind),other ? other==='war'?say('Rival player','敌对玩家'):say('Partner kingdom','友方王国'):
      recruits ? wildRewardText(f,s,p.kind,d.trained) : spent?(d.owner===s?say('Yours','我方'):say('Enemy','敌方')):
      armed?join(riskName(p.kind),d.guards+say(' left',' 名守卫')):claim)
    const size=Math.ceil(g.measureText(label).width)+16
    g.fillStyle=ink+'ee'
    g.fillRect(-size/2,-13,size,23)
    g.fillStyle=c
    g.fillRect(-size/2,-13,3,23)
    g.fillStyle=mapText(c)
    g.fillText(label,0,3)
    if(!spent && dist2(p,f.heroes[s])<410**2){
      const t=v.teams[s]
      const returning=armed&&v.borderlands&&seen===2&&dist2(p,f.heroes[s])<=WILD_AGGRO**2&&
        (p.kind==='lair'||p.kind==='caldera'||p.kind==='roost')&&
        v.creatures.filter(m=>m.hp&&Math.floor((m.id-WILD_ID)/5)===i&&dist2(m,p)<=WILD_AGGRO**2).length<d.guards
      const reward=returning?say('Stay here to draw the hunters home','留在巢边，引巡猎守卫回防'):
        seat ? say('Fight here to earn their pledge','在此作战赢得效忠') : wildRewardText(f,s,p.kind,undefined,!t.relic&&!t.legend)
      g.font='bold 13px system-ui'
      const span=Math.ceil(g.measureText(reward).width)+14
      g.fillStyle=ink+'df'
      g.fillRect(-span/2,11,span,21)
      g.fillStyle='#fff2b1'
      g.fillText(reward,0,26)
    }
    g.restore()
  }
  if(v.borderlands&&v.journey?.opening)huntingSigns(g,f,s,z,ox,oy,w,h)
  const crown = v.teams[s].crown
  if (crown && f.soloGrowth) crownEffects(g, f.heroes[s], crown, f.tick, z, reduced)
  if (f.partner && v.journey?.partnerCrown) crownEffects(g, f.partner, v.journey.partnerCrown, f.tick, z, reduced)
  g.restore()
}
