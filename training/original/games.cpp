#include <bits/stdc++.h>
#include <omp.h>
using namespace std;
using U=uint64_t;
const U inner=0x7e7e7e7e7e7e7e7eULL, corners=0x8100000000000081ULL, edges=0xff818181818181ffULL;
inline int pc(U x){return __builtin_popcountll(x);}
template<int d> inline U sh(U b){if constexpr(d>0)return b<<d;else return b>>(-d);}
template<int d> inline U run(U p,U o){
 U m=abs(d)==8?o:o&inner,t=m&sh<d>(p);
 t|=m&sh<d>(t);
 m&=sh<d>(m);
 t|=m&sh<2*d>(t);t|=m&sh<2*d>(t);return t;
}
template<int d> inline U mov(U p,U o){return sh<d>(run<d>(p,o));}
template<int d> inline U rev(U p,U o,U x){U t=run<d>(x,o);return (sh<d>(t)&p)?t:0;}
#define ALL(f,...) (f<1>(__VA_ARGS__)|f<-1>(__VA_ARGS__)|f<8>(__VA_ARGS__)|f<-8>(__VA_ARGS__)|f<7>(__VA_ARGS__)|f<-7>(__VA_ARGS__)|f<9>(__VA_ARGS__)|f<-9>(__VA_ARGS__))
inline U moves(U p,U o){return ALL(mov,p,o)&~(p|o);}
inline U flips(U p,U o,U x){return ALL(rev,p,o,x);}
inline U adj(U x){U y=((x<<1)&0xfefefefefefefefeULL)|((x>>1)&0x7f7f7f7f7f7f7f7fULL);return y|((x|y)<<8)|((x|y)>>8);}
inline int diff(U p,U o,U b){return pc(p&b)-pc(o&b);}
int eval(U p,U o,int e){
 U em=~(p|o),d=adj(em&corners),m=moves(p,o),n=moves(o,p);
 return (pc(m)-pc(n))*10+diff(m,n,corners)*50+diff(p,o,corners)*130+diff(p,o,edges)*6
 -diff(p,o,d)*32-diff(p,o,adj(em))*3+(pc(adj(o)&em)-pc(adj(p)&em))*4+diff(p,o,~0ULL)*(e<12?3:-1);
}
int solve(U p,U o,int alpha,int beta,bool pass=false){
 U m=moves(p,o);
 if(!m)return pass||~(p|o)==0?pc(p)-pc(o):-solve(o,p,-beta,-alpha,true);
 int best=-100;
 while(m){
 U x=m&-m;m-=x;U f=flips(p,o,x);
 int v=-solve(o^f,p|x|f,-beta,-alpha);
 best=max(best,v);alpha=max(alpha,v);if(alpha>=beta)break;}
 return best;
}
struct Record{U p,o;int8_t y,e; char pad[6];};
thread_local mt19937 rng;
int main(int argc,char**argv){
 int N=atoi(argv[1]);
 #pragma omp parallel num_threads(7)
 {
 int id=omp_get_thread_num();
 rng.seed(2233+id);
 ofstream out("game"+to_string(id),ios::binary);
 #pragma omp for schedule(static)
 for(int g=0;g<N;g++){
 U p=0x0000000810000000ULL,o=0x0000001008000000ULL;int s=1;Record data[64]={};int n=0;int randStart=2+rng()%15;
 for(int e=60;e>0;--e){
 U m=moves(p,o);if(!m){swap(p,o);s=-s;m=moves(p,o);if(!m)break;}
 if(e<=56&&e>=5)data[n++]={p,o,(int8_t)s,(int8_t)e};
 U x=0;
 if(e>8&&(60-e<randStart||rng()%100<7)){
 int idx=rng()%pc(m);while(idx--)m&=m-1;x=m&-m;
 }else{
 int best=-100000;
 while(m){
 U a=m&-m;m-=a;U f=flips(p,o,a),P=p|a|f,Q=o^f;int v;
 if(e<=8)v=-solve(Q,P,-65,min(65,-best));
 else if(g%3==0){
 U replies=moves(Q,P);v=replies?9999:1000;
 while(replies){U b=replies&-replies;replies-=b;U h=flips(Q,P,b);
 v=min(v,eval(P^h,Q|b|h,e-2));if(v<best-18)break;}
 v+=rng()%19;
 }else v=eval(P,Q,e-1)+rng()%30;
 if(v>best)best=v,x=a;
 }
 }
 U f=flips(p,o,x);o^=f;p|=x|f;swap(p,o);s=-s;
 }
 int res=s*(pc(p)-pc(o));for(int i=0;i<n;i++)data[i].y*=res;
 out.write((char*)data,n*sizeof(Record));
 if(id==0&&g%2000==0)cerr<<g*7<<endl;
 }
 }
 return 0;
}
