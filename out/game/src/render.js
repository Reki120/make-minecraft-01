// The three.js half: camera, sun and moon, stars, fog, the merged block meshes, the glowing shards
// on their little plinths and the silver outline on the block under the crosshair. Sky colour and
// light intensity follow the day cycle; the water texture scrolls; collected shards go dark.
(function () {
  'use strict';

  const { COLORS, RULES } = window.TW;

  function createRenderer(canvas, world, atlas, waterTexture) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(COLORS.nightSky);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(74, 1, 0.06, 420);
    camera.rotation.order = 'YXZ';

    const hemi = new THREE.HemisphereLight(0xbfe4ff, 0x3a3428, 0.7);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(COLORS.sun, 1.0);
    sun.position.set(60, 120, 40);
    scene.add(sun);
    const moonLight = new THREE.DirectionalLight(COLORS.moon, 0.18);
    moonLight.position.set(-70, 90, -50);
    scene.add(moonLight);

    const mesher = window.TW.createMesher(world, atlas, waterTexture);
    scene.add(mesher.group);

    // Stars: fixed points, drawn around the camera and faded out in daylight.
    const starGeo = new THREE.BufferGeometry();
    const starPositions = new Float32Array(1100 * 3);
    let seed = 12345;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 1100; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(rand() * 2 - 1);
      const r = 300;
      starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPositions[i * 3 + 1] = Math.abs(Math.cos(phi)) * r * 0.9 + 12;
      starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf3f7ff, size: 1.7, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: false, fog: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);

    const glow = window.TW.makeGlow();
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xfff1be, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    sunSprite.scale.set(52, 52, 1);
    scene.add(sunSprite);
    const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xcfe1ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    moonSprite.scale.set(30, 30, 1);
    scene.add(moonSprite);

    // The outline on the targeted block.
    const outlineGeo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(outlineGeo),
      new THREE.LineBasicMaterial({ color: 0xf7f3e6, transparent: true, opacity: 0.55 }),
    );
    outline.visible = false;
    scene.add(outline);

    // Shards: a small spinning crystal plus an additive glow.
    const shardGroup = new THREE.Group();
    scene.add(shardGroup);
    const shardGeo = new THREE.OctahedronGeometry(0.3, 0);
    const shardMat = new THREE.MeshBasicMaterial({ color: 0xffcf7a });
    const shardCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    const shardSprites = [];
    let shardMeshes = [];

    function rebuildWorld() {
      mesher.rebuildAll();
      rebuildShards();
    }

    function rebuildShards() {
      for (const mesh of shardMeshes) shardGroup.remove(mesh);
      shardMeshes = [];
      for (const sprite of shardSprites) {
        shardGroup.remove(sprite);
        sprite.material.dispose();
      }
      shardSprites.length = 0;
      for (const shard of world.shards) {
        const holder = new THREE.Group();
        const crystal = new THREE.Mesh(shardGeo, shardMat);
        crystal.scale.set(1, 1.5, 1);
        const core = new THREE.Mesh(shardGeo, shardCoreMat);
        core.scale.set(0.42, 0.62, 0.42);
        holder.add(crystal);
        holder.add(core);
        holder.position.set(shard.x, shard.y, shard.z);
        shardGroup.add(holder);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glow, color: 0xffc46a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        sprite.scale.set(1.7, 1.7, 1);
        sprite.position.set(shard.x, shard.y, shard.z);
        shardGroup.add(sprite);
        shardMeshes.push(holder);
        shardSprites.push(sprite);
      }
    }

    const skyDay = new THREE.Color(COLORS.daySky);
    const skyDusk = new THREE.Color(COLORS.duskSky);
    const skyNight = new THREE.Color(COLORS.nightSky);
    const skyNow = new THREE.Color(COLORS.daySky);
    const sunColor = new THREE.Color(COLORS.sun);
    const moonColor = new THREE.Color(COLORS.moon);
    const lightNow = new THREE.Color(0xffffff);
    const sunDir = new THREE.Vector3();

    function updateSky(game) {
      const phase = (game.run.worldTime / RULES.dayLength) % 1;
      const angle = phase * Math.PI * 2;
      const height = Math.sin(angle);
      const day = Math.max(0, Math.min(1, (height + 0.12) / 0.42));
      const dusk = Math.max(0, 1 - Math.abs(height) / 0.28) * (1 - day * 0.35);

      skyNow.copy(skyNight).lerp(skyDay, day);
      skyNow.lerp(skyDusk, dusk * 0.6);
      scene.background = skyNow;
      if (!scene.fog) scene.fog = new THREE.Fog(skyNow.getHex(), 55, 205);
      scene.fog.color.copy(skyNow).multiplyScalar(0.96);
      scene.fog.near = 52;
      scene.fog.far = 200;

      sunDir.set(Math.cos(angle), height, Math.sin(angle) * 0.4).normalize();
      sunSprite.position.copy(camera.position).addScaledVector(sunDir, 260);
      moonSprite.position.copy(camera.position).addScaledVector(sunDir, -260);
      sunSprite.material.opacity = 0.9 * day + 0.1 * dusk;
      moonSprite.material.opacity = 0.55 * (1 - day);

      sun.position.copy(sunDir).multiplyScalar(120);
      sun.intensity = 0.15 + day * 0.95;
      sun.color.copy(lightNow.copy(moonColor).lerp(sunColor, day));
      moonLight.intensity = 0.1 + (1 - day) * 0.22;
      hemi.intensity = 0.18 + day * 0.62;
      hemi.color.setHSL(0.56, 0.35, 0.35 + day * 0.35);

      starMat.opacity = Math.max(0, 1 - day * 1.6) * 0.9;
      stars.position.copy(camera.position);
    }

    let resizeWidth = 0;
    let resizeHeight = 0;
    function resize() {
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      if (width === resizeWidth && height === resizeHeight) return;
      resizeWidth = width;
      resizeHeight = height;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }

    function draw(game, dt) {
      resize();
      const player = game.player;
      const eye = player.eye();
      let bob = 0;
      if (player.onGround) {
        const speed = Math.hypot(player.vel.x, player.vel.z);
        if (speed > 0.6) bob = Math.sin(game.run.time * 11) * 0.035 * Math.min(1, speed / 5);
      }
      const shake = game.run.shake || 0;
      const sx = shake > 0 ? (Math.random() - 0.5) * shake * 0.35 : 0;
      const sy = shake > 0 ? (Math.random() - 0.5) * shake * 0.35 : 0;
      camera.position.set(eye.x + sx, eye.y + bob + sy, eye.z);
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      camera.rotation.z = shake > 0 ? (Math.random() - 0.5) * shake * 0.05 : 0;

      updateSky(game);

      const target = game.target;
      if (target && game.run.mode === 'play') {
        outline.visible = true;
        outline.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
      } else {
        outline.visible = false;
      }

      // Shards: spin, bob, and brighter when gravity has turned.
      for (let i = 0; i < shardMeshes.length; i += 1) {
        const mesh = shardMeshes[i];
        const data = world.shards[i];
        if (!data) continue;
        mesh.visible = !data.got;
        if (shardSprites[i]) shardSprites[i].visible = !data.got;
        if (data.got) continue;
        mesh.rotation.y = game.run.time * 1.4 + i;
        mesh.position.y = data.y + Math.sin(game.run.time * 2 + i * 1.7) * 0.12;
        if (shardSprites[i]) shardSprites[i].position.y = mesh.position.y;
      }

      waterTexture.offset.y = (game.run.time * 0.015) % 1;
      waterTexture.offset.x = Math.sin(game.run.time * 0.05) * 0.02;

      if (game.run.flash > 0) {
        game.run.flash = Math.max(0, game.run.flash - dt * 1.6);
      }
      mesher.flush();
      renderer.render(scene, camera);
    }

    return { renderer, scene, camera, mesher, draw, resize, rebuildWorld, rebuildShards };
  }

  window.TW = window.TW || {};
  window.TW.createRenderer = createRenderer;
})();
