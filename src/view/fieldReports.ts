import { CAMPS, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { invading } from '../game/rivalCampaign'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { capture } from './invasion'

export type FieldReport={
  key:string; title:string; detail:string; destination:Vec; town?:number
  priority:number; contact?:Vec; origin?:Vec
}
const point=({x,y}:Vec)=>({x,y})
const falling=(p:number)=>say('Falling ','占领中 ')+Math.max(1,Math.floor(p*100))+'%'

export function bearing(h:Vec,p:Vec){
  if(dist2(h,p)<65**2)return say('Here','已抵达')
  const angle=(Math.round(Math.atan2(p.y-h.y,p.x-h.x)*4/Math.PI)+8)%8
  return ['→','↘','↓','↙','←','↖','↑','↗'][angle]+' '+Math.ceil(Math.sqrt(dist2(h,p))/10)
}

export function markAlarm(g:CanvasRenderingContext2D,a:FieldReport,xScale:number,yScale:number,mini=false){
  const p=a.destination,x=p.x*xScale,y=p.y*yScale,r=mini?10:18
  g.save()
  if(a.origin&&!mini){
    g.lineWidth=3;g.strokeStyle='#ff946e';g.setLineDash([7,5])
    g.beginPath();g.moveTo(a.origin.x*xScale,a.origin.y*yScale);g.lineTo(x,y);g.stroke()
    g.setLineDash([])
  }
  g.translate(x,y)
  g.lineWidth=mini?2:3
  g.strokeStyle='#25172b';g.fillStyle='#ffad70'
  for(let i=0;i<4;i++){
    g.rotate(Math.PI/2)
    g.beginPath();g.moveTo(0,-r);g.lineTo(6,-r-8);g.lineTo(-6,-r-8);g.closePath()
    g.stroke();g.fill()
  }
  g.restore()
}

// The alert may name our town in fog. Only a current witness can supply
// a camera position or the position of a column on its way there.
export function fieldReports(f:Frame,watching?:string):FieldReport[]{
  const b=f.basin,j=b?.journey,v=b?.frontier,list:FieldReport[]=[]
  if(!b||!j?.opening||!v||f.outcome!==null||b.gauntlet)return list
  const fighting=say('In combat','交战中')
  const advancing=say('On the march','行军中')
  const gathering=say('Mustering','集结中')
  const seen=(p?:Vec):p is Vec=>!!p&&visibility(f,0,p)===2
  const own=(id:number)=>!!v.towns[id]&&(j.pledged.includes(id)||v.towns[id].owner===0)&&!j.realms?.otherTowns.includes(id)
  const name=(id:number)=>id<0?say('Home camp','主营'):townName(v.towns[id])
  const defend=(id:number)=>say('Defend ','保卫')+name(id)
  const packs=v.horde?.packs??[]
  const war=j.conquest
  // Projection removes unseen packs, but our riders still know where the
  // attack is headed. Never use the opening's raw location in that case.
  const opening=j.opening.raid
  const raids=new Set(packs.map(p=>p.to))
  if(opening)raids.add(opening.to)
  for(const a of war?.fronts??[])if(a.foe==='orc')raids.add(a.town)
  for(const id of raids){
    if(!own(id))continue
    const town=v.towns[id],rows=packs.filter(a=>a.to===id)
    const first=opening?.to===id?opening:undefined
    const n=first?.count??rows.reduce((sum,a)=>sum+a.count,0)
    const progress=Math.max(0,...rows.map(p=>p.progress))
    const contact=progress&&seen(town)?town:rows.map(p=>p.contact).find(seen)
    const source=v.towns[rows[0]?.from??first?.from??war?.fronts.find(a=>a.town===id&&a.foe==='orc')?.from??-1]
    const from=rows.length>1?say('Joint raid','联军'):source&&visibility(f,0,source)?townName(source):say('Orcs','兽人')
    const stage=progress?falling(progress):contact?fighting:first?.gathering||rows.some(a=>a.gathering)?gathering:advancing
    list.push({key:'orc/'+id,title:defend(id),town:id,destination:town,origin:rows.find(seen),contact,
      detail:from+' · '+(n?n+say(' raiders · ',' 名袭击者 · '):'')+stage,priority:progress?100+progress:contact?80:30})
  }
  const moon=j.afterlife?.moon
  if(moon&&own(moon.town)){
    const id=moon.town,town=v.towns[id],up=f.tick>=moon.rises
    list.push({key:'moon/'+moon.at,title:defend(id),town:id,destination:town,
      contact:up&&moon.remaining&&seen(town)?town:undefined,priority:moon.siege?105:up?85:32,
      detail:t('blood')+' · '+(moon.siege?falling(moon.siege):up?moon.remaining+say(' undead',' 名亡军'):
        Math.ceil((moon.rises-f.tick)/60)+say('s to rise',' 秒后降临'))+
        (moon.echoes?say(' · '+moon.echoes+' more fronts opened',' · 另有 '+moon.echoes+' 处起兵'):'')})
  }
  const army=war?.invasion
  const targets=new Set((war?.fronts??[]).filter(a=>a.foe==='rival').map(a=>a.town))
  if(army&&invading(army))targets.add(army.town)
  for(const id of targets){
    if(id<0?!!j.realms:!own(id))continue
    const town=v.towns[id]??CAMPS[0],active=army?.town===id&&invading(army)?army:undefined
    const progress=active?capture(f,active):0
    // 'battle' starts on approach. Wait for a blow, injury or flag change.
    const clash=f.armies[1].find(u=>u.hp&&(u.swing>0||u.hurt>0)&&seen(u)&&
      (dist2(town,u)<420**2||active?.center&&dist2(u,active.center)<380**2))
    const contact=progress&&seen(town)?town:clash
    const detail=active?active.count+say(' rival troops',' 名敌军'):say('Rival army','敌国军队')
    list.push({key:'rival/'+id,title:defend(id),detail:detail+' · '+(progress?falling(progress/100):
      contact?fighting:active?.stage==='muster'?gathering:advancing),town:id,destination:town,
      origin:seen(active?.center)?active.center:undefined,contact,priority:progress?110:contact?90:active?34:22})
  }
  for(const bell of j.afterlife?.bells??[]){
    if(bell.state!=='blight'||bell.town<0||bell.town===moon?.town)continue
    const town=v.towns[bell.town],local=own(bell.town)
    // Scouts can witness an independent siege. Never imply that the
    // other kingdom's garrison is ours to order around.
    if(!local&&(!seen(town)||town.owner===0||!bell.siege))continue
    const clash=b.creatures.find(m=>m.hp&&m.undead&&m.hit&&dist2(town,m)<400**2&&seen(m))
    const key='bell/'+bell.id
    // Let the usual witness timeout bridge gaps between hits at a live siege.
    if(!bell.siege&&!clash&&watching!==key)continue
    list.push({key,title:local?defend(bell.town):say('Siege · ','围城 · ')+name(bell.town),detail:say('Undead','亡灵')+' · '+(bell.siege?falling(bell.siege/240):fighting),
      town:bell.town,destination:town,contact:bell.siege&&seen(town)?town:clash,priority:!local?15:bell.siege?104:80})
  }
  for(const source of v.towns)for(const raid of source.city?.watch?.raids??[]){
    if(raid.realm!==(j.realms?.captain??0)||raid.state==='return'||!own(raid.target))continue
    const town=v.towns[raid.target],contact=b.creatures.find(m=>m.hp&&m.cityGuard===source.id&&m.cityRaid===raid.realm&&
      (m.citySwing!==undefined||m.hit)&&seen(m))
    list.push({key:'city/'+source.id+'/'+raid.departed,title:defend(town.id),town:town.id,destination:town,
      detail:name(source.id)+' · '+raid.count+say(' troops · ',' 人 · ')+(contact?fighting:advancing),
      origin:seen(raid)?raid:undefined,contact,priority:contact?81:26})
  }
  const e=b.event
  if(e?.active&&e.name!=='merchant'&&e.name!=='blood'){
    const key='event/'+e.serial
    for(const [i,p] of e.points.entries()){
      const route=e.storm?.[i]
      const town=v.towns.find(town=>own(town.id)&&dist2(town,p)<310**2)
      const units=f.armies[0].filter((u,k)=>u.hp&&dist2(u,p)<285**2&&seen(u)&&(!j.realms||!j.partnerCompany?.includes(k)))
      const hit=units.find(u=>u.hurt>0)
      const cart=route&&v.wagons.find(w=>w.storm&&seen(w)&&
        ((w.from===route.from&&w.to===route.town)||(w.to===route.from&&w.from===route.town)))
      const road=route&&(own(route.town)||own(route.from))&&v.towns[route.from]&&v.towns[route.town]&&
        visibility(f,0,v.towns[route.from])&&visibility(f,0,v.towns[route.town])
      const risk=town?.danger?96:hit?92:units.length?72:cart||road?64:town?54:0
      if(!risk)continue
      const focus=hit??(town?.danger?town:units[0]??cart??town??p)
      list.push({key:key+'/'+Math.round(p.x)+'/'+Math.round(p.y),title:t(e.name)+(town?' · '+name(town.id):''),destination:p,town:town?.id,
        contact:seen(focus)?focus:undefined,priority:risk,
        detail:road?name(route.from)+' ↔ '+name(route.town)+say(' · Trade halted',' · 运输暂停'):
          hit?say('Troops taking damage','部队受伤'):units.length?units.length+say(' troops at risk',' 名士兵遇险'):say('Town at risk','城镇遇险')})
    }
  }
  // A general alarm and an officer report can cover the same battle.
  // Keep the shared camera on the square and identify our relief column.
  for(const r of war?.rival?.initiative?.active??[]){
    if(r.side||r.crisis!=='town'||r.phase!=='battle')continue
    for(const alarm of list)if(alarm.town===r.town&&alarm.contact&&dist2(r.point,alarm.destination)<460**2)
      alarm.title=r.name+' · '+alarm.title
  }
  return list.sort((a,c)=>c.priority-a.priority)
}

export type CameraReason='march'|'near'|'busy'|'dismissed'|'shown'|'finished'
type Window={until?:number;last?:Vec;at?:number;dismissed?:boolean;reason?:CameraReason;atSquare?:boolean}

// The 352 x 184 inset sees roughly 530 x 340 world units. Keep the ground
// still while blows trade places inside the middle half of the picture.
// Only the camera eases. Commands still use the latest witnessed contact.
function frameClash(contact:Vec,center:Vec|undefined,ticks:number):Vec{
  if(!center)return point(contact)
  const dx=contact.x-center.x,dy=contact.y-center.y
  const edge=Math.max(Math.abs(dx)/132,Math.abs(dy)/85)
  if(edge<=1)return center
  const dt=Math.min(6,ticks)
  const step=Math.min((1-1/edge)*(1-Math.exp(-dt/8)),dt*5/Math.hypot(dx,dy))
  return {x:center.x+dx*step,y:center.y+dy*step}
}

// One viewer, one cutaway. Do not store the selection in the simulation,
// the journal pin or the other player's frame.
export class FieldReports{
  private windows=new Map<string,Window>()
  private round=-1
  private tick=-1
  private rows:FieldReport[]=[]
  private selected?:string
  private locked?:string
  current?:FieldReport
  center?:Vec
  changes:{at:number;key:string;reason:CameraReason}[]=[]
  get pinned(){return !!this.locked}
  get tracked(){return this.rows.find(a=>a.key===this.selected)}
  get alert(){
    // A new capture can still sound the alarm without stealing the shot.
    return this.tracked??(this.rows[0]?.priority>=100?this.rows[0]:this.current??this.rows[0])
  }
  get marker(){return this.tracked??this.alert}
  replayable(key:string){
    const w=this.windows.get(key)
    return !!w&&(w.dismissed||w.reason==='finished')&&!!this.rows.find(a=>a.key===key)?.contact
  }
  track(key:string){
    if(!this.rows.some(a=>a.key===key))return
    this.selected=this.selected===key&&!this.replayable(key)?undefined:key
    const w=this.windows.get(key)
    if(w&&this.selected){delete w.dismissed;delete w.until}
  }
  pin(){this.locked=this.locked?undefined:this.current?.key}
  dismiss(){
    const w=this.current&&this.windows.get(this.current.key)
    if(w)w.dismissed=true
    this.locked=undefined
    this.current=undefined
    this.center=undefined
  }
  update(f:Frame,busy:boolean){
    if(this.round!==f.round||this.tick>f.tick){
      this.windows.clear()
      this.selected=this.locked=undefined
      this.current=undefined
    }
    const watching=this.current?.key,elapsed=f.tick-this.tick
    this.round=f.round;this.tick=f.tick
    this.changes=[]
    this.rows=fieldReports(f,watching)
    if(!this.tracked)this.selected=undefined
    if(!this.rows.some(a=>a.key===this.locked))this.locked=undefined
    this.current=undefined
    for(const key of this.windows.keys())if(!this.rows.some(a=>a.key===key))this.windows.delete(key)
    // Pick the most urgent front when cutting in. After that, a change of
    // casualties or risk at another front should not cut the same shot short.
    const rank=(a:FieldReport)=>a.key===this.locked?3:a.key===this.selected?2:a.key===watching?1:0
    for(const a of [...this.rows].sort((a,b)=>rank(b)-rank(a))){
      const w:Window=this.windows.get(a.key)??{}
      this.windows.set(a.key,w)
      if(a.contact){
        // A skirmish on the road may use up the first window. Give the
        // actual assault one chance of its own unless explicitly dismissed.
        if(!w.atSquare&&a.town!==undefined&&dist2(a.contact,a.destination)<160**2){
          w.atSquare=true
          delete w.until
        }
        w.last=point(a.contact);w.at=f.tick
      }
      else if(w.last&&w.at!==undefined&&(f.tick-w.at<150||this.locked===a.key)&&visibility(f,0,w.last)===2)a.contact=w.last
      const locked=this.locked===a.key
      if(locked&&!a.contact)this.locked=undefined
      const reason:CameraReason=!a.contact?'march':w.dismissed?'dismissed':
        !locked&&dist2(a.contact,f.heroes[0])<=(a.key===watching?390:470)**2?'near':
        !locked&&w.until!==undefined&&w.until<=f.tick?'finished':
        busy||this.current||(!locked&&this.locked)?'busy':'shown'
      if(reason!==w.reason)this.changes.push({at:f.tick,key:a.key,reason})
      w.reason=reason
      if(reason!=='shown')continue
      this.current=a
      w.until??=f.tick+8*60
    }
    const shot=this.current
    this.center=shot?.contact?frameClash(shot.contact,shot.key===watching?this.center:undefined,elapsed):undefined
    return shot
  }
}
