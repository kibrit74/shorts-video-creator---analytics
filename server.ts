import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { renderVideo, type RenderRequest } from "./server-render-utils";
import {
  applyPexelsSearchesToScenes,
  buildPexelsSearchInstruction,
  buildPexelsSearchPrompt,
  buildSimpleImagePrompt,
  buildSimpleVideoPrompt,
  createGeneratedImageDataUrl,
  fallbackConcretePexelsQuery,
  normalizeGoogleAudioContent,
  normalizeVertexVoiceName,
  parseAudioSampleRate,
  pcmBase64ToWavBase64,
  pickBestPexelsPhoto,
  type PexelsPhoto,
  type SceneImage,
  type SceneWithImage,
} from "./server-utils";

dotenv.config();

const clearBrokenLocalProxyEnv = () => {
  const proxyEnvNames = [
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "http_proxy",
    "https_proxy",
    "all_proxy",
    "npm_config_proxy",
    "npm_config_https_proxy",
  ];

  for (const name of proxyEnvNames) {
    const value = process.env[name];
    if (value && /(?:127\.0\.0\.1|localhost):9(?:\/|$)/i.test(value)) {
      delete process.env[name];
      console.warn(`Ignoring broken local proxy setting from ${name}.`);
    }
  }
};

clearBrokenLocalProxyEnv();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JSON_BODY_LIMIT = process.env.ANALYZE_JSON_BODY_LIMIT || "80mb";

app.use(express.json({ limit: JSON_BODY_LIMIT }));

// Setup permanent renders directory
const RENDERS_DIR = path.join(process.cwd(), "renders");
if (!fs.existsSync(RENDERS_DIR)) {
  fs.mkdirSync(RENDERS_DIR, { recursive: true });
}
app.use("/renders", express.static(RENDERS_DIR));
const AI_SCENE_VIDEO_DIR = path.join(RENDERS_DIR, "ai-scene-videos");
if (!fs.existsSync(AI_SCENE_VIDEO_DIR)) {
  fs.mkdirSync(AI_SCENE_VIDEO_DIR, { recursive: true });
}

const isTruthy = (value: string | undefined) => value === "true" || value === "1";
const USE_VERTEX_AI = process.env.GOOGLE_GENAI_USE_VERTEXAI === undefined ? true : isTruthy(process.env.GOOGLE_GENAI_USE_VERTEXAI);
const GOOGLE_PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || process.env.GOOGLE_PROJECT_ID;
const GOOGLE_LOCATION = process.env.GOOGLE_CLOUD_LOCATION || process.env.GOOGLE_LOCATION || "us-central1";
const GEMINI_MODEL_NAME = process.env.GEMINI_MODEL_NAME || (USE_VERTEX_AI ? "gemini-2.5-pro" : "gemini-flash-latest");
const GEMINI_FALLBACK_MODEL_NAME = process.env.GEMINI_STABLE_FALLBACK_MODEL_NAME || GEMINI_MODEL_NAME;
const PEXELS_API_KEY = process.env.PEXELS_API_KEY;
const VERTEX_TTS_MODEL = process.env.VERTEX_TTS_MODEL || "gemini-2.5-pro-tts";
const VERTEX_TTS_VOICE = process.env.VERTEX_TTS_VOICE || "Aoede";
const VERTEX_TTS_LANGUAGE = process.env.VERTEX_TTS_LANGUAGE || "tr-TR";
const VERTEX_IMAGE_MODEL = process.env.VERTEX_IMAGE_MODEL || "imagen-3.0-generate-002";
const VERTEX_VIDEO_MODEL = process.env.VERTEX_VIDEO_MODEL || "veo-3.0-fast-generate-001";
const VERTEX_VIDEO_DURATION_SECONDS = Math.max(4, Math.min(8, Number(process.env.VERTEX_VIDEO_DURATION_SECONDS || 4)));
const VERTEX_VIDEO_POLL_INTERVAL_MS = Math.max(5000, Number(process.env.VERTEX_VIDEO_POLL_INTERVAL_MS || 10000));
const VERTEX_VIDEO_MAX_POLLS = Math.max(6, Number(process.env.VERTEX_VIDEO_MAX_POLLS || 60));

if (USE_VERTEX_AI && !GOOGLE_PROJECT_ID) {
  throw new Error("Vertex AI icin GOOGLE_CLOUD_PROJECT veya GOOGLE_PROJECT_ID tanimli olmali.");
}

