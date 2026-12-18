# 🎲 Drop Paylaşım Zarı

Knight Online ve Metin2 partileri için **adil drop zarı**. Partide nadir bir eşya
düştüğünde herkes zar atar, kazanan şeffaf ve adil şekilde belli olur.

- **Kurulum yok:** tek bir `index.html` dosyası. Tarayıcıda açman yeterli.
- **Mobil öncelikli:** büyük, parmakla rahat basılan butonlar. Koyu fantastik tema, Türkçe arayüz.
- **Rust çekirdeği:** zar sonucu Rust ile üretilir. Rust kodu WebAssembly'e derlenip sayfanın içine gömülür.
- **Gerçekten adil:** tarayıcının kriptografik rastgele sayı üreticisi (`crypto.getRandomValues`) kullanılır, `Math.random` kullanılmaz.

---

## İçindekiler

1. [Kullanım](#kullanım)
2. [Özellikler ve durum](#özellikler-ve-durum)
3. [Nasıl çalışır](#nasıl-çalışır)
4. [Adillik](#adillik)
5. [Geliştirme](#geliştirme)
6. [Proje yapısı](#proje-yapısı)

---

## Kullanım

1. [`index.html`](index.html) dosyasını telefonda veya bilgisayarda bir tarayıcıyla aç.
2. İstersen düşen eşyanın adını yaz (ör. `+7 Kılıç`). Boş bırakabilirsin.
3. **🎲 Zar At** butonuna bas. Zar fırlatılır, sekip yavaşlar ve sonuç yüzünde durur.

İnternet bağlantısı gerekmez. Dosyayı WhatsApp veya Discord üzerinden partiye gönderebilirsin.

> Telefonda "hareketi azalt" (Reduce Motion) ayarın açıksa zar 3D döndürülmez.
> Sonuç sade bir geçişle gösterilir.

---

## Özellikler ve durum

Uygulama madde madde geliştiriliyor.

| # | Özellik | Durum |
|---|---|---|
| 1 | Parti kurulumu: 2-8 oyuncu, adlar kaydedilir | ⏳ Planlandı |
| 2 | Eşya adı girişi (isteğe bağlı) | ✅ Hazır |
| 3 | Zar modu: Klasik (6 yüzlü) / Yüzdelik (1-100) | 🟡 Klasik hazır, yüzdelik planlandı |
| 4 | 3D zar atma animasyonu (fırlatma, sekme, yavaşlayıp durma) | ✅ Hazır (oyuncu başına butonlar 1. maddeyle gelecek) |
| 5 | Adil rastgelelik (`crypto.getRandomValues`) | ✅ Hazır (Rust çekirdeğinde) |
| 6 | Beraberlikte yalnızca berabere kalanlar tekrar atar | ⏳ Planlandı |
| 7 | Kazanan vurgusu, konfeti ve parlama efekti | ⏳ Planlandı |
| 8 | Tur geçmişi (localStorage), silme butonu | ⏳ Planlandı |
| 9 | Sonucu tek tuşla kopyala (WhatsApp/Discord metni) | ⏳ Planlandı |
| 10 | Zar sesi ve titreşim, açma/kapama | ⏳ Planlandı |
| – | PWA: telefona "Ana ekrana ekle" | ⏳ Planlandı |

---

## Nasıl çalışır

```
┌──────────────────────── index.html (tek dosya) ────────────────────────┐
│                                                                        │
│  Arayüz (HTML + CSS + JS)                 Rust çekirdeği (WebAssembly) │
│  ─────────────────────────                ──────────────────────────── │
│  • eşya adı, buton, sonuç      roll_die() │ • yansız zar (1-6)         │
│  • CSS 3D küp + animasyon   ────────────► │ • reddetme örneklemesi     │
│                                           │                            │
│  crypto.getRandomValues     ◄──────────── │ env.crypto_random_u32()    │
│  (tarayıcının güvenli RNG'si)             │                            │
└────────────────────────────────────────────────────────────────────────┘
```

- **Rust (`zar-core`)** zar kurallarını ve sonucu üretir. Harici crate kullanılmaz. Tarayıcı derlemesi `no_std`, boyutu yaklaşık 250 bayt.
- **JavaScript** Rust'a tek bir şey verir: `crypto.getRandomValues` ile üretilmiş 32 bitlik rastgele sayı. Sonuca kendisi karar vermez, yalnızca Rust'ın döndürdüğü sayıyı gösterir.
- Zar, gelen sonuca göre döndürülür. Animasyon sonucu belirlemez, sadece gösterir.
- WebAssembly yüklenemezse uygulama güvensiz bir yedek yönteme geçmez. Zar butonu kapalı kalır ve hata mesajı görünür.

---

## Adillik

Rastgele bir 32 bitlik sayıyı `% 6` ile zara çevirmek, 2³² sayısı 6'ya tam
bölünmediği için bazı yüzlere çok küçük bir avantaj verir (modulo yanlılığı).
Rust çekirdeği bunu **reddetme örneklemesi** ile önler:

```rust
let range = u64::from(max - min) + 1;
let limit = (1u64 << 32) / range * range; // aralığın tam katı olan sınır
loop {
    let x = u64::from(rng.next_u32());
    if x < limit {
        return min + (x % range) as u32; // sınırın altındaysa kabul et
    }
    // sınırın üstündeyse at ve yeniden çek
}
```

Bu davranış birim testleriyle doğrulanır: sınır üstü değerlerin atılması,
sonucun hep aralıkta kalması ve 600.000 atışta dağılımın eşit olması.

---

## Geliştirme

### Gerekenler

- [Rust](https://rustup.rs) (stable)
- WebAssembly hedefi (bir kez kurulur):

```bash
rustup target add wasm32-unknown-unknown
```

### Derleme

```bash
cd drop-zari
./build.sh
```

`build.sh` sırasıyla şunları yapar:

1. Rust testlerini çalıştırır (`cargo test`).
2. Çekirdeği WebAssembly'e derler (`--release`, boyut için optimize edilmiş).
3. `.wasm` dosyasını base64'e çevirip `web/index.html` şablonundaki `__WASM_BASE64__` yerine yazar ve `index.html`'i üretir.

Yalnızca testleri çalıştırmak için:

```bash
cargo test --manifest-path zar-core/Cargo.toml
```

> ⚠️ Kökteki `index.html` derlemeyle **üretilen** dosyadır, elle düzenleme.
> Değişiklikleri `web/index.html` (arayüz) veya `zar-core/src/lib.rs` (mantık)
> içinde yap, ardından `./build.sh` çalıştır.

---

## Proje yapısı

```
drop-zari/
├─ index.html            Üretilen tek dosya: dağıtılacak olan bu
├─ build.sh              Test → wasm derleme → index.html üretimi
├─ web/
│  └─ index.html         Arayüz şablonu (HTML + CSS + JS, 3D zar)
└─ zar-core/             Rust çekirdeği (harici bağımlılık yok)
   ├─ Cargo.toml
   └─ src/lib.rs         Yansız zar, WebAssembly arayüzü, testler
```
