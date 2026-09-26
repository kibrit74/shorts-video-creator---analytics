import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import {
  formatSubtitleForAss,
  getCaptionPresetById,
  normalizeSubtitleText,
  type CaptionPresetId,
} from "./src/caption-presets";

const execPromise = promisify(exec);
const ffmpegPath = ffmpegInstaller.path.replace(/\\/g, "/");

// Run FFmpeg command safely and throw rich error logs with stderr on failure
async function runCommand(cmd: string): Promise<string> {
  try {
    const { stdout, stderr } = await execPromise(cmd);
    if (stderr && stderr.includes("Error")) {
      console.warn(`[FFmpeg Warning/Error]: ${stderr}`);
    }
    return stdout;
  } catch (error: any) {
    console.error(`[FFmpeg Execution Failed] Command: ${cmd}`);
    console.error(`[FFmpeg Error Details]: ${error.stderr || error.message}`);
    throw new Error(`FFmpeg kurgu hatası: ${error.stderr || error.message}`);
  }
}

export function buildSceneVideoFilter({
  hasVideo,
  transition,
  width,
  height,
  durationSeconds,
  imageScale,
  imagePositionX,
  imagePositionY,
}: {
  hasVideo: boolean;
  transition?: string;
  width: number;
  height: number;
  durationSeconds: number;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
}): string {
  const filters: string[] = [];
  const safeTransition = transition || "none";
  const durationFrames = Math.max(1, Math.round(durationSeconds * 30));
  const panFrameDenominator = Math.max(1, durationFrames - 1);
  const safeImageScale = Math.min(2, Math.max(0.5, imageScale || 1));
  const scaledWidth = Math.round(width * safeImageScale);
  const scaledHeight = Math.round(height * safeImageScale);
  const motionScaledWidth = Math.round(width * 1.5 * safeImageScale);
  const motionScaledHeight = Math.round(height * 1.5 * safeImageScale);
  const cropX = Number((0.5 + Math.min(100, Math.max(-100, imagePositionX || 0)) / 200).toFixed(3));
  const cropY = Number((0.5 + Math.min(100, Math.max(-100, imagePositionY || 0)) / 200).toFixed(3));
  const cropFilter = `crop=${width}:${height}:x='(iw-ow)*${cropX}':y='(ih-oh)*${cropY}'`;
  const padFilter = `pad=${width}:${height}:x='(ow-iw)*${cropX}':y='(oh-ih)*${cropY}':color=black`;

  if (hasVideo) {
    filters.push(`scale=${width}:${height}:force_original_aspect_ratio=increase`);
    filters.push(`crop=${width}:${height}`);

    if (safeTransition === "fade") {
      filters.push("fade=t=in:st=0:d=0.5");
    } else if (safeTransition === "blur-in") {
      filters.push("split[av][bv];[bv]boxblur=20:5[blurred];[av][blurred]overlay=enable='lte(t,0.8)':eval=frame");
    }
  } else {
    if (safeTransition === "zoom-in") {
      filters.push(`scale=${motionScaledWidth}:${motionScaledHeight}:force_original_aspect_ratio=increase`);
      // added fps=30 to avoid hangs on mismatched default 25fps zoompan frame output
      filters.push(`zoompan=z='min(zoom+0.0015,1.15)':d=${durationFrames}:s=${width}x${height}:fps=30:x='(iw-iw/zoom)*${cropX}':y='(ih-ih/zoom)*${cropY}'`);
    } else if (safeTransition === "zoom-out") {
      filters.push(`scale=${motionScaledWidth}:${motionScaledHeight}:force_original_aspect_ratio=increase`);
      filters.push(`zoompan=z='max(1.15-0.0015*on,1)':d=${durationFrames}:s=${width}x${height}:fps=30:x='(iw-iw/zoom)*${cropX}':y='(ih-ih/zoom)*${cropY}'`);
    } else if (safeTransition === "pan-left") {
      filters.push(`scale=${width * 1.5}:${height * 1.5}:force_original_aspect_ratio=increase`);
      filters.push(`zoompan=z=1.15:d=${durationFrames}:s=${width}x${height}:fps=30:x='(iw-iw/zoom)*(1-on/${panFrameDenominator})':y='(ih-ih/zoom)/2'`);
    } else if (safeTransition === "pan-right") {
      filters.push(`scale=${width * 1.5}:${height * 1.5}:force_original_aspect_ratio=increase`);
      filters.push(`zoompan=z=1.15:d=${durationFrames}:s=${width}x${height}:fps=30:x='(iw-iw/zoom)*(on/${panFrameDenominator})':y='(ih-ih/zoom)/2'`);
    } else {
      if (safeImageScale < 1) {
        filters.push(`scale=${scaledWidth}:${scaledHeight}:force_original_aspect_ratio=decrease`);
        filters.push(padFilter);
      } else {
        filters.push(`scale=${scaledWidth}:${scaledHeight}:force_original_aspect_ratio=increase`);
        filters.push(cropFilter);
      }
    }

    if (safeTransition === "fade") {
      filters.push("fade=t=in:st=0:d=0.5");
    } else if (safeTransition === "blur-in") {
      filters.push("split[ai][bi];[bi]boxblur=20:5[blurred];[ai][blurred]overlay=enable='lte(t,0.8)':eval=frame");
    }
  }

  filters.push("setsar=1");
  return filters.join(",");
}

