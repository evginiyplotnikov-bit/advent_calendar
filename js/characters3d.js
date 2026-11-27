/**
 * 3D Character Models for 6-Л «Майбутні зірочки»
 * Builds 12 authentic, distinct 3D stylized characters:
 * 🦊 Fox, 🐱 Cat, 🐻 Bear, 🐧 Penguin, 🦄 Unicorn, 🦌 Deer,
 * 🐯 Tiger, 🚀 Astronaut, 🐼 Panda, 🦝 Raccoon, 🦉 Owl, 🐺 Wolf.
 */

class Character3DFactory {
  static create(avatarKey, customColor, hatKey = 'none') {
    const root = new THREE.Group();
    const animParts = {
      legs: [],
      tail: null,
      arms: [],
      head: null,
      body: null,
      ears: []
    };

    const key = (avatarKey || '🦊').toLowerCase();

    if (key.includes('🦊') || key.includes('fox') || key.includes('лис')) {
      this.buildFox(root, animParts);
    } else if (key.includes('🐱') || key.includes('cat') || key.includes('кіт') || key.includes('кот')) {
      this.buildCat(root, animParts);
    } else if (key.includes('🐻') || key.includes('bear') || key.includes('ведмед')) {
      this.buildBear(root, animParts);
    } else if (key.includes('🐧') || key.includes('penguin') || key.includes('пінгвін')) {
      this.buildPenguin(root, animParts);
    } else if (key.includes('🦄') || key.includes('unicorn') || key.includes('єдиноріг')) {
      this.buildUnicorn(root, animParts);
    } else if (key.includes('🦌') || key.includes('deer') || key.includes('олен')) {
      this.buildDeer(root, animParts);
    } else if (key.includes('🐯') || key.includes('tiger') || key.includes('тигр')) {
      this.buildTiger(root, animParts);
    } else if (key.includes('🚀') || key.includes('astronaut') || key.includes('астронавт')) {
      this.buildAstronaut(root, animParts);
    } else if (key.includes('🐼') || key.includes('panda') || key.includes('панда')) {
      this.buildPanda(root, animParts);
    } else if (key.includes('🦝') || key.includes('raccoon') || key.includes('єнот')) {
      this.buildRaccoon(root, animParts);
    } else if (key.includes('🦉') || key.includes('owl') || key.includes('сова')) {
      this.buildOwl(root, animParts);
    } else if (key.includes('🐺') || key.includes('wolf') || key.includes('вовк')) {
      this.buildWolf(root, animParts);
    } else {
      // Default to cute Fox
      this.buildFox(root, animParts);
    }

    // Add winter mittens/arms if the animal didn't define custom arms/wings
    if (animParts.arms.length === 0) {
      this.addWinterArms(root, animParts, customColor);
    }

    // Add cozy winter boots on legs & festive belt
    this.addWinterDetails(root, animParts, customColor);

    // Add chosen hat / accessory
    if (hatKey && hatKey !== 'none') {
      this.addHat(root, hatKey, customColor);
    }

    // Ground Shadow Disc
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    root.add(shadow);

    root.userData.animParts = animParts;
    return root;
  }

