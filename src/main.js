(function (global) {
  'use strict';

  function bootstrap() {
    const canvas = document.getElementById('game-canvas');
    const stage = document.getElementById('poster-stage');

    const topLeftCap = document.getElementById('top-left-caption');
    const topRightCap = document.getElementById('top-right-caption');
    const visibilityReadout = document.getElementById('visibility-readout');
    const modeTag = document.getElementById('mode-tag');
    const timerReadout = document.getElementById('timer-readout');
    const statVisibility = document.getElementById('stat-visibility');
    const statObscured = document.getElementById('stat-obscured');
    const statPoints = document.getElementById('stat-points');
    const statTimer = document.getElementById('stat-timer');

    const gameplayBar = document.getElementById('gameplay-bar');
    const btnPayBoost = document.getElementById('btn-pay-boost');
    const actionStatus = document.getElementById('action-status');

    const startScreen = document.getElementById('start-screen');
    const btnStart = document.getElementById('btn-start');

    const endScreen = document.getElementById('end-screen');
    const endSystemTag = document.getElementById('end-system-tag');
    const endHeadline = document.getElementById('end-headline');
    const endSubhead = document.getElementById('end-subhead');
    const endReveal = document.getElementById('end-reveal');
    const revealLine1 = document.getElementById('reveal-line-1');
    const revealLine2 = document.getElementById('reveal-line-2');
    const endActions = endScreen.querySelector('.end-actions');
    const endVisibility = document.getElementById('end-visibility');
    const endObscured = document.getElementById('end-obscured');
    const endCovered = document.getElementById('end-covered');
    const endCompareSep = document.getElementById('end-compare-sep');
    const endCompare = document.getElementById('end-compare');
    const btnRestart = document.getElementById('btn-restart');
    const btnFairMode = document.getElementById('btn-fair-mode');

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
        modeTag.hidden = true;
        timerReadout.hidden = true;
        gameplayBar.hidden = true;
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
        modeTag.hidden = false;
        timerReadout.hidden = false;
        gameplayBar.hidden = false;

        modeTag.textContent = game.mode === 'fair' ? 'SYSTEM: FAIR (EQUAL)' : 'SYSTEM: UNEQUAL';
        updateTelemetry();
      } else if (state === 'ending') {
        visibilityReadout.hidden = true;
        modeTag.hidden = true;
        timerReadout.hidden = true;
        gameplayBar.hidden = true;
        topLeftCap.hidden = false;
        topRightCap.hidden = false;
      } else if (state === 'ended') {
        const outcome = game.getEndingOutcome();
        endSystemTag.textContent = outcome.systemTag;
        endHeadline.textContent = outcome.headline;
        endSubhead.textContent = outcome.subhead;
        revealLine1.textContent = outcome.reveal1;
        revealLine2.textContent = outcome.reveal2;

        endVisibility.textContent = `${game.visibilityPct.toFixed(1)}%`;
        endObscured.textContent = `${game.obscuredPct}%`;
        endCovered.textContent = `${game.coveredIds.size} VOICES`;

        const otherMode = game.mode === 'fair' ? 'unequal' : 'fair';
        const otherRes = game.lastResults[otherMode];
        if (otherRes) {
          const label = otherMode === 'fair' ? 'FAIR' : 'UNEQUAL';
          endCompare.textContent = `VS ${label}: ${otherRes.visibilityPct.toFixed(1)}% VISIBILITY · ${otherRes.obscuredPct}% OBSCURED`;
          endCompare.hidden = false;
          endCompareSep.hidden = false;
        } else {
          endCompare.hidden = true;
          endCompareSep.hidden = true;
        }

        if (game.mode === 'fair') {
          btnRestart.textContent = '[ PLAY FAIR AGAIN ]';
          btnFairMode.textContent = '[ REPLAY STANDARD MODE ]';
        } else {
          btnRestart.textContent = '[ PLAY AGAIN ]';
          btnFairMode.textContent = '[ REPLAY IN FAIR MODE ]';
        }

        endScreen.hidden = false;
        void endScreen.offsetWidth;
        endScreen.classList.add('visible');

        clearEndTimers();
        revealTimerId = setTimeout(() => {
          endReveal.classList.add('revealed');
          endActions.classList.add('revealed');
        }, 700);
      }
    }

    function updateTelemetry() {
      if (game.state !== 'playing') return;

      statVisibility.textContent = `${game.visibilityPct.toFixed(1)}%`;
      statObscured.textContent = `${game.obscuredPct}%`;
      statPoints.textContent = String(game.points).padStart(2, '0');
      statTimer.textContent = game.isAtDominantScale()
        ? 'MAX SCALE'
        : `${game.getTimeRemaining().toFixed(1)}s`;

      if (game.mode === 'fair') {
        btnPayBoost.disabled = true;
        btnPayBoost.classList.remove('active-boost');
        btnPayBoost.textContent = '[ PAY TO BE SEEN · DISABLED IN FAIR MODE ]';
        actionStatus.textContent =
          game.player.equalBoostTimer > 0
            ? `EQUAL BOOST ACTIVE FOR ALL CIRCLES · ${game.player.equalBoostTimer.toFixed(1)}S`
            : 'ALL VOICES RECEIVE EQUAL PERIODIC BOOSTS';
      } else if (game.player.paidBoostTimer > 0) {
        btnPayBoost.disabled = true;
        btnPayBoost.classList.add('active-boost');
        btnPayBoost.textContent = `[ PAID VISIBILITY ACTIVE · ${game.player.paidBoostTimer.toFixed(1)}S ]`;
        actionStatus.textContent = 'PURCHASED AMPLIFICATION IN EFFECT';
      } else {
        btnPayBoost.classList.remove('active-boost');
        const canAfford = game.points >= global.PAID_BOOST_COST;
        btnPayBoost.disabled = !canAfford;
        btnPayBoost.textContent = `[ PAY TO BE SEEN · ${global.PAID_BOOST_COST} PTS ]`;
        actionStatus.textContent = canAfford
          ? 'READY — CLICK OR PRESS [B] TO BUY TEMPORARY REACH'
          : `NEED ${global.PAID_BOOST_COST - game.points} MORE PTS TO BOOST`;
      }
    }

    btnStart.addEventListener('click', (e) => {
      e.currentTarget.blur();
      game.startGame('unequal');
    });

    btnPayBoost.addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (game.activatePaidBoost()) {
        updateTelemetry();
      }
    });

    btnRestart.addEventListener('click', (e) => {
      e.currentTarget.blur();
      game.startGame(game.mode);
    });

    btnFairMode.addEventListener('click', (e) => {
      e.currentTarget.blur();
      const nextMode = game.mode === 'fair' ? 'unequal' : 'fair';
      game.startGame(nextMode);
    });

    function handlePointerMove(e) {
      if (game.state !== 'playing') return;
      const rect = canvas.getBoundingClientRect();
      game.setPointer(e.clientX - rect.left, e.clientY - rect.top);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    canvas.addEventListener('pointerdown', handlePointerMove);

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

        if ((e.code === 'KeyB' || e.key === 'b' || e.key === 'B') && game.state === 'playing') {
          e.preventDefault();
          if (game.activatePaidBoost()) {
            updateTelemetry();
          }
          return;
        }

        if ((e.code === 'Space' || e.code === 'Enter') && (game.state === 'start' || game.state === 'ended')) {
          e.preventDefault();
          game.startGame(game.mode);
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
