importScripts('core.js')
const ready=Promise.all(['reversi.wasm','weights.bin'].map(async url=>(await fetch(url)).arrayBuffer())).then(([binary,weights])=>initEngine(binary,weights))
let previous=-1
onmessage=async({data:{p,o,e,level,id}})=>{
 try{
  const {select,engine}=await ready
  const [depth,ms]=[[2,150],[5,420],[e<=17?e:11,1300],[e<=19?e:18,5000]][level]
  if(previous>level)new Uint8Array(engine.memory.buffer,2097152).fill(0)
  previous=level
  const result=select(p,o,e,depth,ms,r=>postMessage({id,r,done:false}))
  if(level===0&&e>5&&Math.random()<.35){
    const opts=bits(engine.moves(p,o))
    result.move=opts[Math.floor(Math.random()*opts.length)]
    result.random=true
  }
  postMessage({id,r:result,done:true})
 }catch(error){postMessage({id,error:String(error)})}
}
