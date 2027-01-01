#define main generate_games
#include "games.cpp"
#undef main
#include <immintrin.h>
struct Pattern{int group;vector<int> sq;U mask=0;int lut[1024]={};} pats[]={
#include "../pats.h"
};
const int NP=size(pats),K=11;
int starts[K+1]={16},lens[K],revmap[200000];
void prepare(){
 for(auto &a:pats)lens[a.group]=a.sq.size();
 for(int j=0;j<K;j++){
 int size=pow(3,lens[j]);starts[j+1]=starts[j]+size;
 for(int x=0;x<size;x++){
 int r=0;
 for(int i=0;i<lens[j];i++){
 int k=j==8?(i%3)*3+i/3:j==9?i:j==10&&i<8?7-i:j==10?17-i:lens[j]-1-i;
 r+=((x/(int)pow(3,k))%3)*(int)pow(3,i);
 }
 revmap[starts[j]+x]=starts[j]+min(r,x);
 }}
 for(auto &a:pats){
 for(int i:a.sq)a.mask|=U(1)<<i;
 for(int i=0;i<(1<<a.sq.size());i++){
 U b=_pdep_u64(i,a.mask);int t=0;for(auto it=a.sq.rbegin();it!=a.sq.rend();++it)t=t*3+((b>>*it)&1);
 a.lut[i]=t;
 }}
}
const int L=11;
struct Row{int idx[NP];int8_t z[L],result;};
Row features(Record rec){
 U p=rec.p,o=rec.o,em=~(p|o),m=moves(p,o),n=moves(o,p),d=adj(corners&em),x=0x0042000000004200ULL;
 int f[]={1,pc(m)-pc(n),pc(adj(o)&em)-pc(adj(p)&em),diff(p,o,adj(em)),diff(p,o,corners),diff(m,n,corners),diff(p,o,d&x),diff(p,o,d&edges),diff(p,o,edges),pc(p)-pc(o),rec.e%2?1:-1};
 Row r;for(int i=0;i<L;i++)r.z[i]=f[i];r.result=rec.y;
 int i=0;for(auto &a:pats)r.idx[i++]=revmap[starts[a.group]+a.lut[_pext_u64(p,a.mask)]+2*a.lut[_pext_u64(o,a.mask)]];
 return r;
}
int main(){
 prepare();int bounds[]={0,12,20,28,36,44,60};
 vector<Record> data[6];
 for(int i=0;i<7;i++){
 ifstream in("game"+to_string(i),ios::binary);Record r;
 while(in.read((char*)&r,sizeof r)){
 int j=0;while(bounds[j+1]<r.e)++j;data[j].push_back(r);
 }}
 int N=starts[K];cerr<<NP<<" pats, "<<N<<" weights\n";
 #pragma omp parallel for num_threads(6)
 for(int k=0;k<6;k++){
 vector<Row> rows;rows.reserve(data[k].size());
 for(auto r:data[k])rows.push_back(features(r));
 vector<Record>().swap(data[k]);
 int end=rows.size()*99/100;
 vector<float>w(N),lr(N),cnt(N);
 for(int i=0;i<end;i++)for(auto j:rows[i].idx)cnt[j]++;
 for(int i=16;i<N;i++)lr[i]=min(.0018f,0.72f/(cnt[i]+120));
 float init[L]={0,1.1,.45,-.35,12,7,-4,-2,.8,0,0};
 float scale[L]={2,22,35,64,1,1,1,2,14,150,2};
 for(int j=0;j<L;j++)w[j]=init[j],lr[j]=.000025f/scale[j];
 for(int epoch=0;epoch<14;epoch++){
 double err=0;
 float rate=epoch<8?1:epoch<12?.6:.25;
 for(int i=0;i<rows.size();i++){
 auto &r=rows[i];float v=0;
 for(int j=0;j<L;j++)v+=r.z[j]*w[j];
 for(auto j:r.idx)v+=w[j];
 float y=.72f*r.result+(r.result>0?5:r.result<0?-5:0);
 float diff=clamp(y-v,-38.f,38.f)*rate;
 if(i>=end){err+=(y-v)*(y-v);continue;}
 for(int j=0;j<L;j++)w[j]+=lr[j]*r.z[j]*diff;
 for(auto j:r.idx)w[j]+=lr[j]*(diff-w[j]*(45.f/(cnt[j]+1)));
 }
 if(epoch==0||epoch==13){
 #pragma omp critical
 {cerr<<k<<" e"<<epoch<<" n="<<rows.size()<<" rmse="<<sqrt(err/(rows.size()-end))<<" ";for(int j=0;j<L;j++)cerr<<w[j]<<" ";cerr<<endl;}
 }}
 ofstream out("phase"+to_string(k),ios::binary);
 for(int i=0;i<N;i++){int16_t v=round(w[i<16?i:revmap[i]]*128);out.write((char*)&v,2);}
 }
}
