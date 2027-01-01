import type { Blade } from '../game/treasures'
import { carry } from './treasureArt'
import type { Side } from '../game/model'
import { canvas, colors, lights, darks, oval, rect, stamp, type Brush, type Cloth, type Pose } from './art'
import type { Attire } from './livery'
import { uniform } from './regalia'
import { alienTrooper, boot, hull } from './alienArt'

// The rim, hands and boot soles use one scale across all branches. Helm,
// carried equipment and stance remain readable above a marching column.
const ink = '#191630', sun = '#ffe980', gold = '#f7a536', ivory = '#fff6d9'
const arms = {
  warrior:'sword', axe:'axe', hunter:'fork', archer:'bow', shield:'sword', pike:'spear',
  builder:'mallet', knight:'sword', rifle:'gun', healer:'wand', mage:'wand',
  thrower:'javelin', orc:'cleaver', giant:'club', armored:'mace', gunner:'gun',
  medic:'kit', alienGuard:'spear', laser:'gun', tempest:'wand', spellblade:'sword',
  warder:'mace', veilKnife:'knife', siegeMage:'wand', drakeGuard:'spear',
  fireBow:'bow', priest:'wand', orcHunter:'bow', furyAxe:'axe', shaman:'wand',
  demolisher:'ram', wizard:'wand', guard:'spear', raider:'knife', invader:'axe',
  chief:'maul', overlord:'maul',
} as const
type Role=keyof typeof arms
export function footBearer(id:string){
  return id==='raiderBow'||Object.hasOwn(arms,id)
}
const metal = {
  steel:['#b1d8ef','#536985'], industry:['#df9650','#783d30'], modern:['#9db1bb','#424860'],
  alien:['#ada2ff','#493381'], arcane:['#b9a3fa','#7641a9'], magic:['#ec9bf8','#7434b3'],
  mythic:['#abd9ff','#46529c'], savage:['#edaa68','#773531'], horde:['#f09b53','#873436'],
  monster:['#9ad561','#2f5846'],
}
const trim:Partial<Record<Role,string>>={
  raider:'#ff5c51', chief:'#fe5c30', invader:'#ff8142', warder:'#70ecff', drakeGuard:'#ff7230',
  fireBow:'#ff6931', mage:'#f693ff', spellblade:'#d896ff', veilKnife:'#df7dff', shaman:'#93f657',
  siegeMage:'#ff6abe', wizard:'#cf8dff', tempest:'#79ffff',
  healer:'#71ffa1', medic:'#19b278', furyAxe:'#ff632c', priest:'#ffd931', overlord:'#ff406c',
}
const orcs=new Set<Role>(['orc','orcHunter','thrower','furyAxe','shaman','invader','chief','demolisher'])
const steelHelms=new Set<Role>(['shield','knight','pike','guard','drakeGuard','warder','spellblade','armored'])
const cloak=new Set<Role>(['wizard','mage','healer','priest','shaman','veilKnife','siegeMage','tempest','overlord','knight','spellblade','warder'])
const core = new Set<Role>(['warrior','hunter','axe','archer','pike','shield','knight'])
const rhythm=[0,1,2,1,0,-1,-2,-1]

function palette(k:Role,s:Side,neutral:boolean,era:number,team?:Attire){
  const [base,shade]=metal[uniform(team)]
  const tier=neutral ? 0 : team?.gear??0
  const leather=era===0 && !tier && (k==='warrior'||k==='hunter'||k==='axe'||k==='archer'||k==='shield')
  return {
    '#':ink, w:ivory, g:gold, y:sun, a:trim[k]??'#ffce47',
    h:tier>1?'#ffffcf':'#f3ffff', m:tier>1?'#ffbf36':leather?'#f2b36e':base,
    d:tier>1?'#b34b26':leather?'#914735':shade,
    c:neutral?'#b83868':colors[s], l:neutral?'#ffab64':lights[s], b:neutral?'#5c2445':darks[s],
    f:orcs.has(k)?'#9dce44':'#ffcb86', u:orcs.has(k)?'#528232':'#bd6b46',
    t:'#733a33', v:'#592685', r:'#e34338', j:'#7fffee', z:'#30314e',
  }
}
type Palette=ReturnType<typeof palette>

// Rasterize segmented poles, arms, strings and blades on the atlas grid,
// avoiding thin antialiased outlines at diagonal weapon angles.
function line(g:Brush,c:string,x:number,y:number,X:number,Y:number,w=1) {
  const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-X),Math.abs(y-Y))))
  const pad=Math.floor(w/2)
  for(let i=0;i<=n;i++)rect(g,c,x+(X-x)*i/n-pad,y+(Y-y)*i/n-pad,w,w)
}
function star(g:Brush,x:number,y:number,c:string,r=3){
  rect(g,c,x-r,y-1,2*r+1,3)
  rect(g,c,x-1,y-r,3,2*r+1)
  rect(g,ivory,x-1,y-1,3,3)
}
function fire(g:Brush,x:number,y:number,n:number){
  const lean=rhythm[n]
  line(g,ink,x-1,y,x+lean-2,y-6,5)
  line(g,'#f54327',x-1,y,x+lean-2,y-6,4)
  line(g,'#ffab25',x,y,x+2,y-4-lean,3)
  line(g,sun,x,y,x-1,y-3,2)
  rect(g,sun,x+lean,y-9-n%3,2,2)
}

