window.MC = window.MC || {};

MC.CONFIG = {
  MAP_SIZE: 1000,          // 1000 x 1000 tiles = 1,000,000 sectors
  TILE_SIZE: 48,           // 48px per tile -> 48,000 x 48,000 px world
  WORLD_PX: 1000 * 48,
  WORLD_SEED: 20321000,
  STREAM_RADIUS_PX: 1550,  // Active simulation radius around player
  DESPAWN_RADIUS_PX: 1950,
  MAX_NPCS: 42,
  MAX_VEHICLES: 26,
  STARTING_CASH: 2500,
  STARTING_HP: 100,
  STARTING_ARMOR: 50,
  TOTAL_COLLECTIBLES: 50,
  SAVE_KEY: "metro_city_1000_save_v1"
};

MC.TILES = {
  OCEAN: 0,
  BEACH: 1,
  GRASS: 2,
  SIDEWALK: 3,
  ROAD_H: 4,
  ROAD_V: 5,
  ROAD_INT: 6,
  BUILDING_LOW: 7,
  BUILDING_MID: 8,
  SKYSCRAPER: 9,
  RUNWAY: 10,
  PLAZA: 11,
  RAMP: 12,
  WAREHOUSE: 13
};

MC.TILE_PROPS = {
  0:  { name: "Ocean",        solid: true,  driveSpeed: 0.2, color: "#0c2d48", mapRGB: [12, 45, 72] },
  1:  { name: "Beach Sand",   solid: false, driveSpeed: 0.72, color: "#d4b483", mapRGB: [212, 180, 131] },
  2:  { name: "Park Grass",   solid: false, driveSpeed: 0.80, color: "#1e4620", mapRGB: [30, 70, 32] },
  3:  { name: "Sidewalk",     solid: false, driveSpeed: 0.95, color: "#64748b", mapRGB: [100, 116, 139] },
  4:  { name: "Avenue",       solid: false, driveSpeed: 1.00, color: "#272e3b", mapRGB: [42, 49, 62] },
  5:  { name: "Avenue",       solid: false, driveSpeed: 1.00, color: "#272e3b", mapRGB: [42, 49, 62] },
  6:  { name: "Intersection", solid: false, driveSpeed: 1.00, color: "#2e3646", mapRGB: [50, 58, 72] },
  7:  { name: "Building",     solid: true,  driveSpeed: 0.0,  color: "#475569", mapRGB: [71, 85, 105], height: 22 },
  8:  { name: "Tower",        solid: true,  driveSpeed: 0.0,  color: "#334155", mapRGB: [51, 65, 85],  height: 40 },
  9:  { name: "Skyscraper",   solid: true,  driveSpeed: 0.0,  color: "#1e293b", mapRGB: [30, 58, 95],  height: 66 },
  10: { name: "Air Runway",   solid: false, driveSpeed: 1.08, color: "#1f242d", mapRGB: [31, 36, 45] },
  11: { name: "Metro Plaza",  solid: false, driveSpeed: 0.96, color: "#475569", mapRGB: [88, 102, 122] },
  12: { name: "Stunt Ramp",   solid: false, driveSpeed: 1.15, color: "#f59e0b", mapRGB: [245, 158, 11] },
  13: { name: "Warehouse",    solid: true,  driveSpeed: 0.0,  color: "#57534e", mapRGB: [87, 83, 78],  height: 28 }
};

MC.DISTRICTS = [
  {
    id: "downtown",
    name: "DOWNTOWN FINANCIAL",
    xMin: 360, xMax: 640, yMin: 360, yMax: 640,
    accent: "#38bdf8",
    gangChance: 0.05
  },
  {
    id: "airbase",
    name: "NORTHPOINT AIRBASE",
    xMin: 360, xMax: 640, yMin: 40, yMax: 360,
    accent: "#ef4444",
    gangChance: 0.15
  },
  {
    id: "foundry",
    name: "INDUSTRIAL FOUNDRY",
    xMin: 640, xMax: 960, yMin: 40, yMax: 450,
    accent: "#f97316",
    gangChance: 0.22
  },
  {
    id: "harbor",
    name: "NEON HARBOR & DOCKS",
    xMin: 640, xMax: 960, yMin: 450, yMax: 960,
    accent: "#06b6d4",
    gangChance: 0.25
  },
  {
    id: "hills",
    name: "SUNSET VINEWOOD HILLS",
    xMin: 40, xMax: 360, yMin: 40, yMax: 420,
    accent: "#a855f7",
    gangChance: 0.08
  },
  {
    id: "southside",
    name: "SOUTHSIDE BARRIO & STRIP",
    xMin: 40, xMax: 360, yMin: 420, yMax: 960,
    accent: "#ec4899",
    gangChance: 0.30
  }
];

MC.getDistrictAt = function (tx, ty) {
  if (tx < 36 || tx > 964 || ty < 36 || ty > 964) {
    return { id: "ocean", name: "PACIFIC COASTLINE", accent: "#0284c7", gangChance: 0 };
  }
  for (let i = 0; i < MC.DISTRICTS.length; i++) {
    const d = MC.DISTRICTS[i];
    if (tx >= d.xMin && tx <= d.xMax && ty >= d.yMin && ty <= d.yMax) {
      return d;
    }
  }
  return MC.DISTRICTS[0];
};
