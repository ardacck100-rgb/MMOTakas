//! # Drop Paylaşım Zarı – zar çekirdeği
//!
//! Zar sonuçlarını üreten mantık. WebAssembly'e derlenip `index.html`
//! içine gömülür. Harici crate kullanılmaz.
//!
//! Rastgelelik kaynağı tarayıcının `crypto.getRandomValues` fonksiyonudur;
//! JavaScript bu fonksiyonu `env.crypto_random_u32` adıyla modüle verir.
//! `Math.random` hiçbir yerde kullanılmaz.

// Tarayıcı derlemesinde standart kütüphane yok (küçük wasm); testler normal std ile çalışır.
#![cfg_attr(target_arch = "wasm32", no_std)]

// =========================================================
// 1. RASTGELELİK KAYNAĞI
// =========================================================

/// 32 bitlik rastgele sayı üreten kaynak.
/// Tarayıcıda `crypto.getRandomValues`, testlerde sahte (deterministik) kaynak.
pub trait RandomSource {
    fn next_u32(&mut self) -> u32;
}

// =========================================================
// 2. YANSIZ ARALIK ÜRETİMİ
// =========================================================

/// `min..=max` aralığında eşit olasılıklı bir tam sayı döndürür.
///
/// Doğrudan `x % aralık` almak bazı sonuçlara çok küçük bir avantaj verir
/// (2^32 aralığa tam bölünmediği için). Bunu önlemek için reddetme örneklemesi
/// yapılır: aralığın tam katı olan sınırın üstündeki sayılar atılır ve yeni
/// sayı çekilir.
pub fn uniform_in_range<R: RandomSource>(rng: &mut R, min: u32, max: u32) -> u32 {
    if max <= min {
        return min;
    }
    let range = u64::from(max - min) + 1; // en fazla 2^32
    let limit = (1u64 << 32) / range * range; // aralığın tam katı olan sınır
    loop {
        let x = u64::from(rng.next_u32());
        if x < limit {
            return min + (x % range) as u32;
        }
    }
}

// =========================================================
// 3. ZAR KURALLARI
// =========================================================

/// Klasik 6 yüzlü zar.
pub const DIE_MIN: u32 = 1;
pub const DIE_MAX: u32 = 6;

/// 6 yüzlü zar at (1-6).
pub fn roll_d6<R: RandomSource>(rng: &mut R) -> u32 {
    uniform_in_range(rng, DIE_MIN, DIE_MAX)
}

// =========================================================
// 4. WEBASSEMBLY ARAYÜZÜ (yalnızca tarayıcı derlemesinde)
// =========================================================

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;

    #[link(wasm_import_module = "env")]
    unsafe extern "C" {
        /// JavaScript tarafı: `crypto.getRandomValues(new Uint32Array(1))[0]`
        fn crypto_random_u32() -> u32;
    }

    /// Tarayıcının kriptografik rastgele sayı üreticisi.
    struct CryptoRng;

    impl RandomSource for CryptoRng {
        fn next_u32(&mut self) -> u32 {
            // SAFETY: içe aktarılan fonksiyon parametresiz, yalnızca u32 döndürür.
            unsafe { crypto_random_u32() }
        }
    }

    /// 6 yüzlü zar sonucu (1-6).
    #[unsafe(no_mangle)]
    pub extern "C" fn roll_die() -> u32 {
        roll_d6(&mut CryptoRng)
    }

    /// `min..=max` arası yansız sayı. Arayüz bunu zarın kaç tur
    /// döneceğini seçmek için de kullanır (yalnızca görsel).
    #[unsafe(no_mangle)]
    pub extern "C" fn random_in_range(min: u32, max: u32) -> u32 {
        uniform_in_range(&mut CryptoRng, min, max)
    }

    #[panic_handler]
    fn panic(_: &core::panic::PanicInfo) -> ! {
        core::arch::wasm32::unreachable()
    }
}

// =========================================================
// 5. TESTLER (`cargo test`)
// =========================================================

#[cfg(test)]
mod tests {
    use super::*;

    /// Verilen sayıları sırayla döndüren sahte kaynak.
    struct Seq(Vec<u32>, usize);
    impl RandomSource for Seq {
        fn next_u32(&mut self) -> u32 {
            let v = self.0[self.1];
            self.1 += 1;
            v
        }
    }

    /// Basit xorshift: yalnızca testlerde dağılım kontrolü için.
    struct XorShift(u32);
    impl RandomSource for XorShift {
        fn next_u32(&mut self) -> u32 {
            let mut x = self.0;
            x ^= x << 13;
            x ^= x >> 17;
            x ^= x << 5;
            self.0 = x;
            x
        }
    }

    #[test]
    fn sinir_ustu_degerler_reddedilir() {
        // Aralık 6 → sınır 4_294_967_292. Bu ve üstü atılmalı.
        let mut rng = Seq(vec![u32::MAX, 4_294_967_292, 5], 0);
        assert_eq!(roll_d6(&mut rng), 6); // 1 + 5 % 6
        assert_eq!(rng.1, 3, "ilk iki değer reddedilmeliydi");
    }

    #[test]
    fn sinirin_hemen_alti_kabul_edilir() {
        let mut rng = Seq(vec![4_294_967_291], 0);
        assert_eq!(roll_d6(&mut rng), 1 + (4_294_967_291 % 6));
    }

    #[test]
    fn her_zaman_aralikta() {
        let mut rng = XorShift(0x9E37_79B9);
        for _ in 0..100_000 {
            let v = roll_d6(&mut rng);
            assert!((DIE_MIN..=DIE_MAX).contains(&v));
        }
        for _ in 0..10_000 {
            let v = uniform_in_range(&mut rng, 1, 100);
            assert!((1..=100).contains(&v));
        }
    }

    #[test]
    fn dagilim_esit() {
        let mut rng = XorShift(12345);
        let mut counts = [0u32; 6];
        let n = 600_000;
        for _ in 0..n {
            counts[(roll_d6(&mut rng) - 1) as usize] += 1;
        }
        for c in counts {
            // Beklenen 100_000; %2'den fazla sapma olmamalı.
            assert!((98_000..=102_000).contains(&c), "{counts:?}");
        }
    }

    #[test]
    fn tek_degerli_ve_tam_aralik() {
        let mut rng = Seq(vec![u32::MAX], 0);
        assert_eq!(uniform_in_range(&mut rng, 7, 7), 7);
        assert_eq!(uniform_in_range(&mut rng, 0, u32::MAX), u32::MAX);
    }
}
