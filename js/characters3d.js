/**
 * 3D Character Models for 6-Л «Майбутні зірочки»
 * Builds 12 authentic, distinct 3D stylized characters:
 * 🦊 Fox, 🐱 Cat, 🐻 Bear, 🐧 Penguin, 🦄 Unicorn, 🦌 Deer,
 * 🐯 Tiger, 🚀 Astronaut, 🐼 Panda, 🦝 Raccoon, 🦉 Owl, 🐺 Wolf.
 */

class Character3DFactory {
  static create(avatarKey, customColor, hatKey = 'none', outfitKey = 'classic', pantsKey = 'classic') {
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
    let isCustomFullOutfit = false;

    if (key.includes('vika') || key.includes('віка')) {
      this.buildVika(root, animParts);
      isCustomFullOutfit = true;
    } else if (key.includes('🦫') || key.includes('capybara') || key.includes('капібара')) {
      this.buildCapybara(root, animParts);
      isCustomFullOutfit = (outfitKey === 'classic' && pantsKey === 'classic');
    } else if (key.includes('🍪') || key.includes('gingerbread') || key.includes('пряник')) {
      this.buildGingerbread(root, animParts);
      isCustomFullOutfit = (outfitKey === 'classic' && pantsKey === 'classic');
    } else if (key.includes('yeti') || key.includes('єті') || key.includes('☃️')) {
      this.buildYeti(root, animParts);
      isCustomFullOutfit = true;
    } else if (key.includes('🤖') || key.includes('robot') || key.includes('робот')) {
      this.buildRobot(root, animParts);
      isCustomFullOutfit = true;
    } else if (key.includes('nutcracker') || key.includes('лускунчик') || key.includes('💂')) {
      this.buildNutcracker(root, animParts);
      isCustomFullOutfit = true;
    } else if (key.includes('🐉') || key.includes('dragon') || key.includes('дракон')) {
      this.buildDragon(root, animParts);
      isCustomFullOutfit = (outfitKey === 'classic' && pantsKey === 'classic');
    } else if (key.includes('🦊') || key.includes('fox') || key.includes('лис')) {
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
    } else if (key.includes('🧒') || key.includes('👦') || key.includes('kyle') || key.includes('кайл')) {
      this.buildKyle(root, animParts);
    } else {
      // Default to cute Fox
      this.buildFox(root, animParts);
    }

    if (!isCustomFullOutfit) {
      // Add arms according to chosen outfit (if character has standard arms)
      if (animParts.arms.length === 0) {
        this.addArms(root, animParts, customColor, outfitKey);
      }

      // Add chosen outfit (T-shirt, Sweater, Santa suit, Hoodie, Classic)
      this.addOutfit(root, animParts, outfitKey, customColor);

      // Add chosen pants (Jeans, Sweatpants, Shorts, Santa pants, Classic)
      this.addPants(root, animParts, pantsKey, customColor);

      // Add chosen hat / accessory
      if (hatKey && hatKey !== 'none') {
        this.addHat(root, hatKey, customColor);
      }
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

  // Articulated arms matching the chosen outfit (tshirt, sweater, santa, hoodie, classic)
  static addArms(root, anim, customColor, outfitKey = 'classic') {
    const accentColor = customColor || 0x3b82f6;
    const furMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.6 }); // soft cute paw/skin
    const mittenMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
    const outfitMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.65 });
    const santaMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });

    [-0.52, 0.52].forEach((x, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(x, 1.35, 0);

      if (outfitKey === 'tshirt') {
        // Short T-Shirt Sleeve
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.115, 0.22, 12), outfitMat);
        sleeve.position.y = -0.11;
        sleeve.castShadow = true;
        armGroup.add(sleeve);

        // Sleeve cuff trim
        const sleeveCuff = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.02, 8, 14), furMat);
        sleeveCuff.rotation.x = Math.PI / 2;
        sleeveCuff.position.y = -0.22;
        armGroup.add(sleeveCuff);

        // Bare forearm / paw
        const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.26, 10), skinMat);
        forearm.position.y = -0.35;
        armGroup.add(forearm);

        // Cute hand / paw
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 10), skinMat);
        hand.position.y = -0.49;
        armGroup.add(hand);
      } else if (outfitKey === 'sweater') {
        // Warm knitted sweater sleeve
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.52, 12), outfitMat);
        arm.position.y = -0.24;
        arm.castShadow = true;
        armGroup.add(arm);

        // Ribbed patterned wrist cuff
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 8, 14), furMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.47;
        armGroup.add(cuff);

        // Warm cozy glove
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), mittenMat);
        hand.position.y = -0.54;
        armGroup.add(hand);
      } else if (outfitKey === 'santa') {
        // Red Santa suit sleeve
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.52, 12), santaMat);
        arm.position.y = -0.24;
        arm.castShadow = true;
        armGroup.add(arm);

        // Fluffy white fleece cuff
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.045, 8, 14), furMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.46;
        armGroup.add(cuff);

        // Red Santa mitten
        const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), santaMat);
        mitten.position.y = -0.55;
        armGroup.add(mitten);
      } else if (outfitKey === 'hoodie') {
        // Slightly baggy hoodie sleeve
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.115, 0.52, 12), outfitMat);
        arm.position.y = -0.24;
        arm.castShadow = true;
        armGroup.add(arm);

        // Ribbed wrist cuff
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.10, 0.08, 12), outfitMat);
        cuff.position.y = -0.48;
        armGroup.add(cuff);

        // Cute hand / paw
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 10), skinMat);
        hand.position.y = -0.54;
        armGroup.add(hand);
      } else if (outfitKey === 'parka') {
        // Bright orange winter parka sleeve + signature lime-green mittens
        const parkaMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.65 });
        const limeMittenMat = new THREE.MeshStandardMaterial({ color: 0x52c41a, roughness: 0.7 });

        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.50, 12), parkaMat);
        arm.position.y = -0.23;
        arm.castShadow = true;
        armGroup.add(arm);

        const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), limeMittenMat);
        mitten.position.y = -0.53;
        armGroup.add(mitten);

        // Little round thumb on the inner side of the mitten
        const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), limeMittenMat);
        thumb.position.set(idx === 0 ? 0.08 : -0.08, -0.49, 0.08);
        armGroup.add(thumb);
      } else {
        // Classic winter coat sleeve with fluffy trim & red mittens
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.52, 12), outfitMat);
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
      }

      armGroup.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });
  }

  // Backwards compatibility alias for addWinterArms
  static addWinterArms(root, anim, customColor) {
    this.addArms(root, anim, customColor, 'classic');
  }

  // Outfits: T-shirt, Sweater, Santa suit, Hoodie, Classic winter coat
  static addOutfit(root, anim, outfitKey = 'classic', customColor) {
    const accentColor = customColor || 0x3b82f6;
    const whiteFurMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.2 });
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const outfitMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.65 });
    const santaMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });

    if (outfitKey === 'tshirt') {
      // 1. Crewneck Collar Ribbing
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 8, 20), whiteFurMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.48;
      root.add(collar);

      // 2. T-shirt Torso Wrap Overlay
      const shirtBody = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.62, 16), outfitMat);
      shirtBody.position.y = 1.1;
      root.add(shirtBody);

      // 3. Shiny Star Badge / Emblem on Chest
      const starMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 });
      const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), starMat);
      badge.position.set(0, 1.18, 0.52);
      root.add(badge);

      // 4. Clean T-shirt Bottom Hem
      const shirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.505, 0.03, 8, 20), outfitMat);
      shirtHem.rotation.x = Math.PI / 2;
      shirtHem.position.y = 0.79;
      root.add(shirtHem);

    } else if (outfitKey === 'sweater') {
      // 1. Knitted Sweater Collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.055, 8, 20), whiteFurMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.48;
      root.add(collar);

      // 2. Knitted Sweater Body
      const sweaterBody = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.51, 0.68, 16), outfitMat);
      sweaterBody.position.y = 1.12;
      root.add(sweaterBody);

      // 3. Festive Holiday Chevron / Snowflake Band Across Chest
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.525, 0.525, 0.16, 16), whiteFurMat);
      band.position.y = 1.2;
      root.add(band);

      // Small holiday diamonds on the band
      [-0.22, 0, 0.22].forEach(x => {
        const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), santaMat);
        dia.position.set(x, 1.2, 0.53);
        root.add(dia);
      });

      // 4. Ribbed Sweater Waistband Hem
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.045, 8, 20), whiteFurMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.78;
      root.add(hem);

    } else if (outfitKey === 'santa') {
      // 1. Red Santa Jacket Torso Wrap
      const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.76, 16), santaMat);
      jacket.position.y = 1.08;
      root.add(jacket);

      // 2. Fluffy White Fleece Lapel Down Center Front
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.76, 0.08), whiteFurMat);
      lapel.position.set(0, 1.08, 0.52);
      root.add(lapel);

      // 3. Fluffy White Fleece Collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.07, 8, 20), whiteFurMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.48;
      root.add(collar);

      // 4. Classic Broad Black Belt with Shiny Gold Buckle
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.065, 8, 20), beltMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.86;
      root.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.09), goldMat);
      buckle.position.set(0, 0.86, 0.55);
      root.add(buckle);

      // 5. Fluffy White Fur Bottom Hem
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.075, 8, 20), whiteFurMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.70;
      root.add(hem);

    } else if (outfitKey === 'hoodie') {
      // 1. Cozy Oversized Hoodie Body
      const hoodieBody = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.52, 0.70, 16), outfitMat);
      hoodieBody.position.y = 1.12;
      root.add(hoodieBody);

      // 2. Kangaroo Pouch Pocket on Front Tummy
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.12), outfitMat);
      pocket.position.set(0, 0.95, 0.48);
      root.add(pocket);

      const pocketEdge = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 12, Math.PI), whiteFurMat);
      pocketEdge.position.set(0, 1.06, 0.54);
      root.add(pocketEdge);

      // 3. Draped Hood Resting on the Back / Shoulders
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10, 0, Math.PI * 2, 0, Math.PI / 1.7), outfitMat);
      hood.rotation.x = Math.PI * 0.7;
      hood.position.set(0, 1.42, -0.22);
      root.add(hood);

      // 4. White Drawstrings Hanging Down Chest
      [-0.09, 0.09].forEach(x => {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), whiteFurMat);
        cord.position.set(x, 1.34, 0.52);
        root.add(cord);

        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), goldMat);
        tip.position.set(x, 1.22, 0.52);
        root.add(tip);
      });

      // 5. Elastic Ribbed Waistband Hem
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.045, 8, 20), outfitMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.77;
      root.add(hem);

    } else if (outfitKey === 'parka') {
      // Iconic Orange Winter Parka with Dark Green Collar, Zipper & Square V-Flap Pockets
      const parkaMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.65 });
      const collarGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
      const blackLineMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });

      // 1. Orange Parka Body
      const parkaBody = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.54, 0.74, 16), parkaMat);
      parkaBody.position.y = 1.07;
      parkaBody.castShadow = true;
      root.add(parkaBody);

      // 2. Dark Green Collar Around Neck
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 8, 20), collarGreenMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.46;
      root.add(collar);

      // 3. Center Black Zipper Line
      const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.72, 0.04), blackLineMat);
      zipper.position.set(0, 1.07, 0.52);
      root.add(zipper);

      // 4. Two Square Chest Pockets with Black Outline & V-Flap
      [-0.21, 0.21].forEach(px => {
        const pocketBg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.03), blackLineMat);
        pocketBg.position.set(px, 1.08, 0.505);
        root.add(pocketBg);

        const pocketFill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.035), parkaMat);
        pocketFill.position.set(px, 1.08, 0.51);
        root.add(pocketFill);

        // V-shaped pocket flap
        [-1, 1].forEach(side => {
          const flap = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.024, 0.042), blackLineMat);
          flap.position.set(px + side * 0.042, 1.13, 0.518);
          flap.rotation.z = side * 0.72;
          root.add(flap);
        });
      });

    } else {
      // Classic Winter Coat
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.055, 8, 20), beltMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.82;
      root.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.08), goldMat);
      buckle.position.set(0, 0.82, 0.51);
      root.add(buckle);

      // Golden winter coat buttons down chest
      [1.02, 1.24].forEach(by => {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), goldMat);
        btn.position.set(0, by, 0.5);
        root.add(btn);
      });

      // Fluffy winter hem trim at bottom of coat
      const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.065, 8, 20), whiteFurMat);
      hemTrim.rotation.x = Math.PI / 2;
      hemTrim.position.y = 0.58;
      root.add(hemTrim);
    }
  }

  // Pants: Jeans, Sweatpants, Shorts, Santa pants, Classic winter boots & paws
  static addPants(root, anim, pantsKey = 'classic', customColor) {
    const whiteFurMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.2 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
    const denimMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.75 });
    const denimCuffMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.85 });
    const sweatMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: customColor || 0x0284c7, roughness: 0.7 });
    const santaMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
    const sneakerWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    const sneakerColorMat = new THREE.MeshStandardMaterial({ color: customColor || 0xef4444, roughness: 0.4 });

    if (anim.legs && anim.legs.length > 0) {
      anim.legs.forEach((legGroup, idx) => {
        if (pantsKey === 'jeans') {
          // Denim Pant Leg Covering Upper & Mid Leg
          const jeanLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.44, 10), denimMat);
          jeanLeg.position.y = -0.20;
          jeanLeg.castShadow = true;
          legGroup.add(jeanLeg);

          // Rolled-up Jean Cuff
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.03, 8, 12), denimCuffMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.y = -0.38;
          legGroup.add(cuff);

          // Stylish Brown Boots
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), bootMat);
          boot.position.set(0, -0.48, 0.06);
          boot.castShadow = true;
          legGroup.add(boot);

        } else if (pantsKey === 'sweatpants') {
          // Athletic Jogger Pant Leg
          const sweatLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.15, 0.44, 10), sweatMat);
          sweatLeg.position.y = -0.20;
          sweatLeg.castShadow = true;
          legGroup.add(sweatLeg);

          // White Racing Stripe down the side of leg
          const sideX = idx === 0 ? -0.17 : 0.17;
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.06), sneakerWhiteMat);
          stripe.position.set(sideX, -0.20, 0);
          legGroup.add(stripe);

          // Ribbed Ankle Cuff
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.06, 10), sweatMat);
          cuff.position.y = -0.38;
          legGroup.add(cuff);

          // Sporty Running Sneaker (Sole + Upper)
          const sole = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.06, 0.35), sneakerWhiteMat);
          sole.position.set(0, -0.50, 0.07);
          legGroup.add(sole);

          const upper = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.11, 0.31), sneakerColorMat);
          upper.position.set(0, -0.44, 0.05);
          legGroup.add(upper);

        } else if (pantsKey === 'shorts') {
          // Short Sporty Shorts Leg (top half only)
          const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 10), shortsMat);
          shortLeg.position.y = -0.11;
          shortLeg.castShadow = true;
          legGroup.add(shortLeg);

          // White Hem Stripe on Bottom of Shorts
          const hem = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 8, 12), sneakerWhiteMat);
          hem.rotation.x = Math.PI / 2;
          hem.position.y = -0.21;
          legGroup.add(hem);

          // White Ankle Sock
          const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10), sneakerWhiteMat);
          sock.position.y = -0.40;
          legGroup.add(sock);

          // Low-top Casual Sneaker
          const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.32), sneakerColorMat);
          shoe.position.set(0, -0.48, 0.06);
          shoe.castShadow = true;
          legGroup.add(shoe);

        } else if (pantsKey === 'santa_pants') {
          // Bright Festive Red Santa Pant Leg
          const redLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.165, 0.42, 10), santaMat);
          redLeg.position.y = -0.19;
          redLeg.castShadow = true;
          legGroup.add(redLeg);

          // Fluffy White Fur Cuff
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 12), whiteFurMat);
          cuff.rotation.x = Math.PI / 2;
          cuff.position.y = -0.36;
          legGroup.add(cuff);

          // Glossy Black Santa Boot
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), darkMat);
          boot.position.set(0, -0.48, 0.06);
          boot.castShadow = true;
          legGroup.add(boot);

          // Shiny Gold Buckle on Boot
          const bootBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.05), goldMat);
          bootBuckle.position.set(0, -0.45, 0.22);
          legGroup.add(bootBuckle);

        } else if (pantsKey === 'teal_pants') {
          // Dark Teal / Forest Slate Winter Pants + Black Shoes
          const tealMat = new THREE.MeshStandardMaterial({ color: 0x2f5353, roughness: 0.75 });
          const pantLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.175, 0.44, 10), tealMat);
          pantLeg.position.y = -0.20;
          pantLeg.castShadow = true;
          legGroup.add(pantLeg);

          const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), darkMat);
          shoe.position.set(0, -0.48, 0.06);
          shoe.castShadow = true;
          legGroup.add(shoe);

        } else {
          // Classic Winter Boots with Fur Trim
          const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), bootMat);
          boot.position.set(0, -0.48, 0.06);
          boot.castShadow = true;
          legGroup.add(boot);

          const furTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12), whiteFurMat);
          furTrim.position.set(0, -0.38, 0);
          legGroup.add(furTrim);
        }
      });
    }

    // Waistband / Hip accent for Pants
    if (pantsKey === 'jeans') {
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.045, 8, 20), bootMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.68;
      root.add(belt);
    } else if (pantsKey === 'sweatpants') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.045, 8, 20), sweatMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.68;
      root.add(band);
    } else if (pantsKey === 'shorts') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.04, 8, 20), shortsMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.68;
      root.add(band);
    } else if (pantsKey === 'teal_pants') {
      const tealBandMat = new THREE.MeshStandardMaterial({ color: 0x2f5353, roughness: 0.75 });
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.05, 8, 20), tealBandMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.68;
      root.add(band);
    }
  }

  // Backwards compatibility alias for addWinterDetails
  static addWinterDetails(root, anim, customColor) {
    this.addOutfit(root, anim, 'classic', customColor);
    this.addPants(root, anim, 'classic', customColor);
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
    } else if (hatKey === 'ushanka') {
      // Bright Lime-Green Ushanka with Dark Green Front Flap & Side Earflaps (Kyle style)
      const limeHatMat = new THREE.MeshStandardMaterial({ color: 0x52c41a, roughness: 0.78 });
      const darkFlapMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

      // Rounded boxy top crown
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.42, 0.84), limeHatMat);
      crown.position.set(0, 2.28, -0.02);
      crown.castShadow = true;
      root.add(crown);

      // Soft rounded dome inside to blend smoothly
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), limeHatMat);
      dome.position.set(0, 2.18, -0.02);
      root.add(dome);

      // Dark green front visor / forehead flap
      const frontFlap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.28, 0.14), darkFlapMat);
      frontFlap.position.set(0, 2.16, 0.39);
      root.add(frontFlap);

      // Two drooping bright lime-green earflaps on left & right
      [-0.51, 0.51].forEach(x => {
        const earflap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), limeHatMat);
        earflap.position.set(x, 1.92, 0.02);
        earflap.scale.set(0.55, 1.65, 0.85);
        earflap.rotation.z = x > 0 ? 0.24 : -0.24;
        earflap.castShadow = true;
        root.add(earflap);
      });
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

  // 13. 🧒 KYLE / WINTER KID (Зимовий герой як на фото)
  static buildKyle(root, anim) {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdd5b1, roughness: 0.65 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.65 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x2f5353, roughness: 0.75 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 });

    // Torso base
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.50, 0.78, 16), orangeMat);
    body.position.y = 1.04;
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Signature round peach head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.50, 16, 16), skinMat);
    head.position.set(0, 1.82, 0);
    head.scale.set(1.06, 0.96, 1.0);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    // Signature large touching white oval eyes + crisp dot pupils
    [-0.145, 0.145].forEach((x, idx) => {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 14), whiteMat);
      eyeWhite.position.set(x, 1.86, 0.42);
      eyeWhite.scale.set(0.92, 1.18, 0.55);
      eyeWhite.rotation.z = idx === 0 ? -0.1 : 0.1;
      root.add(eyeWhite);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), blackMat);
      pupil.position.set(x * 0.72, 1.86, 0.515);
      root.add(pupil);
    });

    // Minimal curved mouth expression
    const mouth = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.016, 6, 14, Math.PI * 0.7),
      blackMat
    );
    mouth.position.set(0, 1.54, 0.465);
    mouth.rotation.z = Math.PI * 0.15;
    root.add(mouth);

    // Legs (dark teal base for walking animation)
    [-0.24, 0.24].forEach(x => {
      const legGroup = new THREE.Group();
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.52, 10), tealMat);
      leg.position.y = -0.26;
      legGroup.position.set(x, 0.52, 0);
      legGroup.add(leg);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 14. 💖 VIKA HOVORUN (Точно по фото: довге пряме каштанове волосся з проділом, кремово-жовтий світшот із двома сріблястими сердечками-замочками, жовтий браслет, кавові джогери зі шнурком)
  static buildVika(root, anim) {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7cbb2, roughness: 0.62 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x4b3428, roughness: 0.52 });
    const hairPartMat = new THREE.MeshStandardMaterial({ color: 0x8b6a58, roughness: 0.65 });
    const creamShirtMat = new THREE.MeshStandardMaterial({ color: 0xf3e4a8, roughness: 0.72 });
    const braceletMat = new THREE.MeshStandardMaterial({ color: 0xf7e798, roughness: 0.35 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x765d54, roughness: 0.78 });
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xeadfcd, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf5f1e8, roughness: 0.4 });
    const brownEyeMat = new THREE.MeshStandardMaterial({ color: 0x2c1810, roughness: 0.15 });
    const browMat = new THREE.MeshStandardMaterial({ color: 0x3b261c, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const blushMat = new THREE.MeshStandardMaterial({ color: 0xf9a8b8, transparent: true, opacity: 0.48, roughness: 0.8 });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0xc97b7b, roughness: 0.45 });

    // 1. Cream sweatshirt torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.76, 18), creamShirtMat);
    torso.position.y = 1.08;
    torso.castShadow = true;
    root.add(torso);
    anim.body = torso;

    // Ribbed crew neckline & hem
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 18), creamShirtMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.46;
    root.add(collar);

    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 8, 20), creamShirtMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.71;
    root.add(hem);

    // Print on chest matching the photo: Two interlocking silver padlock hearts + fine caption underneath
    const printCanvas = document.createElement('canvas');
    printCanvas.width = 256;
    printCanvas.height = 192;
    const pctx = printCanvas.getContext('2d');
    pctx.clearRect(0, 0, 256, 192);

    const drawPadlockHeart = (cx, cy, tiltRad) => {
      pctx.save();
      pctx.translate(cx, cy);
      pctx.rotate(tiltRad);
      // Shackle loop at top
      pctx.strokeStyle = '#374151';
      pctx.lineWidth = 7;
      pctx.beginPath();
      pctx.arc(0, -24, 15, Math.PI, 0);
      pctx.stroke();

      // Metallic silver gradient heart body
      const grad = pctx.createLinearGradient(-28, -22, 28, 30);
      grad.addColorStop(0, '#f3f4f6');
      grad.addColorStop(0.5, '#9ca3af');
      grad.addColorStop(1, '#374151');
      pctx.fillStyle = grad;
      pctx.strokeStyle = '#1f2937';
      pctx.lineWidth = 3;
      pctx.beginPath();
      pctx.moveTo(0, 26);
      pctx.bezierCurveTo(-36, 4, -36, -24, -14, -24);
      pctx.bezierCurveTo(-4, -24, 0, -14, 0, -14);
      pctx.bezierCurveTo(0, -14, 4, -24, 14, -24);
      pctx.bezierCurveTo(36, -24, 36, 4, 0, 26);
      pctx.fill();
      pctx.stroke();

      // Gloss highlight
      pctx.fillStyle = 'rgba(255,255,255,0.65)';
      pctx.beginPath();
      pctx.ellipse(-12, -10, 5, 9, -0.4, 0, Math.PI * 2);
      pctx.fill();
      pctx.restore();
    };
    drawPadlockHeart(102, 86, -0.18);
    drawPadlockHeart(154, 92, 0.16);
    pctx.fillStyle = '#4b5563';
    pctx.fillRect(88, 134, 80, 3);
    pctx.fillRect(98, 142, 60, 2);

    const printTex = new THREE.CanvasTexture(printCanvas);
    const chestPrint = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.35),
      new THREE.MeshBasicMaterial({ map: printTex, transparent: true })
    );
    chestPrint.position.set(0, 1.12, 0.445);
    root.add(chestPrint);

    // 2. Neck & Oval Face
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.22, 12), skinMat);
    neck.position.y = 1.54;
    root.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), skinMat);
    head.position.set(0, 1.92, 0.02);
    head.scale.set(0.96, 1.06, 0.94);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    // Warm dark-brown eyes with soft eyebrows & gentle smile
    [-0.145, 0.145].forEach((x, idx) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), whiteMat);
      sclera.position.set(x, 1.93, 0.365);
      sclera.scale.set(1.1, 0.92, 0.5);
      root.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), brownEyeMat);
      iris.position.set(x, 1.93, 0.388);
      root.add(iris);

      const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), whiteMat);
      sparkle.position.set(x + 0.015, 1.945, 0.425);
      root.add(sparkle);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.03), browMat);
      brow.position.set(x, 2.04, 0.375);
      brow.rotation.z = idx === 0 ? 0.08 : -0.08;
      root.add(brow);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), blushMat);
      cheek.position.set(x * 1.45, 1.83, 0.34);
      cheek.scale.set(1.1, 0.7, 0.4);
      root.add(cheek);
    });

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), skinMat);
    nose.position.set(0, 1.86, 0.42);
    nose.scale.set(0.9, 1.1, 1.0);
    root.add(nose);

    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 8, 14, Math.PI * 0.82), lipMat);
    smile.rotation.x = Math.PI;
    smile.rotation.z = -0.09;
    smile.position.set(0, 1.77, 0.39);
    root.add(smile);

    // 3. Long Straight Chestnut Hair with Center Part (leaving face open, falling straight past shoulders)
    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.445, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairCrown.position.set(0, 1.96, -0.01);
    hairCrown.rotation.x = -0.18;
    root.add(hairCrown);

    // Subtle center hair part
    const partLine = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.28), hairPartMat);
    partLine.position.set(0, 2.38, 0.05);
    root.add(partLine);

    // Left & right long straight front locks framing face
    [-0.35, 0.35].forEach((hx, idx) => {
      const sideLock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.08, 0.24), hairMat);
      sideLock.position.set(hx, 1.72, 0.03);
      sideLock.rotation.z = idx === 0 ? 0.06 : -0.06;
      sideLock.castShadow = true;
      root.add(sideLock);
    });

    // Long straight back hair curtain falling down shoulders
    const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.24, 0.26), hairMat);
    backHair.position.set(0, 1.62, -0.26);
    backHair.castShadow = true;
    root.add(backHair);

    // 4. Cream Long Sleeves + Hands + Yellow Left Wrist Bracelet (as in photo)
    [-0.48, 0.48].forEach((ax, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(ax, 1.38, 0);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.52, 12), creamShirtMat);
      sleeve.position.y = -0.25;
      sleeve.castShadow = true;
      armGroup.add(sleeve);

      // Left arm (idx === 1) wears the yellow bracelet from the photo
      if (idx === 1) {
        const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.022, 8, 16), braceletMat);
        bracelet.rotation.x = Math.PI / 2;
        bracelet.position.y = -0.49;
        armGroup.add(bracelet);
      }

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), skinMat);
      hand.position.y = -0.56;
      armGroup.add(hand);

      armGroup.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });

    // 5. Taupe-Brown Sweatpants with Drawstring + Cream Sneakers
    const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.44, 0.16, 16), pantsMat);
    waistBand.position.y = 0.65;
    root.add(waistBand);

    [-0.04, 0.04].forEach(cx => {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 6), cordMat);
      cord.position.set(cx, 0.58, 0.44);
      cord.rotation.z = cx < 0 ? 0.12 : -0.12;
      root.add(cord);
    });

    [-0.21, 0.21].forEach(lx => {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.58, 0);

      const pantLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.48, 12), pantsMat);
      pantLeg.position.y = -0.24;
      pantLeg.castShadow = true;
      legGroup.add(pantLeg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.34), shoeMat);
      shoe.position.set(0, -0.51, 0.05);
      shoe.castShadow = true;
      legGroup.add(shoe);

      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 15. 🦫 WINTER CAPYBARA WITH YUZU MANDARIN ON HEAD
  static buildCapybara(root, anim) {
    const furMat = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.85 });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.9 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
    const yuzuMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.15, roughness: 0.45 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });

    // Chunky cozy body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 14), furMat);
    body.position.y = 1.05;
    body.scale.set(0.95, 1.05, 1.15);
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Cozy knitted red scarf
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.12, 8, 18), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.52;
    root.add(scarf);

    // Classic blocky-cute Capybara head & big snout
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.92, 0.12);

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.88), furMat);
    headBox.castShadow = true;
    headGroup.add(headBox);

    const nosePad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.12), darkFurMat);
    nosePad.position.set(0, 0.04, 0.45);
    headGroup.add(nosePad);

    // Chill half-closed eyes
    [-0.24, 0.24].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), eyeMat);
      eye.position.set(ex, 0.12, 0.43);
      headGroup.add(eye);
    });

    // Small rounded ears
    [-0.34, 0.34].forEach(ex => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), darkFurMat);
      ear.position.set(ex, 0.34, -0.18);
      ear.scale.set(0.7, 1.0, 0.6);
      headGroup.add(ear);
    });

    // Iconic Japanese winter Yuzu Mandarin balanced on head!
    const yuzu = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14), yuzuMat);
    yuzu.position.set(0, 0.48, 0.04);
    yuzu.scale.set(1.1, 0.88, 1.1);
    headGroup.add(yuzu);

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.08), leafMat);
    leaf.position.set(0.08, 0.67, 0.04);
    leaf.rotation.z = 0.4;
    headGroup.add(leaf);

    root.add(headGroup);
    anim.head = headGroup;

    this.addArms(root, anim, 0xa47148, 'sweater');
    this.addPants(root, anim, 'classic', 0x5c3d28);
  }

  // 16. 🍪 GINGERBREAD ADVENTURER WITH ICING & CANDY BUTTONS
  static buildGingerbread(root, anim) {
    const cookieMat = new THREE.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.78 });
    const icingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe2e8f0, emissiveIntensity: 0.15, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });
    const mintMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.78, 14), cookieMat);
    body.position.y = 1.05;
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Icing bow tie & wavy chest trim
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 16), icingMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.46;
    root.add(collar);

    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), redMat);
    bow.position.set(0, 1.4, 0.48);
    root.add(bow);

    // Candy buttons down belly
    [
      { y: 1.2, mat: mintMat },
      { y: 1.0, mat: redMat },
      { y: 0.8, mat: goldMat }
    ].forEach(b => {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), b.mat);
      btn.position.set(0, b.y, 0.48);
      btn.scale.set(1, 1, 0.5);
      root.add(btn);
    });

    // Round cookie head with frosting wave on top
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 16), cookieMat);
    head.position.set(0, 1.88, 0);
    head.scale.set(1.05, 0.96, 0.85);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    const headIcing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 8, 18), icingMat);
    headIcing.rotation.x = Math.PI / 2;
    headIcing.position.set(0, 2.24, 0);
    root.add(headIcing);

    this.addCuteEyes(root, 1.9, 0.37, 0.18);

    // Gingerbread arms with icing cuffs
    [-0.5, 0.5].forEach((ax, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(ax, 1.35, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.52, 10), cookieMat);
      arm.position.y = -0.25;
      armGroup.add(arm);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.035, 8, 12), icingMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.45;
      armGroup.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), cookieMat);
      hand.position.y = -0.54;
      armGroup.add(hand);
      armGroup.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });

    [-0.22, 0.22].forEach(lx => {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.62, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.54, 10), cookieMat);
      leg.position.y = -0.27;
      legGroup.add(leg);
      const legIcing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 12), icingMat);
      legIcing.rotation.x = Math.PI / 2;
      legIcing.position.y = -0.44;
      legGroup.add(legIcing);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 17. ❄️ COZY BLUE-WHITE YETI WITH FAIRY LIGHTS
  static buildYeti(root, anim) {
    const furMat = new THREE.MeshStandardMaterial({ color: 0xe0f7fa, roughness: 0.88 });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.7 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.4 });
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 1.4 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 16), furMat);
    body.position.y = 1.15;
    body.scale.set(1.05, 1.18, 0.98);
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Colorful fairy lights wrapped across Yeti's belly!
    const bulbCols = [0xef4444, 0xfacc15, 0x22d3ee, 0xe879f9, 0x4ade80];
    for (let i = 0; i < 6; i++) {
      const a = -0.9 + (i / 5) * 1.8;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshStandardMaterial({ color: bulbCols[i % bulbCols.length], emissive: bulbCols[i % bulbCols.length], emissiveIntensity: 1.8 })
      );
      bulb.position.set(Math.sin(a) * 0.65, 1.35 - i * 0.1, Math.cos(a) * 0.63);
      root.add(bulb);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.54, 16, 16), furMat);
    head.position.set(0, 1.98, 0);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    // Cute icy-blue face patch + tiny star stuck on head!
    const facePlate = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 14), faceMat);
    facePlate.position.set(0, 1.96, 0.24);
    facePlate.scale.set(1.0, 0.88, 0.72);
    root.add(facePlate);

    this.addCuteEyes(root, 2.02, 0.48, 0.18);

    // Tiny golden horns & star on forehead
    [-0.28, 0.28].forEach((hx, idx) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 10), hornMat);
      horn.position.set(hx, 2.48, 0);
      horn.rotation.z = idx === 0 ? 0.35 : -0.35;
      root.add(horn);
    });
    const tinyStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), starMat);
    tinyStar.position.set(0, 2.55, 0.12);
    root.add(tinyStar);

    // Big furry arms & feet
    [-0.64, 0.64].forEach((ax, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(ax, 1.48, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.6, 10), furMat);
      arm.position.y = -0.28;
      armGroup.add(arm);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), faceMat);
      paw.position.y = -0.58;
      armGroup.add(paw);
      armGroup.rotation.z = idx === 0 ? 0.3 : -0.3;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });

    [-0.26, 0.26].forEach(lx => {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.56, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.48, 10), furMat);
      leg.position.y = -0.24;
      legGroup.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), faceMat);
      foot.position.set(0, -0.46, 0.08);
      foot.scale.set(1, 0.6, 1.3);
      legGroup.add(foot);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 18. 🤖 HOLIDAY CYBER ROBOT PIXEL WITH LED FACE & ORNAMENT ANTENNA
  static buildRobot(root, anim) {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.28 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.5, roughness: 0.3 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 });
    const ledCyanMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 2.2 });
    const ledPinkMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.9 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.58), metalMat);
    body.position.y = 1.06;
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Glowing heart core on chest
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), ledPinkMat);
    core.position.set(0, 1.1, 0.32);
    root.add(core);

    // Square rounded-look LED head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.64, 0.68), metalMat);
    head.position.set(0, 1.88, 0);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.08), screenMat);
    visor.position.set(0, 1.88, 0.34);
    root.add(visor);

    // Happy glowing LED eyes ^_^
    [-0.16, 0.16].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 12, Math.PI), ledCyanMat);
      eye.position.set(ex, 1.9, 0.38);
      root.add(eye);
    });

    // Ornament-bulb antenna on top
    const antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 8), accentMat);
    antStem.position.set(0, 2.34, 0);
    root.add(antStem);
    const antBulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), ledPinkMat);
    antBulb.position.set(0, 2.54, 0);
    root.add(antBulb);

    // Articulated robot arms & boots
    [-0.52, 0.52].forEach((ax, idx) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(ax, 1.35, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.5, 10), accentMat);
      arm.position.y = -0.24;
      armGroup.add(arm);
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), metalMat);
      claw.position.y = -0.52;
      armGroup.add(claw);
      armGroup.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(armGroup);
      anim.arms.push(armGroup);
    });

    [-0.22, 0.22].forEach(lx => {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.65, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.48, 10), metalMat);
      leg.position.y = -0.24;
      legGroup.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), accentMat);
      boot.position.set(0, -0.5, 0.05);
      legGroup.add(boot);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 19. 💂 NUTCRACKER GUARD IN RED & GOLD UNIFORM
  static buildNutcracker(root, anim) {
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.25, metalness: 0.8, roughness: 0.2 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdd5b1, roughness: 0.6 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
    const bluePantsMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.8, 14), redMat);
    body.position.y = 1.06;
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    // Gold shoulder epaulets & chest straps
    [-0.44, 0.44].forEach(ex => {
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), goldMat);
      ep.position.set(ex, 1.44, 0);
      ep.scale.set(1.2, 0.6, 1.0);
      root.add(ep);
    });
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.06, 8, 18), darkMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.85;
    root.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.08), goldMat);
    buckle.position.set(0, 0.85, 0.49);
    root.add(buckle);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.58, 16), skinMat);
    head.position.set(0, 1.78, 0);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    this.addCuteEyes(root, 1.84, 0.36, 0.15);

    // Classic fluffy white mustache
    [-0.12, 0.12].forEach((mx, idx) => {
      const must = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 8), whiteMat);
      must.position.set(mx, 1.71, 0.4);
      must.rotation.z = idx === 0 ? 1.2 : -1.2;
      root.add(must);
    });

    // Tall black & gold shako hat
    const shako = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.62, 16), darkMat);
    shako.position.set(0, 2.34, 0);
    root.add(shako);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    gem.position.set(0, 2.38, 0.41);
    root.add(gem);

    this.addArms(root, anim, 0xdc2626, 'classic');
    [-0.22, 0.22].forEach(lx => {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, 0.65, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.46, 10), bluePantsMat);
      leg.position.y = -0.23;
      legGroup.add(leg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.34), darkMat);
      boot.position.set(0, -0.5, 0.05);
      legGroup.add(boot);
      root.add(legGroup);
      anim.legs.push(legGroup);
    });
  }

  // 20. 🐉 WINTER EMERALD-FROST DRAGON WITH GOLDEN WINGS & HORNS
  static buildDragon(root, anim) {
    const scaleMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xa7f3d0, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.3 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 16), scaleMat);
    body.position.y = 1.06;
    body.scale.set(0.95, 1.15, 1.0);
    body.castShadow = true;
    root.add(body);
    anim.body = body;

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 14), bellyMat);
    belly.position.set(0, 1.04, 0.22);
    root.add(belly);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 16), scaleMat);
    head.position.set(0, 1.88, 0.04);
    head.castShadow = true;
    root.add(head);
    anim.head = head;

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.34), bellyMat);
    snout.position.set(0, 1.78, 0.44);
    root.add(snout);

    this.addCuteEyes(root, 1.94, 0.42, 0.2);

    // Golden dragon horns
    [-0.24, 0.24].forEach((hx, idx) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 8), goldMat);
      horn.position.set(hx, 2.38, -0.06);
      horn.rotation.z = idx === 0 ? 0.32 : -0.32;
      horn.rotation.x = -0.2;
      root.add(horn);
    });

    // Cute golden dragon wings on back
    [-0.4, 0.4].forEach((wx, idx) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.5, 0.06), goldMat);
      wing.position.set(wx, 1.32, -0.45);
      wing.rotation.y = idx === 0 ? 0.45 : -0.45;
      wing.rotation.z = idx === 0 ? 0.25 : -0.25;
      root.add(wing);
    });

    // Tail with spikes
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.8, -0.45);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 8), scaleMat);
    tail.rotation.x = -Math.PI / 2.3;
    tail.position.z = -0.38;
    tailGroup.add(tail);
    root.add(tailGroup);
    anim.tail = tailGroup;

    this.addArms(root, anim, 0x10b981, 'tshirt');
    this.addPants(root, anim, 'classic', 0x059669);
  }
}

window.Character3DFactory = Character3DFactory;
