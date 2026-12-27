#!/bin/sh
set -eu
git init -q "$1"
cd "$1"
git fetch -q --depth=1 https://github.com/steinbergmedia/vst3sdk.git 3cdf9ca5d1f5b1b21e0a86832aa4abe55607bd96
git checkout -q --detach FETCH_HEAD
git remote add origin https://github.com/steinbergmedia/vst3sdk.git
git submodule update --init --depth=1 base cmake pluginterfaces public.sdk
