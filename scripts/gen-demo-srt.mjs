#!/usr/bin/env node
// Builds docs/demo/salvo-demo.srt from docs/demo/raw/scenes.json + the VO wav
// files in demo-video/public/vo (timings match the Remotion composition:
// intro 3.4s, footage, outro 4.4s).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scenesPath = join(ROOT, "docs", "demo", "raw", "scenes.json");
const voDir = join(ROOT, "demo-video", "public", "vo");
const outPath = join(ROOT, "docs", "demo", "salvo-demo.srt");

const INTRO_S = 3.4;
const OUTRO_S = 4.4;
const scenes = JSON.parse(readFileSync(scenesPath, "utf8"));
const durMs = (wav) => {
  if (!existsSync(wav)) return 0;
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav]).toString().trim()) * 1000;
};

const fmt = (sec) => {
  const ms = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
};

const cues = [];
const introMs = durMs(join(voDir, "intro.wav"));
cues.push({ start: 0.0, end: (introMs || 3100) / 1000, text: "Salvo. The outbound researcher for solo founders." });

for (const sc of scenes.scenes) {
  const start = INTRO_S + sc.startMs / 1000 + 0.2;
  const end = start + Math.max(1500, sc.audioMs) / 1000;
  cues.push({ start, end, text: sc.narration });
}

const footageEnd = INTRO_S + scenes.durationMs / 1000;
const outroStart = footageEnd + 8 / 30;
const outroMs = durMs(join(voDir, "outro.wav"));
cues.push({ start: outroStart, end: outroStart + (outroMs || 3000) / 1000, text: "Salvo. Judgment over volume. Try it now." });

const body = cues
  .map((c, i) => {
    const lines = c.text
      .replace(/([.!?])\s+/g, "$1\n")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    return `${i + 1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${lines}\n`;
  })
  .join("\n");
writeFileSync(outPath, body);
console.log("wrote", outPath, `${cues.length} cues`);
