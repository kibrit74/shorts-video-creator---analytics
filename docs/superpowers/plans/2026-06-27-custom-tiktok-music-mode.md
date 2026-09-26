# Custom TikTok Music Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a practical music mode where the user can add their own music file or direct music URL, preview it, and include it in exported videos.

**Architecture:** Keep the existing built-in royalty-free music list. Add a custom music source layer in `src/App.tsx`, pass the selected URL to preview, and pass optional base64 music data to server rendering. Server rendering writes custom base64 music to `bg_music` instead of downloading a URL.

**Tech Stack:** React, TypeScript, Express, FFmpeg, existing render API.

---

### Task 1: Inspect Current Music Flow

**Files:**
- Read: `src/App.tsx`
- Read: `src/components/VideoPlayer.tsx`
- Read: `src/components/ExportModal.tsx`
- Read: `server-render-utils.ts`

- [ ] Confirm current preview receives `selectedMusicUrl`.
- [ ] Confirm current server render receives `selectedMusicUrl`, `musicVolume`, and `isMusicEnabled`.
- [ ] Confirm server downloads remote music URL before FFmpeg mix.

### Task 2: Add Custom Music State and UI

**Files:**
- Modify: `src/App.tsx`

- [ ] Add state for `musicSourceMode`, `customMusicName`, `customMusicUrl`, `customMusicObjectUrl`, `customMusicBase64`, `customMusicMimeType`, and `tiktokSoundReference`.
- [ ] Add helper values `activeMusicUrl`, `activeMusicBase64`, `activeMusicMimeType`, and `activeMusicLabel`.
- [ ] Add UI under background music controls:
  - source selector: built-in library or custom music
  - custom music URL input
  - local MP3/WAV/M4A upload input
  - TikTok trend sound reference input
- [ ] Keep built-in music list unchanged.

### Task 3: Pass Custom Music to Preview and Export

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/ExportModal.tsx`

- [ ] Pass `activeMusicUrl` to `VideoPlayer`.
- [ ] Pass `activeMusicUrl`, `activeMusicBase64`, and `activeMusicMimeType` to `ExportModal`.
- [ ] Extend `ExportModalProps` with optional `selectedMusicBase64` and `selectedMusicMimeType`.
- [ ] Include these fields in the `/api/render-video` body.

### Task 4: Add Server Render Support for Base64 Music

**Files:**
- Modify: `server-render-utils.ts`

- [ ] Extend `RenderRequest` with optional `selectedMusicBase64` and `selectedMusicMimeType`.
- [ ] If base64 music exists, write it to `bg_music` with a safe extension.
- [ ] Otherwise keep the existing remote URL download behavior.
- [ ] Keep FFmpeg mixing command unchanged.

### Task 5: Verify

**Commands:**
- `node .\node_modules\typescript\bin\tsc --noEmit`
- `node .\node_modules\vite\bin\vite.js build`
- `node .\node_modules\esbuild\bin\esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`

- [ ] Restart port 8001.
- [ ] Confirm `http://localhost:8001` returns 200.
