// 79.2s (33 bars @ 100 BPM) minimalist studio soundtrack + tactile foley cues for v5 (Plan B ZH & EN)
import fs from "node:fs";
import path from "node:path";

const SAMPLE_RATE = 48000;
const BPM = 100;
const BEAT_SEC = 60 / BPM; // 0.6s
const BAR_SEC = BEAT_SEC * 4; // 2.4s
const TOTAL_BARS = 33;
const DURATION_SEC = TOTAL_BARS * BAR_SEC; // 79.2s exact
const TOTAL_SAMPLES = Math.ceil(DURATION_SEC * SAMPLE_RATE);

const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function addWarmNote(startSec, durSec, midi, amp, pan = 0, brightness = 0.28) {
  const freq = midiToFreq(midi);
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  const attackSec = 0.038;
  const releaseSec = Math.min(0.55, durSec * 0.42);

  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    let env = 1.0;
    if (t < attackSec) {
      env = Math.sin((t / attackSec) * (Math.PI / 2));
    } else {
      const decay = Math.exp(-(t - attackSec) * 0.75);
      const relStart = durSec - releaseSec;
      const rel = t > relStart ? Math.cos(((t - relStart) / releaseSec) * (Math.PI / 2)) : 1.0;
      env = decay * Math.max(0, rel);
    }
    const w = 2 * Math.PI * freq * t;
    const bellFade = Math.exp(-t * 4.0);
    const sig =
      Math.sin(w) * 0.78 +
      Math.sin(w * 2) * (0.14 * brightness + 0.08 * bellFade) +
      Math.sin(w * 3) * (0.04 * brightness * bellFade) +
      Math.sin(w * 0.5) * 0.05;
    const sample = sig * env * amp;
    left[idx] += sample * panL;
    right[idx] += sample * panR;
  }
}

function addPluck(startSec, midi, amp, pan = 0) {
  const freq = midiToFreq(midi);
  const durSec = 0.5;
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    const attack = t < 0.003 ? t / 0.003 : 1.0;
    const env = attack * Math.exp(-t * 10.0);
    const w = 2 * Math.PI * freq * t;
    const sig = Math.sin(w) * 0.86 + Math.sin(w * 2.002) * 0.14 * Math.exp(-t * 17);
    const sample = sig * env * amp;
    left[idx] += sample * panL;
    right[idx] += sample * panR;
  }
}

function addSoftPulse(startSec, amp) {
  const durSec = 0.2;
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    const env = (t < 0.005 ? t / 0.005 : 1) * Math.exp(-t * 19);
    const f = 54 + 60 * Math.exp(-t * 36);
    const sig = Math.sin(2 * Math.PI * f * t) * env * amp;
    left[idx] += sig;
    right[idx] += sig;
  }
}

function addMicroTick(startSec, amp, pan = 0) {
  const durSec = 0.04;
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  const panL = Math.cos(((pan + 1) * Math.PI) / 4);
  const panR = Math.sin(((pan + 1) * Math.PI) / 4);
  let seed = Math.floor(startSec * 10000) + 1337;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const env = Math.exp(-t * 120);
    const tone = Math.sin(2 * Math.PI * 1700 * t) * 0.42 + noise * 0.34;
    const sample = tone * env * amp;
    left[idx] += sample * panL;
    right[idx] += sample * panR;
  }
}

function addKeyClick(startSec, amp = 0.1) {
  const durSec = 0.028;
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let seed = Math.floor(startSec * 99991) + 42;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const t = i / SAMPLE_RATE;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    const env = Math.exp(-t * 195);
    const body =
      Math.sin(2 * Math.PI * 1020 * t) * 0.46 +
      Math.sin(2 * Math.PI * 2480 * t) * 0.24 +
      noise * 0.3;
    const s = body * env * amp;
    left[idx] += s;
    right[idx] += s;
  }
}

