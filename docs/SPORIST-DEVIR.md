# Sporist'e devir notu

Bu not, oyunu Sporist'in olduğu bilgisayarda siteye bağlayacak Claude içindir. Oyun başka bir bilgisayarda yapıldı; orada `docs/mac-sunucusu.md`, `public/sporist-sdk.js` ve Voleybolist'in kodu **yoktu**. Kural dosyasında yazanlara uyuldu, yazmayan ayrıntılar tahmin edildi.

## Önce bunları karşılaştır

Tahminler yalnızca iki dosyada durur. Oyunun geri kalanına dokunmak gerekmez.

### 1. `server/sporist.ts` (karşılaştır: `docs/mac-sunucusu.md`)

| Konu | Şu anki tahmin | Yer |
|---|---|---|
| Kimlik biçimi | `base64url(JSON) + "." + base64url(HMAC-SHA256)`, alanlar `id`, `name`, `game`, `exp` (saniye) | `verifyTicket` |
| Sonuç gövdesi | `game`, `matchId`, `quick`, `ranked`, `startedAt`, `endedAt`, `teams[]` | `resultBody` |
| Sonuç imzası | Gövdenin HMAC-SHA256'sı, `x-signature` başlığında | `signature`, `Reporter.send` |
| `ranked` anlamı | İki taraf da gerçek oyuncuysa `true`, bot varsa `false` | `server/room.ts`, `finish` |
| Botlu maçlar | Bunlar da bildirilir, bot `{ "bot": true }` olarak yazılır | `resultBody` |
| `CHAT` | Kapalıysa hazır mesajlar da kapanır | `server/index.ts` |

### 2. `client/src/sporist.ts` (karşılaştır: `public/sporist-sdk.js`)

| Konu | Şu anki tahmin |
|---|---|
| Oyuncu adı | `getPlayer()` ya da `getUser()`, metin veya `{ name }` |
| Davet bağlantısı | `getInviteUrl(kod)`, `getInviteLink(kod)` ya da `inviteUrl(kod)`. Bulunamazsa yalnızca kod kopyalanır |
| Kayıt | `save(nesne)` ve `load()`. Ayrıca `localStorage`'a yedeklenir |
| `gameOver` | Parametresiz çağrılır |

`ready`, `getTicket`, `getRoom`, `setRoom`, `getServer` ve `gameStart` adları kural dosyasından alındı. Değer ya da Promise dönmeleri fark etmez.

Biçim değişince `tests/sunucu.test.ts` içindeki `ticket` işlevini ve sonuç denetimini, `scripts/deneme-site.mjs` içindeki taklit SDK'yı da güncelle.

## Sonra

1. `npm install`, `npm test`, `npm run sporist`
2. Kullanıcı şu mesajı ana Sporist sohbetine yapıştırır:

```
En iyi Okçu hazır, dosyaları Sporist'e kondu. Kısa adı: en-iyi-okcu.
src/data/games.ts ve server/games.mjs listelerine ekle, sitede iki tarayıcıyla online maç oynayarak dene.
```

## Denenenler (taklit site ve deneme anahtarıyla, Chrome)

- [x] İki ayrı tarayıcı oturumuyla baştan sona online maç, iki taraf aynı sonucu gördü
- [x] Hızlı maç 20 saniyede botla başladı, gerçek rakip gelince baştan başladı
- [x] Davet koduyla ve davet bağlantısıyla odaya girildi
- [x] Maç ortasında sayfayı yenileyen ve bağlantısı kopan oyuncu geri döndü
- [x] Maçtan kaçan ve geri dönmeyen kaybetti
- [x] Geçersiz, süresi geçmiş ve başka oyuna ait kimlik reddedildi
- [x] 960x540 ve yatay telefon boyutu (740x340), dokunmatik olayları (tarayıcının telefon taklidiyle)
- [x] `npm run sporist` hatasız bitti (`teslim/` klasörüne)
- [ ] Sonucun `mac-sunucusu.md` biçimine uyması: **belge yoktu, denenemedi**
- [ ] Gerçek Sporist sitesinde maç: **denenmedi**
- [ ] Gerçek telefon, Safari ve Firefox: **denenmedi**
