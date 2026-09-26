import assert from "node:assert/strict";
import test from "node:test";

import { buildSceneVideoFilter, generateAssFile, getAudioFileExtension } from "../dist-test/server-render-utils.mjs";

test("buildSceneVideoFilter uses numeric frame denominator for pan-right", () => {
  const filter = buildSceneVideoFilter({
    hasVideo: false,
    transition: "pan-right",
    width: 720,
    height: 1280,
    durationSeconds: 8,
  });

  assert.match(filter, /zoompan=z=1\.15:d=240/);
  assert.match(filter, /on\/239/);
  assert.doesNotMatch(filter, /d-1/);
});

test("buildSceneVideoFilter keeps pan-left compatible with older FFmpeg", () => {
  const filter = buildSceneVideoFilter({
    hasVideo: false,
    transition: "pan-left",
    width: 1080,
    height: 1920,
    durationSeconds: 0.03,
  });

  assert.match(filter, /on\/1/);
  assert.doesNotMatch(filter, /d-1/);
});

test("buildSceneVideoFilter applies manual image framing to still scenes", () => {
  const filter = buildSceneVideoFilter({
    hasVideo: false,
    transition: "none",
    width: 720,
    height: 1280,
    durationSeconds: 4,
    imageScale: 1.25,
    imagePositionX: 40,
    imagePositionY: -20,
  });

  assert.match(filter, /scale=900:1600:force_original_aspect_ratio=increase/);
  assert.match(filter, /crop=720:1280:x='\(iw-ow\)\*0\.7':y='\(ih-oh\)\*0\.4'/);
});

test("buildSceneVideoFilter supports shrinking still images into frame", () => {
  const filter = buildSceneVideoFilter({
    hasVideo: false,
    transition: "none",
    width: 720,
    height: 1280,
    durationSeconds: 4,
    imageScale: 0.5,
    imagePositionX: 30,
    imagePositionY: -40,
  });

  assert.match(filter, /scale=360:640:force_original_aspect_ratio=decrease/);
  assert.match(filter, /pad=720:1280:x='\(ow-iw\)\*0\.65':y='\(oh-ih\)\*0\.3':color=black/);
  assert.doesNotMatch(filter, /crop=720:1280/);
});

test("buildSceneVideoFilter keeps manual image framing during zoom transitions", () => {
  const filter = buildSceneVideoFilter({
    hasVideo: false,
    transition: "zoom-in",
    width: 720,
    height: 1280,
    durationSeconds: 4,
    imageScale: 1.2,
    imagePositionX: -30,
    imagePositionY: 50,
  });

  assert.match(filter, /scale=1296:2304:force_original_aspect_ratio=increase/);
  assert.match(filter, /x='\(iw-iw\/zoom\)\*0\.35'/);
  assert.match(filter, /y='\(ih-ih\/zoom\)\*0\.75'/);
});

test("generateAssFile applies caption preset wrapping for exported subtitles", () => {
  const ass = generateAssFile([
    {
      sceneNumber: 1,
      duration: 4,
      subtitle: "kiracılar bu üç hatayı yaparsa ev sahibi karşısında çok zor durumda kalabilir",
      subtitleStyle: "tiktok",
      subtitleColor: "#facc15",
      subtitleFont: "Archivo Black",
      subtitleAnimation: "capcut-zoom",
      narration: "",
      searchQuery: "",
      captionPresetId: "hook-bold",
    },
  ], "Inter", "tiktok");

  assert.match(ass, /KİRACILAR BU ÜÇ HATAYI\\NYAPARSA EV SAHİBİ KARŞISINDA/);
  assert.match(ass, /\\fnArchivo Black/);
  assert.match(ass, /\\fscx70/);
});

test("getAudioFileExtension maps uploaded scene audio mime types", () => {
  assert.equal(getAudioFileExtension("audio/mpeg"), ".mp3");
  assert.equal(getAudioFileExtension("audio/wav"), ".wav");
  assert.equal(getAudioFileExtension("audio/x-wav"), ".wav");
  assert.equal(getAudioFileExtension("audio/mp4"), ".m4a");
  assert.equal(getAudioFileExtension("audio/aac"), ".aac");
  assert.equal(getAudioFileExtension("audio/ogg"), ".ogg");
  assert.equal(getAudioFileExtension(undefined), ".wav");
});
