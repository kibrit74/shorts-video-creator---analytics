import React, { useState, useEffect, useRef } from "react";
import { VideoScript, VideoScene } from "../types";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Languages } from "lucide-react";
import { getCaptionPresetById, normalizeSubtitleText } from "../caption-presets";

interface VideoPlayerProps {
  script: VideoScript;
  currentSceneIndex: number;
  onSceneChange: (index: number) => void;
  onSceneFieldChange?: (index: number, field: keyof VideoScene, value: any) => void;
}

// Map of common keywords to high-quality curated stock image IDs on Unsplash
const STOCK_IMAGES: { [key: string]: string } = {
  coffee: "1511920170033-f8396924c348",
  coding: "1555066931-4365d14bab8c",
  developer: "1607799279861-4dd421887fb3",
  tech: "1518770660439-4636190af475",
  motivation: "1506126613408-eca07ce68773",
  gym: "1517838277536-f5f99be501cd",
  fitness: "1517838277536-f5f99be501cd",
  travel: "1469854523086-cc02fe5d8800",
  nature: "1447752875215-b2761acb3c5d",
  finance: "1559526324-4b87b5e36e44",
  money: "1564982752-a922271297e2",
  business: "1486406146926-c627a92ad1ab",
  cyberpunk: "1515621061946-eff1c2a352bd",
  space: "1451187580459-43490279c0fa",
  ai: "1677442136019-21780efad99a",
  artificial: "1677442136019-21780efad99a",
  future: "1451187580459-43490279c0fa",
  default: "1501854140801-50d01698950b"
};

const getStockImageUrl = (query: string) => {
  const cleanQuery = query.toLowerCase().trim();
  let imageId = STOCK_IMAGES.default;

  for (const key of Object.keys(STOCK_IMAGES)) {
    if (cleanQuery.includes(key)) {
      imageId = STOCK_IMAGES[key];
      break;
    }
  }

  // Fallback to source unsplash search if it's dynamic
  if (imageId === STOCK_IMAGES.default && cleanQuery.length > 0) {
    // Generate a reliable seed based on string to prevent flickering images
    const seed = cleanQuery.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return `https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&q=80&w=400&sig=${seed}`;
  }

  return `https://images.unsplash.com/photo-${imageId}?auto=format&fit=crop&q=80&w=400`;
};

