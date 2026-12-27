#include "pluginterfaces/base/ipluginbase.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/gui/iplugview.h"
#include <gtk/gtkx.h>
#include <X11/Xlib.h>
#include <dlfcn.h>
#include <cstdio>
using namespace Steinberg;
using namespace Steinberg::Vst;
int main(int argc,char** argv){
 gtk_init(&argc,&argv);
 auto lib=dlopen(argv[1],RTLD_NOW|RTLD_LOCAL);
 if(!lib){puts(dlerror());return 2;}
 auto entry=(bool(*)(void*))dlsym(lib,"ModuleEntry");
 entry(lib);
 auto factory=((IPluginFactory*(*)())dlsym(lib,"GetPluginFactory"))();
 PClassInfo info{};factory->getClassInfo(0,&info);
 IComponent* part=nullptr;
 if(factory->createInstance(info.cid,IComponent::iid,(void**)&part)!=kResultOk)return 3;
 part->initialize(nullptr);
 FUnknownPtr<IEditController> controller(part);
 auto view=controller->createView(ViewType::kEditor);
 Display* display=XOpenDisplay(nullptr);
 auto frame=XCreateSimpleWindow(display,DefaultRootWindow(display),0,0,1200,850,0,0,0);
 XStoreName(display,frame,"analogBEAST Host");
 XMapRaised(display,frame);
 XSync(display,False);
 if(!view||view->attached((void*)frame,kPlatformTypeX11EmbedWindowID)!=kResultOk)return 4;
 ViewRect rect(0,0,1200,850);view->onSize(&rect);
 FUnknownPtr<IAudioProcessor> audio(part);
 ProcessSetup setup{kRealtime,kSample32,480,48000};
 audio->setupProcessing(setup);part->setActive(true);audio->setProcessing(true);
 g_timeout_add(10,[](gpointer data)->gboolean{
  auto* proc=(IAudioProcessor*)data;
  float l[480],r[480];float* channels[]={l,r};
  AudioBusBuffers bus{};bus.numChannels=2;bus.channelBuffers32=channels;
  ProcessData d;d.outputs=&bus;d.numOutputs=1;d.numSamples=480;
  proc->process(d);
  return TRUE;
 },audio.get());
 gtk_main();view->removed();view->release();audio->setProcessing(false);part->setActive(false);part->terminate();part->release();
}
