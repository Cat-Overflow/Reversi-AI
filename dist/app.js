'use strict'
const $=id=>document.getElementById(id), nameOf=i=>'ABCDEFGH'[i%8]+(1+(i>>3)), sideName=s=>s===1?'黑棋':'白棋'
const start=()=>{let board=Array(64).fill(0);board[28]=board[35]=1;board[27]=board[36]=-1;return {board,turn:1,i:-1,flips:[]}}
let historyList=[start()],human=1,level=2,sound=true,hint=-1,task=null,worker=null,seq=0,last=null,toastTimer,autoTimer,ctx
const current=()=>historyList.at(-1)
const counts=b=>[b.filter(x=>x===1).length,b.filter(x=>x===-1).length]
const names=['入门','标准','高手','大师']
const dialog=$('dialog'),panel=$('content')
function legal(board,turn){
 const result=new Map()
 if(!turn)return result
 for(let i=0;i<64;i++){
  if(board[i])continue
  let flips=[]
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   if(!dx&&!dy)continue
   let line=[]
   for(let x=i%8+dx,y=(i>>3)+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy){
    let j=8*y+x
    if(board[j]===-turn)line.push(j)
    else{if(board[j]===turn)flips.push(...line);break}
   }
  }
  if(flips.length)result.set(i,flips)
 }
 return result
}
function initAudio(){
 if(sound&&!ctx)try{ctx=new AudioContext()}catch{}
 if(ctx?.state==='suspended')ctx.resume().catch(()=>{})
}
document.addEventListener('pointerdown',initAudio)
function clickSound(){
 if(!ctx||!sound)return
 const t=ctx.currentTime,g=ctx.createGain(),osc=ctx.createOscillator()
 osc.type='triangle';osc.frequency.setValueAtTime(580,t);osc.frequency.exponentialRampToValueAtTime(135,t+.055)
 g.gain.setValueAtTime(.22,t);g.gain.exponentialRampToValueAtTime(.001,t+.066)
 osc.connect(g).connect(ctx.destination);osc.start(t);osc.stop(t+.07)
}
const cells=Array.from({length:64},(_,i)=>{
 let b=document.createElement('button')
 b.className='cell';b.onclick=()=>{if(current().turn===human)play(i)}
 $('board').append(b)
 return b
})
const position=(x,y,content,cls='')=>{
 const span=document.createElement('span')
 span.className=cls;span.textContent=content;span.style.left=x+'%';span.style.top=y+'%';$('coords').append(span)
}
for(const n of [2.8,97.2])for(let i=0;i<8;i++){
 let t=5.55+(i+.5)*88.9/8
 position(t,n,'ABCDEFGH'[i]);position(n,t,i+1)
}
for(const x of [27.775,72.225])for(const y of [27.775,72.225])position(x,y,'','star')
const disc=(s,extra='')=>'<i class="disc '+(s===1?'dark':'light')+' '+extra+'"></i>'
function toast(msg,ms=2200){
 clearTimeout(toastTimer);$('toast').hidden=!msg;$('toast').textContent=msg
 if(msg)toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
function describe(r){
 if(!r)return current().turn?'可落子 '+legal(current().board,current().turn).size+' 处':'对局结束'
 if(r.error)return '引擎未加载，已启用备用策略'
 if(!r.depth)return 'AI '+nameOf(r.move)+' · 已达时限'
 const head=(r.kind==='hint'?'提示 ':'AI ')+nameOf(r.move)
 if(r.random)return head+' · 入门随机着法'
 return head+' · '+(r.exact?'已算至终局':r.depth+' 层搜索')
}
function updateInfo(){
 const txt=task?(task.kind==='hint'?'分析中':'思考中')+(task.r?' · '+task.r.depth+' 层':'…'):describe(last)
 $('info').textContent=txt
}
function render(animate=false){
 const {board,turn,i,flips}=current(),moves=legal(board,turn),mine=human===turn,[black,white]=counts(board)
 $('board').classList.toggle('whiteTurn',turn===-1)
 cells.forEach((cell,k)=>{
  const ok=mine&&moves.has(k),piece=board[k]
  cell.disabled=!ok
  cell.className='cell'+(ok&&$('show').checked?' legal':'')+(k===i?' last':'')+(ok&&hint===k?' hint':'')
  const fx=animate?(i===k?'place':flips.includes(k)?'flip':''):''
  if(cell.dataset.piece!==String(piece)||fx){
   cell.innerHTML=piece?disc(piece,fx):''
   cell.dataset.piece=piece
  }
  cell.setAttribute('aria-label',nameOf(k)+(piece?' '+sideName(piece):ok?' 可落子，翻转 '+moves.get(k).length+' 子':' 空位'))
 })
 $('blackCount').textContent=black;$('whiteCount').textContent=white
 $('blackWho').textContent=human===1?'你':'AI';$('whiteWho').textContent=human===-1?'你':'AI'
 $('round').textContent=turn?'第 '+historyList.length+' 手':'共 '+(historyList.length-1)+' 手'
 $('status').textContent=!turn?(black===white?'平局':(black-white)*human>0?'你赢了':'AI 获胜'):mine?'轮到你落子':'AI 思考中'
 $('status').classList.toggle('busy',!!turn&&!mine)
 $('undo').disabled=!historyList.slice(0,-1).some(s=>s.turn===human)
 $('hint').disabled=!mine||!!task
 $('reset').lastChild.textContent=turn?'重新开局':'再来一局'
 ;[...$('sides').children].forEach((b,i)=>b.setAttribute('aria-pressed',human===1-2*i))
 ;[...$('levels').children].forEach((b,i)=>b.setAttribute('aria-pressed',level===i))
 updateInfo()
}
function cancel(){
 clearTimeout(autoTimer);seq++
 if(task){worker?.terminate();worker=null}
 task=null;hint=-1;toast('')
}
function play(i,result=null){
 const s=current(),flips=legal(s.board,s.turn).get(i)
 if(!flips)return
 cancel()
 const board=s.board.slice()
 for(let j of [i,...flips])board[j]=s.turn
 let turn=-s.turn
 if(!legal(board,turn).size){
   turn=legal(board,s.turn).size?s.turn:0
   if(turn)toast(sideName(-turn)+' 无棋可下，'+sideName(turn)+' 继续')
 }
 if(result)last=result
 else if(last?.kind==='hint')last=null
 historyList.push({board,turn,i,flips,by:s.turn,report:last})
 clickSound();render(true)
 if(!turn){
  autoTimer=setTimeout(()=>{if(!dialog.open)finish()},500)
 }else if(turn!==human)requestMove('ai')
}
function begin(side){
 cancel();human=side;historyList=[start()];last=null;render()
 if(side===-1)requestMove('ai')
}
function showDialog(title,html){
 $('dialogTitle').textContent=title;panel.innerHTML=html
 if(!dialog.open)dialog.showModal()
}
function ask(side){
 if(historyList.length===1){begin(side);return}
 showDialog(side===human?'重新开局？':'换成'+sideName(side)+'？','<p>将结束当前对局，重新开始。你将执'+sideName(side)+'，'+(side===1?'先手':'后手')+'落子。</p><div class="buttons"><button class="secondary" id="no">取消</button><button id="yes" class="primary">开始新局</button></div>')
 $('no').onclick=()=>dialog.close()
 $('yes').onclick=()=>{dialog.close();begin(side)}
}
function finish(){
 const [b,w]=counts(current().board)
 showDialog($('status').textContent,'<p>黑棋 <strong>'+b+'</strong> 子，白棋 <strong>'+w+'</strong> 子。'+(b+w<64?'双方均已无棋可下。':'棋盘已满。')+'</p><div class="buttons"><button class="secondary" id="review">查看棋谱</button><button class="primary" id="again">再来一局</button></div>')
 $('review').onclick=record;$('again').onclick=()=>{dialog.close();begin(human)}
}
function newWorker(){return new Worker('worker.js')}
function requestMove(kind){
 const {board,turn}=current()
 let p=0n,o=0n
 board.forEach((v,i)=>{if(v===turn)p|=1n<<BigInt(i);else if(v===-turn)o|=1n<<BigInt(i)})
 const id=++seq,levelUsed=kind==='ai'?level:2,started=performance.now()
 task={kind,id};$('hint').disabled=true;updateInfo()
 const receive=({data})=>{
  if(!task||task.id!==id||data.id!==id)return
  let {r,done,error}=data
  if(error){
    const opts=[...legal(board,turn)]
    opts.sort(([i,f],[j,g])=>([0,7,56,63].includes(j)?100:0)+g.length-([0,7,56,63].includes(i)?100:0)-f.length)
    r={move:opts[0][0],error:true};done=true;worker?.terminate();worker=null
  }
  task.r=r;updateInfo()
  if(!done)return
  const result={...r,kind,side:turn,level:levelUsed}
  autoTimer=setTimeout(()=>{
   if(task?.id!==id)return
   task=null
   if(kind==='ai')play(r.move,result)
   else{hint=r.move;last=result;render();toast('建议落子 '+nameOf(hint)+'，可翻 '+legal(board,turn).get(hint).length+' 子',2600)}
  },Math.max(0,(kind==='ai'?460:180)-(performance.now()-started)))
 }
 const failed=()=>receive({data:{id,error:true}})
 try{
  if(!worker)worker=newWorker()
  worker.onmessage=receive;worker.onerror=failed
  worker.postMessage({p,o,e:61-historyList.length,level:levelUsed,id})
 }catch{failed()}
}
$('undo').onclick=()=>{
 let back=historyList.length-2
 while(back>=0&&historyList[back].turn!==human)back--
 if(back<0)return
 cancel();historyList.length=back+1;last=current().report||null;render()
}
$('hint').onclick=()=>{if(!task&&current().turn===human)requestMove('hint')}
$('reset').onclick=()=>{if(!current().turn)begin(human);else ask(human)}
$('show').onchange=()=>render()
;[...$('levels').children].forEach((b,i)=>b.onclick=()=>{
 if(i===level)return
 level=i
 const active=task?.kind==='ai'
 cancel();render()
 if(active)requestMove('ai')
})
;[...$('sides').children].forEach((b,i)=>b.onclick=()=>{
 if(human!==1-i*2)ask(1-i*2)
})
$('sound').onclick=()=>{
 sound=!sound;$('sound').querySelector('use').setAttribute('href',sound?'#volume':'#mute')
 $('sound').title=sound?'关闭音效':'开启音效';$('sound').setAttribute('aria-label',$('sound').title)
 if(sound){initAudio();clickSound()}
}
$('dismiss').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog&&(e.clientX<dialog.getBoundingClientRect().left||e.clientX>dialog.getBoundingClientRect().right||e.clientY<dialog.getBoundingClientRect().top||e.clientY>dialog.getBoundingClientRect().bottom))dialog.close()}
$('rules').onclick=()=>showDialog('黑白棋规则','<p><strong>黑棋先行。</strong> 点击空格落子，让新棋子与己方已有棋子在横、竖或斜线上夹住连续的对方棋子。所有被夹住的棋子都要翻成己方颜色。</p><p><strong>每手至少翻一子。</strong> 虚线圆圈标出可落子的位置，金色小点标出上一手。无合法着法时自动跳过。</p><p><strong>棋子多的一方获胜。</strong> 当双方都不能落子或棋盘已满时结束，双方子数相同则为平局。</p><p class="note">小技巧：角上的棋子永远不会被翻转。开局时尽量保留选择，别急着一次翻很多子。</p>')
$('stats').onclick=()=>{
 const r=task?task.r:last
 let html=''
 if(r?.depth&&!r.random){
  const raw=r.score,exact=r.exact,margin=(raw-Math.sign(raw)*20000)/128
  const verdict=exact?(raw===0?'和棋':sideName(Math.sign(raw)*(r.side??current().turn))+'胜 '+Math.abs(margin)+' 子'):(Math.abs(raw)<160?'局势接近':sideName(Math.sign(raw)*(r.side??current().turn))+'占优')
  const data=[[task?'当前候选':r.kind==='hint'?'建议着法':'上次 AI 落子',nameOf(r.move)],['搜索深度',r.depth+' 层'+(exact?' · 已算至终局':'')],['搜索节点',r.nodes.toLocaleString('zh-CN')],['用时',(r.elapsed/1000).toFixed(2)+' 秒'],[exact?'双方最优着法下的结果':'该手局势估计',verdict]]
  html='<table>'+data.map(([a,b])=>'<tr><td>'+a+'</td><td>'+b+'</td></tr>').join('')+'</table>'
 }else html='<p>'+(r?.error?'未能加载本地引擎，已使用备用策略。请刷新页面后重试。':r?.random?'本手为入门级随机着法。':task?'正在搜索，请稍后查看。':'AI 落子或使用提示后，可在这里查看该手的搜索深度、用时和局势判断。')+'</p>'
 showDialog('AI 分析',html+'<p class="note">入门偶尔随机落子，标准最多搜索 5 层。高手每手约用 1.3 秒以内，大师约用 5 秒以内。提示使用高手难度。</p><p class="note">引擎结合自我对弈训练的棋形权重与行动力评估，使用主变搜索和置换表。只有标注“已算至终局”的结果才是精确子差。</p>')
}
function record(){
 const list=historyList.slice(),n=list.length-1
 showDialog('对局棋谱','<div id="mini"></div><p id="moveText"></p><input type="range" id="slider" aria-label="复盘手数" min="0" max="'+n+'" value="'+n+'"><div id="moves">'+list.map((s,k)=>'<button data-step="'+k+'">'+(k?disc(s.by)+nameOf(s.i):'开局')+'</button>').join('')+'</div>')
 function draw(k){
  const s=list[k],[b,w]=counts(s.board)
  $('mini').innerHTML=s.board.map((v,i)=>'<div>'+(v?disc(v,i===s.i?'mark':''):'')+'</div>').join('')
  $('moveText').textContent=(k?'第 '+k+' 手 · '+sideName(s.by)+' '+nameOf(s.i):'初始局面')+'　黑 '+b+' / 白 '+w+(s.turn===s.by?' · 对方跳过':'')
  $('slider').value=k
  ;[...$('moves').children].forEach((el,i)=>{el.classList.toggle('active',k===i);if(k===i)el.scrollIntoView({block:'nearest'})})
 }
 $('slider').oninput=e=>draw(+e.target.value)
 $('moves').onclick=e=>{let b=e.target.closest('button');if(b)draw(+b.dataset.step)}
 draw(n)
}
$('record').onclick=record
render()
