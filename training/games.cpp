#include "board.hpp"
#include <omp.h>
thread_local mt19937 rng;

// 固定七个数据分片，每个分片单独设随机种子，线程数可以调小。
int main(int argc, char** argv) {
    if (argc!=2 || atoi(argv[1])<7) {
        cerr << "Usage: games GAME_COUNT (>=7)\n";
        return 2;
    }
    const int N = atoi(argv[1]);
    #pragma omp parallel for schedule(static)
    for (int id=0; id<7; id++) {
        rng.seed(2233+id);
        ofstream out("game"+to_string(id),ios::binary);
        out.exceptions(ios::badbit|ios::failbit);
        const int begin = id*(N/7)+min(id,N%7);
        const int end = begin + N/7 + (id<N%7);
        for (int g=begin; g<end; g++) {
            U p=0x0000000810000000ULL, o=0x0000001008000000ULL;
            int s=1, n=0, randStart=2+rng()%15;
            Record data[64]={};
            for (int e=60; e>0; --e) {
                U m=moves(p,o);
                if (!m) {
                    swap(p,o);
                    s=-s;
                    m=moves(p,o);
                    if (!m) break;
                }
                // 临时存行动方符号，等终局结果确定后再回填标签。
                if (e<=56 && e>=5) data[n++]={p,o,(int8_t)s,(int8_t)e,{}};
                U x=0;
                if (e>8 && (60-e<randStart || rng()%100<7)) {
                    int idx=rng()%pc(m);
                    while (idx--) m&=m-1;
                    x=m&-m;
                } else {
                    int best=-100000;
                    while (m) {
                        U a=m&-m;
                        m-=a;
                        U f=flips(p,o,a), P=p|a|f, Q=o^f;
                        int v;
                        if (e<=8) {
                            v=-solve(Q,P,-65,min(65,-best));
                        } else if (g%3==0) {
                            // 约三分之一对局考虑对手的下一手。
                            U replies=moves(Q,P);
                            v=replies?9999:1000;
                            while (replies) {
                                U b=replies&-replies;
                                replies-=b;
                                U h=flips(Q,P,b);
                                v=min(v,eval(P^h,Q|b|h,e-2));
                                if (v<best-18) break;
                            }
                            v+=rng()%19;
                        } else {
                            v=eval(P,Q,e-1)+rng()%30;
                        }
                        if (v>best) { best=v; x=a; }
                    }
                }
                U f=flips(p,o,x);
                o^=f;
                p|=x|f;
                swap(p,o);
                s=-s;
            }
            int res=s*(pc(p)-pc(o));
            for (int i=0; i<n; i++) data[i].y*=res;
            out.write((char*)data,n*sizeof(Record));
        }
        out.close();
    }
}