// Vertex AI mode uses Google Cloud credentials. Local dev: gcloud auth application-default login.
const ai = new GoogleGenAI(USE_VERTEX_AI ? {
  vertexai: true,
  project: GOOGLE_PROJECT_ID,
  location: GOOGLE_LOCATION,
  httpOptions: {
    headers: {
      "User-Agent": "shorts-video-creator-vertex",
    },
  },
} : {
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "shorts-video-creator",
    },
  },
});

console.log(
  USE_VERTEX_AI
    ? `Google GenAI Vertex AI modunda çalışıyor. Project: ${GOOGLE_PROJECT_ID}, Location: ${GOOGLE_LOCATION}, Model: ${GEMINI_MODEL_NAME}`
    : `Google GenAI API key modunda çalışıyor. Model: ${GEMINI_MODEL_NAME}`
);

// Helper for sending structured error responses
const handleError = (res: express.Response, error: any, message: string) => {
  console.error(`${message}:`, error);
  res.status(500).json({ error: message, details: error instanceof Error ? error.message : String(error) });
};

// Safe JSON parser to handle markdown blocks and other issues
const parseJsonSafely = (text: string | undefined): any => {
  if (!text) return {};
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    // Attempt to extract from markdown block
    const match = trimmed.match(/```json\s*([\s\S]*?)\s*```/) || trimmed.match(/```\s*([\s\S]*?)\s*```/);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1].trim());
      } catch (innerErr) {
        console.error("Markdown JSON parsing failed:", innerErr);
      }
    }
    throw err;
  }
};

// Helper to generate content with fallback models in case of high demand (e.g. 503 UNAVAILABLE)
const generateContentWithFallback = async (params: {
  contents: any;
  config?: any;
}) => {
  const modelsToTry = Array.from(new Set([
    GEMINI_MODEL_NAME,
    GEMINI_FALLBACK_MODEL_NAME,
    process.env.GEMINI_FLASH_PREVIEW_MODEL_NAME,
    process.env.GEMINI_DOCUMENT_ANALYZER_MODEL_NAME,
    USE_VERTEX_AI ? "gemini-2.5-pro" : "gemini-flash-latest",
  ].filter(Boolean))) as string[];
  let lastError = null;

  for (const modelName of modelsToTry) {
    try {
      console.log(`Attempting content generation using model: ${modelName}`);
      const response = await ai.models.generateContent({
        ...params,
        model: modelName,
      });
      return response;
    } catch (err: any) {
      console.warn(`Generation failed with model ${modelName}. Error:`, err?.message || err);
      lastError = err;
    }
  }
  throw lastError;
};

interface PexelsSearchOptions {
  excludeUrl?: string;
  seed?: string;
  page?: number;
}

const hashLocalSeed = (seed = ""): number => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

const buildDownloadableVideoUri = (uri: string): string => {
  if (USE_VERTEX_AI || !process.env.GEMINI_API_KEY || uri.includes("key=")) {
    return uri;
  }

  const separator = uri.includes("?") ? "&" : "?";
  return `${uri}${separator}key=${process.env.GEMINI_API_KEY}`;
};

