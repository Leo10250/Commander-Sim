import { rect, stamp, type Brush, type Pose } from './art'

// Ceramic shells, exposed violet joints and cold reactor glass. The broad
// inlays take the owner's actual dyes, even after capture or a company swap.
export function hull(c:string,d:string,l:string,tier:number){
  return {
    '#':'#12112b', k:'#292146', v:'#493a78', s:'#796ac1', m:'#aca6f0', h:'#dde3ff', w:'#fffefa',
    b:'#09556b', t:'#10abaf', e:'#3affcd', j:'#baffef', c,d,l,
    a:tier>1?'#ffba3a':tier?'#77dcff':'#aca6f0',
    r:tier>1?'#ffe982':tier?'#ceffff':'#dde3ff',
  }
}
export type Hull=ReturnType<typeof hull>

export function glint(g:Brush,p:Hull,x:number,y:number,r:number){
  rect(g,p.e,x-r,y,2*r+1,1)
  rect(g,p.e,x,y-r,1,2*r+1)
  rect(g,p.j,x-1,y-1,3,3)
  rect(g,p.w,x-2,y,5,1)
  rect(g,p.w,x,y-2,1,5)
}

// Three hand-cut blade angles keep the inner edge and the notch intact
// when the guard levels the lance, thrusts, then drops its point.
function lance(g:Brush,p:Hull,pose:Pose,step:number){
  const thrust=pose==='cut'||pose==='bash',up=pose==='lift',down=pose==='follow'
  const x=thrust?10:up?6:8,y=up?-13:thrust?-11:-10
  const dx=thrust?10:up?6:down?7:3+Math.round(step/2),dy=thrust?0:down?3:up?-7:-10
  const X=x+dx,Y=y+dy
  for(let i=-9;i<=10;i++)rect(g,p['#'],x-1+dx*i/10,y-1+dy*i/10,3,3)
  for(let i=-8;i<=10;i++)rect(g,i<-5?p.e:p.m,x+dx*i/10,y+dy*i/10,1,1)
  if(thrust){
    stamp(g,[
      '...####.........','..#raae#####....','.##kktejjjje###.','#aeetewwwwwwjje#',
      '.##s#teeeett###.','..#sve#######...','..###...........',
    ],X-3,Y-3,p)
    rect(g,p.j,X+1,Y-4,6,1)
    rect(g,p.t,X-4,Y+4,11,1)
  }else if(down){
    stamp(g,[
      '..####......','.#rahh##....','.#kkeewe##..','#aeetewwje##',
      '.#sv##teejj#','.###..###tee','.........###',
    ],X-2,Y-2,p)
  }else if(up){
    stamp(g,[
      '...........##','.........#ej#','.......##ejj#','......#ejjwt#','.....#ejwwt#.',
      '..###ejwwt#..','..#ra#jwt#...','...#akeet##..','..#eat##vs#..','..#st#.##s#..','...##....##..',
    ],X-4,Y-8,p)
    glint(g,p,X+3,Y-5,4)
  }else{
    stamp(g,[
      '.......##','......#j#','.....#je#','....#jwe#','...#jwet#','...#jwt#.','..#ejwt#.',
      '..#ewt#.','.#rewt#.','.#ake##.','#at#vs#.','.#ek#s#.','.#sv##..','..##....',
    ],X-3,Y-11,p)
  }
  stamp(g,['.#####.','#hrram#','#msssv#','#vk#kv#','.#####.'],x-3,y-2,p)
}

