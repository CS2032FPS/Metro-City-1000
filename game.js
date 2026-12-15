window.MC = window.MC || {};

MC.Game = {
  canvas: null,
  ctx: null,
  minimapCanvas: null,
  minimapCtx: null,
  satCanvas: null,
  satCtx: null,

  keys: {},
  mouse: { x: 0, y: 0, worldX: 24000, worldY: 24000, down: false },

  camera: { x: 24000, y: 24000, zoom: 1.0, shakeX: 0, shakeY: 0, shakeMag: 0 },

  player: {
    x: 500 * 48 + 24,
    y: 500 * 48 + 24,
    angle: 0,
    hp: 100,
    armor: 50,
    cash: 2500,
    weaponIdx: 1,
    inventory: null,
    grenades: 3,
    fireCooldown: 0,
    reloadTimer: 0,
    dashCooldown: 0,
    inVehicle: null
  },

  wantedLevel: 0,
  wantedDecayTimer: 0,
  stuntJumps: 0,
  elapsed: 0,
  timeOfDay: 12.0, // 24-hour clock
  particles: [],
  toastTimer: 0,

  // Full-screen 1000x1000 Satellite Map state
  satView: { zoom: 0.72, panX: 500, panY: 500, dragging: false, dragStartX: 0, dragStartY: 0 },

  init() {
    this.canvas = document.getElementById("gameCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.minimapCanvas = document.getElementById("minimapCanvas");
    this.minimapCtx = this.minimapCanvas.getContext("2d");
    this.satCanvas = document.getElementById("satelliteMapCanvas");
    this.satCtx = this.satCanvas.getContext("2d");

    this.resize();
    window.addEventListener("resize", () => this.resize());

    MC.World.init();
    MC.WeaponSystem.reset();
    MC.VehicleSystem.reset();
    MC.NPCSystem.reset();
    MC.MissionSystem.reset();

    this.player.inventory = MC.WeaponSystem.createDefaultInventory();
    this.loadProgress();
    MC.VehicleSystem.spawnStarterVehicles();

    this.bindEvents();

    let lastTime = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  },

  bindEvents() {
    window.addEventListener("keydown", (e) => {
      this.keys[e.code] = true;

      if (e.code === "Tab") {
        e.preventDefault();
        MC.MissionSystem.startNextContract();
      } else if (e.code === "KeyM") {
        e.preventDefault();
        this.toggleModal("mapModal");
      } else if (e.code === "F1") {
        e.preventDefault();
        this.toggleModal("guideModal");
      } else if (e.code === "Escape") {
        document.getElementById("mapModal").classList.add("hidden");
        document.getElementById("guideModal").classList.add("hidden");
      } else if (e.code === "KeyE") {
        this.handleInteractOrVehicle();
      } else if (e.code === "KeyQ") {
        const station = MC.Audio.cycleRadio();
        this.showToast("Radio: " + station);
      } else if (e.code === "KeyH") {
        if (this.player.inVehicle) {
          if (this.player.inVehicle.model.siren) {
            this.player.inVehicle.sirenOn = !this.player.inVehicle.sirenOn;
            MC.Audio.playTone(this.player.inVehicle.sirenOn ? 740 : 420, 0.14, "sine", 0.22);
          } else {
            MC.Audio.playTone(290, 0.18, "sawtooth", 0.22);
          }
        }
      } else if (e.code === "KeyJ") {
        MC.MissionSystem.startVehicleSideJob(this.player.inVehicle);
      } else if (e.code === "KeyR") {
        this.startReload();
      } else if (e.code === "KeyG") {
        if (this.player.grenades > 0) {
          this.player.grenades--;
          MC.WeaponSystem.throwGrenade(this.player.x, this.player.y, this.player.angle);
        }
      } else if (e.code === "Space" && !this.player.inVehicle && this.player.dashCooldown <= 0) {
        // Quick tactical dodge dash on foot
        this.player.dashCooldown = 1.1;
        const nx = this.player.x + Math.cos(this.player.angle) * 68;
        const ny = this.player.y + Math.sin(this.player.angle) * 68;
        if (!MC.World.checkCircleCollision(nx, ny, 14)) {
          this.player.x = nx;
          this.player.y = ny;
          this.spawnParticles(this.player.x, this.player.y, "#38bdf8", 8, 120);
        }
      } else if (e.code.startsWith("Digit")) {
        const num = parseInt(e.code.replace("Digit", ""), 10);
        if (num >= 1 && num <= 9) {
          this.selectWeaponSlot(num - 1);
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    this.canvas.addEventListener("mousemove", (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        MC.Audio.ensureContext();
        this.mouse.down = true;
      }
    });

    window.addEventListener("mouseup", () => {
      this.mouse.down = false;
    });

    window.addEventListener("wheel", (e) => {
      if (!document.getElementById("mapModal").classList.contains("hidden")) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      for (let step = 1; step <= MC.WEAPONS.length; step++) {
        const idx = (this.player.weaponIdx + dir * step + MC.WEAPONS.length) % MC.WEAPONS.length;
        const w = MC.WEAPONS[idx];
        if (this.player.inventory[w.id].unlocked) {
          this.player.weaponIdx = idx;
          this.player.reloadTimer = 0;
          break;
        }
      }
    });

    // Satellite map & guide modal buttons
    document.getElementById("closeMapBtn").onclick = () => document.getElementById("mapModal").classList.add("hidden");
    document.getElementById("closeGuideBtn").onclick = () => document.getElementById("guideModal").classList.add("hidden");
    document.getElementById("mapZoomInBtn").onclick = () => { this.satView.zoom = Math.min(4.0, this.satView.zoom * 1.35); this.renderSatelliteModal(); };
    document.getElementById("mapZoomOutBtn").onclick = () => { this.satView.zoom = Math.max(0.54, this.satView.zoom / 1.35); this.renderSatelliteModal(); };
    document.getElementById("mapClearPinBtn").onclick = () => { MC.MissionSystem.customWaypoint = null; this.renderSatelliteModal(); };
    document.getElementById("resetSaveBtn").onclick = () => {
      localStorage.removeItem(MC.CONFIG.SAVE_KEY);
      location.reload();
    };

    // Interactive satellite map pan, hover, and click-to-waypoint
    this.satCanvas.addEventListener("mousedown", (e) => {
      this.satView.dragging = true;
      this.satView.dragStartX = e.clientX;
      this.satView.dragStartY = e.clientY;
      this.satView.moved = false;
    });

    window.addEventListener("mousemove", (e) => {
      if (document.getElementById("mapModal").classList.contains("hidden")) return;
      const rect = this.satCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (this.satView.dragging) {
        const dx = e.clientX - this.satView.dragStartX;
        const dy = e.clientY - this.satView.dragStartY;
        if (Math.hypot(dx, dy) > 4) this.satView.moved = true;
        this.satView.panX = Math.max(0, Math.min(1000, this.satView.panX - dx / this.satView.zoom));
        this.satView.panY = Math.max(0, Math.min(1000, this.satView.panY - dy / this.satView.zoom));
        this.satView.dragStartX = e.clientX;
        this.satView.dragStartY = e.clientY;
        this.renderSatelliteModal();
      }

      if (mx >= 0 && mx <= rect.width && my >= 0 && my <= rect.height) {
        const tx = Math.max(0, Math.min(999, Math.floor(this.satView.panX + (mx - rect.width * 0.5) / this.satView.zoom)));
        const ty = Math.max(0, Math.min(999, Math.floor(this.satView.panY + (my - rect.height * 0.5) / this.satView.zoom)));
        const dist = MC.getDistrictAt(tx, ty);
        document.getElementById("mapHoverInfo").textContent = `Sector: X: ${tx}, Y: ${ty} — ${dist.name}`;
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (!this.satView.dragging) return;
      this.satView.dragging = false;
      if (!this.satView.moved && !document.getElementById("mapModal").classList.contains("hidden")) {
        const rect = this.satCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        if (mx >= 0 && mx <= rect.width && my >= 0 && my <= rect.height) {
          const tx = Math.max(10, Math.min(990, Math.floor(this.satView.panX + (mx - rect.width * 0.5) / this.satView.zoom)));
          const ty = Math.max(10, Math.min(990, Math.floor(this.satView.panY + (my - rect.height * 0.5) / this.satView.zoom)));
          const TS = MC.CONFIG.TILE_SIZE;
          MC.MissionSystem.customWaypoint = { x: (tx + 0.5) * TS, y: (ty + 0.5) * TS };
          this.renderSatelliteModal();
          this.showToast(`GPS Waypoint set to X: ${tx}, Y: ${ty}`);
        }
      }
    });
  },

  toggleModal(id) {
    const el = document.getElementById(id);
    const opening = el.classList.contains("hidden");
    document.getElementById("mapModal").classList.add("hidden");
    document.getElementById("guideModal").classList.add("hidden");
    if (opening) {
      el.classList.remove("hidden");
      if (id === "mapModal") {
        const TS = MC.CONFIG.TILE_SIZE;
        this.satView.panX = Math.floor(this.player.x / TS);
        this.satView.panY = Math.floor(this.player.y / TS);
        this.renderSatelliteModal();
      }
    }
  },

  selectWeaponSlot(idx) {
    const w = MC.WEAPONS[idx];
    if (!w) return;
    if (this.player.inventory[w.id].unlocked) {
      this.player.weaponIdx = idx;
      this.player.reloadTimer = 0;
    } else {
      this.showToast(`${w.name} locked — visit an Ammu-Store ($400) to unlock all weapons!`);
    }
  },

  startReload() {
    const w = MC.WEAPONS[this.player.weaponIdx];
    const slot = this.player.inventory[w.id];
    if (w.clipSize === Infinity || slot.clip >= w.clipSize || slot.reserve <= 0 || this.player.reloadTimer > 0) return;
    this.player.reloadTimer = w.reloadTime;
    MC.Audio.playTone(440, 0.08, "triangle", 0.16);
  },

  handleInteractOrVehicle() {
    // 1. Exit vehicle if currently driving
    if (this.player.inVehicle) {
      this.exitVehicle(false);
      return;
    }

    // 2. Check nearby Service Shop (Ammu-Store, Pay 'n' Spray, Med-Bay)
    const shop = this.findNearbyShop(64);
    if (shop) {
      this.useShop(shop);
      return;
    }

    // 3. Enter nearest vehicle
    const veh = MC.VehicleSystem.findNearestEnterable(this.player.x, this.player.y, 68);
    if (veh) {
      veh.driver = "player";
      this.player.inVehicle = veh;
      MC.Audio.playTone(210, 0.1, "triangle", 0.2);
      if (veh.isPoliceAI) this.addWanted(1);
    }
  },

  exitVehicle(forced) {
    const v = this.player.inVehicle;
    if (!v) return;
    v.driver = null;
    this.player.inVehicle = null;
    const sideAngle = v.angle - Math.PI * 0.5;
    const exitX = v.x + Math.cos(sideAngle) * 34;
    const exitY = v.y + Math.sin(sideAngle) * 34;
    if (!MC.World.checkCircleCollision(exitX, exitY, 12)) {
      this.player.x = exitX;
      this.player.y = exitY;
    } else {
      this.player.x = v.x;
      this.player.y = v.y;
    }
    if (!forced) MC.Audio.playTone(180, 0.09, "triangle", 0.18);
  },

  findNearbyShop(radius) {
    for (let i = 0; i < MC.World.shops.length; i++) {
      const sh = MC.World.shops[i];
      if (Math.hypot(this.player.x - sh.x, this.player.y - sh.y) < radius) return sh;
    }
    return null;
  },

  useShop(shop) {
    if (this.player.cash < shop.cost) {
      this.showToast(`Need $${shop.cost} for ${shop.name}!`);
      return;
    }
    this.player.cash -= shop.cost;

    if (shop.type === "weapon") {
      MC.WeaponSystem.unlockAllAndRefill(this.player.inventory);
      this.player.grenades = 8;
      this.player.armor = 100;
      this.showToast("ALL 9 WEAPONS UNLOCKED + MAX AMMO & ARMOR!");
    } else if (shop.type === "repair") {
      this.wantedLevel = 0;
      if (this.player.inVehicle) {
        this.player.inVehicle.hp = this.player.inVehicle.maxHp;
      }
      this.showToast("VEHICLE REPAIRED & WANTED LEVEL CLEARED!");
    } else if (shop.type === "hospital") {
      this.player.hp = 100;
      this.player.armor = 100;
      this.showToast("FULL HEALTH & ARMOR RESTORED!");
    }

    MC.Audio.playTone(720, 0.15, "sine", 0.25);
    this.saveProgress();
  },

  update(dt) {
    this.elapsed += dt;
    this.timeOfDay = (this.timeOfDay + dt * 0.08) % 24;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        document.getElementById("toastBanner").classList.add("hidden");
      }
    }

    // Pause simulation while full-screen modals are open
    const modalOpen =
      !document.getElementById("mapModal").classList.contains("hidden") ||
      !document.getElementById("guideModal").classList.contains("hidden");
    if (modalOpen) return;

    const pl = this.player;
    if (pl.fireCooldown > 0) pl.fireCooldown -= dt;
    if (pl.dashCooldown > 0) pl.dashCooldown -= dt;

    // Reload completion
    if (pl.reloadTimer > 0) {
      pl.reloadTimer -= dt;
      if (pl.reloadTimer <= 0) {
        pl.reloadTimer = 0;
        const w = MC.WEAPONS[pl.weaponIdx];
        const slot = pl.inventory[w.id];
        const needed = w.clipSize - slot.clip;
        const transfer = Math.min(needed, slot.reserve);
        slot.clip += transfer;
        slot.reserve -= transfer;
      }
    }

    // Player movement on foot
    if (!pl.inVehicle) {
      let mx = (this.keys["KeyD"] || this.keys["ArrowRight"] ? 1 : 0) - (this.keys["KeyA"] || this.keys["ArrowLeft"] ? 1 : 0);
      let my = (this.keys["KeyS"] || this.keys["ArrowDown"] ? 1 : 0) - (this.keys["KeyW"] || this.keys["ArrowUp"] ? 1 : 0);
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
        const spd = 235;
        const nx = pl.x + mx * spd * dt;
        const ny = pl.y + my * spd * dt;
        if (!MC.World.checkCircleCollision(nx, pl.y, 13)) pl.x = nx;
        if (!MC.World.checkCircleCollision(pl.x, ny, 13)) pl.y = ny;
      }
    }

    // Camera follow + speed-adaptive zoom
    const targetZoom = pl.inVehicle
      ? Math.max(0.74, 1.0 - (pl.inVehicle.speed / 780) * 0.24)
      : 1.04;
    this.camera.zoom += (targetZoom - this.camera.zoom) * Math.min(1, dt * 4);
    this.camera.x += (pl.x - this.camera.x) * Math.min(1, dt * 10);
    this.camera.y += (pl.y - this.camera.y) * Math.min(1, dt * 10);

    if (this.camera.shakeMag > 0.2) {
      this.camera.shakeX = (Math.random() - 0.5) * this.camera.shakeMag;
      this.camera.shakeY = (Math.random() - 0.5) * this.camera.shakeMag;
      this.camera.shakeMag *= Math.pow(0.02, dt);
    } else {
      this.camera.shakeX = 0;
      this.camera.shakeY = 0;
    }

    // Mouse world aim
    this.mouse.worldX = this.camera.x + (this.mouse.x - this.canvas.width * 0.5) / this.camera.zoom;
    this.mouse.worldY = this.camera.y + (this.mouse.y - this.canvas.height * 0.5) / this.camera.zoom;
    pl.angle = Math.atan2(this.mouse.worldY - pl.y, this.mouse.worldX - pl.x);

    // Firing weapons (or Rhino Tank main cannon!)
    if (this.mouse.down && pl.fireCooldown <= 0 && pl.reloadTimer <= 0) {
      if (pl.inVehicle && pl.inVehicle.model.hasCannon) {
        pl.fireCooldown = 1.1;
        MC.WeaponSystem.fireWeapon(
          { x: pl.x, y: pl.y, inVehicle: true },
          MC.WEAPONS.find((w) => w.id === "rpg"),
          pl.angle,
          true
        );
      } else {
        const w = MC.WEAPONS[pl.weaponIdx];
        const slot = pl.inventory[w.id];
        if (slot.clip > 0) {
          if (slot.clip !== Infinity) slot.clip--;
          pl.fireCooldown = w.fireRate;
          MC.WeaponSystem.fireWeapon(pl, w, pl.angle, true);
          MC.NPCSystem.alertPanic(pl.x, pl.y, 420);
          if (slot.clip === 0 && slot.reserve > 0) {
            this.startReload();
          }
        } else if (slot.reserve > 0) {
          this.startReload();
        }
      }
    }

    // Check collectibles pickup
    for (let i = 0; i < MC.World.collectibles.length; i++) {
      const c = MC.World.collectibles[i];
      if (!c.collected && Math.hypot(pl.x - c.x, pl.y - c.y) < 38) {
        c.collected = true;
        this.addCash(500);
        MC.Audio.playTone(980, 0.16, "sine", 0.25);
        const count = this.getCollectedCount();
        this.showToast(`QUANTUM CORE COLLECTED (${count}/${MC.CONFIG.TOTAL_COLLECTIBLES}) +$500`);
        this.saveProgress();
      }
    }

    // Wanted level gradual cooldown when out of immediate combat
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer -= dt;
      if (this.wantedDecayTimer <= 0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedDecayTimer = 22;
      }
    }

    // Update subsystems
    MC.VehicleSystem.update(dt);
    MC.NPCSystem.update(dt);
    MC.WeaponSystem.update(dt);
    MC.MissionSystem.update(dt);
    MC.Audio.updateRadio(dt, !!pl.inVehicle);

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    this.updateHUD();
  },

  render() {
    MC.Renderer.renderWorld(this.ctx, this.canvas, this);
    MC.Renderer.renderMinimap(this.minimapCtx, this.minimapCanvas, this);
  },

  renderSatelliteModal() {
    const canvas = this.satCanvas;
    const ctx = this.satCtx;
    const W = canvas.width;
    const H = canvas.height;
    const z = this.satView.zoom;
    const TS = MC.CONFIG.TILE_SIZE;

    ctx.fillStyle = "#060a12";
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(z, z);
    ctx.translate(-this.satView.panX, -this.satView.panY);

    ctx.drawImage(MC.World.satelliteCanvas, 0, 0);

    // District labels
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    MC.DISTRICTS.forEach((d) => {
      const cx = (d.xMin + d.xMax) * 0.5;
      const cy = (d.yMin + d.yMax) * 0.5;
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.fillText(d.name, cx, cy);
    });

    // Shops
    MC.World.shops.forEach((sh) => {
      ctx.fillStyle = sh.color;
      ctx.beginPath();
      ctx.arc(sh.tx, sh.ty, 6 / z, 0, Math.PI * 2);
      ctx.fill();
    });

    // Active Mission / Custom Waypoint
    const wp = MC.MissionSystem.activeMission || MC.MissionSystem.customWaypoint;
    if (wp) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(wp.x / TS, wp.y / TS, 8 / z, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player marker
    const ptx = this.player.x / TS;
    const pty = this.player.y / TS;
    ctx.fillStyle = "#38bdf8";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 / z;
    ctx.beginPath();
    ctx.arc(ptx, pty, 7 / z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  },

  updateHUD() {
    const pl = this.player;
    const TS = MC.CONFIG.TILE_SIZE;
    const tx = Math.floor(pl.x / TS);
    const ty = Math.floor(pl.y / TS);
    const district = MC.getDistrictAt(tx, ty);

    document.getElementById("coordsText").textContent = `X: ${tx} | Y: ${ty}`;
    document.getElementById("districtText").textContent = district.name;
    document.getElementById("districtText").style.color = district.accent;
    document.getElementById("radioText").textContent = `RADIO: ${MC.Audio.getCurrentStation()} [Q]`;

    // Compass heading
    const dirs = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    const dirIdx = Math.round(((pl.angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8;
    document.getElementById("compassDir").textContent = dirs[dirIdx];

    // Wanted stars
    const stars = document.getElementById("wantedStars").children;
    for (let i = 0; i < 5; i++) {
      stars[i].className = i < this.wantedLevel
        ? (Math.floor(this.elapsed * 5) % 2 === 0 ? "active" : "flash")
        : "";
    }

    // Cash, HP, Armor
    document.getElementById("cashText").textContent = "$" + pl.cash.toLocaleString();
    document.getElementById("hpValue").textContent = Math.ceil(pl.hp);
    document.getElementById("hpBar").style.width = `${Math.max(0, pl.hp)}%`;
    document.getElementById("arValue").textContent = Math.ceil(pl.armor);
    document.getElementById("arBar").style.width = `${Math.max(0, pl.armor)}%`;

    // Weapon readout
    const w = MC.WEAPONS[pl.weaponIdx];
    const slot = pl.inventory[w.id];
    document.getElementById("weaponName").textContent =
      pl.inVehicle && pl.inVehicle.model.hasCannon ? "120MM TANK CANNON" : w.name;
    document.getElementById("weaponAmmo").textContent =
      pl.reloadTimer > 0
        ? "RELOADING..."
        : (w.clipSize === Infinity ? "∞" : `${slot.clip} / ${slot.reserve}`);
    document.getElementById("grenadeCount").textContent = `GRENADES: ${pl.grenades}`;

    // Mission banner
    const m = MC.MissionSystem.activeMission;
    if (m) {
      const dist = Math.round(Math.hypot(m.x - pl.x, m.y - pl.y) / TS);
      document.getElementById("missionTitle").textContent = `${m.title} — ${Math.ceil(m.timer)}s`;
      document.getElementById("missionObjective").textContent = `${m.desc} (${dist} sectors away)`;
    } else {
      document.getElementById("missionTitle").textContent = "FREE ROAM — METRO CITY (1000×1000)";
      document.getElementById("missionObjective").textContent = "Press [TAB] to accept a Contract Mission, or explore 6 districts.";
    }

    document.getElementById("collectiblesText").textContent =
      `Collectibles: ${this.getCollectedCount()} / ${MC.CONFIG.TOTAL_COLLECTIBLES}`;
    document.getElementById("stuntJumpsText").textContent = `Stunt Jumps: ${this.stuntJumps}`;

    const hrs = Math.floor(this.timeOfDay);
    const mins = Math.floor((this.timeOfDay - hrs) * 60);
    const ampm = hrs >= 12 ? "PM" : "AM";
    const dispH = hrs % 12 === 0 ? 12 : hrs % 12;
    document.getElementById("timeOfDayText").textContent =
      `${dispH}:${String(mins).padStart(2, "0")} ${ampm}`;

    // Vehicle HUD
    const vehHud = document.getElementById("hudVehicle");
    if (pl.inVehicle) {
      vehHud.classList.remove("hidden");
      document.getElementById("vehicleName").textContent = pl.inVehicle.model.name;
      const mph = Math.round(pl.inVehicle.speed * 0.22);
      const hpPct = Math.max(0, Math.round((pl.inVehicle.hp / pl.inVehicle.maxHp) * 100));
      document.getElementById("vehicleSpeed").textContent = `${mph} MPH`;
      document.getElementById("vehicleHealth").textContent = `${hpPct}%`;
    } else {
      vehHud.classList.add("hidden");
    }

    // Context interact prompt
    const prompt = document.getElementById("interactPrompt");
    const nearShop = this.findNearbyShop(64);
    const nearVeh = !pl.inVehicle ? MC.VehicleSystem.findNearestEnterable(pl.x, pl.y, 68) : null;
    if (nearShop) {
      prompt.classList.remove("hidden");
      prompt.textContent = `Press [E] to use ${nearShop.name} ($${nearShop.cost})`;
    } else if (nearVeh) {
      prompt.classList.remove("hidden");
      prompt.textContent = `Press [E] to enter ${nearVeh.model.name}`;
    } else {
      prompt.classList.add("hidden");
    }
  },

  triggerExplosion(x, y, radius, damage, byPlayer) {
    MC.Audio.playExplosion();
    this.camera.shakeMag = Math.min(26, this.camera.shakeMag + 16);
    this.spawnParticles(x, y, "#f97316", 22, 280);
    this.spawnParticles(x, y, "#facc15", 16, 210);
    this.spawnParticles(x, y, "#334155", 14, 130);

    MC.NPCSystem.alertPanic(x, y, 650);
    MC.NPCSystem.damageInRadius(x, y, radius, damage, byPlayer);
    MC.VehicleSystem.damageInRadius(x, y, radius, damage * 0.85, byPlayer);

    const dPlayer = Math.hypot(this.player.x - x, this.player.y - y);
    if (dPlayer < radius && !this.player.inVehicle) {
      this.damagePlayer(damage * 0.4 * (1 - dPlayer / radius));
    }
    if (byPlayer) this.addWanted(1);
  },

  damagePlayer(amount) {
    const pl = this.player;
    if (pl.armor > 0) {
      const absorbed = Math.min(pl.armor, amount);
      pl.armor -= absorbed;
      amount -= absorbed;
    }
    pl.hp -= amount;
    if (pl.hp <= 0) {
      // Hospital respawn
      pl.hp = 100;
      pl.armor = 25;
      pl.cash = Math.max(0, pl.cash - 250);
      this.wantedLevel = 0;
      if (pl.inVehicle) this.exitVehicle(true);
      pl.x = 500 * MC.CONFIG.TILE_SIZE + 24;
      pl.y = 500 * MC.CONFIG.TILE_SIZE + 24;
      MC.MissionSystem.failMission("Wasted — Discharged at Metro Med-Bay (-$250)");
    }
  },

  addCash(amount) {
    this.player.cash += amount;
  },

  addWanted(stars) {
    this.wantedLevel = Math.min(5, this.wantedLevel + stars);
    this.wantedDecayTimer = 24;
  },

  registerStuntJump(v) {
    this.stuntJumps++;
    const bonus = 250 + Math.round(v.speed * 0.4);
    this.addCash(bonus);
    this.showToast(`INSANE STUNT BONUS! +$${bonus}`);
    MC.Audio.playTone(760, 0.18, "triangle", 0.25);
  },

  spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      this.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        size: 2.5 + Math.random() * 4,
        color: color,
        life: 0.28 + Math.random() * 0.35,
        maxLife: 0.63
      });
    }
  },

  showToast(text) {
    const el = document.getElementById("toastBanner");
    el.textContent = text;
    el.classList.remove("hidden");
    this.toastTimer = 3.2;
  },

  getCollectedCount() {
    return MC.World.collectibles.filter((c) => c.collected).length;
  },

  getNightDarkness() {
    // Smooth dusk/night cycle between 20:00 and 05:00
    const h = this.timeOfDay;
    if (h >= 21 || h <= 4) return 0.36;
    if (h > 19 && h < 21) return ((h - 19) / 2) * 0.36;
    if (h > 4 && h < 6) return ((6 - h) / 2) * 0.36;
    return 0;
  },

  saveProgress() {
    try {
      const payload = {
        cash: this.player.cash,
        armor: this.player.armor,
        grenades: this.player.grenades,
        inventory: this.player.inventory,
        stuntJumps: this.stuntJumps,
        completedIds: MC.MissionSystem.completedIds,
        collectedIds: MC.World.collectibles.filter((c) => c.collected).map((c) => c.id)
      };
      localStorage.setItem(MC.CONFIG.SAVE_KEY, JSON.stringify(payload));
    } catch (e) {}
  },

  loadProgress() {
    try {
      const raw = localStorage.getItem(MC.CONFIG.SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.cash === "number") this.player.cash = data.cash;
      if (typeof data.armor === "number") this.player.armor = data.armor;
      if (typeof data.grenades === "number") this.player.grenades = data.grenades;
      if (typeof data.stuntJumps === "number") this.stuntJumps = data.stuntJumps;
      if (data.inventory) {
        MC.WEAPONS.forEach((w) => {
          if (data.inventory[w.id]) {
            this.player.inventory[w.id] = data.inventory[w.id];
          }
        });
      }
      if (Array.isArray(data.completedIds)) MC.MissionSystem.completedIds = data.completedIds;
      if (Array.isArray(data.collectedIds)) {
        data.collectedIds.forEach((id) => {
          if (MC.World.collectibles[id]) MC.World.collectibles[id].collected = true;
        });
      }
    } catch (e) {}
  }
};

window.addEventListener("DOMContentLoaded", () => {
  MC.Game.init();
});
