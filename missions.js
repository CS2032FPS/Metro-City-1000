window.MC = window.MC || {};

MC.CONTRACTS = [
  {
    id: "courier_1",
    title: "CONTRACT 01: NEON EXPRESS COURIER",
    type: "goto",
    desc: "Deliver the encrypted drive to Neon Harbor Docks before time runs out.",
    targetTx: 760, targetTy: 580,
    timeLimit: 95,
    reward: 1500
  },
  {
    id: "takedown_1",
    title: "CONTRACT 02: FOUNDRY SYNDICATE HIT",
    type: "eliminate",
    desc: "Eliminate the Syndicate Lieutenant in the Industrial Foundry.",
    targetTx: 750, targetTy: 240,
    timeLimit: 120,
    reward: 2400
  },
  {
    id: "hills_run",
    title: "CONTRACT 03: VINEWOOD OVERLOOK SPRINT",
    type: "goto",
    desc: "Reach the Sunset Vinewood Hills drop-zone.",
    targetTx: 210, targetTy: 190,
    timeLimit: 95,
    reward: 2000
  },
  {
    id: "southside_cleanup",
    title: "CONTRACT 04: SOUTHSIDE TURF BOSS",
    type: "eliminate",
    desc: "Neutralize the Southside Strip cartel leader.",
    targetTx: 220, targetTy: 690,
    timeLimit: 120,
    reward: 3000
  },
  {
    id: "airbase_raid",
    title: "CONTRACT 05: NORTHPOINT RUNWAY BLITZ",
    type: "goto",
    desc: "Infiltrate Northpoint Airbase Runway Sector.",
    targetTx: 500, targetTy: 160,
    timeLimit: 90,
    reward: 3500
  },
  {
    id: "kingpin_finale",
    title: "CONTRACT 06: METRO KINGPIN SHOWDOWN",
    type: "eliminate",
    desc: "Defeat the Metro City Syndicate Kingpin at Downtown Plaza.",
    targetTx: 500, targetTy: 460,
    timeLimit: 140,
    reward: 6000
  }
];

MC.MissionSystem = {
  activeMission: null,
  completedIds: [],
  customWaypoint: null,

  reset() {
    this.activeMission = null;
    this.customWaypoint = null;
  },

  startNextContract() {
    if (this.activeMission) {
      MC.Game.showToast("Finish your current mission first!");
      return;
    }
    const next =
      MC.CONTRACTS.find((c) => !this.completedIds.includes(c.id)) ||
      MC.CONTRACTS[Math.floor(Math.random() * MC.CONTRACTS.length)];

    const safe = MC.World.findNearestWalkableTile(next.targetTx, next.targetTy, 12);
    const TS = MC.CONFIG.TILE_SIZE;
    const wx = (safe.tx + 0.5) * TS;
    const wy = (safe.ty + 0.5) * TS;

    let targetEntity = null;
    if (next.type === "eliminate") {
      targetEntity = MC.NPCSystem.spawnMissionTarget(wx, wy, "syndicate");
    }

    this.activeMission = {
      id: next.id,
      title: next.title,
      type: next.type,
      desc: next.desc,
      x: wx,
      y: wy,
      timer: next.timeLimit,
      reward: next.reward,
      targetEntity: targetEntity
    };

    MC.Audio.playTone(540, 0.16, "triangle", 0.22);
    MC.Game.showToast("ACCEPTED: " + next.title);
  },

  startVehicleSideJob(vehicle) {
    if (this.activeMission) {
      MC.Game.showToast("Already on an active job!");
      return;
    }
    const jobType = vehicle && vehicle.model.job;
    if (!jobType) {
      MC.Game.showToast("Side Jobs require a Taxi, Police Cruiser, or Ambulance!");
      return;
    }

    const TS = MC.CONFIG.TILE_SIZE;
    const pl = MC.Game.player;
    const ang = Math.random() * Math.PI * 2;
    const distTiles = 65 + Math.floor(Math.random() * 85);
    const destTx = Math.max(50, Math.min(950, Math.floor(pl.x / TS) + Math.round(Math.cos(ang) * distTiles)));
    const destTy = Math.max(50, Math.min(950, Math.floor(pl.y / TS) + Math.round(Math.sin(ang) * distTiles)));
    const safe = MC.World.findNearestRoadTile(destTx, destTy, 15) || { tx: 500, ty: 500 };

    const wx = (safe.tx + 0.5) * TS;
    const wy = (safe.ty + 0.5) * TS;

    if (jobType === "taxi") {
      this.activeMission = {
        id: "side_taxi",
        title: "TAXI FARE EXPRESS",
        type: "goto",
        desc: "Drive your passenger to the highlighted drop-off zone!",
        x: wx, y: wy,
        timer: 65,
        reward: 950
      };
    } else if (jobType === "paramedic") {
      this.activeMission = {
        id: "side_paramedic",
        title: "PARAMEDIC EMERGENCY RESPONSE",
        type: "goto",
        desc: "Race to the emergency medical beacon!",
        x: wx, y: wy,
        timer: 60,
        reward: 1100
      };
    } else if (jobType === "vigilante") {
      const target = MC.NPCSystem.spawnMissionTarget(wx, wy, "syndicate");
      this.activeMission = {
        id: "side_vigilante",
        title: "VIGILANTE SUSPECT PURSUIT",
        type: "eliminate",
        desc: "Track down and neutralize the wanted suspect!",
        x: wx, y: wy,
        timer: 85,
        reward: 1350,
        targetEntity: target
      };
    }

    MC.Audio.playTone(660, 0.14, "sine", 0.22);
    MC.Game.showToast("STARTED: " + this.activeMission.title);
  },

  onNPCDefeated(npc) {
    if (this.activeMission && this.activeMission.type === "eliminate" && this.activeMission.targetEntity === npc) {
      this.completeMission();
    }
  },

  completeMission() {
    if (!this.activeMission) return;
    const m = this.activeMission;
    if (!this.completedIds.includes(m.id) && !m.id.startsWith("side_")) {
      this.completedIds.push(m.id);
    }
    MC.Game.addCash(m.reward);
    MC.Audio.playTone(523.25, 0.12, "triangle", 0.25);
    setTimeout(() => MC.Audio.playTone(659.25, 0.12, "triangle", 0.25), 110);
    setTimeout(() => MC.Audio.playTone(783.99, 0.25, "triangle", 0.28), 220);
    MC.Game.showToast("MISSION PASSED! +$" + m.reward.toLocaleString());
    this.activeMission = null;
    MC.Game.saveProgress();
  },

  failMission(reason) {
    if (!this.activeMission) return;
    MC.Audio.playTone(150, 0.35, "sawtooth", 0.25);
    MC.Game.showToast("MISSION FAILED: " + reason);
    this.activeMission = null;
  },

  update(dt) {
    const pl = MC.Game.player;

    if (this.customWaypoint && Math.hypot(pl.x - this.customWaypoint.x, pl.y - this.customWaypoint.y) < 60) {
      this.customWaypoint = null;
      MC.Game.showToast("GPS Waypoint Reached");
    }

    if (!this.activeMission) return;
    const m = this.activeMission;
    m.timer -= dt;

    if (m.targetEntity) {
      m.x = m.targetEntity.x;
      m.y = m.targetEntity.y;
    }

    if (m.type === "goto") {
      if (Math.hypot(pl.x - m.x, pl.y - m.y) < 68) {
        this.completeMission();
        return;
      }
    }

    if (m.timer <= 0) {
      this.failMission("Time Expired");
    }
  }
};
