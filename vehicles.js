window.MC = window.MC || {};

MC.VEHICLE_MODELS = [
  { id: "infernus",   name: "INFERNUS V12",       category: "super",     maxSpeed: 760, accel: 620, turn: 3.4, hp: 140, mass: 1.1, w: 46, h: 24, color: "#ef4444", accent: "#fef08a" },
  { id: "banshee",    name: "BANSHEE GT",         category: "super",     maxSpeed: 735, accel: 600, turn: 3.5, hp: 135, mass: 1.05,w: 44, h: 23, color: "#3b82f6", accent: "#f8fafc" },
  { id: "cheetah",    name: "CHEETAH X-PROTO",    category: "super",     maxSpeed: 780, accel: 650, turn: 3.3, hp: 130, mass: 1.0, w: 45, h: 23, color: "#facc15", accent: "#1e293b" },
  { id: "dominator",  name: "DOMINATOR V8",       category: "muscle",    maxSpeed: 670, accel: 570, turn: 3.1, hp: 175, mass: 1.35,w: 48, h: 25, color: "#f97316", accent: "#0f172a" },
  { id: "elegy",      name: "ELEGY DRIFT SPEC",   category: "tuner",     maxSpeed: 690, accel: 590, turn: 3.8, hp: 145, mass: 1.1, w: 44, h: 23, color: "#a855f7", accent: "#38bdf8" },
  { id: "sabre",      name: "SABRE TURBO",        category: "muscle",    maxSpeed: 655, accel: 550, turn: 3.0, hp: 170, mass: 1.3, w: 47, h: 24, color: "#10b981", accent: "#f8fafc" },
  { id: "taxi",       name: "METRO TAXI CAB",     category: "service",   maxSpeed: 590, accel: 480, turn: 3.1, hp: 160, mass: 1.25,w: 46, h: 24, color: "#eab308", accent: "#111827", job: "taxi" },
  { id: "kuruma",     name: "KURUMA ARMORED",     category: "sedan",     maxSpeed: 630, accel: 520, turn: 3.1, hp: 280, mass: 1.5, w: 46, h: 24, color: "#334155", accent: "#94a3b8" },
  { id: "police",     name: "METRO CRUISER",      category: "emergency", maxSpeed: 695, accel: 585, turn: 3.3, hp: 190, mass: 1.35,w: 47, h: 24, color: "#0f172a", accent: "#f8fafc", siren: true, job: "vigilante" },
  { id: "swat",       name: "SWAT ENFORCER",      category: "emergency", maxSpeed: 560, accel: 430, turn: 2.5, hp: 420, mass: 2.4, w: 56, h: 28, color: "#1e293b", accent: "#38bdf8", siren: true, job: "vigilante" },
  { id: "ambulance",  name: "METRO AMBULANCE",    category: "emergency", maxSpeed: 600, accel: 470, turn: 2.8, hp: 230, mass: 1.7, w: 52, h: 26, color: "#f8fafc", accent: "#ef4444", siren: true, job: "paramedic" },
  { id: "titan",      name: "TITAN HEAVY HAULER", category: "heavy",     maxSpeed: 510, accel: 360, turn: 2.2, hp: 460, mass: 3.0, w: 64, h: 28, color: "#64748b", accent: "#f59e0b" },
  { id: "rhino",      name: "RHINO APEX TANK",    category: "military",  maxSpeed: 420, accel: 340, turn: 2.1, hp: 950, mass: 5.0, w: 62, h: 34, color: "#3f6212", accent: "#84cc16", hasCannon: true }
];