function face(g:Brush,k:Role,p:Palette,n:number,attack:boolean,era:number) {
  const t=rhythm[n], hood=k==='archer'||k==='fireBow'||k==='veilKnife'||k==='healer'
  const visor=steelHelms.has(k)||k==='overlord'||k==='gunner'||k==='demolisher'||hood
  const draw=(x:number,y:number,rows:string[])=>stamp(g,rows,x,y,p)
  if(orcs.has(k)){
    draw(-9,-21,[
      '....###########..','...#fffffffuuff#.','..#ffufuuuuufffu#','#.#ffuuuuffffffu#',
      '#fffuu##uffuu##u#','.#fuu#yy####uyy##','..#uu#rr#ffu#rru#','...#uuufffuuffff#',
      '...#uwh#######wh#','....#uw#hh#h#wh#.','....#uuufuuuuu#..','.....#########...',
    ])
    if(k==='chief'||k==='invader'){
      for(const dir of [-1,1]){
        g.save();g.scale(dir,1)
        draw(3,-28,['.......#','......#w','.....#ww','...##wh#','###wmm#.','#hhmd#..','####....'])
        g.restore()
      }
      draw(-7,-23,['..##########..','.##ddgdgdgdd#.','#ddgdg###gdgd#','#rrraaayyaaarr','.############.'])
      if(k==='chief')draw(-4,-29,['#...#...#','#g.#y#.#g','#ag#y#gag','.gyhwhyg.','.ggaaagg.','.#######.'])
    }else if(k==='shaman'){
      draw(-6,-24,['#....#....#..','#w..#a#..#w..','#gw#awa#wg#..','.##wwwww##...','.#wmmmmmmw#..',
        '#hwwwwwwwwh#.','#ww###ww###w#','#mw#a#ww#a#m#','.##ww#ww#ww#.','...#w#ww#w#..','...#w#ww#w#..','....######...'])
      for(const dir of [-1,1])rect(g,p.a,dir*8,-12+t,2,4)
    }else if(k==='furyAxe'){
      draw(-7,-26+t,['...#..##..#..','..#r##rr##r#.','##rraayaaara#','#araayyaayar#','#rrraaaaraar#','.##rrrrr####.','...#####.....'])
    }else if(k==='demolisher'){
      draw(-9,-23,['...###########...','.##dhmhmhmhmhd##.','#hmdzdzdzdzdzdmm#','#dddrrrrrrrrrddd#','#hmdzdzdzdzdzdmm#','.################'])
      draw(-3,-14,['.##########','#m#d#d#d#m#','#d#m#m#m#d#','.##########'])
    }else if(k==='orcHunter'){
      draw(-8,-24,['.#......##....','#h##..##ww###.','#mw###wwwwwwh#','.##ww#zz#wmwm#','..##w###ww####','...##w##w#....'])
    }else{
      draw(-7,-20,['.############.','#llcccccccccbb#','#bgggbgggbgggb#','.#############.'])
      if(k==='thrower')draw(-6,-25,['....####','..##yc#.', '##ycc#..','#cc##...','###.....'])
    }
    return
  }
  if(k==='giant'){
    draw(-8,-24,['...##########...','..#wfffffffuu#..','.#fffufuffffuu#.','.#fufffffffffu#.','.#ftttffuffttt#.',
      '#uuf##ttttt##u#.', '#ffftwh#ff#wht#.','.#uufffffffffu#.', '..#tttufuufttt#.', '..#tuttttttutt#.',
      '..#ttutwwwtutt#.', '...#tuttttutt#..', '....#ttutttt#...', '.....##ttt##....','.......###......'])
    return
  }
  if(visor){
    draw(-6,-20,['..##########.','.#hmhhmmmmm#.','#hmmmdmmdddm#','#mddccccccdd#',
      '#d###########','#d##aa###aaa#','#bd########d#','.bmd##mm#dm#.','..#dmddddd#..','...#######...'])
    if (hood)draw(-7,-22,['....######....','..##llcccb##..','.#llcccccccb#.','#lccbbbbbbbb##','#cc###########','#cb#..........','#cb#..........','#bb#..........','.##...........'])
    if(k==='veilKnife')draw(-8,-19,['.###########..','#vvvvaavvvva##','#vaa##########','#av#..........','#vv#..........','.##...........'])
    if(k==='gunner'||k==='armored'){
      draw(-8,-21,['..############..','.#hhmmmmmmmmmm#.','#mmdddddddddddm#','#ddcccccbbbbbbd#','#cc#############','#bd#hhaaaaaaaa##','#bd############.','.##.##d#d#d##...'])
      if(k==='gunner')draw(-10,-20,['.###.','#mdm#','#dad#','#dad#','#ddd#','.###.'])
    }
    if(k==='pike'||k==='guard'||k==='shield'){
      draw(-8,-22,['....#########....','..##hhhhmmmmm##..','.#hhmmmmgmmmmdd#.','.#mdddddgdddddd#.','#llcccccgccccccb#','#################'])
      if(k==='pike')draw(-3,-26,['..###..','.#clc#.','.#cbc#.','.#gyg#.','..###..'])
      if(k==='guard')draw(-4,-24,['...##....','###gg###.','#yygwwgg#','.#######.'])
    }
    if(k==='knight'||k==='warder'){
      line(g,ink,-2,-21,0,-24+t,4)
      line(g,p.g,-2,-21,0,-24+t,2)
      draw(-12,-27+t,['......######..','...###llcccc#.','..#llcccbbgc#.','.#cccbbb##gg#.','#cbb###...##..','###...........'])
      draw(-1,-21,['.###.','#gyg#','#yhy#','.gyg.','.###.'])
      if(k==='warder')star(g,0,-25,p.a)
    }
    if(k==='drakeGuard'||k==='spellblade'||k==='fireBow'){
      draw(-11,-24,['#.........#...#','#w#......#g#.#g','#hw##...#gag#g#','.##wh###gaygg#.','..#ggggggggg#..','...###aa###....'])
      if(k==='fireBow')fire(g,-3,-21,n)
      if(k==='spellblade')star(g,-1,-19,p.a,2)
    }
    if(k==='overlord'){
      for(const dir of [-1,1]){
        g.save();g.scale(dir,1)
        draw(4,-29,['......##','.....#a#','...##ga#','..#mrg#.','.#dmrg#.','##mrg#..','#dmr#...','.###....'])
        g.restore()
      }
      draw(-6,-25,['#....##....#','#g..#aa#..g#','#yg#awwa#gy#','#ggggaagggg#','.###rarr###.','...#rrr#....','....###.....'])
      rect(g,p.a,0,-19,2,6)
    }
    if(k==='healer')draw(-7,-23,['....#######....','..##hwwjwwh##..','.#hwwjjjjjwwh#.','#hwwwwwjwwwwwh#','#mwwwwwwwwwwwm#','#md###########.'])
  }else{
    draw(-6,-19,['..#########..','.#ggttttttt#.','#gtttttuutt#.', '#ttccccccccc#','#bbllllllllb#','#utffffffffu#','.##u##fff##u#','..#uffffffff#','...#uuuffuu#.', '....#######..'])
    if(k==='axe'||k==='hunter'){
      draw(-6,-14,['.##..##....##','#tt##tt####t#','#tutuuffuuft#','.ttutttttttt#','.##tttwhwtt#.','..##uutttu#..','....##utt#...','......###....'])
      if(k==='axe')draw(-9,-23,['#...............##','#w##..######...#w#','#mhw##hmmmmm###hm#','.#mmhmmmmmmmhmmd#.','..###ddddddddd##..','...#cccccccccc#...','....##########....'])
      else draw(-9,-23,['.##......##...','#tt######tt#..','#utttttttu##..','.##ygttgytt#..','.#tttw#wtutt#.','#tt##uyuh####.','#tt#.###......'])
    }else if(k==='wizard'||k==='mage'||k==='siegeMage'||k==='tempest'){
      if(k==='wizard')draw(-4,-14,['..##..##...','.##h##hh##.','#hmmmmmmmh#','#mhww##wwh#','.mhwmmhhw#.','.#mhwwhwm#.','..#mhhhm#..','...#mhm#...','....#m#....','.....#.....'])
      if(k==='wizard'||k==='mage'){
        draw(-10,-29,['...........###......','........###cc#......','.......#llcc#.......','......#llccc#.......','.....#lccacc#.......','....#lccayacc#......','...#lccccaccb#......','..#bbggggggggb#.....','.#ccccccccccccc##...','#llcccccccbbbbbbb##.','####################'])
        if(k==='wizard')star(g,5,-30+t,p.a)
      }else if(k==='siegeMage')draw(-7,-24,['...#..#..#....','..#a##a##a#...','.#vaavavvva#..','#vaahhahaavv#.','#vvvaahhvaav#.', '.#baaaaaaaab#.','..##########..'])
      else draw(-8,-26,['..##...#....#..','.#wh###w##.#w#.','#hwwwwwhww#ww#.','#mhwmmwwwwwwm#.','.#mmhwwwmhwm#..','..##mmmhhhm#...','.#ccaaayaaa##..','..#########....'])
    }else if(k==='priest'){
      draw(-6,-26,['.....###.....','...##gyg##...','..#wwgygww#..','.#wwggwggww#.','.#wwggwggww#.','.#wwwgygwww#.','#gggggyggggg#','.#ccccccccb#.'])
      star(g,0,-29+t,p.a,3)
    }else if(k==='rifle'||k==='medic'||k==='builder'){
      draw(-7,-21,['...########...','..#hhmmmmmd#..','.#hhmmdddmdm#.','.#mmmmdddmdd#.','#hhmmmmmmmmmm#','##############'].map(r=>k==='builder'?r.replaceAll('m','y').replaceAll('d','g'):k==='medic'?r.replaceAll('m','w'):r))
      if(k==='medic')draw(-3,-21,['..aa..','..aa..','aaaaaa','..aa..','..aa..'])
      if(k==='rifle')draw(-8,-17,['###....','#cd####','#cb#yy#','#db####','.##....'])
    }else if(k==='raider'){
      draw(-7,-20,['...########...','..#arararrr#..','.#aaaarrrrrr#.','#rrrrwwwwrrrr#','#aaaaw##wrrrr#','#######w######'])
      draw(-4,-12,['###########','#rrarrrarr#','.##rrrrrr#.','...######..'])
    }else if(era>0){
      draw(-7,-21,['....#######...','..##hhmmmmd#..','.#hmmmmmdmmd#.','#lccccccgcbbb#','#bbggggggggbb#','.############.'])
    }
  }
  if(k==='archer'||k==='hunter'){
    draw(-11,-24+t,['####....','#wha##..','.##hha#.','...##ah#','.....##.'])
  }
  if(k==='warrior'||k==='raider'||k==='veilKnife'){
    line(g,ink,-5,-15,-14,-14+t,4)
    line(g,k==='raider'?p.r:k==='veilKnife'?p.a:p.c,-5,-15,-14,-14+t,2)
  }
  if(attack&&orcs.has(k))rect(g,p.a,0,-16,7,1)
}