  // Helper for expressive realistic eyes + eyebrows + rosy winter cheeks + warm smile
  static addCuteEyes(parent, headY, zOffset = 0.44, eyeDistance = 0.22) {
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.1 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.8, transparent: true, opacity: 0.65 });
    const browMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });

    [-eyeDistance, eyeDistance].forEach((x, idx) => {
      // Subtle eye socket / sclera rim
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), scleraMat);
      sclera.position.set(x, headY, zOffset - 0.015);
      sclera.scale.set(1.0, 1.15, 0.6);
      parent.add(sclera);

      // Glossy dark iris/pupil
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 14), eyeMat);
      eye.position.set(x, headY, zOffset + 0.01);
      parent.add(eye);

      // Catchlight sparkle
      const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), pupilMat);
      sparkle.position.set(x + 0.025, headY + 0.03, zOffset + 0.07);
      parent.add(sparkle);

      // Expressive friendly eyebrow
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), browMat);
      brow.position.set(x, headY + 0.135, zOffset + 0.02);
      brow.rotation.z = idx === 0 ? 0.12 : -0.12;
      parent.add(brow);

      // Rosy winter cheek
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), blushMat);
      cheek.position.set(x * 1.38, headY - 0.14, zOffset - 0.03);
      cheek.scale.set(1.15, 0.72, 0.5);
      parent.add(cheek);
    });

    // Cute friendly smile arc
    const smileMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.4 });
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.024, 8, 16, Math.PI),
      smileMat
    );
    smile.rotation.x = Math.PI;
    smile.position.set(0, headY - 0.16, zOffset + 0.03);
    parent.add(smile);
  }

  // Articulated winter arms with cozy mittens
  static addWinterArms(root, anim, customColor) {
    const sleeveMat = new THREE.MeshStandardMaterial({ color: customColor || 0x3b82f6, roughness: 0.65 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    const mittenMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });

    [-0.52, 0.52].forEach((x, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(x, 1.35, 0);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.52, 12), sleeveMat);
      arm.position.y = -0.24;
      arm.castShadow = true;
      armGroup.add(arm);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 14), furMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.46;
      armGroup.add(cuff);

      const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), mittenMat);
      mitten.position.y = -0.55;
      armGroup.add(mitten);

      armGroup.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });
  }

  // Winter boots & festive belt
  static addWinterDetails(root, anim, customColor) {
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.75 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.2 });

    // Add winter boots to legs
    if (anim.legs && anim.legs.length > 0) {
      anim.legs.forEach(legGroup => {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), bootMat);
        boot.position.set(0, -0.48, 0.06);
        boot.castShadow = true;
        legGroup.add(boot);

        const furTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), furMat);
        furTrim.position.set(0, -0.38, 0);
        legGroup.add(furTrim);
      });
    }

    // Cozy belt around waist
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.055, 8, 20), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.82;
    root.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), buckleMat);
    buckle.position.set(0, 0.82, 0.51);
    root.add(buckle);

    // Golden winter coat buttons down the chest
    [1.02, 1.24].forEach(by => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), buckleMat);
      btn.position.set(0, by, 0.5);
      root.add(btn);
    });

    // Fluffy winter hem trim at bottom of coat
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.065, 8, 20), furMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.58;
    root.add(hemTrim);
  }

  // Customizable Hats & Accessories
  static addHat(root, hatKey, customColor) {
    const accentColor = customColor || 0x3b82f6;
    const whiteFurMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });

    if (hatKey === 'santa') {
      const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.1, 10, 20), whiteFurMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 2.18;
      root.add(brim);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 16), redMat);
      cone.position.set(0, 2.58, -0.05);
      cone.rotation.x = -0.22;
      cone.castShadow = true;
      root.add(cone);

      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), whiteFurMat);
      pom.position.set(0, 2.98, -0.22);
      root.add(pom);
    } else if (hatKey === 'beanie') {
      const knitMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.85 });
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.09, 10, 20), knitMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = 2.16;
      root.add(brim);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.43, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), knitMat);
      dome.position.y = 2.18;
      root.add(dome);

      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), whiteFurMat);
      pom.position.y = 2.65;
      root.add(pom);
    } else if (hatKey === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 });
      const gemMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.5 });

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.22, 16), goldMat);
      band.position.y = 2.32;
      root.add(band);

      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), goldMat);
        spike.position.set(Math.sin(a) * 0.28, 2.5, Math.cos(a) * 0.28);
        root.add(spike);
      }

      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), gemMat);
      gem.position.set(0, 2.34, 0.32);
      root.add(gem);
    } else if (hatKey === 'earmuffs') {
      const muffMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.6 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 8, 20, Math.PI), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      band.position.y = 1.85;
      root.add(band);

      [-0.5, 0.5].forEach(x => {
        const muff = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), muffMat);
        muff.position.set(x, 1.85, 0);
        muff.scale.set(0.6, 1, 1);
        root.add(muff);
      });
    } else if (hatKey === 'antlers') {
      const antlerMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
      const bellMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.3 });

      [-0.25, 0.25].forEach(x => {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 8), antlerMat);
        stem.position.set(x, 2.42, 0);
        stem.rotation.z = x > 0 ? -0.35 : 0.35;
        root.add(stem);

        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.28, 8), antlerMat);
        branch.position.set(x * 1.4, 2.52, 0);
        branch.rotation.z = x > 0 ? 0.5 : -0.5;
        root.add(branch);
      });

      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), bellMat);
      bell.position.set(0, 2.26, 0.36);
      root.add(bell);
    }
  }

  // 1. 🦊 FOX (Лисеня)
  static buildFox(root, anim) {
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917 });

    // Body
    const body = new THREE.Mesh(typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(0.5, 0.7, 8, 12) : new THREE.CylinderGeometry(0.45, 0.55, 1.1, 10), orangeMat);
    body.position.y = 1.0;
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // White chest bib
    const bib = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), whiteMat);
    bib.position.set(0, 1.05, 0.22);
    bib.scale.set(0.7, 1.1, 0.5);
    root.add(bib);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), orangeMat);
    head.position.set(0, 1.8, 0);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    // Snout (positioned in root space matching head height 1.8)
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 12), whiteMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.72, 0.5);
    root.add(snout);

    // Nose tip
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), darkMat);
    nose.position.set(0, 1.72, 0.71);
    root.add(nose);

    // Pointed Ears
    [-0.26, 0.26].forEach(x => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 6), orangeMat);
      ear.position.set(x, 2.3, 0);
      ear.rotation.z = x > 0 ? -0.2 : 0.2;
      root.add(ear);

      const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 6), darkMat);
      earTip.position.set(x * 1.05, 2.45, 0);
      earTip.rotation.z = x > 0 ? -0.2 : 0.2;
      root.add(earTip);
    });

    this.addCuteEyes(root, 1.85, 0.42, 0.2);

    // Fluffy Bushy Tail with white tip
    const tailGroup = new THREE.Group();
    const tailOrange = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.8, 8), orangeMat);
    tailOrange.position.y = 0.35;
    tailGroup.add(tailOrange);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 8), whiteMat);
    tailTip.position.y = 0.8;
    tailGroup.add(tailTip);

    tailGroup.rotation.x = -Math.PI / 2.8;
    tailGroup.position.set(0, 0.75, -0.45);
    root.add(tailGroup);
    anim.tail = tailGroup;

    // 2 Legs (for running animation)
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.5, 8), darkMat);
      legMesh.position.y = -0.25;
      legGroup.position.set(x, 0.5, 0);
      legGroup.add(legMesh);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 2. 🐱 CAT (Котик)
  static buildCat(root, anim) {
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const earMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 12), pinkMat);
    body.position.y = 1.0;
    body.scale.set(0.9, 1.2, 0.9);
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), pinkMat);
    head.position.set(0, 1.8, 0);
    root.add(head);
    anim.head = head;

    // Cat triangular ears
    [-0.24, 0.24].forEach(x => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.35, 6), pinkMat);
      ear.position.set(x, 2.25, 0);
      ear.rotation.z = x > 0 ? -0.25 : 0.25;
      root.add(ear);

      const earInner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 6), earMat);
      earInner.position.set(x * 0.95, 2.23, 0.05);
      earInner.rotation.z = x > 0 ? -0.25 : 0.25;
      root.add(earInner);
    });

    this.addCuteEyes(root, 1.82, 0.44, 0.2);

    // Cute pink nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshStandardMaterial({ color: 0xdb2777 }));
    nose.position.set(0, 1.72, 0.48);
    root.add(nose);

    // Curved Tail
    const tailGroup = new THREE.Group();
    const tailMesh = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.08, 6, 12, Math.PI * 0.8), pinkMat);
    tailMesh.rotation.y = Math.PI / 2;
    tailGroup.position.set(0, 0.9, -0.45);
    tailGroup.add(tailMesh);
    root.add(tailGroup);
    anim.tail = tailGroup;

    // Legs
    [-0.22, 0.22].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8), whiteMat);
      leg.position.y = -0.25;
      legGroup.position.set(x, 0.5, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 3. 🐻 BEAR (Ведмедик)
  static buildBear(root, anim) {
    const brownMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.8 });
    const tanMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 12), brownMat);
    body.position.y = 1.05;
    body.scale.set(1.0, 1.25, 0.95);
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), brownMat);
    head.position.set(0, 1.9, 0);
    root.add(head);
    anim.head = head;

    // Round bear ears
    [-0.35, 0.35].forEach(x => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), brownMat);
      ear.position.set(x, 2.35, 0);
      root.add(ear);
    });

    // Muzzle
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), tanMat);
    muzzle.position.set(0, 1.82, 0.38);
    muzzle.scale.set(1.0, 0.8, 0.9);
    root.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    nose.position.set(0, 1.9, 0.62);
    root.add(nose);

    this.addCuteEyes(root, 1.95, 0.46, 0.22);

    // Legs
    [-0.28, 0.28].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.55, 8), brownMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 4. 🐧 PENGUIN (Пінгвінчик)
  static buildPenguin(root, anim) {
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });

    // Pear-shaped penguin body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), blackMat);
    body.position.y = 1.1;
    body.scale.set(0.9, 1.4, 0.85);
    root.add(body);
    anim.body = body;

    // White belly
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 10), whiteMat);
    belly.position.set(0, 1.05, 0.18);
    belly.scale.set(0.75, 1.25, 0.7);
    root.add(belly);

    // Yellow/Orange Beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.38, 6), orangeMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.45, 0.46);
    root.add(beak);

    this.addCuteEyes(root, 1.6, 0.42, 0.18);

    // Flipper Wings
    [-0.55, 0.55].forEach((x, i) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.35), blackMat);
      wing.position.set(x, 1.15, 0);
      wing.rotation.z = x > 0 ? -0.25 : 0.25;
      root.add(wing);
      anim.arms.push(wing);
    });

    // Webbed Feet
    [-0.22, 0.22].forEach(x => {
      const legGroup = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.38), orangeMat);
      foot.position.set(0, 0.05, 0.1);
      legGroup.position.set(x, 0.2, 0);
      legGroup.add(foot);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 5. 🦄 UNICORN (Єдиноріг)
  static buildUnicorn(root, anim) {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.2, metalness: 0.8 });
    const maneMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.9, 10), whiteMat);
    body.position.y = 1.05;
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), whiteMat);
    head.position.set(0, 1.85, 0);
    root.add(head);
    anim.head = head;

    // Golden Spiral Horn
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 8), hornMat);
    horn.rotation.x = -0.25;
    horn.position.set(0, 2.5, 0.22);
    root.add(horn);

    // Purple Mane Tufts
    [2.1, 1.9, 1.7].forEach((y, i) => {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), maneMat);
      tuft.position.set(0, y, -0.38 - i * 0.05);
      root.add(tuft);
    });

    this.addCuteEyes(root, 1.85, 0.44, 0.2);

    // Legs
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.55, 8), whiteMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 6. 🦌 DEER / REINDEER (Оленятко)
  static buildDeer(root, anim) {
    const deerMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const redNoseMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.4 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), deerMat);
    body.position.y = 1.05;
    body.scale.set(0.9, 1.25, 0.9);
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), deerMat);
    head.position.set(0, 1.85, 0);
    root.add(head);
    anim.head = head;

    // Glowing Red Nose (Rudolph)
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), redNoseMat);
    nose.position.set(0, 1.75, 0.5);
    root.add(nose);

    this.addCuteEyes(root, 1.9, 0.44, 0.2);

    // Branching Antlers
    [-0.28, 0.28].forEach(x => {
      const antlerMain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.65, 6), antlerMat);
      antlerMain.position.set(x, 2.45, 0);
      antlerMain.rotation.z = x > 0 ? -0.3 : 0.3;
      root.add(antlerMain);

      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.35, 6), antlerMat);
      branch.position.set(x * 1.35, 2.55, 0.08);
      branch.rotation.z = x > 0 ? -0.7 : 0.7;
      root.add(branch);
    });

    // Legs
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.6, 8), deerMat);
      leg.position.y = -0.3;
      legGroup.position.set(x, 0.6, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 7. 🐯 TIGER (Тигреня)
  static buildTiger(root, anim) {
    const tigerMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x18181b });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), tigerMat);
    body.position.y = 1.05;
    body.scale.set(0.9, 1.25, 0.9);
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), tigerMat);
    head.position.set(0, 1.85, 0);
    root.add(head);
    anim.head = head;

    // Round ears
    [-0.32, 0.32].forEach(x => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), tigerMat);
      ear.position.set(x, 2.3, 0);
      root.add(ear);
    });

    // Muzzle & nose
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), whiteMat);
    muzzle.position.set(0, 1.76, 0.38);
    root.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), stripeMat);
    nose.position.set(0, 1.82, 0.58);
    root.add(nose);

    this.addCuteEyes(root, 1.9, 0.45, 0.2);

    // Legs
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.55, 8), tigerMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 8. 🚀 ASTRONAUT (Астронавт)
  static buildAstronaut(root, anim) {
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      metalness: 0.9,
      roughness: 0.1,
      emissive: 0x0369a1,
      emissiveIntensity: 0.5
    });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6 });

    // Suit Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.6), suitMat);
    body.position.y = 1.05;
    root.add(body);
    anim.body = body;

    // Helmet Sphere
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), suitMat);
    helmet.position.set(0, 1.9, 0);
    root.add(helmet);
    anim.head = helmet;

    // Glowing Gold/Cyan Visor
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 12, 0, Math.PI), visorMat);
    visor.rotation.y = -Math.PI / 2;
    visor.position.set(0, 1.9, 0.15);
    visor.scale.set(0.9, 0.75, 0.9);
    root.add(visor);

    // Oxygen Tank Backpack
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.8, 0.35), packMat);
    tank.position.set(0, 1.15, -0.42);
    root.add(tank);

    // Legs
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.55, 8), suitMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 9. 🐼 PANDA (Панда)
  static buildPanda(root, anim) {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 12), whiteMat);
    body.position.y = 1.05;
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 12), whiteMat);
    head.position.set(0, 1.85, 0);
    root.add(head);
    anim.head = head;

    // Black Ears
    [-0.35, 0.35].forEach(x => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), blackMat);
      ear.position.set(x, 2.3, 0);
      root.add(ear);
    });

    // Black Eye Patches
    [-0.2, 0.2].forEach(x => {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), blackMat);
      patch.position.set(x, 1.88, 0.4);
      patch.scale.set(0.9, 1.3, 0.5);
      patch.rotation.z = x > 0 ? 0.3 : -0.3;
      root.add(patch);
    });

    this.addCuteEyes(root, 1.88, 0.46, 0.2);

    // Black Nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), blackMat);
    nose.position.set(0, 1.74, 0.52);
    root.add(nose);

    // Black Legs
    [-0.26, 0.26].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.55, 8), blackMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 10. 🦝 RACCOON (Єнот)
  static buildRaccoon(root, anim) {
    const grayMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), grayMat);
    body.position.y = 1.05;
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), grayMat);
    head.position.set(0, 1.82, 0);
    root.add(head);
    anim.head = head;

    // Bandit Mask across eyes
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.2), darkMat);
    mask.position.set(0, 1.84, 0.38);
    root.add(mask);

    this.addCuteEyes(root, 1.84, 0.48, 0.2);

    // Snout
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 8), whiteMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.7, 0.48);
    root.add(snout);

    // Ringed Tail
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.18 - i * 0.02, 0.18 - i * 0.02, 0.2, 8), i % 2 === 0 ? darkMat : grayMat);
      ring.position.y = i * 0.2;
      tailGroup.add(ring);
    }
    tailGroup.rotation.x = -Math.PI / 3;
    tailGroup.position.set(0, 0.8, -0.42);
    root.add(tailGroup);
    anim.tail = tailGroup;

    // Legs
    [-0.22, 0.22].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.5, 8), darkMat);
      leg.position.y = -0.25;
      legGroup.position.set(x, 0.5, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 11. 🦉 OWL (Сова)
  static buildOwl(root, anim) {
    const brownMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), brownMat);
    body.position.y = 1.1;
    body.scale.set(0.95, 1.35, 0.9);
    root.add(body);
    anim.body = body;

    // Big Owl Eyes
    const bigEyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    [-0.22, 0.22].forEach(x => {
      const bg = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), bigEyeMat);
      bg.position.set(x, 1.55, 0.48);
      root.add(bg);

      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), irisMat);
      iris.position.set(x, 1.55, 0.49);
      root.add(iris);
    });

    // Small sharp beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 6), beakMat);
    beak.rotation.x = Math.PI / 1.8;
    beak.position.set(0, 1.42, 0.52);
    root.add(beak);

    // Ear Tufts
    [-0.26, 0.26].forEach(x => {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 6), brownMat);
      tuft.position.set(x, 2.05, 0);
      tuft.rotation.z = x > 0 ? -0.3 : 0.3;
      root.add(tuft);
    });

    // Wings
    [-0.55, 0.55].forEach((x, i) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.4), creamMat);
      wing.position.set(x, 1.15, 0);
      wing.rotation.z = x > 0 ? -0.2 : 0.2;
      root.add(wing);
      anim.arms.push(wing);
    });

    // Feet
    [-0.2, 0.2].forEach(x => {
      const legGroup = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.3), beakMat);
      foot.position.set(0, 0.04, 0.08);
      legGroup.position.set(x, 0.2, 0);
      legGroup.add(foot);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 12. 🐺 WOLF (Вовчик)
  static buildWolf(root, anim) {
    const grayMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const lightMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 12), grayMat);
    body.position.y = 1.05;
    root.add(body);
    anim.body = body;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 12), grayMat);
    head.position.set(0, 1.85, 0);
    root.add(head);
    anim.head = head;

    // Snout
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 8), lightMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 1.76, 0.48);
    root.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), noseMat);
    nose.position.set(0, 1.78, 0.7);
    root.add(nose);

    // Sharp Pointed Ears
    [-0.26, 0.26].forEach(x => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 6), grayMat);
      ear.position.set(x, 2.32, 0);
      ear.rotation.z = x > 0 ? -0.2 : 0.2;
      root.add(ear);
    });

    this.addCuteEyes(root, 1.9, 0.44, 0.2);

    // Wolf Tail
    const tailGroup = new THREE.Group();
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.75, 8), grayMat);
    tail.position.y = 0.35;
    tailGroup.add(tail);
    tailGroup.rotation.x = -Math.PI / 2.6;
    tailGroup.position.set(0, 0.75, -0.45);
    root.add(tailGroup);
    anim.tail = tailGroup;

    // Legs
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.55, 8), grayMat);
      leg.position.y = -0.27;
      legGroup.position.set(x, 0.55, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }
}

window.Character3DFactory = Character3DFactory;
