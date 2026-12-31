#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
xcrun --sdk macosx clang -fblocks -fobjc-arc -Wall -Werror -framework Foundation \
    Host.m Tests/HostTests.m -o "$tmp/host-tests"
"$tmp/host-tests"
xcrun --sdk macosx swiftc -swift-version 5 -warnings-as-errors \
    Catalog.swift FeedClient.swift Tests/CatalogTests.swift -o "$tmp/catalog-tests"
"$tmp/catalog-tests"
