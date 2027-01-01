const u=x=>BigInt.asUintN(64,x),one=i=>1n<<BigInt(i), indexOfBit=b=>u(b).toString(2).length-1
function bits(mask){
  let list=[]
  for(let m=u(mask);m;m&=m-1n)list.push(indexOfBit(m&-m))
  return list
}
function initEngine(binary,weights){
  let until=Infinity
  const timeout={}
  const engine=new WebAssembly.Instance(new WebAssembly.Module(binary),{env:{tick(){if(performance.now()>=until)throw timeout}}}).exports
  const mem=new Uint8Array(engine.memory.buffer), nodes=new Uint32Array(mem.buffer,0,1), zones=new BigUint64Array(mem.buffer,256,64)
  if(weights.byteLength!==1455276)throw Error('Incomplete pattern weights')
  mem.set(new Uint8Array(weights),65536)
  for(let i=0;i<64;i++)zones[i]=0x0f0f0f0fn<<BigInt(i&36)
  function select(p,o,e,limit,millis,update=()=>{}){
    const start=performance.now(),legal=bits(engine.moves(p,o))
    until=start+millis
    nodes[0]=0
    let result={move:legal[0]??-1,depth:0,score:0,exact:false}
    if(!legal.length)return result
    let max=Math.min(e,limit)
    for(let depth=Math.min(2,e);depth<=max;depth++){
      if(e<=16&&max===e&&depth>Math.max(6,e-4))depth=e
      try{
        let a=-100000,b=100000
        if(depth>=5&&depth<e){a=result.score-380;b=result.score+380}
        let v=engine.search(p,o,e,depth,a,b,0)
        if(v<=a||v>=b)v=engine.search(p,o,e,depth,-100000,100000,0)
        const move=legal.length===1?legal[0]:indexOfBit(engine.best(p,o))
        if(!legal.includes(move))throw Error('Illegal engine move')
        result={move,depth,score:v,exact:depth===e,nodes:nodes[0],elapsed:Math.round(performance.now()-start)}
        update(result)
        if(performance.now()>=until)break
      }catch(ex){if(ex!==timeout)throw ex;break}
    }
    until=Infinity
    return {...result,nodes:nodes[0],elapsed:Math.round(performance.now()-start)}
  }
  return {engine,select,bits,one,u}
}
if(typeof module!=='undefined')module.exports=initEngine
