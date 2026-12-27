#include "../src/synth.h"
#include <cstdio>
#include <chrono>
#ifndef _MSC_VER
namespace mpc {
#include "mpc/field.h"
}
#endif
int main(int argc,char** argv){
 auto start=std::chrono::steady_clock::now();
 int rate,p[44],runs=0;double seconds=0;
 while(scanf("%d",&rate)==1){
  for(int& x:p)if(scanf("%d",&x)!=1)return 1;
  Synth s;s.prepare(rate,p);
#ifndef _MSC_VER
  mpc::Field ref{};mpc::Voice key{};int a[128],b[128],q[38];
  std::copy_n(p,21,q);std::copy_n(p+22,17,q+21);
  Field web{};Field::Voice v{};std::copy_n(p+8,31,web.extras[0]);
  for(unsigned i=0;i<32;i++){
   unsigned flags=i==0?5:i==24?2:0;
   mpc::Op1fVoiceBlock x{0,0,21426141u,flags,a,q,&key};ref.abfield_render(&x);
   Field::Op1fVoiceBlock y{52,0,0,x.step,flags,b,p,&v};web.abfield_render(&y);
   if(memcmp(a,b,sizeof a)){fprintf(stderr,"MPC mismatch %d/%u\n",runs,i);return 2;}
  }
#endif
  float output[24000];
  for(int i=0;i<6;i++)s.note(i,48+i*4,(100-i)/127.);
  for(int i=0;i<24000;i++){
   if(i==14000)for(int j=0;j<6;j++)s.off(j);
   output[i]=s.next();
  }
  fwrite(output,sizeof output,1,stdout);runs++;seconds+=24000./rate;
 }
 fprintf(stderr,"%d renders, elapsed/audio %.4f\n",runs,std::chrono::duration<double>(std::chrono::steady_clock::now()-start).count()/seconds);
}
