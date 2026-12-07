import * as THREE from 'three';

export const BUILTIN_ENTITY_PRESETS = {
  stalker_pale: {
    id: 'stalker_pale',
    name: '苍白瘦长人 (内置程序实体)',
    ai: 'stalker',
    voice: 'growl',
    material: 'original',
    twitch: 0.7,
    eyes: true,
    eyeY: 0.88,
    eyeZ: 0.18,
    targetHeight: 2.35
  },
  nurse_faceless: {
    id: 'nurse_faceless',
    name: '无面值班护士 (内置程序实体)',
    ai: 'hunter',
    voice: 'scrape',
    material: 'original',
    twitch: 0.85,
    eyes: false,
    eyeY: 0.86,
    eyeZ: 0.18,
    targetHeight: 1.88
  },
  shadow_arachnid: {
    id: 'shadow_arachnid',
    name: '多眼暗影爬行体 (内置程序实体)',
    ai: 'crawler',
    voice: 'chitter',
    material: 'original',
    twitch: 0.55,
    eyes: true,
    eyeY: 0.58,
    eyeZ: 0.46,
    targetHeight: 1.25
  }
};

export function createProceduralEntity(presetId = 'stalker_pale') {
  const root = new THREE.Group();
  root.name = `procedural_${presetId}`;
  const parts = {};

  if (presetId === 'nurse_faceless') {
    const soiledMat = new THREE.MeshStandardMaterial({ color: 0xbdb6ad, roughness: 0.88, metalness: 0.05 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d8681, roughness: 0.72 });
    const bloodMat = new THREE.MeshStandardMaterial({ color: 0x5c060d, roughness: 0.35, metalness: 0.1 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x777d85, roughness: 0.35, metalness: 0.85 });

    // Lower skirt
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 0.92, 10), soiledMat);
    skirt.position.y = 0.52;
    skirt.castShadow = true;
    root.add(skirt);

    // Blood stain apron
    const stain = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.55, 0.25), bloodMat);
    stain.position.set(0, 0.85, 0.09);
    root.add(stain);

    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.58, 10), soiledMat);
    torso.position.y = 1.22;
    torso.castShadow = true;
    root.add(torso);
    parts.torso = torso;

    // Head group (tilted twisted neck)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.56, 0.02);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), skinMat);
    head.scale.set(0.88, 1.18, 0.92);
    headGroup.add(head);

    // Nurse cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), soiledMat);
    cap.position.set(0, 0.16, -0.02);
    headGroup.add(cap);

    // Jagged mouth gash (no eyes!)
    const gash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.04), bloodMat);
    gash.position.set(0, -0.04, 0.12);
    gash.rotation.z = -0.18;
    headGroup.add(gash);

    headGroup.rotation.z = 0.42;
    root.add(headGroup);
    parts.head = headGroup;

    // Arms + rusted bone saw
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.68, 8), skinMat);
    leftArm.position.set(-0.22, 1.16, 0.08);
    leftArm.rotation.x = -0.45;
    leftArm.rotation.z = 0.18;
    root.add(leftArm);
    parts.leftArm = leftArm;

    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.22, 1.44, 0);
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.68, 8), skinMat);
    rightArm.position.set(0, -0.32, 0.12);
    rightArm.rotation.x = -0.65;
    rightArmGroup.add(rightArm);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.08), metalMat);
    blade.position.set(0, -0.56, 0.36);
    blade.rotation.x = Math.PI / 2.4;
    rightArmGroup.add(blade);
    root.add(rightArmGroup);
    parts.rightArm = rightArmGroup;
  } else if (presetId === 'shadow_arachnid') {
    const voidMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.82, metalness: 0.15 });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0x1a090d, roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), voidMat);
    body.scale.set(1.0, 0.7, 1.55);
    body.position.set(0, 0.56, 0);
    body.castShadow = true;
    root.add(body);
    parts.torso = body;

    const head = new THREE.Group();
    head.position.set(0, 0.62, 0.5);
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), voidMat);
    head.add(skull);

    // 5 extra cluster eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });
    const eyeOffsets = [
      [-0.08, 0.07, 0.18, 0.032],
      [0.08, 0.07, 0.18, 0.032],
      [0, 0.12, 0.16, 0.024],
      [-0.13, 0.01, 0.14, 0.02],
      [0.13, 0.01, 0.14, 0.02]
    ];
    eyeOffsets.forEach(([x, y, z, r]) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 8), eyeMat);
      e.position.set(x, y, z);
      head.add(e);
    });
    root.add(head);
    parts.head = head;

    // 6 jagged arachnid legs
    parts.legs = [];
    for (let i = 0; i < 6; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2) - 1;
      const legPivot = new THREE.Group();
      legPivot.position.set(side * 0.25, 0.55, row * 0.35);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.7, 6), spineMat);
      upper.position.set(side * 0.28, 0.22, 0);
      upper.rotation.z = side * -0.95;
      legPivot.add(upper);

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.012, 0.85, 6), voidMat);
      lower.position.set(side * 0.58, -0.22, 0);
      lower.rotation.z = side * 0.28;
      legPivot.add(lower);

      root.add(legPivot);
      parts.legs.push(legPivot);
    }
  } else {
    // Pale Lanky Stalker (default)
    const paleMat = new THREE.MeshStandardMaterial({ color: 0x9b958f, roughness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0b0e, roughness: 0.92 });
    const cavityMat = new THREE.MeshBasicMaterial({ color: 0x010101 });

    // Elongated thin legs
    const legGeo = new THREE.CylinderGeometry(0.042, 0.028, 1.15, 8);
    const leftLeg = new THREE.Mesh(legGeo, darkMat);
    leftLeg.position.set(-0.13, 0.57, 0);
    const rightLeg = new THREE.Mesh(legGeo, darkMat);
    rightLeg.position.set(0.13, 0.57, 0);
    root.add(leftLeg, rightLeg);
    parts.legs = [leftLeg, rightLeg];

    // Hunched ribcage torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.11, 0.82, 9), paleMat);
    torso.position.set(0, 1.5, 0.03);
    torso.rotation.x = 0.14;
    torso.castShadow = true;
    root.add(torso);
    parts.torso = torso;

    // Tattered dark shroud
    const shroud = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 8, 1, true), darkMat);
    shroud.position.set(0, 1.15, 0);
    root.add(shroud);

    // Elongated skull head
    const head = new THREE.Group();
    head.position.set(0, 2.04, 0.12);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), paleMat);
    cranium.scale.set(0.84, 1.38, 0.95);
    head.add(cranium);

    // Sunken black eye sockets + wide jaw slit
    const leftSocket = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), cavityMat);
    leftSocket.position.set(-0.055, 0.03, 0.115);
    const rightSocket = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), cavityMat);
    rightSocket.position.set(0.055, 0.03, 0.115);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.06), cavityMat);
    jaw.position.set(0, -0.095, 0.1);
    head.add(leftSocket, rightSocket, jaw);
    root.add(head);
    parts.head = head;

    // Unnaturally long drooping arms
    const armGeo = new THREE.CylinderGeometry(0.03, 0.018, 1.25, 7);
    const leftArm = new THREE.Mesh(armGeo, paleMat);
    leftArm.position.set(-0.23, 1.24, 0.08);
    leftArm.rotation.x = -0.18;
    leftArm.rotation.z = 0.08;

    const rightArm = new THREE.Mesh(armGeo, paleMat);
    rightArm.position.set(0.23, 1.24, 0.08);
    rightArm.rotation.x = -0.22;
    rightArm.rotation.z = -0.08;
    root.add(leftArm, rightArm);
    parts.leftArm = leftArm;
    parts.rightArm = rightArm;
  }

  root.userData.proceduralParts = parts;
  return root;
}

