import * as THREE from 'three';
import { HorrorAudio } from './audio.js?v=43';
import { BUILTIN_ENTITY_PRESETS } from './proceduralModels.js?v=43';
import { HorrorModelStudio } from './modelImporter.js?v=43';
import { HorrorWorld, ONLINE_HORROR_MODELS } from './world.js?v=43';
import { HorrorEntity } from './entity.js?v=43';

class Ward404Game {
  constructor() {
    this.container = document.getElementById('game-container');
    this.audio = new HorrorAudio();

    this._initRenderer();
    this._initPlayer();

    this.world = new HorrorWorld(this.scene);
    this.studio = new HorrorModelStudio(null, null);
    this.monster = new HorrorEntity(this.scene, this.world, this.audio);

    this.settings = {
      theme: 'abyss',
      fogMult: 1.0,
      aggro: 1.0,
      batteryDrainMult: 1.0,
      bgm: 'the_dread',
      volume: 0.85,
      intenseJumpscare: true
    };
    this.world.applyTheme(this.settings.theme, this.settings.fogMult);

    this._applyStudioEntityToGame();

    // Game State
    this.phase = 'MENU'; // MENU | PLAYING | NOTE | PAUSED | JUMPSCARE | ENDED
    this.hasStartedOnce = false;
    this.elapsedRun = 0;
    this.fusesCollected = 0;
    this.fusesInstalled = 0;
    this.battery = 100;
    this.sanity = 100;
    this.stamina = 100;
    this.flashlightOn = false;
    this.nightVisionOn = false;
    this._emptyBatteryNotified = false;
    this.isCrouching = false;
    this.isHiding = false;
    this.currentLocker = null;
    this.holdingBreath = false;
    this.breathExhausted = false;
    this.breathMeter = 100;
    this.scareDirectorTimer = 18;
    this.jumpscareTimer = 0;
    this._prevFlashStrong = true;
    this._flashFlickerCooldown = 0;
    this._ceilingFlickerCooldown = 0;
    this._hudCache = {};
    this._lookDirTemp = new THREE.Vector3();
    this.envModelsReady = false;

    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 3.2;

    this._bindUI();
    this._bindInputs();
    this._initMenuHorrorEffects();
    this._initDustMotes();
    this._applyQualityMode(document.getElementById('ctrl-quality')?.value || 'balanced');
    this._resetRun(false);
    this.audio.setMenuBgmActive(true);
    this._loadHeavyAssetsAfterMenuImages();

    this.clock = new THREE.Clock();
    this._loop();
  }

