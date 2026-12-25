// 原創免版權校園 Lo-fi BGM 合成器（純 Web Audio API，零外部音檔）
import {
  BGM_TRACK,
  BGM_CHORDS,
  BGM_MELODY,
  BGM_TOTAL_STEPS,
  midiToFreq,
  bgmMoodForDaylight,
  clampVolume,
} from '../logic/bgm.js';

const chordByStep = new Map(BGM_CHORDS.map((c) => [c.step, c]));
const melodyByStep = new Map(BGM_MELODY.map(([step, midi, dur]) => [step, { midi, dur }]));

/** 建立可隨時啟動／暫停並隨日夜調整音色的 Web Audio BGM 合成器 */
export function createBgmSynth({ volume = BGM_TRACK.defaultVolume } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx = null;
  let master = null;
  let filter = null;
  let delay = null;
  let delayGain = null;
  let noiseBuf = null;
  let timer = null;
  let running = false;
  let step = 0;
  let nextTime = 0;
  let currentVolume = clampVolume(volume);
  let mood = bgmMoodForDaylight(1);

  const stepSec = 60 / BGM_TRACK.bpm / 2; // 八分音符秒數

  function ensureContext() {
    if (ctx) return true;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = currentVolume;

      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mood.cutoff;
      filter.Q.value = 0.7;

      // 輕柔空間迴音（讓電鋼琴更溫潤）
      delay = ctx.createDelay(1.0);
      delay.delayTime.value = stepSec * 1.5;
      delayGain = ctx.createGain();
      delayGain.gain.value = 0.16;

      filter.connect(master);
      filter.connect(delay);
      delay.connect(delayGain);
      delayGain.connect(master);
      master.connect(ctx.destination);

      // 輕打擊刷子用短白噪音緩衝區
      const len = Math.floor(ctx.sampleRate * 0.06);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      return true;
    } catch {
      return false;
    }
  }

  /** 電鋼琴單音（正弦主波＋微失諧泛音三角波） */
  function playRhodes(freq, time, dur, gainPeak) {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);
    osc2.detune.setValueAtTime(3, time);

    const g2 = ctx.createGain();
    g2.gain.value = 0.14;

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.025);
    env.gain.exponentialRampToValueAtTime(gainPeak * 0.35, time + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(env);
    osc2.connect(g2);
    g2.connect(env);
    env.connect(filter);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  /** 溫潤低音貝斯 */
  function playBass(freq, time, dur) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.24, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(env);
    env.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  /** 柔和 Lo-fi 輕鼓與刷子 */
  function playKick(time) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.11);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.18, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(env);
    env.connect(master);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  function playBrush(time) {
    if (!noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4200;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.032, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    src.connect(hp);
    hp.connect(env);
    env.connect(master);
    src.start(time);
  }

  function scheduleStep(s, time) {
    const chord = chordByStep.get(s);
    if (chord) {
      playBass(midiToFreq(chord.bass), time, stepSec * 7.2);
      chord.notes.forEach((m, idx) => {
        playRhodes(midiToFreq(m), time + idx * 0.022, stepSec * 7.4, 0.075);
      });
    }
    const mel = melodyByStep.get(s);
    if (mel) {
      playRhodes(midiToFreq(mel.midi), time, stepSec * Math.max(1.5, mel.dur * 1.15), 0.125);
    }
    if (mood.drums) {
      const beatInBar = s % 8;
      if (beatInBar === 0 || beatInBar === 5) playKick(time);
      if (beatInBar === 2 || beatInBar === 6) playBrush(time);
    }
  }

  function tick() {
    if (!running || !ctx || ctx.state !== 'running') return;
    while (nextTime < ctx.currentTime + 0.2) {
      scheduleStep(step, nextTime);
      nextTime += stepSec;
      step = (step + 1) % BGM_TOTAL_STEPS;
    }
  }

  return {
    async start() {
      if (!ensureContext()) return false;
      if (ctx.state === 'suspended') {
        try { await ctx.resume(); } catch { return false; }
      }
      if (running) return true;
      running = true;
      nextTime = ctx.currentTime + 0.05;
      master.gain.setTargetAtTime(currentVolume, ctx.currentTime, 0.08);
      if (!timer) timer = setInterval(tick, 75);
      tick();
      return true;
    },
    pause() {
      running = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (ctx && master) {
        master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      }
    },
    setVolume(v) {
      currentVolume = clampVolume(v);
      if (ctx && master && running) {
        master.gain.setTargetAtTime(currentVolume, ctx.currentTime, 0.08);
      }
    },
    setDaylight(daylight) {
      mood = bgmMoodForDaylight(daylight);
      if (ctx && filter) {
        filter.frequency.setTargetAtTime(mood.cutoff, ctx.currentTime, 0.4);
      }
    },
  };
}
