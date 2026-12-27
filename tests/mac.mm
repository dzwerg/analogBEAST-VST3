#include "platform.h"
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
static void waitUI(double time){
 NSDate* until=[NSDate dateWithTimeIntervalSinceNow:time];
 while([until timeIntervalSinceNow]>0)[NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:.025]];
}
int main(int argc,char** argv){
 @autoreleasepool {
 [NSApplication sharedApplication];[NSApp finishLaunching];
 NSWindow* w=[[NSWindow alloc] initWithContentRect:NSMakeRect(0,0,1200,850) styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
 [w makeKeyAndOrderFront:nil];
 NSBundle* mod=[NSBundle bundleWithPath:[[NSString stringWithUTF8String:argv[1]] stringByStandardizingPath]];
 if(![mod load])return 2;
 CFBundleRef ref=CFBundleCreate(nullptr,(__bridge CFURLRef)mod.bundleURL);
 auto entry=(bool(*)(CFBundleRef))CFBundleGetFunctionPointerForName(ref,CFSTR("bundleEntry"));
 if(!entry||!entry(ref))return 3;
 auto get=(Steinberg::IPluginFactory*(*)())CFBundleGetFunctionPointerForName(ref,CFSTR("GetPluginFactory"));
 TestView v(get(),(__bridge void*)w.contentView,Steinberg::kPlatformTypeNSView);
 waitUI(4);
 WKWebView* web=(WKWebView*)w.contentView.subviews.firstObject;
 if(![web isKindOfClass:WKWebView.class])return 4;
 for(NSString* key in @[@"instrument",@"next",@"teacher"]){
  if(![key isEqualToString:@"instrument"]){
   [web evaluateJavaScript:[NSString stringWithFormat:@"document.getElementById('%@').click()",key] completionHandler:nil];
   waitUI(1);
   if([key isEqualToString:@"next"]&&!v.changed())return 6;
  }
  __block BOOL ok=NO;
  [web takeSnapshotWithConfiguration:nil completionHandler:^(NSImage* image,NSError* error){
   if(image){
    NSData* png=[[[NSBitmapImageRep alloc] initWithData:image.TIFFRepresentation] representationUsingType:NSBitmapImageFileTypePNG properties:@{}];
    ok=[png writeToFile:[key stringByAppendingString:@".png"] atomically:YES];
   }
  }];
  waitUI(1.5);if(!ok)return 5;
 }

 [web evaluateJavaScript:@"['plus','spectrum','midi'].forEach(id=>document.getElementById(id).click())" completionHandler:nil];
 waitUI(1);
 v.view->removed();
 if(v.view->attached((__bridge void*)w.contentView,Steinberg::kPlatformTypeNSView)!=Steinberg::kResultOk)return 7;
 waitUI(4);
 web=(WKWebView*)w.contentView.subviews.firstObject;
 __block BOOL restored=NO;
 [web evaluateJavaScript:@"document.body.classList.contains('learning') && document.querySelector('.octave b').textContent==='+1' && document.querySelector('.lower').hidden && document.querySelector('#spectrum').classList.contains('selected')" completionHandler:^(id value,NSError* error){restored=[value boolValue];}];
 waitUI(1);if(!restored)return 8;
 }
}
