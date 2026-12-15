window.MC = window.MC || {};

MC.WEAPONS = [
  {
    id: "baton",
    slot: 1,
    name: "TACTICAL BATON",
    type: "melee",
    damage: 42,
    fireRate: 0.32,
    range: 72,
    clipSize: Infinity,
    reserveMax: Infinity,
    reloadTime: 0,
    spread: 0.35,
    pellets: 1,
    speed: 0,
    color: "#94a3b8",
    price: 0
  },
  {
    id: "pistol",
    slot: 2,
    name: "9MM TACTICAL PISTOL",
    type: "bullet",
    damage: 28,
    fireRate: 0.22,
    range: 720,
    clipSize: 15,
    reserveMax: 240,
    reloadTime: 1.0,
    spread: 0.04,
    pellets: 1,
    speed: 1450,
    color: "#facc15",
    price: 0
  },
  {
    id: "deagle",
    slot: 3,
    name: "HEAVY .50 DEAGLE",
    type: "bullet",
    damage: 68,
    fireRate: 0.42,
    range: 820,
    clipSize: 8,
    reserveMax: 120,
    reloadTime: 1.2,
    spread: 0.025,
    pellets: 1,
    speed: 1650,
    color: "#fb923c",
    price: 650
  },
  {
    id: "smg",
    slot: 4,
    name: "MICRO SMG",
    type: "bullet",
    damage: 20,
    fireRate: 0.085,
    range: 640,
    clipSize: 32,
    reserveMax: 480,
    reloadTime: 1.15,
    spread: 0.11,
    pellets: 1,
    speed: 1400,
    color: "#fde047",
    price: 900
  },
  {
    id: "shotgun",
    slot: 5,
    name: "COMBAT PUMP SHOTGUN",
    type: "bullet",
    damage: 22,
    fireRate: 0.72,
    range: 480,
    clipSize: 8,
    reserveMax: 96,
    reloadTime: 1.45,
    spread: 0.24,
    pellets: 8,
    speed: 1280,
    color: "#f87171",
    price: 1200
  },
  {
    id: "carbine",
    slot: 6,
    name: "M4A1 CARBINE RIFLE",
    type: "bullet",
    damage: 34,
    fireRate: 0.11,
    range: 880,
    clipSize: 30,
    reserveMax: 450,
    reloadTime: 1.25,
    spread: 0.045,
    pellets: 1,
    speed: 1750,
    color: "#38bdf8",
    price: 1800
  },
  {
    id: "plasma",
    slot: 7,
    name: "LSR-90 PLASMA REPEATER",
    type: "plasma",
    damage: 46,
    fireRate: 0.13,
    range: 920,
    clipSize: 40,
    reserveMax: 400,
    reloadTime: 1.3,
    spread: 0.03,
    pellets: 1,
    speed: 1900,
    color: "#c084fc",
    price: 3200
  },
  {
    id: "rpg",
    slot: 8,
    name: "RPG-7 ROCKET LAUNCHER",
    type: "rocket",
    damage: 240,
    fireRate: 1.15,
    range: 1050,
    clipSize: 1,
    reserveMax: 25,
    reloadTime: 1.6,
    spread: 0.02,
    pellets: 1,
    speed: 1050,
    color: "#ef4444",
    price: 4500
  },
  {
    id: "railgun",
    slot: 9,
    name: "M82 RAIL SNIPER",
    type: "rail",
    damage: 185,
    fireRate: 0.85,
    range: 1350,
    clipSize: 5,
    reserveMax: 60,
    reloadTime: 1.5,
    spread: 0.005,
    pellets: 1,
    speed: 2600,
    color: "#22d3ee",
    price: 5500
  }
];

