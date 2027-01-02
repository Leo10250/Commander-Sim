import {Sprite,Texture} from 'pixi.js'
import {BANK} from '../game/atlas'
import {wagonPosition} from '../game/frontier'
import {MID,TILT,dist2,type Frame,type Vec} from '../game/model'
import {visibility} from '../game/vision'
import {teacher,nearArrows} from '../game/winterglass'
import {say} from '../i18n'
import {canvas,rect,oval,stamp,type Brush} from './art'
import {person} from './frontierPeople'
import {npc,townLivery} from './npcArt'
import {strideHeading} from './frontierMotion'
import {townName} from './frontierText'
import {buildingTrim,townTrim,type BuildingTrim} from './townFlags'
import {chronicleGround} from './chronicleArt'
import {heartGround} from './heartArt'
import {rushGround,rushPaint,rushHint} from './goldrushArt'
import {richesPaint,richesHint} from './richesArt'
import {princesPaint,princesHint} from './princesArt'
import {goodName,goodColor} from './wealthNames'
import {wagonBanner} from './playerColors'
import {companyPaint} from './companyArt'

const ink='#201831',night='#252952',sun='#ffbd37',snow='#fffdd9',sky='#67faff',aqua='#138ddb',coral='#ff6c51'
const {sin,cos,PI}=Math
const tower=(p:Vec)=>({x:p.x-286,y:p.y+180})
const sunGate=()=>say('Sun Gate','太阳之门')
export function wealthHint(f:Frame):string[]|undefined{
  const h=f.heroes[0],b=f.basin!,j=b.journey!,v=j.wealth
  if(!v||!h.hp||h.back||h.slot!==-1||j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined)return
  const {towns,wagons}=b.frontier!,q=v.frost,c=v.crown
  const key=j.opening?'F':say('Enter','回车')
  const last=q.salvo
  if(last&&f.tick-last.at<178&&dist2(last,h)<570**2)
    return [goodName('quiver'),last.enemy?say('They used your arrows!','敌人射出了你运送的冰箭！'):say('The archers unleash winter','霜箭齐发')]
  if(q.ice&&dist2(h,{x:MID.x,y:q.ice.y})<600**2)
    return [say('Ice road','冰河通道')+' · '+Math.ceil((q.ice.until-f.tick)/60)+'s',q.ice.saved?
      say('Guide the families across','护送难民过河'):say('Your army can cross','军队现在可以过河')]
  const cart=nearArrows(h,wagons,j.road?.log)
  if(cart&&!q.ice){
    const south=j.road!.log!>h.y
    return [goodName('quiver')+' → '+townName(towns[cart.to]),
      key+(south?say('   Spend arrows to freeze river ↓','   消耗冰箭冻结下游 ↓'):say('   Spend arrows to freeze river ↑','   消耗冰箭冻结上游 ↑'))]
  }
  const blue=wagons.find(w=>w.blue&&dist2(h,w)<535**2)
  if(blue&&blue.load)return [townName(towns[blue.to])+' · '+goodName('quiver'),say('Guard the quiver wagon','守护运箭的马车')]
  if(q.convoy?.stolen&&(blue||dist2(h,q.convoy)<580**2))return [say('Winterglass stolen','冰箭被劫'),say('Hunt the thief · P → W','追上劫匪 · P → W')]
  const lamp=c.event
  if(lamp&&f.tick-lamp.at<165&&(lamp.kind==='failed'||lamp.kind==='return'))
    return [townName(towns[lamp.town]),lamp.kind==='return'?say('Expedition delivered its cargo','采购队已送达货物'):say('Expedition failed · P → W','采购失败 · P → W')]
  const action=rushHint(f)??princesHint(f)
  if(action)return action
  const t=teacher(h,towns)
  if(t&&j.relic?.bow.holder==='you'&&v.stores[t.id].teacher===undefined)
    return [townName(t)+' · '+say('Master fletcher','制箭师'),key+say('   Teach Winterglass · Keep bow','   传授冰箭技艺 · 保留弓')]
  if(c.gate&&dist2(towns[c.gate.town],h)<470**2){
    if(c.gate.lit===undefined)return [sunGate(),say('P → W   Check missing imports','P → W   查看缺少的货物')]
    if(f.tick-c.gate.lit<230)return [sunGate(),say('The first light falls on the invaders','曙光照向入侵者')]
  }
  if(v.trial==='empire'&&!c.gate)return [sunGate(),say('P → W   Commission the Sun Gate','P → W   下令建造太阳之门')]
  const find=richesHint(f)
  if(find?.length)return [find[0],find[1]??say('Follow the blue arrow','跟随蓝色箭头')]
  const w=wagons.find(w=>w.cargo&&w.load&&dist2(h,w)<103**2)
  if(w)return [goodName(w.cargo!)+' → '+townName(towns[w.to]),w.returning?say('Border closed · Returning home','封锁 · 正在返程'):say('P → W   Inspect trade','P → W   查看商路')]
}
function star(g:Brush,x:number,y:number,r:number,c:string){
  rect(g,c,x-1,y-r,3,2*r+1);rect(g,c,x-r,y-1,2*r+1,3)
  rect(g,snow,x-1,y-1,3,3)
}
function ice(g:Brush,y:number,t:number,quiet:boolean,life:number){
  const open=quiet?1:Math.min(1,t/38),s=Math.ceil((BANK+24)/8)
  g.save()
  g.translate(MID.x,Math.round(y*TILT))
  for(let i=-s;i<=s;i++){
    const x=i*8,h=Math.round((50+sin(i*33)*4)*open)
    if(!h)continue
    rect(g,'#2a78bd',x,-h,8,2*h+7)
    rect(g,'#7cddfc',x,-h,8,2*h)
    rect(g,'#caffff',x,-h,8,7)
    rect(g,life>200?snow:coral,x,h-5,8,5)
    for(let j=0;j<4;j++){
      const a=sin(i*109+j*77)
      rect(g,'#c7ffff',x,Math.floor(a*h*.8),8,3)
    }
    if(!quiet&&i%3===0)star(g,x,cos(t*.016+i)*h,3+sin(t*.11+i)*3,sky)
  }
  for(const d of [-1,1])for(let i=0;i<6;i++){
    const x=(i-3)*23,y=d*43-3
    rect(g,'#358ed4',x,y,17,4);rect(g,'#e8ffff',x+3,y,12,2)
    if(!quiet)rect(g,snow,x,y-((t+i*23)%48),3,3)
  }
  g.restore()
}
function spire(g:Brush,x:number,y:number,lit:boolean,t:number,trim:BuildingTrim){
  g.save();g.translate(Math.round(x),Math.round(y*TILT))
  const color=lit?sun:'#807078'
  oval(g,'#18122b70',0,0,84,22)
  for(const d of [-1,1]){
    g.save();g.scale(d,1)
    for(let i=0;i<7;i++){
      const xx=23+i*6,yy=-58-i*9
      rect(g,ink,xx,yy,13,60+i*9)
      rect(g,i%2?night:'#3f425e',xx+3,yy+3,7,51+i*9)
      rect(g,color,xx+3,yy+5,4,23)
      rect(g,'#bc662e',xx+2,-12,10,7)
    }
    for(let i=0;i<5;i++){
      rect(g,ink,i*6,-92+i*4,14,19)
      rect(g,color,i*6,-89+i*4,12,5)
    }
    rect(g,ink,58,-134,5,40);rect(g,snow,60,-136,2,9)
    for(let i=0;i<9;i++){
      const dy=sin(t*.05-i*.8)*3
      rect(g,trim.base,63+i*3,-129+dy,3,18-i)
      rect(g,trim.light,63+i*3,-117+dy-i*.5,3,3)
    }
    g.restore()
  }
  const cy=-111+(lit?4*sin(t*.05):12)
  if(lit)for(let i=0;i<16;i++){
    const a=i*PI/8+t*.009
    for(let k=19;k<(i%2?30:40);k+=3)rect(g,k<25?snow:color,k*cos(a),cy+k*sin(a),3,3)
  }
  oval(g,ink,0,cy,24,24);oval(g,color,0,cy,21,21);oval(g,lit?'#f3742e':night,0,cy,16,16)
  if(lit){
    oval(g,snow,0,cy,10,10)
    star(g,0,cy,17,snow)
    for(let i=0;i<15;i++)rect(g,sun,sin(i*8+t*.01)*69,-(t*.4+i*19)%140,3,4)
  }
  g.restore()
}
function apprentice(g:Brush,t:Vec,time:number,learned:boolean,trim:BuildingTrim){
  g.save()
  g.translate(Math.round(t.x-92),Math.round(t.y*TILT+79))
  g.scale(3,3)
  const p={k:ink,y:sun,w:snow,b:trim.dark,s:'#94442f',a:trim.base,h:trim.light,f:learned?'#a2ffdf':coral}
  stamp(g,['......kkk......','.....khfhfk....','...kkwawawkk...','..kbbbbbbbbbk..','.kaawaawaawaak.',
    'kkkkkkkkkkkkkkk','.ksk........ksk','.ksk..kkk...ksk','.ksk.kwwwk..ksk','.ksk.kwfk.k.ksk',
    '.ksk.kwawk..ksk','.ksk..kkk...ksk','.kskkkkkkkkkksk','.kyssssssssssyk','.kkkkkkkkkkkkkk'], -8,-15,p)
  g.translate(-7,2)
  // The stall's three-pixel timbers shouldn't magnify the apprentice.
  g.scale(1/3,1/3)
  person(g,'porter',learned?'greet':'idle',Math.floor(time/9)&7)
  g.restore()
}
export class WealthGround extends Sprite {
  private paper?:Brush
  private painted?:{ox:number;oy:number;scale:number;tick:number;quiet:boolean;round:number}
  update(f:Frame,ox:number,oy:number,z:number,width:number,height:number,time:number,quiet:boolean){
    const v=f.basin?.journey?.wealth
    this.visible=!!v
    if(!v){
      this.painted=undefined
      return
    }
    // Draw people at the same resolution as the army. Shrinking this layer
    // to 1280px erased faces and narrow legs on wider screens.
    // A guest gets about 15 new views per second. Between them, slide the
    // existing ground art with the camera. The extra border covers a pan.
    const pad=f.partner?32:0
    const w=Math.ceil(width)+pad*2,h=Math.ceil(height)+pad*2
    if(!this.paper||this.paper.canvas.width!==w||this.paper.canvas.height!==h){
      if(this.paper)this.texture.destroy(true)
      this.painted=undefined
      this.paper=canvas(w,h)
      this.texture=Texture.from(this.paper.canvas)
      this.texture.source.scaleMode='nearest'
    }
    const old=this.painted
    if(pad && old && old.tick===f.tick && old.round===f.round && old.quiet===quiet &&
        old.scale===z && Math.abs(ox-old.ox)<=pad && Math.abs(oy-old.oy)<=pad){
      this.position.set(ox-old.ox-pad,oy-old.oy-pad)
      return
    }
    this.painted=pad?{ox,oy,scale:z,tick:f.tick,quiet,round:f.round}:undefined
    this.position.set(-pad,-pad)
    ox+=pad
    oy+=pad
    const onScreen=(p:Vec)=>{
      const x=ox+p.x*z,y=oy+p.y*TILT*z, margin=220*z
      return x>=-margin && x<=w+margin && y>=-margin && y<=h+margin
    }
    const g=this.paper,t=quiet?0:time,towns=f.basin!.frontier!.towns
    g.clearRect(0,0,w,h)
    g.save()
    g.setTransform(z,0,0,z,ox,oy)
    if(f.basin!.journey!.history)chronicleGround(g,f,time,quiet)
    if(f.basin!.journey!.heart)heartGround(g,f,time,quiet,onScreen)
    const q=v.frost.ice
    if(q)ice(g,q.y,f.tick-q.at,quiet,q.until-f.tick)
    richesPaint(g,f,time,quiet)
    rushGround(g,f,time,quiet)
    princesPaint(g,f,time,quiet,onScreen)
    for(const a of v.stores){
      const town=towns[a.town]
      if((town.culture!=='orchard'&&a.teacher===undefined)||!onScreen(town))continue
      const sight=visibility(f,0,town)
      if(sight)apprentice(g,town,t,a.teacher!==undefined,sight===2?townTrim(town,f.basin!.journey):buildingTrim(-1))
    }
    const c=v.crown
    const sight=c.gate&&onScreen(tower(towns[c.gate.town]))&&visibility(f,0,towns[c.gate.town])
    if(c.gate&&sight){
      const a=towns[c.gate.town],p=tower(a)
      const trim=sight===2?townTrim(a,f.basin!.journey):buildingTrim(-1)
      const lit=c.gate.lit,age=lit===undefined?0:f.tick-lit
      if(lit!==undefined&&!quiet&&age<64){
        g.save()
        g.beginPath()
        g.rect(p.x-100,p.y*TILT-170*age/64,200,180*age/64+28)
        g.clip()
        spire(g,p.x,p.y,true,t,trim)
        g.restore()
        for(let i=0;i<13;i++)star(g,p.x+73*sin(i*5+age*.05),p.y*TILT-age*2.8+12*cos(i*7+age*.2),6,sun)
      }else spire(g,p.x,p.y,lit!==undefined&&a.owner===0,t,trim)
    }
    for(const rider of [c.patrol,c.expedition]){
      if(!rider||!onScreen(rider)||visibility(f,0,rider)!==2)continue
      const patrol=rider===c.patrol
      const moving=strideHeading(rider)!==undefined
      const aim=rider.shot&&f.tick-rider.shot.at<18?rider.shot:undefined
      const dir=aim?Math.atan2(aim.y-rider.y,aim.x-rider.x):rider.dir
      npc(g,patrol?'horseBow':'cavalry',{x:rider.x,y:rider.y*TILT,dir,moving,quiet,time:t,seed:rider.town,
        palette:townLivery(f,rider.town),pose:!quiet&&aim?(f.tick-aim.at<7?'cut':'follow'):undefined})
      if(!patrol&&c.expedition?.load){
        const x=rider.x+(cos(dir)<0?13:-13),y=rider.y*TILT-20
        rect(g,ink,x-6,y-1,13,10)
        rect(g,goodColor(c.expedition.good),x-5,y,11,8)
        rect(g,sun,x-1,y,3,8)
        rect(g,snow,x,y,1,3)
      }
    }
    g.restore()
    this.texture.source.update()
  }
}

