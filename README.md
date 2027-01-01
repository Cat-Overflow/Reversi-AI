# 黑白棋 AI 源码与实验

想下棋，双击根目录的 `Reversi-AI.html`。它已内嵌搜索引擎和权重，不需要安装工具或联网。
想了解 AI 如何选点，先看 [Python 评分实现](tools/evaluate.py) 和 [训练代码](training/fit.cpp)，再看 [搜索引擎](engine/build.py)。

## 三分钟读懂一次决策

在解压后的项目根目录运行以下命令。Python 脚本只用标准库，Node.js 脚本无需 npm 安装。

```bash
python3 tools/evaluate.py examples/middle.txt
node tools/analyze.cjs examples/middle.txt 1300
node tools/analyze.cjs examples/end.txt 1300
```

Windows 可用 `py -3` 代替 `python3`。建议使用 Python 3.10+ 和 Node.js 20+。只有重新训练或重算 C++ 参考残局才需要编译器。

第一个命令将中盘评分分解为 11 个线性特征和 11 组棋形。第二个命令先输出同一个静态分数，再用最多约 1300 毫秒搜索落点。随包中盘的静态分数为 **998**，除以 128 约为 7.797，正值表示行动方占优。这个数没有直接换算成胜率或最终子差。

第三个命令分析一个还剩 9 个空格的残局。随包引擎选择 A1，可确保黑方在双方最优着法下净胜 2 子。仅当引擎完成到终局的搜索时，脚本才会报告精确净胜子数。

自定义局面可以复制 [示例](examples/middle.txt) 修改。第一行是当前行动方 B 或 W，下面 8 行由 B、W、点号分别表示黑棋、白棋、空位。左上角为 A1，右下角为 H8。脚本检查格式，不推断棋盘是否可从标准开局到达。

## 源码导航

| 目的 | 入口 | 重点 |
|---|---|---|
| 对弈及复盘 | [dist/app.js](dist/app.js) | 独立的逐格规则、跳过、悔棋、复盘、Worker 通信 |
| 生成训练样本 | [training/games.cpp](training/games.cpp) | 随机开局、混合深度自我对弈、终局标签 |
| 位棋盘与简易估值 | [training/board.hpp](training/board.hpp) | 合法走法、翻转、手工估值、Alpha-Beta 残局求解 |
| 生成棋形 | [training/patterns.py](training/patterns.py) | 11 组 46 个棋形，输出 pats.h |
| 拟合参数 | [training/fit.cpp](training/fit.cpp) | 对称合并、特征、SGD、量化 |
| 复现发布权重 | [training/original](training/original) | 留存原训练实现，仅调整读写目录与头文件路径 |
| 运行训练 | [train.py](train.py) | 编译、生成七个分片、拟合六个阶段、打包新游戏 |
| 实战静态评分 | [tools/evaluate.py](tools/evaluate.py) | 纯 Python 逐项分解，包含实战附加权重 |
| 实战搜索 | [engine/build.py](engine/build.py) | 用 Python 生成 WASM 字节码，包含评估、主变搜索和置换表 |
| 时间与难度 | [dist/core.js](dist/core.js) 和 [dist/worker.js](dist/worker.js) | 迭代加深、搜索窗口、时间限制、难度档位 |
| 规则和搜索测试 | [tools/test.py](tools/test.py) | 统一运行检查、残局对照和可选对战 |
| 评测基线 | [engine/match.cjs](engine/match.cjs) | 四层手工估值对手，固定随机种子、交换执色 |
| 训练与评测记录 | [results](results) | 训练日志、逐局成绩、48 个残局及参考答案 |

## 重新训练

建议用 Linux 或 Windows 的 WSL2，在项目根目录执行。需要 Python 3、带 OpenMP 的 g++ 和小端 CPU。实测环境为 x86-64 Linux、GCC 14.2.0、Python 3.12.16、Node.js 24.24.0。无需 GPU。

先跑 700 局检查工具链和训练流程。小样本只适合调试。

```bash
python3 train.py --games 700 --threads 2 --out runs/demo
node tools/analyze.cjs examples/middle.txt 1300 runs/demo/weights.bin
python3 tools/evaluate.py examples/middle.txt --weights runs/demo/weights.bin
```

复现随包权重，采用原实现、42 万盘、固定 7 个生成线程与 6 个训练线程，需要支持 BMI2 的 x86-64 CPU。建议至少有 8 GB 可用内存和 1 GB 空闲磁盘。完整训练数据共 21,803,677 条，约 499 MiB，压缩包中没有重复收录原始分片。

```bash
python3 train.py --original --games 420000 --out runs/full
```

若内存有限或没有 BMI2，可使用注释版的低并行模式。分片种子和顺序固定，减少并发不会改变自我对弈所用的随机序列。

```bash
python3 train.py --games 420000 --threads 1 --out runs/lowmem
```

每次运行需指定一个尚不存在的输出目录。目录中包含 game0 至 game6、phase0 至 phase5、日志、合并权重和使用新模型的独立 HTML。随包模型不会被覆盖。请通过 train.py 运行原始代码，避免直接在已有数据目录里写入同名分片。

