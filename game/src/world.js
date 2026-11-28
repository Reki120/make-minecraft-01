// The voxel volume and its rules. Terrain is generated from a seed (rolling loam over slate,
// water at the sea line, ember pools deep down, trees, and floating sky islands to land on when
// the world turns over). The world also owns the twist's physics: amber sand is loose and falls
// in whichever direction gravity points, so a flip sends whole dunes pouring into the sky.
(function () {
  'use strict';

  const { WORLD, B, BLOCKS } = window.TW;

  function createWorld() {
    const sx = WORLD.sx;
    const sy = WORLD.sy;
    const sz = WORLD.sz;
    const cells = new Uint8Array(sx * sy * sz);
    const heights = new Int16Array(sx * sz);
    const dirty = new Set();
    const looseQueue = [];
    const looseQueued = new Set();
    let looseCursor = 0;
    const shards = [];
    const islands = [];
    let looseTimer = 0;

    const index = (x, y, z) => x + sx * (z + sz * y);

    function inside(x, y, z) {
      return x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;
    }

    function get(x, y, z) {
      if (!inside(x, y, z)) return B.AIR;
      return cells[index(x, y, z)];
    }

    function set(x, y, z, id) {
      if (!inside(x, y, z)) return;
      cells[index(x, y, z)] = id;
    }

    function isSolid(x, y, z) {
      return BLOCKS[get(x, y, z)].solid;
    }

    function isWater(x, y, z) {
      return get(x, y, z) === B.WATER;
    }

    function markDirty(x, z) {
      const size = WORLD.chunk;
      const chunksX = Math.ceil(sx / size);
      const chunksZ = Math.ceil(sz / size);
      const cx = Math.floor(x / size);
      const cz = Math.floor(z / size);
      dirty.add(`${cx},${cz}`);
      // A cell on a seam changes the faces of the chunk across it too.
      if (x % size === 0 && cx > 0) dirty.add(`${cx - 1},${cz}`);
      if ((x + 1) % size === 0 && cx < chunksX - 1) dirty.add(`${cx + 1},${cz}`);
      if (z % size === 0 && cz > 0) dirty.add(`${cx},${cz - 1}`);
      if ((z + 1) % size === 0 && cz < chunksZ - 1) dirty.add(`${cx},${cz + 1}`);
    }

    function enqueueLoose(x, y, z) {
      if (!inside(x, y, z)) return;
      if (get(x, y, z) !== B.SAND) return;
      const i = index(x, y, z);
      if (looseQueued.has(i)) return;
      looseQueued.add(i);
      looseQueue.push(i);
    }

    /** Whatever loose blocks touch this cell may now be unsupported. */
    function wakeAround(x, y, z) {
      enqueueLoose(x, y + 1, z);
      enqueueLoose(x, y - 1, z);
      enqueueLoose(x + 1, y, z);
      enqueueLoose(x - 1, y, z);
      enqueueLoose(x, y, z + 1);
      enqueueLoose(x, y, z - 1);
    }

    function carveSphere(cx, cy, cz, r, id) {
      const r2 = r * r;
      for (let y = Math.floor(cy - r); y <= cy + r; y += 1) {
        for (let z = Math.floor(cz - r); z <= cz + r; z += 1) {
          for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
            if (!inside(x, y, z)) continue;
            const dx = x - cx;
            const dy = y - cy;
            const dz = z - cz;
            if (dx * dx + dy * dy + dz * dz <= r2) set(x, y, z, id);
          }
        }
      }
    }

    function surfaceAt(x, z) {
      if (x < 0 || z < 0 || x >= sx || z >= sz) return 0;
      return heights[x + sx * z];
    }

    function plantTree(rng, x, baseY, z) {
      const trunk = 4 + Math.floor(rng() * 3);
      for (let i = 1; i <= trunk; i += 1) {
        if (inside(x, baseY + i, z)) set(x, baseY + i, z, B.WOOD);
      }
      const topY = baseY + trunk;
      const rx = 2.2 + rng() * 1.1;
      const ry = 1.6 + rng() * 0.9;
      const rz = 2.2 + rng() * 1.1;
      for (let dy = -1; dy <= 2; dy += 1) {
        for (let dz = -3; dz <= 3; dz += 1) {
          for (let dx = -3; dx <= 3; dx += 1) {
            const d = (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2;
            if (d > 1) continue;
            if (rng() < 0.14) continue;
            const yy = topY + dy;
            if (!inside(x + dx, yy, z + dz)) continue;
            if (get(x + dx, yy, z + dz) === B.AIR) set(x + dx, yy, z + dz, B.FROND);
          }
        }
      }
      // One crystal in the canopy: a warm landmark when the sky turns.
      if (inside(x, topY - 1, z + 1)) set(x, topY - 1, z + 1, B.LANTERN);
    }

    function buildIsland(rng, cx, cz, cy, radius) {
      const thickness = 4 + Math.floor(rng() * 3);
      const lean = rng() * Math.PI * 2;
      const wobble = 0.16 + rng() * 0.16;
      const tops = [];
      for (let dz = -radius - 2; dz <= radius + 2; dz += 1) {
        for (let dx = -radius - 2; dx <= radius + 2; dx += 1) {
          const dist = Math.hypot(dx, dz);
          const edge = radius * (1 + Math.sin(Math.atan2(dz, dx) * 3 + lean) * wobble);
          if (dist > edge) continue;
          const norm = dist / edge;
          const top = cy + Math.round((1 - norm * norm) * 2.2);
          const bottom = cy - Math.round((1 - norm * norm) * thickness + norm * 1.5);
          const x = cx + dx;
          const z = cz + dz;
          for (let y = bottom; y <= top; y += 1) {
            if (!inside(x, y, z)) continue;
            set(x, y, z, y === top ? B.LOAM : B.SLATE);
          }
          if (dist < edge * 0.4) tops.push([x, top, z]);
        }
      }
      // Frost along the underside: cold rims that catch the light when you walk up there.
      for (let i = 0; i < 6; i += 1) {
        const ang = rng() * Math.PI * 2;
        const rr = radius * (0.4 + rng() * 0.45);
        const x = Math.round(cx + Math.cos(ang) * rr);
        const z = Math.round(cz + Math.sin(ang) * rr);
        for (let y = cy - 1; y > cy - 7; y -= 1) {
          if (get(x, y, z) === B.SLATE && get(x, y - 1, z) === B.AIR) {
            set(x, y, z, B.FROST);
            break;
          }
        }
      }
      islands.push({ cx, cz, cy, radius, tops });
      return { cx, cz, cy, radius, tops };
    }

    function generate(seed) {
      const rng = window.TW.createRandom(seed);
      const noise = window.TW.createNoise(seed);
      cells.fill(B.AIR);
      shards.length = 0;
      islands.length = 0;
      looseQueue.length = 0;
      looseQueued.clear();
      looseCursor = 0;
      dirty.clear();
      looseTimer = 0;

      // Ground: two anchor layers, stone, then a loam or sand skin and water up to the sea line.
      for (let z = 0; z < sz; z += 1) {
        for (let x = 0; x < sx; x += 1) {
          const broad = noise.fbm2(x * 0.028, z * 0.028, 4);
          const detail = noise.fbm2(x * 0.11 + 40, z * 0.11 + 40, 2);
          // Broad basins fall below the sea line, so lakes and beaches are part of the map.
          const h = Math.max(8, Math.min(sy - 22, Math.round(10 + broad * 29 + detail * 3)));
          heights[x + sx * z] = h;
          for (let y = 0; y < h; y += 1) {
            let id = B.SLATE;
            if (y < 2) id = B.ANCHOR;
            else if (y === h - 1) id = h > WORLD.sea + 1 ? B.LOAM : B.SAND;
            set(x, y, z, id);
          }
          for (let y = h; y <= WORLD.sea; y += 1) set(x, y, z, B.WATER);
        }
      }

      // Lantern and frost seams in the stone, so a tunnel is worth looking at.
      for (let i = 0; i < 26; i += 1) {
        const x = 6 + Math.floor(rng() * (sx - 12));
        const z = 6 + Math.floor(rng() * (sz - 12));
        const h = surfaceAt(x, z);
        if (h < 14) continue;
        const y = 4 + Math.floor(rng() * Math.max(1, h - 10));
        carveSphere(x, y, z, 1.2, rng() < 0.55 ? B.LANTERN : B.FROST);
      }

      // Ember pools: small caves low down, an obvious danger to dig into.
      for (let i = 0; i < 4; i += 1) {
        const x = 10 + Math.floor(rng() * (sx - 20));
        const z = 10 + Math.floor(rng() * (sz - 20));
        const y = 3 + Math.floor(rng() * 4);
        if (surfaceAt(x, z) < 16) continue;
        carveSphere(x, y + 2, z, 3.4, B.AIR);
        for (let dy = -1; dy <= 0; dy += 1) {
          for (let dz = -3; dz <= 3; dz += 1) {
            for (let dx = -3; dx <= 3; dx += 1) {
              if (dx * dx + dz * dz > 9) continue;
              set(x + dx, y + dy, z + dz, B.EMBER);
            }
          }
        }
      }

      // Trees, kept apart so the canopies read as separate landmarks.
      const treeSpots = [];
      for (let i = 0; i < 160; i += 1) {
        const x = 5 + Math.floor(rng() * (sx - 10));
        const z = 5 + Math.floor(rng() * (sz - 10));
        const h = surfaceAt(x, z);
        if (h <= WORLD.sea + 1) continue;
        if (treeSpots.some((p) => Math.abs(p[0] - x) + Math.abs(p[1] - z) < 9)) continue;
        treeSpots.push([x, z]);
        plantTree(rng, x, h, z);
      }

      // Floating islands overhead: land on their undersides when gravity turns.
      const islandCount = 10;
      for (let i = 0; i < islandCount; i += 1) {
        for (let attempt = 0; attempt < 24; attempt += 1) {
          const radius = 6 + Math.floor(rng() * 6);
          const cx = radius + 6 + Math.floor(rng() * (sx - radius * 2 - 12));
          const cz = radius + 6 + Math.floor(rng() * (sz - radius * 2 - 12));
          const cy = 48 + Math.floor(rng() * 9);
          if (islands.some((o) => Math.hypot(o.cx - cx, o.cz - cz) < o.radius + radius + 4)) continue;
          if (islands.some((o) => Math.abs(o.cy - cy) < 4 && Math.hypot(o.cx - cx, o.cz - cz) < o.radius + radius + 10)) continue;
          const made = buildIsland(rng, cx, cz, cy, radius);
          if (made.tops.length > 60 && rng() < 0.75) {
            const spot = made.tops[Math.floor(rng() * made.tops.length)];
            plantTree(rng, spot[0], spot[1] + 1, spot[2]);
          }
          break;
        }
      }

      spawnShards(rng);

      // A sand test-dune near the middle so the twist is visible early on.
      for (let i = 0; i < 5; i += 1) {
        const x = 20 + Math.floor(rng() * 56);
        const z = 20 + Math.floor(rng() * 56);
        const h = surfaceAt(x, z);
        if (h < WORLD.sea + 2) continue;
        carveSphere(x, h, z, 2.6, B.SAND);
      }

      return spawnPoint();
    }

    function spawnShards(rng) {
      // Six on the sky islands, eight buried just under the skin, six in little hollows.
      for (const island of islands) {
        if (island.tops.length < 10) continue;
        for (let i = 0; i < 1; i += 1) {
          const spot = island.tops[Math.floor(rng() * island.tops.length)];
          shards.push({ x: spot[0] + 0.5, y: spot[1] + 1.4, z: spot[2] + 0.5, got: false });
        }
      }
      for (let i = 0; i < 8; i += 1) {
        const x = 5 + Math.floor(rng() * (sx - 10));
        const z = 5 + Math.floor(rng() * (sz - 10));
        const h = surfaceAt(x, z);
        if (h < 12) continue;
        shards.push({ x: x + 0.5, y: 3 + rng() * (h - 8), z: z + 0.5, got: false });
      }
      for (let i = 0; i < 6; i += 1) {
        const x = 8 + Math.floor(rng() * (sx - 16));
        const z = 8 + Math.floor(rng() * (sz - 16));
        const h = surfaceAt(x, z);
        if (h < 14) continue;
        const y = 6 + Math.floor(rng() * (h - 12));
        carveSphere(x, y, z, 2.1, B.AIR);
        shards.push({ x: x + 0.5, y: y + 0.4, z: z + 0.5, got: false });
      }
    }

    function spawnPoint() {
      let best = { x: sx / 2, y: 40, z: sz / 2 };
      let bestScore = -Infinity;
      for (let z = 16; z < sz - 16; z += 3) {
        for (let x = 16; x < sx - 16; x += 3) {
          const h = surfaceAt(x, z);
          if (h <= WORLD.sea + 2) continue;
          const roof = get(x, h + 1, z);
          if (roof !== B.AIR && roof !== B.FROND) continue;
          const score = h - Math.hypot(x - sx / 2, z - sz / 2) * 0.05;
          if (score > bestScore) {
            bestScore = score;
            best = { x: x + 0.5, y: h, z: z + 0.5 };
          }
        }
      }
      best.y += 0.05;
      return best;
    }

    /** Remove a block; returns the id removed (0 when it cannot be dug). */
    function dig(x, y, z) {
      const id = get(x, y, z);
      if (!inside(x, y, z) || id === B.AIR || id === B.WATER) return 0;
      if (BLOCKS[id].unbreakable) return 0;
      set(x, y, z, B.AIR);
      markDirty(x, z);
      wakeAround(x, y, z);
      return id;
    }

    /** Put a block into an empty cell; false when the cell is inside the world but not empty. */
    function place(x, y, z, id) {
      if (!inside(x, y, z)) return false;
      const here = get(x, y, z);
      if (here !== B.AIR && here !== B.WATER) return false;
      set(x, y, z, id);
      markDirty(x, z);
      wakeAround(x, y, z);
      return true;
    }

    /** True when something solid sits in the direction of gravity within `reach` blocks. */
    function hasCover(x, y, z, dir, reach) {
      const from = Math.floor(y);
      for (let i = 1; i <= reach; i += 1) {
        const yy = from + dir * i;
        if (yy < 0 || yy >= sy) return false;
        if (isSolid(Math.floor(x), yy, Math.floor(z))) return true;
      }
      return false;
    }

    /** Every loose block this frame takes one step in the gravity direction. */
    function settle(dt, gravityDir) {
      looseTimer += dt;
      if (looseTimer < 0.055) return 0;
      looseTimer = 0;
      let moved = 0;
      let budget = 700;
      while (looseCursor < looseQueue.length && budget > 0) {
        budget -= 1;
        const i = looseQueue[looseCursor];
        looseCursor += 1;
        looseQueued.delete(i);
        const id = cells[i];
        if (id !== B.SAND) continue;
        const y = Math.floor(i / (sx * sz));
        const rest = i - y * sx * sz;
        const z = Math.floor(rest / sx);
        const x = rest - z * sx;
        const toY = y + gravityDir;
        if (toY < 0 || toY >= sy) {
          cells[i] = B.AIR;
          markDirty(x, z);
          wakeAround(x, y, z);
          continue;
        }
        const target = get(x, toY, z);
        if (target !== B.AIR && target !== B.WATER) continue;
        cells[index(x, toY, z)] = B.SAND;
        cells[i] = B.AIR;
        markDirty(x, z);
        wakeAround(x, y, z);
        enqueueLoose(x, toY, z);
        moved += 1;
      }
      if (looseCursor > 2048) {
        looseQueue.splice(0, looseCursor);
        looseCursor = 0;
      }
      return moved;
    }

    /** On a turn every grain of amber sand notices at once. */
    function wakeAllLoose() {
      looseQueue.length = 0;
      looseQueued.clear();
      looseCursor = 0;
      for (let y = 0; y < sy; y += 1) {
        for (let z = 0; z < sz; z += 1) {
          for (let x = 0; x < sx; x += 1) {
            if (cells[index(x, y, z)] === B.SAND) enqueueLoose(x, y, z);
          }
        }
      }
    }

    /** Up to `limit` dirty chunks this frame; the rest wait for the next, so a sand cascade cannot hitch. */
    function takeDirty(limit) {
      const list = [];
      for (const key of dirty) {
        list.push(key);
        if (limit !== undefined && list.length >= limit) break;
      }
      for (const key of list) dirty.delete(key);
      return list;
    }

    /** Take any shard within `radius` of the point; returns how many were taken. */
    function collectShards(px, py, pz, radius) {
      let got = 0;
      for (const shard of shards) {
        if (shard.got) continue;
        const dx = shard.x - px;
        const dy = shard.y - py;
        const dz = shard.z - pz;
        if (dx * dx + dy * dy + dz * dz <= radius * radius) {
          shard.got = true;
          got += 1;
        }
      }
      return got;
    }

    return {
      cells, shards, islands,
      sx, sy, sz,
      index, inside, get, set, isSolid, isWater, surfaceAt,
      generate, dig, place, settle, wakeAllLoose, takeDirty, markDirty,
      hasCover, collectShards,
    };
  }

  window.TW = window.TW || {};
  window.TW.createWorld = createWorld;
})();
