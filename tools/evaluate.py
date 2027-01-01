"""纯 Python 实战评估参考实现。以当前行动方视角分解每一项分数。"""
import argparse
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'training'))
from patterns import make

GROUPS = ('边线', '第二排', '第三排', '第四排', '斜线5', '斜线6', '斜线7', '斜线8',
          '角部3×3', '角部2×4', '边线和X位')
NAMES = ('常数', '行动力', '潜在行动力', '前沿子', '已占角', '可下角', '空角邻接X位',
         '空角邻接C位', '边线子', '棋子差', '空格奇偶')
BONUS = (0, 91, 54, 0, 0, 340, -180, -90, 0, 0, 0)
PATTERNS = make()
STARTS = [16]
for size in (8,8,8,8,5,6,7,8,9,8,10):
    STARTS.append(STARTS[-1] + 3**size)
CORNERS = {0, 7, 56, 63}
EDGE = {i for i in range(64) if i%8 in (0,7) or i//8 in (0,7)}
X = {9, 14, 49, 54}
DIRECTIONS = [(dx, dy) for dx in (-1,0,1) for dy in (-1,0,1) if dx or dy]


def adjacent(cells):
    return {8*y+x for i in cells for dx,dy in DIRECTIONS
            for x,y in [(i%8+dx, i//8+dy)] if 0<=x<8 and 0<=y<8}


def moves(p, o):
    out = set()
    for i in range(64):
        if i in p or i in o:
            continue
        for dx,dy in DIRECTIONS:
            x, y = i%8+dx, i//8+dy
            jumped = False
            while 0<=x<8 and 0<=y<8 and 8*y+x in o:
                jumped = True
                x, y = x+dx, y+dy
            if jumped and 0<=x<8 and 0<=y<8 and 8*y+x in p:
                out.add(i)
                break
    return out


def read_position(path):
    rows = Path(path).read_text(encoding='utf-8-sig').upper().split()
    if (len(rows)!=9 or rows[0] not in ('B','W') or
            any(len(r)!=8 or set(r)-set('BW.') for r in rows[1:])):
        raise ValueError('第一行 B 或 W，后接八行各八个 B、W 或 .')
    cells = ''.join(rows[1:])
    p = {i for i,v in enumerate(cells) if v==rows[0]}
    o = {i for i,v in enumerate(cells) if v!='.' and i not in p}
    return p, o


def evaluate(p, o, weights):
    empty = set(range(64))-p-o
    e = len(empty)
    phase = sum(e>b for b in (12,20,28,36,44))
    count = STARTS[-1]
    if len(weights)!=6*count*2:
        raise ValueError('权重长度异常')
    w = struct.unpack_from(f'<{count}h', weights, 2*phase*count)
    m, n = moves(p,o), moves(o,p)
    danger = adjacent(CORNERS & empty)

    def diff(area):
        return len(p & area) - len(o & area)

    features = [
        1, len(m)-len(n), len(adjacent(o)&empty)-len(adjacent(p)&empty),
        diff(adjacent(empty)), diff(CORNERS), len(m&CORNERS)-len(n&CORNERS),
        diff(danger&X), diff(danger&EDGE), diff(EDGE), len(p)-len(o), 1 if e%2 else -1
    ]
    linear = [v*(w[j]+BONUS[j]) for j,v in enumerate(features)]
    groups = [0]*len(GROUPS)
    for group, squares in PATTERNS:
        index = sum((1 if i in p else 2 if i in o else 0)*3**k
                    for k,i in enumerate(squares))
        groups[group] += w[STARTS[group]+index]
    return phase, features, linear, groups, sum(linear)+sum(groups)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('position', nargs='?', default=ROOT/'examples/middle.txt')
    parser.add_argument('--weights', type=Path, default=ROOT/'dist/weights.bin')
    args = parser.parse_args()
    p, o = read_position(args.position)
    phase, vals, linear, groups, total = evaluate(p,o,args.weights.read_bytes())
    print(f'还剩 {64-len(p)-len(o)} 格，阶段 {phase}。以下均为未除以 128 的整数。')
    print('特征\t取值\t分数贡献')
    for key, value, score in zip(NAMES, vals, linear):
        print(f'{key}\t{value}\t{score:+d}')
    print('棋形组\t分数贡献')
    for key, score in zip(GROUPS, groups):
        print(f'{key}\t{score:+d}')
    print(f'静态分数 {total}，除以 128 后为 {total/128:+.3f}。正值对当前行动方有利。')
    print('这是静态评分。跳过、终局子差和向前搜索由引擎单独处理。')
