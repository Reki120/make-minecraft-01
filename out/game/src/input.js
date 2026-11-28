// Keyboard and mouse, with pointer lock. Movement keys are read as held state; slots, restart and
// menu confirms are queued so a key press is never lost between frames. Clicks only count while the
// pointer is locked, so the title screen's buttons stay clickable.
(function () {
  'use strict';

  const { HOTBAR } = window.TW;

  function createInput(canvas) {
    const held = new Set();
    const queued = { restart: false, confirm: false, slot: -1, slotDelta: 0 };
    const lockListeners = [];
    const state = {
      mouseDX: 0,
      mouseDY: 0,
      mine: false,
      place: false,
      locked: false,
      canvas,
    };

    function lock() {
      if (state.locked) return;
      const request = canvas.requestPointerLock();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    }

    window.addEventListener('keydown', (event) => {
      if (event.repeat) {
        if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
        return;
      }
      held.add(event.code);
      if (event.code === 'KeyR') queued.restart = true;
      if (event.code === 'Enter' || event.code === 'Space') queued.confirm = true;
      if (event.code.startsWith('Digit')) {
        const n = Number.parseInt(event.code.slice(5), 10);
        if (Number.isInteger(n) && n >= 1 && n <= HOTBAR.length) queued.slot = n - 1;
      }
      if (event.code === 'Space' || event.code.startsWith('Arrow') || event.code === 'Tab') event.preventDefault();
    });

    window.addEventListener('keyup', (event) => held.delete(event.code));
    window.addEventListener('blur', () => held.clear());

    canvas.addEventListener('mousedown', (event) => {
      if (!state.locked) {
        if (event.button === 0) lock();
        return;
      }
      if (event.button === 0) state.mine = true;
      if (event.button === 2) state.place = true;
    });

    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) state.mine = false;
      if (event.button === 2) state.place = false;
    });

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('mousemove', (event) => {
      if (!state.locked) return;
      state.mouseDX += event.movementX || 0;
      state.mouseDY += event.movementY || 0;
    });

    window.addEventListener('wheel', (event) => {
      if (!state.locked) return;
      queued.slotDelta += event.deltaY > 0 ? 1 : -1;
      event.preventDefault();
    }, { passive: false });

    document.addEventListener('pointerlockchange', () => {
      state.locked = document.pointerLockElement === canvas;
      if (!state.locked) {
        state.mine = false;
        state.place = false;
        held.clear();
      }
      for (const fn of lockListeners) fn(state.locked);
    });

    /** The mouse distance since the last call, and reset it. */
    function takeMouse() {
      const dx = state.mouseDX;
      const dy = state.mouseDY;
      state.mouseDX = 0;
      state.mouseDY = 0;
      return { dx, dy };
    }

    function controls() {
      const forward = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
      const strafe = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
      return {
        forward,
        strafe,
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        mine: state.mine,
        place: state.place,
      };
    }

    function takeSlotChange() {
      const change = queued.slot;
      queued.slot = -1;
      return change;
    }

    function takeWheel() {
      const d = queued.slotDelta;
      queued.slotDelta = 0;
      return d;
    }

    function takeRestart() {
      const r = queued.restart;
      queued.restart = false;
      return r;
    }

    function takeConfirm() {
      const c = queued.confirm;
      queued.confirm = false;
      return c;
    }

    function onLock(fn) {
      lockListeners.push(fn);
    }

    function release() {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    }

    window.TWInput = {
      state, lock, release, takeMouse, controls, takeSlotChange, takeWheel, takeRestart, takeConfirm, onLock,
    };
    return window.TWInput;
  }

  window.TW = window.TW || {};
  window.TW.createInput = createInput;
})();