export interface RenderScene {
  sceneNumber: number;
  duration: number;
  subtitle: string;
  subtitleStyle: string;
  subtitleColor: string;
  subtitleFont: string;
  subtitleAnimation: string;
  captionPresetId?: CaptionPresetId;
  narration: string;
  imageUrl?: string;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  searchQuery: string;
  audioBase64?: string;
  audioMimeType?: string;
  audioSource?: "tts" | "upload";
  audioName?: string;
  videoUrl?: string;
  mediaType?: "image" | "video";
  transition?: string;
  subtitleX?: number;
  subtitleY?: number;
  subtitleWidth?: number;
  subtitleScale?: number;
}

export interface RenderRequest {
  title: string;
  scenes: RenderScene[];
  resolution: "720p" | "1080p";
  subtitleStyle: "tiktok" | "classic" | "neon" | "box" | "minimal";
  subtitleFont: string;
  includeWatermark: boolean;
}

// Convert HEX color (#RRGGBB) to ASS color format (&H00BBGGRR)
function hexToAssColor(hex: string): string {
  let cleanHex = hex.replace("#", "").trim();
  if (cleanHex.length === 3) {
    cleanHex = cleanHex[0] + cleanHex[0] + cleanHex[1] + cleanHex[1] + cleanHex[2] + cleanHex[2];
  }
  if (cleanHex.length !== 6) {
    return "&H00FFFFFF"; // fallback white
  }
  const r = cleanHex.substring(0, 2);
  const g = cleanHex.substring(2, 4);
  const b = cleanHex.substring(4, 6);
  return `&H00${b}${g}${r}`;
}

// Download image or audio file from URL to local disk.
// Relative URLs (e.g. /renders/...) are resolved from the project root as local files.
async function downloadFile(url: string, destPath: string): Promise<void> {
  if (url.startsWith("data:")) {
    // Base64 Data URI — parse and write directly to disk
    const parts = url.split(",");
    const base64Data = parts.pop() || "";
    const buffer = Buffer.from(base64Data, "base64");
    await fs.promises.writeFile(destPath, buffer);
    return;
  }

  if (url.startsWith("/")) {
    // Relative URL — resolve as a local file path from project root
    const localPath = path.join(process.cwd(), url);
    if (!fs.existsSync(localPath)) {
      throw new Error(`Local file not found for relative URL: ${url} (resolved to ${localPath})`);
    }
    await fs.promises.copyFile(localPath, destPath);
    return;
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status} ${response.statusText}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  await fs.promises.writeFile(destPath, buffer);
}

export function getAudioFileExtension(mimeType?: string): string {
  const normalized = (mimeType || "").toLowerCase();
  if (normalized.includes("mpeg") || normalized.includes("mp3")) return ".mp3";
  if (normalized.includes("wav")) return ".wav";
  if (normalized.includes("mp4") || normalized.includes("m4a")) return ".m4a";
  if (normalized.includes("aac")) return ".aac";
  if (normalized.includes("ogg")) return ".ogg";
  if (normalized.includes("webm")) return ".webm";
  return ".wav";
}

