// Boot and the loop. Builds the atlas, world, renderer, HUD and audio, then runs a fixed 1/60 s
// simulation while painting every frame. Owns the screens' buttons and the pointer lock, and stages
// a screenshot scene instead of playing when the URL carries ?shot=.
//
//   ?seed=N fixes the world.  ?shot=start|play|build|end stages that scene, paints it and sets
//   window.__shotReady for a screenshot.
(function () {
  'use strict';

  const STEP = 1 / 60;
  const BEST_KEY = 'tumblewell-best-time';
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') || '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : window.TW.RULES.seed;

  function readBest() {
    try {
      return Number.parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0;
    } catch (error) {
      return 0;
    }
  }

  function saveBest(seconds) {
    const best = readBest();
    if (best > 0 && seconds >= best) return best;
    try {
      window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
    } catch (error) {
      // A browser with storage off simply keeps no record.
    }
    return Math.floor(seconds);
  }

  function main() {
    const canvas = document.getElementById('game');
    const atlas = window.TW.makeAtlas();
    const waterTexture = window.TW.makeWaterTexture();
    const game = window.TW.createGame(seed);
    const renderer = window.TW.createRenderer(canvas, game.world, atlas, waterTexture);
    const hud = window.TW.createHud(atlas);
    const audio = window.TW.createAudio();
    const input = window.TW.createInput(canvas);
    const run = game.run;
    let bestTime = readBest();
    let currentSeed = seed;
    let pendingLock = 0;

    renderer.rebuildWorld();

    function refreshHud() {
      hud.update(game, { bestTime, seed: currentSeed });
    }

    function beginRun(newSeed) {
      if (newSeed !== undefined && newSeed !== currentSeed) {
        currentSeed = newSeed;
        game.reset(currentSeed);
        renderer.rebuildWorld();
      }
      game.start();
      input.takeMouse();
      audio.ensure();
      audio.play('start');
      renderer.rebuildWorld();
      refreshHud();
      pendingLock = performance.now();
      input.lock();
    }

    function restart() {
      const next = Math.floor(Math.random() * 900000) + 1000;
      beginRun(next);
    }

    function handleEvents() {
      if (game.events.length === 0) return;
      for (const event of game.events.splice(0)) {
        if (event === 'mine') audio.play('mine', Math.floor(run.time * 10) % 7);
        else if (event === 'place') audio.play('place');
        else if (event === 'pickup') audio.play('pickup');
        else if (event === 'flip') audio.play('flip');
        else if (event === 'start') audio.play('jump');
        else if (event === 'win') {
          bestTime = saveBest(run.time);
          audio.play('win');
          input.release();
        } else if (event === 'lose') {
          audio.play('lose');
          input.release();
        }
      }
    }

    document.getElementById('playBtn').addEventListener('click', () => beginRun());
    document.getElementById('resumeBtn').addEventListener('click', () => {
      run.mode = 'play';
      pendingLock = performance.now();
      input.lock();
      refreshHud();
    });
    document.getElementById('againBtn').addEventListener('click', () => restart());

    input.onLock((locked) => {
      if (locked) {
        pendingLock = 0;
        if (run.mode === 'paused') run.mode = 'play';
      } else if (run.mode === 'play') {
        run.mode = 'paused';
      }
      refreshHud();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && run.mode === 'play') {
        run.mode = 'paused';
        input.release();
      }
    });

    function readInput() {
      const modes = run.mode;
      if (input.state.locked && modes === 'play') {
        const mouse = input.takeMouse();
        if (mouse.dx !== 0 || mouse.dy !== 0) game.player.look(mouse.dx, mouse.dy);
      } else {
        input.takeMouse();
      }
      if (modes === 'play') {
        const slot = input.takeSlotChange();
        if (slot >= 0) game.setSlot(slot);
        const wheel = input.takeWheel();
        if (wheel !== 0) game.setSlot((run.slot + wheel + window.TW.HOTBAR.length) % window.TW.HOTBAR.length);
      } else {
        input.takeSlotChange();
        input.takeWheel();
      }
      if (input.takeRestart()) {
        restart();
        return;
      }
      if (modes !== 'play' && input.takeConfirm()) {
        if (modes === 'title') beginRun();
        else if (modes === 'won' || modes === 'lost') restart();
      } else {
        input.takeConfirm();
      }
    }

    window.__tw = { game, renderer, hud, input, atlas };
    window.__shotDebug = {};

    if (shot) {
      const staged = window.TW.stageShot(shot, game, renderer, currentSeed, bestTime);
      if (staged) bestTime = staged;
      hud.update(game, { bestTime, seed: currentSeed });
      let painted = 0;
      const paint = () => {
        renderer.draw(game, STEP);
        hud.update(game, { bestTime, seed: currentSeed });
        painted += 1;
        if (painted < 3) requestAnimationFrame(paint);
        else window.__shotReady = true;
      };
      requestAnimationFrame(paint);
      return;
    }

    refreshHud();

    let accumulator = 0;
    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const elapsed = Math.min(0.2, Math.max(0, (now - last) / 1000));
      last = now;

      readInput();
      if (run.mode === 'play' && !input.state.locked && pendingLock > 0 && now - pendingLock > 1600) {
        pendingLock = 0;
        run.mode = 'paused';
        refreshHud();
      }

      if (run.mode === 'play') {
        accumulator += elapsed;
        let guard = 0;
        while (accumulator >= STEP && guard < 8) {
          game.update(STEP, input.controls());
          accumulator -= STEP;
          guard += 1;
          if (run.mode !== 'play') {
            accumulator = 0;
            break;
          }
        }
      } else {
        accumulator = 0;
        if (run.mode === 'title') game.update(elapsed, { forward: 0, strafe: 0, jump: false, sprint: false, mine: false, place: false });
      }

      handleEvents();
      refreshHud();
      renderer.draw(game, elapsed);
    }

    requestAnimationFrame(frame);
  }

  main();
})();
