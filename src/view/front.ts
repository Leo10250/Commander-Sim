import { CAMPS, SIDES, TILT, dist2, type Frame, type Side, type Vec } from '../game/model'
import { hasCamp } from '../game/map'
import { settlementRank } from '../game/kingdom'
import { wildPlaces } from '../game/wilderness'
import { visibility } from '../game/vision'
import type { basinAtlas } from './basinArt'
import { illustration, buildingArt } from './scenery'
import { apron, LAND_SCALE } from './terrain'
import { wildArt } from './wildArt'
import { company, inks, squadSeat, standard } from './standards'
import { drawStorm } from './stormBanner'
import type { Shroud } from './shroud'
import { canvas } from './art'
import { squadState } from './squadHud'
import { say } from './insight'
import { frontierArt, frontierFlags, townBanner, townMemory } from './frontierArt'
import { flagKey, kingdomBanner } from './townFlags'
import { otherTown } from './frontierText'
import { townOath } from './oathArt'
import { strideHeading } from './frontierMotion'
import { gait } from './fieldPose'
import { workshopUnits } from './diasporaArt'
import { deadFigure, deadScale } from './unlivingFigures'
import { wolfPaint } from './wolfCrownArt'
import { localTroop } from '../game/stand'
import { soldierDye } from './companyArt'
import { localSeat, partnerSeat, townSeat, playerColor, postSeat, siteSeat } from './playerColors'

// A small, live second camera borrows the minimap's footprint. Reuse the
// actual terrain and animation atlas without a second WebGL context.
export class Front {
  private g=canvas(352,184)
  private button=document.createElement('button')
  private caption=document.createElement('span')
  private houses=new Map<string,HTMLCanvasElement>()
  private id=0
  private hover=0

  constructor(hud:HTMLElement, focus:(id:number)=>void) {
    const map=hud.querySelector('.mini canvas')!
    this.button.id='front'
    this.button.title=say('Pause and focus this squad','暂停并查看这支小队')
    this.button.hidden=true
    this.button.append(this.g.canvas,this.caption)
    map.after(this.button)
    this.button.onclick=()=>focus(this.id)
    hud.querySelectorAll<HTMLButtonElement>('#companies button').forEach((el,i)=>{
      el.onpointerenter=()=>{this.hover=i+1}
      el.onpointerleave=()=>{this.hover=0}
    })
  }

  update(f:Frame, open:boolean) {
    const team=f.basin!.teams[0], tick=f.tick
    const index=team.squads.findIndex(q=>{
      if (!q?.banner || dist2(q.center,f.heroes[0])<470**2) return false
      const planted=q.banner.planted, struck=q.banner.strike?.at
      const secured=team.squadNews?.event==='secured' && team.squads[team.squadNews.id-1]===q
      return (planted!==undefined && tick-planted<175) || (struck!==undefined && tick-struck<120) ||
        (secured && tick-team.squadNews!.at<132)
    })
    this.id=open ? 0 : this.hover || index+1
    const q=team.squads[this.id-1]
    if(!q) this.id=0
    this.button.toggleAttribute('hidden', !this.id)
    if(!q) return
    const seat=squadSeat(f,this.id)
    this.button.style.setProperty('--front',seat===undefined?inks[this.id]:playerColor(seat).ink)
    const status=company(this.id)+' · '+squadState(q.state)
    if(this.caption.textContent!==status) this.caption.textContent=status
  }