function addTransitionAir(centerSec, amp = 0.045) {
  const durSec = 0.48;
  const startSec = centerSec - 0.22;
  const startIdx = Math.floor(startSec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  let lp = 0;
  let seed = Math.floor(centerSec * 7777) + 99;
  for (let i = 0; i < len; i++) {
    const idx = startIdx + i;
    if (idx < 0 || idx >= TOTAL_SAMPLES) continue;
    const u = i / len;
    const env = Math.sin(u * Math.PI) ** 2;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const noise = (seed / 0xffffffff) * 2 - 1;
    lp = lp * 0.92 + noise * 0.08;
    const s = lp * env * amp;
    left[idx] += s;
    right[idx] += s;
  }
}

const CHORDS = [
  [48, 55, 59, 62, 64],
  [45, 52, 55, 59, 64],
  [41, 48, 52, 55, 60],
  [43, 50, 52, 57, 62],
];

const ARPS = [
  [64, 67, 71, 74, 71, 67, 64, 67],
  [64, 67, 71, 76, 71, 67, 64, 60],
  [60, 64, 67, 72, 67, 64, 60, 64],
  [62, 67, 69, 74, 71, 67, 64, 62],
];

for (let bar = 0; bar < TOTAL_BARS; bar++) {
  const barStart = bar * BAR_SEC;
  const chord = CHORDS[bar % 4];
  const arp = ARPS[bar % 4];

  const isIntro = bar < 2.5;
  const isOutro = bar >= 31;
  const isActive = bar >= 2.5 && bar < 31;
  const isDriving = bar >= 8 && bar < 29;

  const chordAmp = isIntro ? 0.05 : isOutro ? 0.055 : 0.045;
  chord.forEach((midi, nIdx) => {
    const strum = nIdx * 0.02;
    const pan = (nIdx - 2) * 0.22;
    addWarmNote(barStart + strum, BAR_SEC * 1.05, midi, chordAmp, pan, isDriving ? 0.35 : 0.24);
  });

  if (bar >= 1 && bar < 31) {
    const steps = isDriving ? [0, 1.5, 2.5, 3.5] : [0, 2, 3];
    steps.forEach((beatOffset, sIdx) => {
      const note = arp[(bar + sIdx * 2) % arp.length];
      addPluck(barStart + beatOffset * BEAT_SEC, note, isDriving ? 0.048 : 0.036, sIdx % 2 === 0 ? -0.35 : 0.35);
    });
  }

  if (isActive) {
    addSoftPulse(barStart, 0.13);
    addSoftPulse(barStart + BEAT_SEC * 2, 0.11);
    if (isDriving) addSoftPulse(barStart + BEAT_SEC * 3.5, 0.065);
    for (let b = 0; b < 4; b++) {
      if (b === 1 || b === 3) {
        addMicroTick(barStart + b * BEAT_SEC, 0.042, b === 1 ? -0.22 : 0.22);
      } else if (isDriving) {
        addMicroTick(barStart + (b + 0.5) * BEAT_SEC, 0.02, 0.14);
      }
    }
  }
}

addWarmNote(31 * BAR_SEC, 4.4, 72, 0.042, 0, 0.3);
addWarmNote(31 * BAR_SEC + 0.05, 4.3, 76, 0.034, 0.25, 0.28);

// Exact scene transition air swells (in seconds): 6.0, 19.2, 33.6, 51.6, 62.4, 74.4
for (const sec of [6.0, 19.2, 33.6, 51.6, 62.4, 74.4]) {
  addTransitionAir(sec, 0.046);
}

// Tactile UI clicks aligned to v5 actions
for (const t of [14.2, 15.7, 17.3, 22.9, 29.1, 33.8, 38.6, 43.0, 48.0, 53.2, 57.3, 57.5, 57.7, 57.9, 64.2]) {
  addKeyClick(t, 0.1);
}

function applyLightReverb(bufL, bufR) {
  const delays = [
    { d: Math.floor(0.031 * SAMPLE_RATE), g: 0.15 },
    { d: Math.floor(0.053 * SAMPLE_RATE), g: 0.11 },
    { d: Math.floor(0.089 * SAMPLE_RATE), g: 0.08 },
    { d: Math.floor(0.137 * SAMPLE_RATE), g: 0.05 },
  ];
  const outL = new Float32Array(bufL.length);
  const outR = new Float32Array(bufR.length);
  for (let i = 0; i < bufL.length; i++) {
    let l = bufL[i];
    let r = bufR[i];
    for (let k = 0; k < delays.length; k++) {
      const idx = i - delays[k].d;
      if (idx >= 0) {
        l += (k % 2 === 0 ? bufL[idx] : bufR[idx]) * delays[k].g;
        r += (k % 2 === 0 ? bufR[idx] : bufL[idx]) * delays[k].g;
      }
    }
    outL[i] = l;
    outR[i] = r;
  }
  return [outL, outR];
}

const [revL, revR] = applyLightReverb(left, right);

const fadeInSamples = Math.floor(0.35 * SAMPLE_RATE);
const fadeOutSamples = Math.floor(2.4 * SAMPLE_RATE);
let peak = 0;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  let gain = 1.0;
  if (i < fadeInSamples) gain = i / fadeInSamples;
  if (i > TOTAL_SAMPLES - fadeOutSamples) {
    gain = Math.max(0, (TOTAL_SAMPLES - i) / fadeOutSamples);
    gain = gain * gain;
  }
  revL[i] *= gain;
  revR[i] *= gain;
  peak = Math.max(peak, Math.abs(revL[i]), Math.abs(revR[i]));
}
const norm = peak > 0 ? 0.82 / peak : 1;

const numChannels = 2;
const bitsPerSample = 16;
const byteRate = SAMPLE_RATE * numChannels * (bitsPerSample / 8);
const blockAlign = numChannels * (bitsPerSample / 8);
const dataSize = TOTAL_SAMPLES * blockAlign;
const buffer = Buffer.alloc(44 + dataSize);

buffer.write("RIFF", 0);
buffer.writeUInt32LE(36 + dataSize, 4);
buffer.write("WAVE", 8);
buffer.write("fmt ", 12);
buffer.writeUInt32LE(16, 16);
buffer.writeUInt16LE(1, 20);
buffer.writeUInt16LE(numChannels, 22);
buffer.writeUInt32LE(SAMPLE_RATE, 24);
buffer.writeUInt32LE(byteRate, 28);
buffer.writeUInt16LE(blockAlign, 32);
buffer.writeUInt16LE(bitsPerSample, 34);
buffer.write("data", 36);
buffer.writeUInt32LE(dataSize, 40);

let offset = 44;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  const sL = Math.tanh(revL[i] * norm * 1.15);
  const sR = Math.tanh(revR[i] * norm * 1.15);
  buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sL * 32767))), offset);
  offset += 2;
  buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sR * 32767))), offset);
  offset += 2;
}

const outPath = path.resolve(process.cwd(), "public/assets/soundtrack.wav");
fs.writeFileSync(outPath, buffer);
console.log(`Generated v5 ${outPath} (${DURATION_SEC.toFixed(1)}s)`);