// Format seconds into ASS timestamp (h:mm:ss.cc)
function formatToAssTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.round((seconds % 1) * 100);

  const pad = (num: number, size: number) => num.toString().padStart(size, "0");
  return `${h}:${pad(m, 2)}:${pad(s, 2)}.${pad(cs, 2)}`;
}

function getSubtitleAnimationAssTags(animation?: string): string {
  switch (animation) {
    case "capcut-zoom":
    case "pop":
      return "\\fscx70\\fscy70\\t(0,220,\\fscx112\\fscy112)\\t(220,420,\\fscx100\\fscy100)\\fad(60,80)";
    case "stomp":
      return "\\fscx135\\fscy135\\t(0,180,\\fscx92\\fscy92)\\t(180,330,\\fscx100\\fscy100)\\fad(40,80)";
    case "canva-rise":
    case "slide-up":
      return "\\fscx96\\fscy96\\t(0,380,\\fscx100\\fscy100)\\fad(160,80)";
    case "kinetic":
      return "\\fscx92\\fscy100\\t(0,280,\\fscx108\\fscy100)\\t(280,480,\\fscx100\\fscy100)\\fad(80,80)";
    case "glitch":
      return "\\bord5\\shad2\\t(0,180,\\bord2\\shad0)\\fad(40,80)";
    case "wipe":
    case "typewriter":
    case "fade":
      return "\\fad(220,100)";
    case "none":
    default:
      return "";
  }
}

