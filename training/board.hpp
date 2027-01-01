#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <random>
#include <string>
#include <vector>
using namespace std;
using U = uint64_t;

// A1 为最低位，H8 为最高位。p 总是当前行动方，o 是对方。
constexpr U inner   = 0x7e7e7e7e7e7e7e7eULL;
constexpr U corners = 0x8100000000000081ULL;
constexpr U edges   = 0xff818181818181ffULL;
inline int pc(U x) { return __builtin_popcountll(x); }
template<int d> inline U sh(U b) {
    if constexpr (d > 0) return b << d;
    else return b >> (-d);
}

// 沿方向 d 从集合 p 出发，扩展连续的对方棋子。横向和斜向要防止跨行。
template<int d> inline U run(U p, U o) {
    U m = abs(d) == 8 ? o : o & inner;
    U t = m & sh<d>(p);
    t |= m & sh<d>(t);
    m &= sh<d>(m);
    t |= m & sh<2*d>(t);
    t |= m & sh<2*d>(t);
    return t;
}
template<int d> inline U mov(U p, U o) { return sh<d>(run<d>(p,o)); }
template<int d> inline U rev(U p, U o, U x) {
    U t = run<d>(x, o);
    return (sh<d>(t) & p) ? t : 0;
}
#define ALL(f,...) (f<1>(__VA_ARGS__)|f<-1>(__VA_ARGS__)|f<8>(__VA_ARGS__)|f<-8>(__VA_ARGS__)|f<7>(__VA_ARGS__)|f<-7>(__VA_ARGS__)|f<9>(__VA_ARGS__)|f<-9>(__VA_ARGS__))
inline U moves(U p, U o) { return ALL(mov,p,o) & ~(p|o); }
inline U flips(U p, U o, U x) { return ALL(rev,p,o,x); }
#undef ALL

inline U adj(U x) {
    U y = ((x<<1)&0xfefefefefefefefeULL) | ((x>>1)&0x7f7f7f7f7f7f7f7fULL);
    return y | ((x|y)<<8) | ((x|y)>>8);
}
inline int diff(U p, U o, U b) { return pc(p&b) - pc(o&b); }

// 生成自我对弈数据时用的手工评估。实战评估见 engine/build.py。
inline int eval(U p, U o, int e) {
    U em = ~(p|o), d = adj(em&corners), m = moves(p,o), n = moves(o,p);
    return (pc(m)-pc(n))*10 + diff(m,n,corners)*50
         + diff(p,o,corners)*130 + diff(p,o,edges)*6
         - diff(p,o,d)*32 - diff(p,o,adj(em))*3
         + (pc(adj(o)&em)-pc(adj(p)&em))*4 + (pc(p)-pc(o))*(e<12?3:-1);
}

// 独立的 Alpha-Beta 残局求解器。终局返回实际子差，跳过不落子。
inline int solve(U p, U o, int alpha, int beta, bool pass=false) {
    U m = moves(p,o);
    if (!m) {
        if (pass || ~(p|o)==0) return pc(p)-pc(o);
        return -solve(o,p,-beta,-alpha,true);
    }
    int best = -100;
    while (m) {
        U x = m & -m;
        m -= x;
        U f = flips(p,o,x);
        int v = -solve(o^f,p|x|f,-beta,-alpha);
        best = max(best,v);
        alpha = max(alpha,v);
        if (alpha >= beta) break;
    }
    return best;
}

// 每条记录 24 字节。y 存从 p 方视角计算的终局净胜子数，e 是空格数。
struct Record { U p,o; int8_t y,e; char pad[6]; };
static_assert(sizeof(Record)==24);
