import { TILT, clamp, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { oval, rect, stamp, type Brush } from './art'

// The twin lanterns and green cross belong to the passengers. The roof
// keeps the colours of the town that they fled, even after a conquest.
const house=[
  '       i         ',
  '      igi    ii  ',
  '     igwgi  iggi ',
  '    igrrrgi iddi ',
  '   igttrrrgiddi  ',
  '  igttttrrrrgi   ',
  ' igttrrrrrrrrgi  ',
  'igrrrrrrrrrrrrgi ',
  'iiddiiiddiiiddii ',
  ' idgwgdmmmdgwgi  ',
  ' idgggmwwwmgggi  ',
  ' iddtdmw+wmdddi  ',
  ' idstdm+++mdsdi  ',
  ' idgtdmw+wmdgdi  ',
  ' idwtdmwwwmdwdi  ',
  ' idgdiiidiiidgi  ',
  ' iiddigg giddi i ',
  '   iiiigggiiii   '
]
const ink='#171830'
export function refugePaint(g:Brush,f:Frame,quiet:boolean){
  const b=f.basin!,towns=b.frontier?.towns
  if(!towns)return
  for(const p of b.journey!.walking!.refuges){
    const t=towns[p.town]
    if(visibility(f,0,t)!==2)continue
    const x=t.x+91,y=t.y*TILT+78
    const age=quiet?1:clamp((f.tick-p.at)/49,0,1)
    const [r,trim]={orc:['#85ac36','#d1f961'],raider:['#b23341','#ff7553'],
      forge:['#4766af','#82cafa'],orchard:['#148677','#6dffbd']}[towns[p.from].culture]
    const dim=t.orcs||t.owner===1||t.danger||b.journey!.afterlife?.bells.some(b=>b.town===t.id&&b.state==='black')
    const gold=dim?'#886046':'#ffc14b'
    g.save()
    g.translate(Math.round(x),Math.round(y))
    oval(g,'#21142b77',0,0,32,10)
    g.scale(3,3*age)
    stamp(g,house,-8,-17,{i:ink,g:gold,w:dim?'#966c6a':'#fff5c3',t:trim,r,d:'#763d36',s:'#d15d39',m:'#1e4041','+':'#43f7af'})
    if(!dim)for(let j=0;j<3;j++){
      const a=((quiet?0:f.tick/110)+j/3)%1
      oval(g,'#fefde074',5+Math.sin(a*4)*2,-16-a*9,1+a,1+a)
    }
    g.restore()
    if(p.target && p.aid!==undefined && f.tick-p.aid<66){
      const a=clamp((f.tick-p.aid)/45,0,1)
      for(let i=0;i<3;i++){
        const u=quiet?1:clamp(a*1.45-i*.19,0,1)
        const tx=x+(p.target.x-x)*u,ty=y+(p.target.y*TILT-y)*u-24-51*Math.sin(Math.PI*u)
        rect(g,'#51ffd6',tx-6,ty-2,12,4);rect(g,'#51ffd6',tx-2,ty-6,4,12)
        rect(g,'#fffcdb',tx-1,ty-1,2,2)
      }
    }
  }
}