// Draw trajectories above moving units. The final impacts are the world
// positions recorded at release, even if the victim has since fallen.
function flight(g:Brush,from:Vec,targets:Vec[],age:number,sunlight:boolean,color:string,quiet:boolean){
  if(age<0||age>90)return
  g.save()
  const x=from.x,y=from.y*TILT-(sunlight?112:38)
  for(const [i,p] of targets.entries()){
    const u=quiet?1.1:(age-i*.95)/23
    if(u<0||u>2.6)continue
    const x1=p.x,y1=p.y*TILT-8
    if(sunlight){
      if(u<1.2){
        g.globalAlpha=Math.max(.12,1-u*.8)
        for(const d of [10,3]){
          g.beginPath()
          g.lineWidth=d
          g.strokeStyle=d===10?'#fa792b':snow
          g.moveTo(x,y);g.lineTo(x1,y1);g.stroke()
        }
      }
    }else if(!quiet)for(let n=0;n<3;n++){
      for(let a=0;a<18;a++){
        const k=u-a*.018
        if(k<0||k>1)continue
        const dx=x+(x1-x)*k+13*(n-1),dy=y+(y1-y)*k-(68+n*22)*sin(k*PI)
        const r=a<4?6:3
        rect(g,a<3?snow:color,dx,dy,r,r)
      }
    }
    if(u<1)continue
    g.globalAlpha=Math.max(0,(2.6-u)*.68)
    for(let k=-3;k<4;k++){
      const r=Math.abs(k),dx=x1+k*(5+(u-1)*6),dy=y1+r*2
      const height=(sunlight?24:46)-r*5
      rect(g,color,dx,dy-height,7,height)
      rect(g,snow,dx+1,dy-height-5,3,height*.7)
    }
    star(g,x1,y1-26,12,color)
    g.globalAlpha=1
  }
  g.restore()
}
export function wealthPaint(g:Brush,f:Frame,time:number,quiet:boolean){
  const b=f.basin!,v=b.journey!.wealth!,{towns,wagons}=b.frontier!,t=quiet?0:time
  rushPaint(g,f,time,quiet)
  const c=v.crown,z=c.gate,view=v.frost
  if(z&&z.fire&&visibility(f,0,towns[z.town])===2){
    const a=towns[z.town]
    flight(g,tower(a),z.fire.targets,f.tick-z.fire.at,true,sun,quiet)
  }
  if(c.patrol?.shot&&visibility(f,0,c.patrol)===2)
    flight(g,c.patrol,[c.patrol.shot],f.tick-c.patrol.shot.at,false,sun,quiet)
  if(view.salvo&&visibility(f,0,view.salvo)===2)
    flight(g,view.salvo,view.salvo.targets,f.tick-view.salvo.at,false,view.salvo.enemy?coral:sky,quiet)
  const lesson=view.lesson
  if(lesson&&f.tick-lesson.at<152&&!quiet){
    const u=(f.tick-lesson.at)/152,a=towns[lesson.town]
    g.save();g.globalAlpha=Math.min(1,4*(1-u))
    for(let i=0;i<24;i++){
      const dir=i*PI/12+u*3
      star(g,a.x+cos(dir)*u*192,a.y*TILT+sin(dir)*u*125-116*sin(u*PI),6,sky)
    }
    g.restore()
  }
  // A delivery leaves its colour over the storehouse. Teaching and
  // crafting throw the sparks back out into the street.
  for(const q of v.stores){
    const a=towns[q.town]
    if(visibility(f,0,a)!==2)continue
    const making=(q.crafted??-1)>=(q.last?.at??0)
    const item=making?q.craft:q.last?.good
    const at=making?q.crafted:q.last?.at
    if(!item||at===undefined||f.tick-at>=80)continue
    const u=(f.tick-at)/80,r=quiet?28:making?15+80*u:10+80*(1-u)
    g.save()
    g.globalAlpha=Math.min(1,(1-u)*3)
    for(let i=0;i<9;i++){
      const angle=i*PI*2/9
      const x=a.x+cos(angle)*r,y=a.y*TILT+sin(angle)*r*.58-41-(quiet?0:50*sin(u*PI))
      rect(g,ink,x-5,y-4,10,9)
      rect(g,goodColor(item),x-3,y-2,6,5)
      if(i%2)star(g,x,y-7,3,goodColor(item))
    }
    g.restore()
  }
  for(const w of wagons){
    if(!w.cargo)continue
    const thief=b.journey!.road?.watch?.thief
    const at=w.load?wagonPosition(w,towns[w.to],f.tick):w.blue?b.creatures.find(m=>m.id===thief&&m.hp):undefined
    if(!at||visibility(f,0,at)!==2)continue
    const owner=w.load?wagonBanner(f,w):undefined
    const x=at.x,y=at.y*TILT-(w.blue?48:36),color=w.load?goodColor(w.cargo):coral
    if(w.blue){
      if(w.load){
        const dye=companyPaint(owner??'neutral')
        g.save()
        g.translate(Math.round(x),Math.round(y+32))
        const face=Math.cos(w.dir)
        g.scale(Math.abs(face)<.5?1.6:face<0?-2.1:2.1,2)
        stamp(g,[
          '....kkkkkkkkkk.....','..kkwwwwwwwwwwkk...','.kwabbabbbbbabawk..',
          '.kabwwabwwwwawwbk..','kyyyyyyyyyyyyyyyyk.',
          'kaabbbbaaabbbbaabk.','kaabbbawwwabbbaabk.','kbbbbbbawabbbbbbbk.',
          'kyyyyyyyyyyyyyyyyk.','kkkkkkkkkkkkkkkkkk.',
        ],-10,-9,{a:dye.light,w:snow,k:ink,y:sun,b:dye.base})
        g.restore()
      }
      g.save();g.translate(Math.round(x),Math.round(y+sin(t*.09)*4-(owner===undefined?0:14)));g.scale(2,2)
      stamp(g,['......w......','..w..waw..w..','.waw.waw.waw.','..a...a...a..','..w..kwk..w..','..kw.kwk.wk..','...wk.w.kw...','...kyyyyyk...','...kbbaabk...','....kbabk....','....kyyyk....','.....kkk.....'],-6,-12,{a:color,w:snow,k:ink,y:sun,b:aqua})
      for(let i=0;i<4;i++)star(g,cos(i*2+t*.04)*13,-((t*.31+i*6)%23),2,color)
      g.restore()
    }else if(owner!==undefined){
      // Put the identifying cargo on the bed, below the owner's stripes.
      const face=cos(w.dir),endOn=Math.abs(face)<.52
      const cx=x+(endOn?-7:face<0?10:-10),cy=at.y*TILT-26,r=endOn?7:10
      rect(g,ink,cx-r,cy-5,r*2+1,13);rect(g,color,cx-r+2,cy-3,r*2-3,9)
      rect(g,night,cx-4,cy-3,2,9);rect(g,night,cx+4,cy-3,2,9);rect(g,snow,cx-2,cy-1,4,4)
    }else{
      rect(g,ink,x-10,y-5,21,13);rect(g,color,x-8,y-3,17,9)
      rect(g,night,x-4,y-3,2,9);rect(g,night,x+4,y-3,2,9);rect(g,snow,x-2,y-1,4,4)
    }
  }
}
