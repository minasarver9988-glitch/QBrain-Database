/**
 * 3D Rotating Live World Globe (HTML5 Canvas)
 * Renders a continuously spinning 3D Teal wireframe + continent dot globe
 * inside the REAL-TIME OTP RADAR, with live pulse pings on incoming OTPs.
 */

(function () {
  const canvas = document.getElementById('worldGlobeCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const SIZE = 212;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = SIZE * DPR;
  canvas.height = SIZE * DPR;
  ctx.scale(DPR, DPR);

  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const RADIUS = 88;
  const TILT = 0.28; // slight 3D axial tilt

  // Approximate continent lat/lon boxes (in degrees) for realistic globe landmass dots
  const CONTINENT_REGIONS = [
    // North America
    { latMin: 18, latMax: 62, lonMin: -135, lonMax: -65, step: 7 },
    // South America
    { latMin: -50, latMax: 10, lonMin: -78, lonMax: -36, step: 7 },
    // Europe
    { latMin: 38, latMax: 64, lonMin: -8, lonMax: 38, step: 7 },
    // Africa
    { latMin: -32, latMax: 34, lonMin: -15, lonMax: 48, step: 7 },
    // Asia
    { latMin: 10, latMax: 66, lonMin: 42, lonMax: 138, step: 7 },
    // Australia
    { latMin: -38, latMax: -14, lonMin: 114, lonMax: 152, step: 8 }
  ];

  const landPoints = [];
  for (const r of CONTINENT_REGIONS) {
    for (let lat = r.latMin; lat <= r.latMax; lat += r.step) {
      for (let lon = r.lonMin; lon <= r.lonMax; lon += r.step) {
        // Organic jitter so dots look like natural continents
        const jLat = lat + (Math.sin(lon * 0.37) * 2.2);
        const jLon = lon + (Math.cos(lat * 0.41) * 2.2);
        landPoints.push({
          lat: (jLat * Math.PI) / 180,
          lon: (jLon * Math.PI) / 180
        });
      }
    }
  }

  const pings = []; // { lat, lon, life }
  let angle = 0;

  function project(lat, lon, rotY) {
    const x0 = Math.cos(lat) * Math.sin(lon + rotY);
    const y0 = Math.sin(lat);
    const z0 = Math.cos(lat) * Math.cos(lon + rotY);

    // Apply X axial tilt
    const y1 = y0 * Math.cos(TILT) - z0 * Math.sin(TILT);
    const z1 = y0 * Math.sin(TILT) + z0 * Math.cos(TILT);

    return {
      x: CX + x0 * RADIUS,
      y: CY - y1 * RADIUS,
      z: z1
    };
  }

  function triggerPing() {
    if (pings.length > 14) pings.shift();
    const pt = landPoints[Math.floor(Math.random() * landPoints.length)] || { lat: 0.3, lon: 0.5 };
    pings.push({ lat: pt.lat, lon: pt.lon, life: 1.0 });
  }

  window.worldGlobe = { triggerPing };

  function draw() {
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Outer 3D Teal atmospheric glow
    const atm = ctx.createRadialGradient(CX, CY, RADIUS * 0.35, CX, CY, RADIUS + 12);
    atm.addColorStop(0, 'rgba(0, 128, 128, 0.22)');
    atm.addColorStop(0.7, 'rgba(56, 178, 172, 0.14)');
    atm.addColorStop(1, 'rgba(0, 128, 128, 0)');
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(CX, CY, RADIUS + 12, 0, Math.PI * 2);
    ctx.fill();

    // Wireframe meridians (longitude lines)
    ctx.lineWidth = 0.7;
    for (let m = 0; m < 12; m++) {
      const lon = (m * Math.PI) / 6;
      ctx.beginPath();
      let started = false;
      for (let latDeg = -85; latDeg <= 85; latDeg += 10) {
        const p = project((latDeg * Math.PI) / 180, lon, angle);
        if (p.z > -0.15) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = 'rgba(56, 178, 172, 0.20)';
      ctx.stroke();
    }

    // Wireframe parallels (latitude lines)
    for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
      const lat = (latDeg * Math.PI) / 180;
      ctx.beginPath();
      let started = false;
      for (let lonDeg = 0; lonDeg <= 360; lonDeg += 12) {
        const p = project(lat, (lonDeg * Math.PI) / 180, angle);
        if (p.z > -0.1) {
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = latDeg === 0 ? 'rgba(79, 209, 197, 0.35)' : 'rgba(0, 128, 128, 0.22)';
      ctx.stroke();
    }

    // Landmass dots (depth shaded)
    for (const pt of landPoints) {
      const p = project(pt.lat, pt.lon, angle);
      if (p.z < -0.15) continue;
      const alpha = 0.15 + Math.max(0, p.z) * 0.75;
      const size = p.z > 0.4 ? 1.8 : 1.2;
      ctx.fillStyle = `rgba(79, 209, 197, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live OTP Pings on Globe
    for (let i = pings.length - 1; i >= 0; i--) {
      const ping = pings[i];
      const p = project(ping.lat, ping.lon, angle);
      ping.life -= 0.018;
      if (ping.life <= 0) {
        pings.splice(i, 1);
        continue;
      }
      if (p.z > 0) {
        const ringR = (1 - ping.life) * 14 + 2;
        ctx.strokeStyle = `rgba(255, 255, 255, ${ping.life.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(79, 209, 197, ${ping.life.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    angle += 0.008;
    requestAnimationFrame(draw);
  }

  draw();
})();
