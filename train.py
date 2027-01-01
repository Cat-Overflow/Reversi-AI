"""一次完成数据生成、六阶段拟合、权重拼接、离线版打包。仅使用 Python 标准库。"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--games', type=int, default=700, help='自我对弈局数，完整规模为 420000')
parser.add_argument('--out', type=Path, default=ROOT/'runs/demo', help='使用一个新的输出目录')
parser.add_argument('--original', action='store_true', help='使用原始训练代码，需要 x86-64 BMI2 和足够内存')
parser.add_argument('--threads', type=int, default=2, help='带注释版本的并行线程数，原始版本固定为 7 和 6')
args = parser.parse_args()
if not 70 <= args.games <= 5_000_000 or not 1 <= args.threads <= 7:
    parser.error('局数范围 70 至 5000000，线程数范围 1 至 7')
if sys.byteorder != 'little' or not sys.platform.startswith('linux'):
    parser.error('训练脚本面向小端 Linux 环境，Windows 请在 WSL2 内运行')
if args.original:
    flags = Path('/proc/cpuinfo').read_text().split()
    if 'bmi2' not in flags:
        parser.error('当前环境没有 BMI2，请去掉 --original')
compiler = os.environ.get('CXX', 'g++')
if not shutil.which(compiler):
    parser.error('找不到 C++ 编译器，请安装支持 OpenMP 的 g++')
work = args.out.resolve()
if work.exists():
    parser.error('输出目录已存在，请通过 --out 指定新路径，避免覆盖已有结果')
work.mkdir(parents=True)
src = ROOT/'training'
if args.original:
    src = src/'original'
env = dict(os.environ, OMP_DYNAMIC='FALSE', OMP_NUM_THREADS=str(args.threads), OMP_THREAD_LIMIT='7')


def run(cmd, **kw):
    print('+', *cmd, flush=True)
    subprocess.run(cmd, cwd=work, env=env, check=True, **kw)


for name in ('games', 'fit'):
    run([compiler, '-std=c++17', '-march=native', '-fopenmp', '-O3',
         src/(name+'.cpp'), '-o', work/name])
with (work/'generation.log').open('w') as log:
    run([work/'games', str(args.games)], stderr=log)
sizes = [(work/f'game{i}').stat().st_size for i in range(7)]
if any(n==0 or n%24 for n in sizes):
    raise RuntimeError('训练分片缺失或长度错误')
print('训练及验证记录总计', sum(sizes)//24, flush=True)
with (work/'training.log').open('w') as log:
    run([work/'fit'], stderr=log)
data = b''.join((work/f'phase{i}').read_bytes() for i in range(6))
if len(data)!=1455276:
    raise RuntimeError('权重尺寸错误，请查看 training.log')
model = work/'weights.bin'
model.write_bytes(data)
print('新权重 SHA-256', hashlib.sha256(data).hexdigest())
if args.games==420000:
    print('与随包权重逐字节相同', data==(ROOT/'dist/weights.bin').read_bytes())
subprocess.run([sys.executable, ROOT/'engine/offline.py', work/'Reversi-AI.html', model],
               cwd=ROOT, check=True)
print('输出目录', work)
