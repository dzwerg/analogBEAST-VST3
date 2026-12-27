// SPDX-License-Identifier: GPL-3.0-only
// Native translation of WEB public/engine.js. All mutable FIELD data belongs to this instance.
#pragma once
#include "generated.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
struct Synth{
 Field field{};
 struct Key{
  Field::Voice state{};
  int64_t id=0;
  unsigned flags=0;
  uint64_t order=0;
  int pitch=0,ch=0;
  double velocity=0,amp=0;
  bool active=false,tail=false,fresh=true,attack=false,pending=false;
 } voices[6];
 int p[44]{},out[128]{},wheel[16]{};
 float mix[160]{},kernel[256][32]{},bend[16]{};
 bool pedal[16]{};
 double gain=0,volume=0,atk=0,dec=0,sus=0,rel=0,pos=128,ratio=2;
 uint64_t order=0;
 static double seconds(int x,const double (&ys)[6]){
  constexpr int xs[]={64,4096,8192,12288,15040,16320};
  int j=1;while(j<5&&x>xs[j])++j;
  return ys[j-1]+(ys[j]-ys[j-1])*(x-xs[j-1])/(xs[j]-xs[j-1]);
 }
 void params(const int* values){
  std::copy_n(values,44,p);
  atk=1/std::max(1.,88200*seconds(p[39],{0,.02,.25,4,10.142857142857142,13}));
  dec=1-std::pow(.001,1/(88200*seconds(p[40],{.1,.6,1.4,3.7,16.873015873015873,23})));
  sus=p[41]/32767.;
  rel=std::pow(.001,1/(88200*seconds(p[42],{24,3.6,1.4,.6,.2,.04})));
  volume=p[43]/32767.;
 }
 void prepare(double rate,const int* values){
  params(values);gain=volume;ratio=88200/rate;panic();
  constexpr double pi=3.141592653589793;
  double cutoff=std::min(1.,rate/88200)*.92;
  for(int j=0;j<256;j++){
   double sum=0;
   for(int k=0;k<32;k++){
    double x=k-15-j/256.;
    double t=(.5+.5*std::cos(pi*x/16))*(x==0?cutoff:std::sin(pi*x*cutoff)/(pi*x));
    kernel[j][k]=float(t);sum+=t;
   }
   for(float& x:kernel[j])x=float(x/sum);
  }
 }
 void panic(){
  for(auto& k:voices)k=Key{};
  for(auto& b:bend)b=0;
  for(auto& s:pedal)s=false;
  for(auto& w:wheel)w=0;
  std::fill_n(mix,160,0.f);pos=128;field.last_pitch[0]=0;
 }
 void sustain(int c,bool down){
  pedal[c]=down;
  if(!down)for(auto& k:voices)if(k.active&&k.ch==c&&k.pending){k.pending=false;k.tail=true;k.flags|=2;}
 }
 void off(int64_t id){
  for(auto& k:voices)if(k.active&&!k.tail&&id==k.id){
   if(pedal[k.ch]){k.pending=true;k.id=-1;}
   else{k.tail=true;k.flags|=2;}
  }
 }
 void note(int64_t id,int pitch,double velocity,int ch=0){
  off(id);if(velocity<=0)return;
  auto* v=voices;
  for(auto& k:voices){
   if(!k.active){v=&k;break;}
   if(k.tail!=v->tail?k.tail:k.order<v->order)v=&k;
  }
  v->id=id;v->pitch=pitch;v->velocity=velocity;v->ch=ch;v->order=++order;
  v->amp=0;v->attack=v->active=true;v->tail=v->pending=false;
  v->flags=v->fresh?5:1;v->fresh=false;
 }
 void block(){
  std::copy_n(mix+128,32,mix);std::fill_n(mix+32,128,0.f);
  std::copy_n(p+8,31,field.extras[0]);
  for(unsigned j=0;j<6;j++){
   auto& k=voices[j];if(!k.active)continue;
   field.extras[0][Field::CTRL2]=std::min(127,p[11]+wheel[k.ch]);
   auto step=unsigned(std::round(4294967296.*440/88200*std::exp2((k.pitch-69)/12.+bend[k.ch])));
   Field::Op1fVoiceBlock b{52,0,j,step,k.flags,out,p,&k.state};
   field.abfield_render(&b);k.flags=0;
   for(int i=0;i<128;i++){
    if(k.tail&&k.amp>0)k.amp*=rel;
    else if(k.attack){k.amp=std::min(1.,k.amp+atk);k.attack=k.amp<1;}
    else k.amp+=(sus-k.amp)*dec;
    if((k.tail||(!k.attack&&!sus))&&k.amp<.0001){k.active=false;break;}
    mix[i+32]+=out[i]/2147483648.*k.amp*k.velocity;
   }
  }
  for(int i=32;i<160;i++){gain+=(volume-gain)*.006;mix[i]*=gain*.55;}
 }
 float next(){
  while(pos>=128){block();pos-=128;}
  int start=int(pos);auto& taps=kernel[int((pos-start)*256)];
  double y=0;for(int j=0;j<32;j++)y+=double(mix[start+j])*taps[j];
  pos+=ratio;double excess=std::abs(y)-.75;
  return float(excess<=0?y:std::copysign(.75+.23*excess/(.23+excess),y));
 }
};
