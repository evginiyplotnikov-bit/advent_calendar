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
      outfit: "classic",
      pants: "classic",
      completedDays: [],
      xp: 0
    };

    this.teacherMode = false;
    this.isNightMode = true;
    this.currentView = "3d";
    this.scene3D = null;
    this.multiplayer = null;
    this.activeDay = null;
    this.pendingProofDataUrl = null;
    this.pendingProofFile = null;
    this.pendingProofObjectUrl = null;
    this.pendingProofType = null;
    this.mySubmissions = {};
    this.adminPin = sessionStorage.getItem("advent_admin_pin") || "";
    this.serverTimeBase = null;
    this.clientPerfBase = null;
    this.realKyivAdventDay = 0;

    // Date in December
    const now = new Date();
    this.currentDecemberDay = now.getMonth() === 11 ? Math.min(31, Math.max(1, now.getDate())) : 1;
    this.simulatedDay = this.currentDecemberDay;

    this.init();
  }

  init() {
    // 0. Fetch real-time server Kyiv date & dynamic tasks
    this.fetchServerTime();
    this.fetchTasks(() => this.initTaskEditor());

    // 1. Initialize 3D Scene
    this.scene3D = new window.AdventScene3D("scene3d-container", (day) => {
      this.openDayModal(day);
    });

    // 2. Setup Terrain Click for Moving Avatar, Player Click & Attraction Rides
    this.selectedInteractionTarget = null;
    this.activeRide = null;
    this.scene3D.onTerrainClick = (x, z) => {
      this.closePlayerActionMenu();
      if (this.activeRide) {
        this.leaveAttraction({ skipMove: true });
      }
      if (this.multiplayer) {
        this.multiplayer.sendMove(x, z);
      }
    };
    this.scene3D.onPlayerClick = (hitPlayer, clientX, clientY) => {
      this.openPlayerActionMenu(hitPlayer, clientX, clientY);
    };
    this.scene3D.onAttractionClick = (att) => {
      this.closePlayerActionMenu();
      this.enterAttraction(att);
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
    window.addEventListener("resize", () => {
      if (this.currentView === "2d") {
        this.syncGridTopPadding();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        this.flushPendingSync();
        this.fetchTasks();
      }
    });

    // 7. Update days & start Kyiv midnight countdown timer
    this.updateAllDaysStatus();
    this.startCountdownTimer();
  }

  fetchServerTime() {
    fetch('/api/time')
      .then(r => r.json())
      .then(data => {
        if (data.success && data.kyiv) {
          this.applyServerKyivTime(data.kyiv);
        }
      })
      .catch(() => {});
  }

  applyServerKyivTime(kyiv) {
    this.serverTimeBase = kyiv.timestamp;
    this.clientPerfBase = performance.now();
    this.realKyivAdventDay = kyiv.activeAdventDay || 0;
    this.simulatedDay = this.realKyivAdventDay;
    this.updateAllDaysStatus();
    this.updateCountdownUI();
  }

  getRealKyivParts() {
    const nowMs = (this.serverTimeBase && this.clientPerfBase)
      ? (this.serverTimeBase + (performance.now() - this.clientPerfBase))
      : Date.now();
    const currentRealTime = new Date(nowMs);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Kyiv',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23'
    });
    const parts = formatter.formatToParts(currentRealTime);
    const p = {};
    parts.forEach(({ type, value }) => { p[type] = parseInt(value, 10); });
    if (p.hour === 24) p.hour = 0;
    return p;
  }

  getRealKyivActiveDay() {
    if (this.serverTimeBase && this.clientPerfBase) {
      const p = this.getRealKyivParts();
      if (p.year > 2026 || (p.year === 2026 && p.month === 12)) {
        return Math.min(31, Math.max(1, p.day));
      } else if (p.month === 12) {
        return Math.min(31, Math.max(1, p.day));
      }
      return 0; // Not December yet!
    }
    return this.realKyivAdventDay || 0;
  }

  _formatHMS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    const pad = n => String(n).padStart(2, '0');
    return `${pad(h)}:${pad(m)}:${pad(sec)}`;
  }

  startCountdownTimer() {
    if (this._countdownInterval) clearInterval(this._countdownInterval);
    this._lastTickAdventDay = this.getRealKyivActiveDay();
    this.updateCountdownUI();
    this._countdownInterval = setInterval(() => this.updateCountdownUI(), 1000);
  }

  updateCountdownUI() {
    const p = this.getRealKyivParts();
    const activeDay = (p.year > 2026 || p.month === 12) ? Math.min(31, Math.max(1, p.day)) : 0;

    // Detect Kyiv midnight rollover (00:00) while tab is open
    if (this.serverTimeBase && this._lastTickAdventDay !== undefined && activeDay !== this._lastTickAdventDay) {
      this._lastTickAdventDay = activeDay;
      this.realKyivAdventDay = activeDay;
      if (!this.teacherMode) this.simulatedDay = activeDay;
      this.updateAllDaysStatus();
      this.fetchServerTime();
      if (this.activeDay && document.getElementById("day-modal")?.classList.contains("active")) {
        this.openDayModal(this.activeDay);
      }
      if (activeDay >= 1) {
        this.showToast(`🎉 Настав День ${activeDay}! Новий святковий подарунок відкрито!`);
      }
    } else if (this.serverTimeBase) {
      this._lastTickAdventDay = activeDay;
    }

    const secsElapsedToday = (p.hour % 24) * 3600 + p.minute * 60 + p.second;
    const secsLeftToday = Math.max(0, 86400 - secsElapsedToday);
    const formatted = this._formatHMS(secsLeftToday);
    const isUrgent = activeDay > 0 && secsLeftToday <= 3600;

    const pill = document.getElementById("countdown-pill");
    const labelEl = document.getElementById("countdown-label");
    const timerEl = document.getElementById("countdown-timer");

    if (labelEl) {
      labelEl.textContent = activeDay > 0 ? `День ${activeDay} • ще:` : "До старту:";
    }
    if (timerEl) {
      timerEl.textContent = formatted;
    }
    if (pill) {
      pill.classList.toggle("urgent", isUrgent);
    }

    const dayModal = document.getElementById("day-modal");
    if (dayModal && dayModal.classList.contains("active") && this.activeDay) {
      this.updateModalCountdown(this.activeDay, formatted, activeDay, isUrgent);
    }
  }

  updateModalCountdown(day, formattedStr = null, activeDayOverride = null, isUrgentOverride = null) {
    const bar = document.getElementById("modal-day-countdown");
    if (!bar) return;

    const p = this.getRealKyivParts();
    const activeDay = activeDayOverride !== null
      ? activeDayOverride
      : ((p.year > 2026 || p.month === 12) ? Math.min(31, Math.max(1, p.day)) : 0);
    const secsLeft = Math.max(0, 86400 - ((p.hour % 24) * 3600 + p.minute * 60 + p.second));
    const formatted = formattedStr || this._formatHMS(secsLeft);
    const isUrgent = isUrgentOverride !== null ? isUrgentOverride : (activeDay > 0 && secsLeft <= 3600);

    const isCompleted = (this.studentProfile.completedDays || []).includes(day);
    const sub = this.mySubmissions ? this.mySubmissions[day] : null;
    const isApproved = isCompleted || (sub && sub.status === "approved");

    if (activeDay > 0 && day === activeDay && !isApproved) {
      bar.style.display = "flex";
      bar.classList.toggle("urgent", isUrgent);
      bar.textContent = `⏳ Залишилось до 00:00 (Київ), щоб здати День ${day}: ${formatted}`;
    } else {
      bar.style.display = "none";
      bar.classList.remove("urgent");
    }
  }

  fetchTasks(onDone = null) {
    fetch(`/api/tasks?_=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.tasks) && data.tasks.length > 0) {
          this.applyUpdatedTasks(data.tasks);
          if (typeof onDone === 'function') onDone(data.tasks);
        }
      })
      .catch(() => {});
  }

  applyUpdatedTasks(tasks) {
    if (!Array.isArray(tasks) || tasks.length === 0) return;
    window.ADVENT_DAYS = tasks;
    this.build2DGrid();
    this.updateAllDaysStatus();

    const select = document.getElementById("admin-task-day-select");
    if (select && select.options.length > 0) {
      Array.from(select.options).forEach(opt => {
        const dNum = parseInt(opt.value, 10);
        const found = tasks.find(item => item.day === dNum);
        if (found) opt.textContent = `День ${dNum}: ${found.title}`;
      });
    }

    const dayModal = document.getElementById("day-modal");
    if (dayModal && dayModal.classList.contains("active") && this.activeDay) {
      const updatedDay = tasks.find(d => d.day === this.activeDay);
      if (updatedDay) {
        this.renderDayModalTaskFields(updatedDay);
      }
    }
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
      outfit: "classic",
      pants: "classic",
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
      if (overrides.outfit) profileData.outfit = overrides.outfit;
      if (overrides.pants) profileData.pants = overrides.pants;
    }

    this.studentProfile = profileData;
    localStorage.setItem("advent_6l_active_student", this.studentProfile.name);
    if (overrides) {
      this.saveStudentProfile(true);
    }

    // Also fetch from server API if online, and auto-restore if Render slept & reset its disk
    fetch(`/api/profile?name=${encodeURIComponent(this.studentProfile.name)}&_=${Date.now()}`, { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data && data.profile) {
          const serverDays = (data.profile.completedDays || []).slice().sort((a, b) => a - b);
          const localDays = this.studentProfile.completedDays || [];
          const serverEdited = data.profile.adminEditedAt || "";
          const localEdited = this.studentProfile.adminEditedAt || "";

          let finalDays;
          let finalXp;
          let serverNeedsUpdate = false;

          if (serverEdited && (!localEdited || serverEdited > localEdited)) {
            // Respect authoritative teacher edit (even if days were removed or XP lowered)
            finalDays = serverDays;
            finalXp = data.profile.xp || 0;
            this.studentProfile.adminEditedAt = serverEdited;
          } else {
            finalDays = Array.from(new Set([...localDays, ...serverDays])).sort((a, b) => a - b);
            finalXp = Math.max(this.studentProfile.xp || 0, data.profile.xp || 0);
            serverNeedsUpdate = finalDays.length > serverDays.length || finalXp > (data.profile.xp || 0);
          }

          this.studentProfile.completedDays = finalDays;
          this.studentProfile.xp = finalXp;
          if (!overrides) {
            if (data.profile.avatar) this.studentProfile.avatar = data.profile.avatar;
            if (data.profile.color) this.studentProfile.color = data.profile.color;
            if (data.profile.hat) this.studentProfile.hat = data.profile.hat;
            if (data.profile.outfit) this.studentProfile.outfit = data.profile.outfit;
            if (data.profile.pants) this.studentProfile.pants = data.profile.pants;
            if (this.multiplayer) this.multiplayer.updateProfile(this.studentProfile);
          }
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

      this.multiplayer.onServerTime = (kyiv) => {
        this.applyServerKyivTime(kyiv);
      };

      this.multiplayer.onTasksUpdated = (tasks, silent = false) => {
        if (Array.isArray(tasks) && tasks.length > 0) {
          this.applyUpdatedTasks(tasks);
          const adminModal = document.getElementById("admin-modal");
          const viewTasks = document.getElementById("admin-view-tasks");
          if (!adminModal || !adminModal.classList.contains("active") || !viewTasks || viewTasks.style.display === "none") {
            this.initTaskEditor();
          }
          if (!silent) {
            this.showToast("✨ Завдання оновлено вчителем!");
          }
        }
      };

      this.multiplayer.onSubmissionReviewed = (msg) => {
        if (!msg || !msg.studentName || !this.studentProfile.name) return;
        if (msg.studentName.toLowerCase() !== this.studentProfile.name.trim().toLowerCase()) return;

        this.mySubmissions[msg.day] = {
          day: msg.day,
          status: msg.status,
          rejectReason: msg.rejectReason || ""
        };

        if (msg.status === "approved") {
          if (Array.isArray(msg.completedDays)) {
            this.studentProfile.completedDays = msg.completedDays;
          } else if (!this.studentProfile.completedDays.includes(msg.day)) {
            this.studentProfile.completedDays.push(msg.day);
          }
          if (typeof msg.totalXp === "number") {
            this.studentProfile.xp = msg.totalXp;
          } else {
            this.studentProfile.xp = (this.studentProfile.xp || 0) + (msg.xp || 50);
          }
          this.saveStudentProfile(false);
          this.updateStatsUI();
          this.updateAllDaysStatus();
          this.checkAchievements();

          if (window.holidayAudio) window.holidayAudio.playSuccess();
          if (typeof confetti === "function") {
            confetti({ particleCount: 140, spread: 85, origin: { y: 0.6 } });
          }
          this.showToast(`🏆 Адмін підтвердив День ${msg.day}! Нагорода +${msg.xp} XP видана!`);
        } else if (msg.status === "rejected") {
          this.updateAllDaysStatus();
          this.showToast(`❌ Звіт за День ${msg.day} відхилено: ${msg.rejectReason || "спробуй ще раз"}`);
        }

        if (this.activeDay === msg.day && document.getElementById("day-modal").classList.contains("active")) {
          this.openDayModal(msg.day);
        }
      };

      this.multiplayer.onNewSubmission = (msg) => {
        const adminModal = document.getElementById("admin-modal");
        if (adminModal && adminModal.classList.contains("active") && this.adminPin) {
          this.loadAdminSubmissions();
        }
        if (this.adminPin) {
          const icon = msg.mediaType === 'video' ? '🎬 Новий відео-звіт' : '📸 Новий звіт';
          this.showToast(`${icon} від ${msg.studentName} (День ${msg.day})!`);
        }
      };

      this.multiplayer.onPlayerInteract = (msg) => {
        this.handlePlayerInteractEvent(msg);
      };

      this.multiplayer.onPlayerRide = (msg) => {
        this.handlePlayerRideEvent(msg);
      };

      this.multiplayer.onProfileAwarded = (msg) => {
        if (!msg || !msg.studentName || !this.studentProfile.name) return;
        if (msg.studentName.toLowerCase() !== this.studentProfile.name.trim().toLowerCase()) return;

        if (Array.isArray(msg.completedDays)) {
          this.studentProfile.completedDays = msg.completedDays;
        }
        if (typeof msg.totalXp === "number") {
          this.studentProfile.xp = msg.totalXp;
        }
        if (msg.day) {
          this.mySubmissions[msg.day] = { day: msg.day, status: "approved", rejectReason: "" };
        }
        this.saveStudentProfile(false);
        this.updateStatsUI();
        this.updateAllDaysStatus();
        this.checkAchievements();

        if (window.holidayAudio) window.holidayAudio.playSuccess();
        if (typeof confetti === "function") {
          confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
        }
        const dayPart = msg.day ? ` за День ${msg.day}` : "";
        this.showToast(`⭐ Вчитель нарахував тобі +${msg.xp || 50} XP${dayPart}!`);

        if (msg.day && this.activeDay === msg.day && document.getElementById("day-modal")?.classList.contains("active")) {
          this.openDayModal(msg.day);
        }
      };

      this.multiplayer.onProfileUpdated = (msg) => {
        if (!msg || !msg.studentName || !this.studentProfile.name) return;
        if (msg.studentName.toLowerCase() !== this.studentProfile.name.trim().toLowerCase()) return;

        if (Array.isArray(msg.completedDays)) {
          this.studentProfile.completedDays = msg.completedDays.slice().sort((a, b) => a - b);
        }
        if (typeof msg.xp === "number") {
          this.studentProfile.xp = msg.xp;
        }
        if (msg.adminEditedAt) {
          this.studentProfile.adminEditedAt = msg.adminEditedAt;
        }
        this.saveStudentProfile(false);
        this.updateStatsUI();
        this.updateAllDaysStatus();
        this.checkAchievements();
        this.showToast(`⭐ Вчитель оновив твій профіль: ${this.studentProfile.xp} XP, днів: ${this.studentProfile.completedDays.length}/31`);
      };
    } else {
      this.multiplayer.updateProfile(this.studentProfile);
    }

    this.fetchMySubmissions();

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
            const curEdited = this.studentProfile.adminEditedAt || "";
            const idbEdited = rec.data.adminEditedAt || "";
            if (curEdited && (!idbEdited || curEdited > idbEdited)) {
              return;
            }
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
    return day <= this.getRealKyivActiveDay();
  }

  isDayMissed(day) {
    if (this.teacherMode) return false;
    const activeReal = this.getRealKyivActiveDay();
    if (activeReal <= 0 || day >= activeReal) return false;
    const completedSet = new Set(this.studentProfile.completedDays || []);
    if (completedSet.has(day)) return false;
    const sub = this.mySubmissions ? this.mySubmissions[day] : null;
    if (sub && (sub.status === "approved" || sub.status === "pending")) return false;
    return true;
  }

  updateAllDaysStatus() {
    const completedSet = new Set(this.studentProfile.completedDays || []);
    const activeReal = this.getRealKyivActiveDay();
    const todayNum = this.teacherMode ? this.simulatedDay : activeReal;

    for (let day = 1; day <= 31; day++) {
      const unlocked = this.isDayUnlocked(day);
      const completed = completedSet.has(day);
      const sub = this.mySubmissions ? this.mySubmissions[day] : null;
      const isPending = Boolean(sub && sub.status === "pending");
      const missed = this.isDayMissed(day);

      if (this.scene3D) {
        this.scene3D.updateBoxStatus(day, unlocked, completed, missed, isPending);
      }

      const card = document.getElementById(`grid-card-${day}`);
      if (card) {
        card.classList.remove("today", "completed", "locked", "missed");
        if (completed) {
          card.classList.add("completed");
          card.querySelector(".card-status-badge").textContent = "✓";
        } else if (isPending) {
          card.classList.add("today");
          card.querySelector(".card-status-badge").textContent = "⏳";
        } else if (missed) {
          card.classList.add("missed");
          card.querySelector(".card-status-badge").textContent = "⌛";
        } else if (unlocked) {
          if (day === todayNum) {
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

    (window.ADVENT_DAYS || []).forEach(d => {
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

  renderDayModalTaskFields(dayData) {
    if (!dayData) return;
    document.getElementById("modal-day-num").textContent = `ДЕНЬ ${dayData.day}`;
    document.getElementById("modal-category").textContent = dayData.category;
    document.getElementById("modal-xp-badge").textContent = `+${dayData.xp} XP`;
    document.getElementById("modal-title").textContent = `${dayData.emoji} ${dayData.title}`;
    document.getElementById("modal-task-text").textContent = dayData.task;
    document.getElementById("modal-elf-tip").textContent = dayData.elfTip;
    document.getElementById("modal-joke-text").textContent = dayData.joke;
  }

  _clearPendingProofMedia() {
    this.pendingProofDataUrl = null;
    this.pendingProofFile = null;
    this.pendingProofType = null;
    if (this.pendingProofObjectUrl) {
      try { URL.revokeObjectURL(this.pendingProofObjectUrl); } catch {}
      this.pendingProofObjectUrl = null;
    }
    const proofInput = document.getElementById("modal-proof-input");
    const previewWrap = document.getElementById("proof-preview-wrap");
    const previewImg = document.getElementById("proof-preview-img");
    const previewVideo = document.getElementById("proof-preview-video");
    const fileBadge = document.getElementById("proof-file-badge");
    if (proofInput) proofInput.value = "";
    if (previewWrap) previewWrap.style.display = "none";
    if (previewImg) { previewImg.src = ""; previewImg.style.display = "none"; }
    if (previewVideo) {
      try { previewVideo.pause(); } catch {}
      previewVideo.removeAttribute("src");
      previewVideo.load();
      previewVideo.style.display = "none";
    }
    if (fileBadge) { fileBadge.textContent = ""; fileBadge.style.display = "none"; }
  }

  openDayModal(day) {
    this.activeDay = day;
    const dayData = (window.ADVENT_DAYS || []).find(d => d.day === day);
    if (!dayData) return;

    const modal = document.getElementById("day-modal");
    const isUnlocked = this.isDayUnlocked(day);
    const isCompleted = (this.studentProfile.completedDays || []).includes(day);

    if (window.holidayAudio) {
      window.holidayAudio.playGiftOpen();
    }

    this.renderDayModalTaskFields(dayData);

    const unlockedContent = document.getElementById("modal-unlocked-content");
    const lockedContent = document.getElementById("modal-locked-content");

    if (isUnlocked) {
      unlockedContent.style.display = "flex";
      lockedContent.style.display = "none";
      this.updateModalCountdown(day);

      // Also sync latest tasks from server in case WebSocket slept on mobile
      this.fetchTasks();

      // Reset proof picker state safely (revoking any previous ObjectURL)
      this._clearPendingProofMedia();
      const pickerArea = document.getElementById("proof-picker-area");
      const statusBanner = document.getElementById("proof-status-banner");
      const completeBtn = document.getElementById("modal-btn-complete");
      const commentField = document.getElementById("modal-proof-comment");
      if (commentField) commentField.value = "";

      const sub = this.mySubmissions[day];
      const activeReal = this.getRealKyivActiveDay();
      const isPastDay = !this.teacherMode && activeReal > 0 && day < activeReal;
      const isMissed = this.isDayMissed(day);
      completeBtn.classList.remove("is-done", "is-pending", "is-missed");

      if (isCompleted || (sub && sub.status === "approved")) {
        if (pickerArea) pickerArea.style.display = "none";
        if (statusBanner) {
          statusBanner.style.display = "block";
          statusBanner.className = "proof-status-banner approved";
          statusBanner.textContent = "✅ Звіт підтверджено адміном! Нагороду (+XP) видано.";
        }
        completeBtn.disabled = true;
        completeBtn.classList.add("is-done");
        completeBtn.innerHTML = `<span>✓ Завдання виконано! Нагороду видано</span>`;
      } else if (sub && sub.status === "pending") {
        if (pickerArea) pickerArea.style.display = isPastDay ? "none" : "flex";
        if (commentField && sub.comment) commentField.value = sub.comment;
        if (statusBanner) {
          statusBanner.style.display = "block";
          statusBanner.className = "proof-status-banner pending";
          const commentNote = sub.comment ? ` (Твій коментар: "${sub.comment}")` : "";
          statusBanner.textContent = `⏳ Звіт надіслано! Очікує перевірки адміна для видачі нагороди.${commentNote}`;
        }
        completeBtn.disabled = true;
        completeBtn.classList.add("is-pending");
        completeBtn.innerHTML = `<span>⏳ Очікує перевірки адміна...</span>`;
      } else if (isMissed) {
        if (pickerArea) pickerArea.style.display = "none";
        if (statusBanner) {
          statusBanner.style.display = "block";
          statusBanner.className = "proof-status-banner missed";
          if (sub && sub.status === "rejected") {
            statusBanner.textContent = `⌛ Час вийшов! День ${day} уже минув (звіт було відхилено: ${sub.rejectReason || "не підійшов"}). За попередні дні здавати вже не можна.`;
          } else {
            statusBanner.textContent = `⌛ День ${day} пропущено! Час виконання вже минув — здавати завдання за попередні дні не можна.`;
          }
        }
        completeBtn.disabled = true;
        completeBtn.classList.add("is-missed");
        completeBtn.innerHTML = `<span>⌛ День пропущено — здача закрита</span>`;
      } else if (sub && sub.status === "rejected") {
        if (pickerArea) pickerArea.style.display = "flex";
        if (commentField && sub.comment) commentField.value = sub.comment;
        if (statusBanner) {
          statusBanner.style.display = "block";
          statusBanner.className = "proof-status-banner rejected";
          statusBanner.textContent = `❌ Відхилено: ${sub.rejectReason || "Звіт не підійшов"}. Прикріпи новий файл!`;
        }
        completeBtn.disabled = true;
        completeBtn.innerHTML = `<span>📸🎬 Прикріпи новий звіт!</span>`;
      } else {
        if (pickerArea) pickerArea.style.display = "flex";
        if (statusBanner) statusBanner.style.display = "none";
        completeBtn.disabled = true;
        completeBtn.innerHTML = `<span>📸🎬 Спочатку прикріпи фото або відео!</span>`;
      }
    } else {
      unlockedContent.style.display = "none";
      lockedContent.style.display = "block";
      const activeReal = this.getRealKyivActiveDay();
      if (activeReal === 0) {
        document.getElementById("locked-day-text").textContent =
          `Цей день ще не настав! Адвент-календар стартує 1 грудня. Завдання розблокується рівно ${day} грудня за київським часом (захищено від зміни годинника на ноутбуці)!`;
      } else {
        document.getElementById("locked-day-text").textContent =
          `Цей день ще не настав! Зачекай до ${day} грудня. Час календаря синхронізовано з київським сервером — переведення годинника на ноутбуці не розблокує завдання 😉`;
      }
    }

    modal.classList.add("active");
  }

  closeModals() {
    document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.remove("active"));
  }

  // Submit screenshot/video proof with comment for a day — no instant XP, waits for admin approval
  markDayComplete(day) {
    if (!this.studentProfile.name) return;
    const activeReal = this.getRealKyivActiveDay();
    if (activeReal < day) {
      this.showToast(`🔒 День ${day} ще не настав!`);
      return;
    }
    if (activeReal > day) {
      this.showToast(`⌛ День ${day} вже минув — пропущені завдання здавати не можна!`);
      this.updateAllDaysStatus();
      this.openDayModal(day);
      return;
    }
    if (!this.pendingProofFile && !this.pendingProofDataUrl) {
      this.showToast("📸🎬 Прикріпи фото або відео, щоб надіслати звіт!");
      return;
    }

    const dayData = (window.ADVENT_DAYS || []).find(d => d.day === day);
    if (!dayData) return;

    const completeBtn = document.getElementById("modal-btn-complete");
    if (completeBtn) {
      completeBtn.disabled = true;
      completeBtn.innerHTML = `<span>⏳ Надсилаю звіт...</span>`;
    }

    const commentField = document.getElementById("modal-proof-comment");
    const comment = commentField ? (commentField.value || "").trim() : "";
    const mediaType = this.pendingProofType || "image";

    const xhr = new XMLHttpRequest();
    if (this.pendingProofFile) {
      xhr.open("POST", "/api/submissions/raw", true);
      const mimeType = this.pendingProofFile.type || (mediaType === "video" ? "video/mp4" : "image/jpeg");
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      xhr.setRequestHeader("X-Student-Name", encodeURIComponent(this.studentProfile.name));
      xhr.setRequestHeader("X-Avatar", encodeURIComponent(this.studentProfile.avatar || "⭐"));
      xhr.setRequestHeader("X-Day", String(day));
      xhr.setRequestHeader("X-Xp", String(dayData.xp || 50));
      xhr.setRequestHeader("X-Media-Type", mediaType);
      xhr.setRequestHeader("X-Mime-Type", encodeURIComponent(mimeType));
      xhr.setRequestHeader("X-Comment", encodeURIComponent(comment));
    } else {
      xhr.open("POST", "/api/submissions", true);
      xhr.setRequestHeader("Content-Type", "application/json");
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && completeBtn) {
        const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
        completeBtn.innerHTML = `<span>⏳ Надсилаю звіт... ${pct}%</span>`;
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && data.success) {
          this._clearPendingProofMedia();
          if (data.alreadyApproved) {
            this.showToast(`✅ Вже підтверджено адміном!`);
          } else {
            this.mySubmissions[day] = {
              day,
              status: "pending",
              mediaType,
              comment,
              rejectReason: ""
            };
            this.showToast(`📸🎬 Звіт за День ${day} надіслано адміну! Очікуй підтвердження.`);
          }
          this.openDayModal(day);
        } else {
          this.showToast(`❌ Помилка: ${data.error || "Невідома помилка"}`);
          if (data.missed) {
            this.updateAllDaysStatus();
            this.openDayModal(day);
          } else if (completeBtn) {
            completeBtn.disabled = false;
            completeBtn.innerHTML = `<span>📤 Надіслати звіт ще раз</span>`;
          }
        }
      } catch (e) {
        this.showToast("❌ Помилка відповіді сервера.");
        if (completeBtn) {
          completeBtn.disabled = false;
          completeBtn.innerHTML = `<span>📤 Надіслати звіт ще раз</span>`;
        }
      }
    };

    xhr.onerror = () => {
      console.error("Submission upload network error");
      this.showToast("❌ Помилка мережі. Спробуй ще раз.");
      if (completeBtn) {
        completeBtn.disabled = false;
        completeBtn.innerHTML = `<span>📤 Надіслати звіт ще раз</span>`;
      }
    };

    if (this.pendingProofFile) {
      xhr.send(this.pendingProofFile);
    } else {
      xhr.send(JSON.stringify({
        studentName: this.studentProfile.name,
        avatar: this.studentProfile.avatar,
        day,
        xp: dayData.xp,
        mediaData: this.pendingProofDataUrl,
        mediaType,
        comment
      }));
    }
  }

  // Fetch my own submissions statuses from server
  fetchMySubmissions() {
    if (!this.studentProfile.name) return;
    const name = encodeURIComponent(this.studentProfile.name.trim());
    fetch(`/api/submissions/my?name=${name}&_=${Date.now()}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.submissions)) {
          this.mySubmissions = {};
          let addedDays = false;
          if (!Array.isArray(this.studentProfile.completedDays)) {
            this.studentProfile.completedDays = [];
          }
          data.submissions.forEach(s => {
            this.mySubmissions[s.day] = s;
            if (s.status === "approved" && !this.studentProfile.completedDays.includes(s.day)) {
              this.studentProfile.completedDays.push(s.day);
              addedDays = true;
            }
          });
          if (addedDays) {
            this.studentProfile.completedDays.sort((a, b) => a - b);
            this.saveStudentProfile(false);
            this.updateStatsUI();
          }
          this.updateAllDaysStatus();
        }
      })
      .catch(() => {});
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

  syncGridTopPadding() {
    const gridContainer = document.getElementById("grid-view-container");
    const topBar = document.querySelector(".top-bar");
    if (gridContainer && topBar) {
      const rect = topBar.getBoundingClientRect();
      if (rect.bottom > 0) {
        gridContainer.style.paddingTop = `${Math.ceil(rect.bottom + 14)}px`;
      }
    }
  }

  toggleView(targetView) {
    this.currentView = targetView || (this.currentView === "3d" ? "2d" : "3d");
    const gridContainer = document.getElementById("grid-view-container");
    const viewBtnText = document.getElementById("view-btn-text");

    if (this.currentView === "2d") {
      this.syncGridTopPadding();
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

    // Avatar, Hat, Outfit, Pants & Color selector chips in Login Modal
    let selectedAvatar = this.studentProfile.avatar || "🦊";
    let selectedColor = this.studentProfile.color || "#3b82f6";
    let selectedHat = this.studentProfile.hat || "santa";
    let selectedOutfit = this.studentProfile.outfit || "classic";
    let selectedPants = this.studentProfile.pants || "classic";

    const syncAppearanceModal = () => {
      selectedAvatar = this.studentProfile.avatar || "🦊";
      selectedColor = this.studentProfile.color || "#3b82f6";
      selectedHat = this.studentProfile.hat || "santa";
      selectedOutfit = this.studentProfile.outfit || "classic";
      selectedPants = this.studentProfile.pants || "classic";

      document.querySelectorAll(".avatar-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-avatar") === selectedAvatar);
      });
      document.querySelectorAll(".hat-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-hat") === selectedHat);
      });
      document.querySelectorAll(".outfit-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-outfit") === selectedOutfit);
      });
      document.querySelectorAll(".pants-chip").forEach(c => {
        c.classList.toggle("active", c.getAttribute("data-pants") === selectedPants);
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

        const defHat = chip.getAttribute("data-default-hat");
        const defOutfit = chip.getAttribute("data-default-outfit");
        const defPants = chip.getAttribute("data-default-pants");
        if (defHat) {
          selectedHat = defHat;
          document.querySelectorAll(".hat-chip").forEach(c => {
            c.classList.toggle("active", c.getAttribute("data-hat") === selectedHat);
          });
        }
        if (defOutfit) {
          selectedOutfit = defOutfit;
          document.querySelectorAll(".outfit-chip").forEach(c => {
            c.classList.toggle("active", c.getAttribute("data-outfit") === selectedOutfit);
          });
        }
        if (defPants) {
          selectedPants = defPants;
          document.querySelectorAll(".pants-chip").forEach(c => {
            c.classList.toggle("active", c.getAttribute("data-pants") === selectedPants);
          });
        }
      });
    });

    document.querySelectorAll(".hat-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".hat-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        selectedHat = chip.getAttribute("data-hat") || "santa";
      });
    });

    document.querySelectorAll(".outfit-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".outfit-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        selectedOutfit = chip.getAttribute("data-outfit") || "classic";
      });
    });

    document.querySelectorAll(".pants-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll(".pants-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        selectedPants = chip.getAttribute("data-pants") || "classic";
      });
    });

    document.querySelectorAll(".color-swatch").forEach(swatch => {
      swatch.addEventListener("click", () => {
        document.querySelectorAll(".color-swatch").forEach(c => c.classList.remove("active"));
        swatch.classList.add("active");
        selectedColor = swatch.getAttribute("data-color") || "#3b82f6";
      });
    });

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
        hat: selectedHat,
        outfit: selectedOutfit,
        pants: selectedPants
      });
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

    // Proof File Upload (Screenshot or Video) using memory-safe ObjectURL & binary upload (no mobile video OOM / black screen)
    const proofInput = document.getElementById("modal-proof-input");
    if (proofInput) {
      proofInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;

        const fname = (file.name || "").toLowerCase();
        const ftype = (file.type || "").toLowerCase();
        const isVideo = ftype.startsWith("video/") || /\.(mp4|mov|m4v|webm|3gp|avi|mkv)$/.test(fname);
        const isImage = !isVideo && (ftype.startsWith("image/") || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/.test(fname));

        if (!isImage && !isVideo) {
          this.showToast("❌ Обери зображення або відео (jpg, png, mp4, mov)!");
          proofInput.value = "";
          return;
        }

        const maxSize = isVideo ? 25 * 1024 * 1024 : 15 * 1024 * 1024;
        const maxLabel = isVideo ? "25 МБ" : "15 МБ";
        if (file.size > maxSize) {
          this.showToast(`📏 Файл завеликий! Макс ${maxLabel}. Обери коротше відео або стисни.`);
          proofInput.value = "";
          return;
        }

        // Revoke any previous preview ObjectURL (keep input clean after reading File reference)
        if (this.pendingProofObjectUrl) {
          try { URL.revokeObjectURL(this.pendingProofObjectUrl); } catch {}
          this.pendingProofObjectUrl = null;
        }

        const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
        const previewWrap = document.getElementById("proof-preview-wrap");
        const previewImg = document.getElementById("proof-preview-img");
        const previewVideo = document.getElementById("proof-preview-video");
        const fileBadge = document.getElementById("proof-file-badge");
        const completeBtn = document.getElementById("modal-btn-complete");

        const enableSubmitButton = () => {
          if (completeBtn) {
            completeBtn.disabled = false;
            completeBtn.classList.remove("is-done", "is-pending", "is-missed");
            completeBtn.innerHTML = isVideo
              ? `<span>📤 Надіслати відео-звіт адміну</span>`
              : `<span>📤 Надіслати фото-звіт адміну</span>`;
          }
        };

        if (isVideo) {
          // Video: NEVER convert 25MB video to Base64 in browser memory — use ObjectURL + direct binary upload!
          const objUrl = URL.createObjectURL(file);
          this.pendingProofFile = file;
          this.pendingProofDataUrl = null;
          this.pendingProofObjectUrl = objUrl;
          this.pendingProofType = "video";

          if (previewWrap) previewWrap.style.display = "flex";
          if (previewImg) { previewImg.src = ""; previewImg.style.display = "none"; }
          if (fileBadge) {
            fileBadge.textContent = `🎬 Відео прикріплено: ${file.name || "відео"} (${sizeMB} МБ)`;
            fileBadge.style.display = "flex";
          }
          if (previewVideo) {
            previewVideo.onerror = () => {
              // Codec preview unsupported on this phone (e.g. HEVC) — hide black video box and show ready badge!
              previewVideo.style.display = "none";
              if (fileBadge) {
                fileBadge.textContent = `🎬 Відео готово до відправки: ${file.name || "відео"} (${sizeMB} МБ)`;
                fileBadge.style.display = "flex";
              }
            };
            previewVideo.muted = true;
            previewVideo.playsInline = true;
            previewVideo.src = objUrl;
            previewVideo.style.display = "block";
            try { previewVideo.load(); } catch {}
          }
          enableSubmitButton();
          return;
        }

        // Photo: load via lightweight ObjectURL & compress on canvas to JPEG Blob
        const rawObjUrl = URL.createObjectURL(file);
        if (ftype === "image/gif" || fname.endsWith(".gif")) {
          this.pendingProofFile = file;
          this.pendingProofDataUrl = null;
          this.pendingProofObjectUrl = rawObjUrl;
          this.pendingProofType = "image";
          if (previewWrap) previewWrap.style.display = "flex";
          if (previewVideo) { previewVideo.removeAttribute("src"); previewVideo.style.display = "none"; }
          if (previewImg) { previewImg.src = rawObjUrl; previewImg.style.display = "block"; }
          if (fileBadge) fileBadge.style.display = "none";
          enableSubmitButton();
          return;
        }

        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          try {
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(rawObjUrl);

            if (typeof canvas.toBlob === "function") {
              canvas.toBlob((blob) => {
                const chosenBlob = (blob && blob.size < file.size) ? blob : file;
                const previewUrl = URL.createObjectURL(chosenBlob);
                this.pendingProofFile = chosenBlob;
                this.pendingProofDataUrl = null;
                this.pendingProofObjectUrl = previewUrl;
                this.pendingProofType = "image";
                if (previewWrap) previewWrap.style.display = "flex";
                if (previewVideo) { previewVideo.removeAttribute("src"); previewVideo.style.display = "none"; }
                if (previewImg) { previewImg.src = previewUrl; previewImg.style.display = "block"; }
                if (fileBadge) fileBadge.style.display = "none";
                enableSubmitButton();
              }, "image/jpeg", 0.82);
            } else {
              const compressed = canvas.toDataURL("image/jpeg", 0.80);
              this.pendingProofFile = null;
              this.pendingProofDataUrl = compressed;
              this.pendingProofType = "image";
              if (previewWrap) previewWrap.style.display = "flex";
              if (previewVideo) { previewVideo.removeAttribute("src"); previewVideo.style.display = "none"; }
              if (previewImg) { previewImg.src = compressed; previewImg.style.display = "block"; }
              if (fileBadge) fileBadge.style.display = "none";
              enableSubmitButton();
            }
          } catch (err) {
            this.pendingProofFile = file;
            this.pendingProofDataUrl = null;
            this.pendingProofObjectUrl = rawObjUrl;
            this.pendingProofType = "image";
            if (previewWrap) previewWrap.style.display = "flex";
            if (previewVideo) { previewVideo.removeAttribute("src"); previewVideo.style.display = "none"; }
            if (previewImg) { previewImg.src = rawObjUrl; previewImg.style.display = "block"; }
            if (fileBadge) fileBadge.style.display = "none";
            enableSubmitButton();
          }
        };
        img.onerror = () => {
          this.pendingProofFile = file;
          this.pendingProofDataUrl = null;
          this.pendingProofObjectUrl = rawObjUrl;
          this.pendingProofType = "image";
          if (previewWrap) previewWrap.style.display = "flex";
          if (previewVideo) { previewVideo.removeAttribute("src"); previewVideo.style.display = "none"; }
          if (previewImg) { previewImg.src = rawObjUrl; previewImg.style.display = "none"; }
          if (fileBadge) {
            fileBadge.textContent = `📸 Фото прикріплено: ${file.name || "фото"} (${sizeMB} МБ)`;
            fileBadge.style.display = "flex";
          }
          enableSubmitButton();
        };
        img.src = rawObjUrl;
      });
    }

    // Clear proof preview
    const proofClearBtn = document.getElementById("proof-clear-btn");
    if (proofClearBtn) {
      proofClearBtn.addEventListener("click", () => {
        this._clearPendingProofMedia();
        const btn = document.getElementById("modal-btn-complete");
        if (btn) {
          btn.disabled = true;
          btn.innerHTML = `<span>📸🎬 Спочатку прикріпи фото або відео!</span>`;
        }
      });
    }

    // ===== Admin Panel (hidden, opened via /admin or secret URL param) =====
    this._setupAdminPanel();

    // Share Button
    const shareBtn = document.getElementById("modal-btn-share");
    if (shareBtn) {
      shareBtn.addEventListener("click", () => {
        if (!this.activeDay) return;
        const d = (window.ADVENT_DAYS || []).find(item => item.day === this.activeDay);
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

    // Jump to Amusement Park
    const parkBtn = document.getElementById("btn-fly-park");
    if (parkBtn) {
      parkBtn.addEventListener("click", () => {
        if (this.currentView === "2d") this.toggleView("3d");
        this.scene3D.flyToPark(() => {
          this.showToast("🎢 Ласкаво просимо до Парку Розваг! Натискай на санки, гойдалки, карусель або багаття!");
        });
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

    // Player Action Menu Controls
    const pamCloseBtn = document.getElementById("pam-close-btn");
    if (pamCloseBtn) {
      pamCloseBtn.addEventListener("click", () => this.closePlayerActionMenu());
    }
    document.querySelectorAll("#player-action-menu .pam-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const action = btn.getAttribute("data-action");
        if (action) this.performPlayerInteraction(action);
      });
    });
  }

  openPlayerActionMenu(hitPlayer, clientX, clientY) {
    if (!hitPlayer) return;
    this.selectedInteractionTarget = hitPlayer;

    const menu = document.getElementById("player-action-menu");
    const titleEl = document.getElementById("pam-player-title");
    if (!menu || !titleEl) return;

    const tag = hitPlayer.type === "npc"
      ? `${hitPlayer.avatar || "🎄"} ${hitPlayer.name} (мешканець)`
      : `${hitPlayer.avatar || "⭐"} ${hitPlayer.name} • ${hitPlayer.completedCount || 0} 🌟`;
    titleEl.textContent = tag;

    menu.style.display = "block";
    // Clamp position inside viewport for desktop
    const menuW = 260;
    const menuH = 185;
    const x = Math.min(Math.max(12, clientX + 12), Math.max(12, window.innerWidth - menuW - 12));
    const y = Math.min(Math.max(70, clientY - 30), Math.max(70, window.innerHeight - menuH - 16));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    if (window.holidayAudio) window.holidayAudio.playPop();
  }

  closePlayerActionMenu() {
    const menu = document.getElementById("player-action-menu");
    if (menu) menu.style.display = "none";
    this.selectedInteractionTarget = null;
  }

  performPlayerInteraction(action) {
    const target = this.selectedInteractionTarget;
    if (!target || !this.multiplayer) return;

    const myMesh = this.multiplayer.localPlayerMesh;
    const targetMesh = target.mesh;
    this.closePlayerActionMenu();

    if (action === "approach") {
      if (targetMesh) {
        const angle = myMesh
          ? Math.atan2(myMesh.position.z - targetMesh.position.z, myMesh.position.x - targetMesh.position.x)
          : 0;
        const destX = targetMesh.position.x + Math.cos(angle) * 2.4;
        const destZ = targetMesh.position.z + Math.sin(angle) * 2.4;
        this.multiplayer.sendMove(destX, destZ);
        this.showToast(`🚶 Йдеш до ${target.name}!`);
      }
      return;
    }

    const isRealRemote = target.type === "player" && !String(target.id).startsWith("sim_") && this.multiplayer.isConnected;
    if (isRealRemote) {
      this.multiplayer.sendInteract(target.id, target.name, action);
    } else {
      // Local / NPC / offline simulation interaction
      this.handlePlayerInteractEvent({
        fromId: this.multiplayer.myId || "me",
        fromName: this.studentProfile.name || "Ти",
        fromAvatar: this.studentProfile.avatar || "⭐",
        targetId: target.id,
        targetName: target.name,
        targetMesh,
        action,
        isNpcOrSim: true
      });
    }
  }

  handlePlayerInteractEvent(msg) {
    if (!this.multiplayer || !msg) return;
    const myId = this.multiplayer.myId || "me";
    const isLocalFrom = (msg.fromId === myId || msg.fromId === "me");
    const fromMesh = isLocalFrom
      ? this.multiplayer.localPlayerMesh
      : (this.multiplayer.remotePlayers.get(msg.fromId)?.mesh || null);

    let toMesh = msg.targetMesh || null;
    if (!toMesh) {
      if (msg.targetId === myId) {
        toMesh = this.multiplayer.localPlayerMesh;
      } else if (this.multiplayer.remotePlayers.has(msg.targetId)) {
        toMesh = this.multiplayer.remotePlayers.get(msg.targetId).mesh;
      } else if (this.scene3D && this.scene3D.villageNPCs) {
        const npc = this.scene3D.villageNPCs.find(n => n.id === msg.targetId);
        if (npc) toMesh = npc.group;
      }
    }

    const updateEntityTarget = (targetId, mesh, x, z, syncIfLocal = false) => {
      if (!mesh) return;
      if (mesh === this.multiplayer.localPlayerMesh) {
        mesh.userData.targetX = x;
        mesh.userData.targetZ = z;
        if (syncIfLocal) this.multiplayer.sendMove(x, z);
      } else if (targetId && this.multiplayer.remotePlayers.has(targetId)) {
        const rp = this.multiplayer.remotePlayers.get(targetId);
        rp.targetX = x;
        rp.targetZ = z;
      }
    };

    const runWithApproach = (stopDist, onImpact) => {
      if (!fromMesh || !toMesh || fromMesh === toMesh) {
        onImpact();
        return;
      }
      const dx = toMesh.position.x - fromMesh.position.x;
      const dz = toMesh.position.z - fromMesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= stopDist + 1.5) {
        this.multiplayer.faceEachOther(fromMesh, toMesh);
        onImpact();
        return;
      }
      const nx = dx / dist;
      const nz = dz / dist;
      const nearX = Math.max(-245, Math.min(245, toMesh.position.x - nx * stopDist));
      const nearZ = Math.max(-245, Math.min(245, toMesh.position.z - nz * stopDist));
      updateEntityTarget(msg.fromId, fromMesh, nearX, nearZ, isLocalFrom);
      setTimeout(() => {
        if (dist > 6) {
          fromMesh.position.x = nearX;
          fromMesh.position.z = nearZ;
        }
        this.multiplayer.faceEachOther(fromMesh, toMesh);
        onImpact();
      }, 360);
    };

    if (fromMesh && toMesh && fromMesh !== toMesh) {
      this.multiplayer.faceEachOther(fromMesh, toMesh);
    }

    const act = msg.action || "wave";
    if (act === "wave") {
      if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "wave", "👋 Привіт!");
      if (toMesh && toMesh !== fromMesh) {
        setTimeout(() => {
          this.multiplayer.triggerEmote(toMesh, "wave", "👋 Вітаю!");
        }, 280);
      }
      if (window.holidayAudio) window.holidayAudio.playPop();
    } else if (act === "dance") {
      if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "dance", "💃 Танцюю!");
      if (toMesh && toMesh !== fromMesh) {
        this.multiplayer.triggerEmote(toMesh, "dance", "🕺 Танцюємо!");
      }
      if (fromMesh) this.multiplayer.spawnSparkBurst(fromMesh.position, 0x38bdf8, 14);
      if (window.holidayAudio) window.holidayAudio.playSuccess();
    } else if (act === "highfive") {
      runWithApproach(1.6, () => {
        if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "highfive", "🙌 П'ять!");
        if (toMesh && toMesh !== fromMesh) {
          this.multiplayer.triggerEmote(toMesh, "highfive", "🙌 Дай п'ять!");
          this.multiplayer.spawnSparkBurst(toMesh.position, 0xfde047, 20);
        }
        if (window.holidayAudio) window.holidayAudio.playPop();
      });
    } else if (act === "hug") {
      runWithApproach(1.2, () => {
        if (fromMesh) {
          this.multiplayer.triggerEmote(fromMesh, "hug", "🤗 Обіймашки!");
          this.multiplayer.spawnSparkBurst(fromMesh.position, 0xf43f5e, 16);
        }
        if (toMesh && toMesh !== fromMesh) {
          this.multiplayer.triggerEmote(toMesh, "hug", "💖 Тепло!");
          this.multiplayer.spawnSparkBurst(toMesh.position, 0xf472b6, 16);
        }
        if (window.holidayAudio) window.holidayAudio.playSuccess();
      });
    } else if (act === "slap") {
      runWithApproach(1.6, () => {
        if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "slap_attacker", "🖐️ Шльоп!");
        if (toMesh && toMesh !== fromMesh) {
          setTimeout(() => {
            const dx = toMesh.position.x - (fromMesh ? fromMesh.position.x : 0);
            const dz = toMesh.position.z - (fromMesh ? fromMesh.position.z : 0);
            const len = Math.hypot(dx, dz) || 1;
            const endX = Math.max(-242, Math.min(242, toMesh.position.x + (dx / len) * 2.0));
            const endZ = Math.max(-242, Math.min(242, toMesh.position.z + (dz / len) * 2.0));
            updateEntityTarget(msg.targetId, toMesh, endX, endZ, msg.targetId === myId);
            this.multiplayer.triggerEmote(toMesh, "slap_hit", "😵 Ой, ляпас!", {
              startX: toMesh.position.x,
              startZ: toMesh.position.z,
              endX,
              endZ,
              locksMovement: true
            });
            this.multiplayer.spawnSparkBurst(toMesh.position, 0xfde047, 18);
            if (window.holidayAudio) window.holidayAudio.playPop();
          }, 190);
        }
      });
    } else if (act === "kick") {
      runWithApproach(1.5, () => {
        if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "kick_attacker", "🦵 БАМ!");
        if (toMesh && toMesh !== fromMesh) {
          setTimeout(() => {
            let dx = toMesh.position.x - (fromMesh ? fromMesh.position.x : 0);
            let dz = toMesh.position.z - (fromMesh ? fromMesh.position.z : 0);
            let len = Math.hypot(dx, dz);
            if (len < 0.05 && fromMesh) {
              dx = Math.sin(fromMesh.rotation.y);
              dz = Math.cos(fromMesh.rotation.y);
              len = 1;
            } else if (len < 0.05) {
              dx = 0; dz = 1; len = 1;
            }
            const flyDist = 7.8;
            const endX = Math.max(-242, Math.min(242, toMesh.position.x + (dx / len) * flyDist));
            const endZ = Math.max(-242, Math.min(242, toMesh.position.z + (dz / len) * flyDist));
            updateEntityTarget(msg.targetId, toMesh, endX, endZ, msg.targetId === myId);
            this.multiplayer.spawnSparkBurst(toMesh.position, 0xfbbf24, 18);
            this.multiplayer.triggerEmote(toMesh, "kick_fly", "💨 Улітаю!", {
              startX: toMesh.position.x,
              startZ: toMesh.position.z,
              endX,
              endZ,
              locksMovement: true
            });
            if (window.holidayAudio) window.holidayAudio.playPop();
          }, 220);
        }
      });
    } else if (act === "snowball") {
      if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "snowball_throw", "❄️ Тримай!");
      if (fromMesh && toMesh && fromMesh !== toMesh) {
        this.multiplayer.launchSnowball(fromMesh, toMesh, () => {
          this.multiplayer.triggerEmote(toMesh, "snowball_hit", "❄️ Бах!");
          if (window.holidayAudio) window.holidayAudio.playPop();
        });
      }
    } else if (act === "freeze") {
      if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "snowball_throw", "🧊 Заморозка!");
      if (fromMesh && toMesh && fromMesh !== toMesh) {
        this.multiplayer.launchSnowball(fromMesh, toMesh, () => {
          this.multiplayer.triggerEmote(toMesh, "freeze", "🥶 Бррр!", { locksMovement: true });
          if (window.holidayAudio) window.holidayAudio.playPop();
        });
      }
    } else if (act === "gift") {
      if (fromMesh) this.multiplayer.triggerEmote(fromMesh, "gift_throw", "🎁 Тобі!");
      if (fromMesh && toMesh && fromMesh !== toMesh) {
        this.multiplayer.launchProjectile(fromMesh, toMesh, "gift", () => {
          this.multiplayer.triggerEmote(toMesh, "gift_open", "🎁 Дякую!");
          if (window.holidayAudio) window.holidayAudio.playSuccess();
        });
      }
    } else if (act === "cheer") {
      if (fromMesh) {
        this.multiplayer.triggerEmote(fromMesh, "cheer", "🎆 Салют!");
        this.multiplayer.spawnFireworkBurst(fromMesh.position);
      }
      if (toMesh && toMesh !== fromMesh) {
        this.multiplayer.triggerEmote(toMesh, "cheer", "⭐ Клас!");
        this.multiplayer.spawnFireworkBurst(toMesh.position);
      }
      if (window.holidayAudio) window.holidayAudio.playSuccess();
    }

    // Notify local player if someone else interacted with them!
    if (msg.targetId === myId && msg.fromId !== myId && msg.fromName) {
      const texts = {
        wave: `👋 ${msg.fromName} привітався(лася) з тобою!`,
        dance: `💃 ${msg.fromName} танцює разом із тобою!`,
        highfive: `🙌 ${msg.fromName} дав(ла) тобі п'ять!`,
        hug: `🤗 ${msg.fromName} обійняв(ла) тебе!`,
        snowball: `❄️ ${msg.fromName} кинув(ла) у тебе сніжку!`,
        slap: `🖐️ ${msg.fromName} дав(ла) тобі ляпаса!`,
        kick: `🦵 ${msg.fromName} дав(ла) тобі піджопника — тримайся!`,
        freeze: `🧊 ${msg.fromName} заморозив(ла) тебе в крижинку!`,
        gift: `🎁 ${msg.fromName} подарував(ла) тобі сюрприз!`,
        cheer: `🎆 ${msg.fromName} запускає святковий салют!`
      };
      this.showToast(texts[act] || `✨ ${msg.fromName} взаємодіє з тобою!`);
    }
  }

  enterAttraction(attractionOrId) {
    if (!this.scene3D || !this.multiplayer) return;
    const att = typeof attractionOrId === "string"
      ? (this.scene3D.attractions || []).find(a => a.id === attractionOrId)
      : attractionOrId;
    if (!att) return;

    this.activeRide = att;
    this.multiplayer.setMeshRideState(this.multiplayer.localPlayerMesh, att.id, "sit");
    this.multiplayer.sendRide(att.id, "sit");
    if (window.holidayAudio) window.holidayAudio.playPop();

    const hud = document.getElementById("ride-hud");
    const titleEl = document.getElementById("ride-hud-title");
    const btnsEl = document.getElementById("ride-hud-buttons");
    if (titleEl) titleEl.textContent = att.name;

    const slideActions = [
      { action: "boost", label: "🛷 З'їхати з гірки!" },
      { action: "bell", label: "🔔 Дзвіночки!" },
      { action: "trick", label: "🙌 Руки вгору!" }
    ];
    const swingActions = [
      { action: "boost", label: "🚀 Розгойдатися сильніше!" },
      { action: "trick", label: "✨ Зробити трюк!" }
    ];
    const carouselActions = [
      { action: "boost", label: "⚡ Крутити швидше!" },
      { action: "trick", label: "🎆 Салют з атракціону!" }
    ];
    const configs = {
      sled: slideActions,
      sled_turbo: slideActions,
      tube_slide: slideActions,
      swing: swingActions,
      swing_boat: swingActions,
      carousel: carouselActions,
      carousel_chain: carouselActions,
      ferris: carouselActions,
      teacups: carouselActions,
      sky_drop: [
        { action: "boost", label: "🚀 Турбо-стрибок!" },
        { action: "trick", label: "🎆 Салют з висоти!" }
      ],
      campfire: [
        { action: "warm", label: "🔥 Гріти руки" },
        { action: "cocoa", label: "☕ Пити какао" },
        { action: "marshmallow", label: "🍡 Смажити маршмелоу" }
      ],
      food_pizza: [
        { action: "eat_pizza", label: "🍕 З'їсти піцу" },
        { action: "eat_hotdog", label: "🌭 З'їсти хот-дог" },
        { action: "drink_soda", label: "🥤 Попити лимонад" }
      ],
      food_donuts: [
        { action: "eat_donut", label: "🍩 З'їсти пончик" },
        { action: "eat_waffle", label: "🧇 З'їсти вафлю" },
        { action: "drink_cocoa", label: "☕ Теплий чай" }
      ],
      food_popcorn: [
        { action: "eat_popcorn", label: "🍿 Хрумкати попкорн" },
        { action: "eat_candy", label: "🍭 Солодка вата" },
        { action: "drink_soda", label: "🥤 Газована вода" }
      ],
      food_cocoa: [
        { action: "drink_cocoa", label: "☕ Гарячий шоколад" },
        { action: "eat_cupcake", label: "🧁 З'їсти капкейк" },
        { action: "marshmallow", label: "🍡 З маршмелоу" }
      ],
      food_burgers: [
        { action: "eat_burger", label: "🍔 З'їсти бургер" },
        { action: "eat_fries", label: "🍟 Картопля фрі" },
        { action: "drink_soda", label: "🥤 Кола" }
      ]
    };

    if (btnsEl) {
      btnsEl.innerHTML = "";
      (configs[att.id] || []).forEach(cfg => {
        const b = document.createElement("button");
        b.className = "ride-act-btn";
        b.textContent = cfg.label;
        b.addEventListener("click", () => this.performRideAction(cfg.action));
        btnsEl.appendChild(b);
      });
      const leaveBtn = document.createElement("button");
      leaveBtn.className = "ride-act-btn leave";
      leaveBtn.textContent = "🚶 Встати";
      leaveBtn.addEventListener("click", () => this.leaveAttraction());
      btnsEl.appendChild(leaveBtn);
    }
    if (hud) hud.style.display = "flex";

    // Gently move camera closer if far away
    if (this.scene3D.controls && att.group) {
      const wp = new THREE.Vector3();
      att.group.getWorldPosition(wp);
      if (this.scene3D.controls.target.distanceTo(wp) > 42) {
        const isFerris = att.id === "ferris";
        this.scene3D.flyCameraTo(
          new THREE.Vector3(wp.x + (isFerris ? 18 : 14), isFerris ? 22 : 14, wp.z + (isFerris ? 34 : 24)),
          new THREE.Vector3(wp.x, isFerris ? 8 : 3, wp.z),
          1000
        );
      }
    }
  }

  _applyRideEffectOnAttraction(att, mesh, action) {
    if (!att || !att.state) return;
    const now = performance.now();
    const wp = new THREE.Vector3();
    if (mesh) mesh.getWorldPosition(wp);

    const isSlide = att.id === "sled" || att.id === "sled_turbo" || att.id === "tube_slide";
    const isSwing = att.id === "swing" || att.id === "swing_boat";
    const isSpin = att.id === "carousel" || att.id === "carousel_chain" || att.id === "ferris" || att.id === "teacups" || att.id === "sky_drop";

    if (isSlide) {
      if (action === "boost") {
        att.state.sliding = true;
        att.state.returning = false;
        att.state.progress = 0;
        if (mesh && this.multiplayer) this.multiplayer.triggerEmote(mesh, "cheer", "🛷 ЮХУУУ!");
      } else if (action === "bell") {
        att.state.bellUntil = now + 2200;
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "wave", "🔔 Дінь-ділінь!");
          this.multiplayer.spawnSparkBurst(wp, 0xfde047, 16);
        }
      } else if (action === "trick") {
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "cheer", "🙌 Супер!");
          this.multiplayer.spawnSparkBurst(wp, 0x38bdf8, 16);
        }
      }
    } else if (isSwing) {
      if (action === "boost") {
        att.state.boostUntil = now + 4500;
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "cheer", "🪽 ВИЩЕ!");
          this.multiplayer.spawnSparkBurst(wp, 0xfde047, 14);
        }
      } else if (action === "trick") {
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "cheer", "✨ Трюк!");
          this.multiplayer.spawnFireworkBurst(wp);
        }
      }
    } else if (isSpin) {
      if (action === "boost") {
        att.state.boostUntil = now + 4500;
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "cheer", "⚡ Вітерець!");
        }
      } else if (action === "trick") {
        if (mesh && this.multiplayer) {
          this.multiplayer.triggerEmote(mesh, "cheer", "🎆 Краса!");
          this.multiplayer.spawnFireworkBurst(wp);
        }
      }
    } else if (att.id === "campfire") {
      const labels = {
        warm: "🔥 Теплооо!",
        cocoa: "☕ Смачне какао!",
        marshmallow: "🍡 Смакота!"
      };
      if (mesh && this.multiplayer) {
        this.multiplayer.triggerEmote(mesh, "wave", labels[action] || "🔥 Затишно!");
        this.multiplayer.spawnSparkBurst(wp, 0xfb923c, 12);
      }
    } else if (att.id.startsWith("food_")) {
      const foodLabels = {
        eat_pizza: "🍕 Ммм, гаряча піца!",
        eat_hotdog: "🌭 Смачний хот-дог!",
        eat_donut: "🍩 Солодкий пончик!",
        eat_waffle: "🧇 Хрустка вафля!",
        eat_popcorn: "🍿 Смачний попкорн!",
        eat_candy: "🍭 Солодка вата!",
        eat_cupcake: "🧁 Ніжний капкейк!",
        eat_burger: "🍔 Соковитий бургер!",
        eat_fries: "🍟 Золотава фрі!",
        drink_soda: "🥤 Освіжає!",
        drink_cocoa: "☕ Теплий шоколад!",
        marshmallow: "🍡 Ням-ням!"
      };
      if (mesh && this.multiplayer) {
        this.multiplayer.triggerEmote(mesh, "wave", foodLabels[action] || "😋 Смакота!");
        this.multiplayer.spawnSparkBurst(wp, 0xfde047, 14);
      }
    }
  }

  performRideAction(action) {
    if (!this.activeRide || !this.multiplayer) return;
    const att = this.activeRide;
    const mesh = this.multiplayer.localPlayerMesh;
    this.multiplayer.setMeshRideState(mesh, att.id, action);
    this._applyRideEffectOnAttraction(att, mesh, action);
    this.multiplayer.sendRide(att.id, action);
    if (window.holidayAudio) {
      if (action === "boost" || action === "trick") window.holidayAudio.playSuccess();
      else window.holidayAudio.playPop();
    }
  }

  leaveAttraction(opts = {}) {
    if (!this.activeRide) return;
    const exitPos = this.activeRide.exitPos;
    this.activeRide = null;
    const hud = document.getElementById("ride-hud");
    if (hud) hud.style.display = "none";

    if (this.multiplayer) {
      this.multiplayer.setMeshRideState(this.multiplayer.localPlayerMesh, null, "leave");
      this.multiplayer.sendRide(null, "leave");
      if (!opts.skipMove && exitPos) {
        this.multiplayer.sendMove(exitPos.x, exitPos.z);
      }
    }
  }

  handlePlayerRideEvent(msg) {
    if (!this.multiplayer || !msg || !msg.id) return;
    if (this.multiplayer.myId && msg.id === this.multiplayer.myId) return;
    const rp = this.multiplayer.remotePlayers.get(msg.id);
    if (!rp || !rp.mesh) return;

    if (!msg.rideId || msg.action === "leave") {
      this.multiplayer.setMeshRideState(rp.mesh, null, "leave");
      return;
    }

    this.multiplayer.setMeshRideState(rp.mesh, msg.rideId, msg.action || "sit");
    const att = (this.scene3D?.attractions || []).find(a => a.id === msg.rideId);
    if (att && msg.action && msg.action !== "sit") {
      this._applyRideEffectOnAttraction(att, rp.mesh, msg.action);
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

    fetch(`/api/leaderboard?_=${Date.now()}`, { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data && data.leaderboard && data.leaderboard.length > 0) {
          list.innerHTML = "";
          data.leaderboard.forEach((item, index) => {
            const row = document.createElement("div");
            row.className = "leader-row";
            const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}.`;
            const safeName = (item.name || "Учень").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            const delBtnHTML = this.adminPin
              ? `<button class="btn-delete-nick" title="Видалити зайвий нікнейм (адмін)">🗑️</button>`
              : "";
            row.innerHTML = `
              <div class="leader-rank">${medal}</div>
              <div class="leader-avatar">${item.avatar || "⭐"}</div>
              <div class="leader-name">${safeName}</div>
              <div class="leader-xp">${item.xp || 0} XP</div>
              ${delBtnHTML}
            `;
            const delBtn = row.querySelector(".btn-delete-nick");
            if (delBtn) {
              delBtn.addEventListener("click", () => {
                this.deleteStudentNickname(item.name, () => this.renderLeaderboardModal());
              });
            }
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
  // ===== Admin Panel Implementation =====
  _setupAdminPanel() {
    const adminBtn = document.getElementById("btn-admin-modal");
    if (adminBtn) {
      adminBtn.addEventListener("click", () => this.openAdminModal());
    }

    // Secret shortcut: Ctrl+Shift+A
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a" || e.code === "KeyA")) {
        e.preventDefault();
        this.openAdminModal();
      }
    });

    // Logo triple click
    const logoArea = document.querySelector(".logo-area");
    if (logoArea) {
      let clicks = 0;
      let timer = null;
      logoArea.addEventListener("click", () => {
        clicks++;
        clearTimeout(timer);
        timer = setTimeout(() => { clicks = 0; }, 1200);
        if (clicks >= 3) {
          clicks = 0;
          this.openAdminModal();
        }
      });
    }

    // Auto-open if ?admin in URL
    if (window.location.search.includes("admin") || window.location.hash.includes("admin") || window.location.pathname.includes("admin")) {
      setTimeout(() => this.openAdminModal(), 600);
    }

    // PIN submit
    const pinInput = document.getElementById("admin-pin-input");
    const pinSubmit = document.getElementById("admin-pin-submit");
    const submitPin = () => {
      const pin = (pinInput ? pinInput.value : "").trim();
      if (!pin) return;
      this.verifyAndLoginAdmin(pin);
    };

    if (pinSubmit) pinSubmit.addEventListener("click", submitPin);
    if (pinInput) {
      pinInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") submitPin();
      });
    }

    // Refresh button
    const refreshBtn = document.getElementById("admin-refresh-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => this.loadAdminSubmissions());
    }

    // Filter by status / day (including pending from previous days)
    const filterSelect = document.getElementById("admin-sub-filter");
    if (filterSelect) {
      filterSelect.addEventListener("change", () => {
        this.renderAdminSubmissions(this._adminSubmissions || [], this._adminActiveDay);
      });
    }

    // Download All Available Media button
    const downloadAllBtn = document.getElementById("admin-download-all-btn");
    if (downloadAllBtn) {
      downloadAllBtn.addEventListener("click", () => {
        const sourceList = this._filteredAdminSubmissions || this._adminSubmissions || [];
        const list = sourceList.filter(s => s.hasMedia || s.mediaData || s.imageData);
        if (list.length === 0) {
          this.showToast("Немає медіафайлів для збереження.");
          return;
        }
        list.forEach((sub, idx) => {
          setTimeout(() => {
            this.downloadAdminSubmissionMedia(sub);
          }, idx * 280);
        });
        this.showToast(`💾 Завантаження ${list.length} файл(ів) розпочато!`);
      });
    }

    // Admin Tabs Switching
    const tabSubs = document.getElementById("admin-tab-subs");
    const tabTasks = document.getElementById("admin-tab-tasks");
    const tabPlayers = document.getElementById("admin-tab-players");
    const viewSubs = document.getElementById("admin-view-subs");
    const viewTasks = document.getElementById("admin-view-tasks");
    const viewPlayers = document.getElementById("admin-view-players");

    const activateAdminTab = (which) => {
      if (tabSubs) tabSubs.classList.toggle("active-tab", which === "subs");
      if (tabTasks) tabTasks.classList.toggle("active-tab", which === "tasks");
      if (tabPlayers) tabPlayers.classList.toggle("active-tab", which === "players");
      if (viewSubs) viewSubs.style.display = which === "subs" ? "flex" : "none";
      if (viewTasks) viewTasks.style.display = which === "tasks" ? "flex" : "none";
      if (viewPlayers) viewPlayers.style.display = which === "players" ? "flex" : "none";
      const scrollBody = document.querySelector("#admin-modal .admin-modal-body");
      if (scrollBody) scrollBody.scrollTop = 0;
    };

    if (tabSubs) {
      tabSubs.addEventListener("click", () => {
        activateAdminTab("subs");
        this.loadAdminSubmissions();
      });
    }
    if (tabTasks) {
      tabTasks.addEventListener("click", () => {
        activateAdminTab("tasks");
        this.initTaskEditor();
        this.fetchTasks(() => this.initTaskEditor());
      });
    }
    if (tabPlayers) {
      tabPlayers.addEventListener("click", () => {
        activateAdminTab("players");
        this.loadAdminPlayers();
      });
    }

    const playersRefreshBtn = document.getElementById("admin-players-refresh-btn");
    if (playersRefreshBtn) {
      playersRefreshBtn.addEventListener("click", () => this.loadAdminPlayers());
    }

    // Manual XP / Day award controls
    const awardDaySelect = document.getElementById("admin-award-day");
    const awardXpInput = document.getElementById("admin-award-xp");
    if (awardDaySelect) {
      let opts = `<option value="">✨ Тільки XP (без прив'язки до дня)</option>`;
      for (let d = 1; d <= 31; d++) {
        const taskObj = (window.ADVENT_DAYS || []).find(t => t.day === d);
        const defXp = taskObj ? taskObj.xp : 50;
        opts += `<option value="${d}" data-xp="${defXp}">📅 День ${d} (+${defXp} XP)</option>`;
      }
      awardDaySelect.innerHTML = opts;
      const curActive = this.getRealKyivActiveDay();
      if (curActive >= 1 && curActive <= 31) {
        awardDaySelect.value = String(curActive);
        const selOpt = awardDaySelect.selectedOptions[0];
        if (selOpt && awardXpInput) awardXpInput.value = selOpt.getAttribute("data-xp") || "50";
      }
      awardDaySelect.addEventListener("change", () => {
        const selOpt = awardDaySelect.selectedOptions[0];
        if (selOpt && awardXpInput && selOpt.getAttribute("data-xp")) {
          awardXpInput.value = selOpt.getAttribute("data-xp");
        }
      });
    }

    const awardSubmitBtn = document.getElementById("admin-award-submit-btn");
    if (awardSubmitBtn) {
      awardSubmitBtn.addEventListener("click", () => {
        const nameEl = document.getElementById("admin-award-name");
        const dayEl = document.getElementById("admin-award-day");
        const xpEl = document.getElementById("admin-award-xp");
        const studentName = nameEl ? nameEl.value.trim() : "";
        const dayVal = dayEl && dayEl.value ? parseInt(dayEl.value, 10) : null;
        const xpVal = xpEl ? parseInt(xpEl.value, 10) : 50;
        if (!studentName) {
          this.showToast("Вкажіть ім'я учня для нарахування досвіду.");
          if (nameEl) nameEl.focus();
          return;
        }
        this.awardStudentXP(studentName, dayVal, xpVal, null, true, () => {
          this.loadAdminPlayers();
        });
      });
    }

    // Direct Student XP & Days Editor controls
    const editCancelBtn = document.getElementById("admin-edit-cancel-btn");
    if (editCancelBtn) {
      editCancelBtn.addEventListener("click", () => {
        const box = document.getElementById("admin-player-editor");
        if (box) box.style.display = "none";
        this._editingPlayerName = null;
      });
    }
    const editXpMinus = document.getElementById("admin-edit-xp-minus");
    const editXpPlus = document.getElementById("admin-edit-xp-plus");
    const editXpInput = document.getElementById("admin-edit-xp");
    if (editXpMinus && editXpInput) {
      editXpMinus.addEventListener("click", () => {
        editXpInput.value = Math.max(0, (parseInt(editXpInput.value, 10) || 0) - 50);
      });
    }
    if (editXpPlus && editXpInput) {
      editXpPlus.addEventListener("click", () => {
        editXpInput.value = Math.max(0, (parseInt(editXpInput.value, 10) || 0) + 50);
      });
    }
    const editDaysToday = document.getElementById("admin-edit-days-today");
    if (editDaysToday) {
      editDaysToday.addEventListener("click", () => {
        const maxDay = Math.max(1, Math.min(31, this.serverKyiv ? (this.serverKyiv.activeAdventDay || 6) : 6));
        this._editingDaysSet = new Set();
        for (let d = 1; d <= maxDay; d++) this._editingDaysSet.add(d);
        this._refreshAdminEditDaysGrid();
      });
    }
    const editDaysClear = document.getElementById("admin-edit-days-clear");
    if (editDaysClear) {
      editDaysClear.addEventListener("click", () => {
        this._editingDaysSet = new Set();
        this._refreshAdminEditDaysGrid();
      });
    }
    const editSaveBtn = document.getElementById("admin-edit-save-btn");
    if (editSaveBtn) {
      editSaveBtn.addEventListener("click", () => this.saveAdminPlayerEdit());
    }

    const saveTaskBtn = document.getElementById("admin-task-save-btn");
    if (saveTaskBtn) {
      saveTaskBtn.addEventListener("click", () => this.saveEditedTask());
    }

    // Lightbox close & download (supports both image and video)
    const lightbox = document.getElementById("image-lightbox");
    const lightboxClose = document.getElementById("lightbox-close");
    const lightboxDownload = document.getElementById("lightbox-download");
    const closeLightbox = () => {
      if (lightbox) {
        lightbox.classList.remove("active");
        const lbVid = document.getElementById("lightbox-video");
        if (lbVid) { lbVid.pause(); lbVid.src = ""; lbVid.style.display = "none"; }
        const lbImg = document.getElementById("lightbox-img");
        if (lbImg) { lbImg.src = ""; lbImg.style.display = "none"; }
        this._lightboxMedia = null;
      }
    };
    if (lightboxDownload) {
      lightboxDownload.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this._lightboxMedia) {
          if (this._lightboxMedia.sub) {
            this.downloadAdminSubmissionMedia(this._lightboxMedia.sub);
          } else if (this._lightboxMedia.dataUrl) {
            const { dataUrl, studentName, day, mediaType } = this._lightboxMedia;
            this.downloadMediaDataUrl(dataUrl, studentName, day, mediaType);
          }
        }
      });
    }
    if (lightboxClose) {
      lightboxClose.addEventListener("click", closeLightbox);
    }
    if (lightbox) {
      lightbox.addEventListener("click", (e) => {
        if (e.target === lightbox) closeLightbox();
      });
    }
  }

  openAdminModal() {
    const modal = document.getElementById("admin-modal");
    if (!modal) return;
    const loginBox = document.getElementById("admin-login-box");
    const content = document.getElementById("admin-panel-content");
    const pinErr = document.getElementById("admin-pin-error");
    if (pinErr) pinErr.style.display = "none";

    if (this.adminPin) {
      if (loginBox) loginBox.style.display = "none";
      if (content) content.style.display = "flex";
      this.loadAdminSubmissions();
      this.initTaskEditor();
    } else {
      if (loginBox) loginBox.style.display = "flex";
      if (content) content.style.display = "none";
      const pinInp = document.getElementById("admin-pin-input");
      if (pinInp) {
        pinInp.value = "";
        setTimeout(() => pinInp.focus(), 150);
      }
    }
    modal.classList.add("active");
  }

  verifyAndLoginAdmin(pin) {
    const pinErr = document.getElementById("admin-pin-error");
    if (pinErr) pinErr.style.display = "none";

    fetch(`/api/admin/submissions?pin=${encodeURIComponent(pin)}`)
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          this.adminPin = pin;
          sessionStorage.setItem("advent_admin_pin", pin);
          const loginBox = document.getElementById("admin-login-box");
          const content = document.getElementById("admin-panel-content");
          if (loginBox) loginBox.style.display = "none";
          if (content) content.style.display = "flex";
          this.renderAdminSubmissions(data.submissions || [], data.activeAdventDay);
          this.initTaskEditor();
          this.showToast("🛡️ Вхід в панель вчителя успішний!");
        } else {
          if (pinErr) {
            pinErr.textContent = data.error || "Невірний ПІН-код!";
            pinErr.style.display = "block";
          }
        }
      })
      .catch(() => {
        if (pinErr) {
          pinErr.textContent = "Помилка зв'язку з сервером.";
          pinErr.style.display = "block";
        }
      });
  }

  loadAdminSubmissions() {
    if (!this.adminPin) return;
    const list = document.getElementById("admin-submissions-list");
    if (list) list.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--text-muted);">Завантаження скріншотів...</div>`;

    fetch(`/api/admin/submissions?pin=${encodeURIComponent(this.adminPin)}`)
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          this.renderAdminSubmissions(data.submissions || [], data.activeAdventDay);
        } else {
          if (data.error && data.error.includes("ПІН")) {
            this.adminPin = "";
            sessionStorage.removeItem("advent_admin_pin");
            this.openAdminModal();
          }
        }
      })
      .catch(() => {
        if (list) list.innerHTML = `<div style="text-align: center; color: #f87171;">Помилка завантаження скріншотів.</div>`;
      });
  }

  downloadMediaDataUrl(dataUrl, studentName, day, mediaType) {
    if (!dataUrl) {
      this.showToast("❌ Медіафайл відсутній або вже видалено.");
      return;
    }

    // Determine file extension from data URL MIME type
    let ext = mediaType === "video" ? "mp4" : "png";
    const mimeMatch = dataUrl.match(/^data:([^;]+);/);
    if (mimeMatch && mimeMatch[1]) {
      const subType = mimeMatch[1].split("/")[1] || "";
      const map = { jpeg: "jpg", quicktime: "mov", "x-msvideo": "avi", "x-matroska": "mkv" };
      const cleanSub = subType.split("+")[0].toLowerCase();
      if (cleanSub) ext = map[cleanSub] || cleanSub;
    }

    const safeName = (studentName || "Учень")
      .replace(/[\\/:*?"<>|]/g, "_")
      .trim()
      .replace(/\s+/g, "_");
    const filename = `Звіт_День_${day}_${safeName}.${ext}`;

    const triggerBlobDownload = (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      this.showToast(`💾 Збережено: ${filename}`);
    };

    fetch(dataUrl)
      .then(res => res.blob())
      .then(triggerBlobDownload)
      .catch(() => {
        // Fallback direct download if fetch(dataUrl) fails
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        this.showToast(`💾 Збережено: ${filename}`);
      });
  }

  getAdminMediaUrl(sub, download = false) {
    if (!sub || !sub.id || !this.adminPin) return "";
    const stamp = encodeURIComponent(sub.submittedAt || "");
    const base = `/api/admin/media?id=${encodeURIComponent(sub.id)}&pin=${encodeURIComponent(this.adminPin)}&t=${stamp}`;
    return download ? `${base}&download=1` : base;
  }

  downloadAdminSubmissionMedia(sub) {
    if (!sub) return;
    if (sub.mediaData || sub.imageData) {
      const dUrl = sub.mediaData || sub.imageData;
      const mType = sub.mediaType || (dUrl.startsWith("data:video/") ? "video" : "image");
      this.downloadMediaDataUrl(dUrl, sub.studentName, sub.day, mType);
      return;
    }
    const url = this.getAdminMediaUrl(sub, true);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    this.showToast(`💾 Завантаження звіту за День ${sub.day} (${sub.studentName})...`);
  }

  renderAdminSubmissions(subs, serverActiveDay = null) {
    this._adminSubmissions = subs || [];
    if (typeof serverActiveDay === "number" && serverActiveDay >= 0) {
      this._adminActiveDay = serverActiveDay;
    }
    const activeDay = Number(
      typeof serverActiveDay === "number"
        ? serverActiveDay
        : (this._adminActiveDay !== undefined ? this._adminActiveDay : this.getRealKyivActiveDay())
    ) || 0;

    const list = document.getElementById("admin-submissions-list");
    const stats = document.getElementById("admin-stats-text");
    const downloadAllBtn = document.getElementById("admin-download-all-btn");
    const filterSelect = document.getElementById("admin-sub-filter");
    if (!list) return;

    const pendingCount = this._adminSubmissions.filter(s => s.status === "pending").length;
    const pastPendingCount = this._adminSubmissions.filter(
      s => s.status === "pending" && activeDay > 0 && s.day < activeDay
    ).length;

    let filterVal = filterSelect ? filterSelect.value : "all";
    if (filterSelect) {
      const daysWithSubs = Array.from(new Set(this._adminSubmissions.map(s => s.day))).sort((a, b) => a - b);
      const existingVal = filterVal;
      filterSelect.innerHTML = `
        <option value="all">📋 Усі звіти (${this._adminSubmissions.length})</option>
        <option value="pending">⏳ Очікують перевірки (${pendingCount})</option>
        <option value="pending_past">📌 За попередні дні очікують (${pastPendingCount})</option>
      `;
      daysWithSubs.forEach(d => {
        const cnt = this._adminSubmissions.filter(s => s.day === d).length;
        const pend = this._adminSubmissions.filter(s => s.day === d && s.status === "pending").length;
        const opt = document.createElement("option");
        opt.value = `day:${d}`;
        opt.textContent = `📅 День ${d} (${cnt} шт.${pend > 0 ? `, ⏳ ${pend}` : ""})`;
        filterSelect.appendChild(opt);
      });
      if (Array.from(filterSelect.options).some(o => o.value === existingVal)) {
        filterSelect.value = existingVal;
      } else {
        filterVal = "all";
        filterSelect.value = "all";
      }
    }

    let visibleSubs = this._adminSubmissions;
    if (filterVal === "pending") {
      visibleSubs = visibleSubs.filter(s => s.status === "pending");
    } else if (filterVal === "pending_past") {
      visibleSubs = visibleSubs.filter(s => s.status === "pending" && activeDay > 0 && s.day < activeDay);
    } else if (filterVal.startsWith("day:")) {
      const targetDay = parseInt(filterVal.slice(4), 10);
      visibleSubs = visibleSubs.filter(s => s.day === targetDay);
    }
    this._filteredAdminSubmissions = visibleSubs;

    const downloadableCount = visibleSubs.filter(s => s.hasMedia || s.mediaData || s.imageData).length;

    if (stats) {
      const pastNote = pastPendingCount > 0 ? ` (за попередні дні: ${pastPendingCount})` : "";
      stats.textContent = `Очікують перевірки: ${pendingCount}${pastNote} | Всього: ${this._adminSubmissions.length}`;
    }
    if (downloadAllBtn) {
      if (downloadableCount > 0) {
        downloadAllBtn.style.display = "inline-flex";
        downloadAllBtn.textContent = `💾 Зберегти всі медіа (${downloadableCount})`;
      } else {
        downloadAllBtn.style.display = "none";
      }
    }

    if (this._adminSubmissions.length === 0) {
      list.innerHTML = `<div style="text-align: center; padding: 30px; color: var(--text-muted);">Поки що жоден учень не надіслав звітів. ❄️</div>`;
      return;
    }

    if (visibleSubs.length === 0) {
      list.innerHTML = `<div style="text-align: center; padding: 30px; color: var(--text-muted);">За цим фільтром звітів немає. ✨</div>`;
      return;
    }

    list.innerHTML = "";
    visibleSubs.forEach(sub => {
      const card = document.createElement("div");
      card.className = `admin-sub-card status-${sub.status}`;

      const dateStr = sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }) : "";
      const dayData = (window.ADVENT_DAYS || []).find(d => d.day === sub.day) || {};
      const inlineMedia = sub.mediaData || sub.imageData || '';
      const subMediaType = sub.mediaType || (inlineMedia.startsWith('data:video/') ? 'video' : 'image');
      const hasMedia = Boolean(sub.hasMedia || inlineMedia);
      const subMediaSrc = inlineMedia || (hasMedia ? this.getAdminMediaUrl(sub, false) : '');
      const isPastPending = sub.status === "pending" && activeDay > 0 && sub.day < activeDay;
      const pastBadgeHTML = isPastPending
        ? `<span class="admin-past-badge">📌 З попереднього дня (до 00:00)</span>`
        : '';

      let statusBadge = "";
      if (sub.status === "approved") {
        statusBadge = `<span style="color: #34d399; font-weight: 700;">✓ Схвалено (+${sub.xp} XP видано)</span>`;
      } else if (sub.status === "rejected") {
        statusBadge = `<span style="color: #f87171; font-weight: 700;">✕ Відхилено (${sub.rejectReason || "без причини"})</span>`;
      } else {
        statusBadge = `<span style="color: #fbbf24; font-weight: 700;">⏳ Очікує перевірки</span>`;
      }

      const commentHTML = sub.comment
        ? `<div class="admin-sub-comment">💬 "${sub.comment.replace(/</g, '&lt;').replace(/>/g, '&gt;')}"</div>`
        : '';

      const mediaLabel = subMediaType === 'video' ? '🎬 Відео' : '📸 Фото';

      let thumbHTML;
      if (!hasMedia) {
        thumbHTML = `<div class="admin-sub-thumb-empty" title="Файл видалено після підтвердження для економії пам'яті">✅<br>Медіа<br>видалено</div>`;
      } else if (subMediaType === 'video') {
        thumbHTML = `<video src="${subMediaSrc}" preload="metadata" class="admin-sub-thumb" muted title="Натисни для перегляду"></video>`;
      } else {
        thumbHTML = `<img src="${subMediaSrc}" loading="lazy" decoding="async" class="admin-sub-thumb" alt="Скріншот" title="Натисни для збільшення">`;
      }

      const downloadBtnHTML = hasMedia
        ? `<button class="btn-admin-download" data-id="${sub.id}" title="Завантажити на пристрій">💾 Зберегти ${subMediaType === 'video' ? 'відео' : 'фото'}</button>`
        : '';

      card.innerHTML = `
        ${thumbHTML}
        <div class="admin-sub-info">
          <div class="admin-sub-title">
            <span>${sub.avatar || '⭐'} <strong>${sub.studentName}</strong></span>
            <span style="color: #93c5fd; margin-left: 8px;">День ${sub.day}: "${dayData.title || ''}"</span>
            ${pastBadgeHTML}
          </div>
          <div class="admin-sub-meta">
            <span>Надіслано: ${dateStr}</span> • <span>Тип: ${mediaLabel}</span> • <span>Нагорода: +${sub.xp || 50} XP</span>
          </div>
          ${commentHTML}
          <div style="font-size: 0.84rem; margin-top: 2px;">Статус: ${statusBadge}</div>
          <div class="admin-sub-actions">
            ${downloadBtnHTML}
            ${sub.status !== 'approved' ? `<button class="btn-admin-approve" data-id="${sub.id}">✓ Схвалити та нагородити (+${sub.xp || 50} XP)</button>` : ''}
            ${sub.status !== 'approved' ? `<button class="btn-admin-reassign" data-id="${sub.id}" title="Якщо учень скинув звіт не в той день">📅 За інший день</button>` : ''}
            ${sub.status !== 'rejected' ? `<button class="btn-admin-reject" data-id="${sub.id}">✕ Відхилити</button>` : ''}
          </div>
        </div>
      `;

      // Click thumb -> lightbox (supports both image and video)
      const thumb = card.querySelector(".admin-sub-thumb");
      if (thumb && hasMedia) {
        thumb.addEventListener("click", () => {
          const lb = document.getElementById("image-lightbox");
          const lbImg = document.getElementById("lightbox-img");
          const lbVid = document.getElementById("lightbox-video");
          if (!lb) return;

          this._lightboxMedia = {
            sub,
            dataUrl: inlineMedia || null,
            studentName: sub.studentName,
            day: sub.day,
            mediaType: subMediaType
          };

          if (subMediaType === 'video' && lbVid) {
            if (lbImg) { lbImg.src = ""; lbImg.style.display = "none"; }
            lbVid.src = subMediaSrc;
            lbVid.style.display = "block";
          } else if (lbImg) {
            if (lbVid) { lbVid.pause(); lbVid.src = ""; lbVid.style.display = "none"; }
            lbImg.src = subMediaSrc;
            lbImg.style.display = "block";
          }
          lb.classList.add("active");
        });
      }

      // Download single photo/video
      const dlBtn = card.querySelector(".btn-admin-download");
      if (dlBtn && hasMedia) {
        dlBtn.addEventListener("click", () => {
          this.downloadAdminSubmissionMedia(sub);
        });
      }

      // Approve action
      const approveBtn = card.querySelector(".btn-admin-approve");
      if (approveBtn) {
        approveBtn.addEventListener("click", () => this.reviewSubmission(sub.id, "approve"));
      }

      // Reassign to another day (if child uploaded to wrong day)
      const reassignBtn = card.querySelector(".btn-admin-reassign");
      if (reassignBtn) {
        reassignBtn.addEventListener("click", () => {
          const inputDay = prompt(`За який день (1–31) зарахувати цей звіт учня ${sub.studentName}?`, String(sub.day));
          if (inputDay === null) return;
          const targetDay = parseInt(inputDay.trim(), 10);
          if (isNaN(targetDay) || targetDay < 1 || targetDay > 31) {
            this.showToast("❌ Вкажіть коректний номер дня (від 1 до 31).");
            return;
          }
          const taskObj = (window.ADVENT_DAYS || []).find(d => d.day === targetDay);
          const xpForDay = taskObj ? taskObj.xp : (sub.xp || 50);
          this.awardStudentXP(sub.studentName, targetDay, xpForDay, sub.id, true, () => {
            this.loadAdminSubmissions();
          });
        });
      }

      // Reject action
      const rejectBtn = card.querySelector(".btn-admin-reject");
      if (rejectBtn) {
        rejectBtn.addEventListener("click", () => {
          const reason = prompt("Вкажіть причину відхилення для учня (або залиште стандартну):", "Звіт не відповідає завданню");
          if (reason !== null) {
            this.reviewSubmission(sub.id, "reject", reason);
          }
        });
      }

      list.appendChild(card);
    });
  }

  reviewSubmission(id, action, reason = "") {
    if (!this.adminPin) return;

    fetch("/api/admin/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: this.adminPin,
        id,
        action,
        reason
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          if (action === "approve") {
            this.showToast(`🎉 Завдання схвалено! Нагороду видано учню ${data.submission.studentName}!`);
          } else {
            this.showToast(`🗑️ Звіт відхилено та прибрано зі списку.`);
          }
          this.loadAdminSubmissions();
        } else {
          this.showToast(`Помилка: ${data.error || "Не вдалося виконати дію"}`);
        }
      })
      .catch(() => {
        this.showToast("Помилка зв'язку з сервером.");
      });
  }

  loadAdminPlayers() {
    const list = document.getElementById("admin-players-list");
    if (list) {
      list.innerHTML = `<div style="text-align: center; padding: 20px; color: var(--text-muted);">Завантаження списку учнів...</div>`;
    }

    fetch(`/api/leaderboard?_=${Date.now()}`, { cache: "no-store" })
      .then(r => r.json())
      .then(data => {
        if (data && data.success) {
          this.renderAdminPlayers(data.leaderboard || []);
        }
      })
      .catch(() => {
        if (list) list.innerHTML = `<div style="text-align: center; color: #f87171;">Помилка завантаження списку.</div>`;
      });
  }

  renderAdminPlayers(players) {
    const list = document.getElementById("admin-players-list");
    const stats = document.getElementById("admin-players-stats");
    if (!list) return;

    if (stats) {
      stats.textContent = `Усього в рейтингу: ${players.length}`;
    }

    const datalist = document.getElementById("admin-award-names-list");
    if (datalist) {
      datalist.innerHTML = "";
      players.forEach(p => {
        const opt = document.createElement("option");
        opt.value = p.name || "";
        datalist.appendChild(opt);
      });
    }

    if (players.length === 0) {
      list.innerHTML = `<div style="text-align: center; padding: 28px; color: var(--text-muted);">Поки що у рейтингу немає жодного учня. ❄️</div>`;
      return;
    }

    list.innerHTML = "";
    players.forEach((p, idx) => {
      const row = document.createElement("div");
      row.className = "leader-row";
      const daysArr = Array.isArray(p.completedDays) ? p.completedDays.slice().sort((a, b) => a - b) : [];
      const daysCount = daysArr.length;
      const daysPreview = daysCount > 0 ? daysArr.map(d => `№${d}`).join(", ") : "немає";
      const safeName = (p.name || "Учень").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      row.innerHTML = `
        <div class="leader-rank">${idx + 1}.</div>
        <div class="leader-avatar">${p.avatar || "⭐"}</div>
        <div class="leader-name">
          <div>${safeName}</div>
          <div style="font-size: 0.74rem; color: var(--text-muted);">Днів: ${daysCount}/31 (${daysPreview})</div>
        </div>
        <div class="leader-xp">${p.xp || 0} XP</div>
        <button class="btn-edit-nick" title="Змінити XP та пройдені дні">✏️ Редагувати</button>
        <button class="btn-award-nick" title="Швидко додати день або досвід">+День/XP</button>
        <button class="btn-delete-nick" title="Видалити нікнейм із рейтингу">🗑️</button>
      `;
      const editBtn = row.querySelector(".btn-edit-nick");
      if (editBtn) {
        editBtn.addEventListener("click", () => this.openAdminPlayerEditor(p));
      }
      const awardBtn = row.querySelector(".btn-award-nick");
      if (awardBtn) {
        awardBtn.addEventListener("click", () => {
          const nameInput = document.getElementById("admin-award-name");
          const daySelect = document.getElementById("admin-award-day");
          if (nameInput) {
            nameInput.value = p.name || "";
            nameInput.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          if (daySelect) daySelect.focus();
          this.showToast(`⭐ Обрано: ${p.name}. Обери день/XP зверху та натисни «Нарахувати»!`);
        });
      }
      const delBtn = row.querySelector(".btn-delete-nick");
      if (delBtn) {
        delBtn.addEventListener("click", () => {
          this.deleteStudentNickname(p.name, () => {
            this.loadAdminPlayers();
            this.loadAdminSubmissions();
          });
        });
      }
      list.appendChild(row);
    });
  }

  _refreshAdminEditDaysGrid() {
    const grid = document.getElementById("admin-edit-days-grid");
    const countEl = document.getElementById("admin-edit-days-count");
    if (!grid) return;
    const daysSet = this._editingDaysSet || new Set();
    if (countEl) {
      countEl.textContent = `Пройдені дні (${daysSet.size} / 31):`;
    }
    grid.innerHTML = "";
    for (let d = 1; d <= 31; d++) {
      const btn = document.createElement("button");
      btn.type = "button";
      const active = daysSet.has(d);
      btn.className = `admin-day-toggle${active ? " active" : ""}`;
      btn.textContent = active ? `✓ ${d}` : `${d}`;
      btn.title = active ? `Зняти День ${d}` : `Зарахувати День ${d}`;
      btn.addEventListener("click", () => {
        if (daysSet.has(d)) daysSet.delete(d);
        else daysSet.add(d);
        this._refreshAdminEditDaysGrid();
      });
      grid.appendChild(btn);
    }
  }

  openAdminPlayerEditor(player) {
    if (!player || !player.name) return;
    const box = document.getElementById("admin-player-editor");
    const titleEl = document.getElementById("admin-edit-title");
    const xpInput = document.getElementById("admin-edit-xp");
    if (!box) return;

    this._editingPlayerName = player.name;
    this._editingDaysSet = new Set(Array.isArray(player.completedDays) ? player.completedDays.map(n => parseInt(n, 10)).filter(n => n >= 1 && n <= 31) : []);

    if (titleEl) {
      titleEl.textContent = `✏️ ${player.avatar || "⭐"} ${player.name}`;
    }
    if (xpInput) {
      xpInput.value = Number(player.xp) || 0;
    }
    this._refreshAdminEditDaysGrid();
    box.style.display = "flex";
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  saveAdminPlayerEdit() {
    if (!this.adminPin || !this._editingPlayerName) return;
    const xpInput = document.getElementById("admin-edit-xp");
    const xp = xpInput ? Math.max(0, parseInt(xpInput.value, 10) || 0) : 0;
    const completedDays = Array.from(this._editingDaysSet || []).sort((a, b) => a - b);

    fetch("/api/admin/update-player", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: this.adminPin,
        studentName: this._editingPlayerName,
        xp,
        completedDays
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data && data.success) {
          this.showToast(`✅ Збережено для ${data.profile.name}: ${data.profile.xp} XP, днів: ${data.profile.completedDays.length}/31`);
          const box = document.getElementById("admin-player-editor");
          if (box) box.style.display = "none";
          this._editingPlayerName = null;
          this.loadAdminPlayers();
        } else {
          this.showToast(`❌ Помилка: ${(data && data.error) || "Не вдалося зберегти"}`);
        }
      })
      .catch(() => {
        this.showToast("❌ Помилка зв'язку з сервером.");
      });
  }

  awardStudentXP(studentName, day, xp, sourceSubmissionId = null, forceXp = true, onSuccess = null) {
    if (!this.adminPin || !studentName) return;
    fetch("/api/admin/award", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: this.adminPin,
        studentName,
        day,
        xp,
        sourceSubmissionId,
        forceXp
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data && data.success) {
          const dayNote = day ? ` (День ${day})` : "";
          this.showToast(`🎉 Нараховано +${xp} XP${dayNote} для ${data.profile.name}!`);
          if (typeof onSuccess === "function") onSuccess(data);
        } else {
          this.showToast(`❌ Помилка: ${(data && data.error) || "Не вдалося нарахувати"}`);
        }
      })
      .catch(() => {
        this.showToast("❌ Помилка зв'язку з сервером.");
      });
  }

  deleteStudentNickname(name, onSuccess = null) {
    if (!this.adminPin || !name) return;
    if (!confirm(`Видалити нікнейм "${name}" з рейтингу класу?`)) return;

    fetch("/api/admin/delete-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: this.adminPin,
        name
      })
    })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          this.showToast(`🗑️ Нікнейм "${name}" видалено з рейтингу!`);
          if (typeof onSuccess === "function") onSuccess(data.leaderboard || []);
        } else {
          this.showToast(`Помилка: ${data.error || "Не вдалося видалити"}`);
        }
      })
      .catch(() => {
        this.showToast("Помилка зв'язку з сервером.");
      });
  }

  // Task Editor for Admin
  initTaskEditor() {
    const select = document.getElementById("admin-task-day-select");
    if (!select) return;

    if (select.options.length === 0) {
      for (let i = 1; i <= 31; i++) {
        const opt = document.createElement("option");
        opt.value = i;
        const d = (window.ADVENT_DAYS || []).find(item => item.day === i);
        opt.textContent = `День ${i}: ${d ? d.title : ""}`;
        select.appendChild(opt);
      }
      select.addEventListener("change", (e) => {
        this.populateTaskEditor(parseInt(e.target.value, 10));
      });
    }

    const curDay = parseInt(select.value, 10) || 1;
    this.populateTaskEditor(curDay);
  }

  populateTaskEditor(day) {
    const d = (window.ADVENT_DAYS || []).find(item => item.day === day);
    if (!d) return;

    const titleInp = document.getElementById("admin-task-title");
    const catInp = document.getElementById("admin-task-category");
    const emojiInp = document.getElementById("admin-task-emoji");
    const xpInp = document.getElementById("admin-task-xp");
    const descInp = document.getElementById("admin-task-desc");
    const elfInp = document.getElementById("admin-task-elftip");
    const jokeInp = document.getElementById("admin-task-joke");

    if (titleInp) titleInp.value = d.title || "";
    if (catInp) catInp.value = d.category || "";
    if (emojiInp) emojiInp.value = d.emoji || "⭐";
    if (xpInp) xpInp.value = d.xp || 50;
    if (descInp) descInp.value = d.task || "";
    if (elfInp) elfInp.value = d.elfTip || "";
    if (jokeInp) jokeInp.value = d.joke || "";
  }

  saveEditedTask() {
    if (!this.adminPin) {
      this.showToast("Спочатку введіть пароль адміна!");
      return;
    }

    const select = document.getElementById("admin-task-day-select");
    const day = parseInt(select ? select.value : "1", 10);
    const saveBtn = document.getElementById("admin-task-save-btn");

    const task = {
      title: document.getElementById("admin-task-title").value.trim(),
      category: document.getElementById("admin-task-category").value.trim(),
      emoji: document.getElementById("admin-task-emoji").value.trim(),
      xp: parseInt(document.getElementById("admin-task-xp").value, 10) || 50,
      task: document.getElementById("admin-task-desc").value.trim(),
      elfTip: document.getElementById("admin-task-elftip").value.trim(),
      joke: document.getElementById("admin-task-joke").value.trim()
    };

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.innerHTML = `<span>⏳ Збереження...</span>`;
    }

    fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pin: this.adminPin,
        day,
        task
      })
    })
      .then(r => r.json())
      .then(data => {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `<span>💾 Зберегти зміни завдання</span>`;
        }
        if (data.success) {
          this.applyUpdatedTasks(data.tasks);
          const statusSpan = document.getElementById("admin-task-save-status");
          if (statusSpan) {
            statusSpan.style.display = "inline";
            setTimeout(() => { statusSpan.style.display = "none"; }, 3000);
          }
          this.showToast(`💾 Завдання Дня ${day} успішно збережено!`);
        } else {
          this.showToast(`Помилка: ${data.error || "Не вдалося зберегти"}`);
        }
      })
      .catch(() => {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = `<span>💾 Зберегти зміни завдання</span>`;
        }
        this.showToast("Помилка зв'язку з сервером");
      });
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.adventApp = new AdventApp();
});