// A new doctrine changes the old guard too. Place its crest on the rear
// cheek, with the class plume, expression and aiming hand still visible.
function regalia(g:Brush,p:Palette,team:Attire|undefined,era:number){
  const kit=uniform(team)
  const draw=(x:number,y:number,rows:string[])=>stamp(g,rows,x,y,p)
  switch(kit){
    case 'alien': {
      // Refit the standing army with a comms fin and an optical strip,
      // below the class plume and clear of the weapon hand.
      const tier=team?.gear??0,shell=hull(p.c,p.b,p.l,tier)
      stamp(g,[
        '##..................','#h##................','.#rh###.............','..#aama###########..',
        '...#msllcccccccclm#.','...#vscddddddddddv#.', '...#ek###########...','...#tk#v#ee###eje#..',
        '....#vm##########...','....#vs#............','.....##.............',
      ],-12,-22,shell)
      if(tier)stamp(g,['......#######.','...###wrrrraa#','..#rrramammaa#','..#sccdddddvs#'], -9,-22,shell)
      if(tier>1)stamp(g,['.#...','.#r#.','.#ar#','..#a#'], -9,-25,shell)
      return
    }
    case 'industry': case 'modern':
      draw(-10,-18,['.#####.','#hmmmd#','#mggmd#','#mddmd#','#mcccd#','#mcccd#','.#####.'])
      if(kit==='modern'){
        rect(g,ink,-9,-24,2,8)
        rect(g,p.y,-9,-24,2,2)
      }
      break
    case 'magic': case 'arcane': case 'mythic':
      if(kit==='mythic')draw(-13,-22,['#.......','#h#.....','#hh##...','.#mhh##.','.#hmhhm#','..#mmhm#','...##mm#','.....##.'])
      draw(-10,-20,['..#..','.#j#.','#jwj#','#hjm#','.#m#.','..#..'])
      break
    case 'horde': case 'monster': case 'savage':
      draw(-12,-22,['#......','#w#....','#mw#...','.#mww##','..#mww#','...#mm#','....###'])
      if(kit==='monster')draw(-10,-17,['#..#..#','#m#m##m','.mmdmm#','.####..'])
      break
    case 'steel':
      if(era>=2)draw(-9,-19,['.###.','#hmh#','#mam#','#mhm#','.###.'])
      break
  }
  if(team?.gear) {
    draw(-7,-20,['.##..........','#mmccccccccc#','#mdggggggggg#','#md##########','#dm#.........','.###.........'])
    if(team.gear>1)draw(-10,-23,['.#.....','##h#...','#hmm#..','.#hmm##','..#mdm#','...###.'])
  }
}