MC.WeaponSystem = {
  projectiles: [],
  grenades: [],

  reset() {
    this.projectiles = [];
    this.grenades = [];
  },

  createDefaultInventory() {
    const inv = {};
    MC.WEAPONS.forEach((w, idx) => {
      inv[w.id] = {
        unlocked: idx <= 1, // Baton + 9mm Pistol unlocked at start
        clip: w.clipSize,
        reserve: idx === 1 ? 120 : Math.floor(w.reserveMax * 0.5)
      };
    });
    return inv;
  },

  unlockAllAndRefill(inv) {
    MC.WEAPONS.forEach((w) => {
      inv[w.id].unlocked = true;
      inv[w.id].clip = w.clipSize;
      inv[w.id].reserve = w.reserveMax;
    });
  },

  fireWeapon(shooter, weapon, angle, isPlayer) {
    if (weapon.type === "melee") {
      // Melee arc check
      MC.Audio.playShot(weapon.id);
      const hitX = shooter.x + Math.cos(angle) * 44;
      const hitY = shooter.y + Math.sin(angle) * 44;
      MC.Game.spawnParticles(hitX, hitY, "#e2e8f0", 6, 120);
      MC.NPCSystem.damageInRadius(hitX, hitY, 52, weapon.damage, isPlayer);
      MC.VehicleSystem.damageInRadius(hitX, hitY, 56, weapon.damage * 0.5, isPlayer);
      return;
    }

    MC.Audio.playShot(weapon.id);
    const muzzleDist = shooter.inVehicle ? 36 : 24;
    const mx = shooter.x + Math.cos(angle) * muzzleDist;
    const my = shooter.y + Math.sin(angle) * muzzleDist;
    MC.Game.spawnParticles(mx, my, weapon.color, 4, 160);

    for (let i = 0; i < weapon.pellets; i++) {
      const a = angle + (Math.random() - 0.5) * weapon.spread;
      this.projectiles.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * weapon.speed,
        vy: Math.sin(a) * weapon.speed,
        angle: a,
        damage: weapon.damage,
        type: weapon.type,
        color: weapon.color,
        life: weapon.range / weapon.speed,
        isPlayer: isPlayer
      });
    }
  },

  throwGrenade(x, y, angle) {
    MC.Audio.playTone(320, 0.08, "triangle", 0.2);
    this.grenades.push({
      x: x + Math.cos(angle) * 20,
      y: y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * 520,
      vy: Math.sin(angle) * 520,
      fuse: 1.85
    });
  },

  update(dt) {
    // Update bullets / rockets / plasma
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.type === "rocket") {
        MC.Game.spawnParticles(p.x, p.y, "#94a3b8", 1, 40);
      }

      // Building / wall collision
      if (MC.World.isSolidAtWorld(p.x, p.y)) {
        if (p.type === "rocket") {
          MC.Game.triggerExplosion(p.x, p.y, 145, p.damage, p.isPlayer);
        } else {
          MC.Game.spawnParticles(p.x, p.y, p.color, 5, 140);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Check hits on vehicles
      const hitVeh = MC.VehicleSystem.checkProjectileHit(p);
      if (hitVeh) {
        if (p.type === "rocket") {
          MC.Game.triggerExplosion(p.x, p.y, 150, p.damage, p.isPlayer);
        } else {
          hitVeh.applyDamage(p.damage, p.isPlayer);
          MC.Game.spawnParticles(p.x, p.y, "#facc15", 6, 160);
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      // Check hits on NPCs
      const hitNpc = MC.NPCSystem.checkProjectileHit(p);
      if (hitNpc) {
        if (p.type === "rocket") {
          MC.Game.triggerExplosion(p.x, p.y, 150, p.damage, p.isPlayer);
        } else {
          MC.NPCSystem.damageNPC(hitNpc, p.damage, p.isPlayer);
          MC.Game.spawnParticles(p.x, p.y, p.color, 6, 150);
        }
        if (p.type !== "rail") {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Check hits on Player (if enemy projectile)
      if (!p.isPlayer) {
        const pl = MC.Game.player;
        const dist = Math.hypot(p.x - pl.x, p.y - pl.y);
        if (dist < 20) {
          MC.Game.damagePlayer(p.damage * 0.45);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.life <= 0) {
        if (p.type === "rocket") {
          MC.Game.triggerExplosion(p.x, p.y, 130, p.damage, p.isPlayer);
        }
        this.projectiles.splice(i, 1);
      }
    }

    // Update grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      const nextX = g.x + g.vx * dt;
      const nextY = g.y + g.vy * dt;

      if (MC.World.isSolidAtWorld(nextX, g.y)) g.vx *= -0.6;
      else g.x = nextX;

      if (MC.World.isSolidAtWorld(g.x, nextY)) g.vy *= -0.6;
      else g.y = nextY;

      g.vx *= Math.pow(0.18, dt);
      g.vy *= Math.pow(0.18, dt);
      g.fuse -= dt;

      if (g.fuse <= 0) {
        MC.Game.triggerExplosion(g.x, g.y, 165, 220, true);
        this.grenades.splice(i, 1);
      }
    }
  }
};
