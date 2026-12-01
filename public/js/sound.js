(function (root) {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.02);
      } catch (e) {}
    }

    setMuted(flag) {
      this.muted = Boolean(flag);
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    // 1. 카운트다운 비프음 (3, 2, 1)
    playCountdown(num) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(num === 1 ? 660 : 523.25, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.28, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 라운드 시작! 경쾌한 시작음
    playRoundStart() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [587.33, 880, 1174.66];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        gain.gain.setValueAtTime(0.001, now + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.24, now + i * 0.045 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.3);
      });
    }

    // 2. 편의점 바코드 스캔('삑!') 효과음 (정답 시)
    playBarcodeScan() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 리얼 POS 바코드 스캐너 삑!
      const beep = ctx.createOscillator();
      const beepGain = ctx.createGain();
      beep.type = 'sine';
      beep.frequency.setValueAtTime(2680, now);
      beepGain.gain.setValueAtTime(0.001, now);
      beepGain.gain.linearRampToValueAtTime(0.32, now + 0.006);
      beepGain.gain.setValueAtTime(0.32, now + 0.075);
      beepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);
      beep.connect(beepGain);
      beepGain.connect(ctx.destination);
      beep.start(now);
      beep.stop(now + 0.11);

      // 기분 좋은 성공 차임 화음
      [1046.5, 1318.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + 0.1 + idx * 0.05);
        g.gain.setValueAtTime(0.001, now + 0.1 + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.18, now + 0.12 + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34 + idx * 0.05);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + 0.1 + idx * 0.05);
        osc.stop(now + 0.36 + idx * 0.05);
      });
    }

    // 마스터 화면용 경쾌한 미니 스캔음 (학생 정답 도착)
    playScanSoft() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2200, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    // 3. 오답 버저음
    playWrong() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.linearRampToValueAtTime(135, now + 0.22);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    // 4. 상품 터치/확대 팝 사운드
    playPop() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.06);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    // 5. 편의점 자동문 입점 차임벨
    playDoorChime() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const melody = [
        { f: 783.99, t: 0.0, d: 0.14 },
        { f: 659.25, t: 0.11, d: 0.14 },
        { f: 523.25, t: 0.22, d: 0.26 }
      ];
      melody.forEach((n) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.001, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.14, now + n.t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      });
    }

    // 6. 라운드 종료 벨
    playRoundEnd() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [880, 698.46, 523.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.001, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.22, now + i * 0.11 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.27);
      });
    }

    // 내부 헬퍼: 스네어 노이즈 히트
    _triggerSnare(ctx, startTime, volume) {
      const bufferSize = Math.floor(ctx.sampleRate * 0.06);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, startTime);
      filter.Q.setValueAtTime(1.1, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.055);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(startTime);
    }

    // 내부 헬퍼: 심벌 크래시
    _triggerCrash(ctx, startTime, volume = 0.2) {
      const bufferSize = Math.floor(ctx.sampleRate * 0.9);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.38));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(4200, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.85);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(startTime);
    }

    // 내부 헬퍼: 브라스 느낌 노트
    _playBrassNote(ctx, freq, startTime, duration, volume = 0.14) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 1.003, startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, startTime);
      filter.frequency.exponentialRampToValueAtTime(3200, startTime + 0.06);
      filter.frequency.exponentialRampToValueAtTime(1500, startTime + duration);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + 0.025);
      gain.gain.setValueAtTime(volume * 0.85, startTime + Math.max(0.03, duration - 0.07));
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.02);
      osc2.stop(startTime + duration + 0.02);
    }

    // 7. 중간 순위 공개: 긴장감 넘치는 드럼롤 + 공개 짜잔!
    playMidResult() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const rollDuration = 1.45;
      const hits = 22;
      for (let i = 0; i < hits; i++) {
        const progress = i / hits;
        const t = now + progress * rollDuration;
        const vol = 0.05 + progress * 0.24;
        this._triggerSnare(ctx, t, vol);
      }

      const revealTime = now + rollDuration + 0.05;
      this._triggerCrash(ctx, revealTime, 0.22);
      [523.25, 659.25, 783.99, 1046.5].forEach((freq) => {
        this._playBrassNote(ctx, freq, revealTime, 0.75, 0.11);
      });
    }

    // 8. 최종 시상식 & 비교 결과: 긴장감 넘치는 드럼롤 + 화려한 팡파르 음악
    playFanfare() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 1.5초 크레센도 드럼롤
      const rollDuration = 1.5;
      const hits = 26;
      for (let i = 0; i < hits; i++) {
        const p = i / hits;
        const t = now + p * rollDuration;
        this._triggerSnare(ctx, t, 0.04 + p * 0.26);
      }

      // 팡파르 멜로디 (따다다 단! 따다 단~!)
      const start = now + rollDuration + 0.06;
      this._triggerCrash(ctx, start, 0.24);

      const melody = [
        { f: 523.25, t: 0.0, d: 0.14 },  // C5
        { f: 523.25, t: 0.15, d: 0.14 }, // C5
        { f: 523.25, t: 0.30, d: 0.14 }, // C5
        { f: 659.25, t: 0.46, d: 0.32 }, // E5
        { f: 783.99, t: 0.80, d: 0.18 }, // G5
        { f: 659.25, t: 1.00, d: 0.18 }, // E5
        { f: 1046.5, t: 1.20, d: 0.95 }  // C6!
      ];

      melody.forEach((n) => {
        this._playBrassNote(ctx, n.f, start + n.t, n.d, 0.15);
      });

      // 마지막 하모니 화음 + 심벌
      this._triggerCrash(ctx, start + 1.2, 0.26);
      [523.25, 659.25, 783.99].forEach((freq) => {
        this._playBrassNote(ctx, freq, start + 1.2, 0.95, 0.1);
      });
    }
  }

  root.ShelfSound = new SoundEngine();
})(typeof self !== 'undefined' ? self : this);