const downloadGeneratedVideo = async (uri: string, outputPath: string): Promise<void> => {
  const response = await fetch(buildDownloadableVideoUri(uri));
  if (!response.ok) {
    throw new Error(`AI video indirilemedi: ${response.status} ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  await fs.promises.writeFile(outputPath, Buffer.from(arrayBuffer));
};

const getVideoFileExtension = (mimeType?: string): string => {
  const normalized = (mimeType || "").toLowerCase();
  if (normalized.includes("webm")) return ".webm";
  if (normalized.includes("quicktime")) return ".mov";
  return ".mp4";
};

const writeGeneratedVideoToFile = async (video: any, outputPath: string): Promise<void> => {
  if (video?.videoBytes) {
    const base64Data = String(video.videoBytes).includes(",")
      ? String(video.videoBytes).split(",").pop() || ""
      : String(video.videoBytes);
    await fs.promises.writeFile(outputPath, Buffer.from(base64Data, "base64"));
    return;
  }

  if (video?.uri) {
    await downloadGeneratedVideo(video.uri, outputPath);
    return;
  }

  console.warn("AI video response did not include uri or videoBytes:", JSON.stringify(video || {}).slice(0, 1000));
  throw new Error("AI video üretildi ancak video dosyası alınamadı. Yanıtta uri veya videoBytes yok.");
};

const searchPexelsImage = async (query: string, options: PexelsSearchOptions = {}): Promise<SceneImage | null> => {
  if (!PEXELS_API_KEY || !query.trim()) return null;

  const hasTurkish = /[ğüşıöçĞÜŞİÖÇ]/.test(query);
  const searchParams = new URLSearchParams({
    query,
    orientation: "portrait",
    per_page: "40",
    page: String(options.page || 1),
  });
  if (hasTurkish) {
    searchParams.append("locale", "tr-TR");
  }
  searchParams.set("locale", "tr-TR");

  try {
    const response = await fetch(`https://api.pexels.com/v1/search?${searchParams.toString()}`, {
      headers: {
        Authorization: PEXELS_API_KEY,
      },
    });

    if (!response.ok) {
      console.warn(`Pexels image search failed: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json() as { photos?: PexelsPhoto[] };
    return pickBestPexelsPhoto(data.photos || [], {
      excludeUrls: options.excludeUrl ? [options.excludeUrl] : [],
      seed: options.seed,
    });
  } catch (error) {
    console.warn("Pexels image search failed:", error instanceof Error ? error.message : error);
    return null;
  }
};

interface SceneVideo {
  videoUrl: string;
  imageUrl: string;
  imageThumbUrl: string;
  videoSource: string;
  videoAuthor: string;
  videoPageUrl: string;
}

const searchPexelsVideo = async (query: string, options: PexelsSearchOptions = {}): Promise<SceneVideo | null> => {
  if (!PEXELS_API_KEY || !query.trim()) return null;

  const hasTurkish = /[ğüşıöçĞÜŞİÖÇ]/.test(query);
  const searchParams = new URLSearchParams({
    query,
    orientation: "portrait",
    per_page: "40",
    page: String(options.page || 1),
  });
  if (hasTurkish) {
    searchParams.append("locale", "tr-TR");
  }
  searchParams.set("locale", "tr-TR");

  try {
    const response = await fetch(`https://api.pexels.com/videos/search?${searchParams.toString()}`, {
      headers: {
        Authorization: PEXELS_API_KEY,
      },
    });

    if (!response.ok) {
      console.warn(`Pexels video search failed: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json() as { videos?: any[] };
    const videos = data.videos || [];
    if (videos.length === 0) return null;

    // Filter videos between 4 and 10 seconds
    let filtered = videos.filter(v => v.duration >= 4 && v.duration <= 10);
    if (filtered.length === 0) {
      filtered = videos.filter(v => v.duration >= 3 && v.duration <= 15);
    }
    if (filtered.length === 0) {
      filtered = videos;
    }

    const usableVideos = options.excludeUrl
      ? filtered.filter(v => !v.video_files?.some((f: any) => f.link === options.excludeUrl || f.link.includes(options.excludeUrl || "")))
      : filtered;
    const videoPool = usableVideos.length ? usableVideos : filtered;
    const bestIndex = options.seed ? hashLocalSeed(options.seed) % videoPool.length : 0;
    const pexelsVideo = videoPool[bestIndex];
    if (!pexelsVideo) return null;

    // Find hd or sd video file with link (prefer hd mp4, width < height for portrait)
    let file = pexelsVideo.video_files?.find((f: any) => f.file_type === "video/mp4" && f.width < f.height);
    if (!file) {
      file = pexelsVideo.video_files?.find((f: any) => f.file_type === "video/mp4" && f.quality === "hd");
    }
    if (!file) {
      file = pexelsVideo.video_files?.find((f: any) => f.file_type === "video/mp4");
    }
    if (!file) {
      file = pexelsVideo.video_files?.[0];
    }

    if (!file || !file.link) return null;

    return {
      videoUrl: file.link,
      imageUrl: pexelsVideo.image || (pexelsVideo.video_pictures?.[0]?.picture) || "",
      imageThumbUrl: pexelsVideo.image || (pexelsVideo.video_pictures?.[0]?.picture) || "",
      videoSource: "Pexels Video",
      videoAuthor: pexelsVideo.user?.name || "Bilinmiyor",
      videoPageUrl: pexelsVideo.url || "",
    };
  } catch (error) {
    console.warn("Pexels video search failed:", error instanceof Error ? error.message : error);
    return null;
  }
};

const enrichScenesWithStockImages = async <T extends SceneWithImage>(scenes: T[]): Promise<T[]> => {
  return Promise.all(scenes.map(async (scene) => {
    const seed = `${scene.sceneNumber}-${scene.searchQuery}-${scene.subtitle || ""}`;
    const page = Math.max(1, (hashLocalSeed(seed) % 3) + 1);
    const image = await searchPexelsImage(scene.searchQuery, { seed, page });
    return image ? { ...scene, ...image } : scene;
  }));
};

const generatePexelsSearchesForScenes = async <T extends SceneWithImage>(
  scenes: T[],
  context: { topic?: string; platform?: string },
): Promise<T[]> => {
  if (!Array.isArray(scenes) || scenes.length === 0) return scenes;

  try {
    const response = await generateContentWithFallback({
      contents: buildPexelsSearchPrompt({
        topic: context.topic,
        platform: context.platform,
        scenes,
      }),
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            searches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  scene: { type: Type.STRING },
                  query: { type: Type.STRING },
                },
                required: ["scene", "query"],
              },
            },
          },
          required: ["searches"],
        },
      },
    });

    const data = parseJsonSafely(response.text);
    return applyPexelsSearchesToScenes(scenes, data.searches);
  } catch (error) {
    console.warn("Pexels search query refinement failed:", error instanceof Error ? error.message : error);
    return scenes;
  }
};

const refineSinglePexelsQuery = async ({
  query,
  subtitle,
  narration,
  visualDescription,
}: {
  query?: string;
  subtitle?: string;
  narration?: string;
  visualDescription?: string;
}): Promise<string> => {
  const fallbackQuery = fallbackConcretePexelsQuery({
    subtitle,
    narration,
    visualDescription,
    searchQuery: query,
  });

  if (fallbackQuery === "tenant eviction notice") {
    return fallbackQuery;
  }

  try {
    const refinedScenes = await generatePexelsSearchesForScenes([
      {
        sceneNumber: 1,
        searchQuery: fallbackQuery,
        subtitle,
        narration,
        visualDescription,
      },
    ], { platform: "TikTok" });

    return refinedScenes[0]?.searchQuery?.trim() || fallbackQuery;
  } catch {
    return fallbackQuery;
  }
};

/**
 * API: Get trending topics for short vertical videos
 */
app.post("/api/trends", async (req, res) => {
  try {
    const { platform = "all" } = req.body;
    
    const prompt = `Yapay zeka trend analisti olarak görev yapıyorsun. TikTok, Instagram Reels ve YouTube Shorts platformlarında şu anda en yüksek etkileşim getirebilecek, Türkçe içerik üreticilerine uygun, güncel ve trend 6 farklı video konsepti/başlığı öner.
    Seçtiğin platform filtresi: ${platform}. Eğer 'all' ise her platform için en az ikişer fikir üret.
    Her fikir için şunları sağla:
    1. Trend Konu Başlığı (Örn: "Yapay Zeka ile 10x Daha Hızlı Çalışın")
    2. Hedef Kitle ve Kategori (Teknoloji, Finans, Motivasyon, Eğlence vb.)
    3. Popülerlik Derecesi (Yüksek, Çok Yüksek, Viral Adayı)
    4. Bu konunun neden trend olduğu veya viral olma potansiyeli (Açıklama)
    5. Tavsiye edilen video temposu/ses hissi (Hızlı, Orta, Akıcı, Ciddi, Gizemli vb.)
    6. Örnek bir viral "Hook" (Dikkat çekici giriş cümlesi)`;

    const response = await generateContentWithFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trends: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  category: { type: Type.STRING },
                  popularity: { type: Type.STRING },
                  description: { type: Type.STRING },
                  videoTempo: { type: Type.STRING },
                  viralHook: { type: Type.STRING },
                  suggestedPlatform: { type: Type.STRING }
                },
                required: ["title", "category", "popularity", "description", "videoTempo", "viralHook", "suggestedPlatform"]
              }
            }
          },
          required: ["trends"]
        }
      }
    });

    const data = parseJsonSafely(response.text);
    res.json(data);
  } catch (error) {
    handleError(res, error, "Trendler alınırken bir hata oluştu");
  }
});

/**
 * API: Generate a scene-by-scene script with subtitle narration and stock search keywords
 */
app.post("/api/generate-script", async (req, res) => {
  try {
    const { topic, platform, tone, voiceType, duration = 20 } = req.body;

    if (!topic) {
      return res.status(400).json({ error: "Lütfen bir video konusu belirtin." });
    }

    const prompt = `Sen profesyonel bir TikTok, Instagram Reels ve YouTube Shorts içerik üreticisisin.
    Belirtilen konuya uygun, yüksek izlenme tutma oranına (retention) sahip dikey (9:16) formatta, sahne sahne dökülmüş, altyazılı ve seslendirmeli bir video senaryosu oluştur.
    
    Video Konusu: ${topic}
    Hedef Platform: ${platform}
    Ses Tonu / Tarz: ${tone} (Örn: Heyecanlı, Gizemli, Profesyonel, Eğlenceli, Samimi)
    Seslendirme Tarzı: ${voiceType} (Erkek / Kadın seslendirme odaklı tonlama)
    Hedef Süre: ${duration} saniye
    
    Senaryoyu 4 ile 6 sahne arasında böl. Kısa videolarda her sahne 3-5 saniye arasında sürmelidir.
    Her sahne için şunları doldur:
    - sceneNumber: Sahne numarası (1'den başla)
    - duration: Sahne süresi (saniye cinsinden sayı, örn: 4)
    - subtitle: Sahne ekranında görünecek Türkçe ALTYAZI (Kısa, çarpıcı ve dinamik olmalı, tek seferde ekrana sığacak kadar)
    - subtitleStyle: Altyazı stil şablonu. Şu değerlerden biri olmalı: tiktok, classic, neon, box, minimal
    - subtitleColor: Altyazı rengi için HEX renk kodu. Örn: #facc15, #ffffff, #67e8f9, #fb7185
    - subtitleFont: Altyazı yazı tipi (font). Şu değerlerden biri olmalı: Inter, Impact, Archivo Black, Anton, Bebas Neue, League Spartan, Oswald, Kanit, Russo One, Bangers, Luckiest Guy, Alfa Slab One, Montserrat, Poppins, DM Sans, Righteous, Barlow Condensed, Teko, Exo 2, Black Han Sans, Lilita One, Baloo 2, Fredoka, Press Start 2P
    - subtitleAnimation: Altyazı animasyonu. Şu değerlerden biri olmalı: pop, capcut-zoom, canva-rise, kinetic, wipe, glitch, stomp, slide-up, typewriter, bounce, fade, none
    - narration: Seslendirmenin okuyacağı Türkçe seslendirme metni. Altyazı ile uyumlu olmalı fakat seslendirme biraz daha detaylı olabilir.
    - visualDescription: Stok görsel veya video için İngilizce detaylı açıklama (stok görsel aramalarında veya yapay zeka görsel üretiminde kullanılacak prompt, örn: "Cyberpunk developer coding intensely with neon glowing screen, cinematic lighting, 4k resolution")
    - searchQuery: İngilizce 2-4 kelimelik basit stok fotoğraf arama kelimeleri (Unsplash/stock sitelerinde görsel aramak için uygun kelimeler, örn: "coding developer coding hacker laptop neon")
    - transition: Sahneler arası geçiş efekti. Şu değerlerden biri olmalı: fade, zoom-in, zoom-out, slide-left, slide-right, pan-left, pan-right, tilt-in, pulse, blur-in, flash-cut, none

    Ayrıca video için genel olarak bir başlık (title), sosyal medya açıklaması (description - dikkat çekici, emojili ve viral hashtagler içeren) ve genel video temposunu/ses hissini (soundMood) üret. soundMood değeri şu 5 seçenekten video içeriğine en uygun olanı olmalıdır: 'Enerjik', 'Sakin', 'Ciddi / Dramatik', 'Bilgilendirici', 'Gizemli'.`;

    const response = await generateContentWithFallback({
      contents: `${prompt}\n\n${buildPexelsSearchInstruction()}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            soundMood: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sceneNumber: { type: Type.NUMBER },
                  duration: { type: Type.NUMBER },
                  subtitle: { type: Type.STRING },
                  subtitleStyle: { type: Type.STRING },
                  subtitleColor: { type: Type.STRING },
                  subtitleFont: { type: Type.STRING },
                  subtitleAnimation: { type: Type.STRING },
                  narration: { type: Type.STRING },
                  visualDescription: { type: Type.STRING },
                  searchQuery: { type: Type.STRING },
                  transition: { type: Type.STRING }
                },
                required: ["sceneNumber", "duration", "subtitle", "subtitleStyle", "subtitleColor", "subtitleFont", "subtitleAnimation", "narration", "visualDescription", "searchQuery", "transition"]
              }
            },
            searches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  scene: { type: Type.STRING },
                  query: { type: Type.STRING },
                },
                required: ["scene", "query"],
              },
            }
          },
          required: ["title", "description", "soundMood", "scenes"]
        }
      }
    });

    const data = parseJsonSafely(response.text);
    if (Array.isArray(data.scenes)) {
      if (Array.isArray(data.searches)) {
        data.scenes = applyPexelsSearchesToScenes(data.scenes, data.searches);
      }
      data.scenes = await generatePexelsSearchesForScenes(data.scenes, { topic, platform });
      data.scenes = await enrichScenesWithStockImages(data.scenes);
    }
    res.json(data);
  } catch (error) {
    handleError(res, error, "Senaryo oluşturulurken bir hata oluştu");
  }
});

