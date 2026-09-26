import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyCaptionPresetToScene,
  CAPTION_PRESETS,
  formatSubtitleForAss,
  getCaptionPresetById,
  normalizeSubtitleText,
} from "../src/caption-presets.ts";

test("caption presets expose the five planned CapCut-inspired groups", () => {
  assert.deepEqual(CAPTION_PRESETS.map((preset) => preset.id), [
    "hook-bold",
    "story-clean",
    "warning-news",
    "neon-tech",
    "soft-canva",
  ]);
});

test("hook subtitles become short, loud, and at most two lines", () => {
  const result = normalizeSubtitleText(
    "kiracılar bu üç hatayı yaparsa ev sahibi karşısında çok zor durumda kalabilir",
    { isHook: true },
  );

  assert.equal(result, "KİRACILAR BU ÜÇ HATAYI\nYAPARSA EV SAHİBİ KARŞISINDA");
  assert.equal(result.split("\n").length, 2);
});

test("non-hook subtitles stop shouting and stay readable", () => {
  const result = normalizeSubtitleText("TÜM TOPLANTILARI TEK TIKLA ÖZETLEYİN", {
    isHook: false,
  });

  assert.equal(result, "Tüm toplantıları tek tıkla\nözetleyin");
});

test("preset application keeps scene data and sets style fields", () => {
  const scene = {
    sceneNumber: 1,
    duration: 4,
    subtitle: "bu bilgiyi sakın kaçırma",
    narration: "Bu bilgiyi sakın kaçırma.",
    visualDescription: "dramatic person holding document",
    searchQuery: "person document",
    transition: "fade",
  };

  const updated = applyCaptionPresetToScene(scene, "hook-bold", { isHook: true });

  assert.equal(updated.subtitle, "BU BİLGİYİ SAKIN KAÇIRMA");
  assert.equal(updated.subtitleStyle, "tiktok");
  assert.equal(updated.subtitleFont, "Archivo Black");
  assert.equal(updated.subtitleColor, "#facc15");
  assert.equal(updated.subtitleAnimation, "capcut-zoom");
  assert.equal(updated.narration, scene.narration);
});

test("ASS formatter escapes line breaks for exported MP4 subtitles", () => {
  const preset = getCaptionPresetById("story-clean");
  const text = normalizeSubtitleText("Uzun anlatımlarda altyazı iki satırda rahat okunmalı", {
    isHook: false,
    preset,
  });

  assert.equal(formatSubtitleForAss(text), "Uzun anlatımlarda altyazı iki\\Nsatırda rahat okunmalı");
});
