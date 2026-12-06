/**
 * Multiplayer & Real-Time Presence for 6-Л «Майбутні зірочки»
 * Syncs real-time student positions, avatars, moving names in 3D and task announcements.
 * Includes intelligent offline/peer fallback so the world is always active!
 */

class ClassMultiplayer {
  constructor(scene3D, studentProfile) {
    this.scene3D = scene3D;
    this.profile = studentProfile;
    this.ws = null;
    this.isConnected = false;
    this.myId = null;
    this.remotePlayers = new Map(); // id -> { name, avatar, color, x, z, targetX, targetZ, mesh }
    this.simulationActive = false;
    this.simulatedTimer = null;
    this.reconnectTimer = null;

    this.onRosterChange = null;
    this.onTaskCelebrate = null;
    this.onToast = null;
    this.onPlayerInteract = null;
    this.onProfileAwarded = null;
    this.onProfileUpdated = null;
    this.onPlayerRide = null;
    this.activeSnowballs = [];
    this.activeSparks = [];
    this._tmpVec = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();

    this.init();
  }

  init() {
    this.connectWebSocket();
  }

  updateProfile(profile) {
    this.profile = { ...profile };

    // Always rebuild local 3D avatar so avatar, hat, outfit, pants or color changes take effect immediately
    if (this.localPlayerMesh) {
      const curX = this.localPlayerMesh.position.x;
      const curZ = this.localPlayerMesh.position.z;
      this.setupLocalPlayer(curX, curZ);
    }

    if (this.isConnected && this.ws) {
      this.send({
        type: 'join',
        name: this.profile.name,
        avatar: this.profile.avatar,
        color: this.profile.color,
        hat: this.profile.hat || 'santa',
        outfit: this.profile.outfit || 'classic',
        pants: this.profile.pants || 'classic',
        completedCount: this.profile.completedDays.length
      });
    }
  }

  connectWebSocket() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    // Determine ws URL
    const isHttps = window.location.protocol === 'https:';
    const wsProto = isHttps ? 'wss:' : 'ws:';
    const host = window.location.host;

    if (!host) {
      // Local file:// protocol - start simulated classmates
      this.startSimulation();
      return;
    }

    const wsUrl = `${wsProto}//${host}/ws`;

    try {
      this.ws = new WebSocket(wsUrl);

      const connTimeout = setTimeout(() => {
        if (!this.isConnected) {
          console.log('WS connection timeout, enabling simulated classmates...');
          this.startSimulation();
        }
      }, 2500);

      this.ws.onopen = () => {
        clearTimeout(connTimeout);
        this.isConnected = true;
        this.stopSimulation();
        console.log('Connected to 6-Л Real-time Village Server!');

        // Join room with student profile (including full costume)
        this.send({
          type: 'join',
          name: this.profile.name,
          avatar: this.profile.avatar,
          color: this.profile.color || '#3b82f6',
          hat: this.profile.hat || 'santa',
          outfit: this.profile.outfit || 'classic',
          pants: this.profile.pants || 'classic',
          completedCount: (this.profile.completedDays || []).length
        });
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleServerMessage(msg);
        } catch (e) {
          console.error('Error parsing WS message:', e);
        }
      };