function armsFront(g:Brush,k:Role,p:Palette,n:number,pose:Pose){
  const kind=arms[k], hit=pose==='cut'||pose==='bash', up=pose==='lift', end=pose==='follow'
  const t=rhythm[n], point=hit?1:up?-1:0
  const draw=(x:number,y:number,rows:string[])=>stamp(g,rows,x,y,p)
  const grip=(x:number,y:number)=>{
    line(g,ink,4,-8,x,y,5)
    line(g,p.c,4,-8,x,y,3)
    rect(g,ink,x-2,y-2,5,5);rect(g,p.m,x-1,y-1,3,3);rect(g,p.h,x,y-1,2,1)
  }
  if(kind==='bow'){
    const x=up?14:hit?13:11,y=(up||hit?-11:-9)+Number(!up&&!hit&&n<2)
    const drawX=up?0:x-4
    for(const d of [-1,1]){
      line(g,ink,drawX,y,x-4,y+d*11,2)
      line(g,p.h,drawX,y,x-4,y+d*11)
      for(let i=0;i<=12;i++){
        const dx=x+3-Math.floor(i*i/19)
        rect(g,ink,dx-2,y+d*i,5,1)
        rect(g,k==='orcHunter'?p.w:k==='fireBow'?p.r:p.g,dx-1,y+d*i,3,1)
        rect(g,p.y,dx+1,y+d*i,1,1)
      }
      if(k==='orcHunter')line(g,p.w,x-3,y+10*d,x+3,y+13*d,2)
    }
    if(!hit&&!end){
      line(g,ink,drawX-3,y,20,y,3)
      line(g,p.w,drawX,y,20,y)
      draw(18,y-2,['##...','#h##.','#hmh#','#m##.','##...'])
      if(k==='fireBow')fire(g,20,y,n)
    }
    grip(x+1,y+1)
    if(up)grip(0,y)
    return
  }
  if(kind==='gun'||kind==='ram'){
    const big=k==='gunner'||kind==='ram'
    const y=up||hit?-10:-8, x=kind==='ram'?3*point:hit?-2:0
    grip(8+x,y)
    if(kind==='ram'){
      draw(x+1,y-5,['..##......##..#....','.#hm#####hmm##h##..','#mddttttdmmdmmmh##.','#mgggggggmmdmdmmhh#','#mtttttttmmd###md##','#mddtttttmmdmmmh##.','.#md#####mmd##h##..','..##......##..#....'])
      if(hit)star(g,22,y,gold,4)
    }else{
      rect(g,ink,x-1,y-3,big?22:20,big?8:6)
      rect(g,p.m,x+1,y-2,15,3)
      rect(g,p.d,x+1,y,11,2)
      rect(g,p.h,x+2,y-2,11,1)
      if(big){
        draw(x+3,y+1,['.######.','#dgdgdg#','#dgdgdg#','#ddgdgd#','.######.'])
        for(let j=0;j<3;j++)rect(g,j===n%3?p.y:p.m,x+15,y-2+j*2,6,1)
      }else draw(x+5,y-6,['.#####.','#mmdmh#','.#####.'])
      if(hit){
        star(g,x+22,y,p.a,5)
        rect(g,gold,-10+n,-14-n,2,3)
      }
    }
    grip(x+4,y+1)
    return
  }
  if(kind==='kit'){
    grip(8+point,-9)
    draw(4+point,-11,['....###....','.#########.','#hwwwawwww#','#wmaaaaamw#','#mmwwawwmm#','#mmdmmmddm#','.#########.'])
    if(hit||up)star(g,12,-18+t,p.a,5)
    return
  }
  if(kind==='wand'){
    const x=11+point,y=hit?-15:up?-27:-21+t
    line(g,ink,9,-2,x,y,4);line(g,p.g,9,-2,x,y,2)
    grip(10,-9-Number(up)*3)
    if(k==='mage')draw(x-4,y-6,['....#....','...#a#...','..#aha#..','.#awwaa#.','#awwaaav#','.#avaav#.','..#vav#..','...#g#...'])
    if(k==='healer')draw(x-4,y-4,['...###...','..#hwh#..','###hah###','#haaaaah#','#haaaaah#','###hah###','..#hwh#..','...###...'])
    if(k==='tempest')draw(x-5,y-6,['....####.','...#aha#.','..#aha#..','.#ahh###.','#ahhhhha#','####aha#.','..#aha#..','.#aa#....','.#a#.....'])
    if(k==='priest'||k==='wizard'){
      oval(g,ink,x,y,6,6);oval(g,p.g,x,y,5,5);oval(g,p.b,x,y,4,4)
      if(k==='priest')for(const d of [-1,1]){
        rect(g,p.y,x+7*d,y-1,2,3);rect(g,p.y,x-1,y+7*d,3,2)
      }
      star(g,x,y,p.a)
    }
    if(k==='shaman')draw(x-5,y-5,['#..######..#','#w#wwwwww#w#','#hwmmwwmmwh#','.##aa##aa##.','..#wwwwww#..','...#h##h#...','....####....'])
    if(k==='siegeMage'){
      for(const dir of [-1,1])line(g,p.g,x,y,x+dir*4,y-4,2)
      oval(g,ink,x,y-7,6,6)
      oval(g,p.v,x,y-7,5,5)
      star(g,x+t,y-7,p.a,4)
    }
    if(hit)star(g,x+7,y+1,p.a,5)
    if(up)for(const d of [-1,1])star(g,x+8*d,y+t,p.a,2)
    return
  }
  const long=kind==='spear'||kind==='fork'||kind==='javelin'
  const massive=k==='chief'||k==='overlord'||k==='giant'
  const x=massive?8:long?7:9,y=up?-15:hit||long?-10:-8
  const breath=(!hit&&!end&&!up)?t:0
  if(kind==='javelin'){
    if(hit||end){grip(hit?15:9,hit?-11:-6);return}
    if(up){
      line(g,ink,-11,-26,17,-21,3)
      line(g,p.g,-11,-26,17,-21)
      draw(14,-23,['###..','#hw##','#hhmh','#dm##','###..'])
      grip(6,-23)
      return
    }
  }
  const dx=massive ? (hit?4:up?1:5) :
    hit ? (long?18:11) : end?10 : up ? (long?8:1) : (long?6:7)+Math.round(breath*.5)
  const dy=hit ? massive?5:k==='axe'||k==='builder'?3:k==='raider'?-6:long?0:-1 :
    end?5:up?massive?-7:long?-10:-14:massive?-8:k==='pike'?-23:long?-16:-10
  const X=x+dx,Y=y+dy
  const short=kind==='knife'||kind==='sword'||kind==='cleaver'
  const back=long ? (k==='pike' ? .41 : .56) : .27
  const width=short?kind==='cleaver'?7:kind==='sword'?5:3:massive?5:3
  line(g,ink,x-dx*back,y-dy*back,X,Y,width)
  line(g,short?p.m:long?p.g:p.t,x-dx*back,y-dy*back,X,Y,width-2)
  if(short){
    const c=k==='spellblade'||k==='veilKnife'?p.a:p.h
    line(g,c,x+dx*.2,y+dy*.2,X,Y,width>3?2:1)
    line(g,gold,x+Math.round((dx-dy)*.25),y+Math.round((dy+dx)*.25),x+Math.round((dx+dy)*.25),y+Math.round((dy-dx)*.25),2)
    if(k==='raider')line(g,p.h,X,Y,X+1,Y-4,2)
    if(k==='veilKnife' && hit)for(let j=0;j<4;j++)rect(g,p.a,15-j*3,-8+j,2,1)
    if(k==='knight')star(g,X,Y,p.y,2)
    if(k==='orc'){
      for(let j=1;j<=3;j++)rect(g,p.d,X-j*dx*.15-2,Y-j*dy*.15-1,2,2)
      line(g,ink,X-2,Y-3,X+2,Y+1,2)
      line(g,p.w,X-1,Y-2,X+2,Y+1)
    }
    if(k==='spellblade')star(g,X,Y,p.a,3)
  }else if(long){
    const c=k==='drakeGuard'?gold:p.m
    line(g,ink,x+dx*.68,y+dy*.68,X,Y,5)
    line(g,ink,X,Y,X+Math.round(dx*.11),Y+Math.round(dy*.11),3)
    line(g,c,x+dx*.68,y+dy*.68,X,Y,3)
    line(g,p.h,X-dx*.31,Y-dy*.31,X+Math.round(dx*.11),Y+Math.round(dy*.11))
    if(kind==='fork')for(const d of [-1,1]){
      const headX=X+(hit?0:d*3),headY=Y+(hit?d*3:d)
      line(g,ink,X-dx*.23,Y-dy*.23,headX,headY,3)
      line(g,p.h,X-dx*.23,Y-dy*.23,headX,headY)
    }
    if(k==='guard')draw(X-6,Y+2,['#..#..','#m#h#.', '#hmhm#','#hmmmd','##md##','..##..'])
    if(k==='pike'||k==='guard'){
      const px=Math.round(x+dx*.6),py=Math.round(y+dy*.6)
      line(g,ink,px,py,px-8,py+2+breath,4)
      line(g,p.c,px,py,px-8,py+2+breath,2)
      rect(g,p.g,px-1,py-1,3,3)
    }
    if(k==='drakeGuard')fire(g,X,Y,n)
  }else if(kind==='axe'){
    draw(X-4,Y-4,['..###...#..','.#mmd###h#.','#hmmdmhhhm#','.#mmddmmmh#','..##d#ddmh#','....#.##dh#','........##.'])
  }else if(kind==='club'){
    draw(X-3,Y-4,['..####..','.##gtt#.','#gtuttt#','#gutatd#','#ttuttt#','.####d#.','..##t#..'])
  }else if(kind==='mace'){
    draw(X-4,Y-5,['...##...','.#hmhm#.','#dahham#','#hmaamh#','.#mddm#.','..#dg#..','...##...'])
  }else{
    draw(X-5,Y-4,['.###...###.','#hmm###mmh#','#hmmgggmmd#','#mmmgygmdd#','#dmmgggmdd#','###ddddd###','...#####...'])
    if(massive) {
      for(const dir of [-1,1]){
        g.save()
        g.translate(X,Y)
        g.scale(dir,1)
        draw(2,-5,['..###.','.#hmh#','#mmdm#','#dmmm#','#dggm#','#dmmd#','#dmmd#','.#mmd#','..###.'])
        g.restore()
      }
      if(hit||up)star(g,X,Y,p.a,4)
      else rect(g,p.a,X-1,Y-2,3,3)
    }
  }
  grip(x,y)
}

