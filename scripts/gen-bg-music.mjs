#!/usr/bin/env node
// Generates a royalty-free, procedurally synthesized ambient tech bed for the
// Salvo demo video (no external assets): warm minor-7/9 pad chords, soft bass,
// gentle arpeggio pluck and a quiet pulse. Outputs 44.1 kHz stereo 16-bit WAV.
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "demo-video", "public", "music.wav");
mkdirSync(dirname(OUT), { recursive: true });

const SR = 44100;
const DURATION = Number(process.argv[2] || 152); // seconds
const N = Math.floor(SR * DURATION);
const L = new Float32Array(N);
const R = new Float32Array(N);

const NOTE = (semi) => 440 * Math.pow(2, (semi - 9) / 12); // semi 0 = C4
const hz = (name) => {
  const map = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
  const m = name.match(/^([A-G]#?)(-?\d)$/);
  const semi = map[m[1]] + (Number(m[2]) + 1) * 12; // MIDI-ish offset from C-1
  return 440 * Math.pow(2, (semi - 69) / 12);
};

// Chord progression (each chord 8s): Am9 · Fmaj7 · Cmaj7 · G6 — warm, hopeful, calm.
const CHORDS = [
  ["A2", "E3", "B3", "C4", "E4", "G4"],
  ["F2", "C3", "G3", "A3", "C4", "E4"],
  ["C3", "G3", "B3", "D4", "E4", "G4"],
  ["G2", "D3", "A3", "B3", "D4", "E4"],
];
const CHORD_LEN = 8;

// Soft sine+triangle pad voice with slow attack/release.
function addPad(t0, dur, freq, gain, pan) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(dur * SR);
  const att = Math.min(len * 0.35, SR * 2.2);
  const rel = Math.min(len * 0.45, SR * 2.8);
  const det = 1.0 + 0.0015 * (pan === 0 ? -1 : 1);
  const w = 2 * Math.PI * freq * det / SR;
  const gl = gain * (1 - Math.max(0, pan) * 0.35);
  const gr = gain * (1 + Math.min(0, pan) * 0.35);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= N) continue;
    let env = 1;
    if (i < att) env = i / att;
    else if (i > len - rel) env = Math.max(0, (len - i) / rel);
    env = env * env * (3 - 2 * env); // smoothstep
    const ph = w * i;
    const s = Math.sin(ph) * 0.62 + Math.sin(ph * 2) * 0.09 + Math.sin(ph * 0.5) * 0.16;
    L[idx] += s * env * gl;
    R[idx] += s * env * gr;
  }
}

// Gentle pluck (arpeggio) — short sine with quick decay.
function addPluck(t0, freq, gain, pan) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(SR * 0.9);
  const w = 2 * Math.PI * freq / SR;
  const gl = gain * (1 - Math.max(0, pan) * 0.5);
  const gr = gain * (1 + Math.min(0, pan) * 0.5);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= N) continue;
    const t = i / SR;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 4.2);
    const ph = w * i;
    const s = Math.sin(ph) * 0.7 + Math.sin(ph * 2) * 0.18 * Math.exp(-t * 8);
    L[idx] += s * env * gl;
    R[idx] += s * env * gr;
  }
}

// Soft low pulse (heartbeat) every 2 beats at 72 BPM feel.
function addPulse(t0, gain) {
  const start = Math.floor(t0 * SR);
  const len = Math.floor(SR * 0.35);
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= N) continue;
    const t = i / SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 14);
    const s = Math.sin(2 * Math.PI * 58 * t) * 0.9 + Math.sin(2 * Math.PI * 116 * t) * 0.1;
    L[idx] += s * env * gain;
    R[idx] += s * env * gain;
  }
}

const loopLen = CHORD_LEN * CHORDS.length; // 32s
const totalLoops = Math.ceil(DURATION / loopLen);
for (let loop = 0; loop < totalLoops; loop++) {
  const loopStart = loop * loopLen;
  CHORDS.forEach((chord, ci) => {
    const t0 = loopStart + ci * CHORD_LEN;
    // Pad chord — long overlapping tails
    chord.forEach((note, ni) => {
      const f = hz(note);
      const gain = (ni === 0 ? 0.075 : 0.05) * (0.92 + 0.08 * Math.sin(loop * 1.3 + ni));
      addPad(t0 - 0.8, CHORD_LEN + 1.6, f, gain, ni % 2 === 0 ? -0.5 : 0.5);
    });
    // Bass root (octave below)
    addPad(t0, CHORD_LEN, hz(chord[0]) / 2, 0.09, 0);
    // Arpeggio: 8 eighth-notes over the chord, using upper chord tones
    const arp = [chord[2], chord[3], chord[4], chord[5], chord[4], chord[3], chord[5], chord[4]];
    for (let a = 0; a < 8; a++) {
      const at = t0 + a * (CHORD_LEN / 8);
      if (at > DURATION - 1) break;
      addPluck(at, hz(arp[a]) * 2, 0.028, a % 2 === 0 ? -0.6 : 0.6);
    }
  });
  // Soft pulse every 2.6s-ish (gentle momentum, not a drum track)
  for (let p = 0; p < loopLen / 2.6; p++) {
    const at = loopStart + p * 2.6;
    if (at > DURATION - 1) break;
    addPulse(at, 0.045);
  }
}

// Simple one-pole low-pass for warmth + master envelope (fade in/out) + soft limiter.
let lpL = 0;
let lpR = 0;
const alpha = 0.32;
const fadeIn = SR * 2.2;
const fadeOut = SR * 5;
let peak = 0;
for (let i = 0; i < N; i++) {
  lpL += alpha * (L[i] - lpL);
  lpR += alpha * (R[i] - lpR);
  let env = 1;
  if (i < fadeIn) env = i / fadeIn;
  if (i > N - fadeOut) env = Math.max(0, (N - i) / fadeOut);
  L[i] = Math.tanh(lpL * env * 2.2) * 0.5;
  R[i] = Math.tanh(lpR * env * 2.2) * 0.5;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.36 / (peak || 1);
const buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0);
buf.writeUInt32LE(36 + N * 4, 4);
buf.write("WAVE", 8);
buf.write("fmt ", 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write("data", 36);
buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * norm * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * norm * 32767))), 44 + i * 4 + 2);
}
writeFileSync(OUT, buf);
console.log("wrote", OUT, `${DURATION}s`, `${(buf.length / 1e6).toFixed(1)}MB`);
