// SPDX-License-Identifier: GPL-3.0-only
#pragma once
#include "synth.h"
#include "public.sdk/source/vst/vstsinglecomponenteffect.h"
#include "public.sdk/source/main/pluginfactory.h"
#include "pluginterfaces/vst/ivstevents.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"
#include "pluginterfaces/vst/ivstmidicontrollers.h"
#include "base/source/fstreamer.h"
#include "pluginterfaces/base/ustring.h"
#include <atomic>
#include <array>
#include <string>
#include <sstream>
using namespace Steinberg;
using namespace Steinberg::Vst;
class Beast final:public SingleComponentEffect,public IMidiMapping{
 static constexpr int lanes=44+16*4;
 Synth synth;
 int values[44]{};
 std::atomic<int> saved[44]{};
 std::atomic<bool> dirty{true};
 struct Command{int type,id,pitch,velocity;};
 Command commands[256]{};
 std::atomic<unsigned> head{0},tail{0},cursor{0};
 std::atomic<bool> overflow{false};
 std::atomic<float> trace[4096]{};
 std::string metadata;
 unsigned revision=1;
 static double norm(int i,int v){return double(v-spec[i].lo)/std::max(1,spec[i].hi-spec[i].lo);}
 void sync(){
  for(int i=0;i<44;i++)values[i]=saved[i].load();
  synth.params(values);
 }
 void change(int id,double v){
  if(id<0||id>=lanes||!std::isfinite(v))return;
  v=std::clamp(v,0.,1.);
  if(id<44){
   if(id==21){if(v>.5)++synth.field.reset_generation[0];return;}
   int val=spec[id].lo+int(std::round(v*(spec[id].hi-spec[id].lo)));
   saved[id]=values[id]=val;
   synth.params(values);
  }else{
   int c=(id-44)/4;
   switch((id-44)%4){
    case 0:synth.bend[c]=float(v*2-1);break;
    case 1:synth.wheel[c]=int(std::round(v*127));break;
    case 2:synth.sustain(c,v>=.5);break;
    case 3:synth.panic();break;
   }
  }
 }
 void enqueue(Command c){
  unsigned h=head.load();
  if(h-tail.load()>=256){overflow=true;return;}
  commands[h%256]=c;head.store(h+1);
 }
public:
 Beast(){for(int i=0;i<44;i++)saved[i]=spec[i].init;}
 REFCOUNT_METHODS(SingleComponentEffect)
 tresult PLUGIN_API queryInterface(const TUID uid,void** out) override{
  QUERY_INTERFACE(uid,out,IMidiMapping::iid,IMidiMapping)
  return SingleComponentEffect::queryInterface(uid,out);
 }
 static FUnknown* make(void*){return static_cast<IComponent*>(new Beast);}
 IPlugView* PLUGIN_API createView(FIDString) override;
 tresult PLUGIN_API initialize(FUnknown* host) override{
  auto r=SingleComponentEffect::initialize(host);if(r!=kResultOk)return r;
  addEventInput(STR16("MIDI"));addAudioOutput(STR16("Stereo"),SpeakerArr::kStereo);
  for(int i=0;i<44;i++){
   auto s=spec[i];UString128 name(s.name);
   auto* q=new RangeParameter(name,i+1,nullptr,s.lo,i==21?1:s.hi,s.init,i==21?1:s.hi-s.lo);
   q->setPrecision(0);parameters.addParameter(q);
  }
  for(int i=44;i<lanes;i++){
   const char* labels[]={"Pitch bend","Mod wheel","Sustain","All notes off"};
   UString128 name((std::string(labels[i%4])+" "+std::to_string((i-44)/4+1)).c_str());
   parameters.addParameter(name,nullptr,0,i%4==0?.5:0,ParameterInfo::kIsHidden,i+1);
  }
  return kResultOk;
 }
 tresult PLUGIN_API getParamValueByString(ParamID id,Vst::TChar* text,ParamValue& value) override{
  if(!text)return kInvalidArgument;
  auto* parameter=getParameterObject(id);
  if(parameter&&parameter->getInfo().stepCount==1){
   if(std::u16string(text)==u"On"){value=1;return kResultOk;}
   if(std::u16string(text)==u"Off"){value=0;return kResultOk;}
  }
  return SingleComponentEffect::getParamValueByString(id,text,value);
 }
 tresult PLUGIN_API getMidiControllerAssignment(int32 bus,int16 c,CtrlNumber cc,ParamID& id) override{
  if(bus||c<0||c>=16)return kResultFalse;
  int lane=cc==kPitchBend?0:cc==1?1:cc==64?2:cc==120||cc==123?3:-1;
  if(lane<0)return kResultFalse;
  id=45+c*4+lane;return kResultOk;
 }
 tresult PLUGIN_API setActive(TBool on) override{
  if(on){sync();synth.prepare(processSetup.sampleRate,values);}else synth.panic();
  return kResultOk;
 }
 tresult PLUGIN_API setProcessing(TBool on) override{if(!on)synth.panic();return kResultOk;}
 tresult PLUGIN_API getState(IBStream* stream) override{
  if(!stream)return kInvalidArgument;
  IBStreamer s(stream,kLittleEndian);
  if(!s.writeInt32(0x41420100))return kResultFalse;
  for(auto& n:saved)if(!s.writeInt32(n.load()))return kResultFalse;
  int32 size=int32(metadata.size());
  return s.writeInt32(size)&&(!size||s.writeRaw(metadata.data(),size)==size)?kResultOk:kResultFalse;
 }
 tresult PLUGIN_API setState(IBStream* stream) override{
  if(!stream)return kInvalidArgument;
  IBStreamer s(stream,kLittleEndian);int32 version,size,next[44];
  if(!s.readInt32(version)||version!=0x41420100)return kResultFalse;
  for(int i=0;i<44;i++)if(!s.readInt32(next[i])||next[i]<spec[i].lo||next[i]>spec[i].hi)return kResultFalse;
  if(!s.readInt32(size)||size<0||size>1048576)return kResultFalse;
  std::string data(size,' ');
  if(size&&s.readRaw(data.data(),size)!=size)return kResultFalse;
  if(data.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=")!=std::string::npos)return kResultFalse;
  metadata=data;revision++;
  for(int i=0;i<44;i++){saved[i]=next[i];setParamNormalized(i+1,norm(i,next[i]));}
  dirty=true;return kResultOk;
 }
 tresult PLUGIN_API process(ProcessData& d) override{
  if(d.symbolicSampleSize!=kSample32)return kResultFalse;
  if(dirty.exchange(false))sync();
  auto h=head.load();
  for(unsigned t=tail.load();t!=h;){
   auto c=commands[t++%256];tail.store(t);
   if(c.type==1)synth.note(-2LL-c.id,c.pitch,c.velocity/127.);
   if(c.type==2)synth.off(-2LL-c.id);
   if(c.type==3)synth.panic();
   if(c.type==4)++synth.field.reset_generation[0];
   if(c.type==5)synth.bend[0]=c.id/8192.f;
   if(c.type==6)for(auto& key:synth.voices)if(key.active&&key.id<=-2){key.tail=true;key.flags|=2;}
  }
  if(overflow.exchange(false))synth.panic();
  struct Point{IParamValueQueue* q;int n,at;double value;};
  Point points[lanes];int used=0;
  if(auto* changes=d.inputParameterChanges)for(int i=0;i<changes->getParameterCount()&&used<lanes;i++){
   auto q=changes->getParameterData(i);auto& pt=points[used];
   if(q&&q->getPoint(0,pt.at,pt.value)==kResultOk){pt.q=q;pt.n=1;used++;}
  }
  auto events=d.inputEvents;int ne=events?events->getEventCount():0,ei=0;
  unsigned w=cursor.load();
  for(int i=0;i<std::max(1,d.numSamples);i++){
   for(int j=0;j<used;j++){
    auto& pt=points[j];
    while(pt.q&&pt.at<=i){
     change(int(pt.q->getParameterId())-1,pt.value);
     if(pt.n>=pt.q->getPointCount()||pt.q->getPoint(pt.n++,pt.at,pt.value)!=kResultOk)pt.q=nullptr;
    }
   }
   while(ei<ne){
    Event e{};if(events->getEvent(ei,e)!=kResultOk){ei++;continue;}
    if(e.sampleOffset>i)break;ei++;
    auto key=[](auto& ev)->int64_t{return ev.noteId>=0?ev.noteId:0x100000000LL+ev.channel*128+ev.pitch;};
    if(e.type==Event::kNoteOnEvent&&unsigned(e.noteOn.channel)<16&&unsigned(e.noteOn.pitch)<128)
      synth.note(key(e.noteOn),e.noteOn.pitch,e.noteOn.velocity,e.noteOn.channel);
    if(e.type==Event::kNoteOffEvent)synth.off(key(e.noteOff));
   }
   if(i>=d.numSamples)break;
   float x=synth.next();trace[w++%4096].store(x,std::memory_order_relaxed);
   if(d.numOutputs&&d.outputs&&d.outputs[0].channelBuffers32){
    auto& o=d.outputs[0];o.silenceFlags=0;
    for(int c=0;c<o.numChannels;c++)if(o.channelBuffers32[c])o.channelBuffers32[c][i]=x;
   }
  }
  cursor=w;return kResultOk;
 }
 std::string message(const std::string& msg,unsigned& seen){
  std::istringstream in(msg);std::string op;in>>op;
  if(op=="poll"){
   std::string js="window.receive([";
   for(auto& v:saved)js+=std::to_string(v.load())+",";
   js+="],[";
   unsigned w=cursor.load();
   for(unsigned j=w-2048;j!=w;j++)js+=std::to_string(int(trace[j%4096].load()*32767))+",";
   js+="],";
   if(seen!=revision){seen=revision;js+="\""+metadata+"\"";}else js+="null";
   return js+")";
  }
  int i=0,v=0,z=0;
  if(op=="set"){
   while(in>>i>>v)if(i>=0&&i<44&&i!=21&&v>=spec[i].lo&&v<=spec[i].hi){
    saved[i]=v;auto n=norm(i,v);beginEdit(i+1);setParamNormalized(i+1,n);performEdit(i+1,n);endEdit(i+1);dirty=true;
   }
  }else if(op=="meta"&&msg.size()<1048576){in>>metadata;setDirty(true);}
  else if(op=="on"&&in>>i>>v>>z&&i>=0&&unsigned(v)<128&&unsigned(z)<=127)enqueue({1,i,v,z});
  else if(op=="off"&&in>>i)enqueue({2,i});
  else if(op=="panic")enqueue({3});
  else if(op=="detach")enqueue({6});
  else if(op=="reset")enqueue({4});
  else if(op=="bend"&&in>>i&&i>=-8192&&i<=8192)enqueue({5,i});
  return {};
 }
};
