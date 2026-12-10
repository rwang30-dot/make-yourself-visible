(function (global) {
  'use strict';

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    const stage = document.getElementById('poster-stage');

    const topLeftCap = document.getElementById('top-left-caption');
    const topRightCap = document.getElementById('top-right-caption');
    const visibilityReadout = document.getElementById('visibility-readout');
    const timerReadout = document.getElementById('timer-readout');
    const statVisibility = document.getElementById('stat-visibility');
    const statCovered = document.getElementById('stat-covered');
    const statTimer = document.getElementById('stat-timer');

    const startScreen = document.getElementById('start-screen');
    const btnStart = document.getElementById('btn-start');

    const endScreen = document.getElementById('end-screen');
    const endReveal = document.getElementById('end-reveal');
    const endActions = endScreen.querySelector('.end-actions');
    const endVisibility = document.getElementById('end-visibility');
    const endCovered = document.getElementById('end-covered');
    const btnRestart = document.getElementById('btn-restart');

    const fx = new global.PosterFX();
    const game = new global.VisibilityGame({
      onStateChange: (state) => syncUI(state)
    });
    const renderer = new global.PosterGameRenderer(canvas, game, fx);

    let revealTimerId = null;

    function clearEndTimers() {
      if (revealTimerId) {
        clearTimeout(revealTimerId);
        revealTimerId = null;
      }
    }

    function syncUI(state) {
      if (state === 'start') {
        clearEndTimers();
        startScreen.hidden = false;
        endScreen.hidden = true;
        endScreen.classList.remove('visible');
        endReveal.classList.remove('revealed');
        endActions.classList.remove('revealed');

        topLeftCap.hidden = false;
        topRightCap.hidden = false;
        visibilityReadout.hidden = true;
        timerReadout.hidden = true;
      } else if (state === 'playing') {
        clearEndTimers();
        startScreen.hidden = true;
        endScreen.hidden = true;
        endScreen.classList.remove('visible');
        endReveal.classList.remove('revealed');
        endActions.classList.remove('revealed');

        topLeftCap.hidden = true;
        topRightCap.hidden = true;
        visibilityReadout.hidden = false;
        timerReadout.hidden = false;
      } else if (state === 'ending') {
        // Gameplay decelerating and fading out over ~1.8s
        visibilityReadout.hidden = true;
        timerReadout.hidden = true;
        topLeftCap.hidden = false;
        topRightCap.hidden = false;
      } else if (state === 'ended') {
        endVisibility.textContent = `${game.visibilityPct.toFixed(1)}%`;
        endCovered.textContent = String(game.coveredIds.size);

        endScreen.hidden = false;
        // Force reflow so transition applies cleanly
        void endScreen.offsetWidth;
        endScreen.classList.add('visible');

        clearEndTimers();
        revealTimerId = setTimeout(() => {
          endReveal.classList.add('revealed');
          endActions.classList.add('revealed');
        }, 750);
      }
    }

    function updateTelemetry() {
      if (game.state !== 'playing') return;
      statVisibility.textContent = `${game.visibilityPct.toFixed(1)}%`;
      statCovered.textContent = String(game.coveredIds.size).padStart(2, '0');
      statTimer.textContent = `${game.getTimeRemaining().toFixed(1)}s`;
    }

    // Start & Play Again controls
    btnStart.addEventListener('click', (e) => {
      e.currentTarget.blur();
      game.startGame();
    });

    btnRestart.addEventListener('click', (e) => {
      e.currentTarget.blur();
      game.startGame();
    });

    // Mouse / Pointer tracking on window so fast sweeps and UI edges never drop tracking
    function handlePointerMove(e) {
      if (game.state !== 'playing') return;
      const rect = canvas.getBoundingClientRect();
      game.setPointer(e.clientX - rect.left, e.clientY - rect.top);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    canvas.addEventListener('pointerdown', handlePointerMove);

    // Arrow keys & WASD support
    const KEY_TO_DIR = {
      ArrowUp: 'up',
      Up: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      Down: 'down',
      KeyS: 'down',
      ArrowLeft: 'left',
      Left: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      Right: 'right',
      KeyD: 'right'
    };

    window.addEventListener(
      'keydown',
      (e) => {
        const dir = KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key];
        if (dir) {
          if (game.state === 'playing') {
            e.preventDefault();
            game.setKey(dir, true);
          }
          return;
        }

        if ((e.code === 'Space' || e.code === 'Enter') && (game.state === 'start' || game.state === 'ended')) {
          e.preventDefault();
          game.startGame();
        }
      },
      { capture: true }
    );

    window.addEventListener('keyup', (e) => {
      const dir = KEY_TO_DIR[e.code] || KEY_TO_DIR[e.key];
      if (dir) {
        game.setKey(dir, false);
      }
    });

    // Responsive resizing
    if ('ResizeObserver' in global) {
      const ro = new ResizeObserver(() => renderer.resize());
      ro.observe(stage);
    } else {
      window.addEventListener('resize', () => renderer.resize());
    }

    syncUI(game.state);

    let lastTs = performance.now();
    function frame(now) {
      const dt = (now - lastTs) / 1000;
      lastTs = now;

      game.update(dt);
      renderer.render();
      updateTelemetry();

      global.requestAnimationFrame(frame);
    }
    global.requestAnimationFrame(frame);
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
