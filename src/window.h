#pragma once
#include <functional>
#include <memory>
#include <string>
using Respond=std::function<std::string(const std::string&)>;
struct WindowInterface{
 virtual ~WindowInterface()=default;
 virtual void resize(int,int)=0;
 virtual void pump(){}
};
std::unique_ptr<WindowInterface> openPanel(void*,Respond);
