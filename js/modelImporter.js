import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import {
  BUILTIN_ENTITY_PRESETS,
  createProceduralEntity,
  applyHorrorMaterialPreset,
  attachHorrorEyes,
  animateHorrorEntity
} from './proceduralModels.js';

export class HorrorModelStudio {
  constructor(previewContainer, onMetaUpdate) {
    this.container = previewContainer;
    this.onMetaUpdate = onMetaUpdate;

    this.gltfLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./assets/draco/');
    this.gltfLoader.setDRACOLoader(dracoLoader);

    // Current loaded asset template
    this.currentTemplate = null; // { name, isCustom, object3D, animations, polyCount }
    this.previewWrapper = null;
    this.previewMixer = null;

    this.config = {
      presetId: 'stalker_pale',
      name: BUILTIN_ENTITY_PRESETS.stalker_pale.name,
      role: 'monster',
      ai: 'stalker',
      material: 'original',
      voice: 'growl',
      scale: 1.0,
      rotDeg: 0,
      twitch: 0.65,
      hover: 0,
      eyes: true,
      eyeY: 0.86,
      eyeZ: 0.22
    };

    this._initPreviewScene();
    this.loadBuiltinPreset('stalker_pale');
  }

  _initPreviewScene() {
    if (!this.container) return;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050507);
    this.scene.fog = new THREE.FogExp2(0x050507, 0.14);