// Generate the SubStation Alpha (.ass) subtitle file
export function generateAssFile(scenes: RenderScene[], defaultFont: string, defaultStyle: string): string {
  const playResX = 1080;
  const playResY = 1920;

  // We define styles for different templates
  // Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
  const styles = [
    // TikTok: Bold font, solid opaque black box behind text (BorderStyle = 3)
    `Style: tiktok,Anton,62,&H00FFFFFF,&H000000FF,&H00000000,&H99000000,-1,0,0,0,100,100,0,0,3,4,0,2,100,100,380,1`,
    // Neon: Outline + Shadow with glow color
    `Style: neon,Poppins,55,&H00FFFFFF,&H000000FF,&H00A855F7,&H00A855F7,-1,0,0,0,100,100,0,0,1,3,4,2,100,100,380,1`,
    // Classic: Thin outline, drop shadow, bottom aligned
    `Style: classic,Inter,50,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,2,2,2,100,100,380,1`,
    // Box: Semi-transparent dark background box
    `Style: box,Montserrat,52,&H00FFFFFF,&H000000FF,&H00000000,&H7F111111,-1,0,0,0,100,100,0,0,3,3,0,2,100,100,380,1`,
    // Minimal: Simple clean white text, no outline or shadow
    `Style: minimal,Inter,48,&H00E2E8F0,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,100,100,380,1`,
  ];

  let assContent = `[Script Info]
Title: ViralStream AI Subtitles
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${styles.join("\n")}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  let elapsed = 0;
  for (const scene of scenes) {
    const startStr = formatToAssTime(elapsed);
    elapsed += scene.duration;
    const endStr = formatToAssTime(elapsed);

    const styleName = scene.subtitleStyle || defaultStyle || "classic";
    const customFont = scene.subtitleFont || defaultFont || "Inter";
    const colorCode = hexToAssColor(scene.subtitleColor || "#ffffff");
    const animationTags = getSubtitleAnimationAssTags(scene.subtitleAnimation);
    const isHookScene = scene.sceneNumber === 1;
    const captionPreset = getCaptionPresetById(scene.captionPresetId || (isHookScene ? "hook-bold" : "story-clean"));

    // Create a dynamic sub-style overriding color/font/position/size inside the dialog line using ASS tags if needed
    // ASS override tags: {\fnFontName\c&HBBGGRR&\pos(x,y)\fs(size)}
    const fontTag = `\\fn${customFont}`;
    const colorTag = `\\c${colorCode}`;
    
    // Convert 0-100 percentages to actual 1080x1920 coordinates for ASS subtitles
    const subX = Math.round(playResX * (scene.subtitleX !== undefined ? scene.subtitleX : 50) / 100);
    const subY = Math.round(playResY * (scene.subtitleY !== undefined ? scene.subtitleY : 80) / 100);
    const posTag = `\\pos(${subX},${subY})`;

    let baseFontSize = 50;
    if (styleName === "tiktok") baseFontSize = 62;
    else if (styleName === "neon") baseFontSize = 55;
    else if (styleName === "box") baseFontSize = 52;
    else if (styleName === "minimal") baseFontSize = 48;

    const scaledSize = Math.round(baseFontSize * (scene.subtitleScale !== undefined ? scene.subtitleScale : 1));
    const fsTag = `\\fs${scaledSize}`;

    const overrideTags = `{\\r${styleName}${fontTag}${colorTag}${posTag}${fsTag}${animationTags}}`;

    const cleanSubtitle = formatSubtitleForAss(normalizeSubtitleText(scene.subtitle, {
      isHook: isHookScene,
      preset: captionPreset,
    }));

    assContent += `Dialogue: 0,${startStr},${endStr},${styleName},,0,0,0,,${overrideTags}${cleanSubtitle}\n`;
  }

  return assContent;
}



export async function renderVideo(
  req: RenderRequest,
  tempDir: string,
  outputFilePath: string,
  progressCallback: (stage: string, percent: number) => void
): Promise<void> {
  // Ensure temp dir exists
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const width = req.resolution === "1080p" ? 1080 : 720;
  const height = req.resolution === "1080p" ? 1920 : 1280;

  progressCallback("Kaynaklar indiriliyor ve hazırlanıyor...", 10);

  // 1. Download/Write media inputs for all scenes
  const scenePaths: {
    videoClipPath: string;
    imagePath?: string;
    videoPath?: string;
    audioPath: string;
    duration: number;
  }[] = [];

  for (let i = 0; i < req.scenes.length; i++) {
    const scene = req.scenes[i];
    const imagePath = path.join(tempDir, `scene_${scene.sceneNumber}_img.jpg`);
    const videoPath = path.join(tempDir, `scene_${scene.sceneNumber}_video.mp4`);
    const audioPath = path.join(tempDir, `scene_${scene.sceneNumber}_audio${scene.audioBase64 ? getAudioFileExtension(scene.audioMimeType) : ".wav"}`);
    const videoClipPath = path.join(tempDir, `scene_${scene.sceneNumber}_clip.mp4`);

    let hasVideo = false;
    const useVideo = scene.mediaType === "video" || (!scene.mediaType && scene.videoUrl);

    // Handle Video if exists
    if (useVideo && scene.videoUrl) {
      await downloadFile(scene.videoUrl, videoPath);
      hasVideo = true;
    }

    // Handle Image
    if (scene.imageUrl) {
      await downloadFile(scene.imageUrl, imagePath);
    } else if (!hasVideo) {
      throw new Error(`Sahne ${scene.sceneNumber} için görsel veya video URL'si eksik.`);
    }

    // Handle Audio (Voiceover)
    if (scene.audioBase64) {
      const base64Audio = scene.audioBase64.includes(",")
        ? scene.audioBase64.split(",").pop() || ""
        : scene.audioBase64;
      const audioBuffer = Buffer.from(base64Audio, "base64");
      await fs.promises.writeFile(audioPath, audioBuffer);
    } else {
      // Write a silent audio wave of scene duration if no audio is present
      const silentAudioCmd = `"${ffmpegPath}" -y -f lavfi -i anullsrc=r=44100:cl=mono -t ${scene.duration} -c:a pcm_s16le "${audioPath}"`;
      await runCommand(silentAudioCmd);
    }

    scenePaths.push({
      videoClipPath,
      imagePath: scene.imageUrl ? imagePath : undefined,
      videoPath: hasVideo ? videoPath : undefined,
      audioPath,
      duration: scene.duration,
    });
  }

  progressCallback("Görseller ve sesler birleştiriliyor...", 30);

  // 3. Render individual video clips for each scene
  // For each scene, combine the image (scaled to vertical object-cover) and audio into a clip
  for (let i = 0; i < scenePaths.length; i++) {
    const clip = scenePaths[i];
    const scene = req.scenes[i];

    const videoFilter = buildSceneVideoFilter({
      hasVideo: Boolean(clip.videoPath),
      transition: scene.transition,
      width,
      height,
      durationSeconds: clip.duration,
      imageScale: scene.imageScale,
      imagePositionX: scene.imagePositionX,
      imagePositionY: scene.imagePositionY,
    });

    // Generate individual scene clip
    let clipCmd = "";
    if (clip.videoPath) {
      // Force input video frames to 30fps (-r 30), loop, and force output to 30fps (-r 30) to avoid any rendering freeze or mismatch
      clipCmd = `"${ffmpegPath}" -y -stream_loop -1 -r 30 -i "${clip.videoPath}" -i "${clip.audioPath}" -map 0:v -map 1:a -c:v libx264 -t ${clip.duration} -r 30 -c:a aac -pix_fmt yuv420p -vf "${videoFilter}" "${clip.videoClipPath}"`;
    } else {
      // Force input image looping to generate 30fps frames (-r 30) and force output to 30fps (-r 30)
      clipCmd = `"${ffmpegPath}" -y -loop 1 -r 30 -i "${clip.imagePath}" -i "${clip.audioPath}" -c:v libx264 -t ${clip.duration} -r 30 -c:a aac -pix_fmt yuv420p -vf "${videoFilter}" "${clip.videoClipPath}"`;
    }
    
    await runCommand(clipCmd);
    
    const progressPercent = Math.round(30 + ((i + 1) / scenePaths.length) * 30);
    progressCallback(`Sahneler oluşturuluyor (${i + 1}/${scenePaths.length})...`, progressPercent);
  }

  progressCallback("Sahneler birbirine ekleniyor...", 70);

  // 4. Concat all clip files together
  // Write files list to a text file for FFmpeg concat demuxer
  const listFilePath = path.join(tempDir, "clips_list.txt");
  const listFileContent = scenePaths.map(p => `file '${p.videoClipPath.replace(/\\/g, "/")}'`).join("\n");
  await fs.promises.writeFile(listFilePath, listFileContent);

  const combinedTempPath = path.join(tempDir, "combined_temp.mp4");
  const concatCmd = `"${ffmpegPath}" -y -f concat -safe 0 -i "${listFilePath}" -c copy -r 30 "${combinedTempPath}"`;
  await runCommand(concatCmd);

  progressCallback("Altyazılar ve marka logosu videoya gömülüyor...", 80);

  // 5. Generate and Burn ASS Subtitles
  const assContent = generateAssFile(req.scenes, req.subtitleFont, req.subtitleStyle);
  const assFilePath = path.join(tempDir, "subtitles.ass");
  await fs.promises.writeFile(assFilePath, assContent, "utf-8");

  const subtitledTempPath = path.join(tempDir, "subtitled_temp.mp4");
  
  // Burn subtitles using the subtitles filter
  const escapedAssPath = assFilePath.replace(/\\/g, "/").replace(/:/g, "\\:");
  let videoFilters = `subtitles='${escapedAssPath}'`;

  // Draw Premium Watermark badge
  if (req.includeWatermark) {
    const badgeText = "ViralStream AI";
    const boxColor = "0x111111@0.6";
    const textColor = "white@0.9";
    const fontSize = req.resolution === "1080p" ? 22 : 16;
    const paddingY = req.resolution === "1080p" ? 80 : 50;

    videoFilters += `,drawtext=text='${badgeText}':fontcolor=${textColor}:fontsize=${fontSize}:x=(w-text_w)/2:y=${paddingY}:box=1:boxcolor=${boxColor}:boxborderw=12`;
  }

  const subtitleCmd = `"${ffmpegPath}" -y -i "${combinedTempPath}" -vf "${videoFilters}" -c:a copy -r 30 "${subtitledTempPath}"`;
  await runCommand(subtitleCmd);

  progressCallback("Video dosyası hazırlanıyor...", 90);

  await fs.promises.copyFile(subtitledTempPath, outputFilePath);

  progressCallback("Video başarıyla tamamlandı!", 100);
}
