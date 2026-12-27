#include "../src/synth.h"
#include <cstdio>
#include <ctime>
int main(){
 int p[44];double rate;
 while(scanf("%lf",&rate)==1){
 for(int& x:p)if(scanf("%d",&x)!=1)return 2;
 Synth s{};s.prepare(rate,p);
 for(int i=0;i<6;i++)s.note(i,42+5*i,.8);
 double sum=0; auto start=clock();
 for(int i=0;i<rate*4;i++){
 if(i%int(rate)==0)for(int j=0;j<6;j++)s.note(j,42+5*j,.8);
 auto x=s.next();sum+=x*x;
 }
 printf("%.0f %.3f%% %.6f\n",rate,100.*(clock()-start)/CLOCKS_PER_SEC/4.,sum);
 }
}
