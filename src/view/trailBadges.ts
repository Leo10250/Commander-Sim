// The same little woodcuts appear in the ledger and on the map.
const cuts=[
  [['#b43a39','M9 1h6v3h3v3h2v4h2v8h-3v3H5v-3H2v-8h2V7h2V4h3z'],['#ff8147','M9 3h6v3h3v5h2v6h-3v3H7v-2H5v-7h1V7h3z'],['#ffe4a2','M9 4h4v4h-3v4H7V8h2zM5 15h5v3H5zM16 12h4v3h-4z'],['#8b2b35','M10 14h3v-3h3v5h-3v4h-3z']],
  [['#8650c0','M2 6h3v3h3v2h2V6h2V3h2v3h2v5h2V9h2V6h3v5h-2v7H4v-7H2zM4 19h17v2H4z'],['#ddc1ff','M1 5h3v3h2v3H4v4H3v-4H1zM10 7h2V3h2v4h2v5h-6zM19 9h2V5h2v6h-2v4h-2zM5 15h15v2H5zM5 19h15v2H5z'],['#73f4ff','M11 12h4v4h-4zM12 1h2v3h-2z']],
  [['#912541','M2 7h20v13H2z'],['#ffce79','M1 6h22v4H1zM1 18h22v3H1zM4 10h2v8H4zM11 10h2v8h-2zM18 10h2v8h-2z'],['#fff6c4','M3 5h18v2H3zM1 1h5v2H1zM6 3h4v2H6zM17 3h5v2h-5z'],['#fc5741','M2 11h2v6H2zM6 11h5v3H6zM13 11h5v3h-5z']],
  [['#307097','M2 8h6v4h8V8h6v13H2z'],['#81ebdc','M1 6h2v2h2V6h3v5H7v8h3v-5h4v5h3v-8h-1V6h3v2h2V6h2v5h-2v10h-6v-5H9v5H3V11H1z'],['#ffde85','M11 1h10v2h-2v2h2v1h-8v6h-2z']]
  ,[['#64339b','M2 1h3v4h5V2h4v3h5V1h3v9H2zM4 10h16v9H4zM7 19h10v4H7z'],['#f7e6c7','M4 9h16v8h-4v4h-2v-3h-2v3h-2v-3H9v3H7v-4H4z'],['#212142','M5 11h6v4H6zM13 11h6l-1 4h-5z'],['#6afacb','M7 12h3v2H7zM14 12h3v2h-3zM4 6h16v2H4zM11 2h2v3h-2z']]
  ,[['#58617c','M3 9h18v9h-3v4H6v-4H3zM1 14h4v6H1zM19 14h4v6h-4z'],
    ['#c5d1c5','M2 8h3v2h3V8h3v2h2V8h3v2h3V8h3v5H2zM6 13h12v5h-2v3H8v-3H6z'],
    ['#21213b','M6 14h12v4H6zM10 20h4v2h-4z'],
    ['#cafa65','M7 15h4v2H7zM13 15h4v2h-4zM1 10h3v2h2v2H1zM18 12h2v-2h3v4h-5z'],
    ['#ffbd59','M11 1h7v2h-1v1h1v1h-5v5h-2zM5 6h4v3H5zM15 6h4v3h-4z']]
  ,[['#596898','M7 5h10v2h2v3h3v2h2v4h-4v2H4v-2H0v-4h2v-2h3V7h2z'],
    ['#3bd1ee','M9 3h6v2h2v2h1v4H6V7h1V5h2zM7 17h10v2h-2v2h-2v2h-2v-2H9v-2H7z'],
    ['#b6fffe','M9 4h5v2h-3v2H9v2H7V7h2zM3 10h18v2H3zM11 17h2v3h-2z'],
    ['#1b2151','M0 13h24v2h-4v2H4v-2H0z'],
    ['#ffce81','M3 13h3v2H3zM10 13h4v2h-4zM18 13h3v2h-3z']]
  ,[['#a7545e','M9 4h6v2h3v3h2v6h-2v3h-3v2H9v-2H6v-3H4V9h2V6h3z'],
    ['#ffb45f','M11 0h2v5h-2zM11 19h2v5h-2zM0 11h5v2H0zM19 11h5v2h-5zM9 5h6v2h2v2h2v6h-2v2h-2v2H9v-2H7v-2H5V9h2V7h2z'],
    ['#361e51','M9 7h6v2h2v6h-2v2H9v-2H7V9h2z'],
    ['#ffebad','M3 3h3v3H3zM18 3h3v3h-3zM3 18h3v3H3zM18 18h3v3h-3zM11 8h2v3h2v2h-2v3h-2v-3H9v-2h2z']]
  ,[['#763c5f','M5 4h14v16h-6l-1 3-2-3H5z'],
    ['#ffe7a7','M4 1h2v22H4zM3 3h18v2H3zM18 1h2v22h-2z'],
    ['#ec6997','M6 5h12v13h-2v2h-2v1h-4v-1H8v-2H6z'],
    ['#422040','M6 6h2v10h2v2h4v-2h2V6h2v12h-2v2h-2v1h-4v-1H8v-2H6z'],
    ['#fff0b5','M11 7h2v2h2v2h-2v5h-2v-5H9V9h2zM6 6h2v2H6zM16 6h2v2h-2z']]
  ,[['#91514a','M1 5h22v15H1z'],
    ['#fdc269','M1 4h22v14H1z'],
    ['#fff3bd','M2 4h20v3h-3v2h-3v2H8V9H5V7H2zM2 17v-2h3v-2h3v2H6v2zM22 17v-2h-3v-2h-3v2h2v2z'],
    ['#b63a47','M9 9h6v2h1v4h-2v2h-4v-2H8v-4h1z'],
    ['#ff7560','M10 10h4v2h-2v2h-2z']]
] as const
export const badge=(i:number)=>'<svg aria-hidden="true" viewBox="0 0 24 24" shape-rendering="crispEdges">'+cuts[i].map(([c,p])=>'<path fill="'+c+'" d="'+p+'"/>').join('')+'</svg>'
export const glyphs=()=>cuts.map(a=>a.map(([c,p])=>({c,path:new Path2D(p)})))
