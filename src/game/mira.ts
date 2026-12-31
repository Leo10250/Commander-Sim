import type {Basin} from './basin'
import {machine,TYPES} from './content'
import type {FrontierTown,FrontierWagon} from './frontier'
import {canSponsor,outskirts,type Hearth} from './heart'
import {dist2,type Vec} from './model'
import { healAmount, maxHealth } from './vitals'
import {ground} from './raids'
import {spend,stock} from './wealth'

export type MiraView=Vec & {
  name:'Mira';from:number;town:number;stage:'wagon'|'apprentice'|'medic'|'away'
  rescued?:number;arrived?:number;trained?:number;active?:number;lessons:number;moving?:boolean
}

// The person carrying the litter can be different from the garden's founder.
export function medicName(h:Hearth,m:MiraView){
  return m.stage==='medic'&&m.active!==undefined&&m.town===h.town&&h.kind==='healer'?m.name:h.name
}

const position=({x,y}:Vec)=>({x,y})

export class Mira {
  readonly view:MiraView
  station?:Vec
  private wagon:FrontierWagon
  private bench?:Vec
  private doses=0
  private nextBatch=0
  private destination?:FrontierTown
  private departed=false
  constructor(private b:Basin){
    const w=this.wagon=b.frontier!.view.escape!.wagon
    this.view={...position(w),name:'Mira',from:w.from,town:w.to,stage:'wagon',lessons:0}
  }
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  // A lodge expecting Mira can save its second plot while she walks.
  // Her journal and the garden only credit her once she meets the team.
  get posting(){return this.destination?.id??this.view.town}
  // Remember the actual opening cart. A second evacuation along the
  // same road cannot complete her journey.
  ride(){
    const m=this.view,w=this.wagon,f=this.b.frontier!
    if(m.stage!=='wagon')return
    if(!w.load||!f.wagons.includes(w)){m.stage='away';return}
    Object.assign(m,position(w),{town:w.to})
    if(f.roadsfolk?.rescued)m.rescued??=this.now
  }
  arrive(w:FrontierWagon,t:FrontierTown){
    const m=this.view
    if(w!==this.wagon||m.stage!=='wagon'||w.to!==t.id||dist2(w,t)>12**2)return
    this.ride()
    if(m.stage!=='wagon')return
    m.arrived=this.now
    m.stage='apprentice'
    this.bench=ground(this.b,{x:t.x-111,y:t.y+102})
    this.nextBatch=this.now+(this.j.memory?45*60:180)
    this.j.chronicle.tell(t,m.rescued!==undefined?
      'Mira survived the ambush you broke. She is learning to make medicine from orchard fruit.':
      'Mira arrived with the refugees and began learning to make medicine.',
      m.rescued!==undefined?'你从伏兵手中救下的米拉到了。她开始学习用果子制药。':'米拉随难民抵达，开始学习制药。',{chapter:'arrival',town:t.id})
  }
  private walk(to:Vec){
    const m=this.view
    if(dist2(m,to)<22**2)return true
    const p=this.b.navigation.walk(m,to,0)
    const k=Math.min(1,5.2/Math.max(1,Math.sqrt(dist2(m,p))))
    m.x+=(p.x-m.x)*k
    m.y+=(p.y-m.y)*k
    this.b.constrain(m,0)
    m.moving=true
    return false
  }
  private tend(t:FrontierTown){
    const m=this.view,b=this.b,h=b.game.heroes[0]
    const near=(p:Vec & {hp:number},max:number)=>p.hp>0&&p.hp<max&&dist2(m,p)<164**2
    const aid=(p:Vec & {hp:number},max:number)=>{
      if(!this.doses){
        const q=this.j.wealth.stores[t.id]
        if(t.danger||stock(q,'fruit')<2||this.j.nations.crown.needs(t.id,'fruit')||!spend(q,'fruit'))return false
        this.doses=3
      }
      this.doses--
      p.hp=Math.min(max,p.hp+(p===h?healAmount(h,58):58))
      this.j.stand.emit('mend',m,m,p,0,42,18,88,t.owner)
      return true
    }
    if(t.owner!==1&&!h.back&&h.slot<0&&near(h,maxHealth(h)))return aid(h,maxHealth(h))
    const patient=b.frontier!.view.folk?.find(u=>(u.side===-1||u.side===t.owner)&&near(u,u.max))
    if(patient)return aid(patient,patient.max)
    if(t.owner===0){
      const u=b.units(0).find(u=>!u.captive&&!machine(u.kind)&&near(u,TYPES[u.kind].hp))
      if(u)return aid(u,TYPES[u.kind].hp)
    }
    return false
  }
  private practice(t:FrontierTown){
    const m=this.view,j=this.j
    // Prepare a first batch and use a dose on a real patient. In a peaceful
    // town a second batch for the ward is just as useful as a treatment.
    const treated=this.doses>0&&this.tend(t)
    if(!treated){
      if(t.danger||this.now<this.nextBatch||j.nations.crown.needs(t.id,'fruit')||
        !spend(j.wealth.stores[t.id],'fruit'))return
      this.doses+=3
      this.nextBatch=this.now+(j.memory?60*60:660)
      j.stand.emit('mend',m,m,m,0,36,15,48,t.owner)
    }
    if(++m.lessons===2){
      m.trained=this.now
      j.chronicle.tell(m,treated?
        'Mira treated her first patient with fruit from the orchard.':
        'Mira prepared two batches of orchard medicine for the town.',
        treated?'米拉用果园的药照料了第一位伤员。':'米拉为镇上调制了两批果药。',{chapter:'training',town:t.id})
    }
  }
  private sponsor(t:FrontierTown){
    const v=this.j.heart,local=v.homes.filter(h=>h.town===t.id)
    return local.length===1&&local[0].kind==='wolfRider'&&canSponsor(local[0],this.now)&&
      !v.travelers.some(a=>a.to===t.id&&a.kind!=='glass')&&
      !v.court.remains.some(a=>a.town===t.id&&a.kind==='healer')
  }
  private opening(t:FrontierTown){
    if(t.owner!==0||!t.population||t.orcs||this.j.unliving.occupied(t)||
      this.b.navigation.separated(this.view,t,0))return
    if(this.j.heart.homes.some(h=>h.town===t.id&&h.kind==='healer'))return 'garden'
    if(this.sponsor(t))return 'lodge'
  }
  private seek(home:FrontierTown){
    const m=this.view
    const towns=this.b.frontier!.towns.filter(t=>t!==home&&t.owner===0&&!t.danger)
      .sort((a,b)=>dist2(m,a)-dist2(m,b))
    const next=towns.find(t=>this.opening(t)==='garden')??towns.find(t=>this.opening(t)==='lodge')
    if(!next)return
    this.destination=next
    delete this.station
    if(!this.departed){
      this.departed=true
      this.j.chronicle.tell(home,'Both schools are full. Mira packed her medicines and set out to find a posting.',
        '镇上两所学堂都已满员。米拉带上药物，出发去别处行医。')
    }
  }
  advance(){
    const m=this.view,j=this.j,v=j.heart
    if(m.arrived===undefined)return
    delete m.moving
    // A local appointment takes this same apprentice off the list of
    // potential travelers. She can never be on two postings at once.
    const local=j.memory
    if(local?.apprentice===m.name && local.lodge && local.town===m.town){
      const t=this.b.frontier!.towns[m.town]
      if(!j.opening!.construction.held(t)){m.stage='away';return}
      m.stage=local.successor?'medic':'apprentice'
      if(local.successor)m.trained??=this.now
      this.walk({x:local.lodge.x-48,y:local.lodge.y+36})
      return
    }
    // After founding, the same artisan can flee on a real wagon, walk on
    // from a wreck or become a second teacher at an existing garden.
    if(m.active!==undefined){
      const rider=v.travelers.find(a=>a.name===m.name)
      if(rider){
        Object.assign(m,position(rider),{stage:'away',town:rider.to})
        return
      }
      const newHome=v.homes.find(h=>h.kind==='healer'&&(h.name===m.name||h.student===m.name))
      if(newHome)m.town=newHome.town
    }
    const home=this.b.frontier!.towns[m.town]
    // An occupation or another teacher can close an invitation. A
    // passing skirmish only makes her wait until the way is clear.
    if(this.destination&&this.destination!==home&&!this.opening(this.destination)){
      this.destination=home
      delete this.station
      this.seek(home)
    }
    if(this.destination===home){
      if(!this.walk(this.bench!))return
      delete this.destination
    }
    if(this.destination?.danger)return
    const t=this.destination??home
    if(t.orcs||!t.population||j.unliving.occupied(t)){
      m.stage='away'
      return
    }
    if(m.active===undefined)m.stage='apprentice'
    if(m.trained===undefined&&this.walk(this.bench!)&&this.now%30===0)this.practice(t)
    const team=v.gardens.teams.find(a=>a.town===t.id)
    if(m.trained!==undefined&&team){
      if(m.active===undefined){
        const founder=v.homes.find(h=>h.town===t.id&&h.kind==='healer')!
        if(!this.walk(dist2(team,founder)<180**2?team:founder)||dist2(m,team)>48**2)return
        m.town=t.id
        delete this.destination
        m.active=this.now
        v.gardens.gardens.find(a=>a.town===m.town)!.doses+=this.doses
        this.doses=0
        const opened=founder.name===m.name
        const en=opened?'Mira opened a garden beside the wolf lodge.':`Mira joined ${founder.name} as the garden’s field medic.`
        const zh=opened?'米拉在狼舍旁开了医圃。':`米拉加入了 ${founder.name} 的医圃，成为随队医师。`
        j.chronicle.tell(founder,
          t!==home?'With no room back home, '+en:en+(opened?' Her first medicines came from this orchard.':''),
          t!==home?'家乡的小镇没有空位，她带着药物徒步来到这里。'+zh:zh+(opened?'她的第一批药就来自这里的果园。':''),
          {chapter:'medic',town:t.id,brief:opened?['She opened a garden by the lodge','她在狼舍旁开了医圃']:
              ['She joined '+founder.name+'’s garden','她加入了 '+founder.name+' 的医圃']})
      }
      Object.assign(m,position(team),{stage:'medic'})
      return
    }
    if(m.active!==undefined){m.stage='away';return}
    if(m.trained===undefined)return
    // Between lessons and a permanent posting, the apprentice runs a
    // small dispensary. Only a patient can use up her prepared remedies.
    if(!this.destination&&this.now%300===0&&m.trained!==this.now)this.tend(t)
    if(m.rescued===undefined||!j.founded||t.owner!==0||t.danger)return
    if(!this.sponsor(t)){
      if(!this.destination&&this.now%60===0&&v.homes.filter(h=>h.town===t.id).length>=2)this.seek(t)
      return
    }
    this.station??=outskirts(t,'healer',this.b,v.homes).door
    if(this.walk(this.station))
      j.civilization.build(t,'healer',false,1,{...position(m),name:m.name,kind:'healer',from:m.from,to:t.id,at:this.now},this.station)
  }
}
