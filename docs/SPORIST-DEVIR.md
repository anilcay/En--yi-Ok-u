# Sporist bağlantısı

Oyun 23 Aralık 2026'da Sporist'e bağlandı. Kimlik, maç sonucu ve SDK çağrıları artık sitenin gerçek biçimine uyuyor (`Sporist/docs/mac-sunucusu.md`, `Sporist/public/sporist-sdk.js`).

- Siteyle konuşan dosyalar: `server/sporist.ts` ve `client/src/sporist.ts`
- Güncelleme: `npm test`, sonra `npm run sporist`. Site açıksa yeniden başlatılır.
- Misafirin üye numarası yoktur. Sekmede saklanan gizli bir anahtarla tanınır, maçına onunla geri döner.
- Hızlı maça kodla girilemez, yoksa anlaşarak sıralama puanı toplanabilirdi.

Sitede Chrome ile denendi: iki üyeyle baştan sona hızlı maç (biri telefon taklidiyle), davet bağlantısı, sayfa yenileyip dönme, maçtan kaçma, 20 saniyede bot, sonucun profile yazılması.

Denenmedi: gerçek telefon, Safari, Firefox.
