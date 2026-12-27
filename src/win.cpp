#define NOMINMAX
#include <windows.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wincrypt.h>
#include <wrl.h>
#include <WebView2.h>
#include <vector>
#include "window.h"
#include "page.inc"
using namespace Microsoft::WRL;
namespace {
std::wstring wide(const char* x){
 int n=MultiByteToWideChar(CP_UTF8,0,x,-1,nullptr,0);
 std::wstring w(n,0);MultiByteToWideChar(CP_UTF8,0,x,-1,w.data(),n);return w;
}
void save(HWND parent,std::wstring s){
 auto pos=s.find(L' ',5);if(pos==s.npos)return;
 wchar_t name[MAX_PATH]{};
 wcsncpy_s(name,s.substr(5,pos-5).c_str(),_TRUNCATE);
 UrlUnescapeW(name,nullptr,nullptr,URL_UNESCAPE_INPLACE);
 OPENFILENAMEW dialog{};dialog.lStructSize=sizeof(dialog);dialog.hwndOwner=parent;
 dialog.lpstrFile=name;dialog.nMaxFile=MAX_PATH;dialog.Flags=OFN_OVERWRITEPROMPT|OFN_NOCHANGEDIR;
 if(!GetSaveFileNameW(&dialog))return;
 auto data=s.c_str()+pos+1;DWORD size=0;
 if(!CryptStringToBinaryW(data,0,CRYPT_STRING_BASE64,nullptr,&size,nullptr,nullptr))return;
 std::vector<BYTE> bytes(size);
 if(!CryptStringToBinaryW(data,0,CRYPT_STRING_BASE64,bytes.data(),&size,nullptr,nullptr))return;
 HANDLE file=CreateFileW(name,GENERIC_WRITE,0,nullptr,CREATE_ALWAYS,FILE_ATTRIBUTE_NORMAL,nullptr);
 if(file!=INVALID_HANDLE_VALUE){DWORD written;WriteFile(file,bytes.data(),size,&written,nullptr);CloseHandle(file);}
}
struct State{
 HWND parent;
 RECT rect{0,0,1200,780};
 Respond send;
 ComPtr<ICoreWebView2Controller> controller;
 ComPtr<ICoreWebView2> web;
};
struct WindowsPanel:WindowInterface{
 std::shared_ptr<State> state=std::make_shared<State>();
 WindowsPanel(void* parent,Respond cb){
  state->parent=(HWND)parent;state->send=std::move(cb);
  std::weak_ptr<State> weak=state;
  wchar_t dir[MAX_PATH]{};SHGetFolderPathW(nullptr,CSIDL_LOCAL_APPDATA,nullptr,0,dir);
  auto path=std::wstring(dir)+L"\\analogBEAST-VST3";
  CreateCoreWebView2EnvironmentWithOptions(nullptr,path.c_str(),nullptr,Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
   [weak](HRESULT result,ICoreWebView2Environment* env)->HRESULT{
    auto s=weak.lock();if(!s||FAILED(result)||!env)return S_OK;
    return env->CreateCoreWebView2Controller(s->parent,Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
     [weak](HRESULT result,ICoreWebView2Controller* ctl)->HRESULT{
      auto s=weak.lock();if(!s||FAILED(result)||!ctl)return S_OK;
      s->controller=ctl;ctl->put_Bounds(s->rect);ctl->put_IsVisible(TRUE);
      ctl->get_CoreWebView2(&s->web);
      EventRegistrationToken token{};
      s->web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
       [weak](ICoreWebView2* web,ICoreWebView2WebMessageReceivedEventArgs* args)->HRESULT{
        auto s=weak.lock();if(!s)return S_OK;
        LPWSTR raw=nullptr;if(FAILED(args->TryGetWebMessageAsString(&raw)))return S_OK;
        std::wstring msg(raw);CoTaskMemFree(raw);
        if(msg.rfind(L"save ",0)==0){save(s->parent,msg);return S_OK;}
        auto js=s->send(std::string(msg.begin(),msg.end()));
        if(!js.empty())web->ExecuteScript(wide(js.c_str()).c_str(),nullptr);
        return S_OK;
       }).Get(),&token);
      return s->web->NavigateToString(wide((const char*)page).c_str());
     }).Get());
   }).Get());
 }
 void resize(int w,int h)override{state->rect={0,0,w,h};if(state->controller)state->controller->put_Bounds(state->rect);}
 ~WindowsPanel(){if(state->controller)state->controller->Close();}
};
}
std::unique_ptr<WindowInterface> openPanel(void* parent,Respond cb){return std::make_unique<WindowsPanel>(parent,std::move(cb));}
