window.MC = window.MC || {};

MC.NPC_TYPES = {
  civilian: {
    label: "Citizen",
    hp: 60,
    speed: 105,
    colors: ["#38bdf8", "#f472b6", "#a78bfa", "#34d399", "#fbbf24", "#e2e8f0"],
    armed: false,
    cashDrop: [25, 95]
  },
  police: {
    label: "Metro Officer",
    hp: 110,
    speed: 165,
    colors: ["#1d4ed8"],
    armed: true,
    weaponId: "pistol",
    cashDrop: [50, 140]
  },
  swat: {
    label: "SWAT Tactical",
    hp: 190,
    speed: 185,
    colors: ["#0f172a"],
    armed: true,
    weaponId: "carbine",
    cashDrop: [120, 260]
  },
  syndicate: {
    label: "Syndicate Enforcer",
    hp: 125,
    speed: 155,
    colors: ["#dc2626"],
    armed: true,
    weaponId: "smg",
    cashDrop: [90, 220]
  }
};

MC.NPCSystem = {
  npcs: [],
  pickups: [],

  reset() {
    this.npcs = [];
    this.pickups = [];
  },

  spawnAround(px, py) {
    if (this.npcs.length >= MC.CONFIG.MAX_NPCS) return;
    const TS = MC.CONFIG.TILE_SIZE;
    const ptx = Math.floor(px / TS);
    const pty = Math.floor(py / TS);

    const ang = Math.random() * Math.PI * 2;
    const distTiles = 12 + Math.floor(Math.random() * 14);
    const tx = ptx + Math.round(Math.cos(ang) * distTiles);
    const ty = pty + Math.round(Math.sin(ang) * distTiles);

    const safe = MC.World.findNearestWalkableTile(tx, ty, 5);
    const wx = (safe.tx + 0.5) * TS;
    const wy = (safe.ty + 0.5) * TS;

    if (Math.hypot(wx - px, wy - py) < 420) return;

    const wanted = MC.Game.wantedLevel;
    const district = MC.getDistrictAt(safe.tx, safe.ty);
    let role = "civilian";

    if (wanted >= 3 && Math.random() < 0.45) {
      role = "swat";
    } else if (wanted >= 1 && Math.random() < 0.42) {
      role = "police";
    } else if (Math.random() < district.gangChance) {
      role = "syndicate";
    }

    const spec = MC.NPC_TYPES[role];
    const color = spec.colors[Math.floor(Math.random() * spec.colors.length)];

    this.npcs.push({
      id: Math.random().toString(36).slice(2),
      role: role,
      spec: spec,
      x: wx,
      y: wy,
      angle: Math.random() * Math.PI * 2,
      hp: spec.hp,
      maxHp: spec.hp,
      color: color,
      aiTimer: 1 + Math.random() * 2,
      fireCooldown: 0.6 + Math.random() * 0.8,
      panicTimer: 0,
      isMissionTarget: false
    });
  },

  spawnMissionTarget(x, y, role) {
    const spec = MC.NPC_TYPES[role || "syndicate"];
    const npc = {
      id: "target_" + Math.random().toString(36).slice(2),
      role: role || "syndicate",
      spec: spec,
      x: x,
      y: y,
      angle: 0,
      hp: spec.hp * 2.2,
      maxHp: spec.hp * 2.2,
      color: "#ef4444",
      aiTimer: 1,
      fireCooldown: 0.5,
      panicTimer: 0,
      isMissionTarget: true
    };
    this.npcs.push(npc);
    return npc;
  },

  update(dt) {
    const pl = MC.Game.player;

    if (Math.random() < dt * 5) {
      this.spawnAround(pl.x, pl.y);
    }

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      const distToPlayer = Math.hypot(pl.x - n.x, pl.y - n.y);

      if (!n.isMissionTarget && distToPlayer > MC.CONFIG.DESPAWN_RADIUS_PX) {
        this.npcs.splice(i, 1);
        continue;
      }

      if (n.fireCooldown > 0) n.fireCooldown -= dt;
      if (n.panicTimer > 0) n.panicTimer -= dt;

      // Vehicle impact check
      for (let j = 0; j < MC.VehicleSystem.vehicles.length; j++) {
        const v = MC.VehicleSystem.vehicles[j];
        if (v.exploded) continue;
        if (v.speed > 130 && Math.hypot(v.x - n.x, v.y - n.y) < 30) {
          this.damageNPC(n, v.speed * 0.45, v.driver === "player");
          break;
        }
      }
      if (n.hp <= 0) continue;

      const isHostile =
        (n.role === "police" || n.role === "swat") && MC.Game.wantedLevel > 0 ||
        n.role === "syndicate" && (distToPlayer < 460 || n.isMissionTarget);

      if (isHostile && distToPlayer < 720) {
        // Chase & engage player
        const ang = Math.atan2(pl.y - n.y, pl.x - n.x);
        n.angle = ang;
        if (distToPlayer > 210) {
          this.moveNPC(n, Math.cos(ang) * n.spec.speed, Math.sin(ang) * n.spec.speed, dt);
        }
        if (n.fireCooldown <= 0 && distToPlayer < 580) {
          n.fireCooldown = n.role === "swat" ? 0.45 : 0.85;
          const w = MC.WEAPONS.find((item) => item.id === n.spec.weaponId) || MC.WEAPONS[1];
          MC.WeaponSystem.fireWeapon({ x: n.x, y: n.y, inVehicle: false }, w, ang, false);
        }
      } else {
        // Wander or flee
        n.aiTimer -= dt;
        if (n.aiTimer <= 0) {
          n.aiTimer = 1.5 + Math.random() * 2.5;
          n.angle += (Math.random() - 0.5) * 2.2;
        }
        const spd = n.panicTimer > 0 ? n.spec.speed * 1.65 : n.spec.speed * 0.65;
        this.moveNPC(n, Math.cos(n.angle) * spd, Math.sin(n.angle) * spd, dt);
      }
    }

    // Update cash/health pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (Math.hypot(pl.x - pk.x, pl.y - pk.y) < 34) {
        if (pk.type === "cash") {
          MC.Game.addCash(pk.value);
          MC.Audio.playTone(880, 0.08, "sine", 0.2);
        } else if (pk.type === "medkit") {
          pl.hp = Math.min(100, pl.hp + 35);
          MC.Audio.playTone(620, 0.12, "triangle", 0.2);
        }
        this.pickups.splice(i, 1);
        continue;
      }
      if (pk.life <= 0) this.pickups.splice(i, 1);
    }
  },

  moveNPC(n, vx, vy, dt) {
    const nx = n.x + vx * dt;
    const ny = n.y + vy * dt;
    if (!MC.World.checkCircleCollision(nx, n.y, 12)) n.x = nx;
    else n.angle += Math.PI * 0.6;
    if (!MC.World.checkCircleCollision(n.x, ny, 12)) n.y = ny;
    else n.angle -= Math.PI * 0.6;
  },

  alertPanic(x, y, radius) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (Math.hypot(n.x - x, n.y - y) < radius) {
        n.panicTimer = 5.0;
        n.angle = Math.atan2(n.y - y, n.x - x);
      }
    }
  },

  damageNPC(n, amount, byPlayer) {
    n.hp -= amount;
    if (n.hp <= 0) {
      const idx = this.npcs.indexOf(n);
      if (idx !== -1) this.npcs.splice(idx, 1);

      const minC = n.spec.cashDrop[0];
      const maxC = n.spec.cashDrop[1];
      const cashVal = minC + Math.floor(Math.random() * (maxC - minC));
      this.pickups.push({ x: n.x, y: n.y, type: "cash", value: cashVal, life: 25 });
      if (Math.random() < 0.22) {
        this.pickups.push({ x: n.x + 14, y: n.y, type: "medkit", value: 35, life: 25 });
      }

      if (byPlayer) {
        if (n.role === "police" || n.role === "swat") MC.Game.addWanted(1);
        else if (n.role === "civilian" && Math.random() < 0.55) MC.Game.addWanted(1);
        MC.MissionSystem.onNPCDefeated(n);
      }
    }
  },

  checkProjectileHit(proj) {
    for (let i = 0; i < this.npcs.length; i++) {
      const n = this.npcs[i];
      if (!proj.isPlayer && (n.role === "police" || n.role === "swat")) continue;
      if (Math.hypot(proj.x - n.x, proj.y - n.y) < 18) {
        return n;
      }
    }
    return null;
  },

  damageInRadius(x, y, radius, damage, byPlayer) {
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i];
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < radius) {
        this.damageNPC(n, damage * (1 - d / radius), byPlayer);
      }
    }
  }
};
