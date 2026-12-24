"use client";

import type { AmbientSoundId } from "@/lib/activity";

/**
 * Zero-dependency Web Audio API procedural soundscape engine.
 * Synthesizes gentle rain, ocean surf, and warm brown noise in real time —
 * zero audio file downloads, zero copyright risk, click-free volume ramps.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private currentSound: AmbientSoundId = "silent";

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, kind: Exclude<AmbientSoundId, "silent">): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const durationSec = 4;
    const length = sampleRate * durationSec;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      if (kind === "brown" || kind === "ocean") {
        let lastOut = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 3.1;
        }
      } else {
        // Pink-ish soft rain noise (Voss-McCartney approximation)
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        let b3 = 0;
        let b4 = 0;
        let b5 = 0;
        let b6 = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
          b6 = white * 0.115926;
        }
      }
      // Subtle seamless crossfade at loop seam so zero click occurs
      const fadeSamples = Math.min(2400, Math.floor(length * 0.04));
      for (let i = 0; i < fadeSamples; i += 1) {
        const w = i / fadeSamples;
        const tailIdx = length - fadeSamples + i;
        data[i] = data[i] * w + data[tailIdx] * (1 - w);
      }
    }
    return buffer;
  }

  public start(sound: AmbientSoundId, volume: number): void {
    if (sound === "silent") {
      this.stop();
      return;
    }
    const clampedVol = Math.max(0, Math.min(1, volume));
    if (this.currentSound === sound && this.sourceNode && this.masterGain && this.ctx) {
      this.setVolume(clampedVol);
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, sound);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);

    if (sound === "rain") {
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1150, ctx.currentTime);
      filter.Q.setValueAtTime(0.65, ctx.currentTime);
      src.connect(filter);
      filter.connect(master);
    } else if (sound === "ocean") {
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, ctx.currentTime);
      filter.Q.setValueAtTime(0.8, ctx.currentTime);

      const waveGain = ctx.createGain();
      waveGain.gain.setValueAtTime(0.55, ctx.currentTime);

      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.11, ctx.currentTime); // Slow calming surf breath
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(0.32, ctx.currentTime);
      lfo.connect(lfoDepth);
      lfoDepth.connect(waveGain.gain);
      lfo.start();
      this.lfoOsc = lfo;

      src.connect(filter);
      filter.connect(waveGain);
      waveGain.connect(master);
    } else {
      // Warm brown library quiet
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(280, ctx.currentTime);
      src.connect(filter);
      filter.connect(master);
    }

    master.connect(ctx.destination);
    src.start();
    master.gain.exponentialRampToValueAtTime(Math.max(0.001, clampedVol * 0.45), ctx.currentTime + 0.55);

    this.sourceNode = src;
    this.masterGain = master;
    this.currentSound = sound;
  }

  public setVolume(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const clamped = Math.max(0.0001, Math.min(1, volume) * 0.45);
    this.masterGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.08);
  }

  public stop(): void {
    const src = this.sourceNode;
    const lfo = this.lfoOsc;
    const master = this.masterGain;
    const ctx = this.ctx;

    this.sourceNode = null;
    this.lfoOsc = null;
    this.masterGain = null;
    this.currentSound = "silent";

    if (ctx && master) {
      try {
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      } catch {
        // Ignore teardown issues
      }
    }
    setTimeout(() => {
      try {
        src?.stop();
        src?.disconnect();
      } catch {
        // Already stopped
      }
      try {
        lfo?.stop();
        lfo?.disconnect();
      } catch {
        // Already stopped
      }
      try {
        master?.disconnect();
      } catch {
        // Already disconnected
      }
    }, 240);
  }
}

export const ambientAudio = new AmbientAudioEngine();

/**
 * Synthesizes a soft liquid water-droplet plink + crystal harmonic when the study buddy rises in.
 * Zero external audio files, gently capped volume, safely ignored if autoplay is blocked.
 */
export function playWaterEnterSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;

    // Droplet pitch bend ("bloop")
    const drop = ctx.createOscillator();
    const dropGain = ctx.createGain();
    drop.type = "sine";
    drop.frequency.setValueAtTime(340, now);
    drop.frequency.exponentialRampToValueAtTime(790, now + 0.11);
    drop.frequency.exponentialRampToValueAtTime(610, now + 0.24);
    dropGain.gain.setValueAtTime(0.0001, now);
    dropGain.gain.exponentialRampToValueAtTime(0.065, now + 0.025);
    dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    drop.connect(dropGain);
    dropGain.connect(ctx.destination);
    drop.start(now);
    drop.stop(now + 0.32);

    // Subtle shimmer harmonic
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = "triangle";
    chime.frequency.setValueAtTime(1046.5, now + 0.06);
    chimeGain.gain.setValueAtTime(0.0001, now + 0.06);
    chimeGain.gain.exponentialRampToValueAtTime(0.022, now + 0.09);
    chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 0.06);
    chime.stop(now + 0.45);
    setTimeout(() => void ctx.close().catch(() => {}), 650);
  } catch {
    // Ignore autoplay-blocked audio cleanly
  }
}

/**
 * Soft descending water-melt chime when the study buddy dissolves gracefully away.
 */
export function playWaterExitSound(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(590, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
    setTimeout(() => void ctx.close().catch(() => {}), 550);
  } catch {
    // Ignore autoplay-blocked audio cleanly
  }
}
