window.MC = window.MC || {};

MC.World = {
  grid: null,         // Uint8Array(1000 * 1000)
  roofTint: null,     // Uint8Array(1000 * 1000) variation byte
  collectibles: [],   // 50 hidden data cores across the 1000x1000 city
  shops: [],          // Ammu-Stores, Pay 'n' Sprays, Hospitals
  stuntRamps: [],     // Stunt jump locations
  satelliteCanvas: null,

  rngState: 123456789,

  seedRng(seed) {
    this.rngState = seed >>> 0;
  },

  rand() {
    // Mulberry32 deterministic PRNG
    let t = (this.rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  },

  init() {
    const N = MC.CONFIG.MAP_SIZE;
    this.grid = new Uint8Array(N * N);
    this.roofTint = new Uint8Array(N * N);
    this.collectibles = [];
    this.shops = [];
    this.stuntRamps = [];

    this.seedRng(MC.CONFIG.WORLD_SEED);
    this.generateCity();
    this.placeLandmarksAndCollectibles();
    this.buildSatelliteTexture();
  },

  generateCity() {
    const N = MC.CONFIG.MAP_SIZE;
    const T = MC.TILES;
    const grid = this.grid;
    const tint = this.roofTint;

    // 1. Base terrain & district zoning
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = y * N + x;
        tint[idx] = (this.rand() * 255) | 0;

        // Ocean & Beach border
        const edgeDist = Math.min(x, y, N - 1 - x, N - 1 - y);
        if (edgeDist < 28) {
          grid[idx] = T.OCEAN;
          continue;
        }
        if (edgeDist < 36) {
          grid[idx] = T.BEACH;
          continue;
        }

        // Harbor water inlet in Southeast (x > 840, y > 620)
        if (x > 840 && y > 620 && ((y % 48 < 18) || x > 910)) {
          grid[idx] = T.OCEAN;
          continue;
        }

        // Northpoint Airbase Runways (x: 410..590, y: 80..310)
        if (x >= 410 && x <= 590 && y >= 80 && y <= 310) {
          if ((x >= 445 && x <= 462) || (x >= 538 && x <= 555)) {
            grid[idx] = T.RUNWAY;
          } else if (x >= 485 && x <= 515 && y >= 110 && y <= 280 && (y % 34 < 16)) {
            grid[idx] = T.WAREHOUSE;
          } else {
            grid[idx] = T.PLAZA;
          }
          continue;
        }

        // Central Metro Plaza Park (x: 486..514, y: 486..514)
        if (x >= 486 && x <= 514 && y >= 486 && y <= 514) {
          grid[idx] = (x >= 494 && x <= 506 && y >= 494 && y <= 506) ? T.PLAZA : T.GRASS;
          continue;
        }

        // City Block Grid: Major avenues every 20 tiles (3 tiles wide), minor streets every 10 tiles (2 tiles wide)
        const bx = x % 20;
        const by = y % 20;
        const isMajorX = bx === 0 || bx === 1 || bx === 2;
        const isMajorY = by === 0 || by === 1 || by === 2;
        const isMinorX = bx === 10 || bx === 11;
        const isMinorY = by === 10 || by === 11;

        const roadX = isMajorX || isMinorX;
        const roadY = isMajorY || isMinorY;

        if (roadX && roadY) {
          grid[idx] = T.ROAD_INT;
        } else if (roadX) {
          grid[idx] = T.ROAD_V;
        } else if (roadY) {
          grid[idx] = T.ROAD_H;
        } else {
          // Inside a city block: check sidewalk rim
          const nearRoad =
            bx === 3 || bx === 19 || bx === 9 || bx === 12 ||
            by === 3 || by === 19 || by === 9 || by === 12;

          if (nearRoad) {
            grid[idx] = T.SIDEWALK;
          } else {
            // District-specific building vs park density
            const district = MC.getDistrictAt(x, y);
            const r = this.rand();
            if (district.id === "downtown") {
              if (r < 0.08) grid[idx] = T.PLAZA;
              else if (r < 0.58) grid[idx] = T.SKYSCRAPER;
              else grid[idx] = T.BUILDING_MID;
            } else if (district.id === "foundry" || district.id === "harbor") {
              if (r < 0.14) grid[idx] = T.PLAZA;
              else if (r < 0.72) grid[idx] = T.WAREHOUSE;
              else grid[idx] = T.BUILDING_LOW;
            } else if (district.id === "hills") {
              if (r < 0.45) grid[idx] = T.GRASS;
              else grid[idx] = T.BUILDING_LOW;
            } else if (district.id === "southside") {
              if (r < 0.16) grid[idx] = T.GRASS;
              else if (r < 0.38) grid[idx] = T.BUILDING_MID;
              else grid[idx] = T.BUILDING_LOW;
            } else {
              if (r < 0.25) grid[idx] = T.GRASS;
              else grid[idx] = T.BUILDING_LOW;
            }
          }
        }
      }
    }

    // Ensure player spawn area at (500, 500) is open plaza/road
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        grid[(500 + dy) * N + (500 + dx)] = T.PLAZA;
      }
    }
  },

  placeLandmarksAndCollectibles() {
    const N = MC.CONFIG.MAP_SIZE;
    const TS = MC.CONFIG.TILE_SIZE;

    // Place 18 Service Stations (Ammu-Store, Pay 'n' Spray Repair, Hospital) across the 6 districts
    const shopTemplates = [
      { type: "weapon", name: "AMMU-STORE", color: "#f97316", cost: 400 },
      { type: "repair", name: "PAY 'N' SPRAY", color: "#38bdf8", cost: 250 },
      { type: "hospital", name: "METRO MED-BAY", color: "#22c55e", cost: 200 }
    ];

    const anchorCoords = [
      [505, 495], [492, 505], [512, 512], // Downtown starter cluster near spawn
      [420, 420], [580, 420], [580, 580], // Downtown outer
      [450, 220], [550, 220], [500, 330], // Airbase
      [740, 180], [840, 320], [720, 400], // Foundry
      [740, 560], [800, 740], [700, 860], // Harbor
      [200, 200], [260, 340], [180, 620]  // Hills & Southside
    ];

    anchorCoords.forEach((coord, i) => {
      const safe = this.findNearestWalkableTile(coord[0], coord[1], 14);
      const tpl = shopTemplates[i % shopTemplates.length];
      this.shops.push({
        id: i,
        type: tpl.type,
        name: tpl.name,
        color: tpl.color,
        cost: tpl.cost,
        tx: safe.tx,
        ty: safe.ty,
        x: (safe.tx + 0.5) * TS,
        y: (safe.ty + 0.5) * TS
      });
    });

    // Place 24 Stunt Jump Ramps on major avenues
    for (let i = 0; i < 24; i++) {
      const rx = 80 + ((this.rand() * 840) | 0);
      const ry = 80 + ((this.rand() * 840) | 0);
      const safe = this.findNearestRoadTile(rx, ry, 20);
      if (safe) {
        this.grid[safe.ty * N + safe.tx] = MC.TILES.RAMP;
        this.stuntRamps.push({
          tx: safe.tx,
          ty: safe.ty,
          x: (safe.tx + 0.5) * TS,
          y: (safe.ty + 0.5) * TS
        });
      }
    }

    // Place 50 Collectibles (Quantum Data Cores) across the 1000x1000 map
    for (let i = 0; i < MC.CONFIG.TOTAL_COLLECTIBLES; i++) {
      const cx = 50 + ((this.rand() * 900) | 0);
      const cy = 50 + ((this.rand() * 900) | 0);
      const safe = this.findNearestWalkableTile(cx, cy, 18);
      this.collectibles.push({
        id: i,
        tx: safe.tx,
        ty: safe.ty,
        x: (safe.tx + 0.5) * TS,
        y: (safe.ty + 0.5) * TS,
        collected: false
      });
    }
  },

  findNearestWalkableTile(tx, ty, maxR) {
    const N = MC.CONFIG.MAP_SIZE;
    for (let r = 0; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = Math.max(40, Math.min(N - 41, tx + dx));
          const ny = Math.max(40, Math.min(N - 41, ty + dy));
          const tile = this.grid[ny * N + nx];
          if (!MC.TILE_PROPS[tile].solid) {
            return { tx: nx, ty: ny };
          }
        }
      }
    }
    return { tx: 500, ty: 500 };
  },

  findNearestRoadTile(tx, ty, maxR) {
    const N = MC.CONFIG.MAP_SIZE;
    const T = MC.TILES;
    for (let r = 0; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = Math.max(40, Math.min(N - 41, tx + dx));
          const ny = Math.max(40, Math.min(N - 41, ty + dy));
          const tile = this.grid[ny * N + nx];
          if (tile === T.ROAD_H || tile === T.ROAD_V) {
            return { tx: nx, ty: ny };
          }
        }
      }
    }
    return null;
  },

  getTileAtWorld(wx, wy) {
    const N = MC.CONFIG.MAP_SIZE;
    const TS = MC.CONFIG.TILE_SIZE;
    const tx = Math.floor(wx / TS);
    const ty = Math.floor(wy / TS);
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return MC.TILES.OCEAN;
    return this.grid[ty * N + tx];
  },

  isSolidAtWorld(wx, wy) {
    const tile = this.getTileAtWorld(wx, wy);
    return MC.TILE_PROPS[tile].solid;
  },

  checkCircleCollision(wx, wy, radius) {
    const offsets = [
      [-radius, -radius],
      [radius, -radius],
      [-radius, radius],
      [radius, radius],
      [0, -radius],
      [0, radius],
      [-radius, 0],
      [radius, 0]
    ];
    for (let i = 0; i < offsets.length; i++) {
      if (this.isSolidAtWorld(wx + offsets[i][0], wy + offsets[i][1])) {
        return true;
      }
    }
    return false;
  },

  buildSatelliteTexture() {
    const N = MC.CONFIG.MAP_SIZE;
    const canvas = document.createElement("canvas");
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(N, N);
    const data = img.data;

    for (let i = 0; i < N * N; i++) {
      const tile = this.grid[i];
      const rgb = MC.TILE_PROPS[tile].mapRGB;
      const shade = ((this.roofTint[i] & 15) - 7);
      const p = i * 4;
      data[p] = Math.max(0, Math.min(255, rgb[0] + shade));
      data[p + 1] = Math.max(0, Math.min(255, rgb[1] + shade));
      data[p + 2] = Math.max(0, Math.min(255, rgb[2] + shade));
      data[p + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);
    this.satelliteCanvas = canvas;
  }
};
