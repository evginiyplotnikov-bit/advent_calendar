/**
 * 3D Winter Wonderland Scene using Three.js
 * Interactive advent calendar village with 31 gift boxes, snow, giant tree & snowman.
 */

class AdventScene3D {
  constructor(containerId, onBoxClick) {
    this.container = document.getElementById(containerId);
    this.onBoxClick = onBoxClick;
    this.onTerrainClick = null;
    this.onPlayerClick = null;
    this.onAttractionClick = null;
    this.multiplayer = null;
    this.attractions = [];
    this._pointerDownPos = null;
    this._touchStartPos = null;
    this._lastTouchHandledAt = 0;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.boxes = []; // stores interactive 3D gift boxes
    this.hoveredBox = null;
    this.snowParticles = null;
    this.fairyLights = [];
    this.starMesh = null;
    this.snowmanArms = [];
    this.villageNPCs = [];
    this.chimneySmokes = [];

    this.isNightMode = true; // default cozy holiday twilight
    this.ambientLight = null;
    this.dirLight = null;

    this.animatingCamera = false;
    this.camTargetPos = null;
    this.camTargetLookAt = null;

    this.clock = new THREE.Clock();

    this.init();
  }

  init() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    // 1. Scene & Background
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c1427); // Holiday deep twilight navy
    this.scene.fog = new THREE.FogExp2(0x0c1427, 0.005);

    // 2. Camera - wide winter world exploration
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 600);
    this.defaultCamPos = new THREE.Vector3(0, 32, 58);
    this.defaultLookAt = new THREE.Vector3(0, 2, 0);
    this.camera.position.copy(this.defaultCamPos);

    // 3. Renderer (mobile-friendly pixelRatio + WebGL context loss resilience)
    const isMobileDevice = window.innerWidth <= 768 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this._shadowMapSize = isMobileDevice ? 1024 : 2048;
    this._contextLost = false;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this._contextLost = true;
    });
    this.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this._contextLost = false;
    });
    this.container.appendChild(this.renderer.domElement);

    // 4. OrbitControls
    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05; // Don't go below ground
    this.controls.minDistance = 6;
    this.controls.maxDistance = 290;
    this.controls.target.copy(this.defaultLookAt);

    // 5. Lighting
    this.setupLighting();

    // 6. World Elements
    this.createSkyAndStars();
    this.createSnowTerrain();
    this.createFrozenLake();
    this.createChristmasTree();
    this.createSnowman();
    this.createPineForest();
    this.createWinterVillage();
    this.createAmusementPark(0, 128);
    this.createVillageNPCs();
    this.createSnowParticles();

    // 7. Create 31 Gift Boxes
    this.createGiftBoxes();

    // 8. Event Listeners
    window.addEventListener("resize", () => this.onWindowResize());
    this.container.addEventListener("mousemove", (e) => this.onMouseMove(e));
    this.container.addEventListener("pointerdown", (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
    }, { passive: true });
    this.container.addEventListener("click", (e) => this.onClick(e));
    this.container.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: true });
    this.container.addEventListener("touchend", (e) => this.onTouchEnd(e), { passive: true });

    // 9. Arrow Controls (buttons + keyboard)
    this.setupArrowControls();

    // 10. Start loop
    this.animate();
  }

  setupLighting() {
    this.ambientLight = new THREE.AmbientLight(0xbdd4f5, 0.7);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xe0eeff, 1.1);
    this.dirLight.position.set(45, 75, 40);
    this.dirLight.castShadow = true;
    const smSize = this._shadowMapSize || 2048;
    this.dirLight.shadow.mapSize.width = smSize;
    this.dirLight.shadow.mapSize.height = smSize;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 200;
    const d = 95;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.scene.add(this.dirLight);

    // Warm glow point light near Christmas tree
    this.treeGlow = new THREE.PointLight(0xffdd88, 2.0, 25);
    this.treeGlow.position.set(0, 7, 0);
    this.scene.add(this.treeGlow);
  }

  createSkyAndStars() {
    // 1800 Twinkling Stars
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1800;
    const starPositions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 500;
      starPositions[i + 1] = Math.random() * 120 + 18;
      starPositions[i + 2] = (Math.random() - 0.5) * 500;
    }

    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.8,
      transparent: true,
      opacity: 0.85
    });

    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  createSnowTerrain() {
    // Huge expanded round snow world for exploration & amusement park
    const terrainGeo = new THREE.CylinderGeometry(215, 225, 2, 72);
    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xeef5fc,
      roughness: 0.9,
      metalness: 0.05
    });

    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.y = -1;
    terrain.receiveShadow = true;
    this.terrain = terrain;
    this.scene.add(terrain);

    // Decorative snow drifts & hills around expanded edges
    const hillMat = new THREE.MeshStandardMaterial({ color: 0xe8f0fa, roughness: 0.95 });
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const radius = 185 + (Math.random() * 22);
      const hillGeo = new THREE.SphereGeometry(8 + Math.random() * 6, 16, 12);
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(angle) * radius, 1.0, Math.sin(angle) * radius);
      hill.scale.set(1.8, 0.65, 1.8);
      hill.receiveShadow = true;
      this.scene.add(hill);
    }
  }

  createFrozenLake() {
    // Expanded icy frozen skating pond
    const lakeGeo = new THREE.CircleGeometry(10.5, 36);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0x98d6f5,
      roughness: 0.14,
      metalness: 0.38,
      transparent: true,
      opacity: 0.92
    });

    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(-26, 0.02, 16);
    lake.receiveShadow = true;
    this.scene.add(lake);

    // Rim of snow mounds around lake
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    for (let i = 0; i < 22; i++) {
      const angle = (i / 22) * Math.PI * 2;
      const x = -26 + Math.cos(angle) * 10.6;
      const z = 16 + Math.sin(angle) * 10.6;
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.8 + Math.random() * 0.4, 8, 8), rimMat);
      lump.position.set(x, 0.2, z);
      lump.scale.set(1.2, 0.4, 1.2);
      this.scene.add(lump);
    }

    // Cozy lakeside benches & festive ice rink arch
    const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    [-20, -32].forEach((bx, idx) => {
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.75), benchMat);
      seat.position.y = 0.52;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.12), benchMat);
      back.position.set(0, 0.85, -0.32);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.65), benchMat);
      leg1.position.set(-1.0, 0.26, 0);
      const leg2 = leg1.clone();
      leg2.position.x = 1.0;
      bench.add(seat, back, leg1, leg2);
      bench.position.set(bx, 0, idx === 0 ? 5.2 : 26.8);
      bench.rotation.y = idx === 0 ? -0.4 : 2.7;
      this.scene.add(bench);
    });
  }

  _createGlowTexture(innerColor, midColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.35, midColor);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  createChristmasTree() {
    this.treeGroup = new THREE.Group();

    // Trunk + Festive Crimson & Gold Base Stand
    const trunkGeo = new THREE.CylinderGeometry(0.75, 0.95, 3.6, 12);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1b, roughness: 0.85 });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.treeGroup.add(trunk);

    const baseRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.6, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.4, roughness: 0.4 })
    );
    baseRing.position.y = 0.22;
    this.treeGroup.add(baseRing);

    const baseGoldTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.12, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xf59e0b, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.2 })
    );
    baseGoldTrim.rotation.x = Math.PI / 2;
    baseGoldTrim.position.y = 0.45;
    this.treeGroup.add(baseGoldTrim);

    // 4 Vibrant Emerald Foliage Tiers
    const needleMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x065f46,
      emissiveIntensity: 0.42,
      roughness: 0.58
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.15,
      roughness: 0.85
    });

    const tiers = [
      { rBottom: 5.3, rTop: 2.2, height: 3.3, y: 4.2 },
      { rBottom: 4.3, rTop: 1.5, height: 2.9, y: 6.6 },
      { rBottom: 3.3, rTop: 0.8, height: 2.5, y: 8.8 },
      { rBottom: 2.1, rTop: 0.0, height: 2.3, y: 10.7 }
    ];

    const ornamentColors = [0xef4444, 0xffd700, 0x06b6d4, 0xec4899, 0x3b82f6, 0xa855f7];
    const capGoldMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.2 });

    tiers.forEach((t, index) => {
      const coneGeo = new THREE.ConeGeometry(t.rBottom, t.height, 18);
      const cone = new THREE.Mesh(coneGeo, needleMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.treeGroup.add(cone);

      // Delicate snow dusting near tier peak (leaves vibrant green foliage clearly visible)
      const capGeo = new THREE.ConeGeometry(t.rBottom * 0.52, t.height * 0.22, 18);
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.y = t.y + t.height * 0.38;
      this.treeGroup.add(cap);

      // Glossy Colorful Christmas Baubles / Ornaments
      const baubleCount = 9 - index * 2;
      for (let b = 0; b < baubleCount; b++) {
        const angle = (b / baubleCount) * Math.PI * 2 + index * 0.45;
        const radius = t.rBottom * 0.84;
        const bx = Math.cos(angle) * radius;
        const bz = Math.sin(angle) * radius;
        const by = t.y - t.height * 0.28 + ((b % 2) * 0.22);
        const col = ornamentColors[(b + index * 2) % ornamentColors.length];

        const bauble = new THREE.Mesh(
          new THREE.SphereGeometry(0.32 - index * 0.025, 14, 14),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.55,
            metalness: 0.82,
            roughness: 0.14
          })
        );
        bauble.position.set(bx, by, bz);
        this.treeGroup.add(bauble);

        const capTiny = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 8), capGoldMat);
        capTiny.position.set(bx, by + 0.3, bz);
        this.treeGroup.add(capTiny);
      }
    });

    // Golden Spiral Garland Ribbon + 72 Bright Twinkling Fairy Lights wrapping the whole tree
    const spiralPoints = [];
    const totalLights = 72;
    const turns = 4.6;
    const lightColors = [0xff2244, 0xffdd00, 0x00ffcc, 0xff44ff, 0x38bdf8, 0x4ade80];
    const lightGeo = new THREE.SphereGeometry(0.22, 10, 10);

    for (let i = 0; i <= totalLights; i++) {
      const frac = i / totalLights;
      const angle = frac * Math.PI * 2 * turns;
      const y = 2.75 + frac * 8.65;
      const radius = (1 - frac) * 5.05 + 0.32;
      const px = Math.cos(angle) * radius;
      const pz = Math.sin(angle) * radius;
      spiralPoints.push(new THREE.Vector3(px, y, pz));

      if (i < totalLights) {
        const lightColor = lightColors[i % lightColors.length];
        const lightMat = new THREE.MeshStandardMaterial({
          color: lightColor,
          emissive: lightColor,
          emissiveIntensity: 2.2,
          roughness: 0.15
        });
        const lightMesh = new THREE.Mesh(lightGeo, lightMat);
        lightMesh.position.set(px, y, pz);
        this.treeGroup.add(lightMesh);
        this.fairyLights.push({
          mesh: lightMesh,
          baseColor: lightColor,
          phase: i * 0.42
        });
      }
    }

    const garlandCurve = new THREE.CatmullRomCurve3(spiralPoints);
    const garlandGeo = new THREE.TubeGeometry(garlandCurve, 120, 0.085, 6, false);
    const garlandMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      metalness: 0.75,
      roughness: 0.2
    });
    const garlandMesh = new THREE.Mesh(garlandGeo, garlandMat);
    this.treeGroup.add(garlandMesh);

    // Radiant 3D Crossed 5-Pointed Festive Star on Top + Soft Halo Glow
    const starShape = new THREE.Shape();
    const outerR = 1.35;
    const innerR = 0.56;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(sx, sy);
      else starShape.lineTo(sx, sy);
    }
    starShape.closePath();

    const starExtrude = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: 2
    });
    starExtrude.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfff3a1,
      emissive: 0xffb700,
      emissiveIntensity: 2.8,
      roughness: 0.15,
      metalness: 0.85
    });

    this.starMesh = new THREE.Group();
    const starFront = new THREE.Mesh(starExtrude, starMat);
    const starCross = new THREE.Mesh(starExtrude, starMat);
    starCross.rotation.y = Math.PI / 2;
    this.starMesh.add(starFront, starCross);
    this.starMesh.position.y = 12.65;
    this.treeGroup.add(this.starMesh);

    const haloTex = this._createGlowTexture("rgba(255, 245, 160, 0.95)", "rgba(255, 180, 0, 0.45)");
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.starHalo = new THREE.Sprite(haloMat);
    this.starHalo.scale.set(5.4, 5.4, 1);
    this.starHalo.position.y = 12.65;
    this.treeGroup.add(this.starHalo);

    // Real PointLights illuminating the tree, star, and surrounding snow
    this.treeTopLight = new THREE.PointLight(0xffd700, 2.6, 36);
    this.treeTopLight.position.set(0, 12.8, 0);
    this.treeGroup.add(this.treeTopLight);

    this.treeOrbitLight = new THREE.PointLight(0xff4da6, 2.2, 28);
    this.treeOrbitLight.position.set(0, 5.6, 5.2);
    this.treeGroup.add(this.treeOrbitLight);

    // Decorative Glowing Presents around the Tree Base
    const decorGifts = [
      { x: -2.4, z: 1.9, size: 1.0, col: 0xef4444, rib: 0xffd700, rot: 0.3 },
      { x: 2.3, z: 2.0, size: 1.15, col: 0x3b82f6, rib: 0xffffff, rot: -0.4 },
      { x: -1.9, z: -2.3, size: 0.95, col: 0xa855f7, rib: 0xfde047, rot: 0.7 },
      { x: 2.5, z: -1.8, size: 1.05, col: 0x10b981, rib: 0xef4444, rot: -0.2 },
      { x: 0.2, z: 2.9, size: 0.85, col: 0xf59e0b, rib: 0xef4444, rot: 0.15 }
    ];
    decorGifts.forEach(g => {
      const gg = new THREE.Group();
      const boxM = new THREE.Mesh(
        new THREE.BoxGeometry(g.size, g.size * 0.85, g.size),
        new THREE.MeshStandardMaterial({ color: g.col, emissive: g.col, emissiveIntensity: 0.25, roughness: 0.35 })
      );
      boxM.position.y = g.size * 0.425;
      boxM.castShadow = true;
      gg.add(boxM);

      const ribMat = new THREE.MeshStandardMaterial({ color: g.rib, emissive: g.rib, emissiveIntensity: 0.45, roughness: 0.25 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(g.size + 0.04, g.size * 0.87, g.size * 0.18), ribMat);
      r1.position.y = g.size * 0.43;
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(g.size * 0.18, g.size * 0.87, g.size + 0.04), ribMat);
      r2.position.y = g.size * 0.43;
      gg.add(r1, r2);

      gg.position.set(g.x, 0, g.z);
      gg.rotation.y = g.rot;
      this.treeGroup.add(gg);
    });

    this.treeGroup.position.set(0, 0, 0);
    this.scene.add(this.treeGroup);
  }

  createSnowman() {
    this.snowmanGroup = new THREE.Group();
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

    // Body
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 16), snowMat);
    b1.position.y = 1.3;
    b1.castShadow = true;
    this.snowmanGroup.add(b1);

    const b2 = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 16), snowMat);
    b2.position.y = 3.2;
    b2.castShadow = true;
    this.snowmanGroup.add(b2);

    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 16), snowMat);
    b3.position.y = 4.6;
    b3.castShadow = true;
    this.snowmanGroup.add(b3);

    // Coal Eyes & Buttons
    const coalMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
    [-0.22, 0.22].forEach(x => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), coalMat);
      eye.position.set(x, 4.75, 0.72);
      this.snowmanGroup.add(eye);
    });

    [3.6, 3.1, 2.6].forEach(y => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), coalMat);
      btn.position.set(0, y, 1.1);
      this.snowmanGroup.add(btn);
    });

    // Carrot Nose
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xff6600, roughness: 0.6 });
    const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 8), carrotMat);
    carrot.rotation.x = Math.PI / 2;
    carrot.position.set(0, 4.55, 0.95);
    this.snowmanGroup.add(carrot);

    // Top Hat
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.1, 14), hatMat);
    brim.position.y = 5.25;
    this.snowmanGroup.add(brim);

    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.0, 14), hatMat);
    cylinder.position.y = 5.75;
    this.snowmanGroup.add(cylinder);

    // Red Ribbon on hat
    const hatRibbon = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.25, 14), new THREE.MeshStandardMaterial({ color: 0xcc0000 }));
    hatRibbon.position.y = 5.4;
    this.snowmanGroup.add(hatRibbon);

    // Red Scarf
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd91e18, roughness: 0.8 });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.2, 8, 20), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 3.95;
    this.snowmanGroup.add(scarf);

    // Branch Arms (left & right)
    const armMat = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.9 });
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), armMat);
    armL.rotation.z = Math.PI / 3;
    armL.position.set(-1.6, 3.4, 0);
    this.snowmanGroup.add(armL);
    this.snowmanArms.push(armL);

    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), armMat);
    armR.rotation.z = -Math.PI / 3;
    armR.position.set(1.6, 3.4, 0);
    this.snowmanGroup.add(armR);
    this.snowmanArms.push(armR);

    this.snowmanGroup.position.set(24, 0, 16);
    this.snowmanGroup.rotation.y = -0.5;
    this.scene.add(this.snowmanGroup);
  }

  createPineForest() {
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1e4e2b, roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf5f8fc, roughness: 0.9 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2a10 });

    const treePositions = [
      { x: -25, z: -10, s: 1.2 }, { x: -34, z: 12, s: 1.0 }, { x: -20, z: -28, s: 1.4 },
      { x: 18, z: -26, s: 1.1 }, { x: 28, z: -16, s: 1.3 }, { x: 34, z: 10, s: 1.0 },
      { x: 26, z: 26, s: 0.9 }, { x: -18, z: 32, s: 1.0 }, { x: 12, z: 36, s: 1.2 },
      { x: -42, z: -22, s: 1.3 }, { x: 40, z: -4, s: 1.1 }, { x: 0, z: -38, s: 1.5 },
      // Outer forest ring for big town exploration
      { x: -65, z: -45, s: 1.5 }, { x: -75, z: -15, s: 1.3 }, { x: -70, z: 25, s: 1.4 },
      { x: -55, z: 58, s: 1.2 }, { x: -25, z: 75, s: 1.5 }, { x: 10, z: 80, s: 1.3 },
      { x: 45, z: 70, s: 1.4 }, { x: 72, z: 45, s: 1.2 }, { x: 82, z: 12, s: 1.5 },
      { x: 78, z: -28, s: 1.3 }, { x: 60, z: -62, s: 1.4 }, { x: 28, z: -76, s: 1.6 },
      { x: -12, z: -80, s: 1.4 }, { x: -48, z: -70, s: 1.3 }, { x: -86, z: 5, s: 1.5 },
      { x: 0, z: 62, s: 1.1 }, { x: -38, z: 48, s: 1.2 }, { x: 48, z: 42, s: 1.3 },
      { x: 52, z: -36, s: 1.2 }, { x: -52, z: -42, s: 1.4 }, { x: 88, z: -10, s: 1.3 },
      { x: -85, z: -35, s: 1.4 }, { x: -42, z: 82, s: 1.3 }, { x: 35, z: 84, s: 1.4 },
      // Expanded outer winter forest belt (radius 102..136)
      { x: -112, z: -65, s: 1.7 }, { x: -124, z: -18, s: 1.5 }, { x: -116, z: 34, s: 1.6 },
      { x: -94, z: 82, s: 1.5 }, { x: -46, z: 112, s: 1.7 }, { x: 4, z: 118, s: 1.6 },
      { x: 52, z: 112, s: 1.5 }, { x: 96, z: 80, s: 1.6 }, { x: 118, z: 32, s: 1.7 },
      { x: 124, z: -22, s: 1.5 }, { x: 110, z: -72, s: 1.6 }, { x: 64, z: -108, s: 1.5 },
      { x: -64, z: -108, s: 1.5 }, { x: -102, z: -96, s: 1.4 }, { x: 102, z: -98, s: 1.4 },
      { x: -130, z: 6, s: 1.6 }, { x: 132, z: 4, s: 1.6 }, { x: -8, z: 130, s: 1.7 }
    ];

    // Add outer expanded forest ring around radius 148..184 (skipping southern Park avenue)
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const r = 152 + (i % 3) * 14;
      const tx = Math.cos(angle) * r;
      const tz = Math.sin(angle) * r;
      if (tz > 78 && Math.abs(tx) < 58) continue;
      treePositions.push({ x: tx, z: tz, s: 1.5 + (i % 3) * 0.25 });
    }

    treePositions.forEach(p => {
      const g = new THREE.Group();
      // Trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * p.s, 0.4 * p.s, 2 * p.s, 8), trunkMat);
      trunk.position.y = 1 * p.s;
      g.add(trunk);

      // Cones
      [2.5, 4.2, 5.7].forEach((y, i) => {
        const radius = (2.4 - i * 0.6) * p.s;
        const height = (2.2 - i * 0.4) * p.s;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 8), treeMat);
        cone.position.y = y * p.s;
        cone.castShadow = true;
        g.add(cone);

        // Snow on cone
        const snow = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.8, height * 0.35, 8), snowMat);
        snow.position.y = (y + height * 0.28) * p.s;
        g.add(snow);
      });

      g.position.set(p.x, 0, p.z);
      this.scene.add(g);
    });
  }

  createWinterVillage() {
    // 32 Modern Two-Story Festive Houses spread across the expanded winter town
    const houses = [
      // Central North District (flanking the avenue to the School)
      { x: -16, z: -16, rotY: 0.45, wallColor: 0xe2e8f0, roofColor: 0x1e293b, scale: 1.15 },
      { x: 16, z: -16, rotY: -0.45, wallColor: 0xf1f5f9, roofColor: 0x0f172a, scale: 1.1 },
      { x: -25, z: -32, rotY: 0.35, wallColor: 0xdbeafe, roofColor: 0x1e293b, scale: 1.02 },
      { x: 25, z: -32, rotY: -0.35, wallColor: 0xfef3c7, roofColor: 0x27272a, scale: 1.02 },

      // West & Lake District
      { x: -36, z: -6, rotY: 1.25, wallColor: 0xfde68a, roofColor: 0x1e293b, scale: 1.05 },
      { x: -55, z: -28, rotY: 0.8, wallColor: 0xfecdd3, roofColor: 0x1e293b, scale: 1.1 },
      { x: -58, z: 28, rotY: 2.1, wallColor: 0xe0f2fe, roofColor: 0x334155, scale: 1.05 },
      { x: -34, z: 54, rotY: 2.7, wallColor: 0xe0e7ff, roofColor: 0x1e293b, scale: 1.02 },
      { x: -76, z: -12, rotY: 1.4, wallColor: 0xfef3c7, roofColor: 0x334155, scale: 1.05 },
      { x: -72, z: 42, rotY: 2.3, wallColor: 0xd1fae5, roofColor: 0x1e293b, scale: 1.02 },
      { x: -46, z: -56, rotY: 0.55, wallColor: 0xdbeafe, roofColor: 0x1e293b, scale: 1.1 },

      // East & South-East District
      { x: 35, z: -6, rotY: -1.25, wallColor: 0xdbeafe, roofColor: 0x1e293b, scale: 1.1 },
      { x: 56, z: -26, rotY: -0.8, wallColor: 0xfef3c7, roofColor: 0x27272a, scale: 1.05 },
      { x: 60, z: 26, rotY: -2.1, wallColor: 0xd1fae5, roofColor: 0x334155, scale: 1.1 },
      { x: 32, z: 56, rotY: -2.7, wallColor: 0xf3e8ff, roofColor: 0x1e293b, scale: 1.02 },
      { x: 76, z: -8, rotY: -1.5, wallColor: 0xffe4e6, roofColor: 0x334155, scale: 1.05 },
      { x: 74, z: 44, rotY: -2.3, wallColor: 0xe0f2fe, roofColor: 0x1e293b, scale: 1.02 },
      { x: 46, z: -56, rotY: -0.55, wallColor: 0xdcfce7, roofColor: 0x334155, scale: 1.1 },

      // Southern Neighborhood
      { x: -16, z: 62, rotY: 3.0, wallColor: 0xffe4e6, roofColor: 0x1e293b, scale: 1.05 },
      { x: 16, z: 64, rotY: -3.0, wallColor: 0xfef3c7, roofColor: 0x1e293b, scale: 1.05 },
      { x: -50, z: 68, rotY: 2.6, wallColor: 0xede9fe, roofColor: 0x1e293b, scale: 1.02 },
      { x: 52, z: 68, rotY: -2.6, wallColor: 0xd1fae5, roofColor: 0x1e293b, scale: 1.02 },

      // Expanded Outer Modern Villa Suburbs (radius 88..112)
      { x: -96, z: -38, rotY: 1.1, wallColor: 0xe2e8f0, roofColor: 0x0f172a, scale: 1.12 },
      { x: -102, z: 14, rotY: 1.65, wallColor: 0xdbeafe, roofColor: 0x1e293b, scale: 1.1 },
      { x: -90, z: 58, rotY: 2.25, wallColor: 0xfef3c7, roofColor: 0x1e293b, scale: 1.08 },
      { x: 96, z: -36, rotY: -1.1, wallColor: 0xd1fae5, roofColor: 0x0f172a, scale: 1.12 },
      { x: 104, z: 16, rotY: -1.65, wallColor: 0xf1f5f9, roofColor: 0x1e293b, scale: 1.1 },
      { x: 90, z: 60, rotY: -2.25, wallColor: 0xfce7f3, roofColor: 0x1e293b, scale: 1.08 },
      { x: -34, z: 96, rotY: 2.85, wallColor: 0xe0f2fe, roofColor: 0x1e293b, scale: 1.1 },
      { x: 34, z: 96, rotY: -2.85, wallColor: 0xfef9c3, roofColor: 0x0f172a, scale: 1.1 },
      { x: -72, z: -72, rotY: 0.75, wallColor: 0xe2e8f0, roofColor: 0x1e293b, scale: 1.08 },
      { x: 72, z: -72, rotY: -0.75, wallColor: 0xdbeafe, roofColor: 0x1e293b, scale: 1.08 }
    ];

    houses.forEach((h, idx) => {
      const house = this.buildCozyHouse(h.wallColor, h.roofColor, h.scale, idx);
      house.position.set(h.x, 0, h.z);
      house.rotation.y = h.rotY;
      this.scene.add(house);
    });

    // Grand 3D School modeled after the photo: ОЗО "СОФІЇВСЬКО-БОРЩАГІВСЬКИЙ ЛІЦЕЙ"
    this.createLyceumSchool(0, -58);

    // Festive Hot Cocoa & Gingerbread Market Pavilion & Glowing Star Archway
    this.createHolidayMarketStall(15, 22);
    this.createFestiveStarArch(0, 42);

    // Festive glowing street lamps along the expanded big town paths
    const lampPositions = [
      { x: -9, z: -9 }, { x: 9, z: -9 },
      { x: -24, z: -8 }, { x: 24, z: -8 },
      { x: -18, z: 6 }, { x: 18, z: 6 },
      { x: -42, z: 18 }, { x: 42, z: 18 },
      { x: -46, z: -22 }, { x: 46, z: -22 },
      { x: -22, z: 42 }, { x: 22, z: 42 },
      { x: 0, z: 32 }, { x: -14, z: -38 }, { x: 14, z: -38 },
      { x: -64, z: 4 }, { x: 64, z: 4 },
      { x: -30, z: 68 }, { x: 30, z: 68 },
      { x: -86, z: 26 }, { x: 86, z: 26 },
      { x: -84, z: -24 }, { x: 84, z: -24 },
      { x: 0, z: 86 }, { x: -56, z: 86 }, { x: 56, z: 86 }
    ];
    lampPositions.forEach(lp => {
      const lamp = this.createStreetLamp();
      lamp.position.set(lp.x, 0, lp.z);
      this.scene.add(lamp);
    });
  }

  createHolidayMarketStall(posX, posZ) {
    const stall = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.8 });

    // Wooden counter & 4 corner posts
    const counter = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.15, 2.2), woodMat);
    counter.position.y = 0.58;
    counter.castShadow = true;
    stall.add(counter);

    [[-1.9, -0.95], [1.9, -0.95], [-1.9, 0.95], [1.9, 0.95]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.18), woodMat);
      post.position.set(px, 1.45, pz);
      stall.add(post);
    });

    // Candy-striped awning roof + snow layer
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 3.0), redMat);
    roof.position.y = 3.05;
    roof.rotation.x = 0.12;
    stall.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.22, 3.1), whiteMat);
    roofSnow.position.y = 3.24;
    roofSnow.rotation.x = 0.12;
    stall.add(roofSnow);

    // Hot cocoa mugs on counter
    [-0.9, 0.0, 0.9].forEach(mx => {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.28, 10), redMat);
      mug.position.set(mx, 1.3, 0.55);
      const cream = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), whiteMat);
      cream.position.set(mx, 1.44, 0.55);
      stall.add(mug, cream);
    });

    // Glowing Cocoa Signboard
    const sc = document.createElement('canvas');
    sc.width = 384;
    sc.height = 96;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#7f1d1d';
    sctx.beginPath();
    sctx.roundRect(6, 6, 372, 84, 18);
    sctx.fill();
    sctx.strokeStyle = '#fde047';
    sctx.lineWidth = 5;
    sctx.stroke();
    sctx.fillStyle = '#fef08a';
    sctx.font = 'bold 34px "Montserrat", sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('☕ КАКАО & ПРЯНИКИ 🍪', 192, 48);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.85),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc) })
    );
    sign.position.set(0, 3.65, 1.35);
    stall.add(sign);

    // Fairy string under awning
    for (let i = -3; i <= 3; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), goldMat);
      bulb.position.set(i * 0.62, 2.8, 1.45);
      stall.add(bulb);
    }

    stall.position.set(posX, 0, posZ);
    stall.rotation.y = -0.55;
    this.scene.add(stall);
  }

  createFestiveStarArch(posX, posZ) {
    const arch = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.3, roughness: 0.4 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xf59e0b, emissiveIntensity: 1.8 });

    [-4.2, 4.2].forEach(px => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 5.0, 12), poleMat);
      pillar.position.set(px, 2.5, 0);
      pillar.castShadow = true;
      arch.add(pillar);
    });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.24, 10, 28, Math.PI), glowMat);
    ring.position.y = 4.8;
    arch.add(ring);

    const topStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.7, 0), glowMat);
    topStar.position.y = 9.2;
    arch.add(topStar);

    arch.position.set(posX, 0, posZ);
    this.scene.add(arch);
  }

  // 3D School modeled on ОЗО "СОФІЇВСЬКО-БОРЩАГІВСЬКИЙ ЛІЦЕЙ" photo
  createLyceumSchool(posX, posZ) {
    const school = new THREE.Group();

    const creamWallMat = new THREE.MeshStandardMaterial({ color: 0xf1e2b8, roughness: 0.85 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.25
    });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.4 });

    // Paved courtyard in front of school (matching the photo's brick-tile plaza)
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(44, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0xd6c7a9, roughness: 0.95 })
    );
    plaza.position.set(0, 0.08, 12);
    plaza.receiveShadow = true;
    school.add(plaza);

    // Helper to place rows of 3-story white-framed windows
    const addWindowGrid = (parent, cols, rows, startX, stepX, startY, stepY, zPos) => {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wx = startX + c * stepX;
          const wy = startY + r * stepY;

          const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.05, 0.16), frameMat);
          frame.position.set(wx, wy, zPos);
          parent.add(frame);

          const glass = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.75, 0.2), windowGlowMat);
          glass.position.set(wx, wy, zPos + 0.02);
          parent.add(glass);
        }
      }
    };

    // 1. LEFT WING (3 stories)
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(13, 9.6, 8), creamWallMat);
    leftWing.position.set(-13.5, 4.8, -1);
    leftWing.castShadow = true;
    leftWing.receiveShadow = true;
    school.add(leftWing);

    const leftRoof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.6, 8.6), snowMat);
    leftRoof.position.set(-13.5, 9.8, -1);
    school.add(leftRoof);
    addWindowGrid(school, 4, 3, -18, 3.0, 2.0, 2.8, 3.05);

    // 2. RIGHT WING (3 stories + entrance canopy + colorful wall mural)
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(15, 9.6, 8.5), creamWallMat);
    rightWing.position.set(13.5, 4.8, 0.5);
    rightWing.castShadow = true;
    rightWing.receiveShadow = true;
    school.add(rightWing);

    const rightPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.9, 8.7), plinthMat);
    rightPlinth.position.set(13.5, 0.45, 0.5);
    school.add(rightPlinth);

    const rightRoof = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.6, 9.1), snowMat);
    rightRoof.position.set(13.5, 9.8, 0.5);
    school.add(rightRoof);
    addWindowGrid(school, 5, 3, 7.5, 3.0, 2.1, 2.8, 4.8);

    // Metal entrance canopy & ramp on right wing (as in photo)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 2.2), canopyMat);
    canopy.position.set(14.5, 3.3, 5.8);
    canopy.rotation.x = 0.15;
    school.add(canopy);

    // Colorful geometric circle mural on right side wall (blue, orange, yellow, green from photo)
    [
      { color: 0x3b82f6, r: 1.5, y: 6.2, z: -0.5 },
      { color: 0xf97316, r: 0.95, y: 4.3, z: 2.2 },
      { color: 0xeab308, r: 0.8, y: 7.4, z: 2.5 },
      { color: 0xef4444, r: 1.1, y: 2.3, z: 0.8 }
    ].forEach(m => {
      const circle = new THREE.Mesh(
        new THREE.CylinderGeometry(m.r, m.r, 0.12, 20),
        new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.6 })
      );
      circle.rotation.z = Math.PI / 2;
      circle.position.set(21.05, m.y, m.z);
      school.add(circle);
    });

    // 3. CENTRAL ENTRANCE WING (protruding gabled block with brick-pillared portico)
    const centerWing = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.2, 10.5), creamWallMat);
    centerWing.position.set(0, 5.1, 1.5);
    centerWing.castShadow = true;
    centerWing.receiveShadow = true;
    school.add(centerWing);

    // Gabled roof on central wing
    const centerGable = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.6, 2.8, 4), roofMat);
    centerGable.rotation.y = Math.PI / 4;
    centerGable.scale.set(1.0, 1.0, 1.0);
    centerGable.position.set(0, 11.4, 1.5);
    school.add(centerGable);

    const centerSnowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.8, 2.6, 4), snowMat);
    centerSnowCap.rotation.y = Math.PI / 4;
    centerSnowCap.position.set(0, 11.55, 1.5);
    school.add(centerSnowCap);

    // 4 Brick pillars at central entrance portico (like in photo)
    [-4.2, -1.4, 1.4, 4.2].forEach(px => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.8, 0.75), brickMat);
      pillar.position.set(px, 1.4, 6.85);
      pillar.castShadow = true;
      school.add(pillar);
    });

    // Entrance doors behind pillars
    const schoolDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.5, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
    );
    schoolDoor.position.set(0, 1.25, 6.6);
    school.add(schoolDoor);

    // Large 2nd & 3rd floor windows on central wing
    addWindowGrid(school, 3, 2, -3.0, 3.0, 5.0, 3.0, 6.8);

    // 4. BIG GLOWING SIGN: ОЗО "СОФІЇВСЬКО-БОРЩАГІВСЬКИЙ ЛІЦЕЙ"
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 180;
    const sctx = signCanvas.getContext('2d');

    sctx.fillStyle = '#1e3a8a';
    sctx.beginPath();
    sctx.roundRect(8, 8, 1008, 164, 24);
    sctx.fill();

    sctx.strokeStyle = '#fde047';
    sctx.lineWidth = 8;
    sctx.stroke();

    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 44px "Montserrat", sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('ОЗО "СОФІЇСЬКО БОРЩАГІВСЬКИЙ ЛІЦЕЙ"', 512, 74);

    sctx.fillStyle = '#fde047';
    sctx.font = 'bold 28px "Montserrat", sans-serif';
    sctx.fillText('⭐ 6-Л «МАЙБУТНІ ЗІРОЧКИ» • З НОВИМ РОКОМ! 🎄', 512, 130);

    const signTex = new THREE.CanvasTexture(signCanvas);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 2.4),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signBoard.position.set(0, 10.6, 7.05);
    school.add(signBoard);

    // Festive glowing holiday lights along school cornice
    const lightColors = [0xff0000, 0x00ff00, 0xffd700, 0x3b82f6];
    for (let lx = -19; lx <= 19; lx += 2.2) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: lightColors[Math.abs(Math.round(lx)) % lightColors.length] })
      );
      bulb.position.set(lx, 9.45, lx > -6 && lx < 6 ? 6.9 : 4.9);
      school.add(bulb);
    }

    school.position.set(posX, 0, posZ);
    this.scene.add(school);
  }

  buildCozyHouse(wallColor, roofColor, scale = 1, variant = 0) {
    const group = new THREE.Group();

    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.72 });
    const accentWoodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
    const frameDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.35, roughness: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.7 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88 });
    const glassRailMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.45,
      roughness: 0.12,
      metalness: 0.2
    });
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      roughness: 0.18
    });
    const ledStripMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.8
    });

    // 1. Modern Concrete Terrace Plinth
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 0.45, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
    );
    base.position.set(0, 0.22, 0.25);
    base.receiveShadow = true;
    group.add(base);

    // 2. Ground Floor (Modern wide facade + wooden accent cladding)
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.1, 5.6), wallMat);
    floor1.position.set(0, 2.0, 0);
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    group.add(floor1);

    const woodPanel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.08, 5.66), accentWoodMat);
    woodPanel.position.set(variant % 2 === 0 ? -2.1 : 2.1, 2.0, 0);
    group.add(woodPanel);

    // Inter-floor modern cornice slab + glowing warm LED strip
    const floorDivider = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.28, 6.2), frameDarkMat);
    floorDivider.position.set(0, 3.62, 0.2);
    group.add(floorDivider);

    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(7.55, 0.08, 0.12), ledStripMat);
    ledStrip.position.set(0, 3.52, 3.28);
    group.add(ledStrip);

    // 3. Second Floor (Architectural modern upper volume + panoramic balcony)
    const upperOffset = variant % 2 === 0 ? 0.25 : -0.25;
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.85, 5.0), wallMat);
    floor2.position.set(upperOffset, 5.15, -0.25);
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    group.add(floor2);

    // Second-floor front balcony deck & glass railing
    const balconyFloor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.18, 1.5), accentWoodMat);
    balconyFloor.position.set(upperOffset, 3.82, 2.95);
    group.add(balconyFloor);

    const railFront = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.85, 0.08), glassRailMat);
    railFront.position.set(upperOffset, 4.3, 3.66);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(6.26, 0.08, 0.14), frameDarkMat);
    railTop.position.set(upperOffset, 4.74, 3.66);
    group.add(railFront, railTop);

    [-3.05, 3.05].forEach(rx => {
      const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 1.4), glassRailMat);
      sideGlass.position.set(upperOffset + rx, 4.3, 2.96);
      group.add(sideGlass);
    });

    // 4. Modern Gabled / Sloped Roof with Thick Cozy Snow Cover
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 5.3, 2.2, 4), roofMat);
    roof.position.set(upperOffset, 7.65, -0.25);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.18, 1.0, 0.96);
    roof.castShadow = true;
    group.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 5.42, 2.05, 4), snowMat);
    roofSnow.position.set(upperOffset, 7.82, -0.25);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.scale.set(1.18, 1.0, 0.96);
    group.add(roofSnow);

    // Sleek Tall Chimney + Rising Smoke
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 0.75), frameDarkMat);
    chimney.position.set(upperOffset + 1.8, 7.8, -0.8);
    chimney.castShadow = true;
    group.add(chimney);

    for (let s = 0; s < 3; s++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.28 + s * 0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55 - s * 0.12 })
      );
      puff.position.set(upperOffset + 1.8, 9.1 + s * 0.7, -0.8);
      group.add(puff);
      this.chimneySmokes.push({
        mesh: puff,
        baseY: 9.0,
        offset: s * 0.85 + Math.random() * 2
      });
    }

    // 5. Modern Front Entrance Door + Canopy Pillars + Christmas Wreath
    const doorX = variant % 2 === 0 ? -1.8 : 1.8;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.45, 0.18), frameDarkMat);
    doorFrame.position.set(doorX, 1.65, 2.82);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.22), windowMat);
    doorGlass.position.set(doorX, 1.75, 2.84);
    group.add(doorFrame, doorGlass);

    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.08, 8, 14),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 })
    );
    wreath.position.set(doorX, 2.15, 2.98);
    group.add(wreath);

    [-3.3, 3.3].forEach(px => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.15, 8), frameDarkMat);
      pillar.position.set(px, 2.0, 3.25);
      group.add(pillar);
    });

    // 6. Large Panoramic Windows on Ground & 2nd Floor (Front + Sides)
    const addModernWindow = (wx, wy, wz, w, h, d) => {
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, d), frameDarkMat);
      fr.position.set(wx, wy, wz);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(w, h, d + 0.04), windowMat);
      gl.position.set(wx, wy, wz);
      group.add(fr, gl);
    };

    // 1st floor big lounge window
    const loungeX = variant % 2 === 0 ? 1.5 : -1.5;
    addModernWindow(loungeX, 1.95, 2.82, 2.6, 1.85, 0.14);

    // 2nd floor panoramic windows opening to balcony
    addModernWindow(upperOffset - 1.55, 5.15, 2.26, 2.1, 1.8, 0.14);
    addModernWindow(upperOffset + 1.55, 5.15, 2.26, 2.1, 1.8, 0.14);

    // Side windows on both 1st & 2nd floors
    [-3.62, 3.62].forEach(sx => {
      addModernWindow(sx, 2.0, 0, 0.14, 1.5, 2.2);
    });
    [upperOffset - 3.32, upperOffset + 3.32].forEach(sx => {
      addModernWindow(sx, 5.15, -0.25, 0.14, 1.45, 2.0);
    });

    // Warm Porch Wall Sconce Lanterns
    [-0.9, 0.9].forEach(lx => {
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), windowMat);
      sconce.position.set(doorX + lx, 2.6, 2.98);
      group.add(sconce);
    });

    group.scale.set(scale, scale, scale);
    return group;
  }

  createStreetLamp() {
    const lamp = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.8
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.4, 8), poleMat);
    base.position.y = 0.2;
    lamp.add(base);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8), poleMat);
    pole.position.y = 2.1;
    pole.castShadow = true;
    lamp.add(pole);

    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), glowMat);
    globe.position.y = 4.15;
    lamp.add(globe);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.25, 8), poleMat);
    cap.position.y = 4.42;
    lamp.add(cap);

    return lamp;
  }

  _createAttractionSign(text, bgColor = 'rgba(15, 23, 42, 0.88)', borderColor = '#f472b6') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 110;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(10, 14, 492, 82, 40);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 30px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 56);

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }));
    sprite.scale.set(5.6, 1.2, 1);
    return sprite;
  }

  createAmusementPark(parkX = 0, parkZ = 128) {
    this.attractions = [];
    const park = new THREE.Group();
    park.position.set(parkX, 0, parkZ);
    this.scene.add(park);

    // 1. Illuminated Festive Park Plaza
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(42, 48),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.72, metalness: 0.08 })
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.03;
    plaza.receiveShadow = true;
    park.add(plaza);

    const plazaRim = new THREE.Mesh(
      new THREE.RingGeometry(41.4, 42.6, 48),
      new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.55 })
    );
    plazaRim.rotation.x = -Math.PI / 2;
    plazaRim.position.y = 0.04;
    park.add(plazaRim);

    // Festive Entrance Archway facing town (-Z side)
    const arch = new THREE.Group();
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65, metalness: 0.75 });
    [-6.2, 6.2].forEach(px => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 6.6, 12), pillarMat);
      p.position.set(px, 3.3, 0);
      p.castShadow = true;
      arch.add(p);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.9, 0.9), goldMat);
    topBar.position.set(0, 6.7, 0);
    arch.add(topBar);
    const bannerSign = this._createAttractionSign('🎢 ПАРК НОВОРІЧНИХ АТРАКЦІОНІВ ❄️', 'rgba(127, 29, 29, 0.92)', '#fde047');
    bannerSign.scale.set(9.8, 2.0, 1);
    bannerSign.position.set(0, 8.2, 0);
    arch.add(bannerSign);
    arch.position.set(0, 0, -39);
    park.add(arch);

    // Park Perimeter Street Lamps
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const lamp = this.createStreetLamp();
      lamp.position.set(Math.cos(a) * 38, 0, Math.sin(a) * 38);
      park.add(lamp);
    }

    // ===== ATTRACTION 1: SNOW SLED SLIDE ('sled') =====
    const sledGroup = new THREE.Group();
    sledGroup.position.set(-22, 0, -4);
    sledGroup.userData.attractionId = 'sled';
    park.add(sledGroup);

    const iceMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x0284c7, emissiveIntensity: 0.14, roughness: 0.25 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.3, roughness: 0.45 });

    // 3 sloped snowy track sections + launch tower
    const startPlatform = new THREE.Mesh(new THREE.BoxGeometry(5.6, 8.2, 4.6), snowMat);
    startPlatform.position.set(0, 4.1, -11.5);
    startPlatform.castShadow = true;
    startPlatform.receiveShadow = true;
    sledGroup.add(startPlatform);

    // Smooth inclined chute from z=-9.5 (y=8.1) to z=+11.5 (y=0.2)
    const chuteLen = 22.8;
    const chute = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, chuteLen), iceMat);
    chute.position.set(0, 4.15, 0.5);
    chute.rotation.x = Math.atan2(7.9, 21.0);
    chute.receiveShadow = true;
    sledGroup.add(chute);

    // Glowing red-gold side rails along slide
    [-2.45, 2.45].forEach(rx => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, chuteLen), railMat);
      rail.position.set(rx, 4.55, 0.5);
      rail.rotation.x = chute.rotation.x;
      sledGroup.add(rail);
    });

    // Little jump ramp near bottom
    const jumpRamp = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.7, 3.2), iceMat);
    jumpRamp.position.set(0, 0.45, 11.2);
    jumpRamp.rotation.x = -0.25;
    sledGroup.add(jumpRamp);

    // Interactive Red-Gold 3D Sled
    const sledMesh = new THREE.Group();
    const runnerMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.85, roughness: 0.2 });
    const sledBodyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    [-0.75, 0.75].forEach(rx => {
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.9), runnerMat);
      runner.position.set(rx, 0.12, 0);
      sledMesh.add(runner);
    });
    const sledDeck = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.2, 2.5), sledBodyMat);
    sledDeck.position.y = 0.4;
    sledDeck.castShadow = true;
    sledMesh.add(sledDeck);
    const sledBack = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.7, 0.2), sledBodyMat);
    sledBack.position.set(0, 0.8, -1.15);
    sledMesh.add(sledBack);

    const sledSeatAnchor = new THREE.Object3D();
    sledSeatAnchor.position.set(0, 0.52, 0.05);
    sledMesh.add(sledSeatAnchor);
    sledGroup.add(sledMesh);

    const sledHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 9.5, 27),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    sledHitbox.position.set(0, 4.5, 0);
    sledGroup.add(sledHitbox);

    const sledSign = this._createAttractionSign('🛷 СНІГОВА ГІРКА НА САНКАХ', 'rgba(15, 23, 42, 0.88)', '#38bdf8');
    sledSign.position.set(0, 10.6, -11);
    sledGroup.add(sledSign);

    const getSledPoint = (t) => {
      // t=0 at top (-11, y=8.25) -> slide down -> small ramp jump -> finish (+16, y=0.05)
      if (t <= 0.68) {
        const u = t / 0.68;
        const ease = u * u;
        return {
          y: 8.25 * (1 - ease) + 0.35 * ease,
          z: -10.5 + 21.0 * ease,
          pitch: 0.35 * (1 - ease * 0.4)
        };
      }
      const u = (t - 0.68) / 0.32;
      const jumpArc = Math.sin(u * Math.PI) * 2.2;
      return {
        y: 0.35 * (1 - u) + jumpArc,
        z: 10.5 + 8.5 * u,
        pitch: -Math.cos(u * Math.PI) * 0.28
      };
    };

    const sledState = {
      sliding: false,
      progress: 0,
      returning: false,
      bellUntil: 0
    };
    const initSledPos = getSledPoint(0);
    sledMesh.position.set(0, initSledPos.y, initSledPos.z);

    this.attractions.push({
      id: 'sled',
      name: '🛷 Снігова гірка на санках',
      group: sledGroup,
      seatAnchor: sledSeatAnchor,
      exitPos: new THREE.Vector3(parkX - 22 + 4.8, 0, parkZ + 4),
      state: sledState,
      update: (elapsedTime, nowMs) => {
        if (sledState.sliding) {
          sledState.progress += 0.0155;
          if (sledState.progress >= 1) {
            sledState.progress = 1;
            sledState.sliding = false;
            sledState.returning = true;
            if (this.multiplayer) {
              const wp = new THREE.Vector3();
              sledSeatAnchor.getWorldPosition(wp);
              this.multiplayer.spawnSparkBurst(wp.clone().setY(0.2), 0xffffff, 22);
            }
          }
        } else if (sledState.returning) {
          sledState.progress -= 0.018;
          if (sledState.progress <= 0) {
            sledState.progress = 0;
            sledState.returning = false;
          }
        }
        const pt = getSledPoint(sledState.progress);
        sledMesh.position.set(0, pt.y, pt.z);
        sledMesh.rotation.x = pt.pitch;
        if (sledState.bellUntil > nowMs) {
          sledMesh.rotation.z = Math.sin(elapsedTime * 28) * 0.09;
        } else {
          sledMesh.rotation.z = 0;
        }
      }
    });

    // ===== ATTRACTION 2: WINTER HOLIDAY SWING ('swing') =====
    const swingGroup = new THREE.Group();
    swingGroup.position.set(22, 0, -4);
    swingGroup.rotation.y = -0.35;
    swingGroup.userData.attractionId = 'swing';
    park.add(swingGroup);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.78 });
    const greenGarlandMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x064e3b, emissiveIntensity: 0.35 });

    [-3.2, 3.2].forEach(sx => {
      const legA = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 10), woodMat);
      legA.position.set(sx, 3.6, -1.1);
      legA.rotation.x = 0.28;
      legA.castShadow = true;
      const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 10), woodMat);
      legB.position.set(sx, 3.6, 1.1);
      legB.rotation.x = -0.28;
      legB.castShadow = true;
      swingGroup.add(legA, legB);
    });

    const topBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 7.4, 12), woodMat);
    topBeam.rotation.z = Math.PI / 2;
    topBeam.position.y = 7.1;
    swingGroup.add(topBeam);

    // Festive garland & lights on top bar
    const topGarland = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 6.2, 10), greenGarlandMat);
    topGarland.rotation.z = Math.PI / 2;
    topGarland.position.y = 7.15;
    swingGroup.add(topGarland);

    const swingPivot = new THREE.Group();
    swingPivot.position.set(0, 7.1, 0);
    swingGroup.add(swingPivot);

    const chainMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    [-1.05, 1.05].forEach(cx => {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.5, 8), chainMat);
      chain.position.set(cx, -2.75, 0);
      swingPivot.add(chain);
    });

    const swingSeat = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.22, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    swingSeat.position.set(0, -5.5, 0);
    swingSeat.castShadow = true;
    swingPivot.add(swingSeat);

    const swingSeatAnchor = new THREE.Object3D();
    swingSeatAnchor.position.set(0, -5.38, 0);
    swingPivot.add(swingSeatAnchor);

    const swingHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 8.2, 5.5),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    swingHitbox.position.y = 4.0;
    swingGroup.add(swingHitbox);

    const swingSign = this._createAttractionSign('🎠 ЗИМОВІ ГОЙДАЛКИ', 'rgba(15, 23, 42, 0.88)', '#fbbf24');
    swingSign.position.set(0, 8.8, 0);
    swingGroup.add(swingSign);

    const swingState = {
      amplitude: 0.14,
      targetAmp: 0.14,
      boostUntil: 0,
      phaseOffset: 0
    };

    this.attractions.push({
      id: 'swing',
      name: '🎠 Зимові гойдалки',
      group: swingGroup,
      seatAnchor: swingSeatAnchor,
      exitPos: new THREE.Vector3(parkX + 22 - 4.5, 0, parkZ + 1),
      state: swingState,
      update: (elapsedTime, nowMs) => {
        if (swingState.boostUntil > nowMs) {
          swingState.targetAmp = 1.08;
        } else if (swingState.occupied) {
          swingState.targetAmp = 0.56;
        } else {
          swingState.targetAmp = 0.14;
        }
        swingState.amplitude += (swingState.targetAmp - swingState.amplitude) * 0.04;
        swingPivot.rotation.x = Math.sin(elapsedTime * 2.65) * swingState.amplitude;
      }
    });

    // ===== ATTRACTION 3: HOLIDAY CAROUSEL ('carousel') =====
    const carouselGroup = new THREE.Group();
    carouselGroup.position.set(0, 0, 24);
    carouselGroup.userData.attractionId = 'carousel';
    park.add(carouselGroup);

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 6.8, 0.5, 28),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 })
    );
    deck.position.y = 0.25;
    deck.receiveShadow = true;
    carouselGroup.add(deck);

    const centerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 6.0, 16), goldMat);
    centerPole.position.y = 3.2;
    carouselGroup.add(centerPole);

    const canopyCone = new THREE.Mesh(
      new THREE.ConeGeometry(7.0, 3.0, 16),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    canopyCone.position.y = 7.4;
    canopyCone.castShadow = true;
    carouselGroup.add(canopyCone);

    const canopyTrim = new THREE.Mesh(new THREE.TorusGeometry(6.9, 0.22, 8, 28), goldMat);
    canopyTrim.rotation.x = Math.PI / 2;
    canopyTrim.position.y = 5.95;
    carouselGroup.add(canopyTrim);

    const carouselRotor = new THREE.Group();
    carouselGroup.add(carouselRotor);

    const horseCols = [0xf43f5e, 0x3b82f6, 0x10b981, 0xa855f7];
    const carouselSeats = [];
    let carouselSeatAnchor = null;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sx = Math.cos(a) * 4.4;
      const sz = Math.sin(a) * 4.4;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.6, 8), goldMat);
      pole.position.set(sx, 3.2, sz);
      carouselRotor.add(pole);

      const seatPod = new THREE.Group();
      seatPod.position.set(sx, 1.3, sz);
      seatPod.rotation.y = -a + Math.PI / 2;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.7, 1.8),
        new THREE.MeshStandardMaterial({ color: horseCols[i], roughness: 0.35 })
      );
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4 })
      );
      head.position.set(0, 0.65, 0.65);
      seatPod.add(body, head);
      carouselRotor.add(seatPod);

      const anch = new THREE.Object3D();
      anch.position.set(0, 0.42, -0.1);
      seatPod.add(anch);
      if (i === 0) carouselSeatAnchor = anch;
      carouselSeats.push({ pod: seatPod, phase: i * 1.5 });
    }

    const carouselHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 8.5, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    carouselHitbox.position.y = 4.25;
    carouselGroup.add(carouselHitbox);

    const carouselSign = this._createAttractionSign('🎡 НОВОРІЧНА КАРУСЕЛЬ', 'rgba(15, 23, 42, 0.88)', '#f472b6');
    carouselSign.position.set(0, 10.1, 0);
    carouselGroup.add(carouselSign);

    const carouselState = {
      speed: 0.008,
      boostUntil: 0,
      paused: false
    };

    this.attractions.push({
      id: 'carousel',
      name: '🎡 Новорічна карусель',
      group: carouselGroup,
      seatAnchor: carouselSeatAnchor,
      exitPos: new THREE.Vector3(parkX + 8.5, 0, parkZ + 24),
      state: carouselState,
      update: (elapsedTime, nowMs) => {
        const targetSpeed = carouselState.paused
          ? 0
          : (carouselState.boostUntil > nowMs ? 0.036 : 0.011);
        carouselState.speed += (targetSpeed - carouselState.speed) * 0.05;
        carouselRotor.rotation.y += carouselState.speed;
        carouselSeats.forEach(s => {
          s.pod.position.y = 1.4 + Math.sin(elapsedTime * 2.5 + s.phase) * 0.38;
        });
      }
    });

    // ===== ATTRACTION 4: COZY CAMPFIRE & BENCH ('campfire') =====
    const fireGroup = new THREE.Group();
    fireGroup.position.set(0, 0, -14);
    fireGroup.userData.attractionId = 'campfire';
    park.add(fireGroup);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), stoneMat);
      st.position.set(Math.cos(a) * 1.45, 0.22, Math.sin(a) * 1.45);
      st.scale.set(1.2, 0.7, 1.2);
      fireGroup.add(st);
    }

    // Crossed firewood logs
    [0.4, -0.4, 1.6].forEach(ry => {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 2.0, 8), woodMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = ry;
      log.position.y = 0.25;
      fireGroup.add(log);
    });

    // Animated 3D Flame Cones + Warm Fire Light
    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.8, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
    );
    flameOuter.position.y = 1.1;
    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.25, 10),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    flameInner.position.y = 0.9;
    fireGroup.add(flameOuter, flameInner);

    const fireLight = new THREE.PointLight(0xff7b00, 2.5, 22);
    fireLight.position.set(0, 2.2, 0);
    fireGroup.add(fireLight);

    // Cozy Wooden Bench facing the campfire
    const bench = new THREE.Group();
    bench.position.set(0, 0, -3.4);
    const bSeat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 1.1), woodMat);
    bSeat.position.y = 0.65;
    bSeat.castShadow = true;
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.18), woodMat);
    bBack.position.set(0, 1.15, -0.46);
    const bLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.9), woodMat);
    bLeg1.position.set(-1.35, 0.32, 0);
    const bLeg2 = bLeg1.clone();
    bLeg2.position.x = 1.35;
    bench.add(bSeat, bBack, bLeg1, bLeg2);

    const benchSeatAnchor = new THREE.Object3D();
    benchSeatAnchor.position.set(0, 0.78, 0.08);
    bench.add(benchSeatAnchor);
    fireGroup.add(bench);

    const fireHitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.5, 4.5, 10),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    fireHitbox.position.set(0, 2.2, -1.6);
    fireGroup.add(fireHitbox);

    const fireSign = this._createAttractionSign('🔥 ВОГНИЩЕ, КАКАО І ЛАВОЧКА', 'rgba(15, 23, 42, 0.88)', '#fb923c');
    fireSign.position.set(0, 4.4, -1.5);
    fireGroup.add(fireSign);

    this.attractions.push({
      id: 'campfire',
      name: '🔥 Лавочка біля багаття',
      group: fireGroup,
      seatAnchor: benchSeatAnchor,
      exitPos: new THREE.Vector3(parkX + 3.2, 0, parkZ - 14 - 4.2),
      state: {},
      update: (elapsedTime) => {
        const flicker = 0.88 + Math.sin(elapsedTime * 14) * 0.14 + Math.cos(elapsedTime * 23) * 0.08;
        flameOuter.scale.set(1, flicker, 1);
        flameInner.scale.set(1, 0.9 + Math.cos(elapsedTime * 18) * 0.16, 1);
        fireLight.intensity = 2.1 + Math.sin(elapsedTime * 12) * 0.55;
      }
    });
  }

  createVillageNPCs() {
    const npcConfigs = [
      {
        name: "Віка Говорун", avatar: "vika", displayAvatar: "💖", color: 0xf3e4a8, plainLabel: true,
        waypoints: [{ x: 5.5, z: 12.5 }, { x: 11.5, z: 5.5 }, { x: -5.5, z: 14.5 }, { x: -10.5, z: 4.5 }]
      },
      {
        name: "Капібара Юзу", avatar: "🦫", color: 0xa47148,
        waypoints: [{ x: -16, z: 18 }, { x: -22, z: 6 }, { x: -12, z: -6 }, { x: 4, z: 22 }]
      },
      {
        name: "Містер Пряник", avatar: "🍪", color: 0xb5651d,
        waypoints: [{ x: 14, z: 16 }, { x: 24, z: 26 }, { x: 6, z: 32 }, { x: 22, z: 4 }]
      },
      {
        name: "Єті Сніжок", avatar: "yeti", displayAvatar: "❄️", color: 0xbae6fd,
        waypoints: [{ x: -42, z: -12 }, { x: -64, z: 10 }, { x: -46, z: 38 }, { x: -28, z: -26 }]
      },
      {
        name: "Робот Піксель", avatar: "🤖", color: 0x38bdf8,
        waypoints: [{ x: 32, z: -14 }, { x: 56, z: -8 }, { x: 46, z: 28 }, { x: 18, z: -28 }]
      },
      {
        name: "Принц Лускунчик", avatar: "nutcracker", displayAvatar: "💂", color: 0xdc2626,
        waypoints: [{ x: -8, z: -34 }, { x: 8, z: -34 }, { x: 14, z: -46 }, { x: -14, z: -46 }]
      },
      {
        name: "Дракоша Іній", avatar: "🐉", color: 0x10b981,
        waypoints: [{ x: 62, z: -36 }, { x: 86, z: 12 }, { x: 52, z: 62 }, { x: 28, z: 46 }]
      },
      {
        name: "Олень Рудольф", avatar: "🦌", color: 0xef4444,
        waypoints: [{ x: -18, z: -12 }, { x: 16, z: -12 }, { x: 30, z: 10 }, { x: -18, z: 26 }]
      },
      {
        name: "Пінгвін Поштар", avatar: "🐧", color: 0x06b6d4,
        waypoints: [{ x: -45, z: 18 }, { x: -84, z: -16 }, { x: -78, z: 46 }, { x: -34, z: 48 }]
      },
      {
        name: "Сова Професор", avatar: "🦉", color: 0x8b5cf6,
        waypoints: [{ x: -24, z: 74 }, { x: 24, z: 76 }, { x: 68, z: 34 }, { x: -62, z: 68 }]
      }
    ];

    npcConfigs.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const charModel = window.Character3DFactory
        ? window.Character3DFactory.create(cfg.avatar, cfg.color)
        : new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 10), new THREE.MeshStandardMaterial({ color: cfg.color }));

      group.add(charModel);

      // Cute floating badge above NPC (plain exact name when requested, e.g. "Віка Говорун")
      const shownAvatar = cfg.plainLabel ? "" : (cfg.displayAvatar || cfg.avatar);
      const badge = this.createNPCBadge(cfg.name, shownAvatar);
      badge.position.y = 3.6;
      group.add(badge);

      // Invisible hitbox cylinder for easy clicking/tapping
      const hitbox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 3.1, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitbox.position.y = 1.55;
      group.add(hitbox);

      const animParts = (charModel.userData && charModel.userData.animParts) ? charModel.userData.animParts : { legs: [], arms: [], tail: null };
      const shownIcon = cfg.displayAvatar || cfg.avatar;
      group.userData = {
        playerId: `npc_${idx}`,
        playerType: 'npc',
        playerName: cfg.name,
        playerAvatar: shownIcon,
        charRoot: charModel,
        animParts,
        emote: null,
        emoteSprite: null
      };

      const start = cfg.waypoints[0];
      group.position.set(start.x, 0, start.z);
      this.scene.add(group);

      this.villageNPCs.push({
        id: `npc_${idx}`,
        name: cfg.name,
        avatar: shownIcon,
        group,
        animParts,
        waypoints: cfg.waypoints,
        wpIndex: 1,
        speed: 0.045 + (idx % 3) * 0.01,
        walkPhase: Math.random() * Math.PI * 2,
        pauseTimer: 0
      });
    });
  }

  createNPCBadge(name, avatar) {
    const canvas = document.createElement('canvas');
    canvas.width = 460;
    canvas.height = 100;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(10, 14, 440, 72, 36);
    ctx.fill();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 31px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = avatar ? `${avatar} ${name}` : name;
    ctx.fillText(text, 230, 52);

    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(4.0, 0.88, 1);
    return sprite;
  }

  createSnowParticles() {
    const snowCount = 3500;
    const snowGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(snowCount * 3);
    const velocities = [];

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 220;
      positions[i * 3 + 1] = Math.random() * 65;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 220;

      velocities.push({
        y: 0.08 + Math.random() * 0.12,
        x: (Math.random() - 0.5) * 0.04,
        z: (Math.random() - 0.5) * 0.04
      });
    }

    snowGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.snowVelocities = velocities;

    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.45,
      transparent: true,
      opacity: 0.85
    });

    this.snowParticles = new THREE.Points(snowGeo, snowMat);
    this.scene.add(this.snowParticles);
  }

  // Create 31 Interactive 3D Gift Boxes positioned on a festive spiral trail
  createGiftBoxes() {
    const boxColors = [
      0xd92027, 0x228b22, 0x1e56a0, 0x8a2be2, 0xe67e22, 0x00a8cc,
      0xc0392b, 0x27ae60, 0x2980b9, 0x9b59b6, 0xd35400, 0x16a085
    ];

    // Spiral/winding layout around the village
    const positions = this.generateBoxPathPositions(31);

    for (let day = 1; day <= 31; day++) {
      const pos = positions[day - 1];
      const color = boxColors[(day - 1) % boxColors.length];
      const boxObj = this.buildSingleGiftBox(day, color, pos);
      this.boxes.push(boxObj);
      this.scene.add(boxObj.group);
    }
  }

  generateBoxPathPositions(count) {
    // 31 Gift Boxes hidden & scattered across the big winter town so students explore!
    const spots = [
      { x: -11, z: 14 },  // Day 1: near central plaza
      { x: 14, z: 12 },   // Day 2: east of tree
      { x: -20, z: -6 },  // Day 3: near Santa's residence
      { x: 22, z: -10 },  // Day 4: near Elf workshop
      { x: -34, z: 22 },  // Day 5: by the frozen lake shore
      { x: 30, z: 22 },   // Day 6: behind the snowman
      { x: -4, z: -22 },  // Day 7: between north houses
      { x: -45, z: -14 }, // Day 8: behind the snow bakery
      { x: 44, z: -14 },  // Day 9: behind the 6-L schoolhouse
      { x: 0, z: 28 },    // Day 10: south avenue
      { x: -26, z: 38 },  // Day 11: south-west pine grove
      { x: 26, z: 40 },   // Day 12: south-east trail
      { x: -64, z: -18 }, // Day 13: gingerbread house yard
      { x: 64, z: -16 },  // Day 14: toy workshop yard
      { x: -50, z: 36 },  // Day 15: lakeside cottage garden
      { x: 52, z: 36 },   // Day 16: Santa's post office
      { x: -16, z: -42 }, // Day 17: deep north woods
      { x: 18, z: -42 },  // Day 18: forester's backyard
      { x: -72, z: 8 },   // Day 19: far west lamp
      { x: 74, z: 8 },    // Day 20: far east meadow
      { x: -42, z: 62 },  // Day 21: star observatory hill
      { x: 42, z: 62 },   // Day 22: snowman club trail
      { x: 0, z: 54 },    // Day 23: grand south plaza
      { x: -68, z: -42 }, // Day 24: north-west forest edge
      { x: 68, z: -42 },  // Day 25: north-east forest edge
      { x: -14, z: 70 },  // Day 26: southern snowy ridge
      { x: 18, z: 72 },   // Day 27: southern pine clearing
      { x: -58, z: 52 },  // Day 28: far south-west drift
      { x: 58, z: 50 },   // Day 29: far south-east drift
      { x: 0, z: -38 },   // Day 30: right in front of the Lyceum School courtyard!
      { x: 0, z: 5.5 }    // Day 31: Place of Honor in front of the giant Christmas tree
    ];
    return spots.slice(0, count).map(s => ({ x: s.x, z: s.z, y: 0 }));
  }

  buildSingleGiftBox(day, boxColorHex, pos) {
    const group = new THREE.Group();
    const boxSize = day === 31 ? 2.8 : 2.1;

    // 1. Box Cube
    const boxGeo = new THREE.BoxGeometry(boxSize, boxSize, boxSize);
    const boxMat = new THREE.MeshStandardMaterial({
      color: day === 31 ? 0xffd700 : boxColorHex,
      roughness: 0.35,
      metalness: day === 31 ? 0.6 : 0.15,
      emissive: day === 31 ? 0xd97706 : 0x000000,
      emissiveIntensity: day === 31 ? 0.3 : 0.0
    });
    const boxMesh = new THREE.Mesh(boxGeo, boxMat);
    boxMesh.castShadow = true;
    boxMesh.receiveShadow = true;
    group.add(boxMesh);

    // 2. Ribbons (Golden/Silver wrap)
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: day === 31 ? 0xff1744 : 0xffd700,
      roughness: 0.25,
      metalness: 0.75
    });

    const ribW = day === 31 ? 0.55 : 0.42;
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(boxSize * 1.02, boxSize * 1.02, ribW), ribbonMat);
    group.add(rib1);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(ribW, boxSize * 1.02, boxSize * 1.02), ribbonMat);
    group.add(rib2);

    // 3. Top Bow
    const bowMat = new THREE.MeshStandardMaterial({ color: day === 31 ? 0xff1744 : 0xffd700, roughness: 0.2, metalness: 0.8 });
    const bow1 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 8, 16), bowMat);
    bow1.rotation.x = Math.PI / 2;
    bow1.rotation.y = Math.PI / 4;
    bow1.position.y = boxSize / 2 + 0.35;
    group.add(bow1);

    const bow2 = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.14, 8, 16), bowMat);
    bow2.rotation.x = Math.PI / 2;
    bow2.rotation.y = -Math.PI / 4;
    bow2.position.y = boxSize / 2 + 0.35;
    group.add(bow2);

    // 4. Floating 3D Badge / Number Canvas
    const labelMesh = this.createNumberBadge(day);
    labelMesh.position.y = boxSize / 2 + 1.45;
    group.add(labelMesh);

    // Position group
    const initialY = boxSize / 2 + 0.15;
    group.position.set(pos.x, initialY, pos.z);

    // Turn box slightly to face viewer or outward
    group.rotation.y = Math.atan2(pos.x, pos.z) + (Math.random() - 0.5) * 0.4;

    // Attach reference for raycasting
    boxMesh.userData = { day, group, initialY, labelMesh, boxMat };

    return {
      day,
      group,
      boxMesh,
      labelMesh,
      boxMat,
      initialY,
      targetY: initialY,
      bobOffset: Math.random() * Math.PI * 2,
      isCompleted: false,
      isUnlocked: false
    };
  }

  createNumberBadge(day) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    // Circular background badge
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.fill();

    // Gold/Red border
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#ffd700";
    ctx.stroke();

    // Day Number text
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 118px 'Montserrat', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(day.toString(), 128, 132);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.4, 2.4, 2.4);

    sprite.userData = { canvas, ctx, texture };
    return sprite;
  }

  updateBoxStatus(day, isUnlocked, isCompleted, isMissed = false, isPending = false) {
    const box = this.boxes.find(b => b.day === day);
    if (!box) return;

    box.isUnlocked = isUnlocked;
    box.isCompleted = isCompleted;

    const { canvas, ctx, texture } = box.labelMesh.userData;
    ctx.clearRect(0, 0, 256, 256);

    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);

    if (isCompleted) {
      // Golden / Emerald glow
      ctx.fillStyle = "#10b981";
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#ffd700";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 96px 'Montserrat', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✓", 128, 128);

      box.boxMat.emissive.setHex(0x10b981);
      box.boxMat.emissiveIntensity = 0.35;
    } else if (isPending) {
      // Submitted and awaiting admin review
      ctx.fillStyle = "#d97706";
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#fde68a";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 92px 'Montserrat', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("⏳", 128, 130);

      box.boxMat.emissive.setHex(0xd97706);
      box.boxMat.emissiveIntensity = 0.25;
    } else if (isMissed) {
      // Past day missed — deadline closed
      ctx.fillStyle = "rgba(69, 10, 10, 0.9)";
      ctx.fill();
      ctx.lineWidth = 12;
      ctx.strokeStyle = "#ef4444";
      ctx.stroke();

      ctx.fillStyle = "#fca5a5";
      ctx.font = "bold 100px 'Montserrat', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(day.toString(), 128, 132);

      box.boxMat.emissive.setHex(0x000000);
      box.boxMat.emissiveIntensity = 0.0;
    } else if (isUnlocked) {
      // Active / Ready to open
      ctx.fillStyle = "#3b82f6";
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 110px 'Montserrat', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(day.toString(), 128, 132);

      box.boxMat.emissive.setHex(0x3b82f6);
      box.boxMat.emissiveIntensity = 0.25;
    } else {
      // Locked (future day)
      ctx.fillStyle = "rgba(30, 41, 59, 0.9)";
      ctx.fill();
      ctx.lineWidth = 12;
      ctx.strokeStyle = "#94a3b8";
      ctx.stroke();

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "bold 100px 'Montserrat', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(day.toString(), 128, 132);

      box.boxMat.emissive.setHex(0x000000);
      box.boxMat.emissiveIntensity = 0.0;
    }

    texture.needsUpdate = true;
  }

  flyCameraTo(targetPos, targetLook, duration = 1200, onComplete = null) {
    this.animatingCamera = true;
    const startPos = this.camera.position.clone();
    const startLook = this.controls.target.clone();
    const startTime = performance.now();

    const animateCam = (time) => {
      const elapsed = time - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;

      this.camera.position.lerpVectors(startPos, targetPos, ease);
      this.controls.target.lerpVectors(startLook, targetLook, ease);

      if (progress < 1) {
        requestAnimationFrame(animateCam);
      } else {
        this.animatingCamera = false;
        if (onComplete) onComplete();
      }
    };

    requestAnimationFrame(animateCam);
  }

  flyToBox(day, onComplete) {
    const box = this.boxes.find(b => b.day === day);
    if (!box) return;
    this.flyCameraTo(
      new THREE.Vector3(box.group.position.x + 3.8, box.group.position.y + 4.2, box.group.position.z + 5.5),
      new THREE.Vector3(box.group.position.x, box.group.position.y + 0.8, box.group.position.z),
      1200,
      onComplete
    );
  }

  flyToPark(onComplete) {
    this.flyCameraTo(
      new THREE.Vector3(0, 26, 186),
      new THREE.Vector3(0, 3, 126),
      1400,
      onComplete
    );
  }

  resetCamera() {
    this.animatingCamera = true;
    const startPos = this.camera.position.clone();
    const startLook = this.controls.target.clone();
    const startTime = performance.now();
    const duration = 1000;

    const animateBack = (time) => {
      const elapsed = time - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;

      this.camera.position.lerpVectors(startPos, this.defaultCamPos, ease);
      this.controls.target.lerpVectors(startLook, this.defaultLookAt, ease);

      if (progress < 1) {
        requestAnimationFrame(animateBack);
      } else {
        this.animatingCamera = false;
      }
    };

    requestAnimationFrame(animateBack);
  }

  // ===== Camera Arrow Button Controls =====
  setupArrowControls() {
    // Tracks which buttons are held
    this._camKeys = new Set();

    const press = (key) => { this._camKeys.add(key); };
    const release = (key) => { this._camKeys.delete(key); };

    const btnMap = {
      'cam-up':       'forward',
      'cam-down':     'back',
      'cam-left':     'left',
      'cam-right':    'right',
      'cam-zoom-in':  'zoomin',
      'cam-zoom-out': 'zoomout',
      'cam-reset':    'reset',
    };

    Object.entries(btnMap).forEach(([id, key]) => {
      const btn = document.getElementById(id);
      if (!btn) return;

      if (key === 'reset') {
        btn.addEventListener('click', () => this.resetCamera());
        return;
      }

      // Mouse
      btn.addEventListener('mousedown', (e) => { e.preventDefault(); btn.classList.add('pressed'); press(key); });
      btn.addEventListener('mouseup',   () => { btn.classList.remove('pressed'); release(key); });
      btn.addEventListener('mouseleave',() => { btn.classList.remove('pressed'); release(key); });

      // Touch
      btn.addEventListener('touchstart', (e) => { e.preventDefault(); btn.classList.add('pressed'); press(key); }, { passive: false });
      btn.addEventListener('touchend',   (e) => { e.preventDefault(); btn.classList.remove('pressed'); release(key); }, { passive: false });
      btn.addEventListener('touchcancel',() => { btn.classList.remove('pressed'); release(key); });
    });

    // Keyboard WASD / arrows also trigger the same logic
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp','KeyW'].includes(e.code))    press('forward');
      if (['ArrowDown','KeyS'].includes(e.code))  press('back');
      if (['ArrowLeft','KeyA'].includes(e.code))  press('left');
      if (['ArrowRight','KeyD'].includes(e.code)) press('right');
      if (['Equal','NumpadAdd'].includes(e.code))    press('zoomin');
      if (['Minus','NumpadSubtract'].includes(e.code)) press('zoomout');
    });
    window.addEventListener('keyup', (e) => {
      if (['ArrowUp','KeyW'].includes(e.code))    release('forward');
      if (['ArrowDown','KeyS'].includes(e.code))  release('back');
      if (['ArrowLeft','KeyA'].includes(e.code))  release('left');
      if (['ArrowRight','KeyD'].includes(e.code)) release('right');
      if (['Equal','NumpadAdd'].includes(e.code))    release('zoomin');
      if (['Minus','NumpadSubtract'].includes(e.code)) release('zoomout');
    });
  }

  // Called every frame from animate() to apply camera panning
  _applyCameraControls() {
    if (!this._camKeys || this._camKeys.size === 0) return;

    const speed = 0.45; // units per frame
    const zoomSpeed = 0.98; // scale factor per frame for zoom

    // Pan direction is relative to current camera horizontal angle
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    camDir.y = 0;
    camDir.normalize();

    const camRight = new THREE.Vector3();
    camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();

    const delta = new THREE.Vector3();
    if (this._camKeys.has('forward')) delta.addScaledVector(camDir, speed);
    if (this._camKeys.has('back'))    delta.addScaledVector(camDir, -speed);
    if (this._camKeys.has('left'))    delta.addScaledVector(camRight, -speed);
    if (this._camKeys.has('right'))   delta.addScaledVector(camRight, speed);

    if (delta.lengthSq() > 0) {
      // Clamp within expanded terrain & amusement park bounds (radius ~200)
      const newTarget = this.controls.target.clone().add(delta);
      const dist = Math.sqrt(newTarget.x * newTarget.x + newTarget.z * newTarget.z);
      if (dist < 200) {
        this.controls.target.add(delta);
        this.camera.position.add(delta);
      }
    }

    // Zoom: move camera closer/further from target
    if (this._camKeys.has('zoomin')) {
      const toTarget = this.controls.target.clone().sub(this.camera.position);
      const currentDist = toTarget.length();
      if (currentDist > this.controls.minDistance + 1) {
        this.camera.position.addScaledVector(toTarget.normalize(), speed * 1.5);
      }
    }
    if (this._camKeys.has('zoomout')) {
      const toTarget = this.controls.target.clone().sub(this.camera.position);
      const currentDist = toTarget.length();
      if (currentDist < this.controls.maxDistance - 1) {
        this.camera.position.addScaledVector(toTarget.normalize(), -speed * 1.5);
      }
    }
  }

  setDayNightMode(isNight) {
    this.isNightMode = isNight;
    if (isNight) {
      this.scene.background.setHex(0x0c1427);
      this.scene.fog.color.setHex(0x0c1427);
      this.ambientLight.color.setHex(0xbdd4f5);
      this.ambientLight.intensity = 0.7;
      this.dirLight.color.setHex(0xe0eeff);
      this.dirLight.intensity = 1.1;
      this.treeGlow.intensity = 2.2;
      if (this.treeTopLight) this.treeTopLight.intensity = 2.8;
      if (this.treeOrbitLight) this.treeOrbitLight.intensity = 2.2;
      if (this.starHalo) this.starHalo.material.opacity = 0.95;
      this.stars.visible = true;
    } else {
      // Sunny crisp winter morning
      this.scene.background.setHex(0xa0d8ef);
      this.scene.fog.color.setHex(0xa0d8ef);
      this.ambientLight.color.setHex(0xffffff);
      this.ambientLight.intensity = 0.95;
      this.dirLight.color.setHex(0xfffaed);
      this.dirLight.intensity = 1.6;
      this.treeGlow.intensity = 0.8;
      if (this.treeTopLight) this.treeTopLight.intensity = 1.4;
      if (this.treeOrbitLight) this.treeOrbitLight.intensity = 1.0;
      if (this.starHalo) this.starHalo.material.opacity = 0.55;
      this.stars.visible = false;
    }
  }

  findInteractivePlayerHit() {
    const targets = [];
    if (this.multiplayer && this.multiplayer.remotePlayers) {
      this.multiplayer.remotePlayers.forEach(p => {
        if (p && p.mesh) targets.push(p.mesh);
      });
    }
    if (this.villageNPCs) {
      this.villageNPCs.forEach(npc => {
        if (npc && npc.group) targets.push(npc.group);
      });
    }
    if (targets.length === 0) return null;

    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let obj = h.object;
      while (obj) {
        if (obj.userData && obj.userData.playerId) {
          return {
            id: obj.userData.playerId,
            type: obj.userData.playerType || 'player',
            name: obj.userData.playerName || 'Гравець',
            avatar: obj.userData.playerAvatar || '⭐',
            completedCount: obj.userData.completedCount || 0,
            mesh: obj
          };
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  _handleSceneTap(clientX, clientY) {
    if (this.animatingCamera) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const meshes = this.boxes.map(b => b.boxMesh);
    const intersects = this.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object;
      const day = hitMesh.userData.day;
      if (this.onBoxClick) {
        this.onBoxClick(day);
      }
      return;
    }

    const hitPlayer = this.findInteractivePlayerHit();
    if (hitPlayer) {
      if (this.onPlayerClick) {
        this.onPlayerClick(hitPlayer, clientX, clientY);
      }
      return;
    }

    const hitAttraction = this.findInteractiveAttractionHit();
    if (hitAttraction) {
      if (this.onAttractionClick) {
        this.onAttractionClick(hitAttraction);
      }
      return;
    }

    if (this.terrain) {
      const terrainIntersects = this.raycaster.intersectObject(this.terrain);
      if (terrainIntersects.length > 0) {
        const pt = terrainIntersects[0].point;
        if (this.onTerrainClick) {
          this.onTerrainClick(pt.x, pt.z);
        }
      }
    }
  }

  onMouseMove(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (this.animatingCamera) return;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const meshes = this.boxes.map(b => b.boxMesh);
    const intersects = this.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object;
      const box = this.boxes.find(b => b.day === hitMesh.userData.day);
      if (box !== this.hoveredBox) {
        if (this.hoveredBox) {
          this.hoveredBox.targetY = this.hoveredBox.initialY;
          this.hoveredBox.group.scale.set(1, 1, 1);
        }
        this.hoveredBox = box;
        this.hoveredBox.targetY = this.hoveredBox.initialY + 0.6;
        this.hoveredBox.group.scale.set(1.08, 1.08, 1.08);
        this.container.style.cursor = "pointer";
        if (window.holidayAudio) window.holidayAudio.playPop();
      }
    } else {
      if (this.hoveredBox) {
        this.hoveredBox.targetY = this.hoveredBox.initialY;
        this.hoveredBox.group.scale.set(1, 1, 1);
        this.hoveredBox = null;
      }
      const hitPlayer = this.findInteractivePlayerHit();
      const hitAttraction = !hitPlayer ? this.findInteractiveAttractionHit() : null;
      this.container.style.cursor = (hitPlayer || hitAttraction) ? "pointer" : "grab";
    }
  }

  findInteractiveAttractionHit() {
    if (!this.attractions || this.attractions.length === 0) return null;
    const targets = this.attractions.map(a => a.group);
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let obj = h.object;
      while (obj) {
        if (obj.userData && obj.userData.attractionId) {
          return this.attractions.find(a => a.id === obj.userData.attractionId) || null;
        }
        obj = obj.parent;
      }
    }
    return null;
  }

  onClick(e) {
    if (Date.now() - this._lastTouchHandledAt < 500) return;
    if (this._pointerDownPos) {
      const moved = Math.hypot(e.clientX - this._pointerDownPos.x, e.clientY - this._pointerDownPos.y);
      this._pointerDownPos = null;
      if (moved > 10) return;
    }
    this._handleSceneTap(e.clientX, e.clientY);
  }

  onTouchStart(e) {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      this._touchStartPos = { x: t.clientX, y: t.clientY, time: Date.now() };
    } else {
      this._touchStartPos = null;
    }
  }

  onTouchEnd(e) {
    if (!this._touchStartPos || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    const moved = Math.hypot(t.clientX - this._touchStartPos.x, t.clientY - this._touchStartPos.y);
    const dt = Date.now() - this._touchStartPos.time;
    this._touchStartPos = null;
    if (moved < 14 && dt < 450) {
      this._lastTouchHandledAt = Date.now();
      this._handleSceneTap(t.clientX, t.clientY);
    }
  }

  onWindowResize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const elapsedTime = this.clock.getElapsedTime();

    // 1. Controls update
    if (!this.animatingCamera) {
      this._applyCameraControls();
      this.controls.update();
    }

    // 2. Snow particles animation
    if (this.snowParticles) {
      const positions = this.snowParticles.geometry.attributes.position.array;
      for (let i = 0; i < this.snowVelocities.length; i++) {
        const vel = this.snowVelocities[i];
        const idx = i * 3;

        positions[idx + 1] -= vel.y;
        positions[idx] += Math.sin(elapsedTime * 0.8 + i) * 0.02;
        positions[idx + 2] += Math.cos(elapsedTime * 0.8 + i) * 0.02;

        if (positions[idx + 1] < 0) {
          positions[idx + 1] = 65;
          positions[idx] = (Math.random() - 0.5) * 220;
          positions[idx + 2] = (Math.random() - 0.5) * 220;
        }
      }
      this.snowParticles.geometry.attributes.position.needsUpdate = true;
    }

    // 3. Fairy lights twinkle (vivid chasing festive wave)
    this.fairyLights.forEach(light => {
      const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 4.2 - light.phase);
      light.mesh.material.emissiveIntensity = 0.9 + wave * 2.6;
      const s = 0.92 + wave * 0.36;
      light.mesh.scale.set(s, s, s);
    });

    // 4. Star on tree spin + glowing halo + orbiting festive light
    if (this.starMesh) {
      this.starMesh.rotation.y = elapsedTime * 1.1;
      const starPulse = 1 + Math.sin(elapsedTime * 3.2) * 0.07;
      this.starMesh.scale.set(starPulse, starPulse, starPulse);
    }
    if (this.starHalo) {
      const haloSize = 5.0 + Math.sin(elapsedTime * 3.2) * 0.8;
      this.starHalo.scale.set(haloSize, haloSize, 1);
    }
    if (this.treeOrbitLight) {
      this.treeOrbitLight.position.x = Math.cos(elapsedTime * 0.8) * 5.2;
      this.treeOrbitLight.position.z = Math.sin(elapsedTime * 0.8) * 5.2;
      const hue = (elapsedTime * 0.14) % 1;
      this.treeOrbitLight.color.setHSL(hue, 0.9, 0.6);
    }

    // 5. Snowman arms waving
    if (this.snowmanArms.length === 2) {
      this.snowmanArms[0].rotation.z = Math.PI / 3 + Math.sin(elapsedTime * 2.5) * 0.15;
      this.snowmanArms[1].rotation.z = -Math.PI / 3 - Math.sin(elapsedTime * 2.5) * 0.15;
    }

    // 6. Gift boxes floating animation
    this.boxes.forEach(box => {
      // Gentle float
      const bob = Math.sin(elapsedTime * 2 + box.bobOffset) * 0.12;
      box.group.position.y += (box.targetY + bob - box.group.position.y) * 0.1;
    });

    // 6.5. Chimney smoke puffs rising
    if (this.chimneySmokes && this.chimneySmokes.length > 0) {
      this.chimneySmokes.forEach(s => {
        const cycle = (elapsedTime * 0.45 + s.offset) % 2.4;
        s.mesh.position.y = s.baseY + cycle;
        s.mesh.position.x = 1.4 + Math.sin(elapsedTime * 1.5 + s.offset) * 0.22;
        const scale = 0.8 + cycle * 0.45;
        s.mesh.scale.set(scale, scale, scale);
        s.mesh.material.opacity = Math.max(0, 0.55 * (1 - cycle / 2.4));
      });
    }

    // 6.8. Village NPCs walking around the houses
    if (this.villageNPCs && this.villageNPCs.length > 0) {
      const nowMs = performance.now();
      this.villageNPCs.forEach(npc => {
        if (npc.group.userData && npc.group.userData.emote && this.multiplayer) {
          if (this.multiplayer.updateMeshEmote(npc.group, nowMs)) {
            return;
          }
        }
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= 1;
          npc.group.position.y = 0;
          if (npc.animParts.legs) {
            npc.animParts.legs.forEach(l => { l.rotation.x *= 0.85; });
          }
          if (npc.animParts.tail) {
            npc.animParts.tail.rotation.y = Math.sin(elapsedTime * 2) * 0.25;
          }
          return;
        }

        const target = npc.waypoints[npc.wpIndex];
        const dx = target.x - npc.group.position.x;
        const dz = target.z - npc.group.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.35) {
          npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
          npc.pauseTimer = 45 + Math.floor(Math.random() * 60);
        } else {
          npc.group.position.x += (dx / dist) * npc.speed;
          npc.group.position.z += (dz / dist) * npc.speed;
          npc.group.rotation.y = Math.atan2(dx, dz);

          npc.walkPhase += 0.16;
          npc.group.position.y = Math.abs(Math.sin(npc.walkPhase)) * 0.16;

          const ap = npc.animParts;
          if (ap.legs && ap.legs.length >= 2) {
            ap.legs[0].rotation.x = Math.sin(npc.walkPhase * 2) * 0.55;
            ap.legs[1].rotation.x = -Math.sin(npc.walkPhase * 2) * 0.55;
          }
          if (ap.arms && ap.arms.length >= 2) {
            ap.arms[0].rotation.z = -Math.sin(npc.walkPhase * 2) * 0.3 + 0.25;
            ap.arms[1].rotation.z = Math.sin(npc.walkPhase * 2) * 0.3 - 0.25;
          }
          if (ap.tail) {
            ap.tail.rotation.y = Math.sin(npc.walkPhase * 3) * 0.5;
          }
        }
      });
    }

    // 6.9. Update Amusement Park attractions physics & animations
    if (this.attractions && this.attractions.length > 0) {
      const nowMs = performance.now();
      this.attractions.forEach(a => {
        if (typeof a.update === 'function') a.update(elapsedTime, nowMs);
      });
    }

    // 7. Update multiplayer & moving classmates
    if (this.multiplayer) {
      this.multiplayer.update(elapsedTime);
    }

    if (!this._contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}

window.AdventScene3D = AdventScene3D;