app.post("/api/stock-image", async (req, res) => {
  try {
    const { query, excludeUrl, subtitle, narration, visualDescription, sceneNumber, refreshSeed } = req.body;

    if (!query && !subtitle && !narration && !visualDescription) {
      return res.status(400).json({ error: "Görsel aramak için geçerli bir arama kelimesi belirtin." });
    }

    const refinedQuery = await refineSinglePexelsQuery({ query, subtitle, narration, visualDescription });
    const seed = `${sceneNumber || "scene"}-${refreshSeed || Date.now()}-${refinedQuery}`;
    const page = Math.max(1, (hashLocalSeed(seed) % 3) + 1);
    const image = await searchPexelsImage(refinedQuery, { excludeUrl, seed, page });

    if (!image) {
      return res.status(404).json({ error: "Bu sahne için uygun stok görsel bulunamadı." });
    }

    res.json({ ...image, query: refinedQuery, page });
  } catch (error) {
    handleError(res, error, "Stok görsel aranırken bir hata oluştu");
  }
});

app.post("/api/generate-scene-image", async (req, res) => {
  try {
    const { query, visualDescription, subtitle, narration } = req.body;

    if (!query || typeof query !== "string") {
      return res.status(400).json({ error: "Görsel üretmek için geçerli bir arama kelimesi belirtin." });
    }

    const refinedQuery = await refineSinglePexelsQuery({ query, subtitle, narration, visualDescription });
    const prompt = buildSimpleImagePrompt({ query: refinedQuery, visualDescription, subtitle, narration });
    const response = await ai.models.generateImages({
      model: VERTEX_IMAGE_MODEL,
      prompt,
      config: {
        numberOfImages: 1,
        aspectRatio: "9:16",
        includeRaiReason: true,
      },
    });

    const generatedImage = response.generatedImages?.[0]?.image;
    const imageBytes = generatedImage?.imageBytes;

    if (!imageBytes) {
      throw new Error("Vertex AI görsel verisi üretemedi.");
    }

    res.json({
      ...createGeneratedImageDataUrl(imageBytes, generatedImage.mimeType || "image/png", VERTEX_IMAGE_MODEL),
      query: refinedQuery,
    });
  } catch (error) {
    handleError(res, error, "AI görsel üretilirken bir hata oluştu");
  }
});

