#!/usr/bin/env bash
# Drop Paylaşım Zarı – derleme betiği
# Rust çekirdeğini WebAssembly'e derler ve web/index.html şablonuna
# base64 olarak gömüp tek dosyalık index.html üretir.
#
# Gerekenler: Rust (rustup) ve wasm hedefi:
#   rustup target add wasm32-unknown-unknown
set -euo pipefail
cd "$(dirname "$0")"

echo "› Testler çalışıyor…"
cargo test --quiet --manifest-path zar-core/Cargo.toml

echo "› WebAssembly derleniyor…"
cargo build --quiet --release --target wasm32-unknown-unknown --manifest-path zar-core/Cargo.toml
WASM=zar-core/target/wasm32-unknown-unknown/release/zar_core.wasm

echo "› index.html üretiliyor…"
B64=$(base64 -w0 "$WASM")
awk -v b64="$B64" '{ gsub(/__WASM_BASE64__/, b64); print }' web/index.html > index.html

echo "✓ index.html hazır (wasm: $(wc -c < "$WASM") bayt)"
