(function (global) {
  'use strict';

  const GAME_DURATION = 45.0;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * Shortest distance between point P and line segment AB (prevents tunneling on fast mouse sweeps).
   */
  function distPointToSegment(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 1e-6) {
      return Math.hypot(px - ax, py - ay);
    }
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + t * abx;
    const cy = ay + t * aby;
    return Math.hypot(px - cx, py - cy);
  }

  /**
   * Core simulation for "MAKE YOURSELF VISIBLE."
   * Handles mouse & keyboard movement, swept particle collision & absorption,
   * smooth circle growth scaling, non-absorbed overlapping voice circles,
   * algorithmic boosts, and 45-second timer lifecycle.
   */
  class VisibilityGame {
    constructor(options = {}) {
      this.width = options.width || 1280;
      this.height = options.height || 800;

      this.state = 'start'; // 'start' | 'playing' | 'ending' | 'ended'
      this.elapsed = 0;
      this.endElapsed = 0;
      this.ambientTime = 0;

      const startR = 16;
      this.startArea = Math.PI * startR * startR;
      this.player = {
        x: this.width * 0.5,
        y: this.height * 0.5,
        prevX: this.width * 0.5,
        prevY: this.height * 0.5,
        vx: 0,
        vy: 0,
        r: startR,
        targetR: startR,
        targetArea: this.startArea,
        scalePulse: 0,
        glitchTimer: 0
      };

      this.controlMode = 'mouse'; // 'mouse' | 'keys'
      this.pointer = { x: this.width * 0.5, y: this.height * 0.5, active: false };
      this.keys = { up: false, down: false, left: false, right: false };

      this.particles = [];
      this.pendingSpawns = [];
      this.voices = [];
      this.overlapEvents = [];
      this.collectBursts = [];
      this.coveredIds = new Set();

      this.particlesCollected = 0;
      this.nextBoostAt = 4.0;
      this.visibilityPct = 0;

      this.onStateChange = options.onStateChange || null;

      this.initAmbientPosterState();
    }

    resize(w, h) {
      if (w <= 0 || h <= 0) return;
      const sx = w / this.width;
      const sy = h / this.height;
      this.width = w;
      this.height = h;

      this.player.x = clamp(this.player.x * sx, 20, w - 20);
      this.player.y = clamp(this.player.y * sy, 20, h - 20);
      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;
      this.pointer.x = clamp(this.pointer.x * sx, 0, w);
      this.pointer.y = clamp(this.pointer.y * sy, 0, h);

      for (const p of this.particles) {
        p.x *= sx;
        p.y *= sy;
      }
      for (const v of this.voices) {
        v.x *= sx;
        v.y *= sy;
      }
    }

    initAmbientPosterState() {
      this.voices = [];
      this.particles = [];
      this.pendingSpawns = [];
      this.overlapEvents = [];
      this.collectBursts = [];
      this.coveredIds.clear();

      for (let i = 0; i < 34; i++) {
        this.spawnVoice(true);
      }
      for (let i = 0; i < 36; i++) {
        this.spawnParticle(false);
      }
    }

    startGame() {
      this.state = 'playing';
      this.elapsed = 0;
      this.endElapsed = 0;
      this.nextBoostAt = 3.5;
      this.particlesCollected = 0;

      const startR = 16;
      this.startArea = Math.PI * startR * startR;
      this.player = {
        x: this.width * 0.5,
        y: this.height * 0.5,
        prevX: this.width * 0.5,
        prevY: this.height * 0.5,
        vx: 0,
        vy: 0,
        r: startR,
        targetR: startR,
        targetArea: this.startArea,
        scalePulse: 0,
        glitchTimer: 0
      };
      this.pointer.x = this.player.x;
      this.pointer.y = this.player.y;
      this.pointer.active = false;

      this.particles = [];
      this.pendingSpawns = [];
      this.voices = [];
      this.overlapEvents = [];
      this.collectBursts = [];
      this.coveredIds.clear();

      for (let i = 0; i < 40; i++) {
        this.spawnParticle(true);
      }
      for (let i = 0; i < 24; i++) {
        this.spawnVoice(false);
      }

      this.updateVisibilityScore();
      if (this.onStateChange) this.onStateChange(this.state);
    }

    setPointer(x, y) {
      this.pointer.x = clamp(x, 0, this.width);
      this.pointer.y = clamp(y, 0, this.height);
      this.pointer.active = true;
      this.controlMode = 'mouse';
    }

    setKey(dir, isDown) {
      if (dir in this.keys) {
        this.keys[dir] = isDown;
        if (isDown) {
          this.controlMode = 'keys';
        }
      }
    }

    spawnParticle(avoidPlayer = true) {
      const isBlack = Math.random() < 0.62;
      const minX = 24;
      const maxX = Math.max(40, this.width - 24);
      const minY = 52;
      const maxY = Math.max(80, this.height - 36);

      let x = minX + Math.random() * (maxX - minX);
      let y = minY + Math.random() * (maxY - minY);

      if (avoidPlayer) {
        const safeDist = this.player.r + 44;
        for (let attempt = 0; attempt < 8; attempt++) {
          if (Math.hypot(x - this.player.x, y - this.player.y) >= safeDist) break;
          x = minX + Math.random() * (maxX - minX);
          y = minY + Math.random() * (maxY - minY);
        }
      }

      const sizeFactor = 0.8 + Math.random() * 0.45;
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 26,
        vy: (Math.random() - 0.5) * 26,
        size: 5 * sizeFactor,
        weight: sizeFactor,
        color: isBlack ? '#171414' : '#737D88',
        flickerPhase: Math.random() * Math.PI * 2
      });
    }

    spawnVoice(forStartPoster = false) {
      const r = forStartPoster
        ? 8 + Math.pow(Math.random(), 1.8) * 56
        : 9 + Math.pow(Math.random(), 1.9) * 38;

      const x = forStartPoster && Math.random() < 0.45
        ? this.width * (0.62 + Math.random() * 0.35)
        : Math.random() * this.width;
      const y = forStartPoster && Math.random() < 0.45
        ? this.height * (0.05 + Math.random() * 0.42)
        : Math.random() * this.height;

      const paletteRoll = Math.random();
      const tone = forStartPoster
        ? paletteRoll < 0.48
          ? 'teal'
          : paletteRoll < 0.78
            ? 'black'
            : 'grayBlue'
        : paletteRoll < 0.56
          ? 'black'
          : 'grayBlue';

      this.voices.push({
        id: Math.random().toString(36).slice(2, 10),
        x,
        y,
        vx: (Math.random() - 0.5) * 44,
        vy: (Math.random() - 0.5) * 44,
        r,
        targetR: r,
        tone,
        boosted: false,
        boostTimer: 0,
        seed: Math.random() * 100
      });
    }

    triggerAlgorithmicBoost() {
      const candidates = this.voices.filter((v) => !v.boosted && v.r < 75);
      if (candidates.length === 0) return;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      pick.boosted = true;
      pick.boostTimer = 4.2;
      pick.targetR = Math.min(135, pick.r * (1.85 + Math.random() * 0.95) + 24);
      pick.tone = Math.random() < 0.72 ? 'black' : 'grayBlue';
    }

    getChaosLevel() {
      if (this.state === 'start') return 0.42;
      if (this.state === 'playing') {
        return clamp(0.18 + (this.elapsed / GAME_DURATION) * 0.82, 0.18, 1.0);
      }
      if (this.state === 'ending') {
        return clamp(1.0 - this.endElapsed / 1.8, 0, 1);
      }
      return 0.06;
    }

    getFadeAlpha() {
      if (this.state === 'ending') {
        return clamp(1.0 - this.endElapsed / 1.8, 0, 1);
      }
      if (this.state === 'ended') {
        return 0;
      }
      return 1;
    }

    getTimeRemaining() {
      return Math.max(0, GAME_DURATION - this.elapsed);
    }

    updateVisibilityScore() {
      const screenArea = Math.max(1, this.width * this.height);
      const maxR = Math.min(this.width, this.height) * 0.44;
      const maxGainedArea = Math.max(1, Math.PI * maxR * maxR - this.startArea);
      const gainedArea = Math.max(0, this.player.targetArea - this.startArea);
      // Combine actual screen coverage progress with per-particle progression so score keeps rising
      const areaProgress = Math.min(1, gainedArea / maxGainedArea) * 72;
      const collectProgress = Math.min(28, this.particlesCollected * 0.45);
      this.visibilityPct = clamp(areaProgress + collectProgress, 0, 100);
    }

    collectParticle(particle) {
      const screenArea = Math.max(1, this.width * this.height);
      const areaGain = screenArea * 0.0024 * particle.weight;
      const maxR = Math.min(this.width, this.height) * 0.44;

      this.particlesCollected += 1;
      this.player.targetArea += areaGain;
      this.player.targetR = Math.min(maxR, Math.sqrt(this.player.targetArea / Math.PI));
      this.player.scalePulse = 0.18;
      this.player.glitchTimer = 0.22;

      this.collectBursts.push({
        x: particle.x,
        y: particle.y,
        r: this.player.r,
        age: 0,
        duration: 0.22,
        color: particle.color
      });

      // Fast replacement spawn so continuous collection feels brisk
      this.pendingSpawns.push(0.12 + Math.random() * 0.16);
      this.updateVisibilityScore();
    }

    update(dtSeconds) {
      const dt = Math.min(dtSeconds, 0.08);
      this.ambientTime += dt;

      if (this.state === 'start') {
        for (const v of this.voices) {
          v.x += v.vx * 0.25 * dt;
          v.y += v.vy * 0.25 * dt;
          this.wrapEntity(v);
        }
        return;
      }

      if (this.state === 'ended') {
        return;
      }

      if (this.state === 'ending') {
        this.endElapsed += dt;
        const slowFactor = Math.max(0, 1 - this.endElapsed / 1.8);
        this.player.x += this.player.vx * slowFactor * dt;
        this.player.y += this.player.vy * slowFactor * dt;
        this.player.r += (this.player.targetR - this.player.r) * Math.min(1, 10 * dt);
        this.player.scalePulse = Math.max(0, this.player.scalePulse - dt * 0.8);
        for (const v of this.voices) {
          v.x += v.vx * slowFactor * dt;
          v.y += v.vy * slowFactor * dt;
        }
        if (this.endElapsed >= 1.85) {
          this.state = 'ended';
          if (this.onStateChange) this.onStateChange(this.state);
        }
        return;
      }

      // Active 45-second gameplay
      this.elapsed += dt;
      if (this.elapsed >= GAME_DURATION) {
        this.elapsed = GAME_DURATION;
        this.state = 'ending';
        this.endElapsed = 0;
        if (this.onStateChange) this.onStateChange(this.state);
        return;
      }

      const chaos = this.getChaosLevel();

      // Record pre-step position for swept collision detection
      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;

      // Player steering (mouse follow OR arrow/WASD keys)
      if (this.controlMode === 'keys') {
        let kx = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
        let ky = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
        const mag = Math.hypot(kx, ky);
        const speed = 380;
        if (mag > 0) {
          kx /= mag;
          ky /= mag;
          this.player.vx = kx * speed;
          this.player.vy = ky * speed;
        } else {
          this.player.vx *= Math.pow(0.001, dt);
          this.player.vy *= Math.pow(0.001, dt);
        }
        this.player.x += this.player.vx * dt;
        this.player.y += this.player.vy * dt;
      } else if (this.pointer.active) {
        const dx = this.pointer.x - this.player.x;
        const dy = this.pointer.y - this.player.y;
        const followRate = 13.5;
        this.player.vx = dx * followRate;
        this.player.vy = dy * followRate;
        this.player.x += dx * Math.min(1, followRate * dt);
        this.player.y += dy * Math.min(1, followRate * dt);
      }

      this.player.x = clamp(this.player.x, this.player.r * 0.35, this.width - this.player.r * 0.35);
      this.player.y = clamp(this.player.y, this.player.r * 0.35, this.height - this.player.r * 0.35);

      // Brisk smooth scaling animation toward targetR + spring scalePulse decay
      this.player.r += (this.player.targetR - this.player.r) * Math.min(1, 18.0 * dt);
      if (this.player.scalePulse > 0) {
        this.player.scalePulse = Math.max(0, this.player.scalePulse - dt * 1.1);
      }
      if (this.player.glitchTimer > 0) {
        this.player.glitchTimer = Math.max(0, this.player.glitchTimer - dt);
      }

      // Process delayed replacement particle spawns + escalation top-ups
      for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
        this.pendingSpawns[i] -= dt;
        if (this.pendingSpawns[i] <= 0) {
          this.pendingSpawns.splice(i, 1);
          this.spawnParticle(true);
        }
      }

      const targetParticles = Math.round(48 + chaos * 48);
      while (this.particles.length + this.pendingSpawns.length < targetParticles) {
        this.spawnParticle(true);
      }

      const targetVoices = Math.round(24 + chaos * 24);
      while (this.voices.length < targetVoices) {
        this.spawnVoice(false);
      }

      // Periodic algorithmic boosts
      if (this.elapsed >= this.nextBoostAt) {
        this.triggerAlgorithmicBoost();
        if (chaos > 0.55 && Math.random() < 0.5) {
          this.triggerAlgorithmicBoost();
        }
        this.nextBoostAt = this.elapsed + Math.max(1.4, 3.8 - chaos * 2.1);
      }

      // Swept collision detection & immediate absorption of attention particles
      const hitRadius = this.player.r * (1 + this.player.scalePulse * 0.5);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * (0.7 + chaos * 0.7) * dt;
        p.y += p.vy * (0.7 + chaos * 0.7) * dt;
        this.wrapEntity(p);

        const dist = distPointToSegment(
          p.x,
          p.y,
          this.player.prevX,
          this.player.prevY,
          this.player.x,
          this.player.y
        );

        if (dist <= hitRadius + p.size * 0.75) {
          this.particles.splice(i, 1);
          this.collectParticle(p);
        }
      }

      // Other voice circles are NEVER absorbed — they stay on screen and get partially covered
      this.overlapEvents = [];
      for (const v of this.voices) {
        const speedScale = 0.65 + chaos * 0.85;
        v.x += v.vx * speedScale * dt;
        v.y += v.vy * speedScale * dt;
        this.wrapEntity(v);

        if (v.boostTimer > 0) {
          v.boostTimer = Math.max(0, v.boostTimer - dt);
        }
        v.r += (v.targetR - v.r) * Math.min(1, 5.5 * dt);

        const dx = v.x - this.player.x;
        const dy = v.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        const sumR = v.r + this.player.r;

        if (dist < sumR) {
          const overlapDepth = 1 - dist / Math.max(1, sumR);
          const midX = this.player.x + dx * (this.player.r / Math.max(1, sumR));
          const midY = this.player.y + dy * (this.player.r / Math.max(1, sumR));

          this.overlapEvents.push({
            x: midX,
            y: midY,
            r: Math.min(v.r, this.player.r) * 0.85,
            strength: clamp(overlapDepth * 1.8, 0.2, 1),
            playerCoversOther: this.player.r > v.r * 1.04
          });

          if (this.player.r > v.r * 1.04 && dist < this.player.r - v.r * 0.05) {
            this.coveredIds.add(v.id);
          }
        }
      }

      for (let i = this.collectBursts.length - 1; i >= 0; i--) {
        this.collectBursts[i].age += dt;
        if (this.collectBursts[i].age >= this.collectBursts[i].duration) {
          this.collectBursts.splice(i, 1);
        }
      }
    }

    wrapEntity(ent) {
      const margin = (ent.r || 12) + 20;
      if (ent.x < -margin) ent.x = this.width + margin;
      if (ent.x > this.width + margin) ent.x = -margin;
      if (ent.y < -margin) ent.y = this.height + margin;
      if (ent.y > this.height + margin) ent.y = -margin;
    }
  }

  global.VisibilityGame = VisibilityGame;
  global.GAME_DURATION = GAME_DURATION;
})(window);