      this.ws.onclose = () => {
        clearTimeout(connTimeout);
        this.isConnected = false;
        this.ws = null;
        if (!this.simulationActive) {
          this.startSimulation();
        }
        // Schedule single reconnect in 5 seconds
        if (!this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connectWebSocket();
          }, 5000);
        }
      };

      this.ws.onerror = () => {
        this.isConnected = false;
      };
    } catch (err) {
      this.startSimulation();
    }
  }

  send(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  sendMove(x, z) {
    if (this.isConnected) {
      this.send({ type: 'move', x, z });
    }
    // Also move local avatar
    if (this.localPlayerMesh) {
      this.localPlayerMesh.userData.targetX = x;
      this.localPlayerMesh.userData.targetZ = z;
    }
  }

  sendTaskComplete(day, xp) {
    if (this.isConnected) {
      this.send({ type: 'complete_task', day, xp });
    }
  }

  handleServerMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        this.myId = msg.yourId;
        if (msg.serverKyivTime && this.onServerTime) {
          this.onServerTime(msg.serverKyivTime);
        }
        if (Array.isArray(msg.tasks) && msg.tasks.length > 0 && this.onTasksUpdated) {
          this.onTasksUpdated(msg.tasks, true);
        }
        // Clear any stale remote players before loading authoritative list
        this.clearAllRemotePlayers();
        if (msg.players) {
          msg.players.forEach(p => {
            if (p.id !== this.myId) {
              this.addOrUpdateRemotePlayer(p);
            }
          });
          this.notifyRoster();
        }
        break;

      case 'player_joined':
        if (msg.player && msg.player.id !== this.myId) {
          const alreadyExisted = this.hasPlayerByName(msg.player.name);
          this.addOrUpdateRemotePlayer(msg.player);
          this.notifyRoster();
          if (!alreadyExisted && this.onToast) {
            this.onToast(`🎉 ${msg.player.name} (${msg.player.avatar}) приєднався(-лась) до містечка!`);
          }
        }
        break;

      case 'player_updated':
        if (msg.player && msg.player.id !== this.myId) {
          this.addOrUpdateRemotePlayer(msg.player);
          this.notifyRoster();
        }
        break;

      case 'player_moved':
        if (msg.id !== this.myId) {
          const p = this.remotePlayers.get(msg.id);
          if (p) {
            p.targetX = msg.x;
            p.targetZ = msg.z;
          }
        }
        break;

      case 'player_left':
        this.removeRemotePlayer(msg.id);
        this.notifyRoster();
        break;

      case 'roster':
        // Reconcile 3D meshes with authoritative server roster (removes any ghost/stale clones)
        if (Array.isArray(msg.players)) {
          this.syncRemotePlayersWithRoster(msg.players);
        }
        this.notifyRoster(msg.players);
        break;

      case 'task_completed_announce':
        if (this.onTaskCelebrate) {
          this.onTaskCelebrate(msg);
        }
        // Play celebration animation on the player if visible
        const celebrant = this.remotePlayers.get(msg.id);
        if (celebrant && celebrant.mesh) {
          this.celebratePlayer(celebrant.mesh);
        }
        break;

      case 'submission_reviewed':
        if (this.onSubmissionReviewed) {
          this.onSubmissionReviewed(msg);
        }
        break;

      case 'new_submission':
        if (this.onNewSubmission) {
          this.onNewSubmission(msg);
        }
        break;

      case 'tasks_updated':
        if (this.onTasksUpdated) {
          this.onTasksUpdated(msg.tasks);
        }
        break;

      case 'player_interact':
        if (this.onPlayerInteract) {
          this.onPlayerInteract(msg);
        }
        break;

      case 'profile_awarded':
        if (this.onProfileAwarded) {
          this.onProfileAwarded(msg);
        }
        break;

      case 'profile_updated':
        if (this.onProfileUpdated) {
          this.onProfileUpdated(msg);
        }
        break;

      case 'player_ride':
        if (this.onPlayerRide) {
          this.onPlayerRide(msg);
        }
        break;
    }
  }

  // Create 3D Avatar with floating billboard Name Badge
  // Uses Character3DFactory to build the REAL chosen animal character
  createPlayer3DMesh(name, avatar, colorHex, initialX, initialZ, hat = 'santa', outfit = 'classic', pants = 'classic') {
    const group = new THREE.Group();

    // 1. Build the actual character model (fox, cat, bear, etc.) with chosen hat, outfit, pants & color
    const charRoot = window.Character3DFactory
      ? window.Character3DFactory.create(avatar, colorHex, hat, outfit, pants)
      : this._buildFallbackChar(colorHex);

    group.add(charRoot);

    // 2. Christmas scarf in the player's color (skip when wearing parka so its green collar & zipper stay visible)
    if (outfit !== 'parka') {
      const scarfMat = new THREE.MeshStandardMaterial({
        color: colorHex || 0xfbbf24,
        roughness: 0.7
      });
      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.11, 8, 16),
        scarfMat
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.55;
      group.add(scarf);
    }

    // 3. Floating Name Tag Sprite (canvas billboard)
    const sprite = this.createNameSprite(name, avatar, 0);
    sprite.position.y = 3.9;
    group.add(sprite);

    // 4. Invisible cylindrical hitbox for reliable clicking/tapping on character
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 3.1, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.y = 1.55;
    group.add(hitbox);

    group.position.set(initialX, 0, initialZ);

    group.userData = {
      sprite,
      charRoot,
      animParts: charRoot.userData.animParts || { legs: [], tail: null, arms: [] },
      targetX: initialX,
      targetZ: initialZ,
      walkPhase: Math.random() * Math.PI * 2,
      isMoving: false,
      emote: null,
      emoteSprite: null
    };

    return group;
  }

  // Minimal fallback if Character3DFactory didn't load
  _buildFallbackChar(colorHex) {
    const root = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex || 0x3b82f6, roughness: 0.5 });
    const body = new THREE.Mesh(typeof THREE.CapsuleGeometry === 'function' ? new THREE.CapsuleGeometry(0.5, 0.7, 8, 12) : new THREE.SphereGeometry(0.6, 10, 10), mat);
    body.position.y = 1.0;
    root.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 10), mat);
    head.position.y = 1.85;
    root.add(head);
    root.userData.animParts = { legs: [], tail: null, arms: [] };
    return root;
  }

  createNameSprite(name, avatar, completedCount) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    this.renderNameToCanvas(ctx, name, avatar, completedCount);

    const texture = new THREE.CanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(3.2, 0.8, 1);
    sprite.userData = { canvas, ctx, texture };

    return sprite;
  }

  updateNameSprite(sprite, name, avatar, completedCount) {
    if (!sprite || !sprite.userData) return;
    const { ctx, texture } = sprite.userData;
    ctx.clearRect(0, 0, 512, 128);
    this.renderNameToCanvas(ctx, name, avatar, completedCount);
    texture.needsUpdate = true;
  }

  renderNameToCanvas(ctx, name, avatar, completedCount) {
    // Rounded pill background
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 100, 50);
    ctx.fill();
    ctx.stroke();

    // Text: [Avatar] [Name] • [N] ⭐
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const shortName = (name || 'Учень').length > 14 ? (name || 'Учень').substring(0, 13) + '…' : (name || 'Учень');
    const label = `${avatar || '⭐'} ${shortName} • ${completedCount || 0} 🌟`;
    ctx.fillText(label, 256, 64);
  }

  hasPlayerByName(name) {
    const nLow = (name || '').trim().toLowerCase();
    if (!nLow) return false;
    for (const [, p] of this.remotePlayers) {
      if ((p.name || '').trim().toLowerCase() === nLow) return true;
    }
    return false;
  }

  clearAllRemotePlayers() {
    for (const [id] of this.remotePlayers) {
      this.removeRemotePlayer(id);
    }
  }

  syncRemotePlayersWithRoster(players) {
    const validIds = new Set();
    const myNameLow = (this.profile.name || '').trim().toLowerCase();

    players.forEach(p => {
      if (!p || !p.id) return;
      if (this.myId && p.id === this.myId) return;
      const nLow = (p.name || '').trim().toLowerCase();
      if (!nLow || nLow === myNameLow) return;
      validIds.add(p.id);
      this.addOrUpdateRemotePlayer(p);
    });

    for (const [id] of this.remotePlayers) {
      if (!validIds.has(id)) {
        this.removeRemotePlayer(id);
      }
    }
  }

  addOrUpdateRemotePlayer(p) {
    if (!p || !p.id) return;
    if (this.myId && p.id === this.myId) return;

    const incomingNameLow = (p.name || '').trim().toLowerCase();
    const myNameLow = (this.profile.name || '').trim().toLowerCase();
    // Never spawn a remote clone of the local user
    if (!String(p.id).startsWith('sim_') && incomingNameLow && incomingNameLow === myNameLow) {
      return;
    }

    // Remove any existing remote player with the same name under an older socket ID
    if (incomingNameLow) {
      for (const [existingId, existingPlayer] of this.remotePlayers) {
        if (existingId !== p.id && (existingPlayer.name || '').trim().toLowerCase() === incomingNameLow) {
          this.removeRemotePlayer(existingId);
        }
      }
    }

    // Parse color string to hex number
    let colorHex = 0x3b82f6;
    if (p.color && p.color.startsWith('#')) {
      colorHex = parseInt(p.color.replace('#', ''), 16);
    }

    if (this.remotePlayers.has(p.id)) {
      const existing = this.remotePlayers.get(p.id);

      // Check if avatar, color, hat, outfit, or pants changed and rebuild mesh if needed
      if (
        existing.avatar !== p.avatar ||
        existing.color !== p.color ||
        existing.hat !== p.hat ||
        existing.outfit !== p.outfit ||
        existing.pants !== p.pants
      ) {
        if (existing.mesh) this.scene3D.scene.remove(existing.mesh);
        const newMesh = this.createPlayer3DMesh(
          p.name,
          p.avatar,
          colorHex,
          existing.targetX,
          existing.targetZ,
          p.hat || 'santa',
          p.outfit || 'classic',
          p.pants || 'classic'
        );
        this.scene3D.scene.add(newMesh);
        newMesh.userData.playerId = p.id;
        newMesh.userData.playerType = 'player';
        newMesh.userData.playerName = p.name;
        newMesh.userData.playerAvatar = p.avatar || '⭐';
        newMesh.userData.completedCount = p.completedCount || 0;
        existing.mesh = newMesh;
        existing.avatar = p.avatar;
        existing.color = p.color;
        existing.hat = p.hat;
        existing.outfit = p.outfit;
        existing.pants = p.pants;
      }

      existing.targetX = p.x != null ? p.x : existing.targetX;
      existing.targetZ = p.z != null ? p.z : existing.targetZ;
      existing.completedCount = p.completedCount;
      if (existing.mesh) {
        existing.mesh.userData.playerName = p.name;
        existing.mesh.userData.playerAvatar = p.avatar || '⭐';
        existing.mesh.userData.completedCount = p.completedCount || 0;
      }
      if (existing.mesh && existing.mesh.userData.sprite) {
        this.updateNameSprite(existing.mesh.userData.sprite, p.name, p.avatar, p.completedCount);
      }
      return;
    }

    const mesh = this.createPlayer3DMesh(
      p.name,
      p.avatar,
      colorHex,
      p.x || 0,
      p.z || 12,
      p.hat || 'santa',
      p.outfit || 'classic',
      p.pants || 'classic'
    );
    mesh.userData.playerId = p.id;
    mesh.userData.playerType = 'player';
    mesh.userData.playerName = p.name;
    mesh.userData.playerAvatar = p.avatar || '⭐';
    mesh.userData.completedCount = p.completedCount || 0;
    this.scene3D.scene.add(mesh);

    this.remotePlayers.set(p.id, {
      ...p,
      mesh,
      targetX: p.x || 0,
      targetZ: p.z || 12
    });
  }

  removeRemotePlayer(id) {
    const p = this.remotePlayers.get(id);
    if (p && p.mesh) {
      this.scene3D.scene.remove(p.mesh);
      this.remotePlayers.delete(id);
    }
  }

  celebratePlayer(mesh) {
    const startY = mesh.position.y;
    let t = 0;
    const jump = () => {
      t += 0.08;
      mesh.position.y = startY + Math.sin(t * Math.PI) * 1.5;
      mesh.rotation.y += 0.3;
      if (t < 1) {
        requestAnimationFrame(jump);
      } else {
        mesh.position.y = startY;
      }
    };
    jump();
  }

  sendInteract(targetId, targetName, action) {
    this.send({
      type: 'player_interact',
      targetId,
      targetName,
      action
    });
  }

  sendRide(rideId, action = 'sit') {
    this.send({
      type: 'player_ride',
      rideId,
      action
    });
  }

  _clearRideProp(mesh) {
    if (!mesh || !mesh.userData || !mesh.userData.rideProp) return;
    const { parent, obj } = mesh.userData.rideProp;
    if (parent && obj) parent.remove(obj);
    if (obj) {
      obj.traverse(ch => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      });
    }
    mesh.userData.rideProp = null;
  }

  _createRideFoodProp(action) {
    const prop = new THREE.Group();
    if (action === 'cocoa' || action === 'drink_cocoa') {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.09, 0.2, 10),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
      );
      const foam = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 })
      );
      foam.position.y = 0.09;
      prop.add(mug, foam);
      prop.position.set(0, -0.58, 0.14);
    } else if (action === 'marshmallow') {
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6),
        new THREE.MeshStandardMaterial({ color: 0x78350f })
      );
      stick.rotation.x = Math.PI / 2;
      stick.position.z = 0.45;
      const mallow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.14, 10),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef08a, emissiveIntensity: 0.25 })
      );
      mallow.rotation.x = Math.PI / 2;
      mallow.position.z = 0.92;
      prop.add(stick, mallow);
      prop.position.set(0, -0.54, 0.06);
    } else if (action === 'eat_pizza') {
      const slice = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.34, 3),
        new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.45 })
      );
      slice.rotation.x = Math.PI / 2;
      const crust = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.06, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xd97706 })
      );
      crust.position.z = -0.14;
      prop.add(slice, crust);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_hotdog') {
      const bun = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
      bun.rotation.x = Math.PI / 2;
      const sausage = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.38, 8), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      sausage.rotation.x = Math.PI / 2;
      sausage.position.y = 0.04;
      prop.add(bun, sausage);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_donut') {
      const donut = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.06, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35 }));
      donut.rotation.x = Math.PI / 2;
      prop.add(donut);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_waffle') {
      const waffle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.26), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      berry.position.y = 0.05;
      prop.add(waffle, berry);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_popcorn') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.24, 8), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      const pop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfef08a }));
      pop.position.y = 0.13;
      prop.add(cup, pop);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_candy') {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.38, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.25 }));
      puff.position.y = 0.22;
      prop.add(stick, puff);
      prop.position.set(0, -0.52, 0.14);
    } else if (action === 'eat_cupcake') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x0ea5e9 }));
      const icing = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0xf472b6 }));
      icing.position.y = 0.14;
      prop.add(cup, icing);
      prop.position.set(0, -0.56, 0.15);
    } else if (action === 'eat_burger') {
      const bunB = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 10), new THREE.MeshStandardMaterial({ color: 0x78350f }));
      patty.position.y = 0.05;
      const bunT = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b }));
      bunT.scale.set(1, 0.65, 1);
      bunT.position.y = 0.1;
      prop.add(bunB, patty, bunT);
      prop.position.set(0, -0.56, 0.16);
    } else if (action === 'eat_fries') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      const fries = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.06), new THREE.MeshStandardMaterial({ color: 0xfde047 }));
      fries.position.y = 0.12;
      prop.add(box, fries);
      prop.position.set(0, -0.56, 0.15);
    } else if (action === 'drink_soda') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.24, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      straw.position.set(0.03, 0.16, 0);
      straw.rotation.z = -0.35;
      prop.add(cup, straw);
      prop.position.set(0, -0.56, 0.15);
    }
    return prop;
  }

  setMeshRideState(mesh, rideId, action = 'sit') {
    if (!mesh || !mesh.userData) return;
    const prevRide = mesh.userData.rideState;

    if (!rideId || action === 'leave') {
      if (prevRide && prevRide.attraction && prevRide.attraction.state) {
        prevRide.attraction.state.occupied = false;
      }
      mesh.userData.rideState = null;
      this._clearRideProp(mesh);
      mesh.quaternion.set(0, 0, 0, 1);
      mesh.position.y = 0;
      this._resetAnimPartsPose(mesh);
      if (prevRide && prevRide.attraction && prevRide.attraction.exitPos) {
        const ep = prevRide.attraction.exitPos;
        mesh.position.set(ep.x, 0, ep.z);
        mesh.userData.targetX = ep.x;
        mesh.userData.targetZ = ep.z;
      }
      return;
    }

    const att = this.scene3D && this.scene3D.attractions
      ? this.scene3D.attractions.find(a => a.id === rideId)
      : null;
    if (!att) return;

    if (att.state) att.state.occupied = true;
    mesh.userData.rideState = {
      rideId,
      attraction: att,
      action,
      actionUntil: action === 'sit' ? 0 : (performance.now() + 3600)
    };

    const isFoodAction = action === 'cocoa' || action === 'marshmallow' || action.startsWith('eat_') || action.startsWith('drink_');
    if (isFoodAction) {
      this._clearRideProp(mesh);
      const rightArm = mesh.userData.animParts && mesh.userData.animParts.arms && mesh.userData.animParts.arms[1];
      if (rightArm) {
        const prop = this._createRideFoodProp(action);
        rightArm.add(prop);
        mesh.userData.rideProp = { parent: rightArm, obj: prop };
      }
    } else if (action === 'warm' || action === 'sit') {
      this._clearRideProp(mesh);
    }
  }

  _clearEmoteSprite(mesh) {
    if (!mesh || !mesh.userData || !mesh.userData.emoteSprite) return;
    const sp = mesh.userData.emoteSprite;
    mesh.remove(sp);
    if (sp.material) {
      if (sp.material.map) sp.material.map.dispose();
      sp.material.dispose();
    }
    mesh.userData.emoteSprite = null;
  }

  _createEmoteBubbleSprite(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 112;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(12, 10, 360, 82, 40);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 52);

    const texture = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.8, 0.82, 1);
    sprite.position.y = 5.05;
    return sprite;
  }

  faceEachOther(meshA, meshB) {
    if (!meshA || !meshB) return;
    const dx = meshB.position.x - meshA.position.x;
    const dz = meshB.position.z - meshA.position.z;
    if (Math.hypot(dx, dz) > 0.05) {
      meshA.rotation.y = Math.atan2(dx, dz);
      meshB.rotation.y = Math.atan2(-dx, -dz);
    }
  }

  _cleanupEmoteExtras(mesh) {
    if (!mesh || !mesh.userData) return;
    if (mesh.userData.freezeCube) {
      const fc = mesh.userData.freezeCube;
      mesh.remove(fc);
      fc.geometry.dispose();
      fc.material.dispose();
      mesh.userData.freezeCube = null;
    }
    if (mesh.userData.danceRing) {
      const dr = mesh.userData.danceRing;
      mesh.remove(dr);
      dr.geometry.dispose();
      dr.material.dispose();
      mesh.userData.danceRing = null;
    }
    if (mesh.userData.charRoot) {
      mesh.userData.charRoot.position.x = 0;
    }
  }

  triggerEmote(mesh, action, bubbleText = null, extra = {}) {
    if (!mesh || !mesh.userData) return;
    const durations = {
      wave: 2300,
      dance: 3600,
      highfive: 1800,
      snowball_throw: 950,
      snowball_hit: 1650,
      cheer: 2600,
      slap_attacker: 720,
      slap_hit: 1700,
      kick_attacker: 850,
      kick_fly: 1200,
      hug: 2400,
      freeze: 2800,
      gift_throw: 900,
      gift_open: 2100
    };
    const defaultLabels = {
      wave: '👋 Привіт!',
      dance: '💃 Танцюю!',
      highfive: '🙌 Пʼять!',
      snowball_throw: '❄️ Сніжка!',
      snowball_hit: '❄️ Бах!',
      cheer: '🎆 Ура!',
      slap_attacker: '🖐️ Шльоп!',
      slap_hit: '😵 Ой, ляпас!',
      kick_attacker: '🦵 БАМ!',
      kick_fly: '💨 Улітаю!',
      hug: '🤗 Обіймашки!',
      freeze: '🥶 Замерз!',
      gift_throw: '🎁 Лови!',
      gift_open: '🎁 Сюрприз!'
    };
    const duration = durations[action] || 2200;
    const label = bubbleText || defaultLabels[action];

    this._cleanupEmoteExtras(mesh);
    this._clearEmoteSprite(mesh);
    if (label) {
      const sp = this._createEmoteBubbleSprite(label);
      mesh.add(sp);
      mesh.userData.emoteSprite = sp;
    }

    if (action === 'freeze') {
      const cube = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 2.55, 1.75),
        new THREE.MeshStandardMaterial({
          color: 0x7dd3fc,
          emissive: 0x0284c7,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.48,
          roughness: 0.1
        })
      );
      cube.position.y = 1.28;
      mesh.add(cube);
      mesh.userData.freezeCube = cube;
    } else if (action === 'dance') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.35, 28),
        new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      mesh.add(ring);
      mesh.userData.danceRing = ring;
    }

    mesh.userData.emote = {
      type: action,
      startedAt: performance.now(),
      duration,
      baseRotY: mesh.rotation.y,
      landed: false,
      ...extra
    };
  }

  _resetAnimPartsPose(mesh) {
    if (!mesh || !mesh.userData) return;
    const ap = mesh.userData.animParts;
    if (mesh.userData.charRoot) {
      mesh.userData.charRoot.rotation.z = 0;
      mesh.userData.charRoot.rotation.x = 0;
      mesh.userData.charRoot.position.x = 0;
    }
    if (!ap) return;
    if (ap.arms) {
      ap.arms.forEach((arm, idx) => {
        arm.rotation.x = 0;
        arm.rotation.y = 0;
        arm.rotation.z = idx === 0 ? 0.25 : -0.25;
      });
    }
    if (ap.legs) {
      ap.legs.forEach(leg => { leg.rotation.x = 0; });
    }
    if (ap.head) {
      ap.head.rotation.z = 0;
      ap.head.rotation.x = 0;
      ap.head.rotation.y = 0;
    }
  }

  updateMeshEmote(mesh, nowMs) {
    if (!mesh || !mesh.userData || !mesh.userData.emote) return false;
    const em = mesh.userData.emote;
    const elapsedMs = nowMs - em.startedAt;
    if (elapsedMs >= em.duration) {
      if (em.type === 'freeze') {
        this.spawnSparkBurst(mesh.position, 0xbae6fd, 18);
      }
      mesh.position.y = 0;
      this._cleanupEmoteExtras(mesh);
      this._resetAnimPartsPose(mesh);
      this._clearEmoteSprite(mesh);
      mesh.userData.emote = null;
      return false;
    }

    const t = elapsedMs * 0.001;
    const progress = elapsedMs / em.duration;
    const ap = mesh.userData.animParts || {};
    const charRoot = mesh.userData.charRoot;

    if (mesh.userData.emoteSprite) {
      mesh.userData.emoteSprite.position.y = 5.05 + Math.sin(t * 5) * 0.08;
      if (progress > 0.8) {
        mesh.userData.emoteSprite.material.opacity = Math.max(0, (1 - progress) / 0.2);
      }
    }

    if (em.type === 'wave') {
      mesh.position.y = Math.abs(Math.sin(t * 4.5)) * 0.14;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[1].rotation.z = -2.35 + Math.sin(t * 14) * 0.48;
        ap.arms[1].rotation.x = -0.35;
        ap.arms[0].rotation.z = 0.25;
      }
      if (ap.head) ap.head.rotation.z = Math.sin(t * 5) * 0.14;
    } else if (em.type === 'dance') {
      mesh.position.y = Math.abs(Math.sin(t * 9.5)) * 0.48;
      mesh.rotation.y = em.baseRotY + progress * Math.PI * 2;
      if (charRoot) charRoot.rotation.z = Math.sin(t * 9.5) * 0.2;
      if (mesh.userData.danceRing) {
        mesh.userData.danceRing.material.color.setHSL((t * 1.4) % 1, 0.9, 0.6);
        const rs = 1 + Math.sin(t * 9.5) * 0.14;
        mesh.userData.danceRing.scale.set(rs, rs, 1);
      }
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 1.65 + Math.sin(t * 9.5) * 0.85;
        ap.arms[1].rotation.z = -1.65 + Math.sin(t * 9.5) * 0.85;
        ap.arms[0].rotation.x = Math.cos(t * 9.5) * 0.45;
        ap.arms[1].rotation.x = -Math.cos(t * 9.5) * 0.45;
      }
      if (ap.legs && ap.legs.length >= 2) {
        ap.legs[0].rotation.x = Math.sin(t * 9.5) * 0.5;
        ap.legs[1].rotation.x = -Math.sin(t * 9.5) * 0.5;
      }
    } else if (em.type === 'highfive') {
      mesh.position.y = Math.sin(Math.min(1, progress * 1.6) * Math.PI) * 0.72;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[1].rotation.x = -1.85;
        ap.arms[1].rotation.z = -0.35;
      }
      if (ap.head) ap.head.rotation.x = -0.15;
    } else if (em.type === 'snowball_throw' || em.type === 'gift_throw') {
      mesh.position.y = Math.sin(progress * Math.PI) * 0.24;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[1].rotation.x = -2.1 + progress * 2.7;
        ap.arms[1].rotation.z = -0.25;
      }
    } else if (em.type === 'snowball_hit') {
      mesh.position.y = Math.abs(Math.sin(t * 10)) * 0.3;
      if (charRoot) charRoot.rotation.z = Math.sin(t * 24) * 0.24 * (1 - progress);
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 1.2 + Math.sin(t * 14) * 0.3;
        ap.arms[1].rotation.z = -1.2 - Math.sin(t * 14) * 0.3;
      }
    } else if (em.type === 'slap_attacker') {
      const swing = Math.sin(progress * Math.PI);
      if (charRoot) charRoot.rotation.z = -swing * 0.16;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[1].rotation.x = -1.45;
        ap.arms[1].rotation.z = -1.9 + swing * 2.4;
      }
    } else if (em.type === 'slap_hit') {
      const slideFrac = Math.min(1, progress / 0.35);
      if (em.endX !== undefined && em.endZ !== undefined) {
        mesh.position.x = em.startX + (em.endX - em.startX) * slideFrac;
        mesh.position.z = em.startZ + (em.endZ - em.startZ) * slideFrac;
      }
      mesh.position.y = Math.sin(slideFrac * Math.PI) * 0.45;
      if (charRoot) charRoot.rotation.z = (1 - progress) * Math.sin(t * 20) * 0.28;
      if (ap.head) ap.head.rotation.y = Math.sin(t * 14) * 0.55 * (1 - progress);
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 1.4;
        ap.arms[1].rotation.z = -1.4;
      }
    } else if (em.type === 'kick_attacker') {
      const kick = Math.sin(progress * Math.PI);
      mesh.position.y = kick * 0.2;
      if (charRoot) charRoot.rotation.x = -kick * 0.25;
      if (ap.legs && ap.legs.length >= 2) {
        ap.legs[1].rotation.x = -1.65 * kick;
      }
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 1.3;
        ap.arms[1].rotation.z = -1.3;
      }
    } else if (em.type === 'kick_fly') {
      const flyFrac = Math.min(1, progress / 0.72);
      if (em.endX !== undefined && em.endZ !== undefined) {
        mesh.position.x = em.startX + (em.endX - em.startX) * flyFrac;
        mesh.position.z = em.startZ + (em.endZ - em.startZ) * flyFrac;
      }
      mesh.position.y = flyFrac < 1 ? Math.sin(flyFrac * Math.PI) * 3.8 : 0;
      if (charRoot) {
        if (flyFrac < 1) {
          charRoot.rotation.x = flyFrac * Math.PI * 2;
        } else {
          const settle = (progress - 0.72) / 0.28;
          charRoot.rotation.x = Math.sin(settle * Math.PI * 2) * 0.25 * (1 - settle);
        }
      }
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 2.4 + Math.sin(t * 20) * 0.4;
        ap.arms[1].rotation.z = -2.4 - Math.sin(t * 20) * 0.4;
      }
      if (flyFrac >= 1 && !em.landed) {
        em.landed = true;
        this.spawnSparkBurst(mesh.position, 0xffffff, 26);
      }
    } else if (em.type === 'hug') {
      mesh.position.y = Math.abs(Math.sin(t * 4)) * 0.12;
      if (charRoot) charRoot.rotation.z = Math.sin(t * 5) * 0.08;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.x = -1.35;
        ap.arms[1].rotation.x = -1.35;
        ap.arms[0].rotation.z = -0.35 + Math.sin(t * 6) * 0.1;
        ap.arms[1].rotation.z = 0.35 - Math.sin(t * 6) * 0.1;
      }
    } else if (em.type === 'freeze') {
      if (charRoot) charRoot.position.x = Math.sin(t * 45) * 0.045;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 0.55;
        ap.arms[1].rotation.z = -0.55;
      }
    } else if (em.type === 'cheer' || em.type === 'gift_open') {
      mesh.position.y = Math.abs(Math.sin(t * 7.5)) * 0.54;
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = 2.45 + Math.sin(t * 10) * 0.25;
        ap.arms[1].rotation.z = -2.45 - Math.sin(t * 10) * 0.25;
      }
      if (ap.tail) ap.tail.rotation.y = Math.sin(t * 14) * 0.7;
    }
    return true;
  }

  launchProjectile(fromMesh, toMesh, kind = 'snowball', onHit = null) {
    if (!fromMesh || !toMesh || !this.scene3D) return;
    let proj;
    if (kind === 'gift') {
      proj = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.5, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.4, roughness: 0.3 })
      );
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.53, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xf59e0b, emissiveIntensity: 0.5 })
      );
      const rib2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.53, 0.58),
        new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xf59e0b, emissiveIntensity: 0.5 })
      );
      proj.add(box, rib, rib2);
    } else {
      proj = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbae6fd, emissiveIntensity: 0.35, roughness: 0.3 })
      );
    }
    const start = fromMesh.position.clone().add(new THREE.Vector3(0, 1.7, 0));
    const end = toMesh.position.clone().add(new THREE.Vector3(0, 1.6, 0));
    proj.position.copy(start);
    this.scene3D.scene.add(proj);

    this.activeSnowballs.push({
      mesh: proj,
      kind,
      start,
      end,
      startedAt: performance.now(),
      duration: kind === 'gift' ? 680 : 520,
      onHit
    });
  }

  launchSnowball(fromMesh, toMesh, onHit) {
    this.launchProjectile(fromMesh, toMesh, 'snowball', onHit);
  }

  spawnFireworkBurst(pos) {
    if (!pos || !this.scene3D) return;
    const cols = [0xf43f5e, 0xfde047, 0x38bdf8, 0xa855f7, 0x4ade80];
    cols.forEach((col, idx) => {
      const geo = new THREE.SphereGeometry(0.13, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: col });
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(pos.x, pos.y + 2.2, pos.z);
        this.scene3D.scene.add(m);
        const angle = (i / 6) * Math.PI * 2 + idx * 0.35;
        const speed = 0.04 + Math.random() * 0.09;
        this.activeSparks.push({
          mesh: m,
          vx: Math.cos(angle) * speed,
          vy: 0.16 + Math.random() * 0.16,
          vz: Math.sin(angle) * speed,
          life: 1.25,
          sharedGeo: i === 0 ? geo : null,
          sharedMat: i === 0 ? mat : null
        });
      }
    });
  }

  spawnSparkBurst(pos, colorHex = 0xfde047, count = 16) {
    if (!pos || !this.scene3D) return;
    const geo = new THREE.SphereGeometry(0.11, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos.x, pos.y + 1.5, pos.z);
      this.scene3D.scene.add(m);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 0.05 + Math.random() * 0.08;
      this.activeSparks.push({
        mesh: m,
        vx: Math.cos(angle) * speed,
        vy: 0.07 + Math.random() * 0.1,
        vz: Math.sin(angle) * speed,
        life: 1.0,
        sharedGeo: i === 0 ? geo : null,
        sharedMat: i === 0 ? mat : null
      });
    }
  }

  _stepPlayerMotionAndEmote(mesh, targetX, targetZ, moveLerp, walkStep, bobHeight, idlePhase, nowMs) {
    const ride = mesh.userData && mesh.userData.rideState;
    if (ride && ride.attraction && ride.attraction.seatAnchor) {
      const anchor = ride.attraction.seatAnchor;
      anchor.getWorldPosition(this._tmpVec);
      anchor.getWorldQuaternion(this._tmpQuat);
      mesh.position.copy(this._tmpVec);
      mesh.quaternion.copy(this._tmpQuat);
      // Lower slightly along seat normal so torso sits right on seat with legs bent forward
      mesh.translateY(-0.42);

      const ap = mesh.userData.animParts || {};
      if (ap.legs) {
        ap.legs.forEach(leg => { leg.rotation.x = -1.32; });
      }

      const activeAction = (ride.actionUntil && nowMs < ride.actionUntil) ? ride.action : 'sit';
      const t = nowMs * 0.001;
      if (ap.arms && ap.arms.length >= 2) {
        if (activeAction === 'boost' || activeAction === 'trick') {
          ap.arms[0].rotation.x = 0;
          ap.arms[1].rotation.x = 0;
          ap.arms[0].rotation.z = 2.45 + Math.sin(t * 14) * 0.3;
          ap.arms[1].rotation.z = -2.45 - Math.sin(t * 14) * 0.3;
        } else if (activeAction === 'bell') {
          ap.arms[0].rotation.x = -0.55;
          ap.arms[0].rotation.z = 0.25;
          ap.arms[1].rotation.x = -0.7;
          ap.arms[1].rotation.z = -1.8 + Math.sin(t * 20) * 0.45;
        } else if (activeAction === 'warm') {
          ap.arms[0].rotation.x = -1.25 + Math.sin(t * 8) * 0.1;
          ap.arms[1].rotation.x = -1.25 - Math.sin(t * 8) * 0.1;
          ap.arms[0].rotation.z = -0.22;
          ap.arms[1].rotation.z = 0.22;
        } else if (activeAction === 'cocoa' || activeAction === 'marshmallow' || activeAction.startsWith('eat_') || activeAction.startsWith('drink_')) {
          ap.arms[0].rotation.x = -0.5;
          ap.arms[0].rotation.z = 0.22;
          const isEat = activeAction.startsWith('eat_') || activeAction.startsWith('drink_') || activeAction === 'cocoa';
          ap.arms[1].rotation.x = isEat ? (-1.45 + Math.sin(t * 7.5) * 0.26) : -1.15;
          ap.arms[1].rotation.z = -0.18;
        } else {
          ap.arms[0].rotation.x = -0.55;
          ap.arms[1].rotation.x = -0.55;
          ap.arms[0].rotation.z = 0.22;
          ap.arms[1].rotation.z = -0.22;
        }
      }

      if (mesh.userData.emote) {
        const em = mesh.userData.emote;
        const emElapsed = nowMs - em.startedAt;
        if (emElapsed >= em.duration) {
          this._clearEmoteSprite(mesh);
          mesh.userData.emote = null;
        } else if (mesh.userData.emoteSprite) {
          mesh.userData.emoteSprite.position.y = 5.05 + Math.sin(t * 5) * 0.08;
        }
      }
      return;
    }

    const hasEmote = Boolean(mesh.userData && mesh.userData.emote);
    if (hasEmote && mesh.userData.emote.locksMovement) {
      this.updateMeshEmote(mesh, nowMs);
      return;
    }

    const dx = targetX - mesh.position.x;
    const dz = targetZ - mesh.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.15) {
      mesh.position.x += dx * moveLerp;
      mesh.position.z += dz * moveLerp;
      mesh.rotation.y = Math.atan2(dx, dz);

      mesh.userData.walkPhase += walkStep;
      const wp = mesh.userData.walkPhase;
      mesh.position.y = Math.abs(Math.sin(wp)) * bobHeight;
      this._animateRunning(mesh.userData, wp, true);
      if (hasEmote) this.updateMeshEmote(mesh, nowMs);
    } else if (hasEmote) {
      this.updateMeshEmote(mesh, nowMs);
    } else {
      mesh.position.y = 0;
      this._animateRunning(mesh.userData, idlePhase, false);
    }
  }

  // Update animated positions in 3D frame loop
  update(delta) {
    const t = Date.now() * 0.001; // seconds for sin/cos
    const nowMs = performance.now();

    // 1. Move remote players towards target positions
    this.remotePlayers.forEach(p => {
      if (!p.mesh) return;
      this._stepPlayerMotionAndEmote(p.mesh, p.targetX, p.targetZ, 0.08, 0.28, 0.22, t, nowMs);
    });

    // 2. Move local player avatar if rendered
    if (this.localPlayerMesh) {
      this._stepPlayerMotionAndEmote(
        this.localPlayerMesh,
        this.localPlayerMesh.userData.targetX,
        this.localPlayerMesh.userData.targetZ,
        0.1,
        0.3,
        0.26,
        t,
        nowMs
      );
    }

    // 3. Flying snowballs & gifts
    for (let i = this.activeSnowballs.length - 1; i >= 0; i--) {
      const sb = this.activeSnowballs[i];
      const prog = Math.min(1, (nowMs - sb.startedAt) / sb.duration);
      sb.mesh.position.lerpVectors(sb.start, sb.end, prog);
      sb.mesh.position.y += Math.sin(prog * Math.PI) * 2.5;
      sb.mesh.rotation.y += 0.18;
      sb.mesh.rotation.x += 0.1;
      if (prog >= 1) {
        this.scene3D.scene.remove(sb.mesh);
        if (sb.mesh.geometry) sb.mesh.geometry.dispose();
        if (sb.mesh.material) sb.mesh.material.dispose();
        if (sb.mesh.children) {
          sb.mesh.children.forEach(ch => {
            if (ch.geometry) ch.geometry.dispose();
            if (ch.material) ch.material.dispose();
          });
        }
        this.activeSnowballs.splice(i, 1);
        if (sb.kind === 'gift') {
          this.spawnFireworkBurst(sb.end.clone().setY(0));
        } else {
          this.spawnSparkBurst(sb.end.clone().setY(0), 0xffffff, 20);
        }
        if (typeof sb.onHit === 'function') sb.onHit();
      }
    }

    // 4. Spark / snow particles
    for (let i = this.activeSparks.length - 1; i >= 0; i--) {
      const sp = this.activeSparks[i];
      sp.mesh.position.x += sp.vx;
      sp.mesh.position.y += sp.vy;
      sp.mesh.position.z += sp.vz;
      sp.vy -= 0.005;
      sp.life -= 0.032;
      const scale = Math.max(0.01, sp.life);
      sp.mesh.scale.set(scale, scale, scale);
      if (sp.life <= 0) {
        this.scene3D.scene.remove(sp.mesh);
        if (sp.sharedGeo) sp.sharedGeo.dispose();
        if (sp.sharedMat) sp.sharedMat.dispose();
        this.activeSparks.splice(i, 1);
      }
    }
  }

  // Animate character's legs, tail, arms during run vs idle
  _animateRunning(userData, phase, isRunning) {
    const ap = userData.animParts;
    if (!ap) return;

    if (isRunning) {
      // Legs alternating swing
      if (ap.legs && ap.legs.length >= 2) {
        ap.legs[0].rotation.x = Math.sin(phase * 2.2) * 0.65;
        ap.legs[1].rotation.x = -Math.sin(phase * 2.2) * 0.65;
      }
      // Arms/wings swing opposite to legs
      if (ap.arms && ap.arms.length >= 2) {
        ap.arms[0].rotation.z = -Math.sin(phase * 2.2) * 0.4 + 0.3;
        ap.arms[1].rotation.z = Math.sin(phase * 2.2) * 0.4 - 0.3;
      }
      // Tail wag fast
      if (ap.tail) {
        ap.tail.rotation.y = Math.sin(phase * 3.5) * 0.6;
      }
      // Head bobs slightly
      if (ap.head) {
        ap.head.position.y += Math.sin(phase * 2.2) * 0.012;
      }
    } else {
      // Idle: gentle breathing / tail sway
      if (ap.legs) {
        ap.legs.forEach(leg => { leg.rotation.x += (0 - leg.rotation.x) * 0.1; });
      }
      if (ap.arms) {
        ap.arms.forEach((arm, i) => {
          const target = (i === 0 ? 0.25 : -0.25);
          arm.rotation.z += (target - arm.rotation.z) * 0.08;
        });
      }
      if (ap.tail) {
        ap.tail.rotation.y = Math.sin(phase * 1.2) * 0.25;
      }
      if (ap.body) {
        ap.body.scale.y = 1.0 + Math.sin(phase * 1.1) * 0.025;
      }
    }
  }

  // Setup local player avatar in the 3D scene using the REAL chosen character
  setupLocalPlayer(initialX = 0, initialZ = 14) {
    if (this.localPlayerMesh) {
      this.scene3D.scene.remove(this.localPlayerMesh);
      this.localPlayerMesh = null;
    }

    // Parse hex color string into THREE-compatible number
    let colorHex = 0x3b82f6;
    if (this.profile.color && this.profile.color.startsWith('#')) {
      colorHex = parseInt(this.profile.color.replace('#', ''), 16);
    }

    this.localPlayerMesh = this.createPlayer3DMesh(
      this.profile.name,
      this.profile.avatar,
      colorHex,
      initialX,
      initialZ,
      this.profile.hat || 'santa',
      this.profile.outfit || 'classic',
      this.profile.pants || 'classic'
    );
    this.scene3D.scene.add(this.localPlayerMesh);

    // Glow ring for local player so they can find themselves
    const glowMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55
    });
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 24), glowMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.08;
    this.localPlayerMesh.add(glowRing);
    this.localPlayerMesh.userData.glowRing = glowRing;
  }

  // Fallback Simulation of 6-Л Classmates when server is running offline or static
  startSimulation() {
    if (this.simulationActive) return;
    this.simulationActive = true;
    console.log('Activating 6-Л Classmates Winter Simulation...');

    // 6-Л Classmates Roster with various hats, outfits, and pants
    const classmates = [
      { id: 'sim_1', name: 'Софійка', avatar: '🐱', color: '#ec4899', hat: 'earmuffs', outfit: 'sweater', pants: 'jeans', x: -8, z: 12, completedCount: 5 },
      { id: 'sim_2', name: 'Максим', avatar: '🦊', color: '#f97316', hat: 'beanie', outfit: 'hoodie', pants: 'sweatpants', x: 7, z: 10, completedCount: 4 },
      { id: 'sim_3', name: 'Данило', avatar: '🐻', color: '#10b981', hat: 'santa', outfit: 'santa', pants: 'santa_pants', x: -14, z: 6, completedCount: 6 },
      { id: 'sim_4', name: 'Оленка', avatar: '🦄', color: '#a855f7', hat: 'crown', outfit: 'tshirt', pants: 'shorts', x: 12, z: 18, completedCount: 3 },
      { id: 'sim_5', name: 'Артем', avatar: '🐧', color: '#06b6d4', hat: 'antlers', outfit: 'sweater', pants: 'jeans', x: 2, z: 6, completedCount: 7 },
      { id: 'sim_6', name: 'Богдан', avatar: '🚀', color: '#eab308', hat: 'none', outfit: 'tshirt', pants: 'sweatpants', x: -6, z: 22, completedCount: 4 }
    ];

    classmates.forEach(c => this.addOrUpdateRemotePlayer(c));
    this.notifyRoster();

    // Make classmates move randomly between points of interest (tree, lake, gifts)
    this.simulatedTimer = setInterval(() => {
      classmates.forEach(c => {
        const p = this.remotePlayers.get(c.id);
        if (p) {
          // Choose random destination on the snow
          const angle = Math.random() * Math.PI * 2;
          const radius = 6 + Math.random() * 22;
          p.targetX = Math.cos(angle) * radius;
          p.targetZ = Math.sin(angle) * radius;
        }
      });
    }, 4500);
  }

  stopSimulation() {
    if (this.simulationActive) {
      this.simulationActive = false;
      if (this.simulatedTimer) {
        clearInterval(this.simulatedTimer);
        this.simulatedTimer = null;
      }
      // Remove simulated players
      ['sim_1', 'sim_2', 'sim_3', 'sim_4', 'sim_5', 'sim_6'].forEach(id => {
        this.removeRemotePlayer(id);
      });
    }
  }

  notifyRoster(rosterList) {
    if (this.onRosterChange) {
      // rosterList from server is already deduplicated per-client (server excludes self)
      // But we still deduplicate by name on client just in case
      const rawList = rosterList || Array.from(this.remotePlayers.values()).map(p => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        completedCount: p.completedCount || 0
      }));

      const myNameLower = (this.profile.name || '').trim().toLowerCase();
      const seenNames = new Set();
      if (myNameLower) seenNames.add(myNameLower);
      const list = [];

      // Add local player first (always "Ти")
      list.push({
        id: 'me',
        name: this.profile.name + ' (Ти)',
        avatar: this.profile.avatar,
        completedCount: (this.profile.completedDays || []).length
      });

      // Add unique remote players (exclude self by any ID or name match)
      rawList.forEach(p => {
        if (!p) return;
        // Skip if it is us
        if (this.myId && p.id === this.myId) return;
        if (p.id === 'me') return;
        const n = (p.name || '').trim().toLowerCase();
        // Skip empty or duplicate names
        if (!n || seenNames.has(n)) return;
        // Skip if the name without " (Ти)" matches our name
        const plainN = n.replace(/\s*\(ти\)\s*$/i, '').trim();
        if (plainN === myNameLower) return;
        seenNames.add(n);
        list.push(p);
      });

      this.onRosterChange(list);
    }
  }
}

window.ClassMultiplayer = ClassMultiplayer;
