window.MC = window.MC || {};

MC.Renderer = {
  renderWorld(ctx, canvas, game) {
    const W = canvas.width;
    const H = canvas.height;
    const TS = MC.CONFIG.TILE_SIZE;
    const N = MC.CONFIG.MAP_SIZE;
    const cam = game.camera;

    ctx.save();
    ctx.fillStyle = "#081221";
    ctx.fillRect(0, 0, W, H);

    // Apply camera transform
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x + cam.shakeX, -cam.y + cam.shakeY);

    const halfW = (W * 0.5) / cam.zoom + TS * 2;
    const halfH = (H * 0.5) / cam.zoom + TS * 2;

    const minTx = Math.max(0, Math.floor((cam.x - halfW) / TS));
    const maxTx = Math.min(N - 1, Math.ceil((cam.x + halfW) / TS));
    const minTy = Math.max(0, Math.floor((cam.y - halfH) / TS));
    const maxTy = Math.min(N - 1, Math.ceil((cam.y + halfH) / TS));

    const T = MC.TILES;
    const roofList = [];

    // Pass 1: Ground tiles & road markings
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const idx = ty * N + tx;
        const tile = MC.World.grid[idx];
        const props = MC.TILE_PROPS[tile];
        const wx = tx * TS;
        const wy = ty * TS;

        if (props.height) {
          // Draw building base footprint + queue 2.5D extruded roof
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(wx, wy, TS + 0.5, TS + 0.5);
          roofList.push({ tx, ty, wx, wy, tile, props, tint: MC.World.roofTint[idx] });
          continue;
        }

        ctx.fillStyle = props.color;
        ctx.fillRect(wx, wy, TS + 0.5, TS + 0.5);

        // Road dashed lane dividers
        if (tile === T.ROAD_H && (tx % 2 === 0)) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.45)";
          ctx.fillRect(wx + 8, wy + TS * 0.5 - 1.5, TS - 16, 3);
        } else if (tile === T.ROAD_V && (ty % 2 === 0)) {
          ctx.fillStyle = "rgba(250, 204, 21, 0.45)";
          ctx.fillRect(wx + TS * 0.5 - 1.5, wy + 8, 3, TS - 16);
        } else if (tile === T.RUNWAY && (ty % 3 === 0)) {
          ctx.fillStyle = "rgba(248, 250, 252, 0.65)";
          ctx.fillRect(wx + TS * 0.5 - 2, wy + 6, 4, TS - 12);
        } else if (tile === T.RAMP) {
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.moveTo(wx + TS * 0.5, wy + 8);
          ctx.lineTo(wx + TS - 10, wy + TS - 10);
          ctx.lineTo(wx + 10, wy + TS - 10);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Pass 2: Tire Skid Marks
    for (let i = 0; i < MC.VehicleSystem.skidMarks.length; i++) {
      const s = MC.VehicleSystem.skidMarks[i];
      ctx.fillStyle = "rgba(15, 23, 42, " + s.alpha + ")";
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }

    // Pass 3: Service Stations (Shops)
    for (let i = 0; i < MC.World.shops.length; i++) {
      const sh = MC.World.shops[i];
      if (Math.abs(sh.x - cam.x) > halfW || Math.abs(sh.y - cam.y) > halfH) continue;
      const pulse = 24 + Math.sin(game.elapsed * 4) * 4;
      ctx.strokeStyle = sh.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = sh.color;
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(sh.name + " ($" + sh.cost + ")", sh.x, sh.y - 30);
    }

    // Pass 4: Collectibles
    for (let i = 0; i < MC.World.collectibles.length; i++) {
      const c = MC.World.collectibles[i];
      if (c.collected || Math.abs(c.x - cam.x) > halfW || Math.abs(c.y - cam.y) > halfH) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(game.elapsed * 2.5);
      ctx.fillStyle = "#f472b6";
      ctx.shadowColor = "#f472b6";
      ctx.shadowBlur = 12;
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
    }

    // Pass 5: Pickups (Cash & Medkits)
    for (let i = 0; i < MC.NPCSystem.pickups.length; i++) {
      const pk = MC.NPCSystem.pickups[i];
      ctx.fillStyle = pk.type === "cash" ? "#4ade80" : "#ef4444";
      ctx.fillRect(pk.x - 7, pk.y - 5, 14, 10);
    }

    // Pass 6: NPCs
    for (let i = 0; i < MC.NPCSystem.npcs.length; i++) {
      const n = MC.NPCSystem.npcs[i];
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(n.angle);
      ctx.fillStyle = n.color;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(2, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      if (n.spec.armed) {
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(6, 3, 10, 3);
      }
      ctx.restore();

      if (n.isMissionTarget) {
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(n.x, n.y, 22 + Math.sin(game.elapsed * 6) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Pass 7: Player (when on foot)
    const pl = game.player;
    if (!pl.inVehicle) {
      ctx.save();
      ctx.translate(pl.x, pl.y);
      ctx.rotate(pl.angle);
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(2, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(7, 3, 13, 3.5);
      ctx.restore();
    }

    // Pass 8: Vehicles
    for (let i = 0; i < MC.VehicleSystem.vehicles.length; i++) {
      const v = MC.VehicleSystem.vehicles[i];
      if (Math.abs(v.x - cam.x) > halfW + 80 || Math.abs(v.y - cam.y) > halfH + 80) continue;
      this.drawVehicle(ctx, v);
    }

    // Pass 9: Projectiles & Grenades
    for (let i = 0; i < MC.WeaponSystem.projectiles.length; i++) {
      const p = MC.WeaponSystem.projectiles[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      const len = p.type === "rail" ? 26 : (p.type === "rocket" ? 16 : 11);
      ctx.fillRect(-len * 0.5, -2, len, 4);
      ctx.restore();
    }

    for (let i = 0; i < MC.WeaponSystem.grenades.length; i++) {
      const g = MC.WeaponSystem.grenades[i];
      ctx.fillStyle = Math.floor(g.fuse * 10) % 2 === 0 ? "#ef4444" : "#22c55e";
      ctx.beginPath();
      ctx.arc(g.x, g.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 10: 2.5D Extruded Building Roofs (Parallax depth!)
    for (let i = 0; i < roofList.length; i++) {
      const r = roofList[i];
      const offsetX = ((r.wx + TS * 0.5 - cam.x) / W) * r.props.height * 0.42;
      const offsetY = ((r.wy + TS * 0.5 - cam.y) / H) * r.props.height * 0.42;
      const shade = (r.tint & 15) - 7;

      // Building side wall connector
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(r.wx + Math.min(0, offsetX), r.wy + Math.min(0, offsetY), TS + Math.abs(offsetX), TS + Math.abs(offsetY));

      // Roof cap
      const rgb = r.props.mapRGB;
      ctx.fillStyle = `rgb(${Math.min(255, rgb[0] + 18 + shade)}, ${Math.min(255, rgb[1] + 22 + shade)}, ${Math.min(255, rgb[2] + 28 + shade)})`;
      ctx.fillRect(r.wx + offsetX, r.wy + offsetY, TS, TS);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(r.wx + offsetX, r.wy + offsetY, TS, TS);
    }

    // Pass 11: Particles
    for (let i = 0; i < game.particles.length; i++) {
      const pt = game.particles[i];
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pass 12: Active Mission / Waypoint Beacon & Direction Arrow
    const wp = MC.MissionSystem.activeMission || MC.MissionSystem.customWaypoint;
    if (wp) {
      const pulse = 32 + Math.sin(game.elapsed * 5) * 8;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, pulse, 0, Math.PI * 2);
      ctx.stroke();

      // Compass arrow around player pointing toward objective
      const dist = Math.hypot(wp.x - pl.x, wp.y - pl.y);
      if (dist > 140) {
        const ang = Math.atan2(wp.y - pl.y, wp.x - pl.x);
        const ax = pl.x + Math.cos(ang) * 76;
        const ay = pl.y + Math.sin(ang) * 76;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-8, -7);
        ctx.lineTo(-8, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();

    // Subtle Nighttime Atmosphere Overlay
    const nightAlpha = game.getNightDarkness();
    if (nightAlpha > 0.01) {
      ctx.fillStyle = `rgba(4, 9, 22, ${nightAlpha})`;
      ctx.fillRect(0, 0, W, H);
    }
  },

  drawVehicle(ctx, v) {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);
    const w = v.model.w;
    const h = v.model.h;

    // Drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(-w * 0.5 + 3, -h * 0.5 + 4, w, h);

    // Body
    ctx.fillStyle = v.exploded ? "#1e293b" : v.model.color;
    ctx.beginPath();
    ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 5);
    ctx.fill();

    if (!v.exploded) {
      // Racing stripe / accent
      ctx.fillStyle = v.model.accent;
      ctx.fillRect(-w * 0.42, -3, w * 0.84, 6);

      // Windshield & cabin
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-w * 0.16, -h * 0.36, w * 0.38, h * 0.72);

      // Headlights
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(w * 0.44, -h * 0.38, 3, 5);
      ctx.fillRect(w * 0.44, h * 0.38 - 5, 3, 5);

      // Emergency lightbar
      if (v.model.siren) {
        const flash = Math.sin(v.sirenPhase) > 0;
        ctx.fillStyle = v.sirenOn ? (flash ? "#ef4444" : "#3b82f6") : "#64748b";
        ctx.fillRect(-3, -h * 0.35, 6, h * 0.35);
        ctx.fillStyle = v.sirenOn ? (flash ? "#3b82f6" : "#ef4444") : "#64748b";
        ctx.fillRect(-3, 0, 6, h * 0.35);
      }

      // Tank turret
      if (v.model.hasCannon) {
        ctx.fillStyle = "#365314";
        ctx.fillRect(-10, -9, 20, 18);
        ctx.fillStyle = "#4d7c0f";
        ctx.fillRect(8, -3, 28, 6);
      }
    }

    ctx.restore();
  },

  renderMinimap(ctx, canvas, game) {
    if (!MC.World.satelliteCanvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const TS = MC.CONFIG.TILE_SIZE;
    const ptx = game.player.x / TS;
    const pty = game.player.y / TS;
    const viewTiles = 130; // 130x130 tile radar window

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(
      MC.World.satelliteCanvas,
      ptx - viewTiles * 0.5,
      pty - viewTiles * 0.5,
      viewTiles,
      viewTiles,
      0,
      0,
      W,
      H
    );

    // Draw nearby shops on minimap
    const scale = W / viewTiles;
    for (let i = 0; i < MC.World.shops.length; i++) {
      const sh = MC.World.shops[i];
      const dx = (sh.tx - ptx) * scale + W * 0.5;
      const dy = (sh.ty - pty) * scale + H * 0.5;
      if (dx >= 0 && dx <= W && dy >= 0 && dy <= H) {
        ctx.fillStyle = sh.color;
        ctx.fillRect(dx - 3, dy - 3, 6, 6);
      }
    }

    // Draw active mission / waypoint blip
    const wp = MC.MissionSystem.activeMission || MC.MissionSystem.customWaypoint;
    if (wp) {
      const wtx = wp.x / TS;
      const wty = wp.y / TS;
      const dx = Math.max(6, Math.min(W - 6, (wtx - ptx) * scale + W * 0.5));
      const dy = Math.max(6, Math.min(H - 6, (wty - pty) * scale + H * 0.5));
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center player arrow
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.rotate(game.player.inVehicle ? game.player.inVehicle.angle : game.player.angle);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
};
