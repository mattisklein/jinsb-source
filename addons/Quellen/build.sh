#!/bin/bash
set -euo pipefail

output="${1:-Quellen.dylib}"
src="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
target=arm64-apple-ios16.0

xcrun --sdk iphoneos clang -target "$target" -isysroot "$sdk" -fobjc-arc -fblocks \
    -Wall -Werror -c "$src/Host.m" -o "$tmp/Host.o"
xcrun --sdk iphoneos swiftc -target "$target" -sdk "$sdk" -swift-version 5 \
    -O -whole-module-optimization -emit-library -module-name MKQuellen \
    -import-objc-header "$src/Host.h" "$tmp/Host.o" \
    "$src/Catalog.swift" "$src/FeedClient.swift" "$src/Updates.swift" \
    -Xlinker -install_name -Xlinker @rpath/Quellen.dylib \
    -o "$tmp/Quellen.dylib"
cp "$tmp/Quellen.dylib" "$output"
file "$output"
