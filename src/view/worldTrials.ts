import {campaignStarts,campaignTrial,startsPass,startsRival,startsTown,worldStarts,type WorldTrial} from '../game/worldTrial'
import {say} from '../i18n'
import {canvas,oval,random,rect,stamp} from './art'
import {sprite} from './basinArt'
import {allyTell} from './allyTell'
import {wardTell} from './wardTell'
import {wield} from './treasureArt'
import {cargoRibbon} from './cargoArt'
import {draftHorse,shaft,wagon} from './frontierPeople'
import {drawIronCart} from './convoyArt'
import {drawMarshalKit} from './marshalArt'
import { demoViews, titanBattles, titanDemo } from './titanDemo'
import {masterPortrait} from './passArt'
import {drawSkadiPortrait} from './skadiArt'
import {drawPassForge,flag,pine as snowPine} from './passTerrain'

const covers=new Map<WorldTrial,string>()
function scene(mode:WorldTrial){
  const cached=covers.get(mode)
  if(cached)return cached
  const g=canvas(392,96),rand=random(334)
  const ink='#11122b',light='#ffffd4'
  const dark=['five','lost','bones','echoes','veyr','bloodMoon','longNight'].includes(mode)
  const hot=startsRival(mode)||titanDemo(mode)||['highway','freeport','sunbird','patrol','fronts','skyguard','gauntlet','onslaught'].includes(mode)
  const [sky,haze,mist,far,pine,stream,sun]=dark?['#131436','#50589e','#f7999c','#593e7d','#242449','#405599','#71ffcd']:
    hot?['#49275c','#ff673e','#ffdc7e','#a64558','#431e46','#b6424c','#ffce43']:
      ['#1c2760','#438acd','#ffda94','#7869a7','#253657','#3269a4','#83edff']
  const gradient=g.createLinearGradient(0,0,0,65)
  if(startsPass(mode)){
    gradient.addColorStop(0,'#141c46')
    gradient.addColorStop(.6,'#458ab4')
    gradient.addColorStop(1,'#fbba84')
    g.fillStyle=gradient
    g.fillRect(0,0,392,96)
    for(let i=0;i<392;i++){
      const y=16+Math.sin(i*.032)*8+Math.cos(i*.07)*4
      rect(g,'#30ecd82f',i,0,1,y)
      rect(g,'#91e9d473',i,y*.62,1,y*.38)
      rect(g,'#7cffe7a1',i,y-1,1,2)
    }
    for(const r of [30,22,14])oval(g,r===14?'#fff8cd':'#ffeac749',151,23,r,r)
    for(const [x,h,w] of [[14,47,59],[78,59,56],[128,24,53],[264,42,73],[336,65,55],[395,39,62]]){
      for(let j=-w;j<w;j++){
        const size=Math.max(1,Math.round(h*(1-Math.abs(j)/w)+rand()*3))
        rect(g,j<=0?'#456493':'#304c77',x+j,66-size,1,size)
        const slope=Math.max(0,size-h*.57+Math.sin(j*.32)*4)
        rect(g,j<=0?'#d6edff':'#7e99bd',x+j,66-size,1,slope)
      }
    }
    rect(g,'#c8dcf1',0,65,392,31)
    for(let i=0;i<76;i++){
      const x=rand()*392
      if(x>164&&x<228)continue
      snowPine(g,x,68,9+rand()*14,rand)
    }
    g.save()
    g.translate(197,66)
    g.scale(.36,.36)
    drawPassForge(g,1)
    g.restore()
    for(let i=0;i<85;i++)rect(g,'#97afcd',rand()*392,68+rand()*28,rand()*22,1+rand())
    for(const x of [12,39,346,376,392])snowPine(g,x,89,57+rand()*22,rand)
    for(const [kind,x,y,s] of [['pike',46,76,1.1],['shield',69,75,1.1],['horseBow',98,74,1.15],['archer',134,73,1.2],
      ['knight',37,88,1.3],['shield',75,85,1.34],['archer',104,88,1.31],['sword',145,85,1.86]] as const){
      g.save()
      g.translate(x,y)
      g.scale(s,s)
      sprite(g,kind,0,kind==='sword'?'guard':'walk',kind==='sword',false,2)
      g.restore()
    }
    g.save()
    if(mode==='frontier'||mode==='history'){
      const history=mode==='history',scale=history?1.2:1.75
      g.save()
      g.translate(history?204:250,83)
      g.scale(scale,scale)
      shaft(g,0,-10,46,0,'#c06739')
      wagon(g,'trade',1,0,true,'smith')
      g.translate(46,0)
      draftHorse(g,3,0)
      g.restore()
      if(history){
        g.save()
        g.translate(281,82)
        g.scale(-1.8,1.8)
        flag(g,0,0,.5,true)
        g.restore()
        for(const [x,y,s] of [[376,75,-1.28],[345,84,-1.68],[288,89,2.2]]){
          g.save()
          g.translate(x,y)
          g.scale(s,Math.abs(s))
          sprite(g,s>0?'knight':'cavalry',s>0?0:1,s>0?'guard':'walk',false,false,2)
          g.restore()
        }
      }
    }else if(mode==='skadi'){
      for(const [x,y] of [[339,75],[325,85],[226,77],[201,85]]){
        g.save()
        g.translate(x,y)
        g.scale(1.4,1.4)
        sprite(g,'wolfRider',1,'walk',false,false,2)
        g.restore()
      }
      g.translate(314,4)
      g.scale(-1.34,1.34)
      drawSkadiPortrait(g)
    }else if(mode==='beneath'){
      g.translate(226,13)
      g.scale(4,4)
      stamp(g,[
        '.........###.........','.......##yyy##.......','.....##yyoaoyy##.....','...##yoaawwwaaoy##...',
        '..#mmmmmmywymmmmmm#..','..#kyyk#######kyyk#..','..#yao#...y...#oay#..','..#mmm#..ywy..#mmm#..',
        '..#dkd#.ywowy.#dkd#..','..#ymy#.yoooy.#ymy#..','..#dkd#..yyy..#dkd#..','..#dkd#...y...#dkd#..',
        '..#omo#.......#omo#..','..#yoy#..aaa..#yoy#..','..#yoy#.ayoya.#yoy#..','.##mmm#ayowoya#mmm##.',
        '.#dddk#########kddd#.','#####################'
      ],0,0,{'#':ink,d:'#33416b',k:'#21182e',m:'#8395af',w:light,y:'#ffc051',o:'#f8611c',a:'#ac302b','.':'#241930'})
    }else if(mode==='frozen'){
      oval(g,'#32436f66',286,82,64,7)
      g.translate(286,82)
      g.scale(2,2)
      const stones={'#':ink,s:'#302857',d:'#41507c',m:'#628bd1',i:'#91dafa',w:light,f:'#fa5729',g:'#ffbd43'}
      for(const x of [-16,16,0]){
        const h=x===0?21:14
        rect(g,ink,x-8,-h,17,h)
        rect(g,stones.d,x-7,-h,15,h-1)
        rect(g,stones.s,x+2,-h,6,h-1)
        for(let i=1;i<h-2;i+=4)rect(g,stones.m,x-7,-h+i,3,3)
        stamp(g,[
          '.......###.......',
          '.......#i#.......',
          '......#wiw#......',
          '.....#wimmd#.....',
          '....#wimmmdd#....',
          '...#wiimmdddd#...',
          '..#wiimmmdddsd#..',
          '.#wiimmmdddsssd#.',
          '#wwwwwwwwwwwwwww#',
          '##iw#########wi##',
          '.#im#sg#g#sssmi#.',
          '.#im#sf#f#sssmi#.',
          '.#im#########mi#.',
        ],x-8,-h-10,stones)
      }
      stamp(g,[
        '...wwwwwww...','..wiigggiiw..','.wi#ggfgg#iw.','wi#ggfffgg#iw','wi#gff#ffg#iw',
        'wi#gf###fg#iw','wi#gf#g#fg#iw','wi#ff#g#ff#iw','wi#ffgwgff#iw','wi#fgwwwgf#iw','#############',
      ],-6,-11,stones)
    }else if(mode==='explore'){
      oval(g,'#32436f66',286,83,54,6)
      g.translate(233,23)
      g.scale(3,3)
      // Folded trail map with an unmarked turn off the main road.
      stamp(g,[
        '........###.................##.',
        '.....###www###...........###w#.',
        '..###wwwgwwyee###.....###wwww#.',
        '##wwwwwwgwwyeeeee#####wwrwrww#.',
        '#wwwwwwwgwwyeeeeeeeywwwrwrwww#.',
        '#wwwaawwwggyeeeeeeeywwwwrwrww#.',
        '#wwabaawwwgyeeeeeeeywwrwwwwww#.',
        '#wabbaaawwgyerreeeeywrwwwwwww#.',
        '#abbhaaaawgyeeeereeywwwwwwwww#.',
        '#wwwwwwwwwggreeeerryrrwtwwwww#.',
        '#wwwrrrwwwyyggeeeeeywwtttwtww#.',
        '#wwrwwwrrwwyrggeeeeywwwtwtwtw#.',
        '#wwrwwtwwrryeeegeeeywtttwtttw#.',
        '#wrwwtttwwwyeeegeeeywtttwtttw#.',
        '#wowwwtwwwwyeeeeggggwwhwwwhww#.',
        '#wwwwtttwwgyeeeeeeggggwwww###..',
        '#wwwwwhwwwwyeeeeeeeywwg###.....',
        '#wwwyyy###yeeeyeeeey###........',
        '#yyy###...###yyyee##...........',
        '####.........#####.............'
      ],0,0,{'#':ink,w:light,y:'#cb8543',e:'#ffdb83',g:'#60cfe5',a:'#5073a0',b:'#b4d9ee',h:'#754a39',r:'#de4330',o:'#ff9e33',t:'#227573'})
      stamp(g,[
        '....###....','..##www##..','.#wwgygyg#.','.#ygbbbrg#.','#wgbbbrrbg#',
        '#wgbbrrbbg#','#ygbwwbbbg#','.#ygwbbgg#.','.#oygggyo#.','..##ooo##..','....###....'
      ],23,10,{'#':ink,w:light,g:'#ffc949',y:'#eba232',o:'#ad512b',r:'#ff4c48',b:'#19447a'})
    }else if(mode==='letters'){
      oval(g,'#32436f66',293,81,32,4)
      g.translate(258,30)
      g.scale(4,4)
      stamp(g,[
        '.#################.',
        '#wwwwwwwwwwwwwwwww#',
        '#wbbwwwwwwwwwwwbbw#',
        '#wytooowwwwwoootyw#',
        '#wyyytobwwwbotyyyw#',
        '#wyyyyytrrrtyyyyyw#',
        '#wyyyytprgrptyyyyw#',
        '#wyyytorgrrrotyyyw#',
        '#wytowwprrrpwwotyw#',
        '#wtwwwwwpppwwwwwtw#',
        '#bbbbbbbbbbbbbbbbb#',
        '.#################.'
      ],0,0,{'#':ink,w:light,y:'#ffdc86',b:'#e9ac5e',t:'#ad5c40',o:'#ffed9f',p:'#8b273b',r:'#e33643',g:'#ffab6d'})
    }else{
      g.translate(289,82)
      masterPortrait(g)
    }
    g.restore()
    for(let i=0;i<186;i++)rect(g,rand()>.6?'#ffffff':'#ffffff8a',rand()*392,rand()*94,1,1)
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  gradient.addColorStop(0,sky);gradient.addColorStop(.6,haze);gradient.addColorStop(1,mist)
  g.fillStyle=gradient;g.fillRect(0,0,392,96)
  for(let i=0;i<140;i++)rect(g,i%2?mist:light,rand()*392,rand()*43,1,1)
  for(const r of [43,32,23])oval(g,mode==='bloodMoon'||mode==='longNight'?(r===23?'#ff5558':'#ff45454d'):r===23?light:sun+'30',255,34,r,r)
  for(let i=0;i<45;i++)rect(g,mist+'66',rand()*392,9+rand()*42,5+rand()*31,1)
  for(let k=0;k<2;k++)for(let i=0;i<392;i++){
    const h=Math.abs(Math.sin(i*.037+k*4))**2*14+Math.sin(i*.018)*9+rand()*3
    rect(g,k?pine:far,i,49+k*14-h,1,32+h)
  }
  rect(g,stream,0,70,392,26)
  for(let i=0;i<92;i++)rect(g,haze,rand()*392,70+rand()*26,rand()*29,1)
  for(let i=0;i<26;i++)rect(g,i%4?mist:light,245+rand()*24,70+rand()*26,rand()*15,1)
  for(let i=0;i<21;i++){
    const x=209+rand()*105,y=68-rand()*19
    rect(g,ink,x,y,7,72-y)
    if(i%4)for(let j=0;j<10;j++)rect(g,ink,x-2+j*.5,y-j,11-j,1)
    else for(let j=0;j<3;j++)rect(g,ink,x+j*3,y-3,2,3)
    rect(g,mist,x+2,y+2,2,4)
  }
  for(let x=0;x<392;x++){
    const y=78+Math.sin(x*.037)*3+rand()*2+22*(Math.max(0,1-Math.abs(239-x)/99))
    rect(g,ink,x,y,1,103-y)
  }
  for(let i=0;i<33;i++){
    const x=rand()*392
    if(x>69&&x<293)continue
    const ht=rand()*62+19
    for(let j=0;j<ht;j++)rect(g,ink,x-j*.13,80-ht+j,1+j*.26,1)
  }
  if(startsRival(mode)){
    rect(g,ink,0,68,392,28)
    for(let i=0;i<75;i++)rect(g,'#81485f',rand()*392,70+rand()*25,rand()*14+3,1)
    g.save()
    if(mode==='diversion'||mode==='standard'||mode==='brothers'||mode==='remembrance'||mode==='eyes'||mode==='price'||mode==='stags'||mode==='offensive'||mode==='tide'){
      g.translate(196,72)
      g.scale(.6,.6)
      drawPassForge(g,.6)
    }else if(mode==='rurik'){
      // A lone wagon on the road between the two veterans.
      g.translate(197,72)
      g.scale(-.88,.88)
      drawIronCart(g)
    }else if(mode==='initiative'){
      // Two captains ride in from opposite sides of the iron road.
      g.translate(199,83)
      g.scale(-1.2,1.2)
      drawIronCart(g)
    }else if(mode==='marshal'){
      // The same raven standard stands out on the approaching column.
      g.translate(231,85)
      g.scale(-1.4,1.4)
      g.save()
      sprite(g,'cavalry',1,'idle',false,false,1)
      g.restore()
      drawMarshalKit(g)
    }else if(mode==='captains'){
      // Noll meets the wagon on the left while the main army closes on the eastern gate.
      g.translate(151,79)
      g.scale(-1.16,1.16)
      drawIronCart(g)
      g.restore()
      g.save()
      g.translate(239,75)
      g.scale(.48,.48)
      drawPassForge(g,.6)
      g.scale(2.65,2.65)
      flag(g,0,0,.4,false)
    }else if(mode==='convoy'){
      g.translate(214,83)
      g.scale(-1.48,1.48)
      drawIronCart(g)
    }else{
      g.translate(198,70)
      g.scale(.48,.48)
      drawPassForge(g,.6)
    }
    g.restore()
    for(const s of [0,1] as const){
      g.save()
      g.translate(s?392:0,0)
      if(s)g.scale(-1,1)
      if(mode==='convoy')g.scale(.78,1)
      if(mode==='marshal'&&s)g.scale(.68,.78)
      g.save()
      g.translate(mode==='captains'?35:mode==='initiative'||mode==='rurik'?48:66,73)
      g.scale(1.52,1.52)
      flag(g,0,0,.4,!s||mode==='captains')
      g.restore()
      const ranks=mode==='standard'||mode==='brothers'||mode==='remembrance'||mode==='eyes'||mode==='price'||mode==='stags'||mode==='offensive'||mode==='tide'?
        [['archer',20,71,1.35],['pike',61,73,1.55],['knight',44,88,1.9],[s?'cavalry':'shield',115,88,s?1.95:2.3]] as const:
        mode==='diversion'?
        [['archer',20,71,1.35],['pike',61,73,1.55],['knight',44,88,1.9],[s?'cavalry':'ram',115,88,s?1.95:1.4]] as const:
        mode==='rurik'?
        [['archer',35,74,1.4],['pike',65,81,1.7],['knight',119,90,3.1]] as const:
        mode==='initiative'?
        [['pike',21,75,1.42],['archer',47,73,1.24],['shield',74,76,1.42],['cavalry',108,89,2.16]] as const:
        [['pike',21,75,1.42],['archer',47,73,1.24],['shield',80,76,1.42],
          ['pike',110,74,1.56],['cavalry',54,88,1.82],['knight',137,88,2.04]] as const
      for(const [kind,x,y,scale] of ranks){
        if(mode==='captains'&&(kind==='pike'||kind==='shield'))continue
        g.save()
        g.translate(mode==='captains'?(kind==='knight'?68:kind==='cavalry'?19:37):x,y)
        g.scale(scale,scale)
        sprite(g,kind,mode==='captains'?0:s,kind==='knight'?'guard':'walk',false,false,2)
        g.restore()
      }
      g.restore()
    }
    for(let i=0;i<58;i++)rect(g,i%3?sun:light,135+rand()*122,rand()*93,1,2)
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  if(titanDemo(mode)){
    const siege=mode==='titanSiege'
    if(siege){
      for(const x of [170,207]){
        rect(g,ink,x,31,16,55)
        for(let i=0;i<3;i++)rect(g,ink,x+6*i,27,4,5)
        for(let y=37;y<70;y+=12)rect(g,sun,x+6,y,3,6)
      }
      rect(g,ink,182,40,28,12)
      rect(g,'#ba3142',190,41,12,18)
      rect(g,light,195,44,2,11)
      rect(g,light,192,47,8,2)
    }
    for(const s of [0,1] as const){
      const dir=s?-1:1
      for(let i=0;i<15;i++){
        const x=196-dir*(32+i%8*22),y=77+Math.floor(i/8)*12+rand()*4
        g.save()
        g.translate(x,y)
        g.scale(dir,1)
        sprite(g,i%3===2?'archer':i%2?'shield':'pike',s,i%2?'guard':'walk',false,false,2)
        g.restore()
      }
      for(const [kind,dx,y,size] of [['dragon',104,53,1.22],['cavalry',142,93,1.35],
        [s?'giant':'frostColossus',54,94,1.62]] as const){
        g.save()
        g.translate(196-dir*dx,y)
        g.scale(dir*size,size)
        sprite(g,kind,s,kind==='cavalry'?'walk':'lift',false,false,2)
        g.restore()
      }
    }
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  if(mode==='onslaught'){
    for(const s of [0,1] as const){
      const sign=s?-1:1
      for(let n=0;n<24;n++){
        g.save()
        g.translate(196-sign*(17+n%8*22+rand()*10),60+Math.floor(n/8)*14+rand()*6)
        g.scale(sign,1)
        sprite(g,n%4===0?'archer':n%3===0?'pike':'knight',s,n%2?'lift':'idle',false,false,2)
        g.restore()
      }
      g.save()
      g.translate(196-sign*95,56)
      g.scale(sign*1.25,1.25)
      sprite(g,s?'dragon':'ufo',s,'lift',false,false,2)
      g.restore()
    }
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  if(mode==='allies'){
    const shot={x:0,y:0,tx:0,ty:0,owner:0,source:-1,left:.32,total:1} as const
    g.save()
    g.translate(104,73)
    g.scale(1,.36)
    wardTell(g,{tx:0,ty:0,radius:64},1,true,false,22)
    g.restore()
    for(const [kind,x,y,s] of [['knight',83,76,1.58],['archer',131,77,1.68],['tank',328,84,-1.79]] as const){
      g.save()
      g.translate(x,y)
      g.scale(s,Math.abs(s))
      sprite(g,kind,kind==='tank'?1:0,kind==='archer'?'lift':'idle',kind==='knight',false,2)
      g.restore()
    }
    allyTell(g,{...shot,kind:'bolt',x:159,y:49,tx:278,ty:50,radius:15},1,true)
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  if(mode==='gauntlet'){
    for(const [kind,x,y,s] of [['ufo',122,50,1.18],['titan',311,84,-1.51],['tank',66,84,1.62],['knight',187,80,1.85]] as const){
      g.save()
      g.translate(x,y)
      g.scale(s,Math.abs(s))
      sprite(g,kind,kind==='knight'?0:1,kind==='titan'?'lift':'idle',kind==='knight',false,2)
      g.restore()
    }
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  if(mode==='skyguard'){
    g.save()
    g.translate(78,69);g.scale(1.35,1.35)
    sprite(g,'dragon',1,'lift',false,false,2)
    g.restore()
    g.save()
    g.translate(164,86);g.scale(-1.46,1.46)
    sprite(g,'knight',0,'idle',true,false,2)
    g.restore()
    g.save()
    g.translate(247,84)
    shaft(g,0,-10,46,0,'#c06739')
    wagon(g,'trade',1,0,true,'baker')
    g.save()
    g.translate(0,-47)
    g.scale(.5,.5)
    cargoRibbon(g,'guarded','',0)
    g.restore()
    g.translate(46,0)
    draftHorse(g,3,0)
    g.restore()
    const uri=g.canvas.toDataURL()
    covers.set(mode,uri)
    return uri
  }
  const sx=110
  g.save();g.translate(sx,80);g.scale(1.83,1.83)
  sprite(g,dark?'graveKnight':'knight',0,'idle',false,dark,2)
  g.translate(9,-11)
  if(mode==='sunbird'){g.rotate(.21);wield(g,'sunfall')}
  else wield(g,'glacier','lift')
  g.restore()
  for(let j=-2;j<=2;j++){
    const len=96-Math.abs(j)*8
    for(let k=0;k<len;k++){
      const y=51+k*(j*.161-.054)
      rect(g,sun+'66',140+k,y-1,2,4)
      rect(g,k<len*.33?sun:light,140+k,y,2,1)
      if(k>len-9)rect(g,light,140+k,y-(len-k)/2,1,len-k)
    }
  }
  for(let i=0;i<65;i++)rect(g,sun,rand()*185,rand()*96,1,2)
  const uri=g.canvas.toDataURL()
  covers.set(mode,uri)
  return uri
}
export function worldLobby(mode:WorldTrial){
  const scenes:Record<WorldTrial,[string,string]>={
    starAge:[say('The first star','星泉初明'),say('Crown a mage and awaken Redwake.','加冕为王，点亮赤帆营的第一条星泉。')],
    firstAge:[say('First age','初代王国'),say('Build a working landmark in Redwake.','在赤帆营建成第一座跨代工程。')],
    titanRelief:[say('Reinforcements','援军抵达'),say('Hold the line while nine shield soldiers march in from the lower left. Once they reach the blue flag, press 3 to counterattack.','坚守阵地，等待九名盾兵从左下方赶来。他们抵达蓝旗后，按 3 发起反击。')],
    titans:[say('Hold Westforge','守住西炉城'),say('The rival army approaches from the right. Hold the line against their giants, then send your cavalry through to the archers. Watch for the dragons overhead.','敌军正从右侧逼近。先挡住巨人，再派骑兵突袭弓箭手。留意空中的巨龙。')],
    titanSiege:[say('Break the gate','攻破敌门'),say('Your giants and dragons face a fortified camp. Charge the gate on the right, follow the first breach and keep soldiers inside the inner ring to break the shield.','率领巨人和巨龙攻打右侧的敌营。冲向城门，跟着先锋穿过缺口，让士兵留在内圈，破除护盾。')],
    captains:[say('Captains at War','分兵作战'),say('Press P → Rival → 1 to send Noll’s 16 soldiers after Westforge’s iron wagons. Ride west with A and let your rams breach Bramble’s gate. Watch Noll on M or recall him with P → Rival → 3.','按 P → 敌情 → 1，派 Noll 率 16 人持续伏击西炉城的铁料车队。按 A 率主力向西，让攻城锤撞开荆棘村东门。按 M 查看 Noll 的战况，按 P → 敌情 → 3 召回。')],
    diversion:[say('A War on Many Fronts','多线作战'),say('Noll and his rams are hidden west of Westforge. Ride south with S and attack Sunder to draw Rurik away. Can Noll seize the forge before the watch returns?','Noll 和攻城锤已埋伏在西炉城西侧。按 S 南下进攻断崖，引开 Rurik。Noll 能否在守军回援前拿下西炉城？')],
    eyes:[say('Through Their Eyes','身临其境'),say('Follow Noll and the Mountain Guard into Westforge. Watch who carries the standard when the fighting ends.','跟随 Noll 和山岳卫队攻入西炉城。战斗结束时，军旗将由谁扛起？')],
    price:[say('The Price of Victory','胜利的代价'),say('Take Westforge with Noll. Rebuild the Mountain Guard before Rurik returns.','跟随 Noll 攻下西炉城。在 Rurik 反攻之前重建山岳卫队。')],
    stags:[say('Banners of the Enemy','敌军战旗'),say('Meet the Black Stags at Westforge. Remember their banner when a new captain brings it back.','在西炉城迎战黑鹿卫队。记住这面战旗，看看谁会带它重返战场。')],
    offensive:[say('The Great Offensive','全面攻势'),say('Lead the army into Sunder. Send Noll against Westforge and decide where Iris can change the battle.','亲率主力进攻断崖，派 Noll 攻打西炉城，再决定让 Iris 去哪里支援。')],
    tide:[say('The Turning of the Tide','战局逆转'),say('Two towns won. The Iron Hawks are rallying at Bramble. Guard your flags or ride out to break the muster.','两城已克。铁鹰卫队正在荆棘村重整。分兵守城，或亲自出击，打乱敌军集结。')],
    remembrance:[say('In Their Memory','铭记英魂'),say('Noll’s company marches on Westforge. After the fighting, ride north to Ashwick and see who the town remembers.','Noll 的山岳卫队即将进攻西炉城。战后北上回到灰木村，看看村民们铭记着谁。')],
    brothers:[say('Brothers in Arms','并肩作战'),say('Two companies stand before Westforge. Lead them together or send Noll ahead. Watch who brings each banner home.','两支军团齐聚西炉城外。亲率两军，或派 Noll 先行。看谁能把军旗带回家。')],
    standard:[say('The Standard Must Stand','军旗不倒'),say('Noll is wounded. Cedric held the line with him at Frosthaven. Draw Rurik south and watch who carries the banner into Westforge.','Noll 已负伤。Cedric 曾与他并肩死守霜港村。引 Rurik 南下，看谁能将军旗带进西炉城。')],
    rurik:[say('Know Your Enemy','知己知彼'),say('Noll took two iron wagons from Rurik at the same bend. Read their history with D. Send Noll back there with 1 or farther down the road with 2. Ride west with A to besiege Bramble.','Noll 已在同一处弯道两次截获 Rurik 的铁料车。按 D 查看交锋记录，按 1 派 Noll 在旧弯道再攻一次，或按 2 在下游设伏。按 A 率主力向西围攻荆棘村。')],
    initiative:[say('Captains Take Initiative','临机决断'),say('Ride west with A to besiege Bramble. Noll is ambushing an iron convoy while orcs march on Redwake. Watch which captains send help and who arrives in time.','按 A 率主力向西围攻荆棘村。Noll 正在伏击铁料车队，兽人也正逼近赤帆营。留意双方队长的调兵决定，看看谁能及时赶到。')],
    marshal:[say('An Enemy With a Name','宿敌之名'),say('Marshal Vaska approaches Ashwick from the east. Hold the road with 2 or charge with 3. Look for her raven banner. When she returns, open P → Rival to see what she learned.','瓦斯卡元帅正从东边逼近灰木村。按 2 据守道路，或按 3 冲锋。认准她的渡鸦战旗。她再次来袭时，按 P → 敌情，看看她如何应对你的战术。')],
    convoy:[say('The War on the Roads','商路争夺战'),say('Westforge’s iron convoy can equip three knights. Ride east with D, defeat the escort and stay by the wagon for three seconds. Or let it pass. Press P to check the next draft.','西炉城这车铁料能装备三名骑士。按 D 向东上路，击败护卫，再守在车旁三秒。也可以按兵不动，放车队过去。按 P 查看下一批征兵计划。')],
    westforge:[say('The Rival Kingdom','敌对王国'),say('Westforge arms the rival army. Ride south with S and hold the flag circle with your troops for six seconds to cut off its iron. Or let the knights muster and defend Ashwick. Press P to see the next draft.','西炉城为敌军供应铁料。按 S 南下，率军守住旗圈六秒，切断铁料供应。也可以等敌方骑士集结，回防灰木村。按 P 查看下一批征兵计划。')],
    history:[say('The People Who Made History','书写历史的人们'),say('Noll fought beside you at the Frozen Citadel and mapped the road that brought Runa to Ashwick. Raiders are coming for the next wagon. Press F to hear his plan.','Noll 曾与你并肩攻打冰封要塞。Runa 沿着他勘察的山路来到灰木村安家。敌军正逼近下一辆商车，按 F 听听他的计划。')],
    frontier:[say('A New Frontier','新的边疆'),say('Skadi has fallen. Tova has lit the forge in Ashwick. Press F → 1 to revisit Frosthaven, then F to meet Liv and send the first wagon home.','斯卡蒂已败，托瓦在灰木村点燃了锻炉。按 F → 1 重返霜港村，再按 F 与莉芙交谈，送出第一辆商车。')],
    skadi:[say('A Worthy Adversary','棋逢对手'),say('Press F → 1 to start at the beacon. Skadi is sending riders to the bridge. Press M to follow their march. Fight them here or slip across by ferry.','按 F → 1 从烽火台出发。斯卡蒂正派狼骑赶往大桥。按 M 查看行军路线，迎击狼骑或从南边渡河。')],
    beneath:[say('Beneath the Mountain','群山之下'),say('Press F → 1 at the pass to join Aldric and Mara at Ember Mine. Press F again to choose who guards the entrance while you explore below. Tab opens Command on either side.','在山门按 F → 1 与奥尔德里克和玛拉前往余烬矿场。再按 F 决定谁率军守住矿口，谁陪你深入地下。地上地下都可以按 Tab 指挥。')],
    explore:[say('A Land Worth Exploring','自由探索山隘'),say('At the gate press F → 1 to lead your troops into the pass. Watch for landmarks beyond the road. If one catches your eye, take a detour. Press M to check your map.','在山门按 F → 1 率军进入山隘。留意大路两旁的地标，看见好奇的地方就去探一探。按 M 查看地图。')],
    letters:[say('The Kingdom Behind You','身后的王国'),say('At the gate press F → 1 to leave Aldric in Ashwick and Mara in Redwake. Lead your soldiers into the pass. Press L to read how your captains handled trouble back home.','在山门按 F → 1，让奥尔德里克留守灰木村，玛拉留守赤帆营。率军越过山隘，按 L 读家书，看看两位队长如何应对家乡的难题。')],
    frozen:[say('The Frozen Citadel','冰封要塞'),say('At the gate press F → 1 to march into liberated Frosthaven. Speak to Tova with F to prepare the siege. Lead your army north and awaken Forgeheart.','在山门按 F → 1 率军进入已解放的霜港村。按 F 与托瓦商议攻城计划，挥师北上，唤醒熔炉之心。')],
    pass:[say('Beyond the Mountain Pass','越过山隘'),say('A light burns in the abandoned fortress. Press F at the gate to choose who comes with you. Aldric can guard Ashwick while you face the Last Forgemaster and bring home the secrets of his forge.','废弃堡垒中亮起了火光。在山隘按 F 选择远征队。你可以让奥尔德里克留守灰木村，率军迎战最后的铸造大师，带回失传的远古锻造术。')],
    frosthaven:[say('The Liberation of Frosthaven','解放霜港村'),say('The smiths are prisoners. Press F at the gate and take nearby troops. Secure the bridge and free Frosthaven so Aldric can send soldiers and medicine from Ashwick.','铁匠们被俘了。在山门按 F 带上身边部队，夺回大桥，解放霜港村。奥尔德里克会从灰木村派出援军和药车。')],
    settlements:[say('Living settlements','城镇众生'),say('Two towns are already building without a captain. Press F to meet the residents in Ashwick. Visit Redwake, then return to see what changed and why.','两座城镇都在自发建设，没有任命队长。按 F 拜访灰木村居民，前往赤帆营，再回来看看这里的变化和缘由。')],
    connected:[say('A connected kingdom','王国相连'),say('You are wounded on the road. Ashwick is sending medicine with its archers. Raiders stand between you and Redwake’s riders. Open Tab → Army to dispatch a patrol, or ride east and clear the road yourself.','你在旅途中受了伤。灰木村的弓手正带着药品赶来。劫匪挡住了赤帆营骑兵的去路。按 Tab → 军队派出巡逻队，或亲自向东清除路障。')],
    apprentices:[say('Who takes over?','谁来接班？'),say('Two apprentices are almost ready. Meet the refugee learning from Ashwick’s healer, then visit Mara’s pupil in Redwake. Who will guard the town if you recall Mara?','两位学徒即将出师。拜访正在灰木村跟随医师学习的难民，再去赤帆营见玛拉的学徒。召回玛拉后，谁会守护城镇？')],
    ashwick:[say('The town remembers','小镇的记忆'),say('Appoint Aldric in Ashwick. His apprentice needs time to learn. Explore while they work, then come back to see who can take his place.','在灰烬镇任命奥尔德里克，给学徒时间学习。去探索世界，回来看看谁能接班。')],
    homecoming:[say('The town remembers · Homecoming','小镇的记忆 · 回乡'),say('Aldric has finished training a successor. Press F to meet them, recall him and ride toward Redwake. Come home when the first cottages are ready.','奥尔德里克已经培养了接班人。按 F 查看并召回他，一同前往赤帆营。新屋落成后再回来看看。')],
    aldric:[say('A kingdom that lives without you','离开之后的王国'),say('In Ashwick, press F and appoint Aldric. Ride toward Redwake with Mara. When the lodge opens, return to see what he built.','在灰烬镇按 F 任命奥尔德里克，和玛拉一起前往赤帆营。疗愈所开门后，回来看看他的成果。')],
    allies:[say('Together under fire','并肩迎敌'),say('Dodge red attacks. You can cross blue and gold allied strikes safely. Roll up into the mint ward with W + Space. In round two, roll right with D + Space to heal in the green grove.','闪避红色攻击。蓝金色是友军攻击，可安全穿过。按 W + 空格向上翻滚，进入薄荷色结界。第二轮按 D + 空格向右翻滚，进入绿色树林回血。')],
    onslaught:[say('Twin Banners · 100 vs 100','百人会战 · 100 对 100'),say('Auto Focus dims the battle when two attacks cover you. Swap to Simple for red danger outlines and dashed blue allies. A gold boot marks a clear landing for your next roll.','两处攻击重叠时会自动聚焦。切换简洁模式，红色实线表示危险，蓝色虚线表示友军。金靴标出翻滚可避开当前攻击的落点。')],
    gauntlet:[say('The Dodge Gauntlet','闪避试炼'),say('Dodge 21 patterns. Start with W + Space to roll across the tank tracks. The bars meet at impact. Roll when the Space key flashes white. Pick any attack by name in the top left. Health and stamina refill each round.','共 21 轮。先按 W + 空格横穿战车履带。两侧计时条合拢时攻击命中，空格键变白时翻滚。可在左上角选择攻击，每轮恢复生命与耐力。')],
    skyguard:[say('Dragon on the road','龙袭商道'),say('Get Miko’s cart to the forge. Roll right into the first ward as the dragon dives. Its shield softens hits, but the ground still burns. Follow the blue banner and fight off the thieves.','护送米可的货车抵达熔炉城。巨龙俯冲时，向右翻滚进入第一道结界。护盾能减伤，但地面仍会燃烧。跟随蓝色旗帜，击退劫匪。')],
    assault:[say('Storm the gates','攻破城门'),say('Your field army is ready. Press 3 to charge or open Tab and send everyone to the rival camp with F. To split the line, select a troop type and click a position. Press 0 for all troops again. Leave soldiers in the inner ring to break the camp shield.','野战军已集结。按 3 冲锋，或打开 Tab 按 F 进攻敌营。选择兵种并点击地图即可分兵。按 0 重新全选。让士兵留在内圈，破除敌营护盾。')],
    invasion:[say('The rival marches','敌国来袭'),say('The rival kingdom is calling its army to take your border town. Press Tab → F to muster your defenders, then Tab to resume. Meet them on the road or hold the gates. If the town falls, you can take it back.','敌国正在集结大军，准备夺取你的边镇。按 Tab → F 召集守军，再按 Tab 继续。半路拦截或据守城门。若城镇失守，可率军夺回。')],
    banners:[say('Call the banners','召集各军'),say('Your soldiers live in their towns. Open Tab → Army to choose captains and call them to you, or place a rally flag on the map. Press Tab to resume and watch the columns march. Send them home to travel with your party again.','士兵平时驻守家乡。按 Tab → 军队，任命队长、召集各军，或在地图上设置集结点。再按 Tab 继续，观看各路军队行军。遣返军队后可带同伴继续冒险。')],
    breach:[say('Break the siege line','攻破防线'),say('You carry Sunfall and Phoenix Plate. March east until you see the camp. Press 3 to charge and cover the rams with J. Keep ground soldiers in the ring while you strike the camp.','你身穿不死鸟战甲，手持落日巨剑。向东发现主营后按 3 冲锋，用 J 掩护冲车。让地面士兵留在圆环内，趁机攻击主营。')],
    fronts:[say('Two fronts','两线作战'),say('Orcs are marching on Ashwick. Press Tab to send a squad to defend it while you lead the rest toward the rival camp. If your own camp falls, the kingdom falls.','兽人正在进军灰木村。按 Tab 派出小队驻守，亲率余部攻打敌营。主营失守则王国灭亡。')],
    longNight:[say('The Long Night','长夜围城'),say('Hold Ashwick. Another host will rise beyond your borders. Break through the escort and stop the summoner before the fallen join its ranks.','守住灰木村。远方也会有亡军起兵。突破近卫，打断召唤师，别让阵亡者变成它的援军。')],
    bloodMoon:[say('Blood Moon','血月'),say('The dead are coming for Ashwick. Hold the square or send a squad with Tab. If it falls, clear the dead and silence the bell.','亡者正逼近灰木村。亲自守卫广场或按 Tab 派兵。若失守，消灭亡者并让黑钟沉寂。')],
    rescue:[say('Walking Citadel','行走巨城'),say('You steer the Walking Citadel. Press F to send the crew on a rescue patrol. Recall them through Tab. Open P → K to check the horn.','你在掌舵。按 F 派出救援队，在 Tab 中召回巨城。按 P → K 查看号角。')],
    veyr:[say('Death King Veyr','死王维尔'),say('Approach Veyr to the east. Face his strike and tap K on gold. Defeat him for the Crown of Blades.','向东接近维尔。面向他的攻击，在金光亮起时轻按 K。击败他夺取万剑王冠。')],
    courier:[say('The courier','护宝骑手'),say('Mara and Aldric are riding to the chest. Stay here. When they find Winterglass, hold 1 to call them home. Your sword stays in hand until you equip the bow with U.','玛拉和奥尔德里克正赶往宝箱。原地等他们找到冰川长弓，长按 1 召回。按 U 主动装备长弓之前，你手里的剑不会被换掉。')],
    succession:[say('Yara’s crown','雅拉的王冠'),say('Watch the families reach the forge and build a wolf lodge. Give the returning banner half a minute. If the master flees, look for the apprentice and the queen’s statue.','看难民抵达熔炉城，建起狼舍。等半分钟，让王旗归来。若师父离开，留意接班的学徒和狼后的雕像。')],
    lost:[say('The hearse','灵车'),say('Rowan is stranded with Winterglass. Watch the black coach, or press F immediately to repair the bridge and give the medics a chance.','罗温带着冰川长弓被困在对岸。观察黑色灵车，或立刻按 F 修桥，让医师有机会赶到。')],
    iceRescue:[say('The last quiver','最后一筒箭'),say('Same bridge, one shipment later. Watch a fletcher spend the last frost quiver to give the medics a path across.','同一座桥，这次多了一车冰箭。看制箭师用最后一筒冰箭为医师开路。')],
    wolfRescue:[say('Lantern wolves','灯狼'),say('Follow the lights south to the fallen pine. The wolves know a way across. Check the quiver after Rowan comes home.','跟随灯光去南边的倒松处。狼群找到了另一条路。罗温回来后，看看还剩多少冰箭。')],
    five:[say('Five arrows','五支冰箭'),say('Rowan serves the Unliving. Dodge between the frost arrows. Shatter his black standard, move close and sound R to win him back.','罗温已效忠亡者。闪过冰箭，击碎他的黑旗，靠近按 R 吹响号角，唤他归队。')],
    seeker:[say('The rival','寻宝猎人'),say('Race Vika to the chest. Let her take the bow and follow her to a merchant, or defeat her and press F at the fallen relic.','抢在维卡前面打开宝箱。也可以跟踪她找到买家，或击败她后在神器旁按 F 拾取。')],
    highway:[say('Highwaymen','劫道者'),say('Press Enter to escort the bow to market. Stop the thieves or let them escape, then follow frost tracks to their camp.','按 Enter 护送长弓。拦住劫匪，或跟着冰霜足迹找到他们的营地。')],
    bequest:[say('A gift','托付'),say('Open U near Rowan and entrust Winterglass to him. Watch him fire, then take it back in person or send him away with Tab.','在罗温旁按 U 托付冰川长弓。观察他射击，再当面取回，或按 Tab 派他出征。')],
    patrol:[say('Mara’s watch','玛拉的防线'),say('Rush east to save Rowan or let Mara face him. When she recovers Sunfall, hold 1 to bring her home. Press U to equip the sword.','向东救回罗温，或让玛拉与他交手。等小队夺回落日巨剑后长按 1 召回，再按 U 装备。')],
    sunbird:[say('Phoenix','凤凰重生'),say('Rowan carries Sunfall and Phoenix Plate. Watch his troops save him first. Then the armor burns and the greatsword splits the line.','罗温身穿不死鸟战甲，手持落日巨剑。先看士兵们拼死护住他，再看他浴火重生，劈开敌阵。')],
    exileRoad:[say('Free March','自由边城'),say('Yara is escorting families to a new home. Follow her wagon, then approach on foot and press F to swear an alliance.','雅拉护送难民前往新家园。跟随马车，靠近她按 F 结盟。')],
    order:[say('Last Shield','最后的坚盾'),say('You are wounded. Hold out until Garrick rides in. Approach him and press F before his knights ride home.','你身负重伤。撑到加里克率队赶来，趁骑士们还未离开，靠近按 F 结盟。')],
    freeport:[say('Bandit crown','绿林王冠'),say('A raider returns with stolen cargo. Stop him now or let him reach camp and watch a toll town rise.','一名劫匪带着赃物归来。拦住他，或看他回营，建起收取通行费的城镇。')],
    secondCrown:[say('The second crown','第二顶王冠'),say('Guard the returning standard. If the wagon makes it home, Yara will rule two towns. Watch for her statue and road patrols.','守护归来的王旗。马车顺利到达后，雅拉将在两座城镇称王。留意她的雕像和巡逻队。')],
    bones:[say('Old banners','残旗'),say('Walk to the broken standard. Press F to raise the fallen company, or leave the field for the living and the dead to claim.','靠近残旗按 F 召回阵亡者，或等待生者与亡者争夺这片土地。')],
    echoes:[say('Rumors','旅人传闻'),say('Meet a passing witness. Open P to follow the report southwest. Press F at the burned cart and follow the tracks.','听过路人讲述见闻。按 P 追踪西南方的现场，靠近烧毁的车按 F 搜寻，顺着脚印追去。')]
  }
  const [name,tip]=scenes[mode]
  if(titanDemo(mode))return '<div class="segments titan-modes">'+
    titanBattles.map(key=>'<button data-act="trial" data-trial="'+key+'" aria-pressed="'+(key===mode)+'">'+scenes[key][0]+'</button>').join('')+
    '</div><img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+say('Clash of Titans','巨兽之战')+' · '+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · J attack · 1 Follow · 2 Hold · 3 Charge · Tab command','WASD 移动 · J 攻击 · 1 跟随 · 2 坚守 · 3 冲锋 · Tab 指挥')+'</p>'+demoViews()
  if(startsRival(mode))return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+say('Chapter IV · ','第四章 · ')+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · J attack · R horn · M map · P rival','WASD 移动 · J 攻击 · R 号角 · M 地图 · P 敌国')+'</p>'
  if(startsPass(mode))return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+say('Chapter III · ','第三章 · ')+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · F interact · J attack · K guard · 1–3 orders','WASD 移动 · F 互动 · J 攻击 · K 格挡 · 1–3 军令')+'</p>'
  if(startsTown(mode))return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD ride · F interact · B towns · Tab army','WASD 骑行 · F 互动 · B 城镇 · Tab 军队')+'</p>'
  if(mode==='onslaught')return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD + Space roll · Q ward · R rally · [ swap · ] slow · \\ freeze','WASD + 空格翻滚 · Q 结界 · R 鼓舞 · [ 切换 · ] 慢放 · \\ 暂停')+'</p>'
  if(mode==='allies')return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('Q ward · R rally, then J to hit an extra foe · [ ] change round · \\ repeat','Q 结界 · R 鼓舞后按 J 多击一名敌人 · [ ] 切换回合 · \\ 重复')+'</p>'
  if(mode==='gauntlet')return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · Space dodge · [ ] change round · \\ repeat','WASD 移动 · 空格闪避 · [ ] 切换回合 · \\ 重复')+'</p>'
  if(mode==='skyguard')return '<img alt="" class="dragon-scene" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · Space dodge · J attack · E rush','WASD 移动 · 空格闪避 · J 攻击 · E 冲锋')+'</p>'
  const trust=mode==='courier'||mode==='succession'
  const campaign=campaignTrial(mode)
  const choices=campaign ? Object.fromEntries(campaignStarts.map(key=>[key,scenes[key][0]])) : trust
    ? {courier:scenes.courier[0],succession:scenes.succession[0],assembly:say('Assembly','开国大典'),
       ice:say('Ice ford','冰渡口'),arrow:say('Stolen quiver','冰箭劫案'),highway:scenes.highway[0]}
    : Object.fromEntries(worldStarts.map(key=>[key,scenes[key][0]]))
  const chapter=campaign?say('The kingdom at war','王国战事'):trust?say('A World You Can Trust','值得信赖的世界'):say('A World Without You','没有你的世界')
  return '<div class="segments">'+Object.entries(choices).map(([key,title])=>'<button data-act="trial" data-trial="'+key+'" aria-pressed="'+(key===mode)+'">'+title+'</button>').join('')+
    '</div><img alt="" class="dragon-scene" style="object-fit:cover;max-height:21vh" src="'+scene(mode)+'">'+
    '<div class="brief"><div><b>'+chapter+' · '+name+'</b><p>'+tip+'</p></div></div>'+
    '<p>'+say('WASD move · F interact · R horn · U gear · P journal','WASD 移动 · F 互动 · R 号角 · U 装备 · P 日志')+'</p>'
}