  async _loadHeavyAssetsAfterMenuImages() {
    const mainMenu = document.getElementById('main-menu');
    const menuImgs = Array.from(document.querySelectorAll('#main-menu img'));
    const readyPromises = menuImgs.map(async (img) => {
      if (!img.complete) {
        await new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      }
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // ignore decode error on fallback
        }
      }
    });

    await Promise.race([
      Promise.all(readyPromises),
      new Promise((resolve) => setTimeout(resolve, 1400))
    ]);

    if (mainMenu) {
      mainMenu.classList.add('menu-images-ready');
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
    this._loadCuratedOnlineWardModels();
    this._loadTinkyWinkyMonster();
  }

  async _loadTinkyWinkyMonster() {
    document.getElementById('summary-entity-name').textContent = '正在加载 恐怖天线宝宝 (teletubbie_tinky_winky.glb)...';
    try {
      await this.studio.loadFromUrl('./assets/models/teletubbie_tinky_winky.glb');
      this.studio.updateConfig({
        name: '恐怖天线宝宝 (teletubbie_tinky_winky.glb)',
        role: 'monster',
        ai: 'stalker',
        voice: 'growl',
        material: 'original',
        scale: 1.05,
        rotDeg: 0,
        twitch: 0.7,
        hover: 0,
        eyes: false
      });
      this._applyStudioEntityToGame();
    } catch (err) {
      console.warn('加载 teletubbie_tinky_winky.glb 失败:', err);
      this._applyStudioEntityToGame();
    }
  }

  _initDustMotes() {
    const noiseChunk = `
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p, float fastMode) {
        if (fastMode > 0.5) return vnoise(p);
        float v = vnoise(p) * 0.65;
        p = p * 2.04 + vec2(17.1, 31.7);
        return v + vnoise(p) * 0.35;
      }
      float computeFlashScatter(vec3 worldPos, vec3 flashPos, vec3 flashDir, float flashStrength) {
        vec3 toFrag = worldPos - flashPos;
        float fDist = length(toFrag);
        vec3 fDir = toFrag / max(fDist, 0.001);
        float spotCos = dot(fDir, normalize(flashDir));
        float spotCone = smoothstep(0.73, 0.94, spotCos);
        float spotAtten = 1.0 / (1.0 + 0.042 * fDist * fDist);
        return flashStrength * spotCone * spotAtten;
      }
    `;

    this.fogSharedUniforms = {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3() },
      uCamPos: { value: new THREE.Vector3() },
      uFlashPos: { value: new THREE.Vector3() },
      uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
      uFlashStrength: { value: 0 },
      uNvActive: { value: 0 },
      uCloudMaxDist: { value: 14.5 },
      uFastFog: { value: 0.0 }
    };

    // 1. Low-lying creeping ground/corridor volumetric mist strata (tiered by quality mode)
    this.fogLayers = [];
    const layerDefs = [
      { y: 0.28, opacity: 0.22, offset: new THREE.Vector2(0.0, 0.0), scale: 0.24 },
      { y: 0.72, opacity: 0.13, offset: new THREE.Vector2(13.4, 7.2), scale: 0.30 }
    ];
    const layerGeo = new THREE.CircleGeometry(14.5, 28);
    layerGeo.rotateX(-Math.PI / 2);

    layerDefs.forEach((def) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: this.fogSharedUniforms.uTime,
          uPlayerPos: this.fogSharedUniforms.uPlayerPos,
          uCamPos: this.fogSharedUniforms.uCamPos,
          uFlashPos: this.fogSharedUniforms.uFlashPos,
          uFlashDir: this.fogSharedUniforms.uFlashDir,
          uFlashStrength: this.fogSharedUniforms.uFlashStrength,
          uNvActive: this.fogSharedUniforms.uNvActive,
          uFastFog: this.fogSharedUniforms.uFastFog,
          uLayerOpacity: { value: def.opacity },
          uLayerOffset: { value: def.offset },
          uNoiseScale: { value: def.scale }
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uPlayerPos;
          uniform vec3 uCamPos;
          uniform vec3 uFlashPos;
          uniform vec3 uFlashDir;
          uniform float uFlashStrength;
          uniform float uNvActive;
          uniform float uFastFog;
          uniform float uLayerOpacity;
          uniform vec2 uLayerOffset;
          uniform float uNoiseScale;
          varying vec3 vWorldPos;
          ${noiseChunk}
          void main() {
            vec2 wind = vec2(uTime * 0.11, -uTime * 0.075);
            float n1 = fbm(vWorldPos.xz * uNoiseScale + wind + uLayerOffset, uFastFog);
            float n2 = fbm(vWorldPos.xz * (uNoiseScale * 1.9) - wind * 0.6 + n1 * 1.1, uFastFog);
            float mist = smoothstep(0.28, 0.84, n1 * 0.58 + n2 * 0.42);

            float radial = smoothstep(14.0, 3.6, length(vWorldPos.xz - uPlayerPos.xz));
            vec3 viewVec = uCamPos - vWorldPos;
            float camDist = length(viewVec);
            float nearFade = smoothstep(0.55, 2.2, camDist);
            float viewAngle = smoothstep(0.05, 0.34, abs(viewVec.y / max(camDist, 0.001)));

            float flashScatter = computeFlashScatter(vWorldPos, uFlashPos, uFlashDir, uFlashStrength);
            vec3 baseCol = mix(vec3(0.14, 0.18, 0.21), vec3(0.13, 0.36, 0.21), uNvActive);
            vec3 flashCol = vec3(0.86, 0.78, 0.64);
            vec3 col = mix(baseCol, flashCol, clamp(flashScatter * 1.15, 0.0, 0.85));

            float alpha = mist * radial * nearFade * viewAngle * uLayerOpacity * (1.0 + flashScatter * 0.9);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.55));
          }
        `
      });
      const mesh = new THREE.Mesh(layerGeo, mat);
      mesh.position.y = def.y;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.fogLayers.push(mesh);
    });

    // 2. World-anchored 3D drifting volumetric fog wisps placed inside walkable corridors
    const cells = this.world.walkableCells || [];
    const cloudCount = Math.min(170, cells.length);
    if (cloudCount > 0) {
      const quadGeo = new THREE.PlaneGeometry(1, 1);
      const seeds = new Float32Array(cloudCount);
      const cloudMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: this.fogSharedUniforms.uTime,
          uFlashPos: this.fogSharedUniforms.uFlashPos,
          uFlashDir: this.fogSharedUniforms.uFlashDir,
          uFlashStrength: this.fogSharedUniforms.uFlashStrength,
          uNvActive: this.fogSharedUniforms.uNvActive,
          uCloudMaxDist: this.fogSharedUniforms.uCloudMaxDist,
          uFastFog: this.fogSharedUniforms.uFastFog
        },
        vertexShader: `
          attribute float aSeed;
          uniform float uCloudMaxDist;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying float vSeed;
          varying float vDist;
          void main() {
            vUv = uv;
            vSeed = aSeed;
            vec4 worldCenter = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float scale = length(instanceMatrix[0].xyz);
            vec4 mvCenter = viewMatrix * worldCenter;
            vDist = -mvCenter.z;

            if (vDist > uCloudMaxDist || vDist < 0.25) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }

            float visScale = scale * smoothstep(uCloudMaxDist, uCloudMaxDist * 0.72, vDist) * smoothstep(0.25, 1.5, vDist);
            mvCenter.xy += position.xy * visScale;

            vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vWorldPos = worldCenter.xyz + (camRight * position.x + camUp * position.y) * visScale;

            gl_Position = projectionMatrix * mvCenter;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uFlashPos;
          uniform vec3 uFlashDir;
          uniform float uFlashStrength;
          uniform float uNvActive;
          uniform float uCloudMaxDist;
          uniform float uFastFog;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying float vSeed;
          varying float vDist;
          ${noiseChunk}
          void main() {
            vec2 c = vUv - 0.5;
            float r2 = dot(c, c) * 4.0;
            float softMask = exp(-r2 * 2.85) * smoothstep(1.0, 0.16, r2);

            float smoke = fbm(vUv * 2.9 + vec2(uTime * 0.055 + vSeed * 3.7, -uTime * 0.042 + vSeed * 1.9), uFastFog);
            float wisp = smoothstep(0.22, 0.84, smoke);

            float distFade = smoothstep(0.95, 2.9, vDist) * smoothstep(uCloudMaxDist, uCloudMaxDist * 0.42, vDist);
            float flashScatter = computeFlashScatter(vWorldPos, uFlashPos, uFlashDir, uFlashStrength);

            vec3 baseCol = mix(vec3(0.16, 0.21, 0.24), vec3(0.14, 0.39, 0.23), uNvActive);
            vec3 flashCol = vec3(0.90, 0.82, 0.68);
            vec3 col = mix(baseCol, flashCol, clamp(flashScatter * 1.2, 0.0, 0.85));

            float alpha = softMask * wisp * distFade * 0.15 * (1.0 + flashScatter * 1.25);
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.45));
          }
        `
      });

      const dummy = new THREE.Object3D();
      this.fogClouds = new THREE.InstancedMesh(quadGeo, cloudMat, cloudCount);
      this.fogClouds.frustumCulled = false;
      this.fogClouds.renderOrder = 3;

      const stride = Math.max(1, Math.floor(cells.length / cloudCount));
      for (let i = 0; i < cloudCount; i++) {
        const cell = cells[(i * stride) % cells.length];
        dummy.position.set(
          cell.pos.x + (Math.random() - 0.5) * 1.8,
          0.75 + Math.random() * 1.65,
          cell.pos.z + (Math.random() - 0.5) * 1.8
        );
        dummy.scale.setScalar(3.4 + Math.random() * 2.0);
        dummy.updateMatrix();
        this.fogClouds.setMatrixAt(i, dummy.matrix);
        seeds[i] = Math.random() * 10.0;
      }
      quadGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
      this.fogClouds.instanceMatrix.needsUpdate = true;
      this.scene.add(this.fogClouds);
    }

    // 3. Volumetric Flashlight Tyndall Beam Cone
    const beamLen = 11.0;
    const beamGeo = new THREE.ConeGeometry(2.65, beamLen, 28, 1, true);
    beamGeo.translate(0, -beamLen / 2, 0);
    beamGeo.rotateX(Math.PI / 2); // Apex at origin, widening forward along -Z
    const beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: this.fogSharedUniforms.uTime,
        uFastFog: this.fogSharedUniforms.uFastFog,
        uBeamStrength: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vViewPos;
        varying vec3 vViewNormal;
        varying float vAlong;
        void main() {
          vAlong = clamp(-position.z / 11.0, 0.0, 1.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vViewPos = mv.xyz;
          vViewNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFastFog;
        uniform float uBeamStrength;
        varying vec3 vWorldPos;
        varying vec3 vViewPos;
        varying vec3 vViewNormal;
        varying float vAlong;
        ${noiseChunk}
        void main() {
          float fresnel = pow(abs(dot(normalize(vViewNormal), normalize(-vViewPos))), 2.25);
          float longFade = smoothstep(0.03, 0.18, vAlong) * pow(1.0 - vAlong, 1.65);
          float swirl = fbm(vWorldPos.xz * 0.55 + vec2(uTime * 0.16, -uTime * 0.11), uFastFog) * 0.65 + 0.45;
          float alpha = fresnel * longFade * swirl * uBeamStrength * 0.14;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(vec3(1.0, 0.91, 0.76), alpha);
        }
      `
    });
    this.volumetricBeam = new THREE.Mesh(beamGeo, beamMat);
    this.volumetricBeam.frustumCulled = false;
    this.volumetricBeam.renderOrder = 4;
    this.volumetricBeam.visible = false;
    this._beamRight = new THREE.Vector3();
    this._beamUp = new THREE.Vector3();
    this.scene.add(this.volumetricBeam);
  }

  async _loadCuratedOnlineWardModels() {
    const statusEl = document.getElementById('online-env-status');
    const hintEl = document.getElementById('start-loading-hint');
    try {
      const loaded = await this.world.loadOnlineEnvironmentModels((count, total, lastName) => {
        if (count >= total) {
          this.envModelsReady = true;
          if (hintEl) hintEl.classList.add('hidden');
        }
        if (statusEl) {
          statusEl.textContent = count >= total
            ? `✅ 全部 ${total} 个 3D 病区环境模型已就绪`
            : `正在载入 3D 恐怖环境模型：${count} / ${total}（最新：${lastName}）`;
        }
      });
      if (statusEl && loaded === 0) {
        statusEl.textContent = '环境模型暂不可用，已自动使用程序化医院道具';
      }
    } finally {
      this.envModelsReady = true;
      if (hintEl) hintEl.classList.add('hidden');
    }
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 45);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.container.appendChild(this.renderer.domElement);

    // High-power Flashlight Spotlight + close bounce spill attached to camera
    this.flashlight = new THREE.SpotLight(0xfff1d6, 85, 32, Math.PI / 4.4, 0.55, 1.0);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlightTarget = new THREE.Object3D();
    this.flashlightBounce = new THREE.PointLight(0xffead0, 5.5, 7.5, 1.2);
    this.scene.add(this.flashlight, this.flashlightTarget, this.flashlightBounce);
    this.flashlight.target = this.flashlightTarget;

    // Night-Vision camcorder illuminator (active when [V] is on)
    this.nvLight = new THREE.PointLight(0x6dff9e, 0, 32, 0.72);
    this.scene.add(this.nvLight);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initPlayer() {
    this.playerPos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.headBob = 0;
    this.camRoll = 0;
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);

      if (e.code === 'Tab') {
        e.preventDefault();
        if (this.phase === 'PLAYING') this.openPauseMenu();
        else if (this.phase === 'PAUSED') this.resumeGame();
        return;
      }

      if (this.phase === 'NOTE' && (e.code === 'KeyE' || e.code === 'Escape')) {
        this._closeNote();
        return;
      }

      if (this.phase !== 'PLAYING') return;

      if (e.code === 'Space') {
        e.preventDefault();
      } else if (e.code === 'KeyF') {
        if (!this.flashlightOn && this.battery <= 0.5) {
          this.audio.playClick(300);
          this._showSubtitle('电量已耗尽，请先寻找发绿光的备用电池！', 2.2);
          return;
        }
        this.flashlightOn = !this.flashlightOn;
        this.audio.playClick(this.flashlightOn ? 980 : 640);
      } else if (e.code === 'KeyV') {
        if (!this.nightVisionOn && this.battery <= 0.5) {
          this.audio.playClick(300);
          this._showSubtitle('电量已耗尽，无法开启夜视仪！', 2.2);
          return;
        }
        this.nightVisionOn = !this.nightVisionOn;
        document.getElementById('crt-overlay').classList.toggle('hidden', !this.nightVisionOn);
        this.world.setNightVisionVisual(this.nightVisionOn);
        this.renderer.toneMappingExposure = this.nightVisionOn ? 1.72 : 1.2;
        this.audio.setNightVisionActive(this.nightVisionOn);
      } else if (e.code === 'KeyC') {
        this.isCrouching = !this.isCrouching;
      } else if (e.code === 'KeyE') {
        this._handleInteract();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    this._hudCache = {};
    });

    document.addEventListener('mousemove', (e) => {
      if (this.phase !== 'PLAYING' || document.pointerLockElement !== this.renderer.domElement) return;
      const sens = 0.0021;
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-1.32, Math.min(1.32, this.pitch - e.movementY * sens));
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      if (!locked && this.phase === 'PLAYING') {
        this.openPauseMenu(false);
      }
    });

    this.renderer.domElement.addEventListener('click', () => {
      if (this.phase === 'PLAYING' && document.pointerLockElement !== this.renderer.domElement) {
        this._requestLockSafe();
      }
    });
  }

  _bindUI() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.add('active');
      });
    });

    // Start / Resume / Restart / Retry
    document.getElementById('start-game-btn').addEventListener('click', () => {
      if (!this.envModelsReady) {
        document.getElementById('start-loading-hint').classList.remove('hidden');
        return;
      }
      this.audio.ensureStarted();
      if (!this.hasStartedOnce) {
        this._resetRun(true);
      }
      this.resumeGame();
    });
    document.getElementById('resume-game-btn').addEventListener('click', () => {
      this.audio.ensureStarted();
      this.resumeGame();
    });
    document.getElementById('restart-game-btn').addEventListener('click', () => {
      this.audio.ensureStarted();
      this._resetRun(true);
      this.resumeGame();
    });
    document.getElementById('retry-btn').addEventListener('click', () => {
      this.audio.ensureStarted();
      document.getElementById('end-screen').classList.add('hidden');
      this._resetRun(true);
      this.resumeGame();
    });
    document.getElementById('back-menu-btn').addEventListener('click', () => {
      document.getElementById('end-screen').classList.add('hidden');
      this.phase = 'MENU';
      this._resetRun(false);
      this.openPauseMenu();
    });
    document.getElementById('close-note-btn').addEventListener('click', () => this._closeNote());

    // Atmosphere Tab
    document.getElementById('ctrl-aggro').addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      document.getElementById('val-aggro').textContent = pct;
      this.settings.aggro = pct / 100;
      this.monster.applyConfig({ ...this.studio.config, aggro: this.settings.aggro });
    });
    document.getElementById('ctrl-battery-drain').addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      document.getElementById('val-battery-drain').textContent = pct;
      this.settings.batteryDrainMult = pct / 100;
    });
    document.getElementById('ctrl-bgm').addEventListener('change', (e) => {
      this.settings.bgm = e.target.value;
      this.audio.setBgmTrack(this.settings.bgm);
    });
    document.getElementById('ctrl-volume').addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10);
      document.getElementById('val-volume').textContent = pct;
      this.settings.volume = pct / 100;
      this.audio.setVolume(this.settings.volume);
    });
    document.getElementById('ctrl-jumpscare-intensity').addEventListener('change', (e) => {
      this.settings.intenseJumpscare = e.target.checked;
    });
    document.getElementById('ctrl-quality').addEventListener('change', (e) => {
      this._applyQualityMode(e.target.value);
    });
  }

  _applyStudioEntityToGame() {
    const { wrapper, mixer } = this.studio.createConfiguredInstance();
    this.monster.setModelInstance(wrapper, mixer, {
      ...this.studio.config,
      aggro: this.settings.aggro
    });
    const aiLabels = {
      stalker: '窥视偷袭者',
      hunter: '听声巡猎者',
      crawler: '暗影爬行体',
      apparition: '穿墙幻象体'
    };
    document.getElementById('summary-entity-name').textContent = this.studio.config.name;
    document.getElementById('summary-ai-badge').textContent = `AI: ${aiLabels[this.studio.config.ai] || '自定义'}`;
  }

  _resetRun(markStarted) {
    this.hasStartedOnce = markStarted;
    this.elapsedRun = 0;
    this.fusesCollected = 0;
    this.fusesInstalled = 0;
    this.battery = 100;
    this.sanity = 100;
    this.stamina = 100;
    this.flashlightOn = false;
    this.nightVisionOn = false;
    this._emptyBatteryNotified = false;
    this.isCrouching = false;
    this.isHiding = false;
    this.currentLocker = null;
    this.holdingBreath = false;
    this.breathExhausted = false;
    this.breathMeter = 100;
    this.scareDirectorTimer = 16;

    this.playerPos.copy(this.world.playerStart);
    this.playerPos.y = 1.62;
    this.yaw = 0;
    this.pitch = 0;
    this.camRoll = 0;

    // Reset pickups & doors (sync visual hinge rotation with closed collision state)
    this.world.fuses.forEach((f) => { f.collected = false; f.mesh.visible = true; });
    this.world.batteries.forEach((b) => { b.collected = false; b.mesh.visible = true; });
    this.world.doors.forEach((d) => {
      d.isOpen = false;
      d.targetAngle = 0;
      d.currentAngle = 0;
      d.hinge.rotation.y = 0;
    });
    if (this.volumetricBeam) this.volumetricBeam.visible = false;
    this.flashlight.intensity = 0;
    this.flashlightBounce.intensity = 0;
    this.nvLight.intensity = 0;
    if (this.world.breakerPanel) {
      this.world.breakerPanel.activated = false;
      this.world.breakerPanel.led.material.color.setHex(0xff2233);
      this.world.breakerPanel.light.color.setHex(0xff2233);
    }
    if (this.world.exitDoor) {
      this.world.exitDoor.unlocked = false;
      this.world.exitLight.color.setHex(0xff1e2d);
    }

    this.monster.resetPosition();
    this.world.setNightVisionVisual(false);
    this.renderer.toneMappingExposure = 1.2;
    this.keys.clear();
    this._hudCache = {};
    document.getElementById('crt-overlay').classList.add('hidden');
    document.getElementById('hide-prompt').classList.add('hidden');
    document.getElementById('breath-warning').classList.add('hidden');
    document.getElementById('interact-prompt').classList.add('hidden');
    document.getElementById('subtitle-box').classList.add('hidden');
    document.getElementById('sanity-glitch').classList.add('hidden');
    document.getElementById('blood-vignette').style.opacity = '0.15';
    this._updateObjectiveUI();

    document.getElementById('resume-game-btn').classList.toggle('hidden', !markStarted);
    document.getElementById('restart-game-btn').classList.toggle('hidden', !markStarted);
    document.getElementById('start-game-btn').classList.toggle('hidden', markStarted);
    if (!markStarted) {
      this.phase = 'MENU';
    }
  }

  _requestLockSafe() {
    try {
      const p = this.renderer.domElement.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore if pointer lock is restricted by host frame
    }
  }

  resumeGame() {
    this.audio.setMenuBgmActive(false);
    this.audio.ensureStarted();
    this.phase = 'PLAYING';
    document.getElementById('main-menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this._requestLockSafe();
    if (this.elapsedRun < 1.0) {
      this._showSubtitle('四周陷入黑暗。按 [F] 打开手电或 [V] 开启夜视仪（注意电量消耗极快），找到 4 枚保险丝前往南侧主配电室！', 5.5);
    }
  }

  openPauseMenu() {
    if (this.phase === 'ENDED' || this.phase === 'JUMPSCARE') return;
    this.phase = 'PAUSED';
    this.audio.pause();
    this.audio.setMenuBgmActive(true);
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('main-menu').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('resume-game-btn').classList.toggle('hidden', !this.hasStartedOnce);
    document.getElementById('restart-game-btn').classList.toggle('hidden', !this.hasStartedOnce);
    document.getElementById('start-game-btn').classList.toggle('hidden', this.hasStartedOnce);
  }

  _initMenuHorrorEffects() {
    const unlockMenuAudio = () => {
      if (this.phase === 'MENU' || this.phase === 'PAUSED') {
        this.audio.tryUnlockMenuBgm();
      }
    };
    window.addEventListener('pointerdown', unlockMenuAudio);
    window.addEventListener('keydown', unlockMenuAudio);

    // Demo 6 interactive flashlight beam over pitch-black menu horror props
    const mainMenu = document.getElementById('main-menu');
    const spotEl = document.getElementById('menu-flashlight-spot');
    const maskEl = document.getElementById('menu-flashlight-mask');
    let pointerMoved = false;
    let mx = window.innerWidth * 0.5;
    let my = window.innerHeight * 0.5;
    const updateMask = () => {
      if (!pointerMoved) {
        if (spotEl) spotEl.style.background = 'none';
        if (maskEl) maskEl.style.background = 'rgba(1, 1, 3, 1)';
        return;
      }
      if (spotEl) {
        spotEl.style.background = `radial-gradient(circle 310px at ${mx}px ${my}px, rgba(235, 228, 220, 0.34) 0%, rgba(210, 175, 165, 0.18) 38%, rgba(130, 14, 22, 0.08) 66%, transparent 92%)`;
      }
      if (maskEl) {
        maskEl.style.background = `radial-gradient(circle 330px at ${mx}px ${my}px, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 40%, rgba(18, 3, 6, 0.45) 68%, rgba(1, 1, 3, 1) 95%)`;
      }
    };
    window.addEventListener('mousemove', (e) => {
      if (this.phase !== 'MENU' && this.phase !== 'PAUSED') return;
      pointerMoved = true;
      mx = e.clientX;
      my = e.clientY;
      updateMask();
    });
    updateMask();

    // Subliminal ghost-face flash while on main menu
    const scareOverlay = document.getElementById('menu-scare-flash');
    const menuShell = document.getElementById('menu-shell');
    const triggerMenuFlash = (durationMs = 110) => {
      if (!scareOverlay || !menuShell) return;
      if (mainMenu && !mainMenu.classList.contains('menu-images-ready')) return;
      if (this.phase !== 'MENU' && this.phase !== 'PAUSED') return;
      scareOverlay.classList.add('flash-on');
      menuShell.classList.add('screen-shake');
      setTimeout(() => {
        scareOverlay.classList.remove('flash-on');
        menuShell.classList.remove('screen-shake');
      }, durationMs);
    };
    document.getElementById('start-game-btn')?.addEventListener('mouseenter', () => {
      if (Math.random() < 0.4) triggerMenuFlash(95);
    });
    setInterval(() => {
      if ((this.phase === 'MENU' || this.phase === 'PAUSED') && !document.hidden) {
        triggerMenuFlash(105);
      }
    }, 6800);

    // Animated blood droplets along top edge of main menu
    const canvas = document.getElementById('menu-drip-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const resizeDrips = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', resizeDrips);
    resizeDrips();

    const drips = Array.from({ length: 16 }, () => ({
      x: Math.random() * window.innerWidth,
      y: -Math.random() * 140,
      speed: 14 + Math.random() * 24,
      maxLen: 75 + Math.random() * 180,
      width: 2 + Math.random() * 3.6,
      pause: Math.random() * 2.8
    }));
    let lastT = performance.now();
    const tickDrips = (now) => {
      requestAnimationFrame(tickDrips);
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (this.phase !== 'MENU' && this.phase !== 'PAUSED') return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const d of drips) {
        if (d.pause > 0) { d.pause -= dt; continue; }
        d.y += d.speed * dt;
        if (d.y > d.maxLen + 260) {
          d.x = Math.random() * canvas.width;
          d.y = -20;
          d.maxLen = 75 + Math.random() * 180;
          d.pause = 0.6 + Math.random() * 2.2;
          continue;
        }
        const topY = Math.max(0, d.y - d.maxLen);
        const alpha = Math.max(0, 1 - Math.max(0, d.y - d.maxLen) / 220) * 0.78;
        const grad = ctx.createLinearGradient(d.x, topY, d.x, d.y);
        grad.addColorStop(0, 'rgba(75, 4, 10, 0)');
        grad.addColorStop(0.55, `rgba(135, 8, 18, ${alpha})`);
        grad.addColorStop(1, `rgba(185, 14, 24, ${alpha})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = d.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, topY);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();

        ctx.fillStyle = `rgba(195, 18, 28, ${alpha})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.width * 0.82, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    requestAnimationFrame(tickDrips);
  }

  _showSubtitle(text, seconds = 3.5) {
    const box = document.getElementById('subtitle-box');
    box.textContent = text;
    box.classList.remove('hidden');
    clearTimeout(this._subTimeout);
    this._subTimeout = setTimeout(() => box.classList.add('hidden'), seconds * 1000);
  }

  _updateObjectiveUI() {
    const obj = document.getElementById('objective-text');
    if (this.fusesInstalled >= 4) {
      obj.textContent = '总闸已重启！全速前往最北侧的逃生电梯闸门撤离！';
    } else if (this.fusesCollected >= 4) {
      obj.textContent = '已集齐 4 枚保险丝！前往南区「主配电室」恢复供电！';
    } else {
      obj.textContent = `寻找 4 枚备用保险丝 (${this.fusesCollected} / 4) 并插入南区主配电箱`;
    }
  }

  _applyQualityMode(mode) {
    if (mode === 'fast') {
      this.renderer.setPixelRatio(0.82);
      this.renderer.shadowMap.enabled = false;
      this.flashlight.castShadow = false;
      this.camera.far = 21;
      if (this.fogLayers) {
        this.fogLayers.forEach((l) => { l.visible = false; });
      }
      if (this.fogSharedUniforms) {
        this.fogSharedUniforms.uCloudMaxDist.value = 10.5;
        this.fogSharedUniforms.uFastFog.value = 1.0;
      }
    } else if (mode === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.flashlight.castShadow = true;
      this.camera.far = 30;
      if (this.fogLayers) {
        this.fogLayers.forEach((l) => { l.visible = true; });
      }
      if (this.fogSharedUniforms) {
        this.fogSharedUniforms.uCloudMaxDist.value = 19.5;
        this.fogSharedUniforms.uFastFog.value = 0.0;
      }
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.15));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.flashlight.castShadow = true;
      this.camera.far = 25;
      if (this.fogLayers) {
        if (this.fogLayers[0]) this.fogLayers[0].visible = true;
        if (this.fogLayers[1]) this.fogLayers[1].visible = false;
      }
      if (this.fogSharedUniforms) {
        this.fogSharedUniforms.uCloudMaxDist.value = 14.5;
        this.fogSharedUniforms.uFastFog.value = 0.0;
      }
    }
    this.camera.updateProjectionMatrix();
    this.world.setQualityCulling(mode);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  _getLookInteractable() {
    this._lookDirTemp.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.raycaster.set(this.camera.position, this._lookDirTemp);
    const hits = this.raycaster.intersectObjects(this.world.raycastTargets, false);
    for (const hit of hits) {
      const item = hit.object.userData?.interactable;
      if (!item || item.collected) continue;
      if (this.world.hasLineOfSight(this.camera.position, hit.point)) {
        return item;
      }
    }

    // Proximity fallback for low-height pickups (batteries & fuses) in the dark
    const flatFwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const candidates = [...this.world.batteries, ...this.world.fuses];
    let best = null;
    let bestDist = 2.6;
    for (const item of candidates) {
      if (item.collected) continue;
      const dx = item.pos.x - this.playerPos.x;
      const dz = item.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        const dot = (dx * flatFwd.x + dz * flatFwd.z) / Math.max(0.001, dist);
        if ((dot > 0.35 || dist < 1.2) && this.world.hasLineOfSight(this.playerPos, item.pos.clone().setY(1.2))) {
          bestDist = dist;
          best = item;
        }
      }
    }
    return best;
  }

  _handleInteract() {
    if (this.isHiding) {
      // Exit locker
      this.isHiding = false;
      this.holdingBreath = false;
      this.breathExhausted = false;
      this.playerPos.copy(this.currentLocker.exitPos);
      this.playerPos.y = 1.62;
      this.currentLocker = null;
      document.getElementById('hide-prompt').classList.add('hidden');
      this.audio.playDoorCreak();
      return;
    }

    const target = this._getLookInteractable();
    if (!target) return;

    if (target.type === 'door') {
      target.isOpen = !target.isOpen;
      target.targetAngle = target.isOpen ? Math.PI * 0.54 : 0;
      this.audio.playDoorCreak(target.isOpen);
    } else if (target.type === 'locker') {
      this.isHiding = true;
      this.holdingBreath = false;
      this.breathExhausted = this.breathMeter <= 0;
      this.currentLocker = target;
      this.playerPos.copy(target.pos);
      this.playerPos.y = 1.56;
      this.yaw = Math.atan2(-target.lookDir.x, -target.lookDir.z);
      this.pitch = 0;
      this.flashlightOn = false;
      document.getElementById('hide-prompt').classList.remove('hidden');
      this.audio.playClick(420);
    } else if (target.type === 'fuse' && !target.collected) {
      target.collected = true;
      target.mesh.visible = false;
      this.fusesCollected++;
      this.audio.playPickup(true);
      this._updateObjectiveUI();
      this._showSubtitle(`拾取了备用保险丝 (${this.fusesCollected}/4)。黑暗中似乎有什么躁动了起来……`, 3.4);
      // Monster hears fuse pickup faintly if close, or investigates
      if (this.fusesCollected >= 2) {
        this.monster.alertToPosition(this.playerPos, false);
      }
    } else if (target.type === 'battery' && !target.collected) {
      this._collectBattery(target);
    } else if (target.type === 'note') {
      this._openNote(target);
    } else if (target.type === 'breaker') {
      if (this.fusesCollected >= 4 && !target.activated) {
        this.fusesInstalled = 4;
        this.world.unlockExit();
        this.audio.playScareStinger(0.8);
        this._updateObjectiveUI();
        this._showSubtitle('主电闸通电！北侧逃生电梯已解锁——快跑！它正在全速扑来！', 5.0);
        this.monster.alertToPosition(this.playerPos, true);
      } else if (!target.activated) {
        this.audio.playClick(300);
        this._showSubtitle(`配电箱缺少保险丝（当前拥有 ${this.fusesCollected} / 4）。`, 2.8);
      }
    } else if (target.type === 'exit') {
      if (target.unlocked) {
        this._triggerEndScreen(true);
      } else {
        this.audio.playClick(260);
        this._showSubtitle('防爆电梯门已断电锁死，必须先修复南侧主配电箱！', 3.0);
      }
    }
  }

  _collectBattery(b) {
    if (!b || b.collected) return;
    b.collected = true;
    b.mesh.visible = false;
    const wasEmpty = this.battery <= 0.5;
    this.battery = Math.min(100, this.battery + 60);
    this._emptyBatteryNotified = false;
    if (wasEmpty) {
      this.flashlightOn = true;
    }
    this.audio.playPickup(false);
    this._showSubtitle(
      wasEmpty ? '更换了备用锂电池 (+60% 电量)，手电已重新点亮！' : '更换了备用锂电池 (+60% 电量)',
      2.6
    );
  }

  _openNote(noteItem) {
    this.phase = 'NOTE';
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('note-title').textContent = noteItem.noteData.title;
    document.getElementById('note-body').textContent = noteItem.noteData.body;
    document.getElementById('note-modal').classList.remove('hidden');

    if (!noteItem.read) {
      noteItem.read = true;
      // Psychological scare right when reading a disturbing note
      setTimeout(() => {
        if (this.phase === 'NOTE' || this.phase === 'PLAYING') {
          this.audio.playDoorCreak();
        }
      }, 1400);
    }
  }

  _closeNote() {
    document.getElementById('note-modal').classList.add('hidden');
    this.phase = 'PLAYING';
    this._requestLockSafe();
  }

  _triggerJumpscare() {
    if (!this.settings.intenseJumpscare) {
      this.audio.playClick(160);
      this._triggerEndScreen(false);
      return;
    }
    this.phase = 'JUMPSCARE';
    this.jumpscareTimer = 1.35;
    if (document.pointerLockElement) document.exitPointerLock();
    this.audio.playJumpscare();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('hide-prompt').classList.add('hidden');

    const flash = document.getElementById('flash-overlay');
    flash.style.opacity = '0.75';
    setTimeout(() => { flash.style.opacity = '0'; }, 120);
  }

  _triggerEndScreen(escaped) {
    this.phase = 'ENDED';
    this.audio.pause();
    if (document.pointerLockElement) document.exitPointerLock();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('hide-prompt').classList.add('hidden');

    const end = document.getElementById('end-screen');
    end.classList.remove('hidden');
    document.getElementById('end-badge').textContent = escaped ? 'ESCAPED // WARD 404' : 'SIGNAL LOST // DEAD';
    document.getElementById('end-title').textContent = escaped ? '你成功逃离了 404 号病区' : '你被黑暗吞噬了';
    document.getElementById('end-desc').textContent = escaped
      ? '应急电梯门在嘶吼声撞击金属的巨响中缓缓闭合。摄像机保存下了最后这段令人毛骨悚然的逃生录像。'
      : '手电光彻底熄灭前的那一帧画面里，扭曲的轮廓正死死贴在你的镜头面前。';

    const mins = Math.floor(this.elapsedRun / 60);
    const secs = Math.floor(this.elapsedRun % 60);
    document.getElementById('end-stats').innerHTML =
      `存活耗时：${mins} 分 ${secs} 秒<br>` +
      `收集保险丝：${this.fusesCollected} / 4<br>` +
      `剩余理智值：${Math.round(this.sanity)}%<br>` +
      `追猎实体：${this.studio.config.name}`;
  }

  _updateScareDirector(dt, monsterDist) {
    if (!this.settings.intenseJumpscare) return;
    this.scareDirectorTimer -= dt;
    if (this.scareDirectorTimer <= 0) {
      this.scareDirectorTimer = 15 + Math.random() * 14;
      if (monsterDist > 9) {
        const roll = Math.random();
        if (roll < 0.4) {
          // Open a random nearby door creakily
          const closed = this.world.doors.filter((d) => !d.isOpen);
          if (closed.length > 0) {
            const d = closed[Math.floor(Math.random() * closed.length)];
            d.isOpen = true;
            d.targetAngle = Math.PI * 0.45;
            this.audio.playDoorCreak();
          }
        } else if (roll < 0.75) {
          // Phantom whisper / scrape sting
          this.audio.playMonsterVoice(this.studio.config.voice, false);
        } else {
          // Brief sanity glitch flicker
          const glitch = document.getElementById('sanity-glitch');
          glitch.classList.remove('hidden');
          this.audio.playScareStinger(0.35);
          setTimeout(() => glitch.classList.add('hidden'), 260);
        }
      }
    }
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    if (this.phase === 'JUMPSCARE') {
      this.jumpscareTimer -= dt;
      // Snap camera face-to-face with monster & shake violently!
      const mPos = this.monster.group.position;
      const forward = new THREE.Vector3(Math.sin(this.monster.group.rotation.y), 0, Math.cos(this.monster.group.rotation.y));
      const camTarget = mPos.clone().addScaledVector(forward, 1.05);
      camTarget.y = 1.55;
      this.camera.position.copy(camTarget).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08)
      );
      this.camera.lookAt(mPos.x, 1.55, mPos.z);
      this.flashlight.intensity = 28;
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.set(mPos.x, 1.5, mPos.z);

      if (this.jumpscareTimer <= 0) {
        this._triggerEndScreen(false);
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.phase !== 'PLAYING') {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.elapsedRun += dt;

    // Keyboard look fallback (Arrow keys)
    if (this.keys.has('ArrowLeft')) this.yaw += dt * 2.0;
    if (this.keys.has('ArrowRight')) this.yaw -= dt * 2.0;
    if (this.keys.has('ArrowUp')) this.pitch = Math.min(1.32, this.pitch + dt * 1.4);
    if (this.keys.has('ArrowDown')) this.pitch = Math.max(-1.32, this.pitch - dt * 1.4);

    // Movement
    let moveSpeed = 0;
    let noiseLevel = 0;

    if (this.isHiding) {
      const wantsHoldBreath = this.keys.has('Space');
      if (!wantsHoldBreath) {
        this.breathExhausted = false;
      }
      this.holdingBreath = wantsHoldBreath && !this.breathExhausted && this.breathMeter > 0;
      if (this.holdingBreath) {
        this.breathMeter = Math.max(0, this.breathMeter - dt * 22);
        if (this.breathMeter <= 0) {
          this.breathMeter = 0;
          this.holdingBreath = false;
          this.breathExhausted = true;
        }
      } else {
        this.breathMeter = Math.min(100, this.breathMeter + dt * 28);
      }
    } else {
      this.holdingBreath = false;
      this.breathExhausted = false;
      this.breathMeter = Math.min(100, this.breathMeter + dt * 28);
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const move = new THREE.Vector3();
      if (this.keys.has('KeyW')) move.add(fwd);
      if (this.keys.has('KeyS')) move.sub(fwd);
      if (this.keys.has('KeyD')) move.add(right);
      if (this.keys.has('KeyA')) move.sub(right);

      const wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const isSprinting = wantsSprint && !this.isCrouching && move.lengthSq() > 0 && this.stamina > 4;

      if (isSprinting) {
        this.stamina = Math.max(0, this.stamina - dt * 24);
        moveSpeed = 5.4;
        noiseLevel = 1.0;
      } else {
        this.stamina = Math.min(100, this.stamina + dt * 16);
        moveSpeed = this.isCrouching ? 1.85 : 3.15;
        noiseLevel = move.lengthSq() > 0 ? (this.isCrouching ? 0.15 : 0.4) : 0;
      }

      if (move.lengthSq() > 0) {
        move.normalize().multiplyScalar(moveSpeed * dt);
        this.playerPos.add(move);
        this.world.resolveCollision(this.playerPos, 0.48);
        this.headBob += dt * (isSprinting ? 14 : 8.5);
      } else {
        moveSpeed = 0;
      }
    }

    // Smooth crouch height & headbob
    const targetEyeY = this.isHiding ? 1.56 : this.isCrouching ? 1.05 : 1.62;
    const bobOffset = !this.isHiding && moveSpeed > 0 ? Math.sin(this.headBob) * 0.045 : 0;
    this.playerPos.y += (targetEyeY - this.playerPos.y) * Math.min(1, dt * 10);

    // Battery consumption (scaled by user difficulty setting)
    const drainMult = this.settings.batteryDrainMult ?? 1.0;
    if (this.flashlightOn) this.battery = Math.max(0, this.battery - dt * 2.2 * drainMult);
    if (this.nightVisionOn) this.battery = Math.max(0, this.battery - dt * 2.5 * drainMult);
    if (this.battery <= 0.1) {
      this.battery = 0;
      this.flashlightOn = false;
      if (this.nightVisionOn) {
        this.nightVisionOn = false;
        document.getElementById('crt-overlay').classList.add('hidden');
        this.world.setNightVisionVisual(false);
        this.renderer.toneMappingExposure = 1.2;
        this.audio.setNightVisionActive(false);
      }
      if (!this._emptyBatteryNotified) {
        this._emptyBatteryNotified = true;
        this._showSubtitle('电量已彻底耗尽！快寻找发绿光的备用电池恢复供电！', 3.4);
      }
    }

    // Update Monster AI
    const lookForward = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)).normalize();
    const aiResult = this.monster.update(dt, elapsed, {
      pos: this.playerPos,
      forward: lookForward,
      flashlightOn: this.flashlightOn,
      isHiding: this.isHiding,
      holdingBreath: this.holdingBreath,
      noiseLevel,
      fusesInstalled: this.fusesInstalled
    });

    if (aiResult.caught) {
      this._triggerJumpscare();
      return;
    }

    if (this.isHiding) {
      const hideTitle = document.querySelector('#hide-prompt .hide-title');
      if (hideTitle) {
        hideTitle.textContent = this.holdingBreath
          ? '屏住呼吸中……（追猎者正在远离）'
          : '已躲入铁柜';
      }
      const breathWarn = document.getElementById('breath-warning');
      const exposedInLocker = !this.holdingBreath && (this.breathExhausted || this.breathMeter <= 30 || this.monster.state === 'CHASE');
      breathWarn.textContent = this.breathExhausted
        ? '⚠ 屏息耗尽！追猎者正在扑来！'
        : (this.monster.state === 'CHASE' ? '⚠ 呼吸暴露！追猎者正在追来！' : '⚠ 呼吸声过重！');
      breathWarn.classList.toggle('hidden', !exposedInLocker);
    }

    // Sanity & Fear calculations
    const dist = aiResult.distToPlayer;
    const proximityFear = Math.max(0, 1 - dist / 15);
    if (aiResult.playerLookingAtMe && dist < 14) {
      this.sanity = Math.max(0, this.sanity - dt * 7.5);
    } else if (!this.flashlightOn && !this.nightVisionOn) {
      this.sanity = Math.max(0, this.sanity - dt * 1.4);
    } else if (dist > 14) {
      this.sanity = Math.min(100, this.sanity + dt * 1.2);
    }

    // Camera horror tilt & FOV warp when terrified
    const targetRoll = (100 - this.sanity) > 35 ? Math.sin(elapsed * 2.1) * 0.045 * ((100 - this.sanity) / 100) : 0;
    this.camRoll += (targetRoll - this.camRoll) * dt * 4;
    this.camera.fov = 72 + (this.monster.state === 'CHASE' ? 7 : proximityFear * 4);
    this.camera.updateProjectionMatrix();

    this.camera.position.set(this.playerPos.x, this.playerPos.y + bobOffset, this.playerPos.z);
    const euler = new THREE.Euler(this.pitch, this.yaw, this.camRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Flashlight beam + close bounce spill + horror EMF flicker near monster
    this._flashFlickerCooldown = Math.max(0, this._flashFlickerCooldown - dt);
    this._ceilingFlickerCooldown = Math.max(0, this._ceilingFlickerCooldown - dt);
    this.flashlight.position.copy(this.camera.position);
    this.flashlightBounce.position.copy(this.camera.position);
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(lookForward, 6);
    if (!this.flashlightOn || this.battery <= 0) {
      this.flashlight.intensity = 0;
      this.flashlightBounce.intensity = 0;
      this._prevFlashStrong = true;
    } else if (dist < 11) {
      const strong = Math.random() > (0.25 + (1 - dist / 11) * 0.45);
      this.flashlight.intensity = strong ? 85 : 6;
      this.flashlightBounce.intensity = strong ? 5.5 : 0.6;
      if (strong !== this._prevFlashStrong && this._flashFlickerCooldown <= 0) {
        this.audio.playLightFlicker(0.048);
        this._flashFlickerCooldown = 0.24;
      }
      this._prevFlashStrong = strong;
    } else {
      this.flashlight.intensity = 85;
      this.flashlightBounce.intensity = 5.5;
      this._prevFlashStrong = true;
    }

    this.nvLight.position.copy(this.camera.position);
    this.nvLight.intensity = this.nightVisionOn ? 32 : 0;

    // Volumetric fog strata, corridor mist clouds & flashlight Tyndall beam updates
    if (this.fogSharedUniforms) {
      const flashStrength = Math.min(1, this.flashlight.intensity / 85);
      this.fogSharedUniforms.uTime.value = elapsed;
      this.fogSharedUniforms.uPlayerPos.value.copy(this.playerPos);
      this.fogSharedUniforms.uCamPos.value.copy(this.camera.position);
      this.fogSharedUniforms.uFlashPos.value.copy(this.flashlight.position);
      this.fogSharedUniforms.uFlashDir.value.copy(lookForward);
      this.fogSharedUniforms.uFlashStrength.value = flashStrength;
      this.fogSharedUniforms.uNvActive.value = this.nightVisionOn ? 1.0 : 0.0;

      if (this.fogLayers) {
        for (const layer of this.fogLayers) {
          layer.position.x = this.playerPos.x;
          layer.position.z = this.playerPos.z;
        }
      }
      if (this.volumetricBeam) {
        this.volumetricBeam.visible = flashStrength > 0.01;
        this.volumetricBeam.material.uniforms.uBeamStrength.value = flashStrength;
        if (this.volumetricBeam.visible) {
          this._beamRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
          this._beamUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
          this.volumetricBeam.position.copy(this.camera.position)
            .addScaledVector(this._beamRight, 0.12)
            .addScaledVector(this._beamUp, -0.14);
          this.volumetricBeam.quaternion.copy(this.camera.quaternion);
        }
      }
    }
    const worldRes = this.world.update(dt, elapsed, this.monster.group.position, this.playerPos);
    if (worldRes?.ceilingFlickered && this._ceilingFlickerCooldown <= 0) {
      this.audio.playLightFlicker(0.032);
      this._ceilingFlickerCooldown = 0.36;
    }
    this.audio.updateSpatial(this.camera.position, lookForward, new THREE.Vector3(0, 1, 0), this.monster.group.position);
    this.audio.updateLoops(dt, {
      fearFactor: proximityFear,
      monsterDist: dist,
      monsterState: this.monster.state,
      voiceProfile: this.studio.config.voice,
      playerSpeed: moveSpeed,
      isHiding: this.isHiding,
      holdingBreath: this.holdingBreath,
      sanity: this.sanity
    });
    this._updateScareDirector(dt, dist);

    // HUD Updates
    this._updateHUD(dist);
    this.renderer.render(this.scene, this.camera);
  }

  _updateHUD(monsterDist) {
    const c = this._hudCache;
    const setText = (id, key, val) => {
      if (c[key] !== val) {
        c[key] = val;
        document.getElementById(id).textContent = val;
      }
    };
    const setFill = (id, key, pct) => {
      const w = `${Math.round(pct)}%`;
      if (c[key] !== w) {
        c[key] = w;
        document.getElementById(id).style.width = w;
      }
    };

    const mins = String(Math.floor(this.elapsedRun / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedRun % 60)).padStart(2, '0');
    const ms = String(Math.floor((this.elapsedRun % 1) * 100)).padStart(2, '0');
    setText('hud-timer', 'timer', `00:${mins}:${secs}.${ms}`);

    setText('battery-pct', 'batTxt', `${Math.round(this.battery)}%`);
    setFill('battery-fill', 'batFill', this.battery);

    setText('sanity-pct', 'sanTxt', `${Math.round(this.sanity)}%`);
    setFill('sanity-fill', 'sanFill', this.sanity);

    const stamPct = this.isHiding ? this.breathMeter : this.stamina;
    setText('stamina-pct', 'stamTxt', `${Math.round(stamPct)}%`);
    setFill('stamina-fill', 'stamFill', stamPct);

    // Blood vignette intensity
    const dangerRatio = Math.max((100 - this.sanity) / 100, Math.max(0, 1 - monsterDist / 12));
    const vigOp = (0.12 + dangerRatio * 0.78).toFixed(2);
    if (c.vigOp !== vigOp) {
      c.vigOp = vigOp;
      document.getElementById('blood-vignette').style.opacity = vigOp;
    }

    // EMF meter
    let emfText, emfCls;
    if (monsterDist < 7) {
      emfText = `EMF: ${(12 + (7 - monsterDist) * 8).toFixed(1)} mG (极度危险!)`;
      emfCls = 'emf-badge danger';
    } else if (monsterDist < 14) {
      emfText = `EMF: ${(3.5 + (14 - monsterDist) * 1.1).toFixed(1)} mG (异常波动)`;
      emfCls = 'emf-badge warn';
    } else {
      emfText = 'EMF: 1.2 mG (正常)';
      emfCls = 'emf-badge';
    }
    const emfEl = document.getElementById('emf-badge');
    if (c.emfText !== emfText) { c.emfText = emfText; emfEl.textContent = emfText; }
    if (c.emfCls !== emfCls) { c.emfCls = emfCls; emfEl.className = emfCls; }

    // Interaction raycast prompt
    const promptEl = document.getElementById('interact-prompt');
    if (this.isHiding) {
      if (c.promptShown !== false) {
        c.promptShown = false;
        promptEl.classList.add('hidden');
      }
      return;
    }
    const hit = this._getLookInteractable();
    if (hit) {
      const labels = {
        door: hit.isOpen ? '[E] 关上门' : '[E] 推开铁门',
        locker: '[E] 躲入铁柜',
        fuse: '[E] 拾取备用保险丝',
        battery: '[E] 拾取备用电池',
        note: '[E] 阅读病历档案',
        breaker: hit.activated ? '主配电箱（已供电）' : '[E] 插入保险丝并拉下总闸',
        exit: hit.unlocked ? '[E] 启动逃生电梯撤离！' : '逃生电梯（已断电锁死）'
      };
      const label = labels[hit.type] || '[E] 互动';
      if (c.promptText !== label) {
        c.promptText = label;
        promptEl.textContent = label;
      }
      if (c.promptShown !== true) {
        c.promptShown = true;
        promptEl.classList.remove('hidden');
      }
    } else if (c.promptShown !== false) {
      c.promptShown = false;
      promptEl.classList.add('hidden');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Ward404Game();
});
