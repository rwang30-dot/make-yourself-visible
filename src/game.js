(function (global) {
  'use strict';

  const GAME_DURATION = 45.0;
  const PAID_BOOST_COST = 30;
  const PAID_BOOST_DURATION = 5.0;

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
   * Approximate overlap area fraction of circle B covered by circle A.
   */
  function circleOverlapFraction(ax, ay, ar, bx, by, br) {
    const d = Math.hypot(bx - ax, by - ay);
    if (d >= ar + br) return 0;
    if (d <= Math.abs(ar - br)) {
      return ar >= br ? 1 : (ar * ar) / Math.max(1, br * br);
    }
    const r1 = ar;
    const r2 = br;
    const part1 = r1 * r1 * Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1));
    const part2 = r2 * r2 * Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1));
    const part3 =
      0.5 *
      Math.sqrt(
        Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2))
      );
    const intersection = part1 + part2 - part3;
    const bArea = Math.PI * r2 * r2;
    return clamp(intersection / Math.max(1, bArea), 0, 1);
  }

  /**
   * Core simulation for "MAKE YOURSELF VISIBLE."
   */
  class VisibilityGame {
    constructor(options = {}) {
      this.width = options.width || 1280;
      this.height = options.height || 800;

      this.mode = 'unequal'; // 'unequal' | 'fair'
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
        bounceTimer: 0,
        bounceAmp: 0,
        glitchTimer: 0,
        paidBoostTimer: 0,
        equalBoostTimer: 0
      };

      this.controlMode = 'mouse';
      this.pointer = { x: this.width * 0.5, y: this.height * 0.5, active: false };
      this.keys = { up: false, down: false, left: false, right: false };

      this.particles = [];
      this.pendingSpawns = [];
      this.voices = [];
      this.overlapEvents = [];
      this.collectBursts = [];
      this.coveredIds = new Set();

      this.points = 0;
      this.particlesCollected = 0;
      this.maxSizeHoldTimer = 0;
      this.nextBoostAt = 4.0;
      this.nextFairBoostAt = 5.0;
      this.visibilityPct = 0;
      this.obscuredPct = 0;
      this.peakObscuredPct = 0;

      this.lastResults = {
        unequal: null,
        fair: null
      };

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

    startGame(mode = this.mode) {
      this.mode = mode === 'fair' ? 'fair' : 'unequal';
      this.state = 'playing';
      this.elapsed = 0;
      this.endElapsed = 0;
      this.nextBoostAt = 2.0;
      this.nextFairBoostAt = 3.4;
      this.points = 0;
      this.particlesCollected = 0;
      this.maxSizeHoldTimer = 0;
      this.visibilityPct = 0;
      this.obscuredPct = 0;
      this.peakObscuredPct = 0;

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
        bounceTimer: 0,
        bounceAmp: 0,
        glitchTimer: 0,
        paidBoostTimer: 0,
        equalBoostTimer: 0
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

      for (let i = 0; i < 42; i++) {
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

    canPayToBeSeen() {
      return (
        this.state === 'playing' &&
        this.mode === 'unequal' &&
        this.points >= PAID_BOOST_COST &&
        this.player.paidBoostTimer <= 0
      );
    }

    activatePaidBoost() {
      if (!this.canPayToBeSeen()) return false;
      this.points -= PAID_BOOST_COST;
      this.player.paidBoostTimer = PAID_BOOST_DURATION;
      this.player.bounceTimer = 0.42;
      this.player.bounceAmp = 0.18;
      this.player.glitchTimer = 0.45;
      this.emitBurst(this.player.x, this.player.y, '#347F72', 10, 2.2);
      this.updateVisibilityScore();
      return true;
    }

    emitBurst(x, y, color, count = 7, scale = 1) {
      const shards = [];
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = (65 + Math.random() * 110) * scale;
        shards.push({
          dx: Math.cos(ang) * speed,
          dy: Math.sin(ang) * speed,
          w: (3 + Math.random() * 6) * (i % 3 === 0 ? 1.8 : 1),
          h: i % 3 === 0 ? 2.5 : 3 + Math.random() * 4,
          color: i % 2 === 0 ? '#171414' : color
        });
      }
      this.collectBursts.push({
        x,
        y,
        age: 0,
        duration: 0.34,
        color,
        shards
      });
    }

    spawnParticle(avoidPlayer = true) {
      const isBlack = Math.random() < 0.62;
      const minX = 24;
      const maxX = Math.max(40, this.width - 24);
      const minY = 56;
      const maxY = Math.max(96, this.height - 58);

      let x = minX + Math.random() * (maxX - minX);
      let y = minY + Math.random() * (maxY - minY);

      if (avoidPlayer) {
        const safeDist = this.getPlayerDisplayRadius() + 44;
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
        : 10 + Math.pow(Math.random(), 1.85) * 34;

      const x = forStartPoster && Math.random() < 0.45
        ? this.width * (0.62 + Math.random() * 0.35)
        : 30 + Math.random() * Math.max(40, this.width - 60);
      const y = forStartPoster && Math.random() < 0.45
        ? this.height * (0.05 + Math.random() * 0.42)
        : 60 + Math.random() * Math.max(40, this.height - 120);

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
        vx: (Math.random() - 0.5) * 84,
        vy: (Math.random() - 0.5) * 84,
        r,
        baseR: r,
        targetR: r,
        tone,
        boostTimer: 0,
        boostLabel: '',
        seed: Math.random() * 100
      });
    }

    triggerAlgorithmicBoost() {
      const candidates = this.voices.filter((v) => v.boostTimer <= 0 && v.r < 72);
      if (candidates.length === 0) return;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      pick.boostTimer = 4.6;
      pick.boostLabel = 'ALGORITHM BOOSTED.';
      pick.targetR = Math.min(130, pick.baseR * (1.9 + Math.random() * 0.9) + 26);
    }

    triggerFairEqualBoost() {
      const dur = 3.2;
      this.player.equalBoostTimer = dur;
      this.player.bounceTimer = 0.35;
      this.player.bounceAmp = 0.1;
      for (const v of this.voices) {
        v.boostTimer = dur;
        v.boostLabel = 'EQUAL BOOST.';
        v.targetR = Math.min(95, v.baseR * 1.38 + 8);
      }
    }

    getChaosLevel() {
      if (this.state === 'start') return 0.42;
      if (this.state === 'playing') {
        const progress = Math.pow(clamp(this.elapsed / GAME_DURATION, 0, 1), 0.72);
        const base = 0.22 + progress * 0.78;
        return clamp(this.mode === 'fair' ? base * 0.75 : base, 0.22, 1.0);
      }
      if (this.state === 'ending') {
        return clamp(1.0 - this.endElapsed / 1.15, 0, 1);
      }
      return 0.06;
    }

    getFadeAlpha() {
      if (this.state === 'ending') {
        return clamp(1.0 - this.endElapsed / 1.15, 0, 1);
      }
      if (this.state === 'ended') {
        return 0;
      }
      return 1;
    }

    getTimeRemaining() {
      return Math.max(0, GAME_DURATION - this.elapsed);
    }

    getPlayerMaxRadius() {
      return Math.min(this.width, this.height) * 0.56;
    }

    getPlayerEffectiveTargetR() {
      const maxR = this.getPlayerMaxRadius();
      let r = this.player.targetR;
      if (this.player.paidBoostTimer > 0) {
        r = Math.min(maxR * 1.1, r * 1.38 + 26);
      } else if (this.player.equalBoostTimer > 0) {
        r = Math.min(maxR * 1.04, r * 1.24 + 10);
      }
      return r;
    }

    getPlayerBounceScale() {
      if (this.player.bounceTimer <= 0) return 1;
      const duration = 0.32;
      const p = clamp(1 - this.player.bounceTimer / duration, 0, 1);
      return 1 + Math.sin(p * Math.PI * 2.5) * Math.exp(-p * 4.5) * this.player.bounceAmp;
    }

    getPlayerDisplayRadius() {
      return this.player.r * this.getPlayerBounceScale();
    }

    isAtDominantScale() {
      const maxR = this.getPlayerMaxRadius();
      return this.player.targetR >= maxR * 0.94 && this.player.r >= maxR * 0.9;
    }

    updateVisibilityScore() {
      const maxR = this.getPlayerMaxRadius();
      const maxGainedArea = Math.max(1, Math.PI * (maxR * 0.94) * (maxR * 0.94) - this.startArea);
      const gainedArea = Math.max(0, this.player.targetArea - this.startArea);

      const areaProgress = Math.min(1, gainedArea / maxGainedArea) * 84;
      const collectProgress = Math.min(16, this.particlesCollected * 0.1);
      const paidBonus = this.player.paidBoostTimer > 0 ? 12 : 0;
      const fairBonus = this.player.equalBoostTimer > 0 ? 6 : 0;
      this.visibilityPct = clamp(areaProgress + collectProgress + paidBonus + fairBonus, 0, 100);
    }

    collectParticle(particle) {
      const screenArea = Math.max(1, this.width * this.height);
      const areaGain = screenArea * 0.00085 * particle.weight;
      const maxR = this.getPlayerMaxRadius();

      this.particlesCollected += 1;
      this.points += 10;
      this.player.targetArea += areaGain;
      this.player.targetR = Math.min(maxR, Math.sqrt(this.player.targetArea / Math.PI));
      this.player.bounceTimer = 0.32;
      this.player.bounceAmp = 0.16;
      this.player.glitchTimer = 0.22;

      this.emitBurst(particle.x, particle.y, particle.color, 7, 1.05);

      this.pendingSpawns.push(0.06 + Math.random() * 0.08);
      this.updateVisibilityScore();
    }

    resolveCircleInteractions(dt) {
      const playerR = this.player.r;

      // 1. Voice-vs-Voice smooth elastic bumps (non-absorptive)
      for (let i = 0; i < this.voices.length; i++) {
        const a = this.voices[i];
        for (let j = i + 1; j < this.voices.length; j++) {
          const b = this.voices[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minBumpDist = (a.r + b.r) * 0.86;
          if (dist > 0.001 && dist < minBumpDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minBumpDist - dist;
            const ma = a.r * a.r;
            const mb = b.r * b.r;
            const totalM = ma + mb;

            a.x -= nx * overlap * (mb / totalM) * 0.45;
            a.y -= ny * overlap * (mb / totalM) * 0.45;
            b.x += nx * overlap * (ma / totalM) * 0.45;
            b.y += ny * overlap * (ma / totalM) * 0.45;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const impulse = -1.65 * velAlongNormal;
              a.vx -= impulse * (mb / totalM) * nx;
              a.vy -= impulse * (mb / totalM) * ny;
              b.vx += impulse * (ma / totalM) * nx;
              b.vy += impulse * (ma / totalM) * ny;
            }
          }
        }
      }

      // 2. Player-vs-Voice smooth bumps + partial coverage tracking
      this.overlapEvents = [];
      let totalVoiceArea = 0;
      let instantCoveredArea = 0;

      for (const v of this.voices) {
        const vArea = Math.PI * v.r * v.r;
        totalVoiceArea += vArea;

        const dx = v.x - this.player.x;
        const dy = v.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        const sumR = v.r + playerR;

        if (dist < sumR) {
          const overlapDepth = 1 - dist / Math.max(1, sumR);
          const midX = this.player.x + dx * (playerR / Math.max(1, sumR));
          const midY = this.player.y + dy * (playerR / Math.max(1, sumR));

          this.overlapEvents.push({
            x: midX,
            y: midY,
            r: Math.min(v.r, playerR) * 0.85,
            strength: clamp(overlapDepth * 1.8, 0.2, 1),
            playerCoversOther: playerR > v.r * 1.04
          });

          // Smooth bump physics: similar-sized circles bounce near edge,
          // while much smaller voices can slide partially underneath before nudging out.
          const isPlayerMuchLarger = playerR > v.r * 1.25;
          const bumpThreshold = isPlayerMuchLarger ? playerR * 0.48 : sumR * 0.82;

          if (dist > 0.001 && dist < bumpThreshold) {
            const nx = dx / dist;
            const ny = dy / dist;
            const push = (bumpThreshold - dist) * Math.min(1, 7.5 * dt);
            const mPlayer = playerR * playerR;
            const mVoice = v.r * v.r;
            const totalM = mPlayer + mVoice;

            v.x += nx * push * (mPlayer / totalM);
            v.y += ny * push * (mPlayer / totalM);
            if (!isPlayerMuchLarger) {
              this.player.x -= nx * push * (mVoice / totalM) * 0.35;
              this.player.y -= ny * push * (mVoice / totalM) * 0.35;
            }

            const pushSpeed = isPlayerMuchLarger ? 65 : 85;
            v.vx += nx * pushSpeed * Math.min(1, 5 * dt);
            v.vy += ny * pushSpeed * Math.min(1, 5 * dt);
          }

          if (playerR > v.r * 1.04) {
            const coveredFrac = circleOverlapFraction(
              this.player.x,
              this.player.y,
              playerR,
              v.x,
              v.y,
              v.r
            );
            instantCoveredArea += vArea * coveredFrac;
            if (coveredFrac >= 0.35) {
              this.coveredIds.add(v.id);
            }
          }
        }

        // Clamp voice speed so movement stays brisk yet smooth
        const vSpeed = Math.hypot(v.vx, v.vy);
        if (vSpeed > 155) {
          v.vx = (v.vx / vSpeed) * 155;
          v.vy = (v.vy / vSpeed) * 155;
        }
      }

      const instantPct = totalVoiceArea > 0 ? (instantCoveredArea / totalVoiceArea) * 100 : 0;
      const cumulativePct = this.voices.length > 0 ? (this.coveredIds.size / this.voices.length) * 100 : 0;
      this.peakObscuredPct = Math.max(this.peakObscuredPct, instantPct);
      this.obscuredPct = clamp(Math.round(Math.max(this.peakObscuredPct * 0.75 + cumulativePct * 0.35, cumulativePct)), 0, 100);
    }

    getEndingOutcome() {
      const v = this.visibilityPct;
      const o = this.obscuredPct;
      const durLabel = `${Math.max(1, Math.round(this.elapsed))}S`;

      if (this.mode === 'fair') {
        if (v >= 35 && o < 45) {
          return {
            systemTag: `FAIR SYSTEM · ${durLabel} REPORT`,
            headline: 'SHARED VISIBILITY.',
            subhead: 'EQUAL BOOSTS KEPT VOICES IN FRAME.',
            reveal1: 'WHEN EVERY CIRCLE RECEIVES THE SAME AMPLIFICATION,',
            reveal2: 'VISIBILITY DOES NOT REQUIRE SILENCING THE CROWD.'
          };
        }
        return {
            systemTag: `FAIR SYSTEM · ${durLabel} REPORT`,
            headline: 'EQUAL AMPLIFICATION.',
          subhead: 'NO SINGLE VOICE BOUGHT THE FEED.',
          reveal1: 'WITHOUT ALGORITHMIC FAVORITISM OR PAID REACH,',
          reveal2: 'ATTENTION SPREADS ACROSS EVERY VOICE.'
        };
      }

      if (v >= 55 && o >= 35) {
        return {
            systemTag: `UNEQUAL SYSTEM · ${durLabel} REPORT`,
          headline: 'YOU BECAME VISIBLE.',
          subhead: 'BUT WHO DID YOU HIDE?',
          reveal1: 'YOU DOMINATED THE FRAME BY OBSCURING SMALLER VOICES.',
          reveal2: 'EVERYONE HAS A VOICE. NOT EVERYONE GETS SEEN.'
        };
      }

      if (v >= 45 && o < 35) {
        return {
            systemTag: `UNEQUAL SYSTEM · ${durLabel} REPORT`,
          headline: 'YOU CLAIMED SPACE.',
          subhead: 'WITHOUT ERASING THE CROWD.',
          reveal1: 'YOU GREW VISIBLE WHILE LETTING OTHER VOICES REMAIN.',
          reveal2: 'YET THE ALGORITHM STILL REWARDS SCALE OVER PRESENCE.'
        };
      }

      if (v < 25) {
        return {
            systemTag: `UNEQUAL SYSTEM · ${durLabel} REPORT`,
          headline: 'STILL UNSEEN.',
          subhead: 'CROWDED OUT BY BOOSTED VOICES.',
          reveal1: 'ALGORITHMIC & PAID AMPLIFICATION DOMINATED THE SCREEN.',
          reveal2: 'EVERYONE HAS A VOICE. NOT EVERYONE GETS SEEN.'
        };
      }

      return {
        systemTag: `UNEQUAL SYSTEM · ${durLabel} REPORT`,
        headline: 'PARTIALLY SEEN.',
        subhead: 'CAUGHT BETWEEN BOOSTS AND NOISE.',
        reveal1: 'SOME VOICES SURGED. OTHERS SLIPPED OUT OF VIEW.',
        reveal2: 'VISIBILITY IS NOT EQUALITY.'
      };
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
        const slowFactor = Math.max(0, 1 - this.endElapsed / 1.15);
        this.player.x += this.player.vx * slowFactor * dt;
        this.player.y += this.player.vy * slowFactor * dt;
        this.player.r += (this.getPlayerEffectiveTargetR() - this.player.r) * Math.min(1, 14 * dt);
        this.player.bounceTimer = Math.max(0, this.player.bounceTimer - dt);
        for (const v of this.voices) {
          v.x += v.vx * slowFactor * dt;
          v.y += v.vy * slowFactor * dt;
        }
        if (this.endElapsed >= 1.2) {
          this.state = 'ended';
          this.lastResults[this.mode] = {
            visibilityPct: this.visibilityPct,
            obscuredPct: this.obscuredPct,
            coveredCount: this.coveredIds.size
          };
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

      this.player.prevX = this.player.x;
      this.player.prevY = this.player.y;

      if (this.controlMode === 'keys') {
        let kx = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
        let ky = (this.keys.down ? 1 : 0) - (this.keys.up ? 1 : 0);
        const mag = Math.hypot(kx, ky);
        const speed = 480;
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
        const followRate = 18.0;
        this.player.vx = dx * followRate;
        this.player.vy = dy * followRate;
        this.player.x += dx * Math.min(1, followRate * dt);
        this.player.y += dy * Math.min(1, followRate * dt);
      }

      // Timers & smooth scaling toward effective target radius
      if (this.player.paidBoostTimer > 0) {
        this.player.paidBoostTimer = Math.max(0, this.player.paidBoostTimer - dt);
      }
      if (this.player.equalBoostTimer > 0) {
        this.player.equalBoostTimer = Math.max(0, this.player.equalBoostTimer - dt);
      }
      if (this.player.bounceTimer > 0) {
        this.player.bounceTimer = Math.max(0, this.player.bounceTimer - dt);
      }
      if (this.player.glitchTimer > 0) {
        this.player.glitchTimer = Math.max(0, this.player.glitchTimer - dt);
      }

      const effTargetR = this.getPlayerEffectiveTargetR();
      this.player.r += (effTargetR - this.player.r) * Math.min(1, 16.0 * dt);

      this.player.x = clamp(this.player.x, this.player.r * 0.35, this.width - this.player.r * 0.35);
      this.player.y = clamp(this.player.y, this.player.r * 0.35, this.height - this.player.r * 0.35);

      // Process delayed particle spawns + chaos escalation
      for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
        this.pendingSpawns[i] -= dt;
        if (this.pendingSpawns[i] <= 0) {
          this.pendingSpawns.splice(i, 1);
          this.spawnParticle(true);
        }
      }

      const targetParticles = Math.round(58 + chaos * 58);
      while (this.particles.length + this.pendingSpawns.length < targetParticles) {
        this.spawnParticle(true);
      }

      const targetVoices = Math.round(28 + chaos * 26);
      while (this.voices.length < targetVoices) {
        this.spawnVoice(false);
      }

      // System-specific boosts: Algorithmic favoritism vs Fair equal boosts
      if (this.mode === 'unequal') {
        if (this.elapsed >= this.nextBoostAt) {
          this.triggerAlgorithmicBoost();
          if (chaos > 0.45 && Math.random() < 0.65) {
            this.triggerAlgorithmicBoost();
          }
          this.nextBoostAt = this.elapsed + Math.max(1.2, 2.8 - chaos * 1.4);
        }
      } else {
        if (this.elapsed >= this.nextFairBoostAt) {
          this.triggerFairEqualBoost();
          this.nextFairBoostAt = this.elapsed + 5.0;
        }
      }

      // Swept collision detection & immediate absorption of attention particles
      const hitRadius = this.getPlayerDisplayRadius();
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * (1.0 + chaos * 0.9) * dt;
        p.y += p.vy * (1.0 + chaos * 0.9) * dt;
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

      // Move all voice circles & ease temporary boosts back to baseR when expired
      for (const v of this.voices) {
        const speedScale = 0.95 + chaos * 0.95;
        v.x += v.vx * speedScale * dt;
        v.y += v.vy * speedScale * dt;
        this.wrapEntity(v);

        if (v.boostTimer > 0) {
          v.boostTimer = Math.max(0, v.boostTimer - dt);
          if (v.boostTimer <= 0) {
            v.targetR = v.baseR;
            v.boostLabel = '';
          }
        }
        v.r += (v.targetR - v.r) * Math.min(1, 5.5 * dt);
      }

      this.resolveCircleInteractions(dt);

      for (let i = this.collectBursts.length - 1; i >= 0; i--) {
        this.collectBursts[i].age += dt;
        if (this.collectBursts[i].age >= this.collectBursts[i].duration) {
          this.collectBursts.splice(i, 1);
        }
      }

      this.updateVisibilityScore();

      // End the round naturally once the player's circle reaches dominant full-frame size
      if (this.isAtDominantScale()) {
        this.maxSizeHoldTimer += dt;
        if (this.maxSizeHoldTimer >= 1.1) {
          this.state = 'ending';
          this.endElapsed = 0;
          if (this.onStateChange) this.onStateChange(this.state);
        }
      } else {
        this.maxSizeHoldTimer = 0;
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
  global.PAID_BOOST_COST = PAID_BOOST_COST;
})(window);