app.post("/api/generate-scene-video", async (req, res) => {
  try {
    const { query, visualDescription, subtitle, narration, sceneNumber } = req.body;

    if (!query || typeof query !== "string") {
      return res.status(400).json({ error: "AI video üretmek için geçerli bir arama kelimesi belirtin." });
    }

    const refinedQuery = await refineSinglePexelsQuery({ query, subtitle, narration, visualDescription });
    const prompt = buildSimpleVideoPrompt({ query: refinedQuery, visualDescription, subtitle, narration });

    console.log(`AI scene video generation started. Scene: ${sceneNumber || "unknown"}, Model: ${VERTEX_VIDEO_MODEL}`);
    let operation = await withTimeout(
      ai.models.generateVideos({
        model: VERTEX_VIDEO_MODEL,
        prompt,
        config: {
          numberOfVideos: 1,
          durationSeconds: VERTEX_VIDEO_DURATION_SECONDS,
          aspectRatio: "9:16",
          resolution: "720p",
          personGeneration: "allow_adult",
          enhancePrompt: true,
          generateAudio: false,
        },
      } as any),
      120000,
      "AI video başlatma isteği 2 dakika içinde yanıt vermedi. Vertex/Veo yoğun olabilir."
    );

    for (let poll = 0; !operation.done && poll < VERTEX_VIDEO_MAX_POLLS; poll++) {
      await sleep(VERTEX_VIDEO_POLL_INTERVAL_MS);
      console.log(`AI scene video polling ${poll + 1}/${VERTEX_VIDEO_MAX_POLLS}. Done: ${Boolean(operation.done)}`);
      operation = await withTimeout(
        ai.operations.getVideosOperation({ operation } as any),
        60000,
        "AI video durum sorgusu 1 dakika içinde yanıt vermedi."
      );
    }

    if (!operation.done) {
      throw new Error("AI video üretimi zaman aşımına uğradı. Biraz sonra tekrar deneyin.");
    }

    const generatedVideo = operation.response?.generatedVideos?.[0];
    const generatedVideoFile = generatedVideo?.video;

    if (!generatedVideoFile) {
      console.warn("AI video operation completed without generated video:", JSON.stringify(operation.response || {}).slice(0, 1000));
      throw new Error("AI video üretildi ancak video dosyası yanıtta bulunamadı.");
    }

    const fileExtension = getVideoFileExtension(generatedVideoFile.mimeType);
    const fileName = `ai_scene_${sceneNumber || "scene"}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${fileExtension}`;
    const outputPath = path.join(AI_SCENE_VIDEO_DIR, fileName);
    await writeGeneratedVideoToFile(generatedVideoFile, outputPath);

    const localVideoUrl = `/renders/ai-scene-videos/${fileName}`;
    console.log(`AI scene video generation completed: ${localVideoUrl}`);
    res.json({
      videoUrl: localVideoUrl,
      imageUrl: "",
      imageThumbUrl: "",
      videoSource: "Vertex AI",
      videoAuthor: VERTEX_VIDEO_MODEL,
      videoPageUrl: "",
      query: refinedQuery,
      duration: VERTEX_VIDEO_DURATION_SECONDS,
    });
  } catch (error) {
    handleError(res, error, "AI video üretilirken bir hata oluştu");
  }
});

