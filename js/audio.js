// Procedural Web Audio Horror Sound Engine + Switchable Loop BGM
const BGM_TRACKS = {
  the_dread: { url: './assets/audio/bgm_the_dread.mp3', gain: 1.1 },
  funeral_piano: { url: './assets/audio/bgm_funeral_piano.mp3', gain: 0.78 },
  off: { url: null, gain: 0 }
};

export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.monsterPanner = null;
    this.monsterGain = null;
    this.nvOsc = null;
    this.nvGain = null;
    this.bgmGain = null;
    this.bgmTrack = 'the_dread';
    this.bgmBaseGain = BGM_TRACKS.the_dread.gain;
    this.bgmSource = null;
    this._bgmBuffers = new Map();
    this._bgmRequestId = 0;
    this._bgmDuckTimeout = null;
    this._doorBuffers = { open: null, close: null };
    this._doorSfxLoading = false;

    this.volume = 0.85;
    this.started = false;
    this.paused = false;
    this.heartbeatAccum = 0;
    this.voiceAccum = 1.5;
    this.emfAccum = 0;
    this.breathAccum = 0;
    this.monsterStepAccum = 0;
    this.playerStepAccum = 0;

    this._menuBgm = new Audio('./assets/audio/bgm_funeral_piano.mp3');
    this._menuBgm.loop = true;
    this._menuBgm.preload = 'metadata';
    this._menuBgmWanted = true;
    this._updateMenuBgmVolume();
  }

  _updateMenuBgmVolume() {
    if (this._menuBgm) {
      this._menuBgm.volume = Math.max(0, Math.min(1, this.volume * 0.58));
    }
  }

  setMenuBgmActive(active) {
    this._menuBgmWanted = Boolean(active);
    if (!this._menuBgm) return;
    if (this._menuBgmWanted) {
      this._updateMenuBgmVolume();
      const p = this._menuBgm.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      this._menuBgm.pause();
    }
  }

  tryUnlockMenuBgm() {
    if (this._menuBgmWanted && this._menuBgm && this._menuBgm.paused) {
      this._updateMenuBgmVolume();
      const p = this._menuBgm.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  ensureStarted() {
    this.setMenuBgmActive(false);
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.2;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;

      this.compressor.connect(this.master);
      this.master.connect(this.ctx.destination);

      this.noiseBuffer = this._createNoiseBuffer(3.0);
      this._setupMonsterPanner();
      this._startAmbientDrone();
      this._setupNightVisionHum();

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmBaseGain;
      this.bgmGain.connect(this.master);
      this._playSelectedBgm();
      this._preloadDoorSfx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.paused = false;
    this.started = true;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.bgmBaseGain, this.ctx.currentTime, 0.12);
    }
    if (this.master) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setBgmTrack(trackId) {
    const key = trackId in BGM_TRACKS ? trackId : 'the_dread';
    this.bgmTrack = key;
    this.bgmBaseGain = BGM_TRACKS[key].gain;
    if (!this.ctx || !this.bgmGain) return;
    this.bgmGain.gain.setTargetAtTime(this.bgmBaseGain, this.ctx.currentTime, 0.12);
    this._playSelectedBgm();
  }

  async _playSelectedBgm() {
    if (!this.ctx || !this.bgmGain) return;
    const reqId = ++this._bgmRequestId;
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {}
      this.bgmSource = null;
    }

    const track = BGM_TRACKS[this.bgmTrack];
    if (!track || !track.url) return;

    try {
      let buf = this._bgmBuffers.get(this.bgmTrack);
      if (!buf) {
        const resp = await fetch(track.url);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const arr = await resp.arrayBuffer();
        buf = await this.ctx.decodeAudioData(arr);
        this._bgmBuffers.set(this.bgmTrack, buf);
      }
      if (reqId !== this._bgmRequestId || !this.ctx || !this.bgmGain) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start(0);
      this.bgmSource = src;
    } catch (err) {
      console.warn('背景音乐加载失败:', err);
    }
  }

  pause() {
    if (!this.ctx || !this.started) return;
    this.paused = true;
    const now = this.ctx.currentTime;
    if (this.nvGain) {
      this.nvGain.gain.setTargetAtTime(0, now, 0.02);
    }
    if (this.master) {
      this.master.gain.setTargetAtTime(0, now, 0.02);
    }
    this.heartbeatAccum = 0;
    this.emfAccum = 0;
    this.breathAccum = 0;
    this.monsterStepAccum = 0;
    this.playerStepAccum = 0;
    setTimeout(() => {
      if (this.paused && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend();
      }
    }, 50);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    this._updateMenuBgmVolume();
    if (!this.paused && this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  _createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Brownish-pink textured noise for organic wind/static
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 3.2 + white * 0.12;
    }
    return buf;
  }

  _setupMonsterPanner() {
    this.monsterPanner = this.ctx.createPanner();
    this.monsterPanner.panningModel = 'HRTF';
    this.monsterPanner.distanceModel = 'inverse';
    this.monsterPanner.refDistance = 2.2;
    this.monsterPanner.maxDistance = 28;
    this.monsterPanner.rolloffFactor = 1.45;

    this.monsterGain = this.ctx.createGain();
    this.monsterGain.gain.value = 0.9;
    this.monsterGain.connect(this.monsterPanner);
    this.monsterPanner.connect(this.compressor);
  }

  _startAmbientDrone() {
    const now = this.ctx.currentTime;
    // Sub-bass beating abyssal hum
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.value = 38.5;
    osc2.frequency.value = 40.2;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 110;

    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.08;

    osc1.connect(droneFilter);
    osc2.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.compressor);
    osc1.start(now);
    osc2.start(now);

    // Cold ventilation / wind howl loop
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 210;
    windFilter.Q.value = 3.2;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(windFilter.frequency);

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.10;

    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.compressor);
    wind.start(now);
    lfo.start(now);
  }

  _setupNightVisionHum() {
    this.nvOsc = this.ctx.createOscillator();
    this.nvOsc.type = 'sine';
    this.nvOsc.frequency.value = 1480;
    this.nvGain = this.ctx.createGain();
    this.nvGain.gain.value = 0.0;
    this.nvOsc.connect(this.nvGain);
    this.nvGain.connect(this.compressor);
    this.nvOsc.start();
  }

  setNightVisionActive(active) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    this.nvGain.gain.setTargetAtTime(active ? 0.018 : 0.0, now, 0.06);
    this.playClick(active ? 1100 : 750);
  }

  updateSpatial(listenerPos, forwardVec, upVec, monsterPos) {
    if (!this.started) return;
    const listener = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(listenerPos.x, t);
      listener.positionY.setValueAtTime(listenerPos.y, t);
      listener.positionZ.setValueAtTime(listenerPos.z, t);
      listener.forwardX.setValueAtTime(forwardVec.x, t);
      listener.forwardY.setValueAtTime(forwardVec.y, t);
      listener.forwardZ.setValueAtTime(forwardVec.z, t);
      listener.upX.setValueAtTime(upVec.x, t);
      listener.upY.setValueAtTime(upVec.y, t);
      listener.upZ.setValueAtTime(upVec.z, t);
    } else if (listener.setPosition) {
      listener.setPosition(listenerPos.x, listenerPos.y, listenerPos.z);
      listener.setOrientation(
        forwardVec.x, forwardVec.y, forwardVec.z,
        upVec.x, upVec.y, upVec.z
      );
    }

    if (monsterPos) {
      if (this.monsterPanner.positionX) {
        this.monsterPanner.positionX.setValueAtTime(monsterPos.x, t);
        this.monsterPanner.positionY.setValueAtTime(monsterPos.y + 1.2, t);
        this.monsterPanner.positionZ.setValueAtTime(monsterPos.z, t);
      } else if (this.monsterPanner.setPosition) {
        this.monsterPanner.setPosition(monsterPos.x, monsterPos.y + 1.2, monsterPos.z);
      }
    }
  }

  updateLoops(dt, { fearFactor, monsterDist, monsterState, voiceProfile, playerSpeed, isHiding, holdingBreath, sanity }) {
    if (!this.started) return;

    // 1. Dynamic Heartbeat
    const effectiveFear = Math.max(fearFactor, (100 - sanity) / 115);
    if (effectiveFear > 0.12) {
      const bpm = 58 + effectiveFear * 108;
      const interval = 60 / bpm;
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        this._playHeartbeat(0.08 + effectiveFear * 0.42);
      }
    } else {
      this.heartbeatAccum = 0;
    }

    // 2. EMF Geiger Static when monster < 14m
    if (monsterDist < 14) {
      const proximity = 1 - monsterDist / 14;
      const rate = 0.45 - proximity * 0.39; // clicks faster when close
      this.emfAccum += dt;
      if (this.emfAccum >= Math.max(0.04, rate)) {
        this.emfAccum = 0;
        if (Math.random() < 0.75) {
          this._playEmfTick(0.03 + proximity * 0.14);
        }
      }
    }

    // 3. Monster Spatialized Vocalization
    const voiceCooldown = monsterState === 'CHASE' ? 1.6 : monsterDist < 15 ? 3.2 : 6.0;
    this.voiceAccum -= dt;
    if (this.voiceAccum <= 0 && monsterDist < 26) {
      this.voiceAccum = voiceCooldown * (0.75 + Math.random() * 0.6);
      this.playMonsterVoice(voiceProfile, monsterState === 'CHASE');
    }

    // 4. Monster Spatialized Footsteps
    if (monsterState === 'PATROL' || monsterState === 'INVESTIGATE' || monsterState === 'CHASE' || monsterState === 'STALK' || monsterState === 'RETREAT') {
      const stepPeriod = monsterState === 'CHASE' ? 0.34 : monsterState === 'RETREAT' ? 0.45 : 0.72;
      this.monsterStepAccum += dt;
      if (this.monsterStepAccum >= stepPeriod) {
        this.monsterStepAccum = 0;
        this._playMonsterStep(monsterState === 'CHASE', voiceProfile === 'chitter');
      }
    }

    // 5. Player Footsteps
    if (!isHiding && playerSpeed > 0.6) {
      const pPeriod = playerSpeed > 4.2 ? 0.33 : playerSpeed < 2.2 ? 0.62 : 0.48;
      this.playerStepAccum += dt;
      if (this.playerStepAccum >= pPeriod) {
        this.playerStepAccum = 0;
        this._playPlayerStep(playerSpeed > 4.2);
      }
    }

    // 6. Hiding panicky breath if not holding breath and monster nearby
    if (isHiding && !holdingBreath && monsterDist < 11) {
      this.breathAccum += dt;
      if (this.breathAccum >= 1.15) {
        this.breathAccum = 0;
        this._playBreath(0.18);
      }
    }
  }

  _playHeartbeat(vol) {
    const now = this.ctx.currentTime;
    const hit = (offset, freq, gainAmt) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(gainAmt, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    };
    hit(0, 68, vol);
    hit(0.19, 54, vol * 0.72);
  }

  _playEmfTick(vol) {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 3200 + Math.random() * 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 1.5, 0.03);
  }

  _playPlayerStep(isSprint) {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isSprint ? 760 : 400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isSprint ? 0.25 : 0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 2.0, 0.1);
  }

  _playMonsterStep(isFast, isChitter) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isChitter ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(isChitter ? 240 + Math.random() * 180 : 75, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + (isChitter ? 0.06 : 0.18));
    g.gain.setValueAtTime(isFast ? 0.45 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isChitter ? 0.08 : 0.2));
    osc.connect(g);
    g.connect(this.monsterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  _playBreath(vol) {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.linearRampToValueAtTime(420, now + 0.45);
    bp.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random(), 0.6);
  }

  playMonsterVoice(profile = 'growl', aggressive = false) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const dur = aggressive ? 1.15 : 1.6;

    if (profile === 'scrape') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340 + Math.random() * 180, now);
      osc.frequency.linearRampToValueAtTime(190 + Math.random() * 90, now + dur);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 11;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(aggressive ? 0.34 : 0.18, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.monsterGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    } else if (profile === 'static') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 4.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(aggressive ? 0.38 : 0.22, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.monsterGain);
      src.start(now, Math.random(), 0.95);
    } else if (profile === 'chitter') {
      for (let i = 0; i < 6; i++) {
        const offset = i * 0.085;
        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 520 + Math.random() * 600;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.18, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
        osc.connect(g);
        g.connect(this.monsterGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.06);
      }
    } else {
      // Deep guttural growl
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(aggressive ? 88 : 58, now);
      osc.frequency.linearRampToValueAtTime(42, now + dur);

      const mod = this.ctx.createOscillator();
      mod.frequency.value = 22;
      const modGain = this.ctx.createGain();
      modGain.gain.value = 16;
      mod.connect(modGain);
      modGain.connect(osc.frequency);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = aggressive ? 460 : 250;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(aggressive ? 0.52 : 0.3, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.monsterGain);
      osc.start(now);
      mod.start(now);
      osc.stop(now + dur + 0.05);
      mod.stop(now + dur + 0.05);
    }
  }

  playClick(freq = 920) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playLightFlicker(vol = 0.045) {
    if (!this.started || this.paused) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200 + Math.random() * 1100;
    bp.Q.value = 3.5;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.compressor);
    src.start(now, Math.random() * 1.5, 0.055);

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118 + Math.random() * 16, now);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(vol * 0.3, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(og);
    og.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  async _preloadDoorSfx() {
    if (this._doorSfxLoading || !this.ctx) return;
    this._doorSfxLoading = true;
    const loadOne = async (url) => {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await this.ctx.decodeAudioData(await resp.arrayBuffer());
    };
    try {
      const [openBuf, closeBuf] = await Promise.all([
        loadOne('./assets/audio/sfx_door_open.wav?v=33'),
        loadOne('./assets/audio/sfx_door_close.wav?v=33')
      ]);
      this._doorBuffers.open = openBuf;
      this._doorBuffers.close = closeBuf;
    } catch (err) {
      console.warn('门开关音效加载失败，使用合成备选音:', err);
    } finally {
      this._doorSfxLoading = false;
    }
  }

  playDoorCreak(isOpening = true) {
    if (!this.started || this.paused) return;
    const now = this.ctx.currentTime;
    const sample = isOpening ? this._doorBuffers.open : (this._doorBuffers.close || this._doorBuffers.open);
    if (sample) {
      const src = this.ctx.createBufferSource();
      src.buffer = sample;
      src.playbackRate.value = (isOpening ? 0.96 : 0.90) + Math.random() * 0.12;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.58, now);
      src.connect(g);
      g.connect(this.compressor);
      src.start(now);
      return;
    }
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(295, now + 0.35);
    osc.frequency.linearRampToValueAtTime(125, now + 0.9);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 6.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playPickup(isFuse = true) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isFuse ? 320 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(isFuse ? 640 : 880, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playScareStinger(intensity = 0.7) {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    // Dissonant metallic screech + sub drop
    const freqs = [233, 311, 466, 987];
    freqs.forEach((f) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.9);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.12 * intensity, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 1.0);
    });

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.8);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.6 * intensity, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    sub.connect(subG);
    subG.connect(this.compressor);
    sub.start(now);
    sub.stop(now + 0.9);
  }

  playJumpscare() {
    if (!this.started) return;
    const now = this.ctx.currentTime;
    if (this.bgmGain && this.bgmBaseGain > 0) {
      this.bgmGain.gain.setTargetAtTime(Math.min(0.06, this.bgmBaseGain), now, 0.025);
      clearTimeout(this._bgmDuckTimeout);
      this._bgmDuckTimeout = setTimeout(() => {
        if (this.bgmGain && this.ctx && !this.paused) {
          this.bgmGain.gain.setTargetAtTime(this.bgmBaseGain, this.ctx.currentTime, 0.25);
        }
      }, 1700);
    }
    // Piercing layered shriek + white noise burst + heavy bass slam
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const gNoise = this.ctx.createGain();
    gNoise.gain.setValueAtTime(0.85, now);
    gNoise.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    src.connect(gNoise);
    gNoise.connect(this.compressor);
    src.start(now, 0, 1.4);

    [195, 277, 415, 780, 1240].forEach((f) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 1.18, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 1.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 1.35);
    });

    const slam = this.ctx.createOscillator();
    slam.type = 'sine';
    slam.frequency.setValueAtTime(110, now);
    slam.frequency.exponentialRampToValueAtTime(22, now + 0.9);
    const gSlam = this.ctx.createGain();
    gSlam.gain.setValueAtTime(0.95, now);
    gSlam.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    slam.connect(gSlam);
    gSlam.connect(this.compressor);
    slam.start(now);
    slam.stop(now + 1.05);
  }
}
