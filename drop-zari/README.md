# Drop Paylaşım Zarı

Knight Online / Metin2 partileri için adil drop zarı. Zar mantığı **Rust** ile
yazılır, WebAssembly'e derlenir ve tek dosyalık `index.html` içine gömülür.
Kullanmak için `index.html`'i tarayıcıda açman yeterli; kurulum gerekmez.

| Yol | İçerik |
| --- | --- |
| `zar-core/src/lib.rs` | Rust çekirdeği: yansız zar, testler (harici crate yok) |
| `web/index.html` | Arayüz şablonu (HTML + CSS + 3D zar animasyonu) |
| `build.sh` | Test → wasm derleme → `index.html` üretimi |
| `index.html` | Üretilen tek dosya (bunu dağıt) |

## Derleme

```bash
rustup target add wasm32-unknown-unknown   # bir kez
./build.sh
```

`index.html`'i elle düzenleme; değişiklikleri `web/index.html` ve
`zar-core/src/lib.rs` içinde yapıp `./build.sh` çalıştır.

## Rastgelelik

Rust çekirdeği tek kaynak olarak tarayıcının `crypto.getRandomValues`
fonksiyonunu kullanır ve modulo yanlılığını reddetme örneklemesiyle önler.
`Math.random` kullanılmaz.
