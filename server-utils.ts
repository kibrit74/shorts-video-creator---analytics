export interface SceneImage {
  imageUrl: string;
  imageThumbUrl?: string;
  imageSource: string;
  imageAuthor?: string;
  imagePageUrl?: string;
}

export interface PexelsPhoto {
  id: number;
  width: number;
  height: number;
  url: string;
  photographer: string;
  src: {
    large2x?: string;
    large?: string;
    portrait?: string;
    medium?: string;
    original?: string;
  };
}

export interface SceneWithImage {
  sceneNumber: number;
  searchQuery: string;
  imageUrl?: string;
  imageThumbUrl?: string;
  imageSource?: string;
  imageAuthor?: string;
  imagePageUrl?: string;
  [key: string]: unknown;
}

export interface PexelsSearchItem {
  scene: string;
  query: string;
}

export interface PexelsPickOptions {
  excludeUrls?: string[];
  seed?: string;
}

const hashSeed = (seed = ""): number => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
};

export const pickBestPexelsPhoto = (
  photos: PexelsPhoto[],
  optionsOrExcludeUrl?: PexelsPickOptions | string,
): SceneImage | null => {
  if (!photos.length) return null;
  const options: PexelsPickOptions = typeof optionsOrExcludeUrl === "string"
    ? { excludeUrls: [optionsOrExcludeUrl] }
    : (optionsOrExcludeUrl || {});
  const excluded = new Set((options.excludeUrls || []).filter(Boolean));

  const sorted = [...photos].sort((a, b) => {
    const aPortraitScore = a.height / Math.max(a.width, 1);
    const bPortraitScore = b.height / Math.max(b.width, 1);
    return bPortraitScore - aPortraitScore;
  });

  const usable = sorted.filter((photo) => {
    const url = photo.src.portrait || photo.src.large2x || photo.src.large || photo.src.original;
    return url && !excluded.has(url);
  });
  if (!usable.length) return null;

  const topPoolSize = Math.min(usable.length, Math.max(4, Math.ceil(usable.length * 0.6)));
  const topPool = usable.slice(0, topPoolSize);
  const best = options.seed ? topPool[hashSeed(options.seed) % topPool.length] : topPool[0];

  const imageUrl = best.src.portrait || best.src.large2x || best.src.large || best.src.original;

  if (!imageUrl) return null;

  return {
    imageUrl,
    imageThumbUrl: best.src.medium || best.src.large || imageUrl,
    imageSource: "Pexels",
    imageAuthor: best.photographer,
    imagePageUrl: best.url,
  };
};

export const applySceneImage = <T extends SceneWithImage>(
  scenes: T[],
  sceneNumber: number,
  image: SceneImage,
): T[] => scenes.map((scene) => (
  scene.sceneNumber === sceneNumber
    ? { ...scene, ...image }
    : scene
));

export const normalizeGoogleAudioContent = (
  audioContent: string | Uint8Array | Buffer | null | undefined,
): string | null => {
  if (!audioContent) return null;
  if (typeof audioContent === "string") return audioContent;
  return Buffer.from(audioContent).toString("base64");
};

const GOOGLE_TTS_TO_VERTEX_VOICE: Record<string, string> = {
  "tr-TR-Chirp3-HD-Aoede": "Aoede",
  "tr-TR-Chirp3-HD-Kore": "Kore",
  "tr-TR-Wavenet-A": "Aoede",
  "tr-TR-Chirp3-HD-Charon": "Charon",
  "tr-TR-Chirp3-HD-Puck": "Puck",
  "tr-TR-Wavenet-B": "Puck",
};

const VERTEX_VOICE_NAMES = new Set([
  "Aoede",
  "Kore",
  "Zephyr",
  "Puck",
  "Charon",
  "Fenrir",
]);

export const normalizeVertexVoiceName = (voiceName?: string): string => {
  if (!voiceName) return "Aoede";
  if (GOOGLE_TTS_TO_VERTEX_VOICE[voiceName]) return GOOGLE_TTS_TO_VERTEX_VOICE[voiceName];
  if (VERTEX_VOICE_NAMES.has(voiceName)) return voiceName;
  return "Aoede";
};

export const pcmBase64ToWavBase64 = (
  pcmBase64: string,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16,
): string => {
  const pcm = Buffer.from(pcmBase64, "base64");
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]).toString("base64");
};

export const parseAudioSampleRate = (mimeType?: string): number => {
  if (!mimeType) return 24000;
  const match = mimeType.match(/rate=(\d+)/i);
  return match ? Number(match[1]) : 24000;
};

export const getSubtitleDefaults = () => ({
  subtitleStyle: "tiktok",
  subtitleColor: "#facc15",
  subtitleAnimation: "pop",
});

export const buildPexelsSearchInstruction = (): string => [
  "Pexels stock search rules for every scene:",
  "1. Read the full video script context, then split the idea scene by scene.",
  "2. Convert abstract Turkish concepts into concrete visual scenes before writing searchQuery.",
  "   Examples: hak -> person holding legal document; endişe -> stressed person reading letter; çözüm -> person smiling relief document.",
  "3. searchQuery must be English only.",
  "4. searchQuery must be 2-4 words, simple, concrete, and useful for Pexels search.",
  "5. Prefer portrait-friendly TikTok/Reels scenes with a clear human subject, face, hand, document, phone, courtroom, office, street, home, or emotional action.",
  "6. Prefer dramatic and emotional scenes over generic objects or vague keywords.",
  "7. Avoid abstract words such as justice, rights, solution, anxiety, success, law, problem, truth alone. Always turn them into visible human actions.",
  "8. Also return a top-level JSON field in this exact shape: { \"searches\": [{ \"scene\": \"scene description\", \"query\": \"pexels search term\" }] }.",
  "9. Put the same final query for each scene into that scene's searchQuery field.",
].join("\n");

