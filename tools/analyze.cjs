// 用网页实际加载的 WebAssembly 引擎分析文本棋盘，无需启动浏览器。
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const input = process.argv[2] || path.join(root, 'examples/middle.txt')
const millis = Number(process.argv[3] || 1300)
if (!Number.isFinite(millis) || millis < 10) throw Error('用时应为至少 10 毫秒的数字')
const rows = fs.readFileSync(input, 'utf8').trim().toUpperCase().split(/\s+/)
let side = rows.shift()
if (!/^[BW]$/.test(side) || rows.length!==8 || rows.some(s=>!/^[BW.]{8}$/.test(s)))
  throw Error('棋盘文件格式有误')
const wasm = fs.readFileSync(path.join(root, 'dist/reversi.wasm'))
const weights = fs.readFileSync(process.argv[4] || path.join(root, 'dist/weights.bin'))
const {engine:W, select, bits, one} = require('../dist/core.js')(wasm, weights)
let p = 0n, o = 0n
Array.from(rows.join('')).forEach((ch,i)=>{
  if (ch===side) p |= one(i)
  else if (ch!=='.') o |= one(i)
})
const coord = i=>'ABCDEFGH'[i%8]+(1+(i>>3))
const e = 64-bits(p|o).length
if (!W.moves(p,o)) {
  if (!W.moves(o,p)) {
    console.log('终局，'+side+' 方净胜子数', bits(p).length-bits(o).length)
    process.exit(0)
  }
  console.log(side+' 无棋可下，自动跳过')
  ;[p,o]=[o,p]
  side = side==='B'?'W':'B'
}
console.log('行动方', side, '可选位置', bits(W.moves(p,o)).map(coord).join(' '))
console.log('静态分数', W.evaluate(p,o,W.moves(p,o),e))
const r = select(p,o,e,60,millis)
console.log('建议', coord(r.move), '搜索深度', r.depth, '节点数', r.nodes, '毫秒', r.elapsed)
if (!r.depth) console.log('时间不足，仅返回第一个合法位置')
else if (r.exact) console.log('精确净胜子数', (r.score-Math.sign(r.score)*20000)/128)
else console.log('搜索评分（非精确子差）', r.score)
