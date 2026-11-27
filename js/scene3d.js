/**
 * 3D Winter Wonderland Scene using Three.js
 * Interactive advent calendar village with 31 gift boxes, snow, giant tree & snowman.
 */

class AdventScene3D {
  constructor(containerId, onBoxClick) {
    this.container = document.getElementById(containerId);
    this.onBoxClick = onBoxClick;
    this.onTerrainClick = null;
    this.multiplayer = null;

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
    this.scene.fog = new THREE.FogExp2(0x0c1427, 0.012);

    // 2. Camera - position angled to view all 31 gift boxes clearly
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 400);
    this.defaultCamPos = new THREE.Vector3(0, 26, 45);
    this.defaultLookAt = new THREE.Vector3(0, 2, 8);
    this.camera.position.copy(this.defaultCamPos);

    // 3. Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputEncoding = THREE.sRGBEncoding;
    this.container.appendChild(this.renderer.domElement);

    // 4. OrbitControls
    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05; // Don't go below ground
    this.controls.minDistance = 6;
    this.controls.maxDistance = 85;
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
    this.createSnowParticles();

    // 7. Create 31 Gift Boxes
    this.createGiftBoxes();

    // 8. Event Listeners
    window.addEventListener("resize", () => this.onWindowResize());
    this.container.addEventListener("mousemove", (e) => this.onMouseMove(e));
    this.container.addEventListener("click", (e) => this.onClick(e));
    this.container.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: true });

    // 9. Start loop
    this.animate();
  }

  setupLighting() {
    this.ambientLight = new THREE.AmbientLight(0xbdd4f5, 0.7);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xe0eeff, 1.1);
    this.dirLight.position.set(25, 45, 20);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 1024;
    this.dirLight.shadow.mapSize.height = 1024;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 100;
    const d = 35;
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
    // 1000 Twinkling Stars
    const starGeo = new THREE.BufferGeometry();
    const starCount = 1000;
    const starPositions = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 300;
      starPositions[i + 1] = Math.random() * 90 + 15;
      starPositions[i + 2] = (Math.random() - 0.5) * 300;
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
    // Large round snow field
    const terrainGeo = new THREE.CylinderGeometry(48, 50, 2, 48);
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

    // Decorative snow drifts around edges
    const hillMat = new THREE.MeshStandardMaterial({ color: 0xe8f0fa, roughness: 0.95 });
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const radius = 38 + (Math.random() * 8);
      const hillGeo = new THREE.SphereGeometry(4 + Math.random() * 3, 16, 12);
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(angle) * radius, 0.5, Math.sin(angle) * radius);
      hill.scale.set(1.5, 0.6, 1.5);
      hill.receiveShadow = true;
      this.scene.add(hill);
    }
  }

  createFrozenLake() {
    // Icy frozen skating pond
    const lakeGeo = new THREE.CircleGeometry(8.5, 32);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0x98d6f5,
      roughness: 0.15,
      metalness: 0.35,
      transparent: true,
      opacity: 0.92
    });

    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(-25, 0.02, 14);
    lake.receiveShadow = true;
    this.scene.add(lake);

    // Rim of snow mounds around lake
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const x = -25 + Math.cos(angle) * 8.6;
      const z = 14 + Math.sin(angle) * 8.6;
      const lump = new THREE.Mesh(new THREE.SphereGeometry(0.8 + Math.random() * 0.4, 8, 8), rimMat);
      lump.position.set(x, 0.2, z);
      lump.scale.set(1.2, 0.4, 1.2);
      this.scene.add(lump);
    }
  }

  createChristmasTree() {
    this.treeGroup = new THREE.Group();

    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.7, 0.9, 3.5, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.9 });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.75;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.treeGroup.add(trunk);

    // 4 Foliage Tiers
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x1d5830, roughness: 0.8 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

    const tiers = [
      { rBottom: 5.2, rTop: 2.2, height: 3.2, y: 4.2 },
      { rBottom: 4.2, rTop: 1.5, height: 2.8, y: 6.6 },
      { rBottom: 3.2, rTop: 0.8, height: 2.4, y: 8.8 },
      { rBottom: 2.0, rTop: 0.0, height: 2.2, y: 10.6 }
    ];

    tiers.forEach((t, index) => {
      const coneGeo = new THREE.ConeGeometry(t.rBottom, t.height, 14);
      const cone = new THREE.Mesh(coneGeo, needleMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.treeGroup.add(cone);

      // Snow cap rim
      const capGeo = new THREE.ConeGeometry(t.rBottom * 0.75, t.height * 0.35, 14);
      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.y = t.y + t.height * 0.28;
      this.treeGroup.add(cap);

      // Colorful fairy lights on tree
      const lightCount = 8 - index;
      const colors = [0xff2222, 0xffdd00, 0x00ffcc, 0xff00ff, 0x3388ff];
      for (let j = 0; j < lightCount; j++) {
        const angle = (j / lightCount) * Math.PI * 2 + (index * 0.6);
        const radius = t.rBottom * 0.88;
        const lx = Math.cos(angle) * radius;
        const lz = Math.sin(angle) * radius;
        const ly = t.y - t.height * 0.25;

        const lightColor = colors[(j + index) % colors.length];
        const lightGeo = new THREE.SphereGeometry(0.2, 8, 8);
        const lightMat = new THREE.MeshStandardMaterial({
          color: lightColor,
          emissive: lightColor,
          emissiveIntensity: 1.2,
          roughness: 0.2
        });
        const lightMesh = new THREE.Mesh(lightGeo, lightMat);
        lightMesh.position.set(lx, ly, lz);
        this.treeGroup.add(lightMesh);
        this.fairyLights.push({ mesh: lightMesh, baseColor: lightColor, phase: j * 0.5 + index });
      }
    });

    // Golden 3D Star on top
    const starGeo = new THREE.OctahedronGeometry(1.1, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xffaa00,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.8
    });
    this.starMesh = new THREE.Mesh(starGeo, starMat);
    this.starMesh.position.y = 12.0;
    this.starMesh.scale.set(1.1, 1.4, 0.4);
    this.treeGroup.add(this.starMesh);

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
      { x: -25, z: -10, s: 1.2 }, { x: -28, z: 5, s: 0.9 }, { x: -20, z: -25, s: 1.4 },
      { x: 18, z: -24, s: 1.1 }, { x: 26, z: -15, s: 1.3 }, { x: 30, z: 8, s: 1.0 },
      { x: 24, z: 22, s: 0.8 }, { x: -18, z: 28, s: 1.0 }, { x: 12, z: 30, s: 1.2 },
      { x: -32, z: -18, s: 1.3 }, { x: 32, z: -2, s: 1.1 }, { x: 0, z: -30, s: 1.5 }
    ];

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

  createSnowParticles() {
    const snowCount = 2200;
    const snowGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(snowCount * 3);
    const velocities = [];

    for (let i = 0; i < snowCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 100;
      positions[i * 3 + 1] = Math.random() * 50;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 100;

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
    const list = [];
    // 3 Organized Front Rows + Center Day 31 for 100% crystal-clear visibility
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0;

      if (i < 10) {
        // Row 1: Days 1 to 10 (Front Wide Arc)
        const t = i / 9;
        const angle = -1.25 + t * 2.5;
        const radius = 26;
        x = Math.sin(angle) * radius;
        z = 13 + Math.cos(angle) * 11;
      } else if (i < 20) {
        // Row 2: Days 11 to 20 (Middle Arc)
        const t = (i - 10) / 9;
        const angle = -1.28 + t * 2.56;
        const radius = 18.5;
        x = Math.sin(angle) * radius;
        z = 7 + Math.cos(angle) * 8.5;
      } else if (i < 30) {
        // Row 3: Days 21 to 30 (Inner Arc)
        const t = (i - 20) / 9;
        const angle = -1.35 + t * 2.7;
        const radius = 11.5;
        x = Math.sin(angle) * radius;
        z = 3 + Math.cos(angle) * 5.5;
      } else {
        // Day 31: Place of Honor directly in front of the giant Christmas tree
        x = 0;
        z = 2.4;
      }

      list.push({ x, z, y: 0 });
    }
    return list;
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

  updateBoxStatus(day, isUnlocked, isCompleted) {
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

  // Camera Fly-To Smooth Animation
  flyToBox(day, onComplete) {
    const box = this.boxes.find(b => b.day === day);
    if (!box) return;

    this.animatingCamera = true;
    const targetPos = new THREE.Vector3(
      box.group.position.x + 3.8,
      box.group.position.y + 4.2,
      box.group.position.z + 5.5
    );
    const targetLook = new THREE.Vector3(
      box.group.position.x,
      box.group.position.y + 0.8,
      box.group.position.z
    );

    const startPos = this.camera.position.clone();
    const startLook = this.controls.target.clone();
    const duration = 1200;
    const startTime = performance.now();

    const animateCam = (time) => {
      const elapsed = time - startTime;
      let progress = Math.min(elapsed / duration, 1);
      // Ease in-out cubic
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
      this.stars.visible = false;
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
      this.container.style.cursor = "grab";
    }
  }

  onClick(e) {
    if (this.animatingCamera) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const meshes = this.boxes.map(b => b.boxMesh);
    const intersects = this.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object;
      const day = hitMesh.userData.day;
      if (this.onBoxClick) {
        this.onBoxClick(day);
      }
    } else if (this.terrain) {
      const terrainIntersects = this.raycaster.intersectObject(this.terrain);
      if (terrainIntersects.length > 0) {
        const pt = terrainIntersects[0].point;
        if (this.onTerrainClick) {
          this.onTerrainClick(pt.x, pt.z);
        }
      }
    }
  }

  onTouchStart(e) {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.mouse.x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.mouse, this.camera);
      const meshes = this.boxes.map(b => b.boxMesh);
      const intersects = this.raycaster.intersectObjects(meshes);

      if (intersects.length > 0) {
        const hitMesh = intersects[0].object;
        const day = hitMesh.userData.day;
        if (this.onBoxClick) {
          this.onBoxClick(day);
        }
      } else if (this.terrain) {
        const terrainIntersects = this.raycaster.intersectObject(this.terrain);
        if (terrainIntersects.length > 0) {
          const pt = terrainIntersects[0].point;
          if (this.onTerrainClick) {
            this.onTerrainClick(pt.x, pt.z);
          }
        }
      }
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
          positions[idx + 1] = 45;
          positions[idx] = (Math.random() - 0.5) * 100;
          positions[idx + 2] = (Math.random() - 0.5) * 100;
        }
      }
      this.snowParticles.geometry.attributes.position.needsUpdate = true;
    }

    // 3. Fairy lights twinkle
    this.fairyLights.forEach(light => {
      const pulse = Math.sin(elapsedTime * 3 + light.phase);
      light.mesh.material.emissiveIntensity = 0.5 + Math.max(0, pulse) * 1.6;
    });

    // 4. Star on tree slow spin
    if (this.starMesh) {
      this.starMesh.rotation.y = elapsedTime * 1.2;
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

    // 7. Update multiplayer & moving classmates
    if (this.multiplayer) {
      this.multiplayer.update(elapsedTime);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.AdventScene3D = AdventScene3D;