function rifle(g:Brush,p:Hull,pose:Pose,f:number){
  const fire=pose==='cut'||pose==='bash',up=pose==='lift'||pose==='guard'
  const recoil=pose==='follow'
  const x=fire?-4:up?0:recoil?-3:-1,y=fire||up?-15:recoil?-14:-13
  stamp(g,[
    '.........#####..............','........#rraav#...#####.....','..#######ktttk####hrrra##...',
    '.#whhhmaa#####whhmmmaass##..','#hmmcccdddkssv###########...',
    '#scccdd##k#beejeeetttttte...','.#d##v#eeek###########kk#...',
    '..##.##vbv#smmmmsssvvaa##...','......#kkvv#####vvv#####....','.......####.....###.........',
  ],x,y,p)
  stamp(g,['.####.','#mhmv#','#svsk#','.####.'],x+1,y+7,p)
  stamp(g,['.####.','#rams#','#kvvk#','.####.'],x+13,y+7,p)
  rect(g,p.w,x+13+f,y+5,3,1)
  if(up)glint(g,p,x+25,y+5,3+(f&1))
  if(recoil){
    rect(g,p.e,x+24,y+5,4,1)
    rect(g,p.j,x+29,y+4,2,1)
  }
  if(fire){
    stamp(g,['...ee.....','..ejjjee..','jjwwwwwwjj','..ejjjee..','...ee.....'],x+24,y+3,p)
    glint(g,p,x+27,y+5,6)
  }
}

export const boot=[
  '.####...','#kvsv#..','#mhhm#..','#sssv##.','#kaavmh#','#vkkvsv#','#######.',
]

// Leave the hand free when a captain borrows a named weapon.
export function alienTrooper(g:Brush,p:Hull,guard:boolean,pose:Pose,f:number,step:number,armed:boolean){
  if(guard){
    stamp(g,[
      '........####','.....###lcc#','...##llcccd#','..#lcccdd##.','.#ccddd##...','#dd##dc#....','##..#d#.....','....##......',
    ],-16,-12+Math.round(step/2),p)
  }else{
    stamp(g,[
      '..###...','.#rrm#..','.#asv#..','#hkvk##.','#m#je#v#','#s#ee#v#','#v#tt#k#','#v#bt#k#',
      '#k###vv#','.#smmvs#','.#kkvv#.','..####..',
    ],-12,-17,p)
  }
  stamp(g,[
    '...###########..','..#hmmmmhrrahm#.', '.#msvkkhrravsm#.', '.#svcd#jet#dcv#.',
    '..#kcc#etb#cv#..','..#skdc###dvk#..','.#ma#vksskv#am#.','.#sk#cdvvdc#ks#.',
    '.##..#dccd#..##.','......####......',
  ],-8,-13,p)
  if(guard){
    stamp(g,[
      '##....................','#h##...........##.....','.#rh##........#h#.....',
      '.#raah########rm#.....','..#raamwhhhhmra##.....','...#aamwhmmmaash#.....',
      '...#sm#llccccdmmm#....','...#mk#ccc#msvccm#....','...#sv#ddk####sv##....',
      '...#v#ek#tejje##ee#...','...#k#t#vk#teeeet##...', '....###msk###bb##v#...',
      '......#hsvv#smmsv#....','.......#svk#kssv#.....','........########......',
    ],-10,-26,p)
    stamp(g,[
      '....#####.','...#wrrhm#','..#hrmllcm#','.#mllllcv#.', '#mcccccv#..',
      '#acdddv#...','#av##kk#...', '.#v#smv#...', '..##vk#....','....##.....',
    ],-12,-14,p)
    if(armed)lance(g,p,pose,step)
  }else{
    stamp(g,[
      '.......#######....','.....##whhhhhm##..','...##whhmmmaaaam#.','..#hmllcccccccdm#.',
      '##hmsccdddkk#####.','#msvddd###btteee##','.###v#keejjjjjjt#.', '...#s#tk#tttttb#..',
      '...#mvkvs######...', '....#skvvaamm#....','.....#k##vsv#.....','......######......',
    ],-9,-23,p)
    stamp(g,[
      '...####..','..#wrrm#.','.#hmlccm#','#mlccccv#','#scccdd#.','.#ddv##..','..#msv#..','...###...',
    ],-10,-13,p)
    if(armed)rifle(g,p,pose,f)
  }
}
