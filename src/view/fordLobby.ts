import { clock, type Frame, type Side } from '../game/model'
import { FORD_ARMY, FORD_GENERAL, FORD_HOLD, FORD_RESERVE, FORD_TIME } from '../game/fordRules'
import { say, t } from '../i18n'
import { canvas, colors, darks, lights, oval, random, rect } from './art'
import { sprite, type Figure } from './basinArt'
import { icon } from './icons'
import './fordLobby.css'

// A small panorama drawn with the actual battlefield sprites. After a win
// the surviving company raises its colors in the middle of the bridge.
const paintings=new Map<Frame['outcome'],string>()
function crossing(outcome:Frame['outcome']){
  const saved=paintings.get(outcome)
  if(saved)return saved
  const w=448, mid=w/2, g=canvas(w,122), rand=random(703)
  const ink='#141834', honey='#ffd37c', sun='#fffac3'
  const sky=g.createLinearGradient(0,0,0,69)
  sky.addColorStop(0,'#534784')
  sky.addColorStop(.39,'#e37577')
  sky.addColorStop(.68,'#ffb45e')
  sky.addColorStop(1,'#ffdc8c')
  g.fillStyle=sky;g.fillRect(0,0,w,75)
  for(const r of [48,35,25,18])oval(g,r===18?sun:'#ffdd742d',mid,39,r,r)
  for(let i=0;i<54;i++)rect(g,'#ffeca948',w*rand(),5+rand()*44,35*rand()+6,1+rand()*2)
  for(let layer=0;layer<3;layer++){
    for(let x=0;x<w;x++){
      const foothill=Math.min(1,Math.abs(mid-x)/148)
      const y=57+layer*6-foothill*(16+16*Math.cos(x/15+layer*2)+5*Math.sin(x/6))-rand()*3
      rect(g,['#c5666d','#824269','#402e58'][layer],x,y,1,78-y)
    }
  }
  rect(g,'#38619a',0,74,w,48)
  for(let i=0;i<400;i++){
    const x=mid+rand()*178-89, y=74+rand()*48
    rect(g,Math.abs(x-mid)<rand()*30?i%2?honey:sun:i%2?'#568bbb':'#2f4881',x,y,2+rand()*13,1)
  }
  // Dressed stone arch, each course catching the sunset.
  for(let x=-130;x<=130;x++){
    const deck=84+Math.round(x*x/1300), arch=119-Math.sqrt(Math.max(0,48**2-x*x))*.54
    rect(g,ink,mid+x,deck,1,Math.ceil(arch-deck)+4)
    rect(g,'#4a415d',mid+x,deck,1,Math.ceil(arch-deck))
    rect(g,'#8d6b71',mid+x,deck,1,6)
    rect(g,honey,mid+x,deck,1,2)
    if(x%11===0)rect(g,'#57415a',mid+x,deck+2,1,4)
  }
  for(const side of [0,1] as const){
    g.save()
    if(side){g.translate(w,0);g.scale(-1,1)}
    // Cypress and crenellations on the two banks.
    for(let i=0;i<30;i++){
      const x=rand()*172, h=15+rand()*41
      rect(g,'#231f43',x,71-h,2,h)
      for(let j=0;j<6;j++)rect(g,'#231f43',x-j,71-h+j*3,j*2+2,h*.36)
    }
    for(const x of [16,47,98,128]){
      const y=x===47?18:29
      rect(g,ink,x,y,17,58)
      for(let j=0;j<3;j++)rect(g,ink,x+j*7-1,y-4,5,5)
      rect(g,honey,x+8,y+7,2,5)
    }
    for(let i=0;i<62;i++){
      const x=rand()*163
      oval(g,ink,x,91+i*.57,12+rand()*30,9)
      oval(g,'#35455a',x,88+i*.57,12+rand()*14,4)
    }
    const standard=(x:number,y:number)=>{
      rect(g,ink,x-1,y,3,66)
      rect(g,honey,x,y,1,66)
      for(let i=0;i<26;i++){
        const top=y+4+Math.round(2*Math.sin(i/5))
        const height=i>19?14:17
        rect(g,ink,x-i,top-1,1,height+2)
        rect(g,i>=14?darks[side]:colors[side],x-i,top,1,height)
        rect(g,lights[side],x-i,top,1,2)
      }
      for(let i=-4;i<=4;i++)rect(g,sun,x-9+i,y+10+Math.abs(i),1,9-2*Math.abs(i))
      oval(g,ink,x,y,3,3)
      oval(g,honey,x,y,2,2)
    }
    const troop=(id:Figure,x:number,y:number)=>{
      g.save()
      g.translate(x,y)
      sprite(g,id,side,'stride',false,false,2)
      g.restore()
    }
    for(const x of [33,83,136])standard(x,10+Math.round(rand()*9))
    const winning=outcome===side, beaten=outcome===1-side
    const edge=beaten?90:winning?203:147
    for(let x=4;x<edge;x+=26)troop('cavalry',x,75)
    for(let x=12;x<edge;x+=18)troop('pike',x,87)
    for(let x=7;x<edge;x+=19)troop('shield',x,99)
    if(!beaten){
      const h=canvas(64,64), weapon=side?'spear':'greatsword'
      h.translate(32,48)
      sprite(h,weapon,side,'idle',true,false,2,{
        plan:{weapon,armor:'plate',specialty:side?'guardian':'warlord'},era:2,mastery:3,phase:0,primary:null,path:null,
      })
      g.drawImage(h.canvas,(winning?193:173)-48,15,96,96)
    }
    if(winning)standard(mid,21)
    g.restore()
  }
  const url=g.canvas.toDataURL()
  paintings.set(outcome,url)
  return url
}

