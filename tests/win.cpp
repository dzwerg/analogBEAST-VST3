#include "platform.h"
#include <windows.h>
#include <string>
#include <cstdio>
static void waitUI(int ms){
 auto end=GetTickCount64()+ms;MSG m;
 while(GetTickCount64()<end){
  while(PeekMessageW(&m,nullptr,0,0,PM_REMOVE)){TranslateMessage(&m);DispatchMessageW(&m);}
  Sleep(10);
 }
}
void capture(HWND w,const char* name){
 HDC dc=GetDC(w),buf=CreateCompatibleDC(dc);
 HBITMAP image=CreateCompatibleBitmap(dc,1200,850);
 auto prior=SelectObject(buf,image);PrintWindow(w,buf,3);
 SelectObject(buf,prior);
 BITMAPINFOHEADER h{sizeof(h),1200,850,1,32,BI_RGB};
 BITMAPFILEHEADER f{0x4d42,54+1200*850*4,0,0,54};
 auto data=new char[1200*850*4];
 GetDIBits(buf,image,0,850,data,(BITMAPINFO*)&h,DIB_RGB_COLORS);
 auto file=fopen(name,"wb");fwrite(&f,1,sizeof f,file);fwrite(&h,1,sizeof h,file);fwrite(data,1,1200*850*4,file);fclose(file);
 delete[] data;DeleteObject(image);DeleteDC(buf);ReleaseDC(w,dc);
}
int main(int argc,char** argv){
 OleInitialize(nullptr);SetProcessDPIAware();
 auto mod=LoadLibraryA(argv[1]);if(!mod)return 2;
 if(!((bool(*)())GetProcAddress(mod,"InitDll"))())return 3;
 auto get=(Steinberg::IPluginFactory*(*)())GetProcAddress(mod,"GetPluginFactory");
 HWND w=CreateWindowW(L"STATIC",L"analogBEAST",WS_VISIBLE|WS_POPUP,0,0,1200,850,nullptr,nullptr,GetModuleHandleW(nullptr),nullptr);
 SetForegroundWindow(w);
 TestView v(get(),w,Steinberg::kPlatformTypeHWND);
 waitUI(10000);capture(w,"instrument.bmp");
 for(int x:{708,889}){
  SetCursorPos(x,56);waitUI(200);
  mouse_event(MOUSEEVENTF_LEFTDOWN,0,0,0,0);waitUI(80);mouse_event(MOUSEEVENTF_LEFTUP,0,0,0,0);
  waitUI(900);capture(w,x==708?"next.bmp":"teacher.bmp");
 }
 printf("Host change %d\n",v.changed());
 return v.changed()?0:6;
}