export default function VideoPlayer({ 
  script, 
  currentSceneIndex, 
  onSceneChange,
  onSceneFieldChange
}: VideoPlayerProps) {
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [totalDuration, setTotalDuration] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [speechSupported, setSpeechSupported] = useState<boolean>(false);
  const [selectedLayer, setSelectedLayer] = useState<"image" | "text" | null>("text");
  
  const currentScene = script.scenes[currentSceneIndex] || null;
  const useVideo = currentScene ? (currentScene.mediaType === "video" || (!currentScene.mediaType && !!currentScene.videoUrl)) : false;
  const imageScale = Math.min(2, Math.max(0.5, currentScene?.imageScale || 1));
  const imagePositionX = Math.min(100, Math.max(-100, currentScene?.imagePositionX || 0));
  const imagePositionY = Math.min(100, Math.max(-100, currentScene?.imagePositionY || 0));
  
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Audio ref for real voiceover
  const voiceoverAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Bounding rect calculations for elements on the 256x455 preview canvas
  const getImageRect = () => {
    const S = Math.min(2, Math.max(0.5, currentScene?.imageScale || 1));
    const posX = Math.min(100, Math.max(-100, currentScene?.imagePositionX || 0));
    const posY = Math.min(100, Math.max(-100, currentScene?.imagePositionY || 0));
    const w = 256 * S;
    const h = 455 * S;
    const left = ((256 - w) / 2) * (1 + posX / 100);
    const top = ((455 - h) / 2) * (1 + posY / 100);
    return { left, top, width: w, height: h };
  };

  const getSubtitleRect = () => {
    const subX = currentScene?.subtitleX !== undefined ? currentScene.subtitleX : 50;
    const subY = currentScene?.subtitleY !== undefined ? currentScene.subtitleY : 80;
    const subWidth = currentScene?.subtitleWidth !== undefined ? currentScene.subtitleWidth : 90;
    const subScale = currentScene?.subtitleScale !== undefined ? currentScene.subtitleScale : 1;
    const w = 256 * (subWidth / 100);
    // Assume a base height of 45px, scaled by subtitleScale
    const h = Math.max(30, 45 * subScale);
    const left = 256 * (subX / 100) - w / 2;
    const top = 455 * (subY / 100) - h / 2;
    return { left, top, width: w, height: h };
  };

  // Mouse drag reference state
  const dragInfo = useRef<{
    type: "move" | "resize-n" | "resize-s" | "resize-e" | "resize-w" | "resize-nw" | "resize-ne" | "resize-sw" | "resize-se";
    layer: "image" | "text";
    startX: number;
    startY: number;
    initialVal1: number; // posX or subX
    initialVal2: number; // posY or subY
    initialVal3: number; // scale or width
    initialVal4: number; // subScale
    initialRect: { left: number; top: number; width: number; height: number };
  } | null>(null);

  const handleDragStart = (
    e: React.MouseEvent,
    layer: "image" | "text",
    type: typeof dragInfo.current.type
  ) => {
    e.stopPropagation();
    e.preventDefault();

    let initialVal1 = 0;
    let initialVal2 = 0;
    let initialVal3 = 0;
    let initialVal4 = 0;
    let initialRect = { left: 0, top: 0, width: 0, height: 0 };

    if (layer === "image") {
      initialVal1 = currentScene?.imagePositionX !== undefined ? currentScene.imagePositionX : 0;
      initialVal2 = currentScene?.imagePositionY !== undefined ? currentScene.imagePositionY : 0;
      initialVal3 = currentScene?.imageScale !== undefined ? currentScene.imageScale : 1;
      initialRect = getImageRect();
    } else {
      initialVal1 = currentScene?.subtitleX !== undefined ? currentScene.subtitleX : 50;
      initialVal2 = currentScene?.subtitleY !== undefined ? currentScene.subtitleY : 80;
      initialVal3 = currentScene?.subtitleWidth !== undefined ? currentScene.subtitleWidth : 90;
      initialVal4 = currentScene?.subtitleScale !== undefined ? currentScene.subtitleScale : 1;
      initialRect = getSubtitleRect();
    }

    dragInfo.current = {
      type,
      layer,
      startX: e.clientX,
      startY: e.clientY,
      initialVal1,
      initialVal2,
      initialVal3,
      initialVal4,
      initialRect,
    };

    window.addEventListener("mousemove", handleDragMove);
    window.addEventListener("mouseup", handleDragEnd);
  };

  const handleDragMove = (e: MouseEvent) => {
    if (!dragInfo.current || !onSceneFieldChange) return;

    const { type, layer, startX, startY, initialVal1, initialVal2, initialVal3, initialVal4, initialRect } = dragInfo.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (type === "move") {
      if (layer === "image") {
        const newX = Math.min(100, Math.max(-100, initialVal1 + (dx / 2.56)));
        const newY = Math.min(100, Math.max(-100, initialVal2 + (dy / 4.55)));
        onSceneFieldChange(currentSceneIndex, "imagePositionX", Math.round(newX));
        onSceneFieldChange(currentSceneIndex, "imagePositionY", Math.round(newY));
      } else {
        const newX = Math.min(100, Math.max(0, initialVal1 + (dx / 2.56)));
        const newY = Math.min(100, Math.max(0, initialVal2 + (dy / 4.55)));
        onSceneFieldChange(currentSceneIndex, "subtitleX", Math.round(newX));
        onSceneFieldChange(currentSceneIndex, "subtitleY", Math.round(newY));
      }
    } else {
      // Resize logic
      if (layer === "image") {
        const cx = initialRect.left + initialRect.width / 2;
        const cy = initialRect.top + initialRect.height / 2;

        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;

        const initialD = Math.sqrt(
          Math.pow(initialRect.width / 2, 2) + Math.pow(initialRect.height / 2, 2)
        );
        const currentD = Math.sqrt(Math.pow(mx - cx, 2) + Math.pow(my - cy, 2));

        const ratio = currentD / initialD;
        const newScale = Math.min(2.0, Math.max(0.5, initialVal3 * ratio));
        onSceneFieldChange(currentSceneIndex, "imageScale", Number(newScale.toFixed(2)));
      } else {
        if (type === "resize-e" || type === "resize-w") {
          const multiplier = type === "resize-e" ? 2 : -2;
          const newWidth = Math.min(100, Math.max(10, initialVal3 + (dx / 2.56) * multiplier));
          onSceneFieldChange(currentSceneIndex, "subtitleWidth", Math.round(newWidth));
        } else {
          // Corner handles resize font scale
          const cx = initialRect.left + initialRect.width / 2;
          const cy = initialRect.top + initialRect.height / 2;

          if (!containerRef.current) return;
          const rect = containerRef.current.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;

          const initialD = Math.sqrt(
            Math.pow(initialRect.width / 2, 2) + Math.pow(initialRect.height / 2, 2)
          );
          const currentD = Math.sqrt(Math.pow(mx - cx, 2) + Math.pow(my - cy, 2));

          const ratio = currentD / initialD;
          const newScale = Math.min(3.0, Math.max(0.5, initialVal4 * ratio));
          onSceneFieldChange(currentSceneIndex, "subtitleScale", Number(newScale.toFixed(2)));
        }
      }
    }
  };

  const handleDragEnd = () => {
    dragInfo.current = null;
    window.removeEventListener("mousemove", handleDragMove);
    window.removeEventListener("mouseup", handleDragEnd);
  };

  // Track active play promises to prevent AbortError
  const videoPlayPromiseRef = useRef<Promise<void> | null>(null);
  const audioPlayPromiseRef = useRef<Promise<void> | null>(null);

  // Safe play helper: waits for any pending play() before calling pause()
  const safePlay = (el: HTMLMediaElement, promiseRef: React.MutableRefObject<Promise<void> | null>) => {
    const p = el.play();
    if (p) {
      promiseRef.current = p;
      p.catch(() => { /* AbortError beklenen, yok say */ }).finally(() => {
        if (promiseRef.current === p) promiseRef.current = null;
      });
    }
  };

  const safePause = async (el: HTMLMediaElement, promiseRef: React.MutableRefObject<Promise<void> | null>) => {
    if (promiseRef.current) {
      try { await promiseRef.current; } catch { /* yok say */ }
      promiseRef.current = null;
    }
    el.pause();
  };

  // Check Web Speech API support
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      setSpeechSupported(true);
    }
  }, []);

  // Sync video play state with isPlaying state
  useEffect(() => {
    if (videoRef.current) {
      if (isPlaying) {
        safePlay(videoRef.current, videoPlayPromiseRef);
      } else {
        safePause(videoRef.current, videoPlayPromiseRef);
      }
    }
  }, [isPlaying, currentSceneIndex, useVideo]);

  // Calculate total duration
  useEffect(() => {
    const total = script.scenes.reduce((sum, s) => sum + (s.duration || 4), 0);
    setTotalDuration(total);
    setCurrentTime(0);
    setIsPlaying(false);
  }, [script]);

  // Clean up all audios on unmount
  useEffect(() => {
    return () => {
      if (voiceoverAudioRef.current) {
        safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
        voiceoverAudioRef.current = null;
      }
      if (videoRef.current) {
        safePause(videoRef.current, videoPlayPromiseRef);
      }
    };
  }, []);


  // Handle Scene Transitions & Timer
  useEffect(() => {
    if (isPlaying) {
      startSceneTimer();
    } else {
      stopSceneTimer();
    }

    return () => {
      stopSceneTimer();
    };
  }, [isPlaying, currentSceneIndex, script]);

  // Stop speech and real voiceover if we pause
  useEffect(() => {
    if (!isPlaying) {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
      if (voiceoverAudioRef.current) {
        safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
      }
    }
  }, [isPlaying]);

  const startSceneTimer = () => {
    stopSceneTimer();
    const duration = (currentScene?.duration || 4) * 1000;
    
    // Play voiceover if not muted
    if (!isMuted && currentScene) {
      if (currentScene.audioBase64) {
        // Real Vertex AI TTS voiceover playback
        if (voiceoverAudioRef.current) {
          safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
        }
        const audioUrl = `data:${currentScene.audioMimeType || "audio/wav"};base64,${currentScene.audioBase64}`;
        const audio = new Audio(audioUrl);
        audio.volume = 1.0;
        voiceoverAudioRef.current = audio;
        safePlay(audio, audioPlayPromiseRef);
      } else if (speechSupported) {
        // Fallback to Web Speech API synthesis
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(currentScene.narration);
        utterance.lang = "tr-TR";
        const voices = window.speechSynthesis.getVoices();
        const trVoice = voices.find(v => v.lang.startsWith("tr"));
        if (trVoice) {
          utterance.voice = trVoice;
        }
        utterance.rate = 1.05;
        currentUtteranceRef.current = utterance;
        window.speechSynthesis.speak(utterance);
      }
    }

    // Set countdown timer for next scene
    timerRef.current = setTimeout(() => {
      if (currentSceneIndex < script.scenes.length - 1) {
        onSceneChange(currentSceneIndex + 1);
        setCurrentTime(prev => prev + (currentScene?.duration || 4));
      } else {
        // Finished playing
        setIsPlaying(false);
        setCurrentTime(0);
        onSceneChange(0);
      }
    }, duration);
  };

  const stopSceneTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (voiceoverAudioRef.current) {
      safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
  };

  const handlePlayPause = () => {
    setIsPlaying(!isPlaying);
  };

  const handleRestart = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    onSceneChange(0);
    if (voiceoverAudioRef.current) {
      safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setTimeout(() => {
      setIsPlaying(true);
    }, 100);
  };

  const handleMuteToggle = () => {
    setIsMuted(!isMuted);
    if (isPlaying && !isMuted) {
      // About to mute
      if (speechSupported) window.speechSynthesis.cancel();
      if (voiceoverAudioRef.current) safePause(voiceoverAudioRef.current, audioPlayPromiseRef);
    } else if (isPlaying && isMuted) {
      // About to unmute, trigger speech
      startSceneTimer();
    }
  };

  if (!currentScene) {
    return (
      <div className="w-64 aspect-[9/16] bg-zinc-900 rounded-3xl flex items-center justify-center border border-zinc-800 text-zinc-500 text-xs">
        Sahne bulunamadı
      </div>
    );
  }

  const imageUrl = currentScene.imageUrl || getStockImageUrl(currentScene.searchQuery);
  const isHookScene = currentSceneIndex === 0 || currentScene.sceneNumber === 1;
  const captionPreset = getCaptionPresetById(currentScene.captionPresetId || (isHookScene ? "hook-bold" : "story-clean"));
  const displaySubtitle = normalizeSubtitleText(currentScene.subtitle, {
    isHook: isHookScene,
    preset: captionPreset,
  });
  const subtitleSizeClass = isHookScene
    ? "text-[17px] px-2.5 py-1.5"
    : "text-[14px] px-2 py-1";

  const getSubtitleClass = () => {
    switch (currentScene.subtitleStyle) {
      case "classic": return "font-extrabold bg-transparent border-transparent";
      case "neon": return "font-extrabold uppercase bg-black/20 border-cyan-300/40 shadow-[0_0_18px_rgba(103,232,249,0.65)]";
      case "box": return "font-bold bg-black/70 border-white/10 rounded-md";
      case "minimal": return "font-bold bg-transparent border-transparent";
      case "tiktok":
      default: return "font-extrabold uppercase italic bg-black/35 border-white/5 rounded";
    }
  };

  const getSubtitleAnimationClass = () => {
    switch (currentScene.subtitleAnimation) {
      case "capcut-zoom": return "animate-[subtitle-capcut-zoom_0.52s_cubic-bezier(.18,1.45,.36,1)_both]";
      case "canva-rise": return "animate-[subtitle-canva-rise_0.7s_cubic-bezier(.2,.9,.2,1)_both]";
      case "kinetic": return "animate-[subtitle-kinetic_0.78s_cubic-bezier(.2,1.2,.2,1)_both]";
      case "wipe": return "animate-[subtitle-wipe_0.72s_ease-out_both]";
      case "glitch": return "animate-[subtitle-glitch_0.58s_steps(2,end)_both]";
      case "stomp": return "animate-[subtitle-stomp_0.5s_cubic-bezier(.16,1.4,.3,1)_both]";
      case "slide-up": return "animate-[subtitle-slide-up_0.7s_ease-out_both]";
      case "typewriter": return "animate-[subtitle-typewriter_1.1s_steps(18,end)_both]";
      case "bounce": return "animate-[subtitle-bounce_0.8s_cubic-bezier(.2,1.3,.4,1)_both]";
      case "fade": return "animate-[subtitle-fade_0.7s_ease-out_both]";
      case "none": return "";
      case "pop":
      default: return "animate-[subtitle-pop_0.55s_cubic-bezier(.2,1.4,.4,1)_both]";
    }
  };

  const getTransitionClass = () => {
    switch (currentScene.transition) {
      case "fade": return "animate-[scene-fade_1s_ease-out_forwards]";
      case "zoom-in": return "animate-[scene-zoom-in_4s_ease-out_forwards]";
      case "zoom-out": return "animate-[scene-zoom-out_4s_ease-out_forwards]";
      case "slide-left": return "animate-[scene-slide-left_1s_ease-out_forwards]";
      case "slide-right": return "animate-[scene-slide-right_1s_ease-out_forwards]";
      case "pan-left": return "animate-[scene-pan-left_4s_ease-in-out_forwards]";
      case "pan-right": return "animate-[scene-pan-right_4s_ease-in-out_forwards]";
      case "tilt-in": return "animate-[scene-tilt-in_4s_ease-in-out_forwards]";
      case "pulse": return "animate-[scene-pulse_3s_ease-in-out_infinite]";
      case "blur-in": return "animate-[scene-blur-in_1.2s_ease-out_forwards]";
      case "flash-cut": return "animate-[scene-flash-cut_0.7s_ease-out_forwards]";
      default: return "";
    }
  };

  return (
    <div className="flex flex-col items-center gap-5">
      <style>{`
        @keyframes scene-pan-left {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.12)) translateX(4%); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.12)) translateX(-4%); }
        }
        @keyframes scene-pan-right {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.12)) translateX(-4%); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.12)) translateX(4%); }
        }
        @keyframes scene-tilt-in {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.1)) rotate(-2deg); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.02)) rotate(0deg); }
        }
        @keyframes scene-pulse {
          0%, 100% { transform: scale(calc(var(--scene-image-scale, 1) * 1.03)); }
          50% { transform: scale(calc(var(--scene-image-scale, 1) * 1.1)); }
        }
        @keyframes scene-blur-in {
          from { filter: blur(10px); transform: scale(calc(var(--scene-image-scale, 1) * 1.12)); }
          to { filter: blur(0); transform: scale(calc(var(--scene-image-scale, 1) * 1.03)); }
        }
        @keyframes scene-flash-cut {
          0% { filter: brightness(2.2) contrast(1.4); transform: scale(calc(var(--scene-image-scale, 1) * 1.18)); }
          100% { filter: brightness(1) contrast(1); transform: scale(calc(var(--scene-image-scale, 1) * 1.04)); }
        }
        @keyframes scene-fade {
          from { opacity: 0.15; transform: scale(calc(var(--scene-image-scale, 1) * 1.04)); }
          to { opacity: 1; transform: scale(calc(var(--scene-image-scale, 1) * 1.04)); }
        }
        @keyframes scene-zoom-in {
          from { transform: scale(var(--scene-image-scale, 1)); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.14)); }
        }
        @keyframes scene-zoom-out {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.16)); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.03)); }
        }
        @keyframes scene-slide-left {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.1)) translateX(12%); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.08)) translateX(0); }
        }
        @keyframes scene-slide-right {
          from { transform: scale(calc(var(--scene-image-scale, 1) * 1.1)) translateX(-12%); }
          to { transform: scale(calc(var(--scene-image-scale, 1) * 1.08)) translateX(0); }
        }
        @keyframes subtitle-pop {
          from { opacity: 0; transform: scale(0.72); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes subtitle-capcut-zoom {
          0% { opacity: 0; transform: scale(0.45) rotate(-1.5deg); filter: blur(4px); }
          72% { opacity: 1; transform: scale(1.12) rotate(0.8deg); filter: blur(0); }
          100% { opacity: 1; transform: scale(1) rotate(0); filter: blur(0); }
        }
        @keyframes subtitle-canva-rise {
          from { opacity: 0; transform: translateY(32px) scale(0.96); filter: blur(6px); }
          to { opacity: 1; transform: translateY(0) scale(1); filter: blur(0); }
        }
        @keyframes subtitle-kinetic {
          0% { opacity: 0; transform: translateX(-24px) skewX(-8deg) scale(0.95); }
          58% { opacity: 1; transform: translateX(6px) skewX(3deg) scale(1.04); }
          100% { opacity: 1; transform: translateX(0) skewX(0) scale(1); }
        }
        @keyframes subtitle-wipe {
          from { opacity: 1; clip-path: inset(0 100% 0 0); transform: translateY(4px); }
          to { opacity: 1; clip-path: inset(0 0 0 0); transform: translateY(0); }
        }
        @keyframes subtitle-glitch {
          0% { opacity: 0; transform: translate(0, 0); text-shadow: none; }
          20% { opacity: 1; transform: translate(-2px, 1px); text-shadow: 2px 0 #67e8f9, -2px 0 #fb7185; }
          42% { transform: translate(2px, -1px); text-shadow: -2px 0 #67e8f9, 2px 0 #fb7185; }
          68% { transform: translate(-1px, 0); text-shadow: 1px 0 #67e8f9, -1px 0 #fb7185; }
          100% { opacity: 1; transform: translate(0, 0); text-shadow: none; }
        }
        @keyframes subtitle-stomp {
          0% { opacity: 0; transform: scale(1.45) translateY(-16px); filter: blur(2px); }
          65% { opacity: 1; transform: scale(0.92) translateY(2px); filter: blur(0); }
          100% { opacity: 1; transform: scale(1) translateY(0); filter: blur(0); }
        }
        @keyframes subtitle-slide-up {
          from { opacity: 0; transform: translateY(22px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes subtitle-bounce {
          0% { opacity: 0; transform: translateY(18px) scale(0.85); }
          70% { opacity: 1; transform: translateY(-4px) scale(1.05); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes subtitle-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes subtitle-typewriter {
          from { opacity: 1; clip-path: inset(0 100% 0 0); }
          to { opacity: 1; clip-path: inset(0 0 0 0); }
        }
      `}</style>
      {/* 9:16 Video Canvas Card Wrapper */}
      <div className="relative w-64 aspect-[9/16]" ref={containerRef}>
        {/* 9:16 Video Canvas Card */}
        <div 
          onClick={() => {
            setSelectedLayer("image");
          }}
          className="w-full h-full bg-zinc-950 rounded-3xl relative overflow-hidden ring-4 ring-white/5 border border-zinc-800 shadow-2xl select-none"
        >
        
          {/* Floating Layer Switcher */}
          <div className="absolute top-14 left-4 z-30 flex gap-1 bg-black/80 p-0.5 rounded-lg border border-white/10 backdrop-blur-sm">
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedLayer(selectedLayer === "image" ? null : "image"); }}
              className={`text-[9px] font-bold px-2.5 py-1 rounded transition-all cursor-pointer ${
                selectedLayer === "image" 
                  ? "bg-cyan-500 text-black shadow-sm" 
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Resim/Video
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setSelectedLayer(selectedLayer === "text" ? null : "text"); }}
              className={`text-[9px] font-bold px-2.5 py-1 rounded transition-all cursor-pointer ${
                selectedLayer === "text" 
                  ? "bg-fuchsia-500 text-white shadow-sm" 
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Metin
            </button>
          </div>

          {/* Background Image/Video with animated zoom/fade */}
          <div className="absolute inset-0 z-0 overflow-hidden">
            {useVideo && currentScene.videoUrl ? (
              <video
                ref={videoRef}
                key={`${currentSceneIndex}-${currentScene.videoUrl}`}
                src={currentScene.videoUrl}
                autoPlay={isPlaying}
                muted
                loop
                playsInline
                draggable={false}
                className={`w-full h-full object-cover brightness-50 pointer-events-none ${getTransitionClass()}`}
              />
            ) : (
              <img 
                key={`${currentSceneIndex}-${currentScene.transition}-${imageUrl}`}
                src={imageUrl} 
                alt={currentScene.visualDescription || currentScene.searchQuery}
                draggable={false}
                className={`w-full h-full object-cover brightness-50 pointer-events-none ${getTransitionClass()}`}
                style={{
                  objectFit: imageScale < 1 ? "contain" : "cover",
                  objectPosition: `${50 + imagePositionX / 2}% ${50 + imagePositionY / 2}%`,
                  "--scene-image-scale": imageScale,
                } as React.CSSProperties}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/80 z-10 pointer-events-none" />
          </div>

          {/* Top Watermark / Status */}
          <div className="absolute top-4 left-4 right-4 z-20 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-1.5 bg-black/60 px-2 py-1 rounded-full border border-white/10">
              <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>
              <span className="text-[9px] font-mono font-bold text-white uppercase tracking-wider">
                {script.soundMood || "AI Short"}
              </span>
            </div>

            <div className="bg-black/60 px-2 py-1 rounded-full border border-white/10">
              <span className="text-[9px] font-mono text-zinc-300">
                {currentSceneIndex + 1} / {script.scenes.length}
              </span>
            </div>
          </div>

          {/* Main Content Area / Subtitle Overlay */}
          <p
            key={`${currentSceneIndex}-${currentScene.subtitle}-${currentScene.subtitleAnimation}-${currentScene.subtitleStyle}-${currentScene.subtitleColor}-${currentScene.subtitleFont}`}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedLayer("text");
            }}
            className={`${subtitleSizeClass} tracking-tight select-none leading-snug drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)] text-center whitespace-pre-line cursor-pointer ${getSubtitleClass()} ${getSubtitleAnimationClass()}`}
            style={{ 
              color: currentScene.subtitleColor || "#facc15",
              fontFamily: currentScene.subtitleFont ? `"${currentScene.subtitleFont}", sans-serif` : undefined,
              position: "absolute",
              left: `${currentScene.subtitleX !== undefined ? currentScene.subtitleX : 50}%`,
              top: `${currentScene.subtitleY !== undefined ? currentScene.subtitleY : 80}%`,
              transform: `translate(-50%, -50%) scale(${currentScene.subtitleScale !== undefined ? currentScene.subtitleScale : 1})`,
              width: `${currentScene.subtitleWidth !== undefined ? currentScene.subtitleWidth : 90}%`,
              zIndex: 30,
            }}
          >
            {displaySubtitle}
          </p>

          {/* Bottom Playback Bar */}
          <div className="absolute bottom-4 left-4 right-4 z-20 space-y-1.5">
            {/* Progress Indicator */}
            <div className="h-1 bg-white/20 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-cyan-400 to-fuchsia-500 transition-all duration-300"
                style={{ 
                  width: `${((currentSceneIndex / script.scenes.length) * 100) + (((currentSceneIndex + 1) / script.scenes.length) * 0)}%` 
                }}
              />
            </div>
            
            <div className="flex items-center justify-between text-[8px] font-mono text-zinc-400">
              <span>0:{(currentSceneIndex * 4).toString().padStart(2, "0")}</span>
              <span className="text-zinc-500">Sürekli Oynat</span>
              <span>0:{totalDuration.toString().padStart(2, "0")}</span>
            </div>
          </div>
        </div>

        {/* Paint-style Bounding Box with 8 Resize Handles — OUTSIDE overflow-hidden */}
        {selectedLayer && (
          (() => {
            const rect = selectedLayer === "image" ? getImageRect() : getSubtitleRect();
            const color = selectedLayer === "image" ? "#06b6d4" : "#d946ef";
            return (
              <div
                style={{
                  position: "absolute",
                  left: `${rect.left}px`,
                  top: `${rect.top}px`,
                  width: `${rect.width}px`,
                  height: `${rect.height}px`,
                  border: `1.5px dashed ${color}`,
                  zIndex: 50,
                  cursor: "move",
                  boxShadow: `0 0 8px ${color}33`,
                  pointerEvents: "auto",
                }}
                onMouseDown={(e) => handleDragStart(e, selectedLayer, "move")}
              >
                {/* 4 Corner handles */}
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ top: "-5px", left: "-5px", cursor: "nwse-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-nw")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ top: "-5px", right: "-5px", cursor: "nesw-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-ne")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ bottom: "-5px", left: "-5px", cursor: "nesw-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-sw")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ bottom: "-5px", right: "-5px", cursor: "nwse-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-se")}
                />
                
                {/* 4 Side handles */}
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ top: "-5px", left: "calc(50% - 5px)", cursor: "ns-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-n")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ bottom: "-5px", left: "calc(50% - 5px)", cursor: "ns-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-s")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ left: "-5px", top: "calc(50% - 5px)", cursor: "ew-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-w")}
                />
                <div
                  className="absolute w-2.5 h-2.5 bg-white border-2 border-zinc-800 rounded-sm shadow-md"
                  style={{ right: "-5px", top: "calc(50% - 5px)", cursor: "ew-resize", zIndex: 52 }}
                  onMouseDown={(e) => handleDragStart(e, selectedLayer, "resize-e")}
                />
              </div>
            );
          })()
        )}
      </div>

      {/* Playback & Audio Controls */}
      <div className="flex items-center justify-center gap-3">
        <button
          id="prev-scene-btn"
          onClick={() => onSceneChange(Math.max(0, currentSceneIndex - 1))}
          disabled={currentSceneIndex === 0}
          className="p-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 rounded-full disabled:opacity-30 transition-colors"
          title="Önceki Sahne"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <button
          id="play-pause-btn"
          onClick={handlePlayPause}
          className="p-3.5 bg-gradient-to-tr from-cyan-500 to-fuchsia-500 hover:opacity-90 text-white rounded-full shadow-lg shadow-cyan-500/10 transition-transform active:scale-95"
          title={isPlaying ? "Durdur" : "Oynat"}
        >
          {isPlaying ? <Pause className="w-5 h-5 fill-white" /> : <Play className="w-5 h-5 fill-white" />}
        </button>

        <button
          id="restart-video-btn"
          onClick={handleRestart}
          className="p-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 rounded-full transition-colors"
          title="Yeniden Başlat"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          id="mute-toggle-btn"
          onClick={handleMuteToggle}
          className={`p-2 border rounded-full transition-colors ${
            isMuted 
              ? "bg-red-950/40 border-red-900 text-red-400 hover:bg-red-950/60" 
              : "bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
          }`}
          title={isMuted ? "Sesi Aç" : "Sesi Kapat"}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          id="next-scene-btn"
          onClick={() => onSceneChange(Math.min(script.scenes.length - 1, currentSceneIndex + 1))}
          disabled={currentSceneIndex === script.scenes.length - 1}
          className="p-2 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 rounded-full disabled:opacity-30 transition-colors"
          title="Sonraki Sahne"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Voiceover Indicator Status */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-3 w-64 text-center">
        <div className="flex items-center justify-center gap-1.5 text-zinc-400 text-[10px] uppercase tracking-wider font-bold mb-1">
          <Languages className="w-3.5 h-3.5 text-cyan-400" />
          Yapay Zeka Seslendirme ve Altyazı
        </div>
        <p className="text-[11px] text-zinc-300 leading-snug line-clamp-2 italic">
          "{currentScene.narration}"
        </p>
        <div className="mt-2 flex flex-col gap-1 items-center justify-center text-[9px] text-zinc-500">
          <div className="flex items-center gap-1">
            <span>Ses Sentezi:</span>
            <span className="text-emerald-400 font-bold">
              {currentScene.audioBase64
                ? (currentScene.audioSource === "upload"
                  ? `Yüklenen Ses${currentScene.audioName ? ` (${currentScene.audioName})` : ""}`
                  : "Vertex AI TTS (Stüdyo Kalitesi)")
                : (speechSupported ? (isMuted ? "Sessiz" : "Aktif (Tarayıcı TTS)") : "Tarayıcı Desteklemiyor")}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}