function panel(title:string,body:string,f?:Frame){
  const v=f?.basin!.ford!
  const strength=(s:Side)=>v?(Math.floor(v.score[s]*100)/100)+say('s','秒'):FORD_ARMY
  return `<section class="panel ford-brief ui-sheet" aria-labelledby="panel-heading" role="dialog" aria-modal="true">
    <header class="head"><h2 id="panel-heading">${title}</h2>
      <button type="button" class="utility ui-button" data-act="home" aria-label="${t('home')}">${icon('x')}</button>
    </header>
    <img class="ford-panorama" alt="" draggable="false" src="${crossing(f?.outcome??null)}">
    <div class="ford-match">
      <div><span>${say('Your army','我军')}</span><b>${strength(0)}</b></div>
      ${icon('solo')}
      <div><span>${say('Marshal Voss','沃斯元帅')}</span><b>${strength(1)}</b></div>
    </div>
    <div class="ford-orders">${body}</div>
  </section>`
}

const keys=(rows:string[][])=>'<div>'+rows.map(([key,label])=>`<span><kbd class="ui-key">${key}</kbd>${label}</span>`).join('')+'</div>'

export function fordLobby(){
  return panel(say('The Battle of Kingsford','王渡桥之战'),`
    <h3>${say('Outnumber the enemy at the bridge for '+FORD_HOLD+' seconds in total.','在桥头占据人数优势累计 '+FORD_HOLD+' 秒即可获胜。')}</h3>
    <p>${say('Each commander counts as '+FORD_GENERAL+' soldiers. Each town will send '+FORD_RESERVE+' reinforcements.',
        '每位统帅抵 '+FORD_GENERAL+' 名士兵。双方城镇将各派出 '+FORD_RESERVE+' 名援军。')}</p>
    <div class="ford-bindings">
      ${keys([['WASD',say('Move','移动')],['J',t('attack')],['K',say('Guard','防守')],['Space',say('Dodge','闪避')],['R',say('Horn','号角')]])}
      ${keys([['1',t('follow')],['2',t('hold')],['3',say('Charge the bridge','冲上桥面')],['Tab',say('Command','指挥')]])}
    </div>
    <button type="button" data-act="start" class="btn gold ui-button primary"><span>${t('start')}</span>${icon('charge')}</button>
  `)
}

export function fordResult(f:Frame){
  const v=f.basin!.ford!,hero=f.heroes[0]
  const title=f.outcome==='draw'?say('Stalemate at Kingsford','王渡桥僵局'):
    f.outcome===0?say('Victory at Kingsford','王渡桥大捷'):say('Defeat at Kingsford','王渡桥失守')
  const cause=v.cause==='rout'?(f.outcome==='draw'?say('Both armies fell.','两军全军覆没。'):
    f.outcome===0?say('You routed the enemy army.','你击溃了敌军。'):say('Your army was routed.','我军已溃败。')):
    v.cause==='time'?say('Time held at the '+clock(FORD_TIME)+' limit','战斗 '+clock(FORD_TIME)+' 后的控桥时间'):
    f.outcome===0?say('You held the bridge for '+FORD_HOLD+' seconds.','我方已守桥 '+FORD_HOLD+' 秒。'):
      say('Voss held the bridge for '+FORD_HOLD+' seconds.','沃斯已守桥 '+FORD_HOLD+' 秒。')
  const stat=(label:string,value:string|number)=>`<div><b>${value}</b><span>${label}</span></div>`
  return panel(title,`
    <h3>${cause}</h3>
    <p>${say('Your losses','我军阵亡')} ${v.losses[0]}　·　${say('Enemy losses','敌军阵亡')} ${v.losses[1]}</p>
    <div class="ford-record">
      ${stat(t('time'),clock(f.tick/60))}
      ${stat(say('Time in the circle','亲自守桥'),v.inside[0]+say('s','秒'))}
      ${stat(t('kills'),hero.kills)}
    </div>
    <div class="ford-replay">
      <button type="button" data-act="again" class="btn gold"><span>${t('againSolo')}</span></button>
      <button type="button" data-act="change" class="btn"><span>${say('Battle briefing','战前简报')}</span></button>
    </div>`,f)
}
