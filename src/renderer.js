(function (global) {
  'use strict';

  function seededRand(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function clampTagX(x, maxX) {
    return Math.max(16, Math.min(maxX, x));
  }

  /**
   * Flat 2D editorial graphic renderer matching the "WHO GETS SEEN?" posters.
   */
  class PosterGameRenderer {
    constructor(canvas, game, fx) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.game = game;
      this.fx = fx;
      this.dpr = 1;
      this.width = 0;
      this.height = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(320, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height));
      this.dpr = Math.min(global.devicePixelRatio || 1, 2);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);

      this.game.resize(this.width, this.height);
      this.fx.rebuildLayout(this.width, this.height);
    }

    toneToColor(tone) {
      const P = global.POSTER_PALETTE;
      if (tone === 'teal') return P.teal;
      if (tone === 'grayBlue') return P.grayBlue;
      return P.black;
    }

    drawCircleWithGlitch(ctx, x, y, r, color, time, seed, isGlitching, isPlayer = false) {
      const P = global.POSTER_PALETTE;
      ctx.save();
      ctx.fillStyle = color;

      // Primary flat 2D circle
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle poster-style horizontal scanline slice / pixel fragmentation on active glitch or boost
      if (isGlitching) {
        const bucket = Math.floor(time * 16 + seed);
        const stripCount = isPlayer ? 4 : 3;
        for (let i = 0; i < stripCount; i++) {
          const sy = y + (seededRand(bucket + i * 7) - 0.5) * r * 1.4;
          const sh = 2 + seededRand(bucket + i * 13) * 4;
          const sx = x - r * 1.15 + (seededRand(bucket + i * 19) - 0.5) * r * 0.4;
          const sw = r * (0.9 + seededRand(bucket + i * 23) * 0.7);
          ctx.fillStyle = i % 2 === 0 ? P.bg : P.black;
          ctx.fillRect(sx, sy, sw, sh);
        }

        // Detached pixel fragments around perimeter
        ctx.fillStyle = P.black;
        for (let k = 0; k < 4; k++) {
          const ang = seededRand(bucket + k * 31) * Math.PI * 2;
          const dist = r * (0.95 + seededRand(bucket + k * 37) * 0.35);
          const sz = 3 + seededRand(bucket + k * 41) * 5;
          ctx.fillRect(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, sz, sz);
        }
      }

      if (isPlayer) {
        // Editorial micro-label inside/beside player circle
        ctx.fillStyle = r > 22 ? P.bg : P.black;
        ctx.font = '800 10px "Helvetica Neue", Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const labelY = r > 22 ? y : y - r - 10;
        ctx.fillText('YOU', x, labelY);
      }

      ctx.restore();
    }

    drawParticles(ctx, time, fadeAlpha) {
      const P = global.POSTER_PALETTE;
      ctx.save();
      const bucket = Math.floor(time * 12);

      for (let i = 0; i < this.game.particles.length; i++) {
        const p = this.game.particles[i];
        // Subtle digital flicker
        const flicker = seededRand(bucket + i * 13) > 0.94 ? 0.35 : 1.0;
        ctx.globalAlpha = fadeAlpha * flicker;
        ctx.fillStyle = p.color;

        if (i % 5 === 0) {
          // Horizontal micro-bar pixel fragment
          ctx.fillRect(p.x - p.size, p.y - 1.5, p.size * 2.1, 3);
        } else {
          // Square pixel fragment
          ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
        }
      }

      // Pixel-burst shards + ring pulse on particle collection
      for (const b of this.game.collectBursts) {
        const t = b.age / b.duration;
        const easeOut = 1 - Math.pow(1 - t, 2);
        ctx.globalAlpha = fadeAlpha * (1 - t);

        if (b.shards) {
          for (const sh of b.shards) {
            ctx.fillStyle = sh.color;
            ctx.fillRect(
              b.x + sh.dx * easeOut - sh.w * 0.5,
              b.y + sh.dy * easeOut - sh.h * 0.5,
              sh.w,
              sh.h
            );
          }
        }

        ctx.strokeStyle = P.teal;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4 + easeOut * 20, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawOverlapGlitches(ctx, time, fadeAlpha) {
      const P = global.POSTER_PALETTE;
      if (this.game.overlapEvents.length === 0) return;

      ctx.save();
      const bucket = Math.floor(time * 18);

      for (let i = 0; i < this.game.overlapEvents.length; i++) {
        const ev = this.game.overlapEvents[i];
        ctx.globalAlpha = fadeAlpha * (0.65 + ev.strength * 0.35);

        const fragCount = 4 + Math.floor(ev.strength * 6);
        for (let k = 0; k < fragCount; k++) {
          const dx = (seededRand(bucket + i * 17 + k * 3) - 0.5) * ev.r * 1.6;
          const dy = (seededRand(bucket + i * 19 + k * 5) - 0.5) * ev.r * 1.6;
          const w = 6 + seededRand(bucket + k * 11) * 22;
          const h = 2 + seededRand(bucket + k * 23) * 4;
          ctx.fillStyle = k % 3 === 0 ? P.bg : k % 2 === 0 ? P.black : P.grayBlue;
          ctx.fillRect(ev.x + dx - w * 0.5, ev.y + dy - h * 0.5, w, h);
        }
      }
      ctx.restore();
    }

    drawBoostTags(ctx, voices, time, fadeAlpha) {
      const P = global.POSTER_PALETTE;
      ctx.save();
      for (const v of voices) {
        if (v.boostTimer <= 0) continue;
        const alpha = Math.min(1, v.boostTimer) * fadeAlpha;
        const label = v.boostLabel || 'ALGORITHM BOOSTED.';
        ctx.globalAlpha = alpha;
        ctx.font = '800 10px "Helvetica Neue", Helvetica, Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';

        const tx = clampTagX(v.x + v.r * 0.55, this.width - 145);
        const ty = Math.max(54, v.y - v.r * 0.55);
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = P.bg;
        ctx.fillRect(tx - 3, ty - 12, tw + 6, 13);
        ctx.fillStyle = P.black;
        ctx.fillText(label, tx, ty);

        // Scanline bar accent attached to boosted circle
        const barW = 28 + Math.sin(time * 14 + v.seed) * 10;
        ctx.fillRect(v.x - v.r - 12, v.y - 2, barW, 2.5);
        ctx.fillStyle = P.grayBlue;
        ctx.fillRect(v.x - v.r - 4, v.y + 4, barW * 0.7, 2);
      }

      // Player paid or fair boost editorial tag
      const p = this.game.player;
      if (p.paidBoostTimer > 0 || p.equalBoostTimer > 0) {
        const pLabel = p.paidBoostTimer > 0 ? 'PAID VISIBILITY.' : 'EQUAL BOOST.';
        const alpha = Math.min(1, p.paidBoostTimer || p.equalBoostTimer) * fadeAlpha;
        const pr = this.game.getPlayerDisplayRadius();
        ctx.globalAlpha = alpha;
        ctx.font = '800 10px "Helvetica Neue", Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const tw = ctx.measureText(pLabel).width;
        const ty = Math.max(56, p.y - pr - 8);
        ctx.fillStyle = P.bg;
        ctx.fillRect(p.x - tw * 0.5 - 4, ty - 12, tw + 8, 13);
        ctx.fillStyle = P.teal;
        ctx.fillText(pLabel, p.x, ty);
      }
      ctx.restore();
    }

    renderStartPoster(ctx, time, chaos) {
      const P = global.POSTER_PALETTE;

      this.fx.drawSteppedContours(ctx, 0.9);
      this.fx.drawScanlineStripColumns(ctx, time, 0.55);
      this.fx.drawGlitchBlocks(ctx, time, 0.42);

      // Ambient overlapping circles (Poster 2 signature framing)
      for (const v of this.game.voices) {
        const glitch = seededRand(Math.floor(time * 6) + Math.floor(v.seed)) > 0.9;
        this.drawCircleWithGlitch(ctx, v.x, v.y, v.r, this.toneToColor(v.tone), time, v.seed, glitch, false);
      }

      this.drawParticles(ctx, time, 0.85);

      // Massive stacked Poster 1 / Poster 2 style headline: MAKE / YOURSELF / VISIBLE.
      const maxW = this.width * 0.84;
      const maxH = this.height * 0.62;
      const fontPx = Math.max(46, Math.min(165, Math.floor(Math.min(maxW / 5.4, maxH / 3.05))));
      const lineStep = fontPx * 0.96;
      const centerY = this.height * 0.45;
      const centerX = this.width * 0.5;

      this.fx.drawPosterWord(ctx, 'MAKE', centerX, centerY - lineStep, fontPx, P.black, time, 0);
      this.fx.drawPosterWord(ctx, 'YOURSELF', centerX, centerY, fontPx, P.grayBlue, time, 1);
      this.fx.drawPosterWord(ctx, 'VISIBLE.', centerX, centerY + lineStep, fontPx, P.teal, time, 2);

      // Subtle random digital noise specks across the entire poster
      ctx.save();
      ctx.fillStyle = P.black;
      const bucket = Math.floor(time * 8);
      for (let i = 0; i < 24; i++) {
        const nx = seededRand(bucket + i * 7) * this.width;
        const ny = seededRand(bucket + i * 11) * this.height;
        ctx.fillRect(nx, ny, 2 + seededRand(i) * 4, 2);
      }
      ctx.restore();

      void chaos;
    }

    renderGameplay(ctx, time, chaos, fadeAlpha) {
      const P = global.POSTER_PALETTE;

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      this.fx.drawSteppedContours(ctx, 0.4 + chaos * 0.6);
      this.fx.drawBackgroundCampaignCopy(ctx, time, chaos);
      this.fx.drawScanlineStripColumns(ctx, time, chaos);
      this.fx.drawGlitchBlocks(ctx, time, chaos);
      ctx.restore();

      // Depth-sort all circles by radius ascending so larger circles cover smaller ones
      const entities = this.game.voices.map((v) => ({
        x: v.x,
        y: v.y,
        r: v.r,
        color: this.toneToColor(v.tone),
        seed: v.seed,
        glitch: v.boostTimer > 0 || (chaos > 0.55 && seededRand(Math.floor(time * 10) + Math.floor(v.seed)) > 0.92),
        isPlayer: false
      }));

      const playerDisplayR = this.game.getPlayerDisplayRadius();
      entities.push({
        x: this.game.player.x,
        y: this.game.player.y,
        r: playerDisplayR,
        color: P.teal,
        seed: 777,
        glitch: this.game.player.glitchTimer > 0 || this.game.player.paidBoostTimer > 0,
        isPlayer: true
      });

      entities.sort((a, b) => a.r - b.r);

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      for (const ent of entities) {
        this.drawCircleWithGlitch(
          ctx,
          ent.x,
          ent.y,
          ent.r,
          ent.color,
          time,
          ent.seed,
          ent.glitch,
          ent.isPlayer
        );
      }
      ctx.restore();

      this.drawParticles(ctx, time, fadeAlpha);
      this.drawOverlapGlitches(ctx, time, fadeAlpha);
      this.drawBoostTags(ctx, this.game.voices, time, fadeAlpha);
    }

    renderEndedBackdrop(ctx, time) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      this.fx.drawSteppedContours(ctx, 0.3);
      ctx.globalAlpha = 0.16;
      this.fx.drawScanlineStripColumns(ctx, time, 0.15);
      ctx.restore();
    }

    render() {
      const P = global.POSTER_PALETTE;
      const ctx = this.ctx;
      const time = this.game.ambientTime;
      const chaos = this.game.getChaosLevel();
      const fadeAlpha = this.game.getFadeAlpha();

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      ctx.fillStyle = P.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.game.state === 'start') {
        this.renderStartPoster(ctx, time, chaos);
      } else if (this.game.state === 'playing' || this.game.state === 'ending') {
        this.renderGameplay(ctx, time, chaos, fadeAlpha);
      } else if (this.game.state === 'ended') {
        this.renderEndedBackdrop(ctx, time);
      }

      ctx.restore();
    }
  }

  global.PosterGameRenderer = PosterGameRenderer;
})(window);
