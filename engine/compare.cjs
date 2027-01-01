const {W,play,select,one,bits,u}=require(process.cwd()+'/engine/check.cjs'),assert=require('assert')
let lines=require('fs').readFileSync(process.argv[2] || 'results/endgames.txt','utf8').trim().split('\n')
function mini(p,o,d,e,pass=false){
 let m=bits(W.moves(p,o))
 if(!m.length)return pass?W.outcome(p,o):-mini(o,p,d,e,true)
 if(d===0)return W.evaluate(p,o,W.moves(p,o),e)
 return Math.max(...m.map(i=>-mini(...play(p,o,i),d-1,e-1)))
}
let n=0
for(let line of lines){
 const [P,O,E,V]=line.split(' '),p=BigInt(P),o=BigInt(O),e=+E,v=+V
 let r=select(p,o,e,4,6000)
 assert.equal(r.score,mini(p,o,4,e))
 r=select(p,o,e,60,6000)
 assert(r.exact)
 assert.equal(v*128+Math.sign(v)*20000,r.score)
 n++
}
console.log(n,'comparisons passed')
