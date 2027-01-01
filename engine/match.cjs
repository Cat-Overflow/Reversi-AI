const {make,W,select,bits,one,u,start,play}=require('./check.cjs')
let seed=837895
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
function mobility(p,o,d,a,b,prev=false){
 const m=bits(W.moves(p,o))
 if(!m.length)return prev?[1000*(bits(p).length-bits(o).length)]:[-mobility(o,p,d,-b,-a,true)[0]]
 if(!d){
  const h=0x8100000000000081n,v=0xff818181818181ffn,x=0x42000000004200n
  const diff=mask=>bits(p&mask).length-bits(o&mask).length
  return [150*diff(h)+8*diff(v)-32*diff(x&W.adj(~(p|o)&h))+12*(m.length-bits(W.moves(o,p)).length)-4*diff(W.adj(~(p|o)))]
 }
 let best=-1e9,j
 for(const i of m){
  const val=-mobility(...play(p,o,i),d-1,-b,-a)[0]
  if(val>best){j=i;best=val}
  a=Math.max(a,val)
  if(a>=b)break
 }
 return [best,j]
}
let results=[0,0,0],total=0
for(let g=0;g<+process.argv[2];g++){
 let [p0,o0]=start
 for(let i=0;i<10;i++){
  let m=bits(W.moves(p0,o0))
  if(!m.length)throw Error('opening pass')
  ;[p0,o0]=play(p0,o0,m[rand(m.length)])
 }
 for(let color=0;color<=1;color++){
  let [p,o]=[p0,o0],turn=color
  for(let e=50;e>0;e--){
   let m=bits(W.moves(p,o));if(!m.length){
    if(!W.moves(o,p))break
    ;[p,o]=[o,p]; turn^=1
   }
   let i=turn?mobility(p,o,4,-1e9,1e9)[1]:select(p,o,e,e<=12?e:8,2000).move
   ;[p,o]=play(p,o,i);turn^=1
  }
  const diff=(turn?-1:1)*(bits(p).length-bits(o).length)
  results[1-Math.sign(diff)]++;total+=diff
  console.log(g,color,diff,results,total)
 }
}
