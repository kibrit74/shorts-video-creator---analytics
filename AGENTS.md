# AGENTS.md

Bu dosya, bu projede calisan yapay zeka ajanlari ve gelistiriciler icin kalici rehberdir.

## Kullanici Tercihleri

- Cevaplar her zaman Turkce verilmeli.
- Gereksiz teknik terimlerden kacinin; kullanici acemi bir vibecoder gibi dusunulerek sade anlatim tercih edilmeli.
- Bir konuda fikir verirken daha stabil ve daha pratik alternatifler de degerlendirilmeli.
- Kod yazarken temiz, okunabilir ve kucuk parcalara ayrilmis kod tercih edilmeli.
- Dosyalar UTF-8 olarak korunmali. Turkce karakterlerde bozulma varsa yeni degisiklik yapmadan once dikkatle kontrol edilmeli.

## Proje Ozeti

Bu proje, kisa dikey video uretimi ve analiz icin hazirlanmis bir React + Vite uygulamasidir.

- Arayuz: `src/App.tsx` ve `src/components/`
- Stil: Tailwind CSS, ana giris `src/index.css`
- Sunucu: `server.ts`
- Yapay zeka servisi: `@google/genai`
- Varsayilan AI modu: Vertex AI (`GOOGLE_GENAI_USE_VERTEXAI=true`)
- Calisma portu: `http://localhost:3000`

Uygulamanin ana islevleri:

- Trend konu onerileri alma
- Video senaryosu uretme
- Sahne sahne altyazi, anlatim ve stok gorsel kelimesi olusturma
- Gemini TTS ile seslendirme uretme
- Baslik, aciklama ve hashtag icin etkilesim analizi yapma
- Tarayicida dikey video onizleme ve WebM olarak cikti alma

## Onemli Dosyalar

- `server.ts`: Express sunucusu, Vite gelistirme sunucusu ve Gemini API istekleri burada.
- `src/App.tsx`: Ana uygulama durumu, sekmeler, form islemleri, kayitli senaryolar ve analiz akisi burada.
- `src/types.ts`: Trend, video sahnesi, video senaryosu ve analiz tipleri burada.
- `src/components/TrendList.tsx`: Trendleri ceker ve kullanicinin trend secmesini saglar.
- `src/components/VideoPlayer.tsx`: Dikey video onizleme, sahne gecisi, seslendirme ve muzik oynatma burada.
- `src/components/ExportModal.tsx`: Canvas ve MediaRecorder ile video cikti alma burada.
- `vite.config.ts`: Vite, React, Tailwind ve alias ayarlari burada.
- `.env.example`: Gerekli ortam degiskeni ornegi burada.

## Komutlar

Bagimliliklari kurmak icin:

```bash
npm install
```

Gelistirme sunucusunu baslatmak icin:

```bash
npm run dev
```

Tip kontrolu icin:

```bash
npm run lint
```

Uretim derlemesi icin:

```bash
npm run build
```

Derlenmis uygulamayi baslatmak icin:

```bash
npm run start
```

Not: `package.json` icindeki `clean` komutu Unix tarzi `rm -rf` kullaniyor. Windows ortaminda dogrudan calismayabilir. Daha stabil bir cozum gerekirse bu komut Node tabanli veya cross-platform hale getirilmeli.

## Ortam Degiskenleri

Uygulama varsayilan olarak Vertex AI kullanir. Bu mod icin `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` ve Google Cloud kimlik dogrulamasi gerekir. Eski API key modu sadece `GOOGLE_GENAI_USE_VERTEXAI=false` yapilirsa kullanilir.

Yerel calisma icin `.env.local` veya `.env` icine sunu ekleyin:

```env
GOOGLE_GENAI_USE_VERTEXAI=true
GOOGLE_CLOUD_PROJECT=your-google-cloud-project-id
GOOGLE_CLOUD_LOCATION=us-central1
GEMINI_MODEL_NAME=gemini-2.5-pro
PEXELS_API_KEY=your-pexels-api-key
VERTEX_IMAGE_MODEL=imagen-3.0-generate-002
VERTEX_TTS_MODEL=gemini-2.5-pro-tts
VERTEX_TTS_VOICE=Aoede
VERTEX_TTS_LANGUAGE=tr-TR
```

Yerelde kimlik dogrulama icin `gcloud auth application-default login` kullanin. Serviste servis hesabi dosya yolunu `GOOGLE_APPLICATION_CREDENTIALS` ile verin. Gizli anahtar veya JSON icerigini repoya eklemeyin.

## Kodlama Kurallari

- Mevcut dosya yapisini koruyun; gereksiz klasor veya soyutlama eklemeyin.
- React tarafinda mevcut fonksiyonel component yapisini surdurun.
- Tipleri mumkunse `src/types.ts` icinde ortak tutun.
- UI degisikliklerinde mevcut koyu tema, lucide-react ikonlari ve Tailwind siniflari ile uyumlu ilerleyin.
- Yeni API ucu eklenirse hata donusleri kullaniciya sade mesaj verecek sekilde tasarlansin.
- Yapay zeka cevaplari JSON bekliyorsa `responseSchema` kullanmak daha stabil secenektir.
- Kullanici girdileri prompt icine yerlestirilirken bos veya eksik alanlar kontrol edilmeli.
- Buyuk tek dosya degisikliklerinden kacin; mumkunse davranisi bozmadan kucuk ve anlasilir adimlarla ilerleyin.

## Dikkat Edilecek Noktalar

- Projede bazi Turkce metinlerde karakter bozulmasi gorunuyor. Ornekler terminalde bozuk Turkce karakterler seklinde gorunebilir.
- Turkce metin duzeltmesi yapilirsa dosyalarin UTF-8 olarak kaydedildiginden emin olun.
- `server.ts` icindeki model isimleri zamanla gecersiz olabilir. Gemini tarafinda hata alinirsa once model adlari ve API surumu kontrol edilmeli.
- `ExportModal.tsx` tarayici API'lerine bagli calisir: `Canvas`, `MediaRecorder`, `AudioContext`. Bu yuzden her tarayicida ayni davranmayabilir.
- Unsplash gorselleri dis URL ile yukleniyor. Internet veya CORS sorunu olursa export kalitesi etkilenebilir.
- Seslendirme uretimi Gemini TTS yanitinda base64 ses bekliyor. API degisirse bu bolum bozulabilir.
- Kayitli senaryolar `localStorage` icinde tutulur; sunucuya kaydedilmez.

## Degisiklikten Sonra Kontrol Listesi

Kod degisikliginden sonra mumkunse sirasiyla:

1. `npm run lint`
2. `npm run build`
3. `npm run dev`
4. Tarayicida ana akisi elle kontrol et:
   - Senaryo uretme
   - Trendleri yenileme
   - Analiz etme
   - Video onizleme
   - Export modalini acma

Kucuk sadece metin degisikliginde en azindan ilgili ekranin acildigi kontrol edilmeli.

## Daha Stabil Gelistirme Onerileri

- Uzun vadede `src/App.tsx` cok buyuk oldugu icin parca parca componentlere ayrilabilir.
- API istekleri icin ortak bir yardimci dosya eklemek hata yonetimini sadelestirir.
- Turkce metinler tek bir sabit/metin dosyasinda toplanirsa karakter ve tutarlilik kontrolu kolaylasir.
- Video export islemi hassas oldugu icin ayri bir hook veya yardimci module tasinabilir.
- Kayitli senaryolar su an sadece tarayicida duruyor. Kalici ve cihazlar arasi kullanim istenirse daha sonra veritabani eklenebilir.



