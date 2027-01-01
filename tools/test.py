"""运行规则、对称性、残局、搜索及跨语言评分一致性测试。"""
import argparse
from pathlib import Path
import subprocess
import tempfile
from evaluate import ROOT, evaluate

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--reference',action='store_true',help='用 g++ 重算 48 个参考残局')
parser.add_argument('--match',action='store_true',help='额外运行 12 个开局的双方交换对战')
options = parser.parse_args()


def run(*cmd, **kw):
    print('+', *[str(v)[:60] for v in cmd], flush=True)
    return subprocess.run(cmd, check=True, cwd=ROOT, **kw)


run('node', 'engine/check.cjs')
run('node', 'engine/verify.cjs')
run('node', 'engine/compare.cjs')
# 分六个阶段取样，核对 Python 逐项实现和实战 WASM 的整数静态分数。
js = """
const {W,play,start,bits}=require('./engine/check.cjs')
let seed=819
for(let g=0;g<6;g++){
  let [p,o]=start
  for(let e=60;e>0;e--){
    if(!W.moves(p,o)) [p,o]=[o,p]
    const moves=bits(W.moves(p,o))
    if(!moves.length)break
    console.log(String(p),String(o),W.evaluate(p,o,W.moves(p,o),e))
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    ;[p,o]=play(p,o,moves[seed%moves.length])
  }
}
"""
lines = run('node','-e',js,stdout=subprocess.PIPE,text=True).stdout.splitlines()
weights = (ROOT/'dist/weights.bin').read_bytes()
seen = set()
for line in lines:
    a,b,score = map(int, line.split())
    p,o = ({i for i in range(64) if (x>>i)&1} for x in [a,b])
    phase,_,_,_,value = evaluate(p,o,weights)
    seen.add(phase)
    if value!=score:
        raise ValueError(f'Python={value}, WASM={score}, p={a}, o={b}')
if len(seen)!=6:
    raise ValueError('未覆盖全部阶段')
print('Python 与 WebAssembly 一致的评分数',len(lines), flush=True)
if options.reference:
    with tempfile.TemporaryDirectory() as temp:
        exe = Path(temp)/'reference'
        run('g++','-std=c++17','-O3','-march=native','engine/reference.cpp','-o',exe)
        actual = run(exe,stdout=subprocess.PIPE,text=True).stdout
        if actual.split()!=(ROOT/'results/endgames.txt').read_text().split():
            raise ValueError('残局求解结果有差异')
        print('C++ 参考残局 48 个全部一致')
if options.match:
    run('node','engine/match.cjs','12')
