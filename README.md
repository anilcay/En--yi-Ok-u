# En iyi Okçu

Tarayıcıda oynanan, piksel görünümlü 3 boyutlu okçuluk oyunu. 1'e 1 online düello ve 24 tek kişilik bölüm. Bilgisayarda fare veya klavyeyle, telefonda dokunarak oynanır.

Kısa adı: `en-iyi-okcu`

## Sporist'e koyma

Node 20 veya üstü gerekir. Blender gerekmez, modeller depoda hazırdır.

```
npm install
npm run sporist
```

Dosyalar `C:\Users\Win10\Desktop\Sporist` klasörüne konur. Başka yerdeyse: `npm run sporist -- "D:\Sporist"`. Sporist o bilgisayarda yoksa aynı düzende `teslim/` klasörü oluşur.

**Önce [docs/SPORIST-DEVIR.md](docs/SPORIST-DEVIR.md) okunmalı:** site kimliği ve maç sonucunun biçimi tahminle yazıldı, gerçek belgeyle karşılaştırılması gerekiyor.

## Atış barı

Yay gerilirken nişanın solundaki barda bir ibre gezer. Bırakıldığı yer okun isabetini belirler:

- **Yeşil:** ok, nişan alınan yere yakın hedefe doğru yönelir (hatanın %60'ı düzelir)
- **Sarı:** ok tam nişan alınan yere gider
- **Dışarısı:** ok rastgele biraz saçılır

Yeşil bölge ilerleyen dünyalarda daralır; online maçta iki oyuncuya da aynıdır. Kurallar ve ayar sayıları `shared/meter.ts` dosyasındadır, online maçta sonucu sunucu hesaplar.

## Hız

Oyun belirgin takılırsa kendiliğinden hafif görünüme geçer (seyrek gölge, büyük piksel, ot ve çiçek yok). Geçiş işe yaramazsa eski görünüme döner.

## Komutlar

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme. http://127.0.0.1:5180, her sekme ayrı oyuncu olur |
| `npm run sporist` | Derler ve teslim dosyalarını koyar |
| `npm run site` | `teslim/` dosyalarını taklit bir sitede açar (http://127.0.0.1:5200/?oyuncu=Ada) |
| `npm test` | Fizik, atış barı, bölüm, hız ve maç sunucusu testleri |
| `npm run tip` | Tür denetimi |
| `npm run modeller` | Blender ile modelleri yeniden üretir |

## Klasörler

- `client/`: oyun. `src/sporist.ts` siteyle konuşan tek istemci dosyası
- `server/`: maç sunucusu. `sporist.ts` kimlik ve sonuç biçiminin durduğu tek sunucu dosyası
- `shared/`: iki tarafın ortak kullandığı fizik, raundlar, bölümler ve mesajlar
- `blender/`: modelleri üreten Python kodu
- `sporist/`: `game.json` ve kapak

## Kaynaklar ve lisanslar

| Ne | Kaynak | Lisans |
|---|---|---|
| Modeller, yüz çizimleri, kapak | Bu proje için Blender ve kodla yapıldı | Projeye ait |
| Menü ve düello müziği (`client/public/assets/muzik/`) | Proje sahibi Suno'nun ücretli sürümüyle üretti, döngüye uygun kesildi | Suno'nun ücretli abonelik şartları |
| Bölüm müzikleri ve bütün sesler | Bu proje için kodla üretilir, ses dosyası yoktur | Projeye ait |
| Yazı tipi Jersey 15 | The Soft Type Project Authors, [Google Fonts](https://fonts.google.com/specimen/Jersey+15) | SIL OFL 1.1 |
| three.js | [threejs.org](https://threejs.org) | MIT |
| ws | [github.com/websockets/ws](https://github.com/websockets/ws) | MIT |

Lisans metinleri `client/public/LISANSLAR.txt` içindedir ve oyunla birlikte yayınlanır.