  draw(f:Frame, land:HTMLCanvasElement, figure:ReturnType<typeof basinAtlas>, fog:Shroud, reduced:boolean, clock:number) {
    const v=f.basin!, q=v.teams[0].squads[this.id-1]
    if(!q) return
    const g=this.g, p=q.banner?.planted!==undefined ? q : q.center
    const left=176-p.x, top=91-p.y*TILT
    const screen=(at:Vec)=>({x:Math.round(left+at.x),y:Math.round(top+at.y*TILT)})
    const inView=(at:Vec)=>Math.abs(at.x-p.x)<244 && Math.abs(at.y-p.y)<213
    const pad=apron(false)
    g.drawImage(land,(p.x-176+pad.x)/LAND_SCALE,(p.y*TILT-91+pad.y)/LAND_SCALE,
      352/LAND_SCALE,184/LAND_SCALE,0,0,352,184)
    const house=(at:Vec, kind:Parameters<typeof illustration>[0], s:number, era:number, seat:Side=0)=>{
      if(!inView(at))return
      const banner=s===0 ? kingdomBanner(v.journey,seat) : undefined
      const key=kind+'/'+s+'/'+era+(banner?.dye.base??'')+(banner?.shared?'shared':'')+flagKey(banner?.design)
      if(!this.houses.has(key))this.houses.set(key,illustration(kind,s,era,null,undefined,banner?.dye,banner?.shared,banner?.design))
      const a=screen(at)
      g.drawImage(this.houses.get(key)!,a.x-55,a.y-96,110,122)
    }
    for(const s of SIDES)if(hasCamp(v,s))house(CAMPS[s],'capital',s,v.teams[s].era)
    for(const town of v.frontier?.towns??[])if(inView(town)){
      const sight=visibility(f,0,town)
      if(!sight)continue
      const at=screen(town)
      if(sight<2 && town.owner===0 && v.journey?.realms){
        const art=townMemory(town)
        g.drawImage(art,at.x-art.width/2,at.y-art.height/2)
        continue
      }
      const other=otherTown(town,v.journey)
      const oath=sight===2&&!other?townOath(town,v.journey?.heart?.coronation?.kind,!!v.journey?.opening):undefined
      const banner=townBanner(town,v.journey)
      const art=frontierArt(town,f.tick,reduced||sight<2,oath,banner)
      g.save()
      g.translate(at.x,at.y)
      g.drawImage(art,-art.width/2,-art.height/2)
      frontierFlags(g,town,f.tick,reduced||sight<2,oath,banner)
      g.restore()
    }
    for(const [i,site] of v.sites.entries()) {
      if(v.frontier?.towns.some(t=>t.site===i))continue
      const rank=settlementRank(site)
      const owner=v.journey?.realms && site.owner===0 && visibility(f,0,site)!==2 ? -1 : site.owner
      house(site,rank===4?'citadel':site.name,owner,Math.min(3,rank),owner===0 ? siteSeat(v,i) : undefined)
    }
    for(const [i,post] of v.buildings.entries()) if(!post.vacant)house(post,buildingArt(post),post.owner,v.teams[post.owner].era,postSeat(v,i))
    for(const [i,w] of wildPlaces().entries())if(inView(w) && visibility(f,0,w)) {
      if(v.frontier && (w.kind==='camp'||w.kind==='stockade'))continue
      const a=screen(w)
      g.drawImage(wildArt(w.kind,v.wilderness?.[i]?.owner!==-1),a.x-56,a.y-84,112,112)
    }
    const body=(u:Vec, tex:ReturnType<typeof figure>, dir:number)=>{
      const a=screen(u), r=tex.frame
      g.save()
      g.translate(a.x,a.y)
      if(Math.cos(dir)<0)g.scale(-1,1)
      g.drawImage(tex.source.resource,r.x,r.y,r.width,r.height,-r.width/2,-r.height*.75,r.width,r.height)
      g.restore()
    }
    const j=v.journey
    const specialists=[new Set<number>(),new Set<number>()]
    for(const k of j?.diaspora?.members??[])if(k.soldier!==undefined&&k.side!==undefined)
      specialists[k.side].add(k.soldier)
    for(const s of SIDES) {
      const team=v.teams[s]
      for(const [i,u] of f.armies[s].entries()) if(u.hp && u.kind && inView(u)&&!specialists[s].has(i)) {
        const move = !reduced && u.moving
        const frame=gait(u.kind,i+s*13,clock,move,reduced)
        const pose=u.swing>0?(u.swing>.11?'cut':'follow'):move?(frame<4?'walk':'stride'):'idle'
        body(u,figure(u.kind,s,false,pose,false,false,team.era,team,undefined,frame,soldierDye(f,s,i)),u.dir)
      }
      const h=f.heroes[s]
      const captain=s===0 && f.partner
      if(h.hp && inView(h))body(h,figure(h.kind??h.weapon??team.plan.weapon,s,!h.back,'idle',false,s===0,team.era,team,
        captain&&!h.back?j?.hoard.worn:undefined,0,captain?localSeat(f):undefined,captain?h.look:undefined),h.dir)
    }
    if(f.partner?.hp && inView(f.partner)){
      const h=f.partner,team=v.teams[0]
      body(h,figure(h.kind??h.weapon??team.plan.weapon,0,!h.back,'idle',false,true,team.era,
        {...team,mastery:j?.partnerMastery??0},h.back?undefined:j?.partnerWorn,0,partnerSeat(f),h.look),h.dir)
    }
    for(const group of [v.creatures,j?.militia,j?.afterlife?.allies])for(const m of group??[]){
      if(!m.hp||!inView(m)||m.hybrid||visibility(f,0,m)!==2)continue
      const heading=strideHeading(m)
      if(m.undead){
        const mark=m.undead,scale=deadScale(mark.role),art=deadFigure(mark.role,clock*.06,mark,m.id*7,reduced,undefined,!!f.partner)
        const a=screen(m),dir=mark.moving?heading??m.dir:m.dir
        g.save()
        g.translate(a.x,a.y)
        g.scale(Math.cos(dir)<0?-scale:scale,scale)
        g.drawImage(art,-art.width/2,-art.height*.75)
        g.restore()
        continue
      }
      const guard=m.militia,town=guard&&v.frontier?.towns[guard.town]
      const kind=guard&&town?localTroop(town,guard.slot):m.kind
      const moving=!reduced&&heading!==undefined,frame=gait(kind,m.id,clock,moving,reduced)
      const pose=m.hit?'recoil':moving?(frame<4?'walk':'stride'):'idle'
      const dye=f.partner && guard && town ? guard.friendly ? townSeat(town,j) : 'enemy' : undefined
      body(m,figure(kind,guard&&!guard.friendly?1:0,false,pose,!guard,false,0,undefined,undefined,frame,dye),m.dir)
    }
    g.save()
    g.translate(left,top)
    if(j?.diaspora)workshopUnits(g,f,clock*.06,reduced,u=>inView(u)&&visibility(f,0,u)===2)
    if(j?.heart)wolfPaint(g,f,clock*.06,reduced)
    g.restore()
    if(q.banner?.planted!==undefined)standard(g,{x:176+(q.site>=0?54:0),y:91},this.id,reduced?0:f.tick*16,true,squadSeat(f,this.id))
    drawStorm(g,f,0,left,top,1,reduced)
    fog.draw(g,f,0,left,top,1,1)
  }
}
