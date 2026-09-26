import type { VideoScene } from "./types";

export type CaptionPresetId = "hook-bold" | "story-clean" | "warning-news" | "neon-tech" | "soft-canva";

export interface CaptionPreset {
  id: CaptionPresetId;
  label: string;
  helper: string;
  subtitleStyle: "tiktok" | "classic" | "neon" | "box" | "minimal";
  subtitleFont: string;
  subtitleColor: string;
  subtitleAnimation: string;
  maxWordsPerLine: number;
  maxLines: 2;
  uppercase: "always" | "hook-only" | "never";
}

export const CAPTION_PRESETS: CaptionPreset[] = [
  {
    id: "hook-bold",
    label: "Hook Bold",
    helper: "İlk sahne için büyük, hızlı ve güçlü açılış altyazısı.",
    subtitleStyle: "tiktok",
    subtitleFont: "Archivo Black",
    subtitleColor: "#facc15",
    subtitleAnimation: "capcut-zoom",
    maxWordsPerLine: 4,
    maxLines: 2,
    uppercase: "always",
  },
  {
    id: "story-clean",
    label: "Story Clean",
    helper: "Anlatım videoları için temiz, okunaklı ve sakin altyazı.",
    subtitleStyle: "box",
    subtitleFont: "DM Sans",
    subtitleColor: "#ffffff",
    subtitleAnimation: "canva-rise",
    maxWordsPerLine: 4,
    maxLines: 2,
    uppercase: "never",
  },
  {
    id: "warning-news",
    label: "Warning / News",
    helper: "Hukuk, finans ve uyarı içerikleri için ciddi haber görünümü.",
    subtitleStyle: "classic",
    subtitleFont: "League Spartan",
    subtitleColor: "#ffffff",
    subtitleAnimation: "stomp",
    maxWordsPerLine: 4,
    maxLines: 2,
    uppercase: "hook-only",
  },
  {
    id: "neon-tech",
    label: "Neon Tech",
    helper: "Yapay zeka ve teknoloji videoları için parlak, enerjik stil.",
    subtitleStyle: "neon",
    subtitleFont: "Kanit",
    subtitleColor: "#67e8f9",
    subtitleAnimation: "glitch",
    maxWordsPerLine: 4,
    maxLines: 2,
    uppercase: "hook-only",
  },
  {
    id: "soft-canva",
    label: "Soft Canva",
    helper: "Modern, yumuşak ve sade sosyal medya altyazısı.",
    subtitleStyle: "minimal",
    subtitleFont: "Baloo 2",
    subtitleColor: "#f8fafc",
    subtitleAnimation: "wipe",
    maxWordsPerLine: 5,
    maxLines: 2,
    uppercase: "never",
  },
];

const DEFAULT_PRESET = CAPTION_PRESETS[1];

export const getCaptionPresetById = (id?: string): CaptionPreset => (
  CAPTION_PRESETS.find((preset) => preset.id === id) || DEFAULT_PRESET
);

const collapseWhitespace = (text: string): string => text.replace(/\s+/g, " ").trim();

const isMostlyUppercase = (text: string): boolean => {
  const letters = text.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || [];
  if (letters.length < 4) return false;
  const uppercaseLetters = letters.filter((letter) => letter === letter.toLocaleUpperCase("tr-TR"));
  return uppercaseLetters.length / letters.length > 0.8;
};

const toReadableSentence = (text: string): string => {
  const lower = text.toLocaleLowerCase("tr-TR");
  return lower.charAt(0).toLocaleUpperCase("tr-TR") + lower.slice(1);
};

const splitIntoLines = (text: string, maxWordsPerLine: number, maxLines: number): string => {
  const words = text.split(" ").filter(Boolean);
  const lines: string[] = [];

  for (let index = 0; index < words.length && lines.length < maxLines; index += maxWordsPerLine) {
    lines.push(words.slice(index, index + maxWordsPerLine).join(" "));
  }

  return lines.join("\n");
};

export const normalizeSubtitleText = (
  subtitle: string,
  options: {
    isHook?: boolean;
    preset?: CaptionPreset;
  } = {},
): string => {
  const preset = options.preset || (options.isHook ? getCaptionPresetById("hook-bold") : DEFAULT_PRESET);
  const isHook = Boolean(options.isHook);
  const clean = collapseWhitespace(subtitle.replace(/[“”]/g, "\"").replace(/[‘’]/g, "'"));

  if (!clean) return "";

  const shouldUppercase = preset.uppercase === "always" || (preset.uppercase === "hook-only" && isHook);
  const cased = shouldUppercase
    ? clean.toLocaleUpperCase("tr-TR")
    : (isMostlyUppercase(clean) ? toReadableSentence(clean) : clean);

  return splitIntoLines(cased, preset.maxWordsPerLine, preset.maxLines);
};

export const formatSubtitleForAss = (subtitle: string): string => (
  subtitle
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => collapseWhitespace(line))
    .filter(Boolean)
    .join("\n")
    .replace(/\\n/g, "\n")
    .replace(/\n/g, "\\N")
    .replace(/"/g, "'")
);

export const applyCaptionPresetToScene = <T extends Partial<VideoScene>>(
  scene: T,
  presetId: CaptionPresetId,
  options: { isHook?: boolean } = {},
): T => {
  const preset = getCaptionPresetById(presetId);

  return {
    ...scene,
    subtitle: normalizeSubtitleText(String(scene.subtitle || ""), {
      isHook: options.isHook,
      preset,
    }),
    subtitleStyle: preset.subtitleStyle,
    subtitleFont: preset.subtitleFont,
    subtitleColor: preset.subtitleColor,
    subtitleAnimation: preset.subtitleAnimation,
  };
};