export function applyHorrorMaterialPreset(object3D, preset = 'original') {
  if (!object3D) return;
  object3D.traverse((child) => {
    if (!child.isMesh || child.userData.isAttachedHorrorEye) return;
    if (!child.userData.origMaterial) {
      child.userData.origMaterial = child.material;
    }
    if (preset === 'original') {
      child.material = child.userData.origMaterial;
    } else if (preset === 'flesh') {
      child.material = new THREE.MeshStandardMaterial({
        color: 0x4f0a10,
        roughness: 0.28,
        metalness: 0.12,
        emissive: 0x160103
      });
    } else if (preset === 'shadow') {
      child.material = new THREE.MeshStandardMaterial({
        color: 0x050507,
        roughness: 0.95,
        metalness: 0.0
      });
    } else if (preset === 'porcelain') {
      child.material = new THREE.MeshStandardMaterial({
        color: 0xc8c3bc,
        roughness: 0.22,
        metalness: 0.08,
        emissive: 0x090b0c
      });
    }
    child.castShadow = !object3D.userData.disableShadowCast;
    child.receiveShadow = true;
  });
}

export function attachHorrorEyes(wrapperGroup, { enabled = true, heightPct = 0.86, forwardZ = 0.22, color = 0xff1a2b } = {}) {
  // Remove previous attached eyes
  const prev = wrapperGroup.getObjectByName('__horror_eyes__');
  if (prev) wrapperGroup.remove(prev);
  if (!enabled) return;

  const box = new THREE.Box3().setFromObject(wrapperGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const eyeGroup = new THREE.Group();
  eyeGroup.name = '__horror_eyes__';

  const eyeMat = new THREE.MeshBasicMaterial({ color });
  const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);

  const yPos = box.min.y + size.y * heightPct;
  const spread = Math.max(0.055, Math.min(0.14, size.x * 0.16));

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(center.x - spread, yPos, center.z + forwardZ);
  leftEye.userData.isAttachedHorrorEye = true;

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(center.x + spread, yPos, center.z + forwardZ);
  rightEye.userData.isAttachedHorrorEye = true;

  const glow = new THREE.PointLight(color, 0.55, 3.2, 2);
  glow.position.set(center.x, yPos, center.z + forwardZ + 0.08);

  eyeGroup.add(leftEye, rightEye, glow);
  wrapperGroup.add(eyeGroup);
}

