// Everything the player reads: the shard score, the turn countdown with its direction arrow, the
// hotbar of block portraits cut straight from the atlas, the shelter warning, short messages, and
// the title, pause and end screens.
(function () {
  'use strict';

  const { BLOCKS, HOTBAR, RULES } = window.TW;

  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function createHud(atlas) {
    const el = {
      hud: document.getElementById('hud'),
      shards: document.getElementById('shardCount'),
      goal: document.getElementById('goalCount'),
      arrow: document.getElementById('gravityArrow'),
      time: document.getElementById('gravityTime'),
      label: document.getElementById('gravityLabel'),
      fill: document.getElementById('gravityFill'),
      tag: document.getElementById('modeTag'),
      risk: document.getElementById('risk'),
      toast: document.getElementById('toast'),
      hotbar: document.getElementById('hotbar'),
      slotName: document.getElementById('slotName'),
      crosshair: document.getElementById('crosshair'),
      flash: document.getElementById('flash'),
      title: document.getElementById('title'),
      pause: document.getElementById('pause'),
      over: document.getElementById('over'),
      overTitle: document.getElementById('overTitle'),
      overReason: document.getElementById('overReason'),
      overStats: document.getElementById('overStats'),
      best: document.getElementById('bestTime'),
      seed: document.getElementById('seedLine'),
    };

    const slots = [];
    HOTBAR.forEach((id, i) => {
      const block = BLOCKS[id];
      const slot = document.createElement('div');
      slot.className = 'slot';
      const img = document.createElement('img');
      img.alt = block.name;
      img.src = atlas.tileDataURL(block.tiles[1]);
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(i + 1);
      slot.appendChild(img);
      slot.appendChild(num);
      el.hotbar.appendChild(slot);
      slots.push({ root: slot, block });
    });

    let lastSlot = -1;

    function update(game, extras) {
      const run = game.run;
      const mode = run.mode;
      const playing = mode === 'play';

      el.hud.classList.toggle('hidden', !(playing || mode === 'paused'));
      el.title.classList.toggle('hidden', mode !== 'title');
      el.pause.classList.toggle('hidden', mode !== 'paused');
      el.over.classList.toggle('hidden', mode !== 'won' && mode !== 'lost');
      el.crosshair.classList.toggle('hidden', !playing);

      el.shards.textContent = String(run.shards);
      el.goal.textContent = String(run.goal);

      const total = run.flips === 0 ? RULES.firstFlip : RULES.flipEvery;
      const frac = Math.max(0, Math.min(1, run.flipIn / total));
      el.time.textContent = String(Math.ceil(run.flipIn));
      el.fill.style.width = `${(frac * 100).toFixed(1)}%`;
      el.fill.classList.toggle('urgent', run.flipIn < 12);
      el.arrow.textContent = run.up ? '\u2191' : '\u2193';
      el.arrow.classList.toggle('up', run.up);
      el.label.textContent = run.up ? 'SKY PULL' : 'GROUND PULL';
      el.tag.textContent = run.up ? 'walk the ceilings' : 'walk the ground';

      const exposed = run.exposed && !run.up && run.flipIn < 18;
      el.risk.classList.toggle('on', exposed);
      if (exposed) el.risk.textContent = 'NO ROOF — DIG IN OR STAND UNDER STONE';

      if (run.toastTime > 0 && run.toast) {
        el.toast.textContent = run.toast;
        el.toast.classList.add('on');
        el.toast.style.opacity = String(Math.min(1, run.toastTime / 0.5));
      } else {
        el.toast.classList.remove('on');
      }

      if (run.slot !== lastSlot) {
        lastSlot = run.slot;
        slots.forEach((slot, i) => slot.root.classList.toggle('selected', i === run.slot));
        el.slotName.textContent = slots[run.slot] ? slots[run.slot].block.name : '';
      }

      el.flash.style.opacity = String(Math.min(0.7, run.flash * 0.55));

      if (lastSlot === -1 && mode !== 'title') {
        lastSlot = -1;
      }

      if (el.best && extras && extras.bestTime) {
        el.best.textContent = `Best crossing: ${formatTime(extras.bestTime)}`;
      } else if (el.best) {
        el.best.textContent = 'No crossing yet';
      }
      if (el.seed && extras && extras.seed !== undefined) el.seed.textContent = `world #${extras.seed}`;

      if (mode === 'won' || mode === 'lost') {
        el.overTitle.textContent = mode === 'won' ? 'DAWNBREAK' : 'THE TURN TOOK YOU';
        el.overTitle.className = mode === 'won' ? 'won' : 'lost';
        el.overReason.textContent = run.reason || '';
        const flips = run.flips === 1 ? '1 turn' : `${run.flips} turns`;
        el.overStats.textContent = `${run.shards} of ${run.goal} shards  ·  ${formatTime(run.time)}  ·  ${flips}`;
      }
    }

    return { update, slots };
  }

  window.TW = window.TW || {};
  window.TW.createHud = createHud;
  window.TW.formatTime = formatTime;
})();