function offHand(g:Brush,k:Role,p:Palette,n:number,pose:Pose,crest?:readonly string[]){
  const hit=pose==='bash'||pose==='cut',up=pose==='lift'||pose==='guard',t=rhythm[n]
  const x=k==='orc'?-7:hit?0:up?-5:-6,y=k==='orc'?-6:up?-10:-8
  const draw=(dx:number,dy:number,rows:string[])=>stamp(g,rows,dx,dy,p)
  if(k==='shield'||k==='armored'){
    draw(x-5,y-5,k==='shield'?[
      '#############','#hhhhhhhhhhm#','#mlcccccccbm#','#mlcccgcccbm#','#mlccgygccbm#','#mlcccgcbbbm#','#mlcccgcbbbm#','#mcccgygcbbm#',
      '#mcccgygcbbm#','#mccbbgbbbbm#','#mccbbgbbbbm#','#mbbbbbbbbbd#','#mdddddddddd#','#############',
    ]:['..##########.','.#hmmhmmhmmm#','#dddgggggddd#','#d#########d#','#d#jjjjjjj#d#','#d#########d#','#ddddgcgcddd#','#dmcdgcgdmdm#','#dmcdgcgdmdm#','#dmcddcddmdm#','#mdddddddddm#','.###########.'])
  }else if(k==='warrior'||k==='guard'||k==='orc'){
    oval(g,ink,x,y,6,6);oval(g,p.m,x,y,5,5);oval(g,p.c,x,y,4,4);oval(g,p.g,x,y,2,2)
    rect(g,p.h,x-1,y-1,2,2)
    if(k==='guard'&&crest){
      oval(g,p.b,x,y,4,4)
      stamp(g,[...crest],x-2,y-2,{'#':p.l})
    }
    if(k==='orc'){
      for(const d of [-1,1])line(g,p.w,x-3*d,y-3,x-5*d,y-6,2)
      draw(-3,-14,['#...#..#','ww##w##w','wwffwffw','.#uuuuu#','..#####.'])
    }
  }else if(k==='warder'){
    draw(x-6,y-7,['......#......','.....#h#.....','....#hah#....','...#haach#...','..#haacbah#..','.#haacbbaah#.','#haacwwcbvah#','#haacwwcbvah#','.#haacbbaah#.','..#haacbah#..','...#haach#...','....#hah#....','.....#h#.....','......#......'])
    if(up)star(g,x,y,p.a,6)
  }else if(k==='knight'||k==='drakeGuard'){
    draw(x-5,y-4,['.###########.','#hgggggggggm#','#gmclllllbbg#','#gmcclwlbbbg#','#gccgwwygbbg#','#gcccgwybbbg#','.gmcbbybbbg#.','.#gmccgbbg#..','..#gmccbg#...','...#gmmg#....','....#gg#.....','.....##......'])
    if(k==='drakeGuard')draw(x-6,y-5,['#..#..#..#..#','#g#g##g##g#g#','.#yrrryrrry#.'])
  }else if(k==='furyAxe'||k==='veilKnife'){
    line(g,ink,x+1,y,-14,hit?-1:-13,4)
    line(g,k==='veilKnife'?p.a:p.m,x+1,y,-14,hit?-1:-13,2)
    if(k==='furyAxe')draw(-19,hit?-6:-18,['..#...###.', '.#h###dmh#','#hhmmmdhm#','#hmmd###..','#hdd##....','#hd#......','.##.......'])
  }else if(k==='wizard'||k==='siegeMage'){
    draw(-15,y-4+t,['.####..####.', '#vwww##wwwv#','#vhmmwwmmhv#','#vhwwwwwwhv#','#vhmmwwmmhv#','#vgwwggwwgv#','.##########.'])
  }else if(k==='tempest'){
    draw(-14,y-5+t,['..####.','.#hwa#.','#hha#..','.#ahhh#','..#ah#.','.#ah#..','.#a#...'])
  }else if(k==='healer'){
    draw(-12,y-3,['.#########.','#mhwwawwhm#','#mwwaaawwm#','#mhwwawwhm#','#mmwwwwwmm#','.#########.'])
  }else if(k==='shaman'||k==='priest'||k==='mage'||k==='spellblade'){
    star(g,-12,up?-17:y+t,p.a,up?5:3)
  }else if(k==='chief'||k==='overlord'||k==='giant'){
    const e=hit?-4:up?-12:-9
    draw(e-4,y-5,['...#..#..','..#w##w#.', '.#gwggwg#','#mddrrdd#','#daarard#','#dmddddm#','.##h##h#.','..#tttt#.','..######.'])
    if(k==='overlord')star(g,e,y-1,p.a,up?6:3)
  }else if(k==='axe'||k==='invader'||k==='hunter'){
    draw(-11,y-3,['..#####.','.#hmmmh#','#gmgggm#','#dcttcd#','.######.'])
  }
}

