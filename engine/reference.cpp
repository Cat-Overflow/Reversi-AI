#include "../training/board.hpp"
int main(){
 mt19937 R(353);
 for(int i=0;i<48;i++){
 U p=0x810000000ULL,o=0x1008000000ULL;int e=60;
 while(e>9+i%4){
 U m=moves(p,o);if(!m){swap(p,o);m=moves(p,o);if(!m)break;}
 int a=R()%pc(m);while(a--)m&=m-1;
 U x=m&-m,f=flips(p,o,x);p|=x|f;o^=f;swap(p,o);e--;
 }
 if(!moves(p,o))swap(p,o);
 if(!moves(p,o)){i--;continue;}
 cout<<p<<" "<<o<<" "<<e<<" "<<solve(p,o,-65,65)<<endl;
 }
}
