#include "pluginterfaces/base/ipluginbase.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstaudioprocessor.h"
#include "pluginterfaces/gui/iplugview.h"
#include <gtk/gtkx.h>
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
 GtkWidget* frame=gtk_window_new(GTK_WINDOW_TOPLEVEL);
 gtk_window_set_title(GTK_WINDOW(frame),"analogBEAST Host");
 gtk_window_set_default_size(GTK_WINDOW(frame),1200,850);
 auto socket=gtk_socket_new();
 gtk_container_add(GTK_CONTAINER(frame),socket);gtk_widget_show_all(frame);
 if(!view||view->attached((void*)gtk_socket_get_id(GTK_SOCKET(socket)),kPlatformTypeX11EmbedWindowID)!=kResultOk)return 4;
 g_signal_connect(frame,"delete-event",G_CALLBACK(+[](GtkWidget*,GdkEvent*,gpointer)->gboolean{gtk_main_quit();return TRUE;}),nullptr);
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
