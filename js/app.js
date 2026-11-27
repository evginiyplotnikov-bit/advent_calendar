/**
 * Main Application Controller for 6-Л «Майбутні зірочки» Advent Calendar 2026
 * Handles personal student profiles, isolated progress, multiplayer sync, and UI gamification.
 */

class AdventApp {
  constructor() {
    this.currentClass = "6-Л «Майбутні зірочки»";
    this.studentProfile = {
      name: "",
      avatar: "⭐",
      color: "#3b82f6",
      hat: "santa",
      completedDays: [],
      xp: 0
    };

    this.teacherMode = false;
    this.isNightMode = true;
    this.currentView = "3d";
    this.scene3D = null;
    this.multiplayer = null;
    this.activeDay = null;

    // Date in December
    const now = new Date();
    this.currentDecemberDay = now.getMonth() === 11 ? Math.min(31, Math.max(1, now.getDate())) : 1;
    this.simulatedDay = this.currentDecemberDay;

    this.init();
  }

  init() {
    // 1. Initialize 3D Scene
    this.scene3D = new window.AdventScene3D("scene3d-container", (day) => {
      this.openDayModal(day);
    });

    // 2. Setup Terrain Click for Moving Avatar
    this.scene3D.onTerrainClick = (x, z) => {
      if (this.multiplayer) {
        this.multiplayer.sendMove(x, z);
      }
    };

    // 3. Build 2D Grid
    this.build2DGrid();

    // 4. Setup UI Event Listeners
    this.setupEventListeners();

    // 5. Keep teacher mode disabled for students
    this.teacherMode = false;

    // 6. Load or Request Student Profile
    this.checkStudentProfile();

    // 7. Auto-sync pending progress when Render wakes up or tab becomes visible
    setInterval(() => this.flushPendingSync(), 20000);
    window.addEventListener("online", () => this.flushPendingSync());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        this.flushPendingSync();
      }
    });

    // 7. Update days
    this.updateAllDaysStatus();
  }

  checkStudentProfile() {
    const activeStudentName = localStorage.getItem("advent_6l_active_student");
    if (activeStudentName) {
      this.loadStudentProfile(activeStudentName);
    } else {
      // Show student login / name selection modal
      this.showLoginModal();
    }
  }

  showLoginModal() {
    const modal = document.getElementById("login-modal");
    if (modal) {
      modal.classList.add("active");
    }
  }

  loadStudentProfile(name, overrides = null) {
    const key = `advent_6l_profile_${name.trim().toLowerCase()}`;
    let profileData = {
      name: name.trim(),
      avatar: "🦊",
      color: "#3b82f6",
      hat: "santa",
      completedDays: [],
      xp: 0
    };

    try {
      const local = localStorage.getItem(key);
      if (local) {
        profileData = { ...profileData, ...JSON.parse(local) };
      }
    } catch (e) {}

    if (overrides) {
      if (overrides.avatar) profileData.avatar = overrides.avatar;
      if (overrides.color) profileData.color = overrides.color;
      if (overrides.hat) profileData.hat = overrides.hat;
    }

    this.studentProfile = profileData;
    localStorage.setItem("advent_6l_active_student", this.studentProfile.name);
    if (overrides) {
      this.saveStudentProfile(true);
    }

    // Also fetch from server API if online, and auto-restore if Render slept & reset its disk
    fetch(`/api/profile?name=${encodeURIComponent(this.studentProfile.name)}`)
      .then(res => res.json())
      .then(data => {
        if (data && data.profile) {
          const serverDays = data.profile.completedDays || [];
          const localDays = this.studentProfile.completedDays || [];
          const merged = Array.from(new Set([...localDays, ...serverDays]));
          const maxXp = Math.max(this.studentProfile.xp || 0, data.profile.xp || 0);

          const serverNeedsUpdate = merged.length > serverDays.length || maxXp > (data.profile.xp || 0);
          this.studentProfile.completedDays = merged;
          this.studentProfile.xp = maxXp;
          this.saveStudentProfile(serverNeedsUpdate);
          this.updateStatsUI();
          this.updateAllDaysStatus();
        } else if ((this.studentProfile.completedDays || []).length > 0 || (this.studentProfile.xp || 0) > 0) {
          // Render woke up with empty profiles.json -> push local progress back to server!
          this.saveStudentProfile(true);
        }
      })
      .catch(() => {
        // Render might be sleeping/waking up - mark for background sync
        if ((this.studentProfile.completedDays || []).length > 0) {
          localStorage.setItem(`advent_6l_pending_sync_${this.studentProfile.name.trim().toLowerCase()}`, "1");
        }
      });

    // Also try restoring from IndexedDB backup if localStorage had nothing
    this.restoreFromIndexedDBIfNeeded(this.studentProfile.name);

    // Update UI
    this.updateStatsUI();
    this.updateAllDaysStatus();

    // Initialize or Update Multiplayer
    if (!this.multiplayer) {
      this.multiplayer = new window.ClassMultiplayer(this.scene3D, this.studentProfile);
      this.scene3D.multiplayer = this.multiplayer;

      this.multiplayer.setupLocalPlayer(0, 14);

      this.multiplayer.onRosterChange = (players) => {
        this.updateOnlineRosterUI(players);
      };

      this.multiplayer.onTaskCelebrate = (data) => {
        this.showToast(`🎉 ${data.name} (${data.avatar}) щойно виконав(ла) завдання ${data.day} грудня! (+${data.xp} XP)`);
        if (window.holidayAudio) window.holidayAudio.playFanfare();
      };

      this.multiplayer.onToast = (text) => {
        this.showToast(text);
      };
    } else {
      this.multiplayer.updateProfile(this.studentProfile);
    }

    const modal = document.getElementById("login-modal");
    if (modal) modal.classList.remove("active");

    this.showToast(`✨ Привіт, ${this.studentProfile.name}! Ласкаво просимо до зимового містечка 6-Л!`);
  }

  saveStudentProfile(syncServer = true) {
    if (!this.studentProfile.name) return;
    const normName = this.studentProfile.name.trim().toLowerCase();
    const key = `advent_6l_profile_${normName}`;
    const pendingKey = `advent_6l_pending_sync_${normName}`;
    try {
      localStorage.setItem(key, JSON.stringify(this.studentProfile));
      localStorage.setItem("advent_6l_active_student", this.studentProfile.name);
    } catch (e) {}

    this.saveToIndexedDB(normName, this.studentProfile);

    if (syncServer) {
      fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.studentProfile)
      })
        .then(res => {
          if (res.ok) {
            localStorage.removeItem(pendingKey);
          } else {
            localStorage.setItem(pendingKey, "1");
          }
        })
        .catch(() => {
          localStorage.setItem(pendingKey, "1");
        });
    }
  }

  flushPendingSync() {
    if (!this.studentProfile || !this.studentProfile.name) return;
    const normName = this.studentProfile.name.trim().toLowerCase();
    const pendingKey = `advent_6l_pending_sync_${normName}`;
    if (localStorage.getItem(pendingKey) === "1") {
      this.saveStudentProfile(true);
    }
  }

  saveToIndexedDB(normName, profileData) {
    if (!window.indexedDB) return;
    try {
      const req = indexedDB.open("Advent6L_DB", 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("profiles")) {
          db.createObjectStore("profiles", { keyPath: "id" });
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        const tx = db.transaction("profiles", "readwrite");
        tx.objectStore("profiles").put({ id: normName, data: profileData });
      };
    } catch (e) {}
  }

  restoreFromIndexedDBIfNeeded(name) {
    if (!window.indexedDB || !name) return;
    const normName = name.trim().toLowerCase();
    try {
      const req = indexedDB.open("Advent6L_DB", 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("profiles")) {
          db.createObjectStore("profiles", { keyPath: "id" });
        }
      };
      req.onsuccess = (e) => {
        const db = e.target.result;
        const tx = db.transaction("profiles", "readonly");
        const getReq = tx.objectStore("profiles").get(normName);
        getReq.onsuccess = () => {
          const rec = getReq.result;
          if (rec && rec.data) {
            const idbDays = rec.data.completedDays || [];
            const curDays = this.studentProfile.completedDays || [];
            const merged = Array.from(new Set([...curDays, ...idbDays]));
            const maxXp = Math.max(this.studentProfile.xp || 0, rec.data.xp || 0);
            if (merged.length > curDays.length || maxXp > (this.studentProfile.xp || 0)) {
              this.studentProfile.completedDays = merged;
              this.studentProfile.xp = maxXp;
              this.saveStudentProfile(true);
              this.updateStatsUI();
              this.updateAllDaysStatus();
            }
          }
        };
      };
    } catch (e) {}
  }

  isDayUnlocked(day) {
    if (this.teacherMode) return true;
    return day <= this.simulatedDay;
  }

  updateAllDaysStatus() {
    const completedSet = new Set(this.studentProfile.completedDays || []);

    for (let day = 1; day <= 31; day++) {
      const unlocked = this.isDayUnlocked(day);
      const completed = completedSet.has(day);

      if (this.scene3D) {
        this.scene3D.updateBoxStatus(day, unlocked, completed);
      }

      const card = document.getElementById(`grid-card-${day}`);
      if (card) {
        card.classList.remove("today", "completed", "locked");
        if (completed) {
          card.classList.add("completed");
          card.querySelector(".card-status-badge").textContent = "✓";
        } else if (unlocked) {
          if (day === this.simulatedDay) {
            card.classList.add("today");
            card.querySelector(".card-status-badge").textContent = "⭐";
          } else {
            card.querySelector(".card-status-badge").textContent = "";
          }
        } else {
          card.classList.add("locked");
          card.querySelector(".card-status-badge").textContent = "🔒";
        }
      }
    }
  }

  build2DGrid() {
    const container = document.getElementById("grid-cards-list");
    if (!container) return;
    container.innerHTML = "";

    ADVENT_DAYS.forEach(d => {
      const card = document.createElement("div");
      card.className = "day-card";
      card.id = `grid-card-${d.day}`;

      card.innerHTML = `
        <span class="card-status-badge"></span>
        <div class="card-num">${d.day}</div>
        <div class="card-emoji">${d.emoji}</div>
        <div class="card-label">${d.title}</div>
      `;

      card.addEventListener("click", () => {
        if (window.holidayAudio) window.holidayAudio.playPop();
        this.toggleView("3d");
        this.scene3D.flyToBox(d.day, () => {
          this.openDayModal(d.day);
        });
      });

      container.appendChild(card);
    });
  }

  getLevelName(xp) {
    if (xp >= 2500) return "Суперзірка 6-Л 🌟";
    if (xp >= 1800) return "Магістр Завірюхи ❄️";
    if (xp >= 1200) return "Сніговий Ніндзя 🥋";
    if (xp >= 700) return "Шкільний Ельф 🧝";
    if (xp >= 300) return "Помічник Санти 🎅";
    return "Сніговичок ⛄";
  }

  updateStatsUI() {
    const streakEl = document.getElementById("streak-count");
    if (streakEl) {
      streakEl.textContent = `${(this.studentProfile.completedDays || []).length} / 31`;
    }

    const xpEl = document.getElementById("xp-count");
    if (xpEl) {
      xpEl.textContent = `${this.studentProfile.xp || 0} XP`;
    }

    const levelEl = document.getElementById("level-name");
    if (levelEl) {
      levelEl.textContent = this.getLevelName(this.studentProfile.xp || 0);
    }

    const studentBtn = document.getElementById("btn-student-profile");
    if (studentBtn) {
      const name = this.studentProfile.name || "Учень";
      const shortName = name.length > 12 ? name.substring(0, 11) + '…' : name;
      studentBtn.innerHTML = `<span>${this.studentProfile.avatar || "👤"} ${shortName}</span>`;
    }
  }

  updateOnlineRosterUI(players) {
    const countEl = document.getElementById("online-counter");
    if (countEl) {
      countEl.textContent = `${players.length} у містечку`;
    }

    const drawerList = document.getElementById("online-classmates-list");
    if (drawerList) {
      drawerList.innerHTML = "";
      players.forEach(p => {
        const item = document.createElement("div");
        item.className = "classmate-item";
        item.innerHTML = `
          <div class="cm-avatar">${p.avatar || "⭐"}</div>
          <div class="cm-info">
            <div class="cm-name">${p.name}</div>
            <div class="cm-stats">${p.completedCount || 0} виконано</div>
          </div>
        `;
        drawerList.appendChild(item);
      });
    }
  }

  openDayModal(day) {
    this.activeDay = day;
    const dayData = ADVENT_DAYS.find(d => d.day === day);
    if (!dayData) return;

    const modal = document.getElementById("day-modal");
    const isUnlocked = this.isDayUnlocked(day);
    const isCompleted = (this.studentProfile.completedDays || []).includes(day);

    if (window.holidayAudio) {
      window.holidayAudio.playGiftOpen();
    }

    document.getElementById("modal-day-num").textContent = `ДЕНЬ ${day}`;
    document.getElementById("modal-category").textContent = dayData.category;
    document.getElementById("modal-xp-badge").textContent = `+${dayData.xp} XP`;
    document.getElementById("modal-title").textContent = `${dayData.emoji} ${dayData.title}`;

    const unlockedContent = document.getElementById("modal-unlocked-content");
    const lockedContent = document.getElementById("modal-locked-content");

    if (isUnlocked) {
      unlockedContent.style.display = "flex";
      lockedContent.style.display = "none";

      document.getElementById("modal-task-text").textContent = dayData.task;
      document.getElementById("modal-elf-tip").textContent = dayData.elfTip;
      document.getElementById("modal-joke-text").textContent = dayData.joke;

      const completeBtn = document.getElementById("modal-btn-complete");
      if (isCompleted) {
        completeBtn.classList.add("is-done");
        completeBtn.innerHTML = `<span>✓ Завдання виконано!</span>`;
      } else {
        completeBtn.classList.remove("is-done");
        completeBtn.innerHTML = `<span>🎉 Я виконав(ла) це завдання! (+${dayData.xp} XP)</span>`;
      }
    } else {
      unlockedContent.style.display = "none";
      lockedContent.style.display = "block";
      document.getElementById("locked-day-text").textContent =
        `Цей день ще не настав! Зачекай до ${day} грудня. А поки що виконуй попередні завдання разом із 6-Л!`;
    }

    modal.classList.add("active");
  }

  closeModals() {
    document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("active"));
  }

  markDayComplete(day) {
    if (!this.studentProfile.completedDays) this.studentProfile.completedDays = [];
    if (this.studentProfile.completedDays.includes(day)) return;

    const dayData = ADVENT_DAYS.find(d => d.day === day);
    if (!dayData) return;

    this.studentProfile.completedDays.push(day);
    this.studentProfile.xp = (this.studentProfile.xp || 0) + dayData.xp;

    this.saveStudentProfile(true);

    if (window.holidayAudio) {
      window.holidayAudio.playSuccess();
    }

    if (typeof confetti === "function") {
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.6 }
      });
    }

    // Broadcast through multiplayer to all classmates!
    if (this.multiplayer) {
      this.multiplayer.sendTaskComplete(day, dayData.xp);
      if (this.multiplayer.localPlayerMesh) {
        this.multiplayer.celebratePlayer(this.multiplayer.localPlayerMesh);
      }
    }

    this.updateStatsUI();
    this.updateAllDaysStatus();
    this.checkAchievements();

    const completeBtn = document.getElementById("modal-btn-complete");
    if (completeBtn) {
      completeBtn.classList.add("is-done");
      completeBtn.innerHTML = `<span>✓ Чудово! Завдання зараховано!</span>`;
    }

    this.showToast(`🎉 Молодець, ${this.studentProfile.name}! Отримано +${dayData.xp} XP!`);
  }

  checkAchievements() {
    ACHIEVEMENTS.forEach(ach => {
      let isUnlocked = false;
      const count = (this.studentProfile.completedDays || []).length;
      if (ach.req && count >= ach.req) isUnlocked = true;
      if (ach.reqDay && (this.studentProfile.completedDays || []).includes(ach.reqDay)) isUnlocked = true;

      const key = `advent_6l_ach_${this.studentProfile.name}_${ach.id}`;
      if (isUnlocked && !localStorage.getItem(key)) {
        localStorage.setItem(key, "unlocked");
        setTimeout(() => {
          if (window.holidayAudio) window.holidayAudio.playFanfare();
          this.showToast(`🏆 Досягнення розблоковано: ${ach.title}`);
        }, 600);
      }
    });
  }

  toggleView(targetView) {
    this.currentView = targetView || (this.currentView === "3d" ? "2d" : "3d");
    const gridContainer = document.getElementById("grid-view-container");
    const viewBtnText = document.getElementById("view-btn-text");

    if (this.currentView === "2d") {
      gridContainer.classList.add("active");
      if (viewBtnText) viewBtnText.textContent = "3D Світ 🌐";
    } else {
      gridContainer.classList.remove("active");
      if (viewBtnText) viewBtnText.textContent = "Список 📋";
      if (this.scene3D) this.scene3D.onWindowResize();
    }
  }

  toggleDayNight() {
    this.isNightMode = !this.isNightMode;
    if (this.scene3D) {
      this.scene3D.setDayNightMode(this.isNightMode);
    }
    const btn = document.getElementById("btn-daynight");
    if (btn) {
      btn.innerHTML = this.isNightMode ? "<span>🌙 Сутінки</span>" : "<span>☀️ День</span>";
    }
    this.showToast(this.isNightMode ? "🌌 Увімкнено зимові сутінки" : "☀️ Увімкнено сонячний зимовий день");
  }

  showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3500);
  }

  setupEventListeners() {
    // Modal Close
    document.querySelectorAll(".modal-close-btn").forEach(btn => {
      btn.addEventListener("click", () => this.closeModals());
    });

    document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) this.closeModals();
      });
    });

    // Avatar, Hat & Color selector chips in Login Modal
    let selectedAvatar = this.studentProfile.avatar || "🦊";
    let selectedColor = this.studentProfile.color || "#3b82f6";
    let selectedHat = this.studentProfile.hat || "santa";

    const syncAppearanceModal = () => {
      selectedAvatar = this.studentProfile.avatar || "🦊";
      selectedColor = this.studentProfile.color || "#3b82f6";
      selectedHat = this.studentProfile.hat || "santa";

      document.querySelectorAll(".avatar-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-avatar") === selectedAvatar);
      });
      document.querySelectorAll(".hat-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-hat") === selectedHat);
      });
      document.querySelectorAll(".color-swatch").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-color") === selectedColor);
      });
    };

    // Student Profile Change Button
    const studentBtn = document.getElementById("btn-student-profile");
    if (studentBtn) {
      studentBtn.addEventListener("click", () => {
        document.getElementById("student-name-input").value = this.studentProfile.name || "";
        syncAppearanceModal();
        this.showLoginModal();
      });
    }

    document.querySelectorAll(".avatar-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".avatar-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        selectedAvatar = chip.getAttribute("data-avatar");
      });
    });

    document.querySelectorAll(".hat-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".hat-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        selectedHat = chip.getAttribute("data-hat") || "santa";
      });
    });

    document.querySelectorAll(".color-swatch").forEach(swatch => {
      swatch.addEventListener("click", () => {
        document.querySelectorAll(".color-swatch").forEach(c => c.classList.remove("active"));
        swatch.classList.add("active");
        selectedColor = swatch.getAttribute("data-color") || "#3b82f6";
      });
    });

    // Auto-start festive New Year background music on first user interaction
    const autoStartMusicOnce = () => {
      if (window.holidayAudio && window.holidayAudio.tryAutoStartMusic()) {
        const musicBtn = document.getElementById("btn-music");
        if (musicBtn) musicBtn.innerHTML = "<span>🎵 Мелодія: Грає</span>";
      }
      document.removeEventListener("pointerdown", autoStartMusicOnce);
    };
    document.addEventListener("pointerdown", autoStartMusicOnce, { once: true });

    // Save Student Login
    const saveLoginBtn = document.getElementById("btn-save-login");
    const nameInput = document.getElementById("student-name-input");
    const submitLogin = () => {
      const name = (nameInput.value || "").trim();
      if (!name) {
        alert("Будь ласка, введи своє ім'я або прізвище!");
        return;
      }
      this.loadStudentProfile(name, {
        avatar: selectedAvatar,
        color: selectedColor,
        hat: selectedHat
      });
      if (window.holidayAudio && window.holidayAudio.tryAutoStartMusic()) {
        const musicBtn = document.getElementById("btn-music");
        if (musicBtn) musicBtn.innerHTML = "<span>🎵 Мелодія: Грає</span>";
      }
    };
    if (saveLoginBtn) {
      saveLoginBtn.addEventListener("click", submitLogin);
    }
    if (nameInput) {
      nameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitLogin();
      });
    }

    // Complete Day Button
    const completeBtn = document.getElementById("modal-btn-complete");
    if (completeBtn) {
      completeBtn.addEventListener("click", () => {
        if (this.activeDay) {
          this.markDayComplete(this.activeDay);
        }
      });
    }

    // Share Button
    const shareBtn = document.getElementById("modal-btn-share");
    if (shareBtn) {
      shareBtn.addEventListener("click", () => {
        if (!this.activeDay) return;
        const d = ADVENT_DAYS.find(item => item.day === this.activeDay);
        if (!d) return;
        const text = `🎄 6-Л «Майбутні зірочки» | День ${d.day}: "${d.title}"!\nЗавдання: ${d.task}\nВиконуй разом з нами! ❄️`;
        if (navigator.clipboard) {
          navigator.clipboard.writeText(text).then(() => {
            this.showToast("📋 Скопійовано! Надішли у класний чат 6-Л!");
          });
        }
      });
    }

    // View toggle
    const viewBtn = document.getElementById("btn-toggle-view");
    if (viewBtn) {
      viewBtn.addEventListener("click", () => this.toggleView());
    }

    // Day/Night toggle
    const dayNightBtn = document.getElementById("btn-daynight");
    if (dayNightBtn) {
      dayNightBtn.addEventListener("click", () => this.toggleDayNight());
    }

    // Sound toggle
    const soundBtn = document.getElementById("btn-sound");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => {
        if (window.holidayAudio) {
          const enabled = window.holidayAudio.toggleSound();
          soundBtn.innerHTML = enabled ? "<span>🔊 Звук: Увімк</span>" : "<span>🔇 Звук: Вимк</span>";
          this.showToast(enabled ? "🔊 Звуки увімкнено" : "🔇 Звуки вимкнено");
        }
      });
    }

    // Music toggle
    const musicBtn = document.getElementById("btn-music");
    if (musicBtn) {
      musicBtn.addEventListener("click", () => {
        if (window.holidayAudio) {
          const playing = window.holidayAudio.toggleMusic();
          musicBtn.innerHTML = playing ? "<span>🎵 Мелодія: Грає</span>" : "<span>🎵 Музика: Пауза</span>";
          this.showToast(playing ? "🎵 Грає Jingle Bells!" : "⏸️ Музику зупинено");
        }
      });
    }

    // Online Classmates Pill Click -> Open Roster Modal
    const onlinePill = document.getElementById("online-pill-btn");
    if (onlinePill) {
      onlinePill.addEventListener("click", () => {
        document.getElementById("online-modal").classList.add("active");
      });
    }

    // Achievements Dialog
    const achBtn = document.getElementById("btn-achievements");
    if (achBtn) {
      achBtn.addEventListener("click", () => {
        this.renderAchievementsModal();
        document.getElementById("achievements-modal").classList.add("active");
      });
    }

    // Leaderboard Dialog
    const leaderBtn = document.getElementById("btn-leaderboard");
    if (leaderBtn) {
      leaderBtn.addEventListener("click", () => {
        this.renderLeaderboardModal();
        document.getElementById("leaderboard-modal").classList.add("active");
      });
    }

    // Teacher Dialog
    const teacherBtn = document.getElementById("btn-teacher-mode");
    if (teacherBtn) {
      teacherBtn.addEventListener("click", () => {
        document.getElementById("teacher-toggle-input").checked = this.teacherMode;
        document.getElementById("sim-day-slider").value = this.simulatedDay;
        document.getElementById("sim-day-display").textContent = `${this.simulatedDay} грудня`;
        document.getElementById("teacher-modal").classList.add("active");
      });
    }

    const teacherInput = document.getElementById("teacher-toggle-input");
    if (teacherInput) {
      teacherInput.addEventListener("change", (e) => {
        this.teacherMode = e.target.checked;
        localStorage.setItem("advent_6l_teacher_mode", this.teacherMode.toString());
        this.updateAllDaysStatus();
        this.showToast(this.teacherMode ? "🎓 Режим вчителя: всі 31 день відкрито!" : "🔒 Звичайний режим календаря");
      });
    }

    const simSlider = document.getElementById("sim-day-slider");
    if (simSlider) {
      simSlider.addEventListener("input", (e) => {
        this.simulatedDay = parseInt(e.target.value, 10);
        document.getElementById("sim-day-display").textContent = `${this.simulatedDay} грудня`;
        this.updateAllDaysStatus();
      });
    }

    // Reset Progress for current student
    const resetBtn = document.getElementById("btn-reset-progress");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (confirm(`Скинути виконані дні для учня "${this.studentProfile.name}"?`)) {
          this.studentProfile.completedDays = [];
          this.studentProfile.xp = 0;
          this.saveStudentProfile(true);
          this.updateStatsUI();
          this.updateAllDaysStatus();
          this.closeModals();
          this.showToast("🔄 Прогрес оновлено!");
        }
      });
    }

    // Jump to Today
    const todayBtn = document.getElementById("btn-fly-today");
    if (todayBtn) {
      todayBtn.addEventListener("click", () => {
        if (this.currentView === "2d") this.toggleView("3d");
        this.scene3D.flyToBox(this.simulatedDay, () => {
          this.openDayModal(this.simulatedDay);
        });
      });
    }
  }

  renderAchievementsModal() {
    const list = document.getElementById("achievements-list");
    if (!list) return;
    list.innerHTML = "";

    const completed = this.studentProfile.completedDays || [];
    ACHIEVEMENTS.forEach(ach => {
      let isUnlocked = false;
      if (ach.req && completed.length >= ach.req) isUnlocked = true;
      if (ach.reqDay && completed.includes(ach.reqDay)) isUnlocked = true;

      const card = document.createElement("div");
      card.className = `achievement-card ${isUnlocked ? "unlocked" : ""}`;
      card.innerHTML = `
        <div class="ach-icon">${isUnlocked ? "🏆" : "🔒"}</div>
        <div class="ach-info">
          <h4>${ach.title}</h4>
          <p>${ach.desc}</p>
        </div>
      `;
      list.appendChild(card);
    });
  }

  renderLeaderboardModal() {
    const list = document.getElementById("leaderboard-stars-list");
    if (!list) return;
    list.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--text-muted);">Завантаження зірочок 6-Л...</div>`;

    fetch('/api/leaderboard')
      .then(res => res.json())
      .then(data => {
        if (data && data.leaderboard && data.leaderboard.length > 0) {
          list.innerHTML = "";
          data.leaderboard.forEach((item, index) => {
            const row = document.createElement("div");
            row.className = "leader-row";
            const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}.`;
            row.innerHTML = `
              <div class="leader-rank">${medal}</div>
              <div class="leader-avatar">${item.avatar || "⭐"}</div>
              <div class="leader-name">${item.name}</div>
              <div class="leader-xp">${item.xp || 0} XP</div>
            `;
            list.appendChild(row);
          });
        } else {
          list.innerHTML = `<div style="text-align:center; padding: 20px; color: var(--text-muted);">Будь першим, хто виконає завдання! ❄️</div>`;
        }
      })
      .catch(() => {
        list.innerHTML = `<div style="text-align:center; padding: 20px; color: var(--text-muted);">Ви в автономному режимі. Твій результат: ${this.studentProfile.xp} XP!</div>`;
      });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.adventApp = new AdventApp();
});
