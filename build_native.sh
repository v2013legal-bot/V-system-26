#!/usr/bin/env sh
set -eu

PROJECT_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "$PROJECT_ROOT"

if [ "$(uname -s)" = "Darwin" ]; then
    LIB_NAME=libvsys_core.dylib
else
    LIB_NAME=libvsys_core.so
fi

CXX=${CXX:-c++}
if ! command -v "$CXX" >/dev/null 2>&1; then
    printf 'Compilador C++ não encontrado: %s\n' "$CXX" >&2
    exit 127
fi
mkdir -p build
"$CXX" -std=c++20 -O3 -Wall -Wextra -fPIC -shared \
    native/vsys_core.cpp -o "build/$LIB_NAME"
printf 'Biblioteca nativa criada: %s/build/%s\n' "$PROJECT_ROOT" "$LIB_NAME"
