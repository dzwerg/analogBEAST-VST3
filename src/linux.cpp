#include "window.h"
#include "page.inc"
#include <gtk/gtkx.h>
#include <webkit2/webkit2.h>
namespace {
struct Panel final: ::WindowInterface {
 GtkWidget* plug;
 WebKitWebView* web;
 WebKitUserContentManager* manager;
 Respond send;
 static void received(WebKitUserContentManager*,WebKitJavascriptResult* result,gpointer p){
  auto& self=*static_cast<Panel*>(p);
  gchar* data=jsc_value_to_string(webkit_javascript_result_get_js_value(result));
  std::string m=data;g_free(data);
  if(m.rfind("save ",0)==0){
   auto split=m.find(' ',5);if(split==std::string::npos)return;
   auto chooser=gtk_file_chooser_dialog_new("Save preset",GTK_WINDOW(self.plug),GTK_FILE_CHOOSER_ACTION_SAVE,"Cancel",GTK_RESPONSE_CANCEL,"Save",GTK_RESPONSE_ACCEPT,nullptr);
   auto name=g_uri_unescape_string(m.substr(5,split-5).c_str(),"/");
   if(name)gtk_file_chooser_set_current_name(GTK_FILE_CHOOSER(chooser),name);
   g_free(name);gtk_file_chooser_set_do_overwrite_confirmation(GTK_FILE_CHOOSER(chooser),TRUE);
   if(gtk_dialog_run(GTK_DIALOG(chooser))==GTK_RESPONSE_ACCEPT){
    auto file=gtk_file_chooser_get_filename(GTK_FILE_CHOOSER(chooser));
    gsize n=0;auto bytes=g_base64_decode(m.c_str()+split+1,&n);
    g_file_set_contents(file,(const char*)bytes,n,nullptr);g_free(bytes);g_free(file);
   }
   gtk_widget_destroy(chooser);return;
  }
  auto js=self.send(m);
  if(!js.empty())webkit_web_view_evaluate_javascript(self.web,js.c_str(),-1,nullptr,nullptr,nullptr,nullptr,nullptr);
 }
 Panel(void* parent,Respond cb):send(std::move(cb)){
  plug=gtk_plug_new((::Window)(uintptr_t)parent);
  g_object_ref_sink(plug);
  manager=webkit_user_content_manager_new();
  g_signal_connect(manager,"script-message-received::beast",G_CALLBACK(received),this);
  webkit_user_content_manager_register_script_message_handler(manager,"beast");
  web=WEBKIT_WEB_VIEW(webkit_web_view_new_with_user_content_manager(manager));
  gtk_container_add(GTK_CONTAINER(plug),GTK_WIDGET(web));
  gtk_widget_show_all(plug);
  webkit_web_view_load_html(web,(const char*)page,"file:///");
 }
 ~Panel(){
  g_signal_handlers_disconnect_by_data(manager,this);
  gtk_widget_destroy(plug);g_object_unref(plug);g_object_unref(manager);
 }
 void resize(int w,int h) override{
  gtk_window_resize(GTK_WINDOW(plug),w,h);
  // Raw X11 VST parents may not act as an XEmbed window manager.
  if(gtk_widget_is_toplevel(plug))if(auto child=gtk_widget_get_window(plug)){
   gdk_window_move_resize(child,0,0,w,h);
   gdk_window_show(child);
  }
 }
 void pump() override{for(int j=0;j<12&&g_main_context_iteration(nullptr,FALSE);j++){}}
};
}
std::unique_ptr<WindowInterface> openPanel(void* parent,Respond cb){
 if(!gtk_init_check(nullptr,nullptr))return {};
 return std::make_unique<Panel>(parent,std::move(cb));
}