随包 `dist/weights.bin` 的 SHA-256 为 `e52e5009e8438009f35f117104565608cb9ae49f91072620bd584464510b57e0`。原实现已在上述环境中重新生成相同权重。注释版拆分了共用代码，增加了指令集兼容和输入检查。其 7 个数据分片与原版逐字节相同，本机整轮训练在 727,638 个量化槽位中有 13 个相差 1 个量化单位。编译器和 CPU 的浮点优化也可能影响低位，严格复现请使用原实现并核对文件。

## 模型和搜索

1. 训练阶段用手工估值的浅层策略生成棋谱，混合随机探索，最后 8 个空格用精确搜索。保留空格数在 5 至 56 的行动前局面。每条记录 24 字节，按小端顺序依次存行动方位棋盘 uint64、对方位棋盘 uint64、终局子差 int8、空格数 int8 和 6 字节填充。Python 可用 `struct.iter_unpack('<QQbb6x', data)` 读取。
2. 标签从该局面的行动方视角计算。令最终子差为 d，拟合目标为 `0.72 × d + 5 × sign(d)`，兼顾胜负与净胜子数。各阶段按原顺序保留尾部约 1% 记录作验证。验证按记录切分，没有严格按整盘隔离。
3. 每个局面用 11 个线性特征和 46 个三进制棋形查表。空、己方、对方分别编码为 0、1、2，对称棋形共享参数。训练使用 14 轮逐样本更新、分段学习率、误差裁剪及稀有棋形收缩。
4. 导出阶段对称展开并乘 128 量化成小端 int16。每阶段 121,273 个槽位，前 11 个对应线性项，接着 5 个预留位，然后是 11 组棋形表。六阶段合计 1,455,276 字节。实战另加固定的行动力、潜在行动力、可下角、X 位和 C 位修正，详见 Python 的 BONUS。
5. 实战按空格数选择阶段，用 64 位位棋盘生成走法。搜索使用迭代加深、主变搜索、Alpha-Beta 窗口、走法排序和置换表。当时间耗尽时采用上一次完整搜索的结果。精确终局返回 `128 × d + 20000 × sign(d)`，其中额外偏移用于优先区分胜负。

| 阶段 | 运行时空格数 | 训练及验证记录数 | 第 14 轮验证 RMSE |
|---|---|---:|---:|
| 0 | 0–12 | 3,340,550 | 8.54306 |
| 1 | 13–20 | 3,351,589 | 14.5209 |
| 2 | 21–28 | 3,356,341 | 18.2136 |
| 3 | 29–36 | 3,357,671 | 20.7771 |
| 4 | 37–44 | 3,358,291 | 22.6681 |
| 5 | 45–60 | 5,039,235 | 24.7618 |

RMSE 是对上述变换后目标的误差，在量化和实战附加修正之前计算。日志中 e0 和 e13 分别指第 1 和第 14 轮。每行末尾的 11 个数字是当轮线性权重。

## 测试和对战

```bash
python3 tools/test.py
python3 tools/test.py --reference --match
```

第一条命令运行基本测试。第二条额外用 C++ 重算参考残局，并重跑对战。可以分别使用两个开关。

- [check.cjs](engine/check.cjs) 检查标准开局深度 1 至 7 的走法树计数，依次为 4、12、56、244、1396、8200、55092，随后打印五个局面的限时搜索结果。
- [verify.cjs](engine/verify.cjs) 逐格核对合法着法和翻子，对剩余空格超过 7 的样本验证旋转一致性，并对 80 个剩余 6 格的残局独立穷举子差和选择的着法。
- [compare.cjs](engine/compare.cjs) 检查 48 个剩余 9 至 12 格的局面。深度 4 与普通极小极大搜索比较，终局与 C++ 参考答案比较。文件每行依次为行动方掩码、对方掩码、空格数、最优子差。
- [test.py](tools/test.py) 还会在六个阶段交叉核对纯 Python 与 WebAssembly 的静态分数。
- [match.log](results/match.log) 每行给出开局编号、AI 执色（0 黑、1 白）、AI 净胜子数、累计胜平负、累计净胜子数。本次用 12 个随机 10 手开局交换执色，共 24 胜。测试引擎中盘最多 8 层，剩余不超过 12 格时尝试精确搜索，每手限时约 2 秒。对手使用 4 层搜索和手工估值。结果只针对这一基线及这组开局，不代表正式等级分。

## 修改和重新打包

```bash
python3 training/patterns.py
python3 engine/build.py
python3 engine/offline.py my-game.html
python3 engine/offline.py my-trained-game.html runs/demo/weights.bin
```

前两条分别重新生成棋形头文件和 WASM。引擎生成器自带字节码编码逻辑，不需要外部 WASM 编译器。修改棋形结构时，需同步调整训练、WASM 生成器、Python 评估器以及加载器中的布局与长度，并重新训练。只改页面或难度时可直接运行第三条，使用新权重时运行第四条。

如需调试多文件网页，可在项目根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`，然后在本机浏览器打开 `http://127.0.0.1:8000/`。