function back(g:Brush,k:Role,p:Palette,n:number,pose:Pose){
  const t=rhythm[n],lift=pose==='lift'
  const draw=(x:number,y:number,rows:string[])=>stamp(g,rows,x,y,p)
  if(cloak.has(k)){
    const x=(k==='overlord'?-14:-10)+t
    for(let i=0;i<10;i++){
      const a=-5+Math.round((x+5)*i/10),y=-11+i
      rect(g,ink,a-1,y,10,2)
      rect(g,p.b,a,y,8,1)
      rect(g,p.c,a+1,y,3,1)
      if(i===7)rect(g,k==='priest'?gold:p.l,a,y,8,1)
    }
  }
  if(k==='giant'||k==='chief'||k==='overlord'){
    draw(-11,-13,['.####################.','#hmmmyggmddddmggyhhmm#','#mdgtddttgggttddtgddm#','#ttututttttttttuutttt#','#ufufufuuuuuuuuufffff#','#uu#tttgcccccggttt#uu#','####ttgcbbbcggtttt####','...#gdbbbggbbbdgg#....','...#tttttggtttttt#....','....#############.....'])
    if(k==='overlord'){
      for(const d of [-1,1]){
        g.save();g.scale(d,1)
        draw(6,-18,['..........#', '.......###a#','....###ard#','..##rrard#.','.#rgdmrr#..','#ggdddr#...','#ddrr##....','.###.......'])
        g.restore()
      }
    }
  }
  if(k==='chief'){
    const x=-12
    line(g,ink,x,-2,x,-26,3);line(g,p.g,x,-2,x,-26)
    draw(x-8,-24+t,['..#######','.##aarrg#','#rrrrrrg#','#rw##wrg#','#r#ww#rg#','#rw##wrg#','#rrrrrrg#','.##r##rg#','..##..###'])
  }
  if(k==='medic'||k==='gunner'||k==='builder'||k==='demolisher'){
    draw(-13,-15,['.#######.','#htttttt#','#httmttt#','#hgggggg#','#mttmttt#','#mttmttt#','#mttmttt#','#ggggggg#','#ddttddd#','.#######.'])
    if(k==='medic')draw(-12,-13,['########','#hwwaww#','#wwaaaw#','#wwwaaw#','#mwwwwm#','########'])
    if(k==='gunner')for(let i=0;i<4;i++)rect(g,p.g,-12+i*2,-14,1,6)
    if(k==='demolisher')fire(g,-10,-15,n)
    if(k==='builder'){
      line(g,ink,-8,-10,-14,-23,5)
      line(g,p.g,-8,-10,-14,-23,3)
      line(g,p.y,-8,-10,-14,-23)
    }
  }
  if(k==='veilKnife'||k==='raider'){
    const edge=-15+(lift?-5:0)
    line(g,ink,-6,-11,edge,-10-t,4)
    line(g,k==='veilKnife'?p.v:p.r,-6,-11,edge,-10-t,2)
    if(k==='veilKnife')for(let j=0;j<3;j++){
      const a=(n+3*j)%8
      rect(g,j===1?p.a:p.v,-12-a,-10-a+j*3,2,2)
    }
  }
  if(arms[k]==='bow'||k==='thrower'){
    for(let i=0;i<3;i++){
      const x=-9-i*2
      line(g,ink,-4,-8,x,-22-i,3)
      line(g,p.g,-4,-8,x,-22-i)
      draw(x-1,-25-i,['#..','ww#','wh#','.##'])
    }
    draw(-12,-16,['########.','#ymggggg#','#ttttttt#','.ttgtttt#','.ttttttt#','..ttgttt#','..tttttt#','...ggggg#','...######'])
  }
  if(k==='siegeMage'||k==='wizard'||k==='overlord'||k==='warder'){
    for(let i=0;i<3;i++){
      const angle=n*Math.PI/4+i*Math.PI*2/3
      const x=Math.round(15*Math.cos(angle))
      const y=Math.round(-20+(k==='overlord'?5:7)*Math.sin(angle))-(lift && k!=='overlord'?6:0)
      if(k==='overlord')draw(x-2,y-3,['..#..','.#a#.','#awa#','#rgr#','.#a#.','..#..'])
      else star(g,x,y,p.a,lift?4:2)
    }
  }
}

