// The walker: an axis-aligned box that collides with the voxel grid, a look direction from the
// mouse, and a DDA ray for mining and building. There is no permanent "down" here: the caller
// hands in a gravity direction each step, so the same body walks floors and ceilings.
(function () {
  'use strict';

  const { B, BLOCKS, PHYSICS } = window.TW;

  function createPlayer(world) {
    const pos = { x: 48, y: 40, z: 48 };
    const vel = { x: 0, y: 0, z: 0 };
    const player = {
      pos, vel,
      yaw: Math.PI * 0.25,
      pitch: -0.12,
      onGround: false,
      gravityDir: -1,
      lastFall: 0,
    };

    const hw = PHYSICS.halfWidth;

    function collides(x, y, z) {
      const x0 = Math.floor(x - hw);
      const x1 = Math.floor(x + hw);
      const z0 = Math.floor(z - hw);
      const z1 = Math.floor(z + hw);
      const y0 = Math.floor(y + 0.02);
      const y1 = Math.floor(y + PHYSICS.height - 0.02);
      for (let yy = y0; yy <= y1; yy += 1) {
        for (let zz = z0; zz <= z1; zz += 1) {
          for (let xx = x0; xx <= x1; xx += 1) if (world.isSolid(xx, yy, zz)) return true;
        }
      }
      return false;
    }

    function eye() {
      return { x: pos.x, y: pos.y + PHYSICS.eye, z: pos.z };
    }

    function atFeet(id) {
      return world.get(Math.floor(pos.x), Math.floor(pos.y + 0.1), Math.floor(pos.z)) === id;
    }

    function inWater() {
      const e = eye();
      return world.isWater(Math.floor(e.x), Math.floor(e.y), Math.floor(e.z)) || world.isWater(Math.floor(pos.x), Math.floor(pos.y + 0.4), Math.floor(pos.z));
    }

    function look(dx, dy) {
      player.yaw -= dx * PHYSICS.mouse;
      player.pitch -= dy * PHYSICS.mouse;
      const limit = Math.PI / 2 - 0.02;
      if (player.pitch > limit) player.pitch = limit;
      if (player.pitch < -limit) player.pitch = -limit;
    }

    function lookDir() {
      const cp = Math.cos(player.pitch);
      return {
        x: -Math.sin(player.yaw) * cp,
        y: Math.sin(player.pitch),
        z: -Math.cos(player.yaw) * cp,
      };
    }

    /** Move one axis; returns true when something stopped the move. */
    function moveAxis(axis, amount) {
      if (amount === 0) return false;
      const start = pos[axis];
      const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.02));
      const step = amount / steps;
      for (let i = 0; i < steps; i += 1) {
        pos[axis] += step;
        if (collides(pos.x, pos.y, pos.z)) {
          pos[axis] = start + step * i;
          return true;
        }
      }
      return false;
    }

    /** Take the whole body out of a cell it somehow ended up inside (a safety net after a flip). */
    function unstick() {
      if (!collides(pos.x, pos.y, pos.z)) return;
      // Try toward gravity first (where a body would be resting), then the other way, then sideways.
      for (let i = 1; i < 7; i += 1) {
        for (const dir of [player.gravityDir || 1, -1]) {
          pos.y += dir * i * 0.5;
          if (!collides(pos.x, pos.y, pos.z)) return;
          pos.y -= dir * i * 0.5;
        }
        for (const dir of [1, -1]) {
          pos.x += dir * i * 0.5;
          if (!collides(pos.x, pos.y, pos.z)) return;
          pos.x -= dir * i * 0.5;
          pos.z += dir * i * 0.5;
          if (!collides(pos.x, pos.y, pos.z)) return;
          pos.z -= dir * i * 0.5;
        }
      }
    }

    function update(dt, controls, gravityDir) {
      player.gravityDir = gravityDir;
      if (dt <= 0) return;
      const steps = Math.max(1, Math.ceil(dt / (1 / 90)));
      const h = dt / steps;
      for (let s = 0; s < steps; s += 1) stepOnce(h, controls, gravityDir);
      const ey = eye();
      if (ey.y < -1) player.lastFall = Math.max(player.lastFall, -ey.y);
    }

    function stepOnce(dt, controls, gravityDir) {
      const forward = controls.forward || 0;
      const strafe = controls.strafe || 0;
      const sin = Math.sin(player.yaw);
      const cos = Math.cos(player.yaw);
      let wishX = -sin * forward + cos * strafe;
      let wishZ = -cos * forward - sin * strafe;
      const len = Math.hypot(wishX, wishZ);
      if (len > 1e-4) {
        wishX /= len;
        wishZ /= len;
      } else {
        wishX = 0;
        wishZ = 0;
      }

      const swimming = inWater();
      const speed = (controls.sprint ? PHYSICS.sprint : PHYSICS.walk) * (swimming ? 0.6 : 1);
      const grip = player.onGround ? 14 : 4.6;
      const blend = Math.min(1, grip * dt);
      vel.x += (wishX * speed - vel.x) * blend;
      vel.z += (wishZ * speed - vel.z) * blend;

      if (swimming) {
        // Buoyancy: the water slows the fall, and holding jump strokes against gravity.
        if (controls.jump) vel.y += -gravityDir * 24 * dt;
      } else if (controls.jump && player.onGround) {
        vel.y = -gravityDir * PHYSICS.jump;
        player.onGround = false;
      }

      const gravityScale = swimming ? 0.2 : 1;
      vel.y += gravityDir * PHYSICS.gravity * gravityScale * dt;
      if (swimming) vel.y *= 0.94;
      if (vel.y > PHYSICS.terminal) vel.y = PHYSICS.terminal;
      if (vel.y < -PHYSICS.terminal) vel.y = -PHYSICS.terminal;

      const wasGrounded = player.onGround;
      player.onGround = false;

      const hitX = moveAxis('x', vel.x * dt);
      if (hitX) vel.x = 0;
      const hitZ = moveAxis('z', vel.z * dt);
      if (hitZ) vel.z = 0;

      // A one-block lip is walked over instead of jumped; a ceiling stops it like any other wall.
      if ((hitX || hitZ) && (wasGrounded || player.onGround)) {
        const savedY = pos.y;
        const savedX = pos.x;
        const savedZ = pos.z;
        pos.y = Math.floor(pos.y + 0.001) + 1.03;
        if (!collides(pos.x, pos.y, pos.z)) {
          let moved = false;
          if (hitX && vel.x === 0) {
            const wantX = wishX * speed * dt;
            if (!moveAxis('x', wantX)) moved = true;
          }
          if (hitZ && vel.z === 0) {
            const wantZ = wishZ * speed * dt;
            if (!moveAxis('z', wantZ)) moved = true;
          }
          if (!moved) {
            pos.y = savedY;
            pos.x = savedX;
            pos.z = savedZ;
          }
        } else {
          pos.y = savedY;
        }
      }

      const dy = vel.y * dt;
      const hitY = moveAxis('y', dy);
      if (hitY) {
        if (Math.sign(dy) === gravityDir) player.onGround = true;
        vel.y = 0;
      } else if (dy === 0 && player.onGround === false) {
        // Standing still with no vertical motion: feel for the surface just ahead.
        player.onGround = collides(pos.x, pos.y + gravityDir * 0.06, pos.z) && !collides(pos.x, pos.y, pos.z);
      }
    }

    /** The first solid block under the crosshair, with the face it was hit on. */
    function raycast(reach = PHYSICS.reach) {
      const origin = eye();
      const dir = lookDir();
      let x = Math.floor(origin.x);
      let y = Math.floor(origin.y);
      let z = Math.floor(origin.z);
      const stepX = dir.x > 0 ? 1 : -1;
      const stepY = dir.y > 0 ? 1 : -1;
      const stepZ = dir.z > 0 ? 1 : -1;
      const dx = dir.x === 0 ? Infinity : Math.abs(1 / dir.x);
      const dy = dir.y === 0 ? Infinity : Math.abs(1 / dir.y);
      const dz = dir.z === 0 ? Infinity : Math.abs(1 / dir.z);
      let tx = dir.x === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dir.x);
      let ty = dir.y === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dir.y);
      let tz = dir.z === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) / Math.abs(dir.z);
      let nx = 0;
      let ny = 0;
      let nz = 0;
      let guard = 0;
      while (guard < 256) {
        guard += 1;
        if (x >= 0 && y >= 0 && z >= 0 && x < world.sx && y < world.sy && z < world.sz) {
          const id = world.get(x, y, z);
          if (id !== B.AIR && BLOCKS[id].solid) return { x, y, z, id, nx, ny, nz };
        }
        if (tx <= ty && tx <= tz) {
          if (tx > reach) break;
          x += stepX;
          tx += dx;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else if (ty <= tz) {
          if (ty > reach) break;
          y += stepY;
          ty += dy;
          nx = 0;
          ny = -stepY;
          nz = 0;
        } else {
          if (tz > reach) break;
          z += stepZ;
          tz += dz;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      }
      return null;
    }

    /** Does the player's box overlap a cell holding block `id`? */
    function touching(id) {
      const x0 = Math.floor(pos.x - hw);
      const x1 = Math.floor(pos.x + hw);
      const z0 = Math.floor(pos.z - hw);
      const z1 = Math.floor(pos.z + hw);
      const y0 = Math.floor(pos.y + 0.02);
      const y1 = Math.floor(pos.y + PHYSICS.height - 0.02);
      for (let yy = y0; yy <= y1; yy += 1) {
        for (let zz = z0; zz <= z1; zz += 1) {
          for (let xx = x0; xx <= x1; xx += 1) if (world.get(xx, yy, zz) === id) return true;
        }
      }
      return false;
    }

    function boxFreeAt(x, y, z, id) {
      const block = BLOCKS[id];
      if (!block.solid) return true;
      const x0 = Math.floor(pos.x - hw - 0.02);
      const x1 = Math.floor(pos.x + hw + 0.02);
      const z0 = Math.floor(pos.z - hw - 0.02);
      const z1 = Math.floor(pos.z + hw + 0.02);
      const y0 = Math.floor(pos.y + 0.02);
      const y1 = Math.floor(pos.y + PHYSICS.height - 0.02);
      return !(x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= y0 && y <= y1);
    }

    player.collides = collides;
    player.eye = eye;
    player.look = look;
    player.lookDir = lookDir;
    player.update = update;
    player.raycast = raycast;
    player.touching = touching;
    player.atFeet = atFeet;
    player.inWater = inWater;
    player.unstick = unstick;
    player.boxFreeAt = boxFreeAt;
    player.teleport = (x, y, z) => {
      pos.x = x;
      pos.y = y;
      pos.z = z;
      vel.x = 0;
      vel.y = 0;
      vel.z = 0;
      player.onGround = false;
      unstick();
    };

    return player;
  }

  window.TW = window.TW || {};
  window.TW.createPlayer = createPlayer;
})();
