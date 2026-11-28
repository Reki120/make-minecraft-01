// Rendering the volume: each 16 x 64 x 16 column of blocks is one merged BufferGeometry with only
// the faces that are exposed, one draw call per chunk for the solid world plus one for the water.
// Editing a block rebuilds only the column it is in (and its neighbours at a seam), which is what
// keeps mining and the sand-fall smooth.
(function () {
  'use strict';

  const { WORLD, B, BLOCKS } = window.TW;
  const CH = WORLD.chunk;

  // Each face: the four corners in counter-clockwise order seen from outside, its normal, and how
  // much of the light it catches.
  const FACES = [
    { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.82, slot: 1 },
    { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.76, slot: 1 },
    { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0, slot: 0 },
    { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.58, slot: 2 },
    { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9, slot: 1 },
    { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.84, slot: 1 },
  ];

  function createMesher(world, atlas, waterTexture) {
    const group = new THREE.Group();
    const solidMaterial = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true });
    const waterMaterial = new THREE.MeshLambertMaterial({
      map: waterTexture,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const meshes = new Map();
    const chunksX = Math.ceil(world.sx / CH);
    const chunksZ = Math.ceil(world.sz / CH);

    function emptyBuffer() {
      return { pos: [], norm: [], uv: [], col: [], idx: [] };
    }

    function pushFace(buf, face, x, y, z, rect, r, g, b, lift) {
      const base = buf.pos.length / 3;
      const height = lift === undefined ? 1 : lift;
      for (let i = 0; i < 4; i += 1) {
        const corner = face.c[i];
        buf.pos.push(x + corner[0], y + corner[1] * height, z + corner[2]);
        buf.norm.push(face.n[0], face.n[1], face.n[2]);
        buf.col.push(r, g, b);
      }
      buf.uv.push(rect[0], rect[1], rect[2], rect[1], rect[2], rect[3], rect[0], rect[3]);
      buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    const seedShade = (x, y, z) => {
      let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return 0.93 + ((h ^ (h >>> 16)) >>> 0) % 100 / 850;
    };

    function buildChunk(cx, cz) {
      const solid = emptyBuffer();
      const water = emptyBuffer();
      const x0 = cx * CH;
      const z0 = cz * CH;
      const x1 = Math.min(x0 + CH, world.sx);
      const z1 = Math.min(z0 + CH, world.sz);

      for (let y = 0; y < world.sy; y += 1) {
        for (let z = z0; z < z1; z += 1) {
          for (let x = x0; x < x1; x += 1) {
            const id = world.get(x, y, z);
            if (id === B.AIR) continue;
            const block = BLOCKS[id];
            const isWater = id === B.WATER;
            const buf = isWater ? water : solid;
            const jitter = isWater ? 1 : seedShade(x, y, z);

            for (let f = 0; f < FACES.length; f += 1) {
              const face = FACES[f];
              const nx = x + face.n[0];
              const ny = y + face.n[1];
              const nz = z + face.n[2];
              if (isWater) {
                // Only the surface: a shell of water sides reads as glassy triangles at the shore.
                if (face.n[1] !== 1) continue;
                const near = world.get(nx, ny, nz);
                if (near === B.WATER || BLOCKS[near].solid) continue;
              } else {
                const near = world.get(nx, ny, nz);
                if (near !== B.AIR && near !== B.WATER) continue;
              }
              const tile = block.tiles[face.slot];
              const rect = atlas.uv(tile);
              const shade = face.shade * jitter;
              // Vertices are local to the chunk (the mesh itself sits at the chunk origin).
              pushFace(buf, face, x - x0, y, z - z0, rect, shade, shade, shade, isWater ? 0.9 : 1);
            }
          }
        }
      }

      const key = `${cx},${cz}`;
      const old = meshes.get(key);
      if (old) {
        for (const mesh of [old.solid, old.water]) {
          if (!mesh) continue;
          group.remove(mesh);
          mesh.geometry.dispose();
        }
      }

      const makeMesh = (buf, material) => {
        if (buf.idx.length === 0) return null;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
        geo.setIndex(buf.idx);
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x0, 0, z0);
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        if (material === waterMaterial) mesh.renderOrder = 2;
        group.add(mesh);
        return mesh;
      };

      meshes.set(key, { solid: makeMesh(solid, solidMaterial), water: makeMesh(water, waterMaterial) });
    }

    function rebuildAll() {
      for (const key of Array.from(meshes.keys())) {
        const pair = meshes.get(key);
        if (!pair) continue;
        if (pair.solid) {
          group.remove(pair.solid);
          pair.solid.geometry.dispose();
        }
        if (pair.water) {
          group.remove(pair.water);
          pair.water.geometry.dispose();
        }
        meshes.delete(key);
      }
      for (let cz = 0; cz < chunksZ; cz += 1) {
        for (let cx = 0; cx < chunksX; cx += 1) buildChunk(cx, cz);
      }
    }

    /** Rebuild a few dirty chunks per frame (world.markDirty also marks the chunk across a seam). */
    function flush() {
      const dirty = world.takeDirty(5);
      for (const key of dirty) {
        const [cx, cz] = key.split(',').map(Number);
        if (cx >= 0 && cz >= 0 && cx < chunksX && cz < chunksZ) buildChunk(cx, cz);
      }
    }

    return { group, rebuildAll, flush, solidMaterial, waterMaterial };
  }

  window.TW = window.TW || {};
  window.TW.createMesher = createMesher;
})();