app.post("/api/stock-video", async (req, res) => {
  try {
    const { query, excludeUrl, subtitle, narration, visualDescription, sceneNumber, refreshSeed } = req.body;

    if (!query && !subtitle && !narration && !visualDescription) {
      return res.status(400).json({ error: "Video aramak için geçerli bir arama kelimesi belirtin." });
    }

    const refinedQuery = await refineSinglePexelsQuery({ query, subtitle, narration, visualDescription });
    const seed = `${sceneNumber || "scene"}-${refreshSeed || Date.now()}-${refinedQuery}`;
    const page = Math.max(1, (hashLocalSeed(seed) % 3) + 1);
    const video = await searchPexelsVideo(refinedQuery, { excludeUrl, seed, page });

    if (!video) {
      return res.status(404).json({ error: "Bu sahne için uygun stok video bulunamadı." });
    }

    res.json({ ...video, query: refinedQuery, page });
  } catch (error) {
    handleError(res, error, "Stok video aranırken bir hata oluştu");
  }
});

/**
 * API: Generate AI Voiceover with Vertex AI Gemini TTS
 */
app.post("/api/generate-voiceover", async (req, res) => {
  try {
    const {
      text,
      language = VERTEX_TTS_LANGUAGE,
      tone = "Bilgilendirici",
      voiceName = VERTEX_TTS_VOICE,
    } = req.body;

    if (!text) {
      return res.status(400).json({ error: "Lütfen seslendirilecek metni belirtin." });
    }

    const prompt = `Say this text in ${language} with a ${tone} tone: ${text}`;
    const vertexVoiceName = normalizeVertexVoiceName(voiceName);

    const response = await ai.models.generateContent({
      model: VERTEX_TTS_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: vertexVoiceName },
          },
        },
      },
    });

    const inlineAudio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawBase64Audio = normalizeGoogleAudioContent(inlineAudio?.data);
    const rawMimeType = inlineAudio?.mimeType || "audio/wav";
    const isRawPcm = rawMimeType.toLowerCase().includes("audio/l16");
    const base64Audio = rawBase64Audio && isRawPcm
      ? pcmBase64ToWavBase64(rawBase64Audio, parseAudioSampleRate(rawMimeType))
      : rawBase64Audio;
    const mimeType = isRawPcm ? "audio/wav" : rawMimeType;

    if (!base64Audio) {
      throw new Error("Yapay zeka ses verisi üretemedi.");
    }

    res.json({ audio: base64Audio, mimeType });
  } catch (error) {
    handleError(res, error, "Seslendirme oluşturulurken bir hata oluştu");
  }
});

