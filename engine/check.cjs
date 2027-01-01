const fs=require('fs'),assert=require('assert')
const make=()=>require('../dist/core.js')(fs.readFileSync('dist/reversi.wasm'),fs.readFileSync('dist/weights.bin'))
const {engine:W,select,bits,one,u}=make()
const start=[0x810000000n,0x1008000000n]
function play(p,o,i){
 const x=one(i),f=u(W.flips(p,o,x))
 return [o^f,p|f|x]
}
function perft(p,o,d){
 if(!d)return 1
 let m=bits(W.moves(p,o))
 if(!m.length)return W.moves(o,p)?perft(o,p,d-1):1
 return m.reduce((a,i)=>a+perft(...play(p,o,i),d-1),0)
}
module.exports={make,W,select,bits,one,u,start,play}
if(require.main===module){
for(let d=1;d<=7;d++)assert.equal(perft(...start,d),[1,4,12,56,244,1396,8200,55092][d])
console.log('perft passed')
let [p,o]=start
for(let i=0;i<50;i++){
 let m=bits(W.moves(p,o));if(!m.length){[p,o]=[o,p];m=bits(W.moves(p,o))}
 if([0,18,35,45,48].includes(i))console.log(i,select(p,o,60-i,60,1400))
 ;[p,o]=play(p,o,m[(i*77+57)%m.length])
}
}