MC.VehicleSystem = {
  vehicles: [],
  skidMarks: [],

  reset() {
    this.vehicles = [];
    this.skidMarks = [];
  },

  spawnStarterVehicles() {
    // Spawn signature vehicles right around downtown spawn (500, 500) so player has instant choices
    const TS = MC.CONFIG.TILE_SIZE;
    const starterSpecs = [
      { modelId: "infernus", tx: 503, ty: 501, angle: 0 },
      { modelId: "police",   tx: 496, ty: 501, angle: Math.PI },
      { modelId: "taxi",     tx: 501, ty: 496, angle: Math.PI * 0.5 },
      { modelId: "elegy",    tx: 501, ty: 505, angle: -Math.PI * 0.5 },
      { modelId: "ambulance",tx: 508, ty: 501, angle: 0 }
    ];

    starterSpecs.forEach((s) => {
      const model = MC.VEHICLE_MODELS.find((m) => m.id === s.modelId);
      if (model) {
        this.createVehicle(model, (s.tx + 0.5) * TS, (s.ty + 0.5) * TS, s.angle, false);
      }
    });
  },

  createVehicle(model, x, y, angle, isPoliceAI) {
    const veh = {
      id: Math.random().toString(36).slice(2),
      model: model,
      x: x,
      y: y,
      vx: 0,
      vy: 0,
      speed: 0,
      angle: angle || 0,
      hp: model.hp,
      maxHp: model.hp,
      driver: null,       // "player" or NPC reference or null (parked)
      isPoliceAI: !!isPoliceAI,
      sirenOn: !!isPoliceAI,
      sirenPhase: 0,
      cannonCooldown: 0,
      exploded: false,
      aiTimer: Math.random() * 2,

      applyDamage(amount, byPlayer) {
        if (this.exploded) return;
        this.hp -= amount;
        if (byPlayer && this.isPoliceAI) {
          MC.Game.addWanted(1);
        }
        if (this.hp <= 0) {
          this.hp = 0;
          this.exploded = true;
          if (MC.Game.player.inVehicle === this) {
            MC.Game.exitVehicle(true);
            MC.Game.damagePlayer(55);
          }
          MC.Game.triggerExplosion(this.x, this.y, 175, 250, byPlayer);
        }
      }
    };
    this.vehicles.push(veh);
    return veh;
  },

  spawnTrafficAround(px, py) {
    if (this.vehicles.length >= MC.CONFIG.MAX_VEHICLES) return;
    const TS = MC.CONFIG.TILE_SIZE;
    const ptx = Math.floor(px / TS);
    const pty = Math.floor(py / TS);

    // Pick a ring 16 to 28 tiles away
    const ang = Math.random() * Math.PI * 2;
    const distTiles = 16 + Math.floor(Math.random() * 12);
    const tx = ptx + Math.round(Math.cos(ang) * distTiles);
    const ty = pty + Math.round(Math.sin(ang) * distTiles);

    const road = MC.World.findNearestRoadTile(tx, ty, 5);
    if (!road) return;

    const wx = (road.tx + 0.5) * TS;
    const wy = (road.ty + 0.5) * TS;

    // Ensure not overlapping existing vehicle
    for (let i = 0; i < this.vehicles.length; i++) {
      if (Math.hypot(this.vehicles[i].x - wx, this.vehicles[i].y - wy) < 110) return;
    }

    const wanted = MC.Game.wantedLevel;
    const district = MC.getDistrictAt(road.tx, road.ty);
    let model;

    if (wanted >= 5 && Math.random() < 0.35) {
      model = MC.VEHICLE_MODELS.find((m) => m.id === "rhino");
    } else if (wanted >= 3 && Math.random() < 0.45) {
      model = MC.VEHICLE_MODELS.find((m) => m.id === "swat");
    } else if (wanted >= 1 && Math.random() < 0.5) {
      model = MC.VEHICLE_MODELS.find((m) => m.id === "police");
    } else if (district.id === "airbase" && Math.random() < 0.35) {
      model = MC.VEHICLE_MODELS.find((m) => m.id === "rhino");
    } else {
      const civilPool = MC.VEHICLE_MODELS.filter((m) => m.category !== "military" && m.id !== "swat");
      model = civilPool[Math.floor(Math.random() * civilPool.length)];
    }

    const tile = MC.World.grid[road.ty * MC.CONFIG.MAP_SIZE + road.tx];
    const dirAngle = tile === MC.TILES.ROAD_H
      ? (Math.random() < 0.5 ? 0 : Math.PI)
      : (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5);

    const isPolice = (model.id === "police" || model.id === "swat" || (model.id === "rhino" && wanted >= 4));
    const v = this.createVehicle(model, wx, wy, dirAngle, isPolice);
    v.driver = "ai";
  },

  update(dt) {
    const pl = MC.Game.player;

    // Periodic ambient traffic / police spawning
    if (Math.random() < dt * 2.5) {
      this.spawnTrafficAround(pl.x, pl.y);
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];

      if (v.exploded) {
        if (Math.random() < 0.4) {
          MC.Game.spawnParticles(v.x, v.y, "#334155", 1, 50);
        }
        if (Math.hypot(v.x - pl.x, v.y - pl.y) > MC.CONFIG.DESPAWN_RADIUS_PX) {
          this.vehicles.splice(i, 1);
        }
        continue;
      }

      // Despawn far AI vehicles
      if (v.driver !== "player" && Math.hypot(v.x - pl.x, v.y - pl.y) > MC.CONFIG.DESPAWN_RADIUS_PX) {
        this.vehicles.splice(i, 1);
        continue;
      }

      if (v.sirenOn) v.sirenPhase += dt * 9;
      if (v.cannonCooldown > 0) v.cannonCooldown -= dt;

      // Smoke when damaged
      if (v.hp < v.maxHp * 0.38 && Math.random() < dt * 14) {
        MC.Game.spawnParticles(v.x - Math.cos(v.angle) * 16, v.y - Math.sin(v.angle) * 16, "#475569", 1, 45);
      }

      if (v.driver === "player") {
        this.updatePlayerVehicle(v, dt);
      } else if (v.driver === "ai") {
        this.updateAIVehicle(v, dt);
      } else {
        // Parked vehicle friction
        v.vx *= Math.pow(0.05, dt);
        v.vy *= Math.pow(0.05, dt);
        this.moveAndCollide(v, dt);
      }
    }

    // Vehicle-to-vehicle collisions
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        this.resolveVehiclePair(this.vehicles[i], this.vehicles[j]);
      }
    }

    // Trim skid marks
    if (this.skidMarks.length > 260) {
      this.skidMarks.splice(0, this.skidMarks.length - 260);
    }
  },

  updatePlayerVehicle(v, dt) {
    const keys = MC.Game.keys;
    const throttle = (keys["KeyW"] || keys["ArrowUp"] ? 1 : 0) - (keys["KeyS"] || keys["ArrowDown"] ? 1 : 0);
    const steer = (keys["KeyD"] || keys["ArrowRight"] ? 1 : 0) - (keys["KeyA"] || keys["ArrowLeft"] ? 1 : 0);
    const drifting = !!keys["Space"];

    const forwardX = Math.cos(v.angle);
    const forwardY = Math.sin(v.angle);
    const rightX = -forwardY;
    const rightY = forwardX;

    let forwardSpeed = v.vx * forwardX + v.vy * forwardY;
    let lateralSpeed = v.vx * rightX + v.vy * rightY;

    const tile = MC.World.getTileAtWorld(v.x, v.y);
    const surfaceMult = MC.TILE_PROPS[tile].driveSpeed || 0.85;

    // Stunt ramp boost!
    if (tile === MC.TILES.RAMP && Math.abs(forwardSpeed) > 360 && !v.rampCooldown) {
      v.rampCooldown = 2.0;
      forwardSpeed *= 1.38;
      MC.Game.registerStuntJump(v);
    }
    if (v.rampCooldown > 0) v.rampCooldown = Math.max(0, v.rampCooldown - dt);

    // Acceleration / braking
    if (throttle > 0) {
      forwardSpeed += v.model.accel * surfaceMult * dt;
    } else if (throttle < 0) {
      forwardSpeed -= v.model.accel * 0.78 * surfaceMult * dt;
    } else {
      forwardSpeed *= Math.pow(0.32, dt);
    }

    const maxSpd = v.model.maxSpeed * surfaceMult;
    forwardSpeed = Math.max(-maxSpd * 0.42, Math.min(maxSpd, forwardSpeed));

    // Steering scales with velocity
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 140);
    const reverseSign = forwardSpeed >= -5 ? 1 : -1;
    const turnMult = drifting ? 1.32 : 1.0;
    v.angle += steer * v.model.turn * turnMult * speedFactor * reverseSign * dt;

    // Lateral tire grip (lower grip when drifting -> sweet slides + skid marks)
    const grip = drifting ? 0.14 : 0.0025;
    lateralSpeed *= Math.pow(grip, dt);

    if (drifting && Math.abs(forwardSpeed) > 220 && Math.abs(steer) > 0) {
      this.skidMarks.push({ x: v.x - forwardX * 14, y: v.y - forwardY * 14, alpha: 0.45 });
      if (Math.random() < 0.5) {
        MC.Game.spawnParticles(v.x - forwardX * 16, v.y - forwardY * 16, "#cbd5e1", 1, 35);
      }
    }

    const nfx = Math.cos(v.angle);
    const nfy = Math.sin(v.angle);
    const nrx = -nfy;
    const nry = nfx;

    v.vx = nfx * forwardSpeed + nrx * lateralSpeed;
    v.vy = nfy * forwardSpeed + nry * lateralSpeed;
    v.speed = Math.hypot(v.vx, v.vy);

    this.moveAndCollide(v, dt);

    // Sync player position to vehicle
    MC.Game.player.x = v.x;
    MC.Game.player.y = v.y;
  },

  updateAIVehicle(v, dt) {
    const pl = MC.Game.player;
    const wanted = MC.Game.wantedLevel;

    if (v.isPoliceAI && wanted > 0) {
      // Police pursuit AI
      v.sirenOn = true;
      const toPlayerAngle = Math.atan2(pl.y - v.y, pl.x - v.x);
      let diff = toPlayerAngle - v.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.angle += Math.max(-1, Math.min(1, diff * 2.5)) * v.model.turn * dt;

      const targetSpd = v.model.maxSpeed * (0.72 + wanted * 0.05);
      v.vx = Math.cos(v.angle) * targetSpd;
      v.vy = Math.sin(v.angle) * targetSpd;
      v.speed = targetSpd;
      this.moveAndCollide(v, dt);

      // Rhino Tank fires shells at 4-5 stars!
      if (v.model.hasCannon && v.cannonCooldown <= 0 && Math.hypot(pl.x - v.x, pl.y - v.y) < 760) {
        v.cannonCooldown = 2.6;
        MC.WeaponSystem.fireWeapon(
          { x: v.x, y: v.y, inVehicle: true },
          MC.WEAPONS.find((w) => w.id === "rpg"),
          toPlayerAngle,
          false
        );
      }
      return;
    }

    // Civilian cruise AI
    v.aiTimer -= dt;
    if (v.aiTimer <= 0) {
      v.aiTimer = 1.4 + Math.random() * 2.0;
      const aheadX = v.x + Math.cos(v.angle) * 75;
      const aheadY = v.y + Math.sin(v.angle) * 75;
      if (MC.World.isSolidAtWorld(aheadX, aheadY)) {
        v.angle += (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.5);
      } else if (Math.random() < 0.22) {
        const tile = MC.World.getTileAtWorld(v.x, v.y);
        if (tile === MC.TILES.ROAD_INT) {
          v.angle += (Math.random() < 0.5 ? 1 : -1) * (Math.PI * 0.5);
        }
      }
    }

    const cruiseSpd = v.model.maxSpeed * 0.44;
    v.vx = Math.cos(v.angle) * cruiseSpd;
    v.vy = Math.sin(v.angle) * cruiseSpd;
    v.speed = cruiseSpd;
    this.moveAndCollide(v, dt);
  },

  moveAndCollide(v, dt) {
    const r = Math.min(v.model.w, v.model.h) * 0.46;
    const nextX = v.x + v.vx * dt;
    const nextY = v.y + v.vy * dt;

    if (!MC.World.checkCircleCollision(nextX, v.y, r)) {
      v.x = nextX;
    } else {
      if (Math.abs(v.vx) > 260 && v.driver === "player") {
        v.applyDamage(Math.abs(v.vx) * 0.025, false);
        MC.Audio.playTone(110, 0.12, "sawtooth", 0.25);
      }
      v.vx *= -0.35;
      if (v.driver === "ai") v.angle += Math.PI * 0.5;
    }

    if (!MC.World.checkCircleCollision(v.x, nextY, r)) {
      v.y = nextY;
    } else {
      if (Math.abs(v.vy) > 260 && v.driver === "player") {
        v.applyDamage(Math.abs(v.vy) * 0.025, false);
        MC.Audio.playTone(110, 0.12, "sawtooth", 0.25);
      }
      v.vy *= -0.35;
      if (v.driver === "ai") v.angle += Math.PI * 0.5;
    }
  },

  resolveVehiclePair(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minDist = (a.model.w + b.model.w) * 0.36;
    if (dist > 0 && dist < minDist) {
      const overlap = (minDist - dist) * 0.5;
      const nx = dx / dist;
      const ny = dy / dist;
      const totalMass = a.model.mass + b.model.mass;
      a.x -= nx * overlap * (b.model.mass / totalMass) * 2;
      a.y -= ny * overlap * (b.model.mass / totalMass) * 2;
      b.x += nx * overlap * (a.model.mass / totalMass) * 2;
      b.y += ny * overlap * (a.model.mass / totalMass) * 2;

      const relVx = b.vx - a.vx;
      const relVy = b.vy - a.vy;
      const impact = Math.hypot(relVx, relVy);
      if (impact > 180) {
        const impulse = impact * 0.45;
        a.vx -= nx * impulse * (b.model.mass / totalMass);
        a.vy -= ny * impulse * (b.model.mass / totalMass);
        b.vx += nx * impulse * (a.model.mass / totalMass);
        b.vy += ny * impulse * (a.model.mass / totalMass);

        if (a.driver === "player" || b.driver === "player") {
          MC.Audio.playTone(95, 0.14, "square", 0.25);
          MC.Game.spawnParticles((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, "#facc15", 6, 150);
          if (a.isPoliceAI || b.isPoliceAI) MC.Game.addWanted(1);
        }
      }
    }
  },

  checkProjectileHit(proj) {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.exploded) continue;
      if (proj.isPlayer && v.driver === "player") continue;
      if (!proj.isPlayer && v.isPoliceAI) continue;
      if (Math.hypot(proj.x - v.x, proj.y - v.y) < Math.max(v.model.w, v.model.h) * 0.46) {
        return v;
      }
    }
    return null;
  },

  damageInRadius(x, y, radius, damage, byPlayer) {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < radius) {
        v.applyDamage(damage * (1 - d / radius), byPlayer);
      }
    }
  },

  findNearestEnterable(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.exploded || v.driver === "player") continue;
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }
};
