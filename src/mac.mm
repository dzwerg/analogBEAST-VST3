#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include "window.h"
#include "page.inc"
@interface ABMessageSink:NSObject<WKScriptMessageHandler, WKUIDelegate>{
@public Respond respond;
}
@end
@implementation ABMessageSink
-(void)userContentController:(WKUserContentController*)controller didReceiveScriptMessage:(WKScriptMessage*)message{
 if(!respond||![message.body isKindOfClass:NSString.class])return;
 NSString* text=message.body;
 if([text hasPrefix:@"save "]){
  NSArray* a=[text componentsSeparatedByString:@" "];if(a.count!=3)return;
  NSData* data=[[NSData alloc] initWithBase64EncodedString:a[2] options:0];if(!data)return;
  NSSavePanel* dialog=[NSSavePanel savePanel];
  dialog.nameFieldStringValue=[[(NSString*)a[1] stringByRemovingPercentEncoding] lastPathComponent];
  if([dialog runModal]==NSModalResponseOK)[data writeToURL:dialog.URL atomically:YES];
  return;
 }
 auto js=respond(text.UTF8String);
 if(!js.empty())[message.webView evaluateJavaScript:[NSString stringWithUTF8String:js.c_str()] completionHandler:nil];
}
-(void)webView:(WKWebView*)view runOpenPanelWithParameters:(WKOpenPanelParameters*)p initiatedByFrame:(WKFrameInfo*)frame completionHandler:(void (^)(NSArray<NSURL*>*))done{
 NSOpenPanel* dlg=[NSOpenPanel openPanel];done([dlg runModal]==NSModalResponseOK?dlg.URLs:nil);
}
@end
namespace {
struct MacPanel:WindowInterface {
 WKWebView* web;
 ABMessageSink* bridge;
 MacPanel(void* parent,Respond cb){
  NSView* host=(__bridge NSView*)parent;
  bridge=[ABMessageSink new];bridge->respond=std::move(cb);
  WKWebViewConfiguration* config=[WKWebViewConfiguration new];
  [config.userContentController addScriptMessageHandler:bridge name:@"beast"];
  web=[[WKWebView alloc] initWithFrame:host.bounds configuration:config];
  web.UIDelegate=bridge;
  [host addSubview:web];
  [web loadHTMLString:[NSString stringWithUTF8String:(const char*)page] baseURL:nil];
 }
 void resize(int w,int h)override{[web setFrameSize:NSMakeSize(w,h)];}
 ~MacPanel(){bridge->respond={};[web.configuration.userContentController removeScriptMessageHandlerForName:@"beast"];[web removeFromSuperview];}
};
}
std::unique_ptr<WindowInterface> openPanel(void* parent,Respond cb){return std::make_unique<MacPanel>(parent,std::move(cb));}
