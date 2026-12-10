(function (global) {
  'use strict';

  const PALETTE = {
    bg: '#FFFFFF',
    black: '#171414',
    teal: '#347F72',
    grayBlue: '#737D88',
    contour: '#D2D6DC'
  };

  const CAMPAIGN_FRAGMENTS = [
    'WHO CONTROLS WHAT WE SEE?',
    'VISIBILITY IS NOT EQUALITY.',
    'FROM THE RIGHT TO SPEAK TO THE POWER TO BE HEARD.',
    'SILENCE IS NOT CONSENT.',
    'WE ALL HAVE A VOICE, BUT DO WE ALL HAVE THE SAME CHANCE TO BE HEARD?',
    'ALGORITHMS DO NOT AMPLIFY EVERYONE EQUALLY.',
    'IN A WORLD WHERE EVERYONE CAN SPEAK, VISIBILITY HAS BECOME A NEW FORM OF POWER.'
  ];

  function seededRand(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * Generates and renders the editorial graphic elements from both reference posters:
   * - Stepped orthogonal tectonic contours
   * - Vertical scanline pixel-strip stacks
   * - Jagged black glitch blocks with horizontal tear striations
   * - Halftone / circle-packed / scanline-sliced giant display typography
   */
  class PosterFX {
    constructor() {
      this.wordCache = new Map();
      this.contours = [];
      this.stripColumns = [];
      this.glitchBlocks = [];
      this.width = 0;
      this.height = 0;
    }

    rebuildLayout(width, height) {
      if (width <= 0 || height <= 0) return;
      this.width = width;
      this.height = height;
      this.wordCache.clear();
      this.generateContours();
      this.generateStripColumns();
      this.generateGlitchBlocks();
    }

    generateContours() {
      this.contours = [];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const pts = [];
        let x = seededRand(i * 3 + 1) * this.width;
        let y = seededRand(i * 3 + 2) * this.height;
        const steps = 8 + Math.floor(seededRand(i * 3 + 3) * 10);
        pts.push({ x, y });
        for (let s = 0; s < steps; s++) {
          const len = 35 + seededRand(i * 19 + s) * 110;
          if (s % 2 === 0) {
            x += (seededRand(i * 23 + s) > 0.5 ? 1 : -1) * len;
          } else {
            y += (seededRand(i * 29 + s) > 0.5 ? 1 : -1) * len;
          }
          pts.push({ x, y });
        }
        this.contours.push(pts);
      }
    }

    generateStripColumns() {
      this.stripColumns = [];
      const colCount = 6;
      for (let c = 0; c < colCount; c++) {
        const xRatio = 0.08 + seededRand(c * 7 + 5) * 0.84;
        const yStart = seededRand(c * 11 + 2) * 0.35;
        const rowCount = 26 + Math.floor(seededRand(c * 13 + 3) * 32);
        const rows = [];
        for (let r = 0; r < rowCount; r++) {
          rows.push({
            offset: (seededRand(c * 100 + r) - 0.5) * 38,
            w: 14 + seededRand(c * 200 + r) * 86,
            isTeal: seededRand(c * 300 + r) > 0.88,
            isGray: seededRand(c * 400 + r) > 0.55,
            split: seededRand(c * 500 + r) > 0.6
          });
        }
        this.stripColumns.push({
          xRatio,
          yStart,
          rows,
          phase: seededRand(c * 17) * Math.PI * 2
        });
      }
    }

    generateGlitchBlocks() {
      this.glitchBlocks = [];
      for (let i = 0; i < 8; i++) {
        this.glitchBlocks.push({
          xRatio: seededRand(i * 31 + 1) * 0.9,
          yRatio: seededRand(i * 31 + 2) * 0.85,
          w: 40 + seededRand(i * 31 + 3) * 140,
          h: 24 + seededRand(i * 31 + 4) * 90,
          seed: i * 17 + 3
        });
      }
    }

    getWordBitmap(text, fontPx) {
      const key = `${text}_${Math.round(fontPx)}`;
      if (this.wordCache.has(key)) return this.wordCache.get(key);

      const off = document.createElement('canvas');
      const octx = off.getContext('2d');
      const font = `900 ${fontPx}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      octx.font = font;
      const metrics = octx.measureText(text);
      const w = Math.ceil(metrics.width + 24);
      const h = Math.ceil(fontPx * 1.12);
      off.width = w;
      off.height = h;

      octx.font = font;
      octx.textBaseline = 'middle';
      octx.textAlign = 'center';
      octx.fillStyle = '#000000';
      octx.fillText(text, w / 2, h / 2);

      const img = octx.getImageData(0, 0, w, h).data;
      const dots = [];
      const step = Math.max(6, Math.round(fontPx * 0.068));

      for (let y = Math.floor(step / 2); y < h; y += step) {
        for (let x = Math.floor(step / 2); x < w; x += step) {
          const alpha = img[(y * w + x) * 4 + 3];
          if (alpha > 110) {
            dots.push({
              x: x - w / 2,
              y: y - h / 2,
              r: step * (0.34 + seededRand(x * 7 + y * 13) * 0.2),
              jitterSeed: x * 31 + y * 17
            });
          }
        }
      }

      const entry = { canvas: off, w, h, dots, step };
      this.wordCache.set(key, entry);
      return entry;
    }

    drawSteppedContours(ctx, intensity = 1) {
      ctx.save();
      ctx.strokeStyle = PALETTE.contour;
      ctx.lineWidth = 1;
      ctx.globalAlpha = Math.min(0.95, 0.55 + intensity * 0.35);

      for (const pts of this.contours) {
        if (pts.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(Math.round(pts[0].x) + 0.5, Math.round(pts[0].y) + 0.5);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(Math.round(pts[i].x) + 0.5, Math.round(pts[i].y) + 0.5);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    drawScanlineStripColumns(ctx, time, chaos) {
      ctx.save();
      const visibleCols = Math.max(2, Math.round(2 + chaos * (this.stripColumns.length - 2)));

      for (let c = 0; c < visibleCols; c++) {
        const col = this.stripColumns[c];
        const baseX = col.xRatio * this.width;
        const baseY = col.yStart * this.height;
        const maxRows = Math.floor(col.rows.length * (0.35 + chaos * 0.65));

        for (let r = 0; r < maxRows; r++) {
          const row = col.rows[r];
          const glitchStep = Math.floor(time * 9 + r * 0.3);
          const shift =
            Math.sin(time * 3.1 + col.phase + r * 0.25) * 7 +
            (seededRand(glitchStep + r + c * 99) > 0.92 ? (seededRand(glitchStep * 3) - 0.5) * 28 : 0);

          const x = baseX + row.offset + shift;
          const y = baseY + r * 6;
          if (y > this.height - 20) break;

          ctx.fillStyle = row.isTeal
            ? PALETTE.teal
            : row.isGray
              ? PALETTE.grayBlue
              : PALETTE.black;

          if (row.split) {
            const leftW = row.w * 0.44;
            const rightW = row.w * 0.38;
            ctx.fillRect(x, y, leftW, 2.5);
            ctx.fillRect(x + leftW + 6, y, rightW, 2.5);
          } else {
            ctx.fillRect(x, y, row.w, 2.5);
          }
        }
      }
      ctx.restore();
    }

    drawGlitchBlocks(ctx, time, chaos) {
      if (chaos < 0.08) return;
      ctx.save();
      const activeCount = Math.min(this.glitchBlocks.length, Math.ceil(chaos * this.glitchBlocks.length));
      const frameBucket = Math.floor(time * 7);

      for (let i = 0; i < activeCount; i++) {
        const b = this.glitchBlocks[i];
        const pulse = seededRand(frameBucket + b.seed);
        if (pulse < 0.32 - chaos * 0.22) continue;

        const bx = b.xRatio * this.width + (seededRand(frameBucket * 2 + i) - 0.5) * 18;
        const by = b.yRatio * this.height;

        ctx.fillStyle = PALETTE.black;
        const slices = 5;
        const sliceH = b.h / slices;
        for (let s = 0; s < slices; s++) {
          const dx = (seededRand(b.seed + s + frameBucket) - 0.5) * 26 * chaos;
          const sw = b.w * (0.55 + seededRand(b.seed * 2 + s) * 0.45);
          ctx.fillRect(bx + dx, by + s * sliceH, sw, sliceH + 0.5);
        }

        // White digital dropout specks inside block (matches Poster 1)
        ctx.fillStyle = PALETTE.bg;
        for (let k = 0; k < 4; k++) {
          const wx = bx + seededRand(frameBucket + k * 13 + i) * b.w * 0.7;
          const wy = by + seededRand(frameBucket + k * 29 + i) * b.h * 0.7;
          ctx.fillRect(wx, wy, 5 + seededRand(k + i) * 10, 3);
        }
      }
      ctx.restore();
    }

    /**
     * Draws fragmented editorial campaign copy across the canvas that gets
     * partially occluded by circles and noise as chaos grows.
     */
    drawBackgroundCampaignCopy(ctx, time, chaos) {
      ctx.save();
      const count = Math.min(CAMPAIGN_FRAGMENTS.length, 2 + Math.floor(chaos * 6));
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      for (let i = 0; i < count; i++) {
        const phrase = CAMPAIGN_FRAGMENTS[i];
        const rx = 0.05 + seededRand(i * 41 + 3) * 0.48;
        const ry = 0.14 + seededRand(i * 41 + 7) * 0.72;
        const isBold = i < 4;
        const size = isBold ? 15 : 12;

        ctx.font = `${isBold ? 800 : 500} ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        ctx.fillStyle = i % 3 === 2 ? PALETTE.grayBlue : PALETTE.black;
        ctx.globalAlpha = 0.25 + chaos * 0.45;

        const glitchTick = Math.floor(time * 8 + i);
        const gx =
          seededRand(glitchTick + i * 7) > 0.88
            ? (seededRand(glitchTick * 3) - 0.5) * 14
            : 0;
        const x = rx * this.width + gx;
        const y = ry * this.height;

        ctx.fillText(phrase, x, y);

        // Occasional horizontal tear cutout over the text (matches Poster 2)
        if (chaos > 0.25 && seededRand(glitchTick + i * 19) > 0.55) {
          const textW = ctx.measureText(phrase).width;
          ctx.fillStyle = PALETTE.bg;
          ctx.globalAlpha = 0.9;
          ctx.fillRect(x + textW * 0.25, y + size * 0.35, textW * 0.22, 3);
        }
      }
      ctx.restore();
    }

    /**
     * Renders a stacked poster word (e.g. MAKE / YOURSELF / VISIBLE.) cycling between
     * crisp editorial glyphs, horizontal scanline slicing, and halftone dot-matrix disintegration.
     */
    drawPosterWord(ctx, text, cx, cy, fontPx, color, time, wordIndex) {
      const bmp = this.getWordBitmap(text, fontPx);
      const cycle = (time * 0.65 + wordIndex * 0.85) % 4.0;
      const glitchBucket = Math.floor(time * 10 + wordIndex * 7);

      ctx.save();
      ctx.fillStyle = color;

      if (cycle < 1.35) {
        // Mode A: Crisp bold letterform with horizontal glitch slice tears
        const slices = 10;
        const sliceH = bmp.h / slices;
        for (let s = 0; s < slices; s++) {
          const tear =
            seededRand(glitchBucket + s * 11) > 0.78
              ? (seededRand(glitchBucket * 3 + s) - 0.5) * 24
              : 0;
          const sy = s * sliceH;
          ctx.save();
          ctx.beginPath();
          ctx.rect(cx - bmp.w / 2 - 40, cy - bmp.h / 2 + sy, bmp.w + 80, sliceH + 0.8);
          ctx.clip();
          ctx.font = `900 ${fontPx}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, cx + tear, cy);
          ctx.restore();
        }
      } else if (cycle < 2.65) {
        // Mode B: Poster 1 & 2 Halftone dot-grid disintegration
        const dotCount = bmp.dots.length;
        for (let i = 0; i < dotCount; i++) {
          const d = bmp.dots[i];
          const drop = seededRand(d.jitterSeed + glitchBucket) > 0.92;
          if (drop) continue;
          const dx =
            seededRand(d.jitterSeed + glitchBucket * 2) > 0.9
              ? (seededRand(glitchBucket + i) - 0.5) * 6
              : 0;
          ctx.beginPath();
          ctx.arc(cx + d.x + dx, cy + d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Mode C: Hybrid solid + eroded halftone edge spray (matches Poster 1 middle frames)
        ctx.font = `900 ${fontPx}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, cy);

        // Punch out white horizontal scanline slices + black halftone speckles
        ctx.fillStyle = PALETTE.bg;
        for (let k = 0; k < 5; k++) {
          const sy = cy - bmp.h * 0.4 + seededRand(glitchBucket + k * 5) * bmp.h * 0.8;
          const sx = cx - bmp.w * 0.45 + seededRand(glitchBucket + k * 9) * bmp.w * 0.6;
          ctx.fillRect(sx, sy, 28 + seededRand(k + wordIndex) * 80, 2.5);
        }

        ctx.fillStyle = color;
        for (let i = 0; i < bmp.dots.length; i += 4) {
          const d = bmp.dots[i];
          if (seededRand(d.jitterSeed + glitchBucket) > 0.6) {
            ctx.beginPath();
            ctx.arc(cx + d.x + (seededRand(i) - 0.5) * 14, cy + d.y + (seededRand(i + 3) - 0.5) * 8, d.r * 0.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.restore();
    }
  }

  global.PosterFX = PosterFX;
  global.POSTER_PALETTE = PALETTE;
})(window);
