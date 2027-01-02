// Icons share a sixteen-pixel grid with the soldier sprites.
const glyphs = {
  fling: 'M10 1h4v1h1v3h-1v1h-4V5H9V2h1zM3 3h2v2h2v1h2v2h2V7h3v2h-1v2h2v3h-3v-2H9v2H7v2H4v-3h2v-2H5V9h2V8H4V7H3zM0 8h3v2H0zm0 4h4v1H0z',
  boulder: 'M9 1h4v1h2v2h1v5h-2v2H9V9H7V4h2zM9 4v2h2V4h2V3h-3v1zM1 9h1V8h1V7h1V6h2v2H5v1H4v1H3v1H1zm2 5h1v-1h1v-1h1v-1h2v2H7v1H6v1H3z',
  stomp: 'M4 1h6v6h3v1h2v3H3V8h1zM1 12h6l-2 2H2v1H0v-2h1zm9 0h4v1h2v2h-4v-1h-2zM8 12h1v4H6z',
  horn: 'M2 5h3v2h2V6h2V5h1V3h1V2h2v2h1v3h1v3h1v2h-3v-1h-3v-1H8v3H7v1H4v-1H3V9H1V6h1zM5 9v3h1V9z',
  create: 'M1 3h2v2h2V3h2v4h2V3h2v2h2V3h2v5h-1v5h1v2H9v-4H7v4H1v-2h1V8H1V3zm2 5v2h2V8zm8 0v2h2V8zM7 1h5v2H9v3H7z',
  join: 'M6 1h8v14H6v-2h6V3H6zM4 4h2v1h1v1h1v1h2v2H8v1H7v1H6v1H4v-2h1V9H0V7h5V6H4z',
  solo: 'M1 1h3v1h1v1h1v1h1v1h1v1h1v1h1V6h1V5h2v2h-1v1h-1v2h1v1h1v1h2v3h-3v-2h-1v-1h-1v-1H8v1H7v1H5v-2h1v-1h1V9H6V8H5V7H4V6H3V5H2V4H1zM15 1v3h-1v1h-1v1h-1V5h-2v1H9V4h1V3h1V2h1V1zM3 9h2v1H4v3H3v2H0v-3h2v-1h1z',
  book: 'M0 2h6v1h4V2h6v11h-6v1H6v-1H0zm2 2v7h4v1h1V5H6V4zm12 0h-4v1H9v7h1v-1h4z',
  sound: 'M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zm9-1h1v1h1v4h-1v1h-1zm2-3h1v1h1v2h1v6h-1v2h-1v1h-1v-2h1v-2h1V6h-1V4h-1z',
  mute: 'M1 6h3V5h1V4h1V3h2v10H6v-1H5v-1H4v-1H1zm9-1h2v2h1V5h2v2h-1v2h1v2h-2V9h-1v2h-2V9h1V7h-1z',
  fullscreen: 'M1 1h5v2H3v3H1zm9 0h5v5h-2V3h-3zM1 10h2v3h3v2H1zm12 0h2v5h-5v-2h3z',
  windowed: 'M4 1h2v5H1V4h3zm6 0h2v3h3v2h-5zM1 10h5v5H4v-3H1zm9 0h5v2h-3v3h-2z',
  x: 'M2 2h2v1h1v1h1v1h1v1h2V5h1V4h1V3h1V2h2v2h-1v1h-1v1h-1v1h-1v2h1v1h1v1h1v1h1v2h-2v-1h-1v-1h-1v-1H9v-1H7v1H6v1H5v1H4v1H2v-2h1v-1h1v-1h1V9h1V7H5V6H4V5H3V4H2z',
  arrow: 'M5 3h2v1h1v1h1v1h1v1h1v2h-1v1H9v1H8v1H7v1H5v-2h1v-1h1V9h1V7H7V6H6V5H5z',
  check: 'M1 8h2v1h1v1h2V9h1V8h1V7h1V6h1V5h1V4h1V3h2v3h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7v1H4v-1H3v-1H2v-1H1z',
  copy: 'M5 1h9v11h-2V3H5zm-3 3h9v11H2zm2 2v7h5V6z',
  people: 'M5 2h5v1h1v4h-1v1H5V7H4V3h1zm-1 8h7v1h2v4H2v-4h2z',
  menu: 'M2 2h12v3H2zm0 5h12v2H2zm0 4h12v3H2z',
  heart: 'M2 3h4v1h1v1h2V4h1V3h4v1h1v6h-2v1h-1v1h-2v1H9v1H7v-1H6v-1H4v-1H3v-1H1V4h1z',
  bolt: 'M8 1h5v1h-1v1h-1v1h-1v1H9v2h4v2h-1v1h-1v1h-1v1H9v1H8v1H7v1H5v-2h1v-2h1V9H3V7h1V6h1V5h1V4h1V3h1z',
  follow: 'M6 1h4v1h1v4h-1v1H6V6H5V2h1zM5 9h6v1h2v2H3v-2h2zM1 4h2v4H1zM0 9h3v1H2v2H0zM13 4h2v4h-2zm0 5h3v3h-2v-2h-1z',
  hold: 'M2 1h2v1h11v1h-1v1h-1v2h1v1h1v1H4v7H2zm5 3v2h3V4z',
  charge: 'M1 3h3v1h1v1h1v1h1v1h1v2H7v1H6v1H5v1H4v1H1v-2h1v-1h1V9h1V7H3V6H2V5H1zm7 0h3v1h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v1H8v-2h1v-1h1V9h1V7h-1V6H9V5H8z',
  globe: 'M5 1h6v1h2v2h2v8h-2v2h-2v1H5v-1H3v-2H1V4h2V2h2zm2 2v4h2V3zm0 6v4h2V9zM3 7h2V4H4v1H3zm8-3v3h2V5h-1V4zM3 9v2h1v1h1V9zm8 0v3h1v-1h1V9z',
} as const
export type Glyph = keyof typeof glyphs
export function icon(id: Glyph) {
  return `<svg class="ico ${id}" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" fill-rule="evenodd" d="${glyphs[id]}"/></svg>`
}

