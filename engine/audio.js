class AudioEngine {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.rate = 1.0;
    this.speechSeq = 0;
    this.activeSource = null;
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

  chime(kind = 'tap') {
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
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    } catch (_) {}
  }

  async speak(text, { slow = false, apiKey = '' } = {}) {
    if (!text) return false;
    this.unlock();
    this.stop(true);
    const mySeq = this.speechSeq;
    const clean = text.replace(/\s+/g, '');
    const playRate = slow ? 0.75 : this.rate;

    // 1. Optional user-provided Gemini Native TTS (stored only in localStorage, never in repo)
    if (apiKey && apiKey.trim().length > 10) {
      try {
        const ok = await this._speakGemini(clean, apiKey.trim(), playRate, mySeq);
        if (ok) return true;
      } catch (err) {
        this.lastError = `Gemini TTS fallback: ${err.message}`;
      }
    }

    if (mySeq !== this.speechSeq) return false;

    // 2. Hardened browser ja-JP Web Speech API (works cleanly on Chrome/Safari PWA)
    return this._speakWebSpeech(clean, playRate, mySeq);
  }

  async _speakGemini(text, apiKey, playRate, mySeq) {
    const cacheKey = `${text}`;
    let pcmBuffer = this.cache.get(cacheKey);

    if (!pcmBuffer) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Read naturally in Japanese: ${text}` }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } } }
          }
        })
      });
      clearTimeout(timer);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const b64 = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64) throw new Error('No audio payload');

      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const samples = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(samples.length);
      for (let i = 0; i < samples.length; i++) float32[i] = samples[i] / 32768;

      if (!this.ctx) this.unlock();
      const audioBuf = this.ctx.createBuffer(1, float32.length, 24000);
      audioBuf.copyToChannel(float32, 0);
      if (this.cache.size >= 40) {
        const oldest = this.cache.keys().next().value;
        this.cache.delete(oldest);
      }
      this.cache.set(cacheKey, audioBuf);
      pcmBuffer = audioBuf;
    }

    if (mySeq !== this.speechSeq) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = pcmBuffer;
    src.playbackRate.value = playRate;
    src.connect(this.ctx.destination);
    this.activeSource = src;
    this.lastEngine = 'Gemini Native TTS';
    this.lastError = '';
    src.start(0);
    return true;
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
            this.lastEngine = 'No ja-JP voice installed (Chimes active)';
            this.lastError = 'Install Japanese TTS voice in phone settings or add optional Gemini API key.';
            return resolve(false);
          }
          const utt = new SpeechSynthesisUtterance(text);
          utt.lang = 'ja-JP';
          if (jpVoice) utt.voice = jpVoice;
          utt.rate = playRate;
          let settled = false;
          const finish = (ok) => {
            if (settled) return;
            settled = true;
            clearTimeout(watchdog);
            resolve(ok);
          };
          const watchdog = setTimeout(() => finish(true), 3500);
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
      }, 45);
    });
  }
}

export const audio = new AudioEngine();
