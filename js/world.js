import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

export const CELL_SIZE = 4.0;
export const WALL_HEIGHT = 3.5;

export const ONLINE_HORROR_MODELS = [
  {
    id: 'skeleton',
    name: '人类骨架标本 (Skeleton)',
    url: './assets/models/skeleton.glb',
    role: 'monster',
    ai: 'stalker',
    voice: 'chitter',
    targetHeight: 1.95
  },
  {
    id: 'brain_stem',
    name: '机械畸变体 (BrainStem)',
    url: './assets/models/BrainStem.glb',
    role: 'monster',
    ai: 'hunter',
    voice: 'scrape',
    targetHeight: 2.05
  },
  {
    id: 'skull',
    name: '白骨骷髅 (ScatteringSkull)',
    url: './assets/models/ScatteringSkull.glb',
    role: 'prop',
    targetHeight: 0.42
  },
  {
    id: 'head_bust',
    name: '诡异人头标本 (LeePerrySmith)',
    url: './assets/models/LeePerrySmith.glb',
    role: 'monster',
    ai: 'apparition',
    voice: 'static',
    targetHeight: 1.85
  },
  {
    id: 'sheen_chair',
    name: '废弃旧扶手椅 (SheenChair)',
    url: './assets/models/SheenChair.glb',
    role: 'prop',
    targetHeight: 1.05
  },
  {
    id: 'lantern',
    name: '生锈提灯 (Lantern)',
    url: './assets/models/Lantern.glb',
    role: 'prop',
    targetHeight: 0.65
  },
  {
    id: 'barn_lamp',
    name: '生锈工业吊灯 (BarnLamp)',
    url: './assets/models/AnisotropyBarnLamp.glb',
    role: 'prop',
    targetHeight: 0.6
  },
  {
    id: 'antique_camera',
    name: '古董监控相机 (AntiqueCamera)',
    url: './assets/models/AntiqueCamera.glb',
    role: 'prop',
    targetHeight: 0.72
  },
  {
    id: 'rigged_figure',
    name: '暗影人形标本 (RiggedFigure)',
    url: './assets/models/RiggedFigure.glb',
    role: 'monster',
    ai: 'stalker',
    voice: 'static',
    targetHeight: 1.95
  },
  {
    id: 'flight_helmet',
    name: '防毒护目头盔 (FlightHelmet)',
    url: './assets/models/FlightHelmet/FlightHelmet.gltf',
    role: 'prop',
    targetHeight: 0.48
  },
  {
    id: 'pot_of_coals',
    name: '余烬祭坛盆 (PotOfCoals)',
    url: './assets/models/PotOfCoals.glb',
    role: 'prop',
    targetHeight: 0.65
  }
];

// 21 x 21 interconnected Psychiatric Ward 404 blueprint
// # = wall, . = walkable floor, S = player start, E = exit elevator,
// B = main breaker panel, F = fuse spawn, L = hiding locker, D = creaking door,
// N = lore note, P = battery, M = monster initial spawn
const MAP_BLUEPRINT = [
  '##########E##########',
  '#.L.D...#...#...D...#',
  '#...#.F.#...#.F.#..L#',
  '#...#...D...D...#...#',
  '###D#####...#####D###',
  '#...L.#.......#.....#',
  '#.N...#..###..#...P.#',
  '#.....D..#M#..D.L...#',
  '###.###..#.#..###.###',
  '#...D....#.#....D...#',
  '#.P.#..#.....#..#.N.#',
  '#...#..D.....D..#...#',
  '###D####..#..####D###',
  '#.....L.#.#.#.L.....#',
  '#.F.....#.#.#.....F.#',
  '#.......D.B.D.......#',
  '####D####...####D####',
  '#...#.L.........#...#',
  '#.N.#.....S...P.#.N.#',
  '#...D...........D...#',
  '#####################'
];

const LORE_NOTES = [
  {
    title: '值班医生手记 — 1998.11.03',
    body: '地下四层（404号隔离区）今天彻底断电了。\n管理员不肯派人下来修主电闸，他说走廊里有什么东西在模仿人类的呼吸。\n我已经把 4 个备用保险丝分散藏在东西两侧的病房与停尸冷库里……如果你能看见这页纸，千万不要在听见心跳变快时把手电筒照向它的正脸。躲进铁柜，屏住呼吸。'
  },
  {
    title: '404-B 病患涂鸦纸条',
    body: '它没有脸。它在通风管道里爬行，在门缝后面歪着头看我。\n每次手电筒开始闪烁，就代表它已经站在你身后不到十步远的地方。\n不要跑。它讨厌跑动的人。'
  },
  {
    title: '停尸冷库交接单',
    body: '冷库 3 号抽屉昨晚被从内部撬开。\n监控录像显示凌晨 03:14 有一道苍白瘦长的人影在走廊尽头静止了整整四十七分钟——直到摄像机电池耗尽的那一秒，它才突然冲到镜头前。'
  },
  {
    title: '最后一份撤离命令',
    body: '北侧逃生电梯的应急电源已与南区主配电箱绑定。\n插齐 4 枚保险丝后拉下总闸，电梯将在警报声中解锁。警报会吸引那东西全速扑向配电室——祝你好运。'
  }
];

