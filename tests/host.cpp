#include "../src/plugin.h"
#include "public.sdk/source/common/memorystream.h"
#include "public.sdk/source/vst/hosting/parameterchanges.h"
#include "public.sdk/source/vst/hosting/eventlist.h"
#include <iostream>
IPlugView* PLUGIN_API Beast::createView(FIDString){return nullptr;}
#define CHECK(x) if(!(x)){std::cerr<<"Failed line "<<__LINE__<<": "<<#x<<"\n";return 1;}
int main(){
 Beast p;
 CHECK(p.initialize(nullptr)==kResultOk);
 ParamID bend,mod,hold;
 CHECK(p.getMidiControllerAssignment(0,0,kPitchBend,bend)==kResultOk);
 CHECK(p.getMidiControllerAssignment(0,0,1,mod)==kResultOk);
 CHECK(p.getMidiControllerAssignment(0,0,64,hold)==kResultOk);
 unsigned seen=0;
 for(double rate:{44100.,48000.,88200.,96000.,192000.}){
 ProcessSetup setup{kRealtime,kSample32,2048,rate};
 p.setupProcessing(setup);p.setActive(true);p.setProcessing(true);
 float l[2048]{},r[2048]{};
 float* channels[]={l,r};AudioBusBuffers bus{};
 bus.numChannels=2;bus.channelBuffers32=channels;
 ProcessData d;d.outputs=&bus;d.numOutputs=1;
 EventList events;d.inputEvents=&events;
 for(int j=0;j<6;j++){
  Event e{};e.type=Event::kNoteOnEvent;e.noteOn.pitch=48+j*4;e.noteOn.noteId=j;e.noteOn.velocity=.75f;e.sampleOffset=j*2;
  events.addEvent(e);
 }
 ParameterChanges automation(5);d.inputParameterChanges=&automation;
 auto point=[&](ParamID id,int time,double value){int32 ix=0;auto q=automation.addParameterData(id,ix);q->addPoint(time,value,ix);};
 point(1,0,.1);point(1,12,.8);point(bend,2,.56);point(hold,6,1);point(mod,7,.35);
 d.numSamples=32;p.process(d);events.clear();automation.clearQueue();
 for(int j=0;j<6;j++){Event e{};e.type=Event::kNoteOffEvent;e.noteOff.noteId=j;e.noteOff.pitch=48+j*4;events.addEvent(e);}
 double energy=0;
 for(int n:{1,7,32,63,128,255,512,1024,2048}){
 d.numSamples=n;CHECK(p.process(d)==kResultOk);events.clear();
 for(int i=0;i<n;i++){CHECK(std::isfinite(l[i])&&l[i]==r[i]&&std::abs(l[i])<1);energy+=l[i]*l[i];}
 }
 CHECK(energy>.001);
 CHECK(p.message("poll",seen).find("window.receive([102,")==0);
 p.message("meta e30=",seen);
 MemoryStream state;CHECK(p.getState(&state)==kResultOk);
 p.message("set 0 42 43 1234",seen);
 state.seek(0,IBStream::kIBSeekSet,nullptr);
 CHECK(p.setState(&state)==kResultOk);
 CHECK(std::abs(p.getParamNormalized(1)-102./127)<.00001);
 CHECK(p.message("poll",seen).find("e30=")!=std::string::npos);
 MemoryStream truncated;CHECK(p.setState(&truncated)!=kResultOk);
 point(hold,0,0);p.process(d);p.setProcessing(false);p.setActive(false);
 }
 p.terminate();std::cout<<"Automation, state, rates, MIDI and stereo passed\n";
}
