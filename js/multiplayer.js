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

    group.position.set(initialX, 0, initialZ);

    group.userData = {
      sprite,
      charRoot,
      animParts: charRoot.userData.animParts || { legs: [], tail: null, arms: [] },
      targetX: initialX,
      targetZ: initialZ,
      walkPhase: Math.random() * Math.PI * 2,
      isMoving: false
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

  // Update animated positions in 3D frame loop
  update(delta) {
    const t = Date.now() * 0.001; // seconds for sin/cos

    // 1. Move remote players towards target positions
    this.remotePlayers.forEach(p => {
      if (!p.mesh) return;
      const dx = p.targetX - p.mesh.position.x;
      const dz = p.targetZ - p.mesh.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.15) {
        p.mesh.position.x += dx * 0.08;
        p.mesh.position.z += dz * 0.08;
        p.mesh.rotation.y = Math.atan2(dx, dz);

        // Walking bob
        p.mesh.userData.walkPhase += 0.28;
        const wp = p.mesh.userData.walkPhase;
        p.mesh.position.y = Math.abs(Math.sin(wp)) * 0.22;

        // Animate character limbs
        this._animateRunning(p.mesh.userData, wp, true);
      } else {
        p.mesh.position.y = 0;
        this._animateRunning(p.mesh.userData, t, false);
      }
    });

    // 2. Move local player avatar if rendered
    if (this.localPlayerMesh) {
      const dx = this.localPlayerMesh.userData.targetX - this.localPlayerMesh.position.x;
      const dz = this.localPlayerMesh.userData.targetZ - this.localPlayerMesh.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.15) {
        this.localPlayerMesh.position.x += dx * 0.1;
        this.localPlayerMesh.position.z += dz * 0.1;
        this.localPlayerMesh.rotation.y = Math.atan2(dx, dz);

        this.localPlayerMesh.userData.walkPhase += 0.3;
        const wp = this.localPlayerMesh.userData.walkPhase;
        this.localPlayerMesh.position.y = Math.abs(Math.sin(wp)) * 0.26;

        this._animateRunning(this.localPlayerMesh.userData, wp, true);
      } else {
        this.localPlayerMesh.position.y = 0;
        this._animateRunning(this.localPlayerMesh.userData, t, false);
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