/**
 * API: Analyze engagement metrics and offer professional recommendations to go viral
 */
app.post("/api/analyze-engagement", async (req, res) => {
  try {
    const { videoTitle, description, pastViews, pastComments, targetPlatform } = req.body;

    const prompt = `Sen kıdemli bir sosyal medya algoritma uzmanı ve büyüme (growth) danışmanısın.
    Kullanıcının dikey videosuna ait verileri analiz et ve etkileşimi artırmak için detaylı, profesyonel, uygulanabilir öneriler sun.
    
    Video Bilgileri:
    - Başlık/Metin: ${videoTitle || "Belirtilmedi"}
    - Açıklama ve Hashtagler: ${description || "Belirtilmedi"}
    - Hedef Platform: ${targetPlatform}
    - Geçmiş Ortalama İzlenme (Varsa): ${pastViews || "Yeni hesap / Belirtilmedi"}
    - Geçmiş Ortalama Yorum (Varsa): ${pastComments || "Yeni hesap / Belirtilmedi"}

    Lütfen şu başlıklar altında analiz yap ve JSON formatında dön:
    1. score: 100 üzerinden bir etkileşim puanı hesapla (Sayı)
    2. viralPotential: "Düşük", "Orta", "Yüksek", "Viral Potansiyel" değerlerinden biri
    3. retentionTip: Videonun ilk 3 saniyesinde izleyiciyi tutacak (Hook) özel öneri
    4. improvedTitle: Daha viral, merak uyandırıcı ve tıklama oranı yüksek 3 alternatif başlık önerisi (Dizi)
    5. recommendedHashtags: İlgili platform için popüler ve niş 6 viral hashtag (Dizi)
    6. optimalPostTime: Türkiye saatine göre bu platform için en uygun 2 paylaşım saati
    7. feedbackText: Başlık, açıklama ve hashtag kombinasyonunun algoritma dostu olup olmadığına dair kısa bir yapıcı analiz metni.`;

    const response = await generateContentWithFallback({
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.INTEGER },
            viralPotential: { type: Type.STRING },
            retentionTip: { type: Type.STRING },
            improvedTitle: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            recommendedHashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            optimalPostTime: { type: Type.STRING },
            feedbackText: { type: Type.STRING }
          },
          required: ["score", "viralPotential", "retentionTip", "improvedTitle", "recommendedHashtags", "optimalPostTime", "feedbackText"]
        }
      }
    });

    const data = JSON.parse(response.text || "{}");
    res.json(data);
  } catch (error) {
    handleError(res, error, "Analiz oluşturulurken bir hata oluştu");
  }
});

