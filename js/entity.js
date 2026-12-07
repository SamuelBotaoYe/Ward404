import * as THREE from 'three';
import { animateHorrorEntity } from './proceduralModels.js';

export class HorrorEntity {
  constructor(scene, world, audio) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;

    this.group = new THREE.Group();
    this.group.position.copy(world.monsterStart);
    this.scene.add(this.group);

    this.modelWrapper = null;
    this.mixer = null;

    this.config = {
      ai: 'stalker',
      voice: 'growl',
      twitch: 0.65,
      hover: 0,
      aggro: 1.0
    };

    this.state = 'PATROL'; // PATROL | INVESTIGATE | STALK | FREEZE_WATCH | RETREAT | CHASE
    this.targetPos = world.getRandomWalkablePos(this.group.position, 10);
    this.path = [];
    this.repathTimer = 0;
    this.retreatRepathTimer = 0;
    this.stateTimer = 0;
    this.forcedChaseTimer = 0;
    this.teleportCooldown = 14;
    this.stareTimer = 0;
    this.lastSeenPlayerTime = -99;
    this.alertTriggered = false;
  }

  setModelInstance(wrapper, mixer, cfg) {
    if (this.modelWrapper) {
      this.group.remove(this.modelWrapper);
    }
    this.modelWrapper = wrapper;
    this.mixer = mixer;
    this.group.add(wrapper);
    this.applyConfig(cfg);
  }

  applyConfig(cfg) {
    this.config.ai = cfg.ai || 'stalker';
    this.config.voice = cfg.voice || 'growl';
    this.config.twitch = cfg.twitch ?? 0.65;
    this.config.hover = cfg.hover ?? 0;
    if (cfg.aggro !== undefined) this.config.aggro = cfg.aggro;
  }

  resetPosition() {
    this.group.position.copy(this.world.monsterStart);
    this.state = 'PATROL';
    this.path = [];
    this.repathTimer = 0;
    this.retreatRepathTimer = 0;
    this.stateTimer = 0;
    this.forcedChaseTimer = 0;
    this.stareTimer = 0;
    this.alertTriggered = false;
    this.targetPos = this.world.getRandomWalkablePos(this.group.position, 12);
  }

  alertToPosition(pos, urgent = false) {
    this.targetPos.copy(pos);
    this.path = this.world.findPath(this.group.position, this.targetPos);
    if (urgent && this.state !== 'CHASE') {
      this.state = 'INVESTIGATE';
      this.stateTimer = 6.5;
    } else if (this.state === 'PATROL') {
      this.state = 'INVESTIGATE';
      this.stateTimer = 5.0;
    }
  }

  update(dt, elapsed, playerState) {
    const {
      pos: playerPos,
      forward: playerForward,
      flashlightOn,
      isHiding,
      holdingBreath,
      noiseLevel,
      fusesInstalled
    } = playerState;

    const myPos = this.group.position;
    const toPlayer = new THREE.Vector3().subVectors(playerPos, myPos);
    toPlayer.y = 0;
    const distToPlayer = toPlayer.length();
    const dirToPlayer = distToPlayer > 0.001 ? toPlayer.clone().divideScalar(distToPlayer) : new THREE.Vector3(0, 0, 1);

    // Check line of sight & whether player is looking/shining flashlight at monster (horizontal cone)
    const eyeOrigin = myPos.clone().setY(1.55);
    const pEye = playerPos.clone().setY(1.5);
    const hasLOS = distToPlayer < 22 && this.world.hasLineOfSight(eyeOrigin, pEye);

    const toMonsterFromPlayer = dirToPlayer.clone().negate();
    const flatFwd = new THREE.Vector3(playerForward.x, 0, playerForward.z);
    if (flatFwd.lengthSq() > 0.0001) flatFwd.normalize();
    const playerDot = flatFwd.dot(toMonsterFromPlayer);
    const playerLookingAtMe = hasLOS && playerDot > 0.56;
    const illuminatedByPlayer = playerLookingAtMe && flashlightOn && distToPlayer < 18;

    // Escalate slightly as fuses are collected
    const escalation = 1 + fusesInstalled * 0.08;
    const aggro = this.config.aggro * escalation;
    const breathHoldStealth = Boolean(isHiding && holdingBreath);
    if (this.forcedChaseTimer > 0) {
      this.forcedChaseTimer = Math.max(0, this.forcedChaseTimer - dt);
    }

    // Apparition behind-player shadow phase
    if (this.config.ai === 'apparition') {
      this.teleportCooldown -= dt * aggro;
      if (this.teleportCooldown <= 0 && distToPlayer > 14 && this.state !== 'CHASE' && this.state !== 'RETREAT' && !breathHoldStealth) {
        this.teleportCooldown = 12 + Math.random() * 8;
        const candidate = this.world.getRandomWalkablePos(playerPos, 8);
        if (candidate.distanceTo(playerPos) < 16 && !this.world.hasLineOfSight(candidate.clone().setY(1.5), pEye)) {
          myPos.copy(candidate);
          this.path = [];
          this.audio.playMonsterVoice(this.config.voice, false);
        }
      }
    }

    // Detection & Locker Breath-Hold State Machine
    let detected = false;
    if (breathHoldStealth) {
      // Player is inside a locker and actively holding breath -> monster retreats away from player
      this.forcedChaseTimer = 0;
      if (this.state !== 'RETREAT') {
        this.state = 'RETREAT';
        this.alertTriggered = false;
        this.targetPos.copy(this.world.getRetreatWalkablePos(myPos, playerPos));
        this.path = this.world.findPath(myPos, this.targetPos);
        this.repathTimer = 0.8;
        this.retreatRepathTimer = 2.0;
      } else {
        this.retreatRepathTimer -= dt;
        if (this.retreatRepathTimer <= 0 || myPos.distanceTo(this.targetPos) < 1.8) {
          this.targetPos.copy(this.world.getRetreatWalkablePos(myPos, playerPos));
          this.path = this.world.findPath(myPos, this.targetPos);
          this.retreatRepathTimer = 2.0;
        }
      }
    } else if (this.state === 'RETREAT') {
      // Breath ran out, player stopped holding breath, or player exited locker -> immediately resume CHASE
      this.state = 'CHASE';
      this.forcedChaseTimer = 10.0;
      this.lastSeenPlayerTime = elapsed;
      this.targetPos.copy(playerPos);
      this.path = hasLOS ? [playerPos.clone()] : this.world.findPath(myPos, this.targetPos);
      this.repathTimer = 0.25;
      detected = true;
      if (!this.alertTriggered) {
        this.alertTriggered = true;
        this.audio.playScareStinger(0.65);
        this.audio.playMonsterVoice(this.config.voice, true);
      }
    } else {
      if (!isHiding) {
        if ((hasLOS && distToPlayer < 15 * aggro) || illuminatedByPlayer) {
          detected = true;
        } else if (this.forcedChaseTimer > 0 && this.state === 'CHASE') {
          detected = true;
        } else if (noiseLevel > 0.7 && distToPlayer < 17 * aggro) {
          this.alertToPosition(playerPos, true);
        }
      } else {
        // Inside locker without holding breath
        if (distToPlayer < 4.8 || this.state === 'CHASE') {
          detected = true;
        }
      }

      // Standard state machine transitions
      if (detected) {
        this.lastSeenPlayerTime = elapsed;
        if (!isHiding && this.config.ai === 'stalker' && illuminatedByPlayer && distToPlayer > 1.7) {
          this.state = 'FREEZE_WATCH';
          this.forcedChaseTimer = 0;
          this.path = [];
          this.alertTriggered = false;
        } else {
          if (this.state !== 'CHASE' && !this.alertTriggered) {
            this.alertTriggered = true;
            this.audio.playScareStinger(0.65);
            this.audio.playMonsterVoice(this.config.voice, true);
          }
          this.state = 'CHASE';
          this.targetPos.copy(playerPos);
        }
      } else {
        this.stareTimer = Math.max(0, this.stareTimer - dt * 0.5);
        if (this.state === 'FREEZE_WATCH') {
          this.state = this.config.ai === 'stalker' ? 'STALK' : 'PATROL';
        }
        if (this.state === 'CHASE') {
          if (elapsed - this.lastSeenPlayerTime > 4.2) {
            this.state = 'INVESTIGATE';
            this.stateTimer = 5.0;
            this.alertTriggered = false;
          }
        } else if (this.state === 'INVESTIGATE') {
          this.stateTimer -= dt;
          if (this.stateTimer <= 0 || myPos.distanceTo(this.targetPos) < 1.3) {
            this.state = 'PATROL';
            this.targetPos = this.world.getRandomWalkablePos(myPos, 10);
          }
        } else if (this.state === 'PATROL' || this.state === 'STALK') {
          if (this.config.ai === 'stalker' && distToPlayer > 7 && !playerLookingAtMe) {
            // Stalk quietly toward player's back
            this.state = 'STALK';
            this.targetPos.copy(playerPos);
          } else if (myPos.distanceTo(this.targetPos) < 1.4) {
            this.state = 'PATROL';
            this.targetPos = this.world.getRandomWalkablePos(myPos, 10);
          }
        }
      }
    }

    // Movement & Pathfinding
    let speed = 0;
    if (this.state === 'FREEZE_WATCH') speed = 0;
    else if (this.state === 'PATROL') speed = 2.15 * aggro;
    else if (this.state === 'STALK') speed = 3.15 * aggro;
    else if (this.state === 'INVESTIGATE') speed = 3.0 * aggro;
    else if (this.state === 'RETREAT') speed = 4.15 * aggro;
    else if (this.state === 'CHASE') {
      const baseChase = this.config.ai === 'crawler' ? 5.1 : 4.45;
      speed = baseChase * aggro;
    }

    this.repathTimer -= dt;
    if (this.repathTimer <= 0 && speed > 0) {
      this.repathTimer = this.state === 'CHASE' ? 0.35 : this.state === 'RETREAT' ? 0.8 : 1.0;
      if (hasLOS && this.state === 'CHASE') {
        this.path = [playerPos.clone()];
      } else {
        this.path = this.world.findPath(myPos, this.targetPos);
      }
    }

    if (speed > 0 && this.path.length > 0) {
      const nextWaypoint = this.path[0];
      const toWay = new THREE.Vector3().subVectors(nextWaypoint, myPos);
      toWay.y = 0;
      const wDist = toWay.length();
      if (wDist < 0.75) {
        this.path.shift();
      } else {
        toWay.divideScalar(wDist);
        // Crawler erratic sideways weave during chase
        if (this.config.ai === 'crawler' && this.state === 'CHASE') {
          const perp = new THREE.Vector3(-toWay.z, 0, toWay.x);
          toWay.addScaledVector(perp, Math.sin(elapsed * 9.5) * 0.45).normalize();
        }
        myPos.addScaledVector(toWay, speed * dt);

        // Apparition can phase through walls briefly; others collide cleanly
        if (this.config.ai !== 'apparition') {
          this.world.resolveCollision(myPos, 0.42, false);
        }

        const targetYaw = Math.atan2(toWay.x, toWay.z);
        this.group.rotation.y = this._lerpAngle(this.group.rotation.y, targetYaw, dt * 8);
      }
    } else if (this.state === 'FREEZE_WATCH') {
      const faceYaw = Math.atan2(dirToPlayer.x, dirToPlayer.z);
      this.group.rotation.y = this._lerpAngle(this.group.rotation.y, faceYaw, dt * 12);
    }

    // Monster forces closed doors open as it passes
    for (const door of this.world.doors) {
      if (!door.isOpen && myPos.distanceTo(door.pos) < 1.9) {
        door.isOpen = true;
        door.targetAngle = Math.PI * 0.56;
        this.audio.playDoorCreak();
      }
    }

    // Skip far-away high-poly skeletal animation & rendering when hidden beyond fog range
    const maxVisDist = playerState.nightVisionOn ? 32 : 24;
    const shouldShow = hasLOS || distToPlayer < maxVisDist || this.state === 'CHASE';
    this.group.visible = shouldShow;
    if (shouldShow) {
      animateHorrorEntity(this.modelWrapper, elapsed, dt, {
        twitch: this.config.twitch,
        hover: this.config.hover,
        state: this.state,
        mixer: this.mixer
      });
    }

    // Check lethal catch
    const catchDist = isHiding ? 1.55 : 1.35;
    const caught = detected && distToPlayer < catchDist;

    return {
      distToPlayer,
      hasLOS,
      playerLookingAtMe,
      caught
    };
  }

  _lerpAngle(a, b, t) {
    let diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }
}
