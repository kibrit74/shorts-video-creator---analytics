import assert from "node:assert/strict";
import test from "node:test";

import {
  applySceneImage,
  applyPexelsSearchesToScenes,
  buildPexelsSearchInstruction,
  buildPexelsSearchPrompt,
  buildSimpleImagePrompt,
  buildSimpleVideoPrompt,
  createGeneratedImageDataUrl,
  fallbackConcretePexelsQuery,
  getSubtitleDefaults,
  normalizeGoogleAudioContent,
  pcmBase64ToWavBase64,
  normalizeVertexVoiceName,
  pickBestPexelsPhoto,
} from "../dist-test/server-utils.mjs";

test("buildPexelsSearchInstruction describes concrete English portrait search rules", () => {
  const instruction = buildPexelsSearchInstruction();

  assert.match(instruction, /abstract Turkish concepts into concrete visual scenes/i);
  assert.match(instruction, /hak.*person holding legal document/i);
  assert.match(instruction, /endişe.*stressed person reading letter/i);
  assert.match(instruction, /çözüm.*person smiling relief document/i);
  assert.match(instruction, /English only/i);
  assert.match(instruction, /2-4 words/i);
  assert.match(instruction, /portrait/i);
  assert.match(instruction, /dramatic/i);
  assert.match(instruction, /"searches"/i);
});

test("buildPexelsSearchPrompt includes every scene context and JSON-only output", () => {
  const prompt = buildPexelsSearchPrompt({
    topic: "kiracı hakları",
    platform: "TikTok",
    scenes: [
      {
        sceneNumber: 1,
        subtitle: "HAKKINI BİL",
        narration: "Kiracı haklarını bilmezsen mağdur olabilirsin.",
        visualDescription: "tenant reading official notice at home",
        searchQuery: "rights law",
      },
      {
        sceneNumber: 2,
        subtitle: "PANİK YAPMA",
        narration: "Tebligatı görünce önce sakin kal ve belgeyi kontrol et.",
        visualDescription: "stressed person reading letter",
        searchQuery: "anxiety document",
      },
    ],
  });

  assert.match(prompt, /kiracı hakları/);
  assert.match(prompt, /HAKKINI BİL/);
  assert.match(prompt, /stressed person reading letter/);
  assert.match(prompt, /JSON only/i);
  assert.match(prompt, /"searches"/);
  assert.match(prompt, /2-4 words/i);
});

test("applyPexelsSearchesToScenes overwrites generic scene queries", () => {
  const scenes = [
    { sceneNumber: 1, searchQuery: "law", subtitle: "one" },
    { sceneNumber: 2, searchQuery: "stress", subtitle: "two" },
  ];

  const updated = applyPexelsSearchesToScenes(scenes, [
    { scene: "legal notice", query: "person legal document" },
    { scene: "worry", query: "stressed reading letter" },
  ]);

  assert.equal(updated[0].searchQuery, "person legal document");
  assert.equal(updated[1].searchQuery, "stressed reading letter");
});

test("fallbackConcretePexelsQuery fixes tenant eviction scenes instead of keeping generic worry", () => {
  const query = fallbackConcretePexelsQuery({
    subtitle: "EV SAHİBİN SENİ ÇIKARAMAZ!",
    narration: "Ev sahibin seni öyle kolay kolay evden çıkaramaz. Ama bunu bilmeyen kiracılar hakkını kaybediyor.",
    visualDescription: "",
    searchQuery: "worried person reading",
  });

  assert.equal(query, "tenant eviction notice");
});

test("pickBestPexelsPhoto prefers portrait photos and exposes source metadata", () => {
  const photo = pickBestPexelsPhoto([
    {
      id: 1,
      width: 1600,
      height: 900,
      url: "https://www.pexels.com/photo/wide",
      photographer: "Wide Artist",
      src: { large: "https://img/wide-large.jpg", portrait: "https://img/wide-portrait.jpg" },
    },
    {
      id: 2,
      width: 900,
      height: 1600,
      url: "https://www.pexels.com/photo/portrait",
      photographer: "Portrait Artist",
      src: { large: "https://img/portrait-large.jpg", portrait: "https://img/portrait.jpg", medium: "https://img/portrait-medium.jpg" },
    },
  ]);

  assert.equal(photo?.imageUrl, "https://img/portrait.jpg");
  assert.equal(photo?.imageThumbUrl, "https://img/portrait-medium.jpg");
  assert.equal(photo?.imageSource, "Pexels");
  assert.equal(photo?.imageAuthor, "Portrait Artist");
  assert.equal(photo?.imagePageUrl, "https://www.pexels.com/photo/portrait");
});

