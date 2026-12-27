#pragma once
#include "pluginterfaces/base/ipluginbase.h"
#include "pluginterfaces/vst/ivsteditcontroller.h"
#include "pluginterfaces/vst/ivstcomponent.h"
#include "pluginterfaces/gui/iplugview.h"
#include <cstdlib>
struct TestView {
 Steinberg::Vst::IComponent* part=nullptr;
 Steinberg::IPlugView* view=nullptr;
 TestView(Steinberg::IPluginFactory* factory,void* parent,const char* platform){
  using namespace Steinberg;
  PClassInfo info{};factory->getClassInfo(0,&info);
  if(factory->createInstance(info.cid,Vst::IComponent::iid,(void**)&part)!=kResultOk)std::abort();
  part->initialize(nullptr);
  FUnknownPtr<Vst::IEditController> ctrl(part);
  view=ctrl->createView(Vst::ViewType::kEditor);
  if(!view||view->attached(parent,platform)!=kResultOk)std::abort();
  ViewRect r(0,0,1200,850);view->onSize(&r);
 }
 bool changed(){Steinberg::FUnknownPtr<Steinberg::Vst::IEditController> c(part);return c->getParamNormalized(1)>82.9/127.&&c->getParamNormalized(1)<83.1/127.;}
 ~TestView(){view->removed();view->release();part->terminate();part->release();}
};