    const w = this.container.clientWidth || 420;
    const h = this.container.clientHeight || 360;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 30);
    this.camera.position.set(0, 1.45, 3.6);
    this.camera.lookAt(0, 1.05, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.container.appendChild(this.renderer.domElement);

    // Eerie preview lighting
    const amb = new THREE.AmbientLight(0x1f252d, 0.65);
    this.scene.add(amb);

    const spot = new THREE.SpotLight(0xfff1dc, 14, 12, Math.PI / 4, 0.55, 1.2);
    spot.position.set(1.8, 3.6, 2.8);
    spot.castShadow = true;
    this.scene.add(spot);

    const rim = new THREE.PointLight(0xb81422, 6, 8);
    rim.position.set(-2.0, 1.9, -2.0);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 32),
      new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.88 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.19, 48),
      new THREE.MeshBasicMaterial({ color: 0x9c1824, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.scene.add(ring);

    // Drag to rotate preview
    this.dragYaw = 0.25;
    let dragging = false;
    let lastX = 0;
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      this.dragYaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    });

    const ro = new ResizeObserver(() => this.resizePreview());
    ro.observe(this.container);

    this.clock = new THREE.Clock();
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.container.offsetParent === null) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;
      if (this.previewWrapper) {
        this.previewWrapper.rotation.y = this.dragYaw + (this.config.rotDeg * Math.PI) / 180;
        animateHorrorEntity(this.previewWrapper, elapsed, dt, {
          twitch: this.config.twitch,
          hover: this.config.hover,
          state: 'PATROL',
          mixer: this.previewMixer
        });
      }
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  resizePreview() {
    if (!this.container || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  loadBuiltinPreset(presetId) {
    const preset = BUILTIN_ENTITY_PRESETS[presetId] || BUILTIN_ENTITY_PRESETS.stalker_pale;
    const obj = createProceduralEntity(presetId);
    this.currentTemplate = {
      name: preset.name,
      isCustom: false,
      object3D: obj,
      animations: [],
      polyCount: this._countTriangles(obj)
    };
    this.config.presetId = presetId;
    this.config.name = preset.name;
    this.config.ai = preset.ai;
    this.config.voice = preset.voice;
    this.config.material = preset.material;
    this.config.twitch = preset.twitch;
    this.config.eyes = preset.eyes;
    this.config.eyeY = preset.eyeY;
    this.config.eyeZ = preset.eyeZ;
    this.config.scale = 1.0;
    this.config.rotDeg = 0;
    this.config.hover = 0;

    this._rebuildPreviewInstance();
    return this.config;
  }

  async loadFromFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    const url = URL.createObjectURL(file);
    try {
      const result = await this._loadByExtension(url, ext, file.name);
      return result;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async loadFromUrl(url) {
    const clean = url.trim();
    if (!clean) throw new Error('请输入有效的模型 URL');
    const pathPart = clean.split('?')[0].split('#')[0];
    let ext = pathPart.split('.').pop().toLowerCase();
    if (!['glb', 'gltf', 'obj', 'fbx'].includes(ext)) {
      ext = 'glb'; // fallback attempt
    }
    const fileName = pathPart.split('/').pop() || 'online-horror-model';
    return await this._loadByExtension(clean, ext, fileName);
  }

  async _loadByExtension(url, ext, displayName) {
    let rawObj = null;
    let animations = [];

    if (ext === 'glb' || ext === 'gltf') {
      const gltf = await this.gltfLoader.loadAsync(url);
      rawObj = gltf.scene;
      animations = gltf.animations || [];
    } else {
      throw new Error(`不支持的格式: .${ext}（支持 .glb / .gltf）`);
    }

    const normalized = this._normalizeModel(rawObj, 2.15);
    const polyCount = this._countTriangles(normalized);
    if (polyCount > 25000) {
      normalized.userData.disableShadowCast = true;
      normalized.traverse((c) => {
        if (c.isMesh) c.castShadow = false;
      });
    }

    this.currentTemplate = {
      name: `${displayName} (外部导入)`,
      isCustom: true,
      object3D: normalized,
      animations,
      polyCount
    };

    this.config.presetId = 'custom';
    this.config.name = this.currentTemplate.name;
    this.config.scale = 1.0;
    this.config.rotDeg = 0;
    this.config.hover = 0;

    this._rebuildPreviewInstance();
    return {
      name: this.currentTemplate.name,
      polyCount,
      animCount: animations.length
    };
  }

  _normalizeModel(rawObj, targetHeight = 2.1) {
    const container = new THREE.Group();
    rawObj.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(rawObj);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.y, size.x * 0.65, size.z * 0.65, 0.001);
    const scaleFactor = targetHeight / maxDim;

    rawObj.scale.multiplyScalar(scaleFactor);
    rawObj.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(rawObj);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    // Center X/Z to origin and sit feet cleanly on y = 0
    rawObj.position.x -= scaledCenter.x;
    rawObj.position.z -= scaledCenter.z;
    rawObj.position.y -= scaledBox.min.y;

    // Ensure meshes cast shadows safely and strip heavy transmission double-render passes
    rawObj.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        if (!c.material) {
          c.material = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.7 });
        } else {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => {
            if (m.transmission) {
              m.transmission = 0;
              m.transparent = false;
              m.needsUpdate = true;
            }
          });
        }
      }
    });

    container.add(rawObj);
    return container;
  }

  _countTriangles(obj) {
    let tris = 0;
    obj.traverse((c) => {
      if (c.isMesh && c.geometry) {
        if (c.geometry.index) {
          tris += c.geometry.index.count / 3;
        } else if (c.geometry.attributes?.position) {
          tris += c.geometry.attributes.position.count / 3;
        }
      }
    });
    return Math.round(tris);
  }

  updateConfig(partial) {
    Object.assign(this.config, partial);
    this._rebuildPreviewInstance();
  }

  _rebuildPreviewInstance() {
    if (!this.scene) return;
    if (this.previewWrapper) {
      this.scene.remove(this.previewWrapper);
    }
    const { wrapper, mixer } = this.createConfiguredInstance(this.config);
    this.previewWrapper = wrapper;
    this.previewMixer = mixer;
    this.scene.add(wrapper);

    if (this.onMetaUpdate && this.currentTemplate) {
      this.onMetaUpdate({
        polyCount: this.currentTemplate.polyCount,
        animCount: this.currentTemplate.animations.length,
        name: this.currentTemplate.name
      });
    }
  }

  createConfiguredInstance(cfg = this.config) {
    const tpl = this.currentTemplate;
    const clone = cloneSkinned(tpl.object3D);

    // Apply scale & rotation offset on modelRoot
    const wrapper = new THREE.Group();
    const modelRoot = new THREE.Group();
    modelRoot.add(clone);
    modelRoot.scale.setScalar(cfg.scale || 1.0);
    modelRoot.rotation.y = ((cfg.rotDeg || 0) * Math.PI) / 180;
    wrapper.add(modelRoot);
    wrapper.userData.modelRoot = modelRoot;

    applyHorrorMaterialPreset(clone, cfg.material || 'original');
    attachHorrorEyes(wrapper, {
      enabled: !!cfg.eyes,
      heightPct: cfg.eyeY ?? 0.86,
      forwardZ: cfg.eyeZ ?? 0.22
    });

    let mixer = null;
    if (tpl.animations && tpl.animations.length > 0) {
      mixer = new THREE.AnimationMixer(clone);
      const clip = tpl.animations[0];
      const action = mixer.clipAction(clip);
      action.play();
    }

    return { wrapper, mixer };
  }
}
