#pragma once
#include "window.h"
#include "public.sdk/source/common/pluginview.h"
class Editor final:public CPluginView
#if SMTG_OS_LINUX
 ,public Linux::ITimerHandler
#endif
{
 IPtr<Beast> owner;
 std::unique_ptr<WindowInterface> window;
 unsigned seen=0;
#if SMTG_OS_LINUX
 IPtr<Linux::IRunLoop> loop;
public:
 REFCOUNT_METHODS(CPluginView)
 tresult PLUGIN_API queryInterface(const TUID id,void** out) override{
  QUERY_INTERFACE(id,out,Linux::ITimerHandler::iid,Linux::ITimerHandler)
  return CPluginView::queryInterface(id,out);
 }
 void PLUGIN_API onTimer() override{if(window)window->pump();}
#endif
public:
 explicit Editor(Beast* b):owner(b){setRect(ViewRect(0,0,1200,850));}
 tresult PLUGIN_API isPlatformTypeSupported(FIDString type) override{
#if SMTG_OS_LINUX
 auto target=kPlatformTypeX11EmbedWindowID;
#elif SMTG_OS_WINDOWS
 auto target=kPlatformTypeHWND;
#else
 auto target=kPlatformTypeNSView;
#endif
 return type&&!strcmp(type,target)?kResultTrue:kResultFalse;
 }
 tresult PLUGIN_API attached(void* parent,FIDString type) override{
  if(!parent||window||isPlatformTypeSupported(type)!=kResultTrue)return kResultFalse;
  seen=0;
  window=openPanel(parent,[this](auto& m){return owner->message(m,seen);});
  if(!window)return kResultFalse;
#if SMTG_OS_LINUX
  loop=FUnknownPtr<Linux::IRunLoop>(plugFrame);
  if(loop&&loop->registerTimer(this,12)!=kResultOk)loop=nullptr;
#endif
  window->resize(rect.getWidth(),rect.getHeight());
  return CPluginView::attached(parent,type);
 }
 tresult PLUGIN_API removed() override{
#if SMTG_OS_LINUX
  if(loop)loop->unregisterTimer(this);
  loop=nullptr;
#endif
  window.reset();owner->message("detach",seen);return CPluginView::removed();
 }
 tresult PLUGIN_API canResize() override{return kResultTrue;}
 tresult PLUGIN_API checkSizeConstraint(ViewRect* r) override{
  if(!r)return kInvalidArgument;
  r->right=r->left+std::clamp<int>(r->getWidth(),760,2400);
  r->bottom=r->top+std::clamp<int>(r->getHeight(),480,1800);
  return kResultTrue;
 }
 tresult PLUGIN_API onSize(ViewRect* r) override{
  if(!r)return kInvalidArgument;
  if(window)window->resize(r->getWidth(),r->getHeight());
  return CPluginView::onSize(r);
 }
};