// Render Jobs In-Memory Store
interface RenderJob {
  id: string;
  percent: number;
  stage: string;
  videoUrl?: string;
  error?: string;
  status: "pending" | "processing" | "completed" | "failed";
  listeners: ((job: RenderJob) => void)[];
}

const activeJobs = new Map<string, RenderJob>();

/**
 * API: Queue a video render job
 */
app.post("/api/render-video", (req, res) => {
  try {
    const renderReq = req.body as RenderRequest;
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const job: RenderJob = {
      id: jobId,
      percent: 0,
      stage: "Kuyruğa alındı...",
      status: "pending",
      listeners: [],
    };
    
    activeJobs.set(jobId, job);

    // Trigger async rendering so we can return jobId immediately
    const runRender = async () => {
      const tempDir = path.join(process.cwd(), "temp_renders", jobId);
      const outputFilePath = path.join(RENDERS_DIR, `render_${jobId}.mp4`);
      
      job.status = "processing";
      
      try {
        await renderVideo(renderReq, tempDir, outputFilePath, (stage, percent) => {
          job.stage = stage;
          job.percent = percent;
          // Notify listeners
          job.listeners.forEach(fn => fn(job));
        });

        job.status = "completed";
        job.videoUrl = `/renders/render_${jobId}.mp4`;
        job.percent = 100;
        job.stage = "Tamamlandı!";
        job.listeners.forEach(fn => fn(job));

        // Clean up temp render files
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      } catch (err: any) {
        console.error("Render failed for job:", jobId, err);
        job.status = "failed";
        job.error = err?.message || String(err);
        job.listeners.forEach(fn => fn(job));
        
        // Cleanup temp folder on failure too
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      }
    };

    runRender();

    res.json({ jobId });
  } catch (error) {
    handleError(res, error, "Video kurgu sırasına alınamadı");
  }
});

/**
 * API: Get video rendering progress via Server-Sent Events (SSE)
 */
app.get("/api/render-status/:jobId", (req, res) => {
  const { jobId } = req.params;
  const job = activeJobs.get(jobId);

  if (!job) {
    return res.status(404).json({ error: "İş bulunamadı." });
  }

  // Setup Server-Sent Events headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders(); // Establish SSE stream

  const sendSSE = (data: any) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // Send initial state immediately
  sendSSE({
    status: job.status,
    percent: job.percent,
    stage: job.stage,
    videoUrl: job.videoUrl,
    error: job.error,
  });

  // If already completed or failed, close the connection
  if (job.status === "completed" || job.status === "failed") {
    res.end();
    return;
  }

  // Register listener for updates
  const listener = (updatedJob: RenderJob) => {
    sendSSE({
      status: updatedJob.status,
      percent: updatedJob.percent,
      stage: updatedJob.stage,
      videoUrl: updatedJob.videoUrl,
      error: updatedJob.error,
    });

    if (updatedJob.status === "completed" || updatedJob.status === "failed") {
      // Remove from listeners and close SSE
      job.listeners = job.listeners.filter(fn => fn !== listener);
      res.end();
    }
  };

  job.listeners.push(listener);

  // Clean up listener if client disconnects
  req.on("close", () => {
    job.listeners = job.listeners.filter(fn => fn !== listener);
  });
});

// Setup Vite Dev Server / Serve static client files in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();





