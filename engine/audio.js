const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts'
];

function isRiffWav(bytes) {
  return bytes && bytes.length > 44 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 &&
    bytes[2] === 0x46 && bytes[3] === 0x46; // 'RIFF'
}

function buildWavDataUrl(pcmBytes, sampleRate = 24000) {
  const len = pcmBytes.length;
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + len, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, len, true);

  const combined = new Uint8Array(44 + len);
  combined.set(new Uint8Array(header), 0);
  combined.set(pcmBytes, 44);
  let bin = '';
  for (let i = 0; i < combined.length; i++) bin += String.fromCharCode(combined[i]);
  return 'data:audio/wav;base64,' + btoa(bin);
}

function pcm16ToAudioBuffer(ctx, pcmBytes, sampleRate = 24000) {
  const evenLen = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
  const slice = pcmBytes.buffer.slice(pcmBytes.byteOffset, pcmBytes.byteOffset + evenLen);
  const samples = new Int16Array(slice);
  const float32 = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) float32[i] = samples[i] / 32768;
  const audioBuf = ctx.createBuffer(1, float32.length, sampleRate);
  audioBuf.copyToChannel(float32, 0);
  return audioBuf;
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.hapticsEnabled = true;
    this.rate = 1.0;
    this.speechSeq = 0;
    this.activeSource = null;
    this.sharedEl = null;
    this.cache = new Map();
    this.lastEngine = 'ready';
    this.lastError = '';
    this.voices = [];
    this._initVoices();
  }

  _initVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      try {
        this.voices = window.speechSynthesis.getVoices() || [];
      } catch (_) {}
    };
    load();
    window.speechSynthesis.onvoiceschanged = load;
  }

  unlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch (_) {}
  }

  haptic(kind = 'tap') {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
      const patterns = {
        tap: 7,
        good: 11,
        join: [10, 22, 14],
        miss: [22, 28, 22],
        levelup: [12, 24, 12, 24, 22]
      };
      navigator.vibrate(patterns[kind] || 7);
    } catch (_) {}
  }

  chime(kind = 'tap') {
    this.haptic(kind);
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const notes = {
        tap:     [[523.25, 0.055, 0.07]],
        good:    [[523.25, 0.07, 0.11], [659.25, 0.11, 0.14]],
        join:    [[440, 0.06, 0.1], [587.33, 0.08, 0.12], [880, 0.14, 0.18]],
        miss:    [[220, 0.11, 0.15], [185, 0.12, 0.16]],
        levelup: [[523.25, 0.07, 0.1], [659.25, 0.07, 0.1], [783.99, 0.09, 0.13], [1046.5, 0.16, 0.2]]
      }[kind] || [[523.25, 0.05, 0.07]];

      let offset = 0;
      for (const [freq, dur, vol] of notes) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = kind === 'miss' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(vol, now + offset + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
        offset += dur * 0.72;
      }
    } catch (_) {}
  }

  stop(bumpSeq = true) {
    if (bumpSeq) this.speechSeq += 1;
    try {
      if (this.activeSource) {
        this.activeSource.stop();
        this.activeSource.disconnect();
        this.activeSource = null;
      }
    } catch (_) {}
    try {
      if (this.sharedEl) {
        this.sharedEl.pause();
        this.sharedEl.currentTime = 0;
      }
    } catch (_) {}
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  async speak(text, { slow = false, apiKey = '' } = {}) {
    if (!text) return false;
    this.unlock();
    this.stop(true);
    const mySeq = this.speechSeq;
    return this._speakAtSeq(text, { slow, apiKey }, mySeq);
  }

  async speakSequence(lines, { slow = false, apiKey = '', pauseMs = 360 } = {}) {
    const cleanLines = (lines || []).filter(Boolean);
    if (!cleanLines.length) return false;
    this.unlock();
    this.stop(true);
    const mySeq = this.speechSeq;

    for (let i = 0; i < cleanLines.length; i++) {
      if (mySeq !== this.speechSeq) return false;
      const ok = await this._speakAtSeq(cleanLines[i], { slow, apiKey }, mySeq);
      if (!ok || mySeq !== this.speechSeq) return ok;
      if (i < cleanLines.length - 1) {
        await new Promise(r => setTimeout(r, pauseMs));
      }
    }
    return true;
  }

  async _speakAtSeq(text, { slow = false, apiKey = '' }, mySeq) {
    const clean = text.replace(/\s+/g, '');
    const playRate = slow ? 0.75 : this.rate;

    if (apiKey && apiKey.trim().length > 10) {
      try {
        const ok = await this._speakGemini(clean, apiKey.trim(), playRate, mySeq);
        if (ok) return true;
      } catch (err) {
        this.lastError = `Gemini TTS fallback: ${err.message}`;
      }
    }

    if (mySeq !== this.speechSeq) return false;
    return this._speakWebSpeech(clean, playRate, mySeq);
  }

  async _fetchGeminiAudioPayload(text, apiKey) {
    let lastErr = new Error('No TTS model responded');
    for (const model of GEMINI_TTS_MODELS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        // Gemini 3.8 TTS expects the verbatim Japanese transcript only (no English prefix!)
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                languageCode: 'ja-JP',
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } }
              }
            }
          })
        });
        clearTimeout(timer);
        if (!resp.ok) {
          lastErr = new Error(`${model} HTTP ${resp.status}`);
          continue;
        }
        const json = await resp.json();
        const inline = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const b64 = inline?.data;
        if (!b64) {
          lastErr = new Error(`${model} empty audio payload`);
          continue;
        }
        return { b64, mimeType: inline?.mimeType || '', model };
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
    throw lastErr;
  }

  async _speakGemini(text, apiKey, playRate, mySeq) {
    const cacheKey = `${text}`;
    let entry = this.cache.get(cacheKey);

    if (!entry) {
      const { b64, mimeType, model } = await this._fetchGeminiAudioPayload(text, apiKey);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

      // Detect whether unary response already carries a complete 44-byte RIFF/WAV header
      // (default for Gemini 3.8 TTS) so we NEVER double-wrap WAV headers or pop on byte 0.
      const alreadyWav = isRiffWav(bytes) || /audio\/wav/i.test(mimeType);
      const wavUrl = alreadyWav ? `data:audio/wav;base64,${b64}` : buildWavDataUrl(bytes, 24000);

      if (!this.ctx) this.unlock();
      let audioBuf = null;
      if (this.ctx) {
        if (alreadyWav) {
          try {
            audioBuf = await this.ctx.decodeAudioData(bytes.buffer.slice(0));
          } catch (_) {
            audioBuf = pcm16ToAudioBuffer(this.ctx, bytes.subarray(44), 24000);
          }
        } else {
          audioBuf = pcm16ToAudioBuffer(this.ctx, bytes, 24000);
        }
      }

      if (this.cache.size >= 50) {
        const oldest = this.cache.keys().next().value;
        this.cache.delete(oldest);
      }
      entry = { audioBuf, wavUrl, model };
      this.cache.set(cacheKey, entry);
    }

    if (mySeq !== this.speechSeq) return false;

    if (entry.audioBuf && this.ctx) {
      return new Promise(resolve => {
        try {
          if (this.ctx.state === 'suspended') this.ctx.resume();
          const src = this.ctx.createBufferSource();
          src.buffer = entry.audioBuf;
          src.playbackRate.value = playRate;
          src.connect(this.ctx.destination);
          this.activeSource = src;
          this.lastEngine = `Gemini TTS (${entry.model})`;
          this.lastError = '';
          src.onended = () => {
            if (this.activeSource === src) this.activeSource = null;
            resolve(true);
          };
          src.start(0);
        } catch (_) {
          resolve(this._playWavFallback(entry.wavUrl, playRate, mySeq, entry.model));
        }
      });
    }

    return this._playWavFallback(entry.wavUrl, playRate, mySeq, entry.model);
  }

  _playWavFallback(wavUrl, playRate, mySeq, model = '3.8') {
    return new Promise(resolve => {
      if (mySeq !== this.speechSeq) return resolve(false);
      try {
        if (!this.sharedEl) {
          this.sharedEl = new Audio();
          this.sharedEl.playsInline = true;
        }
        this.sharedEl.src = wavUrl;
        this.sharedEl.playbackRate = playRate;
        this.sharedEl.onended = () => resolve(true);
        this.sharedEl.onerror = () => resolve(false);
        this.lastEngine = `Gemini TTS WAV (${model})`;
        this.lastError = '';
        this.sharedEl.play().catch(() => resolve(false));
      } catch (_) {
        resolve(false);
      }
    });
  }

  _speakWebSpeech(text, playRate, mySeq) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window)) {
        this.lastEngine = 'Chimes Only (No Speech API)';
        resolve(false);
        return;
      }
      setTimeout(() => {
        if (mySeq !== this.speechSeq) return resolve(false);
        try {
          const voices = window.speechSynthesis.getVoices() || this.voices || [];
          const jpVoice = voices.find(v => /^ja[-_]?JP/i.test(v.lang)) || voices.find(v => /^ja/i.test(v.lang));
          if (!jpVoice && voices.length > 0) {
            this.lastEngine = 'No ja-JP voice installed';
            this.lastError = 'Install Japanese TTS voice in phone settings or add optional Gemini API key.';
            return resolve(false);
          }
          const utt = new SpeechSynthesisUtterance(text);
          window.__tsugiActiveUtt = utt;
          utt.lang = 'ja-JP';
          if (jpVoice) utt.voice = jpVoice;
          utt.rate = playRate;
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            if (window.__tsugiActiveUtt === utt) window.__tsugiActiveUtt = null;
            resolve(ok);
          };
          const watchdogMs = Math.min(12000, Math.max(4200, Math.round((String(text || '').length * 260 + 2200) / Math.max(0.5, playRate || 1.0))));
          const watchdog = setTimeout(() => finish(true), watchdogMs);
          utt.onend = () => finish(true);
          utt.onerror = (e) => {
            this.lastError = e.error || 'Speech error';
            finish(false);
          };
          this.lastEngine = jpVoice ? `Device Voice (${jpVoice.name})` : 'Device Voice (ja-JP)';
          this.lastError = '';
          window.speechSynthesis.speak(utt);
        } catch (err) {
          this.lastError = err.message;
          resolve(false);
        }
      }, 55);
    });
  }
}

export const audio = new AudioEngine();