test("pickBestPexelsPhoto diversifies results by seed and skips excluded urls", () => {
  const photos = Array.from({ length: 8 }, (_, index) => ({
    id: index + 1,
    width: 900,
    height: 1600,
    url: `https://www.pexels.com/photo/${index + 1}`,
    photographer: `Artist ${index + 1}`,
    src: {
      portrait: `https://img/portrait-${index + 1}.jpg`,
      medium: `https://img/medium-${index + 1}.jpg`,
    },
  }));

  const first = pickBestPexelsPhoto(photos, { seed: "scene-1-tenant" });
  const second = pickBestPexelsPhoto(photos, { seed: "scene-2-courtroom" });
  const third = pickBestPexelsPhoto(photos, {
    seed: "scene-1-tenant",
    excludeUrls: [first?.imageUrl || ""],
  });

  assert.notEqual(first?.imageUrl, second?.imageUrl);
  assert.notEqual(first?.imageUrl, third?.imageUrl);
});

test("applySceneImage only updates matching scene", () => {
  const scenes = [
    { sceneNumber: 1, searchQuery: "coffee", subtitle: "one" },
    { sceneNumber: 2, searchQuery: "city", subtitle: "two" },
  ];

  const updated = applySceneImage(scenes, 2, {
    imageUrl: "https://img/city.jpg",
    imageThumbUrl: "https://img/city-small.jpg",
    imageSource: "Pexels",
    imageAuthor: "Artist",
    imagePageUrl: "https://pexels/city",
  });

  assert.equal(updated[0].imageUrl, undefined);
  assert.equal(updated[1].imageUrl, "https://img/city.jpg");
  assert.notEqual(updated, scenes);
});

test("normalizeGoogleAudioContent returns base64 for buffers and strings", () => {
  assert.equal(normalizeGoogleAudioContent(Buffer.from("hello")), "aGVsbG8=");
  assert.equal(normalizeGoogleAudioContent("already-base64"), "already-base64");
  assert.equal(normalizeGoogleAudioContent(undefined), null);
});

test("normalizeVertexVoiceName accepts old Google TTS voice names and Vertex voice names", () => {
  assert.equal(normalizeVertexVoiceName("tr-TR-Chirp3-HD-Aoede"), "Aoede");
  assert.equal(normalizeVertexVoiceName("tr-TR-Wavenet-B"), "Puck");
  assert.equal(normalizeVertexVoiceName("Kore"), "Kore");
  assert.equal(normalizeVertexVoiceName(undefined), "Aoede");
});

test("pcmBase64ToWavBase64 wraps raw PCM with a WAV header", () => {
  const wav = Buffer.from(pcmBase64ToWavBase64(Buffer.from([0, 0, 1, 0]).toString("base64"), 24000), "base64");

  assert.equal(wav.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(wav.subarray(8, 12).toString("ascii"), "WAVE");
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.subarray(44).length, 4);
});

test("getSubtitleDefaults returns stable subtitle style defaults", () => {
  assert.deepEqual(getSubtitleDefaults(), {
    subtitleStyle: "tiktok",
    subtitleColor: "#facc15",
    subtitleAnimation: "pop",
  });
});

test("buildSimpleImagePrompt creates a vertical simple stock-style prompt", () => {
  const prompt = buildSimpleImagePrompt({
    query: "office productivity",
    visualDescription: "busy office worker with laptop",
  });

  assert.match(prompt, /vertical 9:16/i);
  assert.match(prompt, /office productivity/i);
  assert.match(prompt, /busy office worker/i);
  assert.match(prompt, /no text/i);
});

test("buildSimpleVideoPrompt creates a short silent vertical scene prompt", () => {
  const prompt = buildSimpleVideoPrompt({
    query: "lawyer courtroom hearing",
    visualDescription: "Turkish lawyer showing a legal document in court",
    subtitle: "BU HATAYI YAPMAYIN",
    narration: "Avukat mahkemede belgeyi gösteriyor.",
  });

  assert.match(prompt, /4-second/i);
  assert.match(prompt, /vertical 9:16/i);
  assert.match(prompt, /no audio/i);
  assert.match(prompt, /Turkish lawyer showing a legal document/i);
  assert.match(prompt, /BU HATAYI YAPMAYIN/i);
  assert.match(prompt, /clean empty space near the bottom/i);
});

test("buildSimpleImagePrompt locks generated image to the full scene context", () => {
  const prompt = buildSimpleImagePrompt({
    query: "lawyer in courtroom",
    visualDescription: "Turkish lawyer standing in a courtroom during a hearing",
    subtitle: "DURUŞMA SALONUNDA KRİTİK AN",
    narration: "Avukat duruşma salonunda hâkime savunmasını anlatıyor.",
  });

  assert.match(prompt, /lawyer in courtroom/i);
  assert.match(prompt, /Turkish lawyer standing in a courtroom/i);
  assert.match(prompt, /DURUŞMA SALONUNDA KRİTİK AN/i);
  assert.match(prompt, /Avukat duruşma salonunda/i);
  assert.match(prompt, /mandatory scene/i);
  assert.match(prompt, /Do not replace the setting/i);
});

test("createGeneratedImageDataUrl returns a data URL with source metadata", () => {
  const image = createGeneratedImageDataUrl("abc123", "image/png", "imagen-test");

  assert.equal(image.imageUrl, "data:image/png;base64,abc123");
  assert.equal(image.imageThumbUrl, "data:image/png;base64,abc123");
  assert.equal(image.imageSource, "Vertex AI");
  assert.equal(image.imageAuthor, "imagen-test");
});
