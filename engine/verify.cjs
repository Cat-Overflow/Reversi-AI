const {make,W,select,bits,one,u,start,play}=require('./check.cjs'),assert=require('assert')
let seed=93847713
function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
function slow(p,o){
 let out=[]
 for(let i=0;i<64;i++){
  if((p|o)&one(i))continue
  let f=0n
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
   if(!dx&&!dy)continue
   let cap=0n
   for(let x=(i&7)+dx,y=(i>>3)+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy){
    let bit=one(y*8+x)
    if(o&bit)cap|=bit
    else{if(p&bit)f|=cap;break}
   }
  }
  if(f)out.push([i,f])
 }
 return out
}
function brute(p,o,pass=false){
 const m=slow(p,o)
 if(!m.length)return pass?bits(p).length-bits(o).length:-brute(o,p,true)
 return Math.max(...m.map(([i,f])=>-brute(o^f,p|f|one(i))))
}
let exact=0,positions=0,passes=0
for(let g=0;g<80;g++){
 let [p,o]=start
 for(let e=60;e;e--){
  let list=slow(p,o)
  assert.deepEqual(bits(W.moves(p,o)),list.map(z=>z[0]))
  if(!list.length){[p,o]=[o,p];list=slow(p,o);if(!list.length)break;passes++}
  for(let [i,f] of list)assert.equal(u(W.flips(p,o,one(i))),f)
  if(e>7){
   const transform=b=>bits(b).reduce((a,i)=>a|one(((i&7)*8+(i>>3))^7),0n)
   const a=transform(p),b=transform(o)
   assert.equal(W.evaluate(p,o,W.moves(p,o),e),W.evaluate(a,b,W.moves(a,b),e))
  }
  positions++
  if(e===6){
   const res=select(p,o,e,60,20000),v=brute(p,o)
   assert.equal(res.score,v*128+Math.sign(v)*20000)
   assert.equal(v,-brute(...play(p,o,res.move)))
   exact++
  }
  ;[p,o]=play(p,o,list[random(list.length)][0])
 }
}
console.log({positions,passes,exact})