export const buildPexelsSearchPrompt = ({
  topic,
  platform,
  scenes,
}: {
  topic?: string;
  platform?: string;
  scenes: Array<{
    sceneNumber?: number;
    subtitle?: string;
    narration?: string;
    visualDescription?: string;
    searchQuery?: string;
  }>;
}): string => {
  const sceneLines = scenes.map((scene, index) => [
    `Scene ${scene.sceneNumber || index + 1}:`,
    `subtitle: ${scene.subtitle || ""}`,
    `narration: ${scene.narration || ""}`,
    `visualDescription: ${scene.visualDescription || ""}`,
    `currentSearchQuery: ${scene.searchQuery || ""}`,
  ].join("\n")).join("\n\n");

  return [
    "You are generating Pexels stock photo/video search terms for a Turkish short vertical video.",
    `Video topic: ${topic || ""}`,
    `Target platform: ${platform || "TikTok"}`,
    buildPexelsSearchInstruction(),
    "Return JSON only. Do not add markdown, explanation, comments, or extra text.",
    "Required JSON format:",
    "{",
    '  "searches": [',
    '    { "scene": "short concrete scene description", "query": "2-4 word English Pexels search term" }',
    "  ]",
    "}",
    "Scene context:",
    sceneLines,
  ].join("\n");
};

export const applyPexelsSearchesToScenes = <T extends SceneWithImage>(
  scenes: T[],
  searches?: PexelsSearchItem[],
): T[] => {
  if (!Array.isArray(searches) || searches.length === 0) return scenes;

  return scenes.map((scene, index) => {
    const query = searches[index]?.query?.trim();
    return query ? { ...scene, searchQuery: query } : scene;
  });
};

export const fallbackConcretePexelsQuery = ({
  subtitle,
  narration,
  visualDescription,
  searchQuery,
}: {
  subtitle?: string;
  narration?: string;
  visualDescription?: string;
  searchQuery?: string;
}): string => {
  const context = [subtitle, narration, visualDescription, searchQuery].filter(Boolean).join(" ").toLocaleLowerCase("tr-TR");

  if (
    context.includes("ev sahibi")
    || context.includes("kiracı")
    || context.includes("kiraci")
    || context.includes("çıkar")
    || context.includes("cikar")
    || context.includes("tahliye")
  ) {
    return "tenant eviction notice";
  }

  if (context.includes("duruşma") || context.includes("durusma") || context.includes("mahkeme")) {
    return "lawyer courtroom hearing";
  }

  if (context.includes("tebligat") || context.includes("ihtar") || context.includes("mektup")) {
    return "stressed reading letter";
  }

  if (context.includes("hak") || context.includes("hukuk") || context.includes("belge")) {
    return "person legal document";
  }

  return searchQuery?.trim() || visualDescription?.trim() || "stressed person document";
};

export const buildSimpleImagePrompt = ({
  query,
  visualDescription,
  subtitle,
  narration,
}: {
  query: string;
  visualDescription?: string;
  subtitle?: string;
  narration?: string;
}): string => {
  const description = visualDescription?.trim() || query;
  const sceneContext = [
    subtitle?.trim() ? `On-screen Turkish subtitle context: ${subtitle.trim()}.` : "",
    narration?.trim() ? `Turkish voiceover context: ${narration.trim()}.` : "",
  ].filter(Boolean).join(" ");

  return [
    "Create one realistic vertical 9:16 background image for a short Turkish social media video.",
    `Mandatory scene: ${description}.`,
    `Mandatory subject/search theme: ${query}.`,
    sceneContext,
    "The image must directly show the mandatory subject and the mandatory setting.",
    "Do not replace the setting with a home, cafe, office, kitchen, beach, random lifestyle scene, or unrelated stock photo.",
    "Use a natural documentary stock-photo look, clear composition, realistic lighting, and believable human poses.",
    "No text, no subtitles, no logos, no watermarks.",
    "Leave enough clean empty space near the bottom for Turkish subtitles.",
  ].filter(Boolean).join(" ");
};

export const buildSimpleVideoPrompt = ({
  query,
  visualDescription,
  subtitle,
  narration,
}: {
  query: string;
  visualDescription?: string;
  subtitle?: string;
  narration?: string;
}): string => {
  const description = visualDescription?.trim() || query;
  const sceneContext = [
    subtitle?.trim() ? `On-screen Turkish subtitle context: ${subtitle.trim()}.` : "",
    narration?.trim() ? `Turkish voiceover context: ${narration.trim()}.` : "",
  ].filter(Boolean).join(" ");

  return [
    "Create one realistic 4-second vertical 9:16 video clip for a short Turkish social media video.",
    `Mandatory scene: ${description}.`,
    `Mandatory subject/search theme: ${query}.`,
    sceneContext,
    "Use subtle documentary motion: slow camera push, natural hand movement, face movement, or small environmental motion.",
    "The video must directly show the mandatory subject and setting.",
    "No audio, no music, no spoken voice, no subtitles, no logos, no watermarks, and no readable text inside the generated video.",
    "Leave clean empty space near the bottom for app-rendered Turkish subtitles.",
    "Keep motion stable and realistic, not surreal, shaky, distorted, or overly cinematic.",
  ].filter(Boolean).join(" ");
};

export const createGeneratedImageDataUrl = (
  base64Image: string,
  mimeType = "image/png",
  modelName = "Vertex AI image model",
): SceneImage => {
  const dataUrl = `data:${mimeType};base64,${base64Image}`;
  return {
    imageUrl: dataUrl,
    imageThumbUrl: dataUrl,
    imageSource: "Vertex AI",
    imageAuthor: modelName,
    imagePageUrl: "",
  };
};
