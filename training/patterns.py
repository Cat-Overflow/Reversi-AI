"""按固定顺序生成实战引擎和训练代码共用的 46 个棋形。"""
def transforms(s):
    for i in range(8):
        def transform(j):
            x, y = j % 8, j // 8
            if i & 1:
                x = 7 - x
            if i & 2:
                y = 7 - y
            if i & 4:
                x, y = y, x
            return y * 8 + x
        yield list(map(transform, s))


def make():
    lines = [list(range(k*8, k*8+8)) for k in range(4)]
    diagonals = [list(range(8-k, 64, 9))[:k] for k in range(5, 9)]
    others = [
        [0, 1, 2, 8, 9, 10, 16, 17, 18],  # 角部 3×3
        [0, 1, 2, 3, 8, 9, 10, 11],       # 角部 2×4
        list(range(8)) + [9, 14],          # 边线和两个 X 位
    ]
    patterns = []
    for j, squares in enumerate(lines + diagonals + others):
        seen = set()
        for t in transforms(squares):
            key = tuple(sorted(t))
            if key not in seen:
                seen.add(key)
                patterns.append((j, t))
    return patterns


if __name__ == '__main__':
    with open('training/pats.h', 'w', encoding='utf-8') as f:
        for group, t in make():
            print('{'+str(group)+',{'+','.join(map(str,t))+'}},', file=f)
