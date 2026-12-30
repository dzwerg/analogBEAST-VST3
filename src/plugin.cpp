#include "plugin.h"
#include "view.h"
IPlugView* PLUGIN_API Beast::createView(FIDString type){return type&&!strcmp(type,ViewType::kEditor)?new Editor(this):nullptr;}
BEGIN_FACTORY_DEF("DATENZWERGS EDELSCHROTT","https://analogbeast-web.pages.dev/","")
DEF_CLASS2(INLINE_UID(0xEA870830,0xCC2B4FE3,0x9E82891B,0xB1BB9A11), PClassInfo::kManyInstances,kVstAudioEffectClass,"analogBEAST",0,"Instrument|Synth","0.1.1",kVstVersionString,Beast::make)
END_FACTORY