function makeCanvasTexture(width, height, drawFn, repeatX = 1, repeatY = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HorrorWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.rows = MAP_BLUEPRINT.length;
    this.cols = MAP_BLUEPRINT[0].length;
    this.grid = []; // 0 walkable, 1 wall
    this.doors = [];
    this.lockers = [];
    this.fuses = [];
    this.batteries = [];
    this.notes = [];
    this.flickerLights = [];
    this.ceilingLightPool = [];
    this.distanceCulledLights = [];
    this.culledProps = [];
    this.propCullDistSq = 324;  // 18m default
    this.lightCullDistSq = 196; // 14m default
    this.maxCeilingLights = 2;
    this.raycastTargets = [];
    this.solidBoxes = [];
    this.customProps = [];
    this.breakerPanel = null;
    this.exitDoor = null;
    this.exitLight = null;

    this.playerStart = new THREE.Vector3();
    this.monsterStart = new THREE.Vector3();
    this.walkableCells = [];

    this._createTextures();
    this._createDecalMaterials();
    this._buildMap();
  }

  _createTextures() {
    // High-res fine concrete/plaster fallback (never blocky squares)
    this.wallTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#5a6063');
      grad.addColorStop(0.57, '#4c5256');
      grad.addColorStop(0.59, '#2e3338');
      grad.addColorStop(1, '#1e2124');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical dampness streaks & hairline concrete speckles
      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = i % 17 === 0 ? 'rgba(95,8,14,0.16)' : `rgba(0,0,0,${0.03 + Math.random() * 0.08})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 2 + Math.random() * 24);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      for (let y = 0; y < h * 0.57; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
    });

    this.floorTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#31353a';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#3a3f45' : '#292d32';
          ctx.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
        }
      }
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = i % 24 === 0 ? 'rgba(95,6,12,0.22)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 2 + Math.random() * 6);
      }
    }, this.cols, this.rows);

    this.ceilTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1b1d20';
      ctx.fillRect(0, 0, w, h);
      // Heavy 1998 fire smoke soot patches on ceiling panels
      for (let i = 0; i < 6; i++) {
        const cx = Math.random() * w;
        const cy = Math.random() * h;
        const r = 36 + Math.random() * 68;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
        g.addColorStop(0, 'rgba(5, 5, 6, 0.72)');
        g.addColorStop(0.55, 'rgba(18, 18, 20, 0.42)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#0c0d0f';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      // Fine grey ash flecks
      for (let i = 0; i < 320; i++) {
        ctx.fillStyle = i % 5 === 0 ? 'rgba(155,155,158,0.16)' : 'rgba(6,6,8,0.22)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 4);
      }
    }, this.cols, this.rows);

    this.wallBumpTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#b8b8b8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#383838';
      ctx.lineWidth = 2;
      for (let y = 0; y < h * 0.57; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, h * 0.57, w, 6);
    });

    this.floorBumpTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#c4c4c4';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 3;
      for (let i = 0; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(w, i * 64); ctx.stroke();
      }
    }, this.cols, this.rows);

    this.floorRoughTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 28; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#242424' : '#8a8a8a';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }, this.cols, this.rows);
  }

  _loadPhotorealisticTextures(wallMat, floorMat, metalMat) {
    const texLoader = new THREE.TextureLoader();
    const base = './assets/textures/';

    const applyTex = (url, repX, repY, isColor, onLoad) => {
      texLoader.load(
        url,
        (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(repX, repY);
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          onLoad(tex);
        },
        undefined,
        () => {}
      );
    };

    // Photographic weathered brick/concrete walls composited with post-fire soot & ash
    texLoader.load(
      `${base}brick_diffuse.jpg`,
      (imgTex) => {
        const img = imgTex.image;
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // Draw photographic brick twice per tile
        for (let y = 0; y < 2; y++) {
          for (let x = 0; x < 2; x++) {
            ctx.drawImage(img, x * 256, y * 256, 256, 256);
          }
        }

        // Smoke darkening & rising soot plumes from the 1998 fire
        ctx.fillStyle = 'rgba(14, 15, 17, 0.36)';
        ctx.fillRect(0, 0, size, size);

        const topSmoke = ctx.createLinearGradient(0, 0, 0, size * 0.52);
        topSmoke.addColorStop(0, 'rgba(6, 6, 7, 0.78)');
        topSmoke.addColorStop(0.55, 'rgba(16, 16, 18, 0.32)');
        topSmoke.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = topSmoke;
        ctx.fillRect(0, 0, size, size * 0.52);

        const bottomChar = ctx.createLinearGradient(0, size * 0.55, 0, size);
        bottomChar.addColorStop(0, 'rgba(0, 0, 0, 0)');
        bottomChar.addColorStop(0.55, 'rgba(12, 11, 11, 0.45)');
        bottomChar.addColorStop(1, 'rgba(5, 5, 6, 0.85)');
        ctx.fillStyle = bottomChar;
        ctx.fillRect(0, size * 0.55, size, size * 0.45);

        // Organic flame-lick soot streaks & charcoal blotches
        for (let i = 0; i < 16; i++) {
          const sx = Math.random() * size;
          const sy = Math.random() * size;
          const sr = 28 + Math.random() * 68;
          const g = ctx.createRadialGradient(sx, sy, 3, sx, sy, sr);
          g.addColorStop(0, 'rgba(7, 7, 8, 0.62)');
          g.addColorStop(0.6, 'rgba(22, 22, 24, 0.25)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
        }

        // Pale grey powdery fire ash settled in crevices & flaky streaks
        for (let i = 0; i < 1800; i++) {
          const isAsh = i % 3 !== 0;
          ctx.fillStyle = isAsh
            ? `rgba(175, 175, 172, ${0.06 + Math.random() * 0.16})`
            : `rgba(8, 8, 9, ${0.15 + Math.random() * 0.25})`;
          ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 4, 1 + Math.random() * 7);
        }

        const burntTex = new THREE.CanvasTexture(canvas);
        burntTex.wrapS = THREE.RepeatWrapping;
        burntTex.wrapT = THREE.RepeatWrapping;
        burntTex.colorSpace = THREE.SRGBColorSpace;
        wallMat.map = burntTex;
        wallMat.color.setHex(0xb4b8ba);
        wallMat.needsUpdate = true;
      },
      undefined,
      () => {}
    );
    applyTex(`${base}brick_bump.jpg`, 2, 2, false, (t) => {
      wallMat.bumpMap = t;
      wallMat.bumpScale = 0.095;
      wallMat.needsUpdate = true;
    });
    applyTex(`${base}brick_roughness.jpg`, 2, 2, false, (t) => {
      wallMat.roughnessMap = t;
      wallMat.needsUpdate = true;
    });

    // Photographic worn stone checkerboard floor + roughness (local)
    applyTex(`${base}FloorsCheckerboard_S_Diffuse.jpg`, this.cols, this.rows, true, (t) => {
      floorMat.map = t;
      floorMat.color.setHex(0x6c7378);
      floorMat.needsUpdate = true;
    });
    applyTex(`${base}hardwood2_roughness.jpg`, this.cols, this.rows, false, (t) => {
      floorMat.roughnessMap = t;
      floorMat.needsUpdate = true;
    });

    // Apply subtle roughness texture to metal trim as well
    applyTex(`${base}brick_roughness.jpg`, 1, 2, false, (t) => {
      metalMat.roughnessMap = t;
      metalMat.needsUpdate = true;
    });
  }

  cellToWorld(r, c) {
    return new THREE.Vector3(
      (c - this.cols / 2 + 0.5) * CELL_SIZE,
      0,
      (r - this.rows / 2 + 0.5) * CELL_SIZE
    );
  }

  worldToCell(pos) {
    const c = Math.floor(pos.x / CELL_SIZE + this.cols / 2);
    const r = Math.floor(pos.z / CELL_SIZE + this.rows / 2);
    return {
      r: Math.max(0, Math.min(this.rows - 1, r)),
      c: Math.max(0, Math.min(this.cols - 1, c))
    };
  }

  _buildMap() {
    const totalW = this.cols * CELL_SIZE;
    const totalH = this.rows * CELL_SIZE;

    // Floor & Ceiling planes with PBR bump & roughness
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      bumpMap: this.floorBumpTex,
      bumpScale: 0.04,
      roughnessMap: this.floorRoughTex,
      roughness: 0.85,
      metalness: 0.14
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalH), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW, totalH),
      new THREE.MeshStandardMaterial({ map: this.ceilTex, roughness: 0.92 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = WALL_HEIGHT;
    this.group.add(ceil);

    // Overhead rusted industrial pipes along main corridors
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3b322d, roughness: 0.55, metalness: 0.72 });
    [-6.0, 6.0].forEach((offsetX) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, totalH - 8, 8), pipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(offsetX, WALL_HEIGHT - 0.18, 0);
      this.group.add(pipe);
    });

    const wallGeo = new THREE.BoxGeometry(CELL_SIZE - 0.1, WALL_HEIGHT, CELL_SIZE - 0.1);
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.wallTex,
      bumpMap: this.wallBumpTex,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.06
    });

    // Architectural trim materials (concrete columns, plinths, overhead beams, vents)
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.65, metalness: 0.35 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x363a3e, roughness: 0.85, metalness: 0.1 });
    this._loadPhotorealisticTextures(wallMat, floorMat, trimMat);

    const railGeo = new THREE.BoxGeometry(CELL_SIZE + 0.04, 0.12, CELL_SIZE + 0.04);
    const plinthGeo = new THREE.BoxGeometry(CELL_SIZE + 0.06, 0.24, CELL_SIZE + 0.06);
    const corniceGeo = new THREE.BoxGeometry(CELL_SIZE + 0.06, 0.2, CELL_SIZE + 0.06);
    const pillarGeo = new THREE.BoxGeometry(0.42, WALL_HEIGHT, 0.42);
    const beamGeo = new THREE.BoxGeometry(CELL_SIZE, 0.26, 0.36);

    const wallPositions = [];
    const railPositions = [];
    const pillarPositions = [];
    const beamPositions = [];

    let noteIdx = 0;
    for (let r = 0; r < this.rows; r++) {
      this.grid[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const ch = MAP_BLUEPRINT[r][c];
        const pos = this.cellToWorld(r, c);

        if (ch === '#') {
          this.grid[r][c] = 1;
          wallPositions.push(pos);

          // Architectural corner pilasters & trim on walls adjacent to walkable space
          const nearWalk =
            MAP_BLUEPRINT[r - 1]?.[c] !== '#' ||
            MAP_BLUEPRINT[r + 1]?.[c] !== '#' ||
            MAP_BLUEPRINT[r]?.[c - 1] !== '#' ||
            MAP_BLUEPRINT[r]?.[c + 1] !== '#';
          if (nearWalk && r > 0 && r < this.rows - 1 && c > 0 && c < this.cols - 1) {
            railPositions.push(pos);
            pillarPositions.push(
              new THREE.Vector3(pos.x - CELL_SIZE / 2 + 0.14, 0, pos.z - CELL_SIZE / 2 + 0.14),
              new THREE.Vector3(pos.x + CELL_SIZE / 2 - 0.14, 0, pos.z + CELL_SIZE / 2 - 0.14)
            );
            // Add rising fire-scorch & ash stains on selected corridor wall faces
            if ((r * 7 + c * 11) % 5 === 0) {
              if (MAP_BLUEPRINT[r - 1]?.[c] === '.') this._addWallScorchDecal(pos, [0, -1, Math.PI]);
              else if (MAP_BLUEPRINT[r + 1]?.[c] === '.') this._addWallScorchDecal(pos, [0, 1, 0]);
              else if (MAP_BLUEPRINT[r]?.[c - 1] === '.') this._addWallScorchDecal(pos, [-1, 0, -Math.PI / 2]);
              else if (MAP_BLUEPRINT[r]?.[c + 1] === '.') this._addWallScorchDecal(pos, [1, 0, Math.PI / 2]);
            }
          }
          continue;
        }

        if (ch === 'E') {
          this.grid[r][c] = 1;
          this._buildExitElevator(pos);
          continue;
        }

        this.grid[r][c] = 0;
        this.walkableCells.push({ r, c, pos: pos.clone() });
        if ((r + c) % 2 === 0) {
          beamPositions.push(pos);
        }

        if (ch === 'S') {
          this.playerStart.copy(pos);
          this._addCeilingTube(pos, 0xb8dcd6, 11.5, false);
        } else if (ch === 'M') {
          this.monsterStart.copy(pos);
        } else if (ch === 'D') {
          const horizontal = MAP_BLUEPRINT[r][c - 1] === '#' && MAP_BLUEPRINT[r][c + 1] === '#';
          this._buildDoor(pos, horizontal, r, c);
        } else if (ch === 'L') {
          this._buildLocker(pos, r, c);
        } else if (ch === 'F') {
          this._buildFuse(pos);
        } else if (ch === 'P') {
          this._buildBattery(pos);
        } else if (ch === 'N') {
          this._buildNote(pos, LORE_NOTES[noteIdx % LORE_NOTES.length]);
          noteIdx++;
        } else if (ch === 'B') {
          this._buildBreakerPanel(pos, r, c);
        }

        // Sparse flickering fluorescent ceiling lights in corridors
        if ((r % 4 === 1 && c % 5 === 2) && ch === '.') {
          this._addCeilingTube(pos, 0xa8ccc6, 9.5, true);
        }

        // Organic blood decals, drag trails & fire-ash patches in sparse alcoves
        if (ch === '.' && (r * 13 + c * 7) % 11 === 0) {
          this._addBloodDecal(pos);
        }
        if (ch === '.' && r === 17 && c === 11) {
          this._addBloodDecal(pos, 1); // Victim drag trail in lobby corridor
        }
        if (ch === '.' && (r * 5 + c * 9) % 10 === 0) {
          this._addAshDecal(pos);
        }
        if (ch === '.' && r === 5 && c === 3) this._buildGurney(pos.clone().add(new THREE.Vector3(-0.7, 0, -0.5)));
        if (ch === '.' && r === 13 && c === 16) this._buildGurney(pos.clone().add(new THREE.Vector3(0.6, 0, 0.4)), 0.3);
        if (ch === '.' && r === 1 && c === 2) this._buildGurney(pos.clone().add(new THREE.Vector3(-0.8, 0, -0.7)), 1.57);
        if (ch === '.' && r === 17 && c === 11) this._buildWheelchair(pos.clone().add(new THREE.Vector3(1.1, 0, -0.6)), -0.7);
        if (ch === '.' && r === 9 && c === 13) this._buildWheelchair(pos.clone().add(new THREE.Vector3(-0.9, 0, 0.7)), 1.9);
        if (ch === '.' && r === 2 && c === 16) this._buildWheelchair(pos.clone().add(new THREE.Vector3(0.9, 0, 0.8)), -2.3);
        if (ch === '.' && r === 5 && c === 17) this._buildIVStand(pos.clone().add(new THREE.Vector3(1.1, 0, -0.8)));
        if (ch === '.' && r === 13 && c === 3) this._buildIVStand(pos.clone().add(new THREE.Vector3(-1.1, 0, 0.7)));
        if (ch === '.' && r === 17 && c === 14) this._buildCabinet(pos.clone().add(new THREE.Vector3(1.2, 0, -0.9)), 0);
        if (ch === '.' && r === 6 && c === 1) this._buildCabinet(pos.clone().add(new THREE.Vector3(-1.2, 0, 0.8)), 1.57);
        if (ch === '.' && r === 13 && c === 13) this._buildCabinet(pos.clone().add(new THREE.Vector3(1.1, 0, 0.9)), 3.14);
        if (ch === '.' && (r === 16 || r === 3) && c === 10) this._buildEmergencySign(pos);
      }
    }

    // Batch all walls & bumper rails into 2 InstancedMesh draw calls for 60 FPS
    const dummy = new THREE.Object3D();
    if (wallPositions.length > 0) {
      const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPositions.length);
      wallInst.receiveShadow = true;
      wallInst.castShadow = false;
      wallPositions.forEach((p, idx) => {
        dummy.position.set(p.x, WALL_HEIGHT / 2, p.z);
        dummy.updateMatrix();
        wallInst.setMatrixAt(idx, dummy.matrix);
      });
      wallInst.instanceMatrix.needsUpdate = true;
      this.group.add(wallInst);
    }

    if (railPositions.length > 0) {
      const railInst = new THREE.InstancedMesh(railGeo, trimMat, railPositions.length);
      const plinthInst = new THREE.InstancedMesh(plinthGeo, concreteMat, railPositions.length);
      const corniceInst = new THREE.InstancedMesh(corniceGeo, concreteMat, railPositions.length);
      railPositions.forEach((p, idx) => {
        dummy.position.set(p.x, 1.05, p.z);
        dummy.updateMatrix();
        railInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 0.12, p.z);
        dummy.updateMatrix();
        plinthInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, WALL_HEIGHT - 0.1, p.z);
        dummy.updateMatrix();
        corniceInst.setMatrixAt(idx, dummy.matrix);
      });
      railInst.instanceMatrix.needsUpdate = true;
      plinthInst.instanceMatrix.needsUpdate = true;
      corniceInst.instanceMatrix.needsUpdate = true;
      this.group.add(railInst, plinthInst, corniceInst);
    }

    if (pillarPositions.length > 0) {
      const pillarInst = new THREE.InstancedMesh(pillarGeo, concreteMat, pillarPositions.length);
      pillarInst.receiveShadow = true;
      pillarPositions.forEach((p, idx) => {
        dummy.position.set(p.x, WALL_HEIGHT / 2, p.z);
        dummy.updateMatrix();
        pillarInst.setMatrixAt(idx, dummy.matrix);
      });
      pillarInst.instanceMatrix.needsUpdate = true;
      this.group.add(pillarInst);
    }

    if (beamPositions.length > 0) {
      const beamInst = new THREE.InstancedMesh(beamGeo, trimMat, beamPositions.length);
      beamPositions.forEach((p, idx) => {
        dummy.position.set(p.x, WALL_HEIGHT - 0.13, p.z);
        dummy.updateMatrix();
        beamInst.setMatrixAt(idx, dummy.matrix);
      });
      beamInst.instanceMatrix.needsUpdate = true;
      this.group.add(beamInst);
    }

    // Create a 2-light dynamic ceiling pool so fragment shader stays tiny
    for (let i = 0; i < 2; i++) {
      const pl = new THREE.PointLight(0xa8ccc6, 0, 14, 1.3);
      pl.visible = false;
      this.group.add(pl);
      this.ceilingLightPool.push(pl);
    }
  }

  _addCeilingTube(pos, color, intensity, flickers) {
    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.08, 0.22),
      new THREE.MeshBasicMaterial({ color })
    );
    fixture.position.set(pos.x, WALL_HEIGHT - 0.05, pos.z);
    this.group.add(fixture);

    this.flickerLights.push({
      pos: new THREE.Vector3(pos.x, WALL_HEIGHT - 0.28, pos.z),
      color,
      fixture,
      baseIntensity: intensity,
      flickers,
      seed: Math.random() * 100
    });
  }

  _createDecalMaterials() {
    this.bloodMaterials = [];
    this.bloodPlaneGeo = new THREE.PlaneGeometry(1, 1);

    // 3 organic high-detail blood variants: coagulated pool, smeared drag trail, violent splatter
    for (let variant = 0; variant < 3; variant++) {
      const size = 512;
      const colCanvas = document.createElement('canvas');
      colCanvas.width = size;
      colCanvas.height = size;
      const ctx = colCanvas.getContext('2d');

      const roughCanvas = document.createElement('canvas');
      roughCanvas.width = size;
      roughCanvas.height = size;
      const rctx = roughCanvas.getContext('2d');
      rctx.fillStyle = '#cfcfcf';
      rctx.fillRect(0, 0, size, size);

      const drawOrganicBlob = (cx, cy, rx, ry, innerColor, rimColor, wetRough) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.beginPath();
        const pts = 36;
        for (let i = 0; i <= pts; i++) {
          const a = (i / pts) * Math.PI * 2;
          const n = 0.72 + 0.28 * Math.sin(a * 3 + variant * 2) + 0.16 * Math.cos(a * 7 - cx);
          const px = Math.cos(a) * rx * n;
          const py = Math.sin(a) * ry * n;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const grad = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.15, 0, 0, Math.max(rx, ry));
        grad.addColorStop(0, innerColor);
        grad.addColorStop(0.68, '#360205');
        grad.addColorStop(0.92, rimColor);
        grad.addColorStop(1, 'rgba(18, 1, 2, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // Glossy wet specular inside pool
        rctx.save();
        rctx.translate(cx, cy);
        const rg = rctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(rx, ry) * 0.85);
        rg.addColorStop(0, wetRough);
        rg.addColorStop(1, '#c8c8c8');
        rctx.fillStyle = rg;
        rctx.beginPath();
        rctx.ellipse(0, 0, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
        rctx.fill();
        rctx.restore();
      };

      if (variant === 0) {
        // Coagulated arterial pool + satellite splatters
        drawOrganicBlob(256, 256, 130, 108, 'rgba(92, 4, 9, 0.94)', 'rgba(24, 2, 3, 0.86)', '#1e1e1e');
        drawOrganicBlob(225, 238, 72, 58, 'rgba(65, 2, 5, 0.88)', 'rgba(28, 2, 4, 0.7)', '#141414');
        for (let i = 0; i < 42; i++) {
          const ang = Math.random() * Math.PI * 2;
          const dist = 105 + Math.random() * 115;
          const sx = 256 + Math.cos(ang) * dist;
          const sy = 256 + Math.sin(ang) * dist;
          const sr = 2 + Math.random() * 11;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(32, 2, 4, 0.88)' : 'rgba(82, 4, 8, 0.82)';
          ctx.beginPath();
          ctx.ellipse(sx, sy, sr, sr * (0.6 + Math.random() * 0.7), ang, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (variant === 1) {
        // Victim smeared drag trail
        for (let s = 0; s < 7; s++) {
          const yOff = 70 + s * 56;
          drawOrganicBlob(256 + (Math.random() - 0.5) * 32, yOff, 54 + Math.random() * 24, 48, 'rgba(72, 3, 7, 0.86)', 'rgba(24, 2, 3, 0.78)', '#222222');
        }
        // Parallel finger/heel scrape smears
        for (let line = 0; line < 8; line++) {
          const lx = 200 + line * 16 + (Math.random() - 0.5) * 8;
          ctx.strokeStyle = line % 2 === 0 ? 'rgba(42, 2, 4, 0.72)' : 'rgba(88, 5, 9, 0.65)';
          ctx.lineWidth = 4 + Math.random() * 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lx, 54);
          ctx.quadraticCurveTo(lx + (Math.random() - 0.5) * 18, 256, lx + (Math.random() - 0.5) * 16, 456);
          ctx.stroke();
        }
      } else {
        // Violent radial splatter burst
        drawOrganicBlob(256, 256, 85, 72, 'rgba(80, 3, 7, 0.9)', 'rgba(26, 2, 3, 0.82)', '#1b1b1b');
        for (let i = 0; i < 65; i++) {
          const ang = Math.random() * Math.PI * 2;
          const d0 = 45 + Math.random() * 45;
          const d1 = d0 + 25 + Math.random() * 145;
          ctx.strokeStyle = i % 2 === 0 ? 'rgba(68, 3, 6, 0.84)' : 'rgba(30, 2, 3, 0.85)';
          ctx.lineWidth = 1.5 + Math.random() * 6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(256 + Math.cos(ang) * d0, 256 + Math.sin(ang) * d0);
          ctx.lineTo(256 + Math.cos(ang) * d1, 256 + Math.sin(ang) * d1);
          ctx.stroke();
        }
      }

      const map = new THREE.CanvasTexture(colCanvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const rMap = new THREE.CanvasTexture(roughCanvas);
      rMap.colorSpace = THREE.NoColorSpace;

      this.bloodMaterials.push(
        new THREE.MeshStandardMaterial({
          map,
          roughnessMap: rMap,
          roughness: 0.22,
          metalness: 0.08,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1
        })
      );
    }

    // Fire-scorch rising wall soot & ash decal material
    const sootCanvas = document.createElement('canvas');
    sootCanvas.width = 512;
    sootCanvas.height = 512;
    const sctx = sootCanvas.getContext('2d');
    for (let i = 0; i < 9; i++) {
      const cx = 80 + Math.random() * 352;
      const cy = 220 + Math.random() * 230;
      const rx = 55 + Math.random() * 70;
      const ry = 160 + Math.random() * 170;
      const grad = sctx.createRadialGradient(cx, cy, 10, cx, cy - 60, ry);
      grad.addColorStop(0, 'rgba(6, 6, 7, 0.78)');
      grad.addColorStop(0.55, 'rgba(18, 17, 17, 0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.ellipse(cx, cy - 30, rx, ry, (Math.random() - 0.5) * 0.25, 0, Math.PI * 2);
      sctx.fill();
    }
    for (let i = 0; i < 950; i++) {
      sctx.fillStyle = i % 3 === 0 ? 'rgba(165, 165, 162, 0.2)' : 'rgba(8, 8, 9, 0.25)';
      sctx.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 2 + Math.random() * 10);
    }
    const sootTex = new THREE.CanvasTexture(sootCanvas);
    sootTex.colorSpace = THREE.SRGBColorSpace;
    this.wallScorchMat = new THREE.MeshStandardMaterial({
      map: sootTex,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });

    // Floor fire-ash pile decal material
    const ashCanvas = document.createElement('canvas');
    ashCanvas.width = 256;
    ashCanvas.height = 256;
    const actx = ashCanvas.getContext('2d');
    const ag = actx.createRadialGradient(128, 128, 10, 128, 128, 118);
    ag.addColorStop(0, 'rgba(38, 38, 40, 0.85)');
    ag.addColorStop(0.55, 'rgba(92, 92, 94, 0.48)');
    ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
    actx.fillStyle = ag;
    actx.beginPath(); actx.arc(128, 128, 118, 0, Math.PI * 2); actx.fill();
    for (let i = 0; i < 600; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * 105;
      actx.fillStyle = i % 2 === 0 ? 'rgba(175, 175, 170, 0.35)' : 'rgba(12, 12, 14, 0.48)';
      actx.fillRect(128 + Math.cos(ang) * dist, 128 + Math.sin(ang) * dist, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    const ashTex = new THREE.CanvasTexture(ashCanvas);
    ashTex.colorSpace = THREE.SRGBColorSpace;
    this.floorAshMat = new THREE.MeshStandardMaterial({
      map: ashTex,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
  }

  _addBloodDecal(pos, forceVariant = null) {
    const variant = forceVariant !== null ? forceVariant : Math.floor(Math.random() * this.bloodMaterials.length);
    const mat = this.bloodMaterials[variant];
    const stain = new THREE.Mesh(this.bloodPlaneGeo, mat);
    const scale = variant === 1 ? 1.85 : 1.35 + Math.random() * 0.9;
    stain.scale.set(scale, variant === 1 ? scale * 1.45 : scale, 1);
    stain.rotation.x = -Math.PI / 2;
    stain.rotation.z = Math.random() * Math.PI * 2;
    stain.position.set(pos.x + (Math.random() - 0.5) * 1.1, 0.012, pos.z + (Math.random() - 0.5) * 1.1);
    this.group.add(stain);
  }

  _addAshDecal(pos) {
    const ash = new THREE.Mesh(this.bloodPlaneGeo, this.floorAshMat);
    const scale = 1.6 + Math.random() * 1.3;
    ash.scale.set(scale, scale, 1);
    ash.rotation.x = -Math.PI / 2;
    ash.rotation.z = Math.random() * Math.PI * 2;
    ash.position.set(pos.x + (Math.random() - 0.5) * 1.4, 0.01, pos.z + (Math.random() - 0.5) * 1.4);
    this.group.add(ash);
  }

  _addWallScorchDecal(wallPos, sideDir) {
    // sideDir: [dx, dz, rotY] facing outward toward walkable corridor
    const [dx, dz, rotY] = sideDir;
    const decal = new THREE.Mesh(this.bloodPlaneGeo, this.wallScorchMat);
    decal.scale.set(3.4, WALL_HEIGHT * 0.94, 1);
    decal.position.set(wallPos.x + dx * (CELL_SIZE / 2 - 0.03), WALL_HEIGHT * 0.48, wallPos.z + dz * (CELL_SIZE / 2 - 0.03));
    decal.rotation.y = rotY;
    this.group.add(decal);
  }

  _buildDoor(pos, horizontal, r, c) {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x222427, roughness: 0.7, metalness: 0.4 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x3e322b, roughness: 0.8 });

    const root = new THREE.Group();
    root.position.copy(pos);
    if (!horizontal) root.rotation.y = Math.PI / 2;

    // Side lintel walls so doorway is narrow and claustrophobic
    const sideWallGeo = new THREE.BoxGeometry(1.15, WALL_HEIGHT, 0.35);
    const leftSide = new THREE.Mesh(sideWallGeo, frameMat);
    leftSide.position.set(-1.425, WALL_HEIGHT / 2, 0);
    const rightSide = new THREE.Mesh(sideWallGeo, frameMat);
    rightSide.position.set(1.425, WALL_HEIGHT / 2, 0);
    const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.35), frameMat);
    topHeader.position.set(0, WALL_HEIGHT - 0.45, 0);
    root.add(leftSide, rightSide, topHeader);

    const hinge = new THREE.Group();
    hinge.position.set(-0.82, 0, 0);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.64, 2.55, 0.12), doorMat);
    slab.position.set(0.82, 1.275, 0);
    slab.castShadow = true;

    // Observation window slit on psychiatric door
    const windowGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.52, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0a1114, roughness: 0.15, metalness: 0.8, transparent: true, opacity: 0.72 })
    );
    windowGlass.position.set(0.95, 1.72, 0);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.05, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x8b8e92, metalness: 0.8 })
    );
    handle.position.set(1.44, 1.08, 0);
    hinge.add(slab, windowGlass, handle);
    root.add(hinge);
    this.group.add(root);

    const doorObj = {
      type: 'door',
      id: `door_${r}_${c}`,
      pos: pos.clone(),
      horizontal,
      hinge,
      slab,
      isOpen: false,
      targetAngle: 0,
      currentAngle: 0
    };
    slab.userData.interactable = doorObj;
    this.raycastTargets.push(slab);
    this.doors.push(doorObj);

    // Solid colliders for the side lintel walls next to each door
    if (horizontal) {
      this.solidBoxes.push(
        { minX: pos.x - 2.0, maxX: pos.x - 0.85, minZ: pos.z - 0.175, maxZ: pos.z + 0.175 },
        { minX: pos.x + 0.85, maxX: pos.x + 2.0, minZ: pos.z - 0.175, maxZ: pos.z + 0.175 }
      );
    } else {
      this.solidBoxes.push(
        { minX: pos.x - 0.175, maxX: pos.x + 0.175, minZ: pos.z - 2.0, maxZ: pos.z - 0.85 },
        { minX: pos.x - 0.175, maxX: pos.x + 0.175, minZ: pos.z + 0.85, maxZ: pos.z + 2.0 }
      );
    }
  }

  /** Compute cell-relative offset and facing yaw to place an object flush against an adjacent '#' wall. */
  _wallFlushTransform(r, c, halfDepth) {
    const dist = CELL_SIZE / 2 - halfDepth;
    if (MAP_BLUEPRINT[r - 1]?.[c] === '#') return { x: 0, z: -dist, yaw: 0 };
    if (MAP_BLUEPRINT[r + 1]?.[c] === '#') return { x: 0, z: dist, yaw: Math.PI };
    if (MAP_BLUEPRINT[r]?.[c - 1] === '#') return { x: -dist, z: 0, yaw: Math.PI / 2 };
    if (MAP_BLUEPRINT[r]?.[c + 1] === '#') return { x: dist, z: 0, yaw: -Math.PI / 2 };
    return { x: 0, z: 0, yaw: 0 };
  }

  _buildLocker(pos, r, c) {
    const { x: dirX, z: dirZ, yaw } = this._wallFlushTransform(r, c, 0.45);

    const lockerGroup = new THREE.Group();
    lockerGroup.position.set(pos.x + dirX, 0, pos.z + dirZ);
    lockerGroup.rotation.y = yaw;

    const mat = new THREE.MeshStandardMaterial({ color: 0x2b3438, roughness: 0.6, metalness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.3, 0.9), mat);
    body.position.y = 1.15;
    body.castShadow = true;
    lockerGroup.add(body);

    // Dark recessed door slot visual
    const slitMat = new THREE.MeshBasicMaterial({ color: 0x050607 });
    for (let i = 0; i < 4; i++) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.04), slitMat);
      slit.position.set(0, 1.7 + i * 0.09, 0.45);
      lockerGroup.add(slit);
    }

    this.group.add(lockerGroup);

    const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const lockerObj = {
      type: 'locker',
      pos: lockerGroup.position.clone(),
      exitPos: lockerGroup.position.clone().addScaledVector(forward, 1.1),
      lookDir: forward.clone(),
      mesh: body
    };
    body.userData.interactable = lockerObj;
    this.raycastTargets.push(body);
    this.lockers.push(lockerObj);

    // Solid collider for hiding locker body
    const rotated = Math.abs(Math.sin(yaw)) > 0.5;
    const halfX = rotated ? 0.45 : 0.525;
    const halfZ = rotated ? 0.525 : 0.45;
    this.solidBoxes.push({
      minX: lockerGroup.position.x - halfX,
      maxX: lockerGroup.position.x + halfX,
      minZ: lockerGroup.position.z - halfZ,
      maxZ: lockerGroup.position.z + halfZ
    });
  }

  _buildFuse(pos) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.9, pos.z);

    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.72, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x2a2520, roughness: 0.85 })
    );
    crate.position.y = -0.54;
    group.add(crate);

    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0xffa833, emissive: 0xd96600, emissiveIntensity: 1.2, roughness: 0.3, metalness: 0.7 })
    );
    cyl.rotation.z = Math.PI / 2;
    cyl.position.y = -0.09;
    group.add(cyl);

    this.group.add(group);
    const item = { type: 'fuse', collected: false, pos: pos.clone(), mesh: group, spinMesh: cyl };
    cyl.userData.interactable = item;
    crate.userData.interactable = item;
    this.raycastTargets.push(cyl, crate);
    this.fuses.push(item);
  }

  _buildBattery(pos) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.78, pos.z);

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.68, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.8 })
    );
    table.position.y = -0.44;
    group.add(table);

    const bat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0x45e88c, emissive: 0x168042, emissiveIntensity: 1.1, metalness: 0.5 })
    );
    group.add(bat);

    this.group.add(group);
    const item = { type: 'battery', collected: false, pos: pos.clone(), mesh: group, spinMesh: bat };
    bat.userData.interactable = item;
    table.userData.interactable = item;
    this.raycastTargets.push(bat, table);
    this.batteries.push(item);
  }

  _buildNote(pos, noteData) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.76, pos.z);

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.72, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x26211d, roughness: 0.88 })
    );
    desk.position.y = -0.4;
    group.add(desk);

    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.02, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xe6decb, emissive: 0x3b352a })
    );
    paper.rotation.y = 0.35;
    group.add(paper);

    this.group.add(group);
    const item = { type: 'note', pos: pos.clone(), mesh: group, noteData, read: false };
    paper.userData.interactable = item;
    desk.userData.interactable = item;
    this.raycastTargets.push(paper, desk);
    this.notes.push(item);
  }

  _buildGurney(pos, yaw = 0.18) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = yaw;
    const metal = new THREE.MeshStandardMaterial({ color: 0x52585e, metalness: 0.78, roughness: 0.35 });
    const mattress = new THREE.MeshStandardMaterial({ color: 0x8d8980, roughness: 0.9 });
    const blood = new THREE.MeshStandardMaterial({ color: 0x4d060b, roughness: 0.25 });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 2.05), metal);
    frame.position.y = 0.72;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 1.98), mattress);
    pad.position.y = 0.82;
    pad.castShadow = true;
    const stain = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 0.68), blood);
    stain.position.set(0.08, 0.895, -0.15);

    [[-0.38, -0.88], [0.38, -0.88], [-0.38, 0.88], [0.38, 0.88]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), metal);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    });
    g.add(frame, pad, stain);
    this.group.add(g);
  }

  _buildWheelchair(pos, yaw = 0) {
    const w = new THREE.Group();
    w.position.copy(pos);
    w.rotation.y = yaw;
    const metal = new THREE.MeshStandardMaterial({ color: 0x4b5056, metalness: 0.8, roughness: 0.38 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x1d1a19, roughness: 0.85 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.52), seatMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.06), seatMat);
    back.position.set(0, 0.76, -0.24);
    back.rotation.x = -0.1;

    [-0.31, 0.31].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 20), metal);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(wx, 0.3, -0.05);
      w.add(wheel);
    });
    w.add(seat, back);
    this.group.add(w);
  }

  _buildIVStand(pos) {
    const s = new THREE.Group();
    s.position.copy(pos);
    const metal = new THREE.MeshStandardMaterial({ color: 0x6c7278, metalness: 0.85, roughness: 0.28 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.95, 8), metal);
    pole.position.y = 0.98;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 5), metal);
    base.position.y = 0.03;
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.22, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x6b1018, roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    bag.position.set(0.14, 1.72, 0);
    s.add(pole, base, bag);
    this.group.add(s);
  }

  _buildCabinet(pos, yaw = 0) {
    const c = new THREE.Group();
    c.position.copy(pos);
    c.rotation.y = yaw;
    const mat = new THREE.MeshStandardMaterial({ color: 0x353a3f, metalness: 0.55, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.55, 0.65), mat);
    body.position.y = 0.775;
    c.add(body);
    const drawerMat = new THREE.MeshStandardMaterial({ color: 0x22262a, metalness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.04), drawerMat);
      d.position.set(0, 0.24 + i * 0.36, 0.33);
      c.add(d);
    }
    this.group.add(c);
  }

  _buildEmergencySign(pos) {
    const signGroup = new THREE.Group();
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.24, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xcc1824 })
    );
    sign.position.set(pos.x, WALL_HEIGHT - 0.55, pos.z);
    signGroup.add(sign);

    const rodMat = new THREE.MeshStandardMaterial({ color: 0x25282c, metalness: 0.8, roughness: 0.4 });
    [-0.26, 0.26].forEach((ox) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 6), rodMat);
      rod.position.set(pos.x + ox, WALL_HEIGHT - 0.22, pos.z);
      signGroup.add(rod);
    });
    this.group.add(signGroup);
  }

  async loadOnlineEnvironmentModels(onProgress) {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('./assets/draco/');
    loader.setDRACOLoader(draco);

    // 28 rich local map placements across all wings (all grounded on floor, desk, pedestal, or ceiling-mounted)
    const placements = [
      // Skeletons grounded squarely on floor
      { name: '人类骨架标本', url: './assets/models/skeleton.glb', pos: this.cellToWorld(6, 15).add(new THREE.Vector3(0.9, 0, -0.8)), height: 1.78, rotY: -0.65 },
      { name: '隔离室骨架', url: './assets/models/skeleton.glb', pos: this.cellToWorld(2, 1).add(new THREE.Vector3(-0.9, 0, 0.8)), height: 1.75, rotY: 0.9 },
      { name: '北翼走廊骨架', url: './assets/models/skeleton.glb', pos: this.cellToWorld(1, 10).add(new THREE.Vector3(-1.2, 0, 0.5)), height: 1.8, rotY: 1.2 },

      // Skulls flush on N desks (top at y=0.72) & floor
      { name: '白骨骷髅', url: './assets/models/ScatteringSkull.glb', pos: this.cellToWorld(18, 2).add(new THREE.Vector3(0.18, 0.72, 0.1)), height: 0.34, rotY: 0.5 },
      { name: '冷库骷髅头', url: './assets/models/ScatteringSkull.glb', pos: this.cellToWorld(6, 2).add(new THREE.Vector3(-0.18, 0.72, -0.1)), height: 0.35, rotY: -0.4 },
      { name: '祭坛骷髅头', url: './assets/models/ScatteringSkull.glb', pos: this.cellToWorld(14, 15).add(new THREE.Vector3(0.5, 0, -0.6)), height: 0.38, rotY: 2.1 },

      // Lanterns (floor) & industrial ceiling lamps (flush against ceiling y=3.5)
      { name: '生锈提灯', url: './assets/models/Lantern.glb', pos: this.cellToWorld(17, 9).add(new THREE.Vector3(-1.1, 0, -1.0)), height: 0.62, rotY: 0.4, pointLightColor: 0xff8c38, pointLightIntensity: 4.5 },
      { name: '走廊旧提灯', url: './assets/models/Lantern.glb', pos: this.cellToWorld(9, 1).add(new THREE.Vector3(-1.0, 0, -0.9)), height: 0.62, rotY: -0.8 },
      { name: '工业吊灯', url: './assets/models/AnisotropyBarnLamp.glb', pos: this.cellToWorld(16, 10).add(new THREE.Vector3(0, WALL_HEIGHT - 0.58, 0)), height: 0.58, rotY: 0.2, ceilingRod: true, pointLightColor: 0xd9e8dc, pointLightIntensity: 6.5 },
      { name: '北廊工业吊灯', url: './assets/models/AnisotropyBarnLamp.glb', pos: this.cellToWorld(3, 10).add(new THREE.Vector3(0, WALL_HEIGHT - 0.58, 0)), height: 0.58, rotY: 1.57, ceilingRod: true },
      { name: '彩色玻璃旧台灯', url: './assets/models/StainedGlassLamp/StainedGlassLamp.gltf', pos: this.cellToWorld(18, 18).add(new THREE.Vector3(0.18, 0.72, -0.12)), height: 0.45, rotY: 0.2 },

      // Chairs, sofas & cold storage (floor y=0)
      { name: '走廊旧扶手椅', url: './assets/models/SheenChair.glb', pos: this.cellToWorld(10, 9).add(new THREE.Vector3(-0.8, 0, 0.6)), height: 0.98, rotY: 2.35 },
      { name: '病房旧扶手椅', url: './assets/models/SheenChair.glb', pos: this.cellToWorld(5, 5).add(new THREE.Vector3(0.8, 0, -0.8)), height: 0.98, rotY: -1.1 },
      { name: '冷库大型标本柜', url: './assets/models/CommercialRefrigerator.glb', pos: this.cellToWorld(5, 16).add(new THREE.Vector3(1.1, 0, -1.1)), height: 2.15, rotY: -1.57, pointLightColor: 0x77b8d4, pointLightIntensity: 3.5 },
      { name: '停尸房冷藏柜', url: './assets/models/CommercialRefrigerator.glb', pos: this.cellToWorld(13, 19).add(new THREE.Vector3(0.8, 0, 0.9)), height: 2.15, rotY: 3.14 },
      { name: '候诊区腐朽皮沙发', url: './assets/models/SheenWoodLeatherSofa.glb', pos: this.cellToWorld(17, 7).add(new THREE.Vector3(-0.3, 0, -0.8)), height: 2.1, rotY: 0.25 },
      { name: '档案室旧扶手椅', url: './assets/models/SheenChair.glb', pos: this.cellToWorld(10, 17).add(new THREE.Vector3(0.6, 0, 0.5)), height: 1.0, rotY: -2.2 },
      { name: '值班室扶手椅', url: './assets/models/SheenChair.glb', pos: this.cellToWorld(17, 13).add(new THREE.Vector3(-0.7, 0, 0.8)), height: 1.0, rotY: 0.8 },

      // Cameras, busts, helmets, radio, cloth & props (flush on desks or dedicated pedestals)
      { name: '古董监控相机', url: './assets/models/AntiqueCamera.glb', pos: this.cellToWorld(10, 18).add(new THREE.Vector3(-0.15, 0.72, 0.12)), height: 0.48, rotY: -1.4 },
      { name: '诡异人头标本', url: './assets/models/LeePerrySmith.glb', pos: this.cellToWorld(2, 10).add(new THREE.Vector3(1.1, 0.92, -0.9)), height: 0.48, rotY: 0.8, pedestalHeight: 0.92 },
      { name: '外科人头标本', url: './assets/models/LeePerrySmith.glb', pos: this.cellToWorld(14, 1).add(new THREE.Vector3(-0.9, 0.78, 0.8)), height: 0.5, rotY: 0.4, pedestalHeight: 0.78 },
      { name: '破损防护面甲标本', url: './assets/models/DamagedHelmet.glb', pos: this.cellToWorld(14, 2).add(new THREE.Vector3(-0.85, 0.72, 0.75)), height: 0.42, rotY: 0.6, pedestalHeight: 0.72 },
      { name: '防毒飞行头盔', url: './assets/models/FlightHelmet/FlightHelmet.gltf', pos: this.cellToWorld(10, 2).add(new THREE.Vector3(-0.9, 0.74, 0.8)), height: 0.45, rotY: -0.6, pedestalHeight: 0.74 },
      { name: '废弃老式录音机', url: './assets/models/BoomBox.glb', pos: this.cellToWorld(18, 14).add(new THREE.Vector3(-0.9, 0.72, -0.8)), height: 0.42, rotY: 0.45, pedestalHeight: 0.72 },
      { name: '余烬祭坛盆', url: './assets/models/PotOfCoals.glb', pos: this.cellToWorld(2, 9).add(new THREE.Vector3(-0.9, 0, -0.9)), height: 0.6, rotY: 0.0 },
      { name: '染血布幔', url: './assets/models/SheenCloth/SheenCloth.gltf', pos: this.cellToWorld(7, 17).add(new THREE.Vector3(0.8, 0.74, -0.4)), height: 0.65, rotY: 0.3, pedestalHeight: 0.74 },
      { name: '仓储木箱', url: './assets/models/BoxTextured.glb', pos: this.cellToWorld(19, 1).add(new THREE.Vector3(-0.9, 0, 0.9)), height: 0.9, rotY: 0.2 },
      { name: '暗影人形假人', url: './assets/models/RiggedFigure.glb', pos: this.cellToWorld(1, 18).add(new THREE.Vector3(0.9, 0, -0.9)), height: 1.88, rotY: -2.5 }
    ];

    const assetCache = new Map();
    const loadCachedGltf = (url) => {
      if (!assetCache.has(url)) {
        assetCache.set(url, loader.loadAsync(url));
      }
      return assetCache.get(url);
    };

    let loadedCount = 0;
    let nextIdx = 0;
    const worker = async () => {
      while (nextIdx < placements.length) {
        const item = placements[nextIdx++];
        try {
          let gltf;
          try {
            gltf = await loadCachedGltf(item.url);
          } catch {
            assetCache.delete(item.url);
            gltf = await loadCachedGltf(item.url);
          }
          const root = cloneSkinned(gltf.scene);
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const scale = item.height / Math.max(size.y, size.x, size.z, 0.001);
          root.scale.multiplyScalar(scale);
          root.updateMatrixWorld(true);

          const scaledBox = new THREE.Box3().setFromObject(root);
          const scaledCenter = new THREE.Vector3();
          scaledBox.getCenter(scaledCenter);
          root.position.x -= scaledCenter.x;
          root.position.z -= scaledCenter.z;
          root.position.y -= scaledBox.min.y;

          root.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = false;
              c.receiveShadow = true;
              if (c.material) {
                const convertMat = (m) => {
                  if (m.isMeshPhysicalMaterial) {
                    const std = new THREE.MeshStandardMaterial({
                      color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
                      map: m.map || null,
                      normalMap: m.normalMap || null,
                      normalScale: m.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
                      roughness: m.roughness ?? 0.7,
                      roughnessMap: m.roughnessMap || null,
                      metalness: m.metalness ?? 0.0,
                      metalnessMap: m.metalnessMap || null,
                      aoMap: m.aoMap || null,
                      aoMapIntensity: m.aoMapIntensity ?? 1.0,
                      emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
                      emissiveMap: m.emissiveMap || null,
                      emissiveIntensity: m.emissiveIntensity ?? 1.0,
                      alphaMap: m.alphaMap || null,
                      transparent: Boolean(m.transparent && !m.transmission),
                      opacity: m.opacity ?? 1.0,
                      alphaTest: m.alphaTest ?? 0,
                      side: m.side ?? THREE.FrontSide,
                      vertexColors: Boolean(m.vertexColors)
                    });
                    m.dispose();
                    return std;
                  }
                  if (m.transmission) {
                    m.transmission = 0;
                    m.transparent = false;
                    m.needsUpdate = true;
                  }
                  return m;
                };
                if (Array.isArray(c.material)) {
                  c.material = c.material.map(convertMat);
                } else {
                  c.material = convertMat(c.material);
                }
              }
            }
          });

          const holder = new THREE.Group();
          holder.add(root);
          holder.position.copy(item.pos);
          holder.rotation.y = item.rotY || 0;
          if (item.rotX) holder.rotation.x = item.rotX;

          let stand = null;
          if (item.pedestalHeight) {
            stand = new THREE.Mesh(
              new THREE.BoxGeometry(0.68, item.pedestalHeight, 0.68),
              new THREE.MeshStandardMaterial({ color: 0x262320, roughness: 0.86 })
            );
            stand.position.set(item.pos.x, item.pedestalHeight / 2, item.pos.z);
            stand.receiveShadow = true;
            this.group.add(stand);
          }

          let rod = null;
          if (item.ceilingRod) {
            rod = new THREE.Mesh(
              new THREE.CylinderGeometry(0.018, 0.018, item.height + 0.12, 6),
              new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.8, roughness: 0.4 })
            );
            rod.position.set(item.pos.x, WALL_HEIGHT - (item.height + 0.12) / 2, item.pos.z);
            this.group.add(rod);
          }

          if (item.pointLightColor) {
            const pLight = new THREE.PointLight(item.pointLightColor, item.pointLightIntensity || 4.0, 9, 1.3);
            pLight.position.y = item.height * 0.7;
            holder.add(pLight);
            this.distanceCulledLights.push({ light: pLight, pos: item.pos.clone() });
          }

          this.group.add(holder);
          this.culledProps.push({ holder, stand, rod, pos: item.pos.clone() });
          loadedCount++;
          if (onProgress) onProgress(loadedCount, placements.length, item.name);
        } catch {
          // Graceful skip if network/CDN unavailable
        }
      }
    };
    await Promise.all(Array.from({ length: 4 }, () => worker()));
    return loadedCount;
  }

  _buildBreakerPanel(pos, r, c) {
    const { x: dirX, z: dirZ, yaw } = this._wallFlushTransform(r, c, 0.225);
    const panelGroup = new THREE.Group();
    panelGroup.position.set(pos.x + dirX, 0, pos.z + dirZ);
    panelGroup.rotation.y = yaw;

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.5, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x2f353a, metalness: 0.75, roughness: 0.45 })
    );
    box.position.set(0, 0.75, 0);
    panelGroup.add(box);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2233 })
    );
    led.position.set(0, 1.25, 0.25);
    panelGroup.add(led);

    const pLight = new THREE.PointLight(0xff2233, 1.3, 5.5);
    pLight.position.set(0, 1.25, 0.5);
    panelGroup.add(pLight);

    this.group.add(panelGroup);

    const panelWorldPos = panelGroup.position.clone();
    this.breakerPanel = {
      type: 'breaker',
      pos: panelWorldPos,
      mesh: box,
      led,
      light: pLight,
      activated: false
    };
    box.userData.interactable = this.breakerPanel;
    this.raycastTargets.push(box);
    this.distanceCulledLights.push({ light: pLight, pos: panelWorldPos });

    // Solid collider for the main breaker panel
    const rotated = Math.abs(Math.sin(yaw)) > 0.5;
    const halfX = rotated ? 0.225 : 0.55;
    const halfZ = rotated ? 0.55 : 0.225;
    this.solidBoxes.push({
      minX: panelWorldPos.x - halfX,
      maxX: panelWorldPos.x + halfX,
      minZ: panelWorldPos.z - halfZ,
      maxZ: panelWorldPos.z + halfZ
    });
  }

  _buildExitElevator(pos) {
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x3b4046, metalness: 0.8, roughness: 0.4 });
    const gate = new THREE.Mesh(new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE), gateMat);
    gate.position.set(pos.x, WALL_HEIGHT / 2, pos.z);
    this.group.add(gate);

    const beacon = new THREE.PointLight(0xff1e2d, 2.8, 10);
    beacon.position.set(pos.x, WALL_HEIGHT - 0.5, pos.z + CELL_SIZE * 0.56);
    this.group.add(beacon);

    this.exitDoor = {
      type: 'exit',
      pos: pos.clone(),
      mesh: gate,
      unlocked: false
    };
    this.exitLight = beacon;
    gate.userData.interactable = this.exitDoor;
    this.raycastTargets.push(gate);
    this.distanceCulledLights.push({ light: beacon, pos: pos.clone() });
  }

  unlockExit() {
    if (!this.breakerPanel || !this.exitDoor) return;
    this.breakerPanel.activated = true;
    this.breakerPanel.led.material.color.setHex(0x39e67a);
    this.breakerPanel.light.color.setHex(0x39e67a);

    this.exitDoor.unlocked = true;
    this.exitLight.color.setHex(0x39e67a);
    this.exitLight.intensity = 3.2;
  }

  spawnCustomProp(propInstance, worldPos) {
    propInstance.position.copy(worldPos);
    propInstance.position.y = 0;
    this.group.add(propInstance);
    this.customProps.push(propInstance);
  }

  applyTheme(theme, fogMultiplier = 1.0) {
    const themes = {
      abyss: { bg: 0x030407, fog: 0x030407, density: 0.088, amb: 0x242c36 },
      crimson: { bg: 0x0a0205, fog: 0x0e0306, density: 0.085, amb: 0x36141a },
      asylum: { bg: 0x030705, fog: 0x040907, density: 0.082, amb: 0x1f3026 }
    };
    const t = themes[theme] || themes.abyss;
    this.baseFogDensity = t.density * fogMultiplier;
    this.baseAmbientColor = t.amb;
    this.scene.background = new THREE.Color(t.bg);
    this.scene.fog = new THREE.FogExp2(t.fog, this.baseFogDensity);
    if (!this.ambientLight) {
      this.ambientLight = new THREE.AmbientLight(t.amb, 0.72);
      this.scene.add(this.ambientLight);
    } else {
      this.ambientLight.color.setHex(t.amb);
      this.ambientLight.intensity = 0.72;
    }
  }

  setNightVisionVisual(active) {
    if (!this.ambientLight || !this.scene.fog) return;
    if (active) {
      this.ambientLight.color.setHex(0x389e60);
      this.ambientLight.intensity = 1.95;
      this.scene.fog.density = (this.baseFogDensity || 0.088) * 0.45;
    } else {
      this.ambientLight.color.setHex(this.baseAmbientColor || 0x242c36);
      this.ambientLight.intensity = 0.72;
      this.scene.fog.density = this.baseFogDensity || 0.088;
    }
  }

  setQualityCulling(mode) {
    if (mode === 'fast') {
      this.propCullDistSq = 196;   // 14m
      this.lightCullDistSq = 100;  // 10m
      this.maxCeilingLights = 1;
    } else if (mode === 'high') {
      this.propCullDistSq = 484;   // 22m
      this.lightCullDistSq = 256;  // 16m
      this.maxCeilingLights = 2;
    } else {
      this.propCullDistSq = 324;   // 18m
      this.lightCullDistSq = 196;  // 14m
      this.maxCeilingLights = 2;
    }
  }

  update(dt, elapsed, monsterPos, playerPos = null) {
    // Animate doors smoothly
    for (const d of this.doors) {
      if (Math.abs(d.targetAngle - d.currentAngle) > 0.002) {
        d.currentAngle += (d.targetAngle - d.currentAngle) * Math.min(1, dt * 7);
        d.hinge.rotation.y = d.currentAngle;
      }
    }

    // Spin uncollected pickups slightly
    for (const f of this.fuses) {
      if (!f.collected) f.spinMesh.rotation.x += dt * 1.5;
    }
    for (const b of this.batteries) {
      if (!b.collected) b.spinMesh.rotation.y += dt * 1.8;
    }

    // Distance-cull high-poly environment props and static landmark lights
    if (playerPos) {
      for (const prop of this.culledProps) {
        const vis = prop.pos.distanceToSquared(playerPos) < this.propCullDistSq;
        prop.holder.visible = vis;
        if (prop.stand) prop.stand.visible = vis;
        if (prop.rod) prop.rod.visible = vis;
      }
      for (const item of this.distanceCulledLights) {
        item.light.visible = item.pos.distanceToSquared(playerPos) < this.lightCullDistSq;
      }
    }

    // Pool only the 2 closest ceiling fluorescent lights to keep WebGL shader fast
    const nearest = [];
    let nearCeilingFlickered = false;
    for (const fl of this.flickerLights) {
      const distM = monsterPos ? fl.pos.distanceTo(monsterPos) : 99;
      const wasVisible = fl.fixture.visible;
      let intensity = fl.baseIntensity;
      if (distM < 10) {
        intensity = Math.random() > 0.35 ? 0 : fl.baseIntensity * 1.4;
        fl.fixture.visible = intensity > 0.05;
      } else if (fl.flickers) {
        const wave = Math.sin(elapsed * 7.5 + fl.seed) * Math.sin(elapsed * 21 + fl.seed);
        if (wave > 0.72) {
          intensity = 0.08;
          fl.fixture.visible = false;
        } else {
          fl.fixture.visible = true;
        }
      }
      if (playerPos) {
        const dSq = fl.pos.distanceToSquared(playerPos);
        if (dSq < 100 && fl.fixture.visible !== wasVisible) {
          nearCeilingFlickered = true;
        }
        if (dSq < 225) {
          nearest.push({ fl, dSq, intensity });
        }
      }
    }

    nearest.sort((a, b) => a.dSq - b.dSq);
    for (let i = 0; i < this.ceilingLightPool.length; i++) {
      const pl = this.ceilingLightPool[i];
      if (i < this.maxCeilingLights && i < nearest.length && nearest[i].intensity > 0.05) {
        pl.visible = true;
        pl.position.copy(nearest[i].fl.pos);
        pl.color.setHex(nearest[i].fl.color);
        pl.intensity = nearest[i].intensity;
      } else {
        pl.visible = false;
      }
    }
    return { ceilingFlickered: nearCeilingFlickered };
  }

  isWalkable(r, c) {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) return false;
    return this.grid[r][c] === 0;
  }

  _pushCircleOutAABB(pos, radius, minX, maxX, minZ, maxZ) {
    const closestX = Math.max(minX, Math.min(pos.x, maxX));
    const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < radius * radius) {
      if (distSq > 0.000001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        pos.x += (dx / dist) * overlap;
        pos.z += (dz / dist) * overlap;
      } else {
        const dLeft = Math.abs(pos.x - minX);
        const dRight = Math.abs(maxX - pos.x);
        const dTop = Math.abs(pos.z - minZ);
        const dBottom = Math.abs(maxZ - pos.z);
        const minD = Math.min(dLeft, dRight, dTop, dBottom);
        if (minD === dLeft) pos.x = minX - radius;
        else if (minD === dRight) pos.x = maxX + radius;
        else if (minD === dTop) pos.z = minZ - radius;
        else pos.z = maxZ + radius;
      }
    }
  }

  // Circle-vs-grid & solid-props collision resolution for smooth sliding
  resolveCollision(pos, radius = 0.55, checkDoors = true) {
    const minC = Math.floor((pos.x - radius) / CELL_SIZE + this.cols / 2);
    const maxC = Math.floor((pos.x + radius) / CELL_SIZE + this.cols / 2);
    const minR = Math.floor((pos.z - radius) / CELL_SIZE + this.rows / 2);
    const maxR = Math.floor((pos.z + radius) / CELL_SIZE + this.rows / 2);

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (this.isWalkable(r, c)) continue;
        const cellCenter = this.cellToWorld(r, c);
        const half = CELL_SIZE / 2;
        this._pushCircleOutAABB(
          pos,
          radius,
          cellCenter.x - half,
          cellCenter.x + half,
          cellCenter.z - half,
          cellCenter.z + half
        );
      }
    }

    // Solid door side walls, hiding lockers, and breaker cabinet
    for (const b of this.solidBoxes) {
      this._pushCircleOutAABB(pos, radius, b.minX, b.maxX, b.minZ, b.maxZ);
    }

    // Closed or barely-opened doors
    if (checkDoors) {
      for (const d of this.doors) {
        if (d.isOpen && Math.abs(d.currentAngle) > 0.55) continue;
        if (d.horizontal) {
          this._pushCircleOutAABB(pos, radius, d.pos.x - 0.85, d.pos.x + 0.85, d.pos.z - 0.12, d.pos.z + 0.12);
        } else {
          this._pushCircleOutAABB(pos, radius, d.pos.x - 0.12, d.pos.x + 0.12, d.pos.z - 0.85, d.pos.z + 0.85);
        }
      }
    }
  }

  hasLineOfSight(fromPos, toPos) {
    const dist = fromPos.distanceTo(toPos);
    const steps = Math.ceil(dist / 0.6);
    const dir = new THREE.Vector3().subVectors(toPos, fromPos).divideScalar(Math.max(1, steps));
    const probe = fromPos.clone();
    for (let i = 1; i < steps; i++) {
      probe.add(dir);
      const { r, c } = this.worldToCell(probe);
      if (!this.isWalkable(r, c)) return false;
    }
    return true;
  }

  // BFS grid pathfinding from startWorld to targetWorld
  findPath(startWorld, targetWorld) {
    const start = this.worldToCell(startWorld);
    const goal = this.worldToCell(targetWorld);
    if (start.r === goal.r && start.c === goal.c) return [targetWorld.clone()];

    const key = (r, c) => `${r},${c}`;
    const queue = [start];
    const visited = new Set([key(start.r, start.c)]);
    const parent = new Map();

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let found = false;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.r === goal.r && cur.c === goal.c) {
        found = true;
        break;
      }
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        const k = key(nr, nc);
        if (!visited.has(k) && this.isWalkable(nr, nc)) {
          visited.add(k);
          parent.set(k, cur);
          queue.push({ r: nr, c: nc });
        }
      }
    }

    if (!found) return [targetWorld.clone()];

    const path = [];
    let curr = goal;
    while (curr && !(curr.r === start.r && curr.c === start.c)) {
      path.push(this.cellToWorld(curr.r, curr.c));
      curr = parent.get(key(curr.r, curr.c));
    }
    path.reverse();
    return path;
  }

  getRandomWalkablePos(minDistFrom = null, minDist = 12) {
    for (let i = 0; i < 40; i++) {
      const pick = this.walkableCells[Math.floor(Math.random() * this.walkableCells.length)];
      if (!minDistFrom || pick.pos.distanceTo(minDistFrom) >= minDist) {
        return pick.pos.clone();
      }
    }
    return this.walkableCells[0].pos.clone();
  }

  /** Pick a distant walkable cell in the direction away from threatPos so retreating never routes back past the player. */
  getRetreatWalkablePos(myPos, threatPos) {
    const awayX = myPos.x - threatPos.x;
    const awayZ = myPos.z - threatPos.z;
    const awayLen = Math.hypot(awayX, awayZ);
    const dirX = awayLen > 0.01 ? awayX / awayLen : 1;
    const dirZ = awayLen > 0.01 ? awayZ / awayLen : 0;

    const candidates = [];
    for (const pick of this.walkableCells) {
      const dx = pick.pos.x - myPos.x;
      const dz = pick.pos.z - myPos.z;
      const moveLen = Math.hypot(dx, dz);
      const threatDist = pick.pos.distanceTo(threatPos);
      const dot = moveLen > 0.1 ? (dx / moveLen) * dirX + (dz / moveLen) * dirZ : -1;
      let score = threatDist + (dot > 0 ? dot * 14 : -18);
      if (moveLen < 4) score -= 22;
      if (threatDist < 12) score -= (12 - threatDist) * 2.5;
      candidates.push({ pos: pick.pos, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    const top = candidates.slice(0, Math.min(4, candidates.length));
    return top[Math.floor(Math.random() * top.length)].pos.clone();
  }
}
