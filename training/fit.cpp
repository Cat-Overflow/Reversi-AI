#include "board.hpp"
#ifdef __BMI2__
#include <immintrin.h>
inline U extract(U b, U mask) { return _pext_u64(b, mask); }
inline U deposit(U b, U mask) { return _pdep_u64(b, mask); }
#else
// 没有 BMI2 时按从低到高的顺序逐位收集、展开，结果相同，耗时较长。
inline U extract(U b, U mask) {
    U out=0, bit=1;
    for (; mask; mask&=mask-1, bit<<=1) if (b&(mask&-mask)) out|=bit;
    return out;
}
inline U deposit(U b, U mask) {
    U out=0;
    for (; mask; mask&=mask-1, b>>=1) if (b&1) out|=mask&-mask;
    return out;
}
#endif

struct Pattern {
    int group;
    vector<int> sq;
    U mask=0;
    int lut[1024]={};
} pats[]={
#include "pats.h"
};
constexpr int NP=size(pats), K=11, L=11;
int starts[K+1]={16}, lens[K], revmap[200000];
int pow3(int n) {
    int v=1;
    while (n-->0) v*=3;
    return v;
}
int mirror(int group, int i) {
    if (group==8) return (i%3)*3+i/3;   // 3×3 转置
    if (group==9) return i;             // 2×4 方向已由棋形枚举
    if (group==10) return i<8?7-i:17-i; // 边线翻转，同时交换两个 X 位
    return lens[group]-1-i;
}
void prepare() {
    for (auto &a:pats) lens[a.group]=a.sq.size();
    for (int j=0; j<K; j++) {
        int count=pow3(lens[j]);
        starts[j+1]=starts[j]+count;
        for (int x=0; x<count; x++) {
            int r=0;
            for (int i=0; i<lens[j]; i++)
                r+=((x/pow3(mirror(j,i)))%3)*pow3(i);
            revmap[starts[j]+x]=starts[j]+min(r,x);
        }
    }
    // 将按物理位序压缩的掩码转换为按棋形顺序排列的三进制索引。
    for (auto &a:pats) {
        for (int i:a.sq) a.mask|=U(1)<<i;
        for (int i=0; i<(1<<a.sq.size()); i++) {
            U b=deposit(i,a.mask);
            int t=0;
            for (auto it=a.sq.rbegin(); it!=a.sq.rend(); ++it) t=t*3+((b>>*it)&1);
            a.lut[i]=t;
        }
    }
}

struct Row { int idx[NP]; int8_t z[L], result; };
Row features(Record rec) {
    U p=rec.p, o=rec.o, em=~(p|o), m=moves(p,o), n=moves(o,p);
    U d=adj(corners&em), x=0x0042000000004200ULL;
    int f[]={
        1, pc(m)-pc(n), pc(adj(o)&em)-pc(adj(p)&em),
        diff(p,o,adj(em)), diff(p,o,corners), diff(m,n,corners),
        diff(p,o,d&x), diff(p,o,d&edges), diff(p,o,edges),
        pc(p)-pc(o), rec.e%2?1:-1
    };
    Row r;
    for (int i=0; i<L; i++) r.z[i]=f[i];
    r.result=rec.y;
    int i=0;
    for (auto &a:pats) {
        int code=a.lut[extract(p,a.mask)]+2*a.lut[extract(o,a.mask)];
        r.idx[i++]=revmap[starts[a.group]+code];
    }
    return r;
}

int main() {
    prepare();
    int bounds[]={0,12,20,28,36,44,60};
    vector<Record> data[6];
    for (int i=0; i<7; i++) {
        ifstream in("game"+to_string(i),ios::binary);
        if (!in) { cerr<<"Missing game shard "<<i<<endl; return 1; }
        Record r;
        while (in.read((char*)&r,sizeof r)) {
            if (r.e<5 || r.e>56 || (r.p&r.o) || pc(r.p|r.o)+r.e!=64) {
                cerr<<"Invalid training record\n"; return 1;
            }
            int j=0;
            while (bounds[j+1]<r.e) ++j;
            data[j].push_back(r);
        }
        if (!in.eof() || in.gcount()!=0) { cerr<<"Truncated shard\n"; return 1; }
    }
    int N=starts[K];
    cerr<<NP<<" pats, "<<N<<" weights\n";
    for (auto &v:data) if (v.size()<100) { cerr<<"Too few records\n"; return 1; }

    #pragma omp parallel for
    for (int k=0; k<6; k++) {
        vector<Row> rows;
        rows.reserve(data[k].size());
        for (auto r:data[k]) rows.push_back(features(r));
        vector<Record>().swap(data[k]);

        // 固定顺序，尾部约 1% 留作验证，只有训练部分参与频次统计和梯度更新。
        int end=rows.size()*99/100;
        vector<float> w(N),lr(N),cnt(N);
        for (int i=0; i<end; i++) for (auto j:rows[i].idx) cnt[j]++;
        for (int i=16; i<N; i++) lr[i]=min(.0018f,0.72f/(cnt[i]+120));
        float init[L]={0,1.1,.45,-.35,12,7,-4,-2,.8,0,0};
        float scale[L]={2,22,35,64,1,1,1,2,14,150,2};
        for (int j=0; j<L; j++) { w[j]=init[j]; lr[j]=.000025f/scale[j]; }

        for (int epoch=0; epoch<14; epoch++) {
            double err=0;
            float rate=epoch<8?1:epoch<12?.6:.25;
            for (int i=0; i<rows.size(); i++) {
                auto &r=rows[i];
                float v=0;
                for (int j=0; j<L; j++) v+=r.z[j]*w[j];
                for (auto j:r.idx) v+=w[j];
                float y=.72f*r.result+(r.result>0?5:r.result<0?-5:0);
                float diff=clamp(y-v,-38.f,38.f)*rate;
                if (i>=end) { err+=(y-v)*(y-v); continue; }
                for (int j=0; j<L; j++) w[j]+=lr[j]*r.z[j]*diff;
                for (auto j:r.idx) w[j]+=lr[j]*(diff-w[j]*(45.f/(cnt[j]+1)));
            }
            if (epoch==0 || epoch==13) {
                #pragma omp critical
                {
                    cerr<<k<<" e"<<epoch<<" n="<<rows.size()<<" rmse="<<sqrt(err/(rows.size()-end))<<" ";
                    for (int j=0; j<L; j++) cerr<<w[j]<<" ";
                    cerr<<endl;
                }
            }
        }

        // 展开对称索引，量化为有符号 16 位整数。实战查询不再做镜像变换。
        ofstream out("phase"+to_string(k),ios::binary);
        out.exceptions(ios::badbit|ios::failbit);
        for (int i=0; i<N; i++) {
            int16_t v=round(w[i<16?i:revmap[i]]*128);
            out.write((char*)&v,2);
        }
        out.close();
    }
}