// The horde's drummer alternates hands. One stick meets the hide at
// the start of the same 54-tick cycle as the expanding rally pulse.
function drum(g:Brush,p:Palette,n:number){
  stamp(g,[
    '..###########..','.##yyyyyyyyy##.','#yhwwwwwwwwwhy#',
    '#gyyyyyyyyyyyg#','#rrrrrrrrrrrrr#','#gyrrggrrggryg#',
    '#gryrggrrggyrg#','#grygrryrrgyrg#','#gggyyyyyyyggg#','.#############.',
  ],-5,-9,p)
  for(const d of [-1,1]){
    const up=5-d*Math.round(Math.cos(n*Math.PI/4)*5)
    const x=2+d*8,y=-8-Math.floor(up/3),end=2+d*(2+Math.round(up*.54))
    line(g,ink,x,y,end,-8-up,3);line(g,p.g,x,y,end,-8-up)
    stamp(g,['.###.','#hww#','#hgg#','.###.'],end-2,-10-up,p)
    stamp(g,['.####.','#huuu#','#fffu#','.####.'],x-3,y-1,p)
    if(up===0)star(g,end,-9,p.y,3)
  }
}

// Scale the completed sprite once. Scaling hundreds of individual stamps
// by a fractional amount would put translucent seams in a giant's face.
let largeBody:Brush|undefined
export function footArt(target:Brush,id:string,s:Side,pose:Pose,neutral:boolean,era:number,team:Attire|undefined,frame:number,cloth?:Cloth&{crest?:readonly string[]},loan?:Blade,pitch=0):boolean {
  const drummer=id==='warDrummer', bow=id==='raiderBow'
  const role=drummer?'invader':bow?'raider':id
  if(!Object.hasOwn(arms,role))return false
  const k=role as Role,p=palette(k,s,neutral,era,team),n=frame&7
  if(cloth) { p.c=cloth.main; p.b=cloth.shade; p.l=cloth.highlight }
  const hit=pose==='cut'||pose==='bash',rise=pose==='lift', stride=pose==='walk'||pose==='stride'||pose==='sprint'
  const t=rhythm[n]
  const big=k==='giant'||k==='overlord'||k==='chief'
  const floating=k==='wizard'||k==='tempest'||k==='overlord'
  const robes=arms[k]==='wand'
  const charge=k==='veilKnife'||k==='hunter'||k==='raider'||k==='demolisher'
  const bend=hit?2:pose==='recoil'?-2:charge||pose==='sprint'?1:0
  const bob=floating ? -3+t : stride ? (n%4===2?-1:0) :
    rise ? -1 : pose==='guard'||pose==='recoil'||(hit&&charge)||t===-2 ? 1 : 0
  const swing=stride?t:hit?2:0
  const tier=neutral?0:team?.gear??0
  const g=big ? (largeBody??=canvas(48,46)) : target
  g.save()
  if(big) {
    g.palette=target.palette
    g.clearRect(0,0,48,46)
    g.translate(24,36)
  }
  oval(g,'#14223557',0,0,big?13:10,3)
  const alien=k==='alienGuard'||k==='laser'?hull(p.c,p.b,p.l,tier):undefined
  if(!floating)for(const dir of [-1,1]){
    const x=dir*((alien?4:3)+swing),y=stride && Math.sign(rhythm[(n+2)%8])===dir ? -2 : 0
    if(alien){
      stamp(g,boot,x-3,y-6,alien)
      continue
    }
    line(g,ink,dir*3,-4,x,y-1,4)
    rect(g,ink,x-2,y-2,6,3)
    rect(g,p.t,x-1,y-2,4,2)
    rect(g,p.m,x-1,y-3,3,1)
  }
  g.translate(bend,bob)
  if(alien)alienTrooper(g,alien,k==='alienGuard',pose,n,t,!loan)
  else{
    back(g,bow?'archer':k,p,n,pose)
    if(robes){
      for(let i=0;i<9;i++){
        const w=4+Math.floor(i/2),x=charge?-2:Math.round(i*t/13)
        rect(g,ink,x-w-1,i-10,w*2+2,2)
        rect(g,k==='priest'||k==='healer'?p.w:p.b,x-w,i-10,w*2,1)
        rect(g,p.c,x-4,i-10,6,1)
        rect(g,i===7?p.g:p.a,x+1,i-10,2,1)
        if(i===7)rect(g,p.g,x-w,i-10,w*2,1)
      }
    }else{
      stamp(g,['.###########.','#mlccccccclm#','#mmcccbbcbmd#','#dlgcblcggdb#','#blcccbccbbb#','#gttttggtttg#','.##cccbbbbb#.','..#########..'],-7,-11,p)
      if(big||orcs.has(k))stamp(g,['.######.','#mghmgg#','#dcttct#','.#ufffu#','.######.'],-10,-10,p)
    }
    if(!neutral && (era>0 || tier)) {
      stamp(g,['..######.','.#hmmmmd#','#hmllllm#','#mbccccb#','.######..'],-10,-11,p)
      if(era>=2||tier>1)rect(g,p.g,-9,-9,5,2)
      if(era>=3||tier>1)stamp(g,['#....','#y##.','#hyy#','.##y#','...##'],-12,-14,p)
    }
    face(g,k,p,n,hit,era)
    if(!neutral&&core.has(k))regalia(g,p,team,era)
    // Specialist gear needs an independent silhouette. Era I already gives
    // them the plain shoulder plate, so the forge adds a riveted upper edge.
    if(tier&&!core.has(k)){
      stamp(g,['...#####.','..#hhhmm#','.#hmmlcm#','#hmdcccd#','.#mgddd#.','..#####..'],-12,-14,p)
      if(tier>1)stamp(g,['#.....','##....','#h##..','.#mm##','..#ydd','...###'],-14,-17,p)
    }
  }
  if(loan){
    const archer=loan==='glacier',x=archer?12:8,y=(rise?-11:-9)+Math.round(archer?4*Math.sin(pitch):0)
    line(g,ink,4,-8,x,y,5)
    line(g,p.c,4,-8,x,y,3)
    carry(g,loan,pose,pitch,x,y)
    if(loan==='vortex'){
      g.save();g.scale(-1,1);carry(g,loan,pose,0,7,-8);g.restore()
    }else if(!archer)offHand(g,k,p,n,pose)
  }else if (drummer) drum(g,p,n)
  else if(!alien){
    const wielder = bow?'archer':k
    armsFront(g,wielder,p,n,pose)
    offHand(g,wielder,p,n,pose,cloth?.crest)
  }
  g.restore()
  if(big){
    target.save()
    target.imageSmoothingEnabled=false
    target.drawImage(g.canvas,-32,-48,64,61)
    target.restore()
  }
  return true
}