const sigils = {
  shot:[
    '......#.........','.....#y##.......','......#yy##.....','.......#gwy#....','.....#g#.#y#....','....#g#...#y#...','...#g#.....#y#..','..#g#......#g#..','##w#########g###','#wwwwwwwwwwwwwy#','##w#########g###','..#g#......#y#..','...#g#....#y#...','....#g#..#y#....','.....#g##g#.....','......###.......'
  ],
  attack: [
    '............###.','...........#ww#.', '..........#wws#.', '.........#wwss#.', '........#wwss#..', '...#...#wwss#...', '..#g#.#wwss#....', '..#yg#wwss#.....','...#ygwss#......','....#ygs#.......','...#b#yg#.......','..#b#.#yg#......','.#g#...##.......','.#y#............','..#.............',
  ],
  block: ['......####......','...###gyyg###...','.##gyywwwwyyg##.', '.#ygccllllcggy#.', '.#wglccllccbgw#.','.#wglcgyygcbgw#.','..#ygcgyygcgy#..','..#ygclgybcgy#..','..#ygclgybcgy#..','...#yglgybgy#...','...#gylllbgg#...','....#gyllgg#....','.....#gygg#.....','......#gg#......','.......##.......'],
  dash: ['................','..........w.....','.........ww.....','.....lllwww..l..','...lllcwwww.lw..','......cwwwwlww..','...cccwccwwww...','......wwwwwwl...', '..llwwwwlwwl....','...wwwllcwl.....','.wwllcc.wl......','..lcc..wl.......','..c...wl........','.....w..........','................'],
  bash: ['...........yy...','........y.y..y..','....####.w..y...','...#ygg#..yy....','...#wgcb#.w..ww.','..##wglb#..yw...','..#swglb#..wyy..','.##swglb#..wwwy.','.#dswglb#..wyy..','.###wglb#..yw...','...#ygcb#.w..ww.','....#gg#..yy....','.....##..w..y...','........y.y..y..','...........yy...'],
  rush: ['................','.......y........','..o...yyw.......','....oyywwy......','.....gywwwy.....','....o..ywwwy....','..g..gggwwwwy...','gyyyyywwwwwwwy..','..g..gggwwwwy...','....o..ywwwy....','.....gywwwy.....','....oyywwy......','..o...yyw.......','.......y........','................'],
  horn: ['............#...','...........#y#..','..........#ww#..','........##gyg#..','......##yygwyg#.','.....#wyggygyg#.','....#wygygbyyg#.','...#wygyb##byyg#','...#ygyb#..###g#','..#wygb#......#.','..#gyb#.........','.#wyb#..........','#gwg#...........','#gyg#...........','.##.............'],
}
const palette: Record<string,string> = { '#':'#0a1028',y:'#ffdb65',g:'#ec932e',w:'#fffbe5',s:'#9cbada',d:'#5374a0',l:'#85e6ff',c:'#3d95ed',b:'#784044',o:'#ff572b' }
export type Sigil = keyof typeof sigils
export function sigil(id: Sigil) {
  return `<svg class="sigil" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">${sigils[id].map((row,y) =>
    [...row].map((k,x) => k === '.' ? '' : `<path fill="${palette[k]}" d="M${x} ${y}h1v1h-1z"/>`).join('')).join('')}</svg>`
}

export const crown = `<svg class="crown" viewBox="0 0 44 22" aria-hidden="true" shape-rendering="crispEdges">
<path fill="#080e28" d="M2 3h5v2h3v2h3v2h2V7h2V5h2V2h2V0h2v2h2v3h2v2h2v2h2V7h3V5h3V3h5v6h-2v5h-2v7H6v-7H4V9H2z"/>
<path fill="#a9491e" d="M4 5h2v2h4v2h2v2h4V9h2V7h2V4h4v3h2v2h2v2h4V9h2V7h4V5h2v4h-2v5h-2v5H8v-5H6V9H4z"/>
<path fill="#ffb629" d="M4 5h2v2h3v2h3v2h4V9h2V7h2V4h4v3h2v2h2v2h4V9h3V7h3V5h2v3h-2v5h-2v2H8v-2H6V8H4zM9 16h26v2H9z"/>
<path fill="#fff1a5" d="M4 5h2v2H4zM20 4h4v3h-4zM6 8h2v5H6zM9 16h10v1H9zM10 11h2v2h-2zM38 5h2v2h-2zM18 8h2v2h-2z"/>
<path fill="#893527" d="M21 8h2v1h2v4h-2v1h-2v-1h-2V9h2z"/>
<path fill="#ed443b" d="M21 9h2v4h-2zM20 10h4v2h-4z"/><path fill="#ffd9b0" d="M21 9h1v2h-1z"/></svg>`