export function animateHorrorEntity(entityRoot, elapsed, dt, { twitch = 0.65, hover = 0, state = 'PATROL', mixer = null }) {
  if (!entityRoot) return;

  // Stop-motion horror frame jitter at high twitch
  if (mixer) {
    const speedMult = state === 'CHASE' ? 1.55 : state === 'FREEZE_WATCH' ? 0.02 : 0.95;
    mixer.update(dt * speedMult);
  }

  const inner = entityRoot.userData.modelRoot || entityRoot;
  const parts = inner.userData.proceduralParts;

  const freeze = state === 'FREEZE_WATCH';
  const chasing = state === 'CHASE';

  // Hover & breathing pulse
  const baseHover = hover + (chasing ? Math.sin(elapsed * 16) * 0.03 : Math.sin(elapsed * 2.2) * 0.025);
  inner.position.y = baseHover;

  // Unnatural twitching neck/body snap
  if (twitch > 0.05 && !freeze) {
    const pulse = Math.sin(elapsed * 19.3) * Math.sin(elapsed * 7.1);
    const snap = Math.abs(pulse) > 0.86 ? (Math.random() - 0.5) * twitch * 0.45 : 0;
    inner.rotation.z = Math.sin(elapsed * 2.7) * 0.04 * twitch + snap * 0.5;
    inner.rotation.x = chasing ? 0.16 : Math.sin(elapsed * 1.9) * 0.04;
    if (parts?.head) {
      parts.head.rotation.z = (parts.head.userData.baseRotZ || 0.22) + snap * 1.3;
      parts.head.rotation.y = snap * 0.85;
    }
  } else if (freeze) {
    // Uncanny statue stillness with rare micro-twitch
    if (Math.random() < 0.015 * twitch && parts?.head) {
      parts.head.rotation.z = (Math.random() - 0.5) * 0.7;
    }
  }

  if (parts && !freeze) {
    const walkRate = chasing ? 13 : 5.2;
    if (parts.leftArm) parts.leftArm.rotation.x = -0.25 + Math.sin(elapsed * walkRate) * 0.35;
    if (parts.rightArm) parts.rightArm.rotation.x = -0.35 - Math.sin(elapsed * walkRate) * 0.35;
    if (parts.legs) {
      parts.legs.forEach((leg, idx) => {
        const phase = idx % 2 === 0 ? 1 : -1;
        if (parts.legs.length > 2) {
          leg.rotation.y = Math.sin(elapsed * walkRate * 1.5 + idx) * 0.28;
        } else {
          leg.rotation.x = Math.sin(elapsed * walkRate) * 0.35 * phase;
        }
      });
    }
  }
}
