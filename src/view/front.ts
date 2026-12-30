import { CAMPS, SIDES, TILT, dist2, type Frame, type Vec } from '../game/model'
import { settlementRank } from '../game/kingdom'
import { wildPlaces } from '../game/wilderness'
import { visibility } from '../game/vision'
import type { basinAtlas } from './basinArt'
import { illustration, buildingArt } from './scenery'
import { apron, LAND_SCALE } from './terrain'
import { wildArt } from './wildArt'
import { company, inks, standard } from './standards'
import { drawStorm } from './stormBanner'
import type { Shroud } from './shroud'
import { canvas } from './art'
import { squadState } from './squadHud'
import { say } from './insight'
import { frontierArt, frontierFlags } from './frontierArt'
import { townOath } from './oathArt'
import { strideHeading } from './frontierMotion'
import { gait } from './fieldPose'
import { workshopUnits } from './diasporaArt'
import { deadFigure, deadScale } from './unlivingFigures'
import { wolfPaint } from './wolfCrownArt'
import { localTroop } from '../game/stand'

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
    this.button.hidden=!this.id
    if(!q) return
    this.button.style.setProperty('--front',inks[this.id])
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
    const house=(at:Vec, kind:Parameters<typeof illustration>[0], s:number, era:number)=>{
      if(!inView(at))return
      const key=kind+'/'+s+'/'+era
      if(!this.houses.has(key))this.houses.set(key,illustration(kind,s,era))
      const a=screen(at)
      g.drawImage(this.houses.get(key)!,a.x-55,a.y-96,110,122)
    }
    for(const s of SIDES)house(CAMPS[s],'capital',s,v.teams[s].era)
    for(const town of v.frontier?.towns??[])if(inView(town)){
      const sight=visibility(f,0,town)
      if(!sight)continue
      const oath=sight===2?townOath(town,v.journey?.heart?.coronation?.kind,!!v.journey?.opening):undefined
      const at=screen(town), art=frontierArt(town,f.tick,reduced||sight<2,oath)
      g.save()
      g.translate(at.x,at.y)
      g.drawImage(art,-art.width/2,-art.height/2)
      frontierFlags(g,town,f.tick,reduced||sight<2,oath)
      g.restore()
    }
    for(const [i,site] of v.sites.entries()) {
      if(v.frontier?.towns.some(t=>t.site===i))continue
      const rank=settlementRank(site)
      house(site,rank===4?'citadel':site.name,site.owner,Math.min(3,rank))
    }
    for(const post of v.buildings) if(!post.vacant)house(post,buildingArt(post),post.owner,v.teams[post.owner].era)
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
        body(u,figure(u.kind,s,false,pose,false,false,team.era,team,undefined,frame),u.dir)
      }
      const h=f.heroes[s]
      if(h.hp && inView(h))body(h,figure(h.kind??h.weapon??team.plan.weapon,s,!h.back,'idle',false,s===0,team.era,team),h.dir)
    }
    for(const group of [v.creatures,j?.militia,j?.afterlife?.allies])for(const m of group??[]){
      if(!m.hp||!inView(m)||m.hybrid||visibility(f,0,m)!==2)continue
      const heading=strideHeading(m)
      if(m.undead){
        const mark=m.undead,scale=deadScale(mark.role),art=deadFigure(mark.role,clock*.06,mark,m.id*7,reduced)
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
      body(m,figure(kind,guard&&!guard.friendly?1:0,false,pose,!guard,false,0,undefined,undefined,frame),m.dir)
    }
    g.save()
    g.translate(left,top)
    if(j?.diaspora)workshopUnits(g,f,clock*.06,reduced,u=>inView(u)&&visibility(f,0,u)===2)
    if(j?.heart)wolfPaint(g,f,clock*.06,reduced)
    g.restore()
    if(q.banner?.planted!==undefined)standard(g,{x:176+(q.site>=0?54:0),y:91},this.id,reduced?0:f.tick*16,true)
    drawStorm(g,f,0,left,top,1,reduced)
    fog.draw(g,f,0,left,top,1,1)
  }
}
