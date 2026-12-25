// art.js — every texture, material, and model in Night Flight is made here in code.
// Canvas textures + low-poly geometry + a handful of shared materials keep the
// iPhone draw-call count low and the look consistent: candle-glow on violet night.
import * as THREE from 'three';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function glowShape(g, drawFn, core, halo) {
  g.save();
  g.shadowColor = halo; g.shadowBlur = 18;
  g.fillStyle = core;
  drawFn(g);
  g.fill();
  g.restore();
  // Hot core pass so carved faces read as lit from inside.
  g.save();
  g.globalAlpha = 0.85; g.fillStyle = '#fff7d6';
  g.shadowColor = '#ffd76a'; g.shadowBlur = 6;
  drawFn(g, true);
  g.fill();
  g.restore();
}

// ---------------------------------------------------------------- textures ---
export function buildTextures() {
  // Pumpkin rind: rib stripes + speckles. Also reused as a bump map.
  const rind = canvasTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#c33d00'); grad.addColorStop(0.5, '#ff7a1a');
    grad.addColorStop(1, '#c33d00');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) { // rib grooves
      const x = (i + 0.5) * (w / 10);
      const rg = g.createLinearGradient(x - 9, 0, x + 9, 0);
      rg.addColorStop(0, 'rgba(90,20,0,0)'); rg.addColorStop(0.5, 'rgba(90,20,0,.55)');
      rg.addColorStop(1, 'rgba(90,20,0,0)');
      g.fillStyle = rg; g.fillRect(x - 9, 0, 18, h);
    }
    g.fillStyle = 'rgba(255,220,150,.16)';
    for (let i = 0; i < 130; i++) {
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    const top = g.createLinearGradient(0, 0, 0, h); // top light, bottom shade
    top.addColorStop(0, 'rgba(255,240,200,.25)'); top.addColorStop(0.55, 'rgba(0,0,0,0)');
    top.addColorStop(1, 'rgba(40,5,40,.45)');
    g.fillStyle = top; g.fillRect(0, 0, w, h);
  });

  // Carved faces. stage 1 = eyes, stage 2 = eyes + nose + mouth.
  function face(variant, stage, big) {
    const S = big ? 512 : 256;
    return canvasTex(S, S, (g) => {
      const s = S / 256; // draw in 256-space
      g.scale(s, s);
      g.lineJoin = 'round';
      const eye = (x, y, fn) => glowShape(g, fn, '#ffcf3f', '#ff8a00');
      const nomouth = stage < 2;
      if (variant === 'scary') {
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(52, 78); gg.lineTo(104, 96); gg.lineTo(100, 122); gg.lineTo(56, 112); gg.closePath(); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(204, 78); gg.lineTo(152, 96); gg.lineTo(156, 122); gg.lineTo(200, 112); gg.closePath(); });
        if (!nomouth) {
          glowShape(g, (gg) => { gg.beginPath(); gg.moveTo(128, 128); gg.lineTo(142, 152); gg.lineTo(114, 152); gg.closePath(); }, '#ffcf3f', '#ff8a00');
          glowShape(g, (gg) => {
            gg.beginPath(); gg.moveTo(58, 168); gg.lineTo(198, 168); gg.lineTo(188, 196);
            gg.lineTo(170, 184); gg.lineTo(158, 208); gg.lineTo(144, 188); gg.lineTo(128, 212);
            gg.lineTo(112, 188); gg.lineTo(98, 208); gg.lineTo(86, 184); gg.lineTo(68, 196); gg.closePath();
          }, '#ffb020', '#ff5a00');
        }
      } else if (variant === 'goofy') {
        eye(0, 0, (gg) => { gg.beginPath(); gg.arc(80, 100, 26, 0, 7); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.arc(176, 92, 19, 0, 7); });
        if (!nomouth) {
          glowShape(g, (gg) => { gg.beginPath(); gg.arc(128, 145, 12, 0, 7); }, '#ffcf3f', '#ff8a00');
          glowShape(g, (gg) => {
            gg.beginPath(); gg.moveTo(70, 176); gg.quadraticCurveTo(128, 226, 190, 170);
            gg.lineTo(178, 162); gg.quadraticCurveTo(128, 202, 82, 166); gg.closePath();
          }, '#ffb020', '#ff5a00');
          g.fillStyle = '#fff7d6'; g.fillRect(116, 190, 16, 18); g.fillRect(134, 190, 16, 18);
        }
      } else if (variant === 'gourd') { // GOURDOROTH: heavy kingly brow
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(40, 70); gg.lineTo(112, 88); gg.lineTo(104, 130); gg.lineTo(48, 118); gg.closePath(); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(216, 70); gg.lineTo(144, 88); gg.lineTo(152, 130); gg.lineTo(208, 118); gg.closePath(); });
        if (!nomouth) {
          glowShape(g, (gg) => { gg.beginPath(); gg.moveTo(128, 130); gg.lineTo(150, 162); gg.lineTo(106, 162); gg.closePath(); }, '#ffcf3f', '#ff8a00');
          glowShape(g, (gg) => {
            gg.beginPath(); gg.moveTo(52, 182); gg.lineTo(204, 182);
            for (let x = 204; x > 52; x -= 19) { gg.lineTo(x - 9, 206); gg.lineTo(x - 19, 188); }
            gg.closePath();
          }, '#ffb020', '#ff5a00');
        }
      } else if (variant === 'king') { // THE PUMPKING: narrow royal eyes, grin
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(56, 96); gg.lineTo(108, 88); gg.lineTo(104, 112); gg.lineTo(60, 114); gg.closePath(); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(200, 96); gg.lineTo(148, 88); gg.lineTo(152, 112); gg.lineTo(196, 114); gg.closePath(); });
        if (!nomouth) {
          glowShape(g, (gg) => { gg.beginPath(); gg.arc(128, 140, 10, 0, 7); }, '#ffcf3f', '#ff8a00');
          glowShape(g, (gg) => {
            gg.beginPath(); gg.moveTo(62, 168); gg.quadraticCurveTo(128, 200, 194, 168);
            gg.lineTo(194, 180); gg.quadraticCurveTo(128, 214, 62, 180); gg.closePath();
          }, '#ffb020', '#ff5a00');
        }
      } else if (variant === 'moon') { // MOONJACK: hollow round eyes, wailing mouth
        eye(0, 0, (gg) => { gg.beginPath(); gg.arc(82, 104, 30, 0, 7); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.arc(174, 104, 30, 0, 7); });
        if (!nomouth) {
          glowShape(g, (gg) => {
            gg.beginPath(); gg.ellipse(128, 176, 26, 40, 0, 0, 7);
          }, '#ffd76a', '#ff8a00');
        }
      } else { // 'normal': classic triangle jack-o-lantern
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(80, 78); gg.lineTo(106, 120); gg.lineTo(54, 120); gg.closePath(); });
        eye(0, 0, (gg) => { gg.beginPath(); gg.moveTo(176, 78); gg.lineTo(202, 120); gg.lineTo(150, 120); gg.closePath(); });
        if (!nomouth) {
          glowShape(g, (gg) => { gg.beginPath(); gg.moveTo(128, 128); gg.lineTo(142, 152); gg.lineTo(114, 152); gg.closePath(); }, '#ffcf3f', '#ff8a00');
          glowShape(g, (gg) => {
            gg.beginPath(); gg.moveTo(64, 170); gg.lineTo(96, 186); gg.lineTo(112, 172); gg.lineTo(128, 188);
            gg.lineTo(144, 172); gg.lineTo(160, 186); gg.lineTo(192, 170); gg.lineTo(192, 184);
            gg.lineTo(160, 200); gg.lineTo(144, 186); gg.lineTo(128, 202); gg.lineTo(112, 186);
            gg.lineTo(96, 200); gg.lineTo(64, 184); gg.closePath();
          }, '#ffb020', '#ff5a00');
        }
      }
    });
  }

  const glow = canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });

  const knife = canvasTex(64, 96, (g) => {
    g.shadowColor = '#cfe9ff'; g.shadowBlur = 10;
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, '#8fa8c8'); grad.addColorStop(0.5, '#ffffff'); grad.addColorStop(1, '#8fa8c8');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(32, 2); g.lineTo(44, 30); g.lineTo(40, 78); g.lineTo(32, 92); g.lineTo(24, 78); g.lineTo(20, 30); g.closePath(); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#5a3a1a'; g.fillRect(27, 78, 10, 12);
  });

  const seed = canvasTex(64, 64, (g) => {
    g.shadowColor = '#ff8a00'; g.shadowBlur = 12;
    g.fillStyle = '#ff9a2e';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, r = i % 2 ? 12 : 22;
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    g.shadowBlur = 0; g.fillStyle = '#ffe6a8';
    g.beginPath(); g.arc(32, 32, 9, 0, 7); g.fill();
  });

  const orb = canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, '#eaffea'); r.addColorStop(0.45, '#7dff6a'); r.addColorStop(1, 'rgba(40,160,40,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });

  const ring = canvasTex(128, 128, (g) => {
    g.strokeStyle = '#9ff6ff'; g.lineWidth = 7; g.shadowColor = '#49f6ff'; g.shadowBlur = 14;
    g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2; g.shadowBlur = 0;
    g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
  });

  const mist = canvasTex(256, 128, (g) => {
    for (let i = 0; i < 26; i++) {
      const x = 30 + Math.random() * 196, y = 35 + Math.random() * 58, r = 18 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(190,170,255,.16)'); gr.addColorStop(1, 'rgba(190,170,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });

  const moon = canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(108, 100, 20, 128, 128, 126);
    r.addColorStop(0, '#fffbe8'); r.addColorStop(0.75, '#f5e3b0'); r.addColorStop(0.95, '#d9b96a');
    r.addColorStop(1, 'rgba(217,185,106,0)');
    g.fillStyle = r; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = 'rgba(160,130,80,.35)';
    [[90, 90, 22], [160, 150, 30], [120, 180, 16], [180, 90, 13], [70, 160, 11]].forEach(([x, y, cr]) => {
      g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
    });
    g.fillStyle = 'rgba(255,255,255,.25)';
    [[84, 82, 12], [152, 140, 16]].forEach(([x, y, cr]) => {
      g.beginPath(); g.arc(x, y, cr, 0, 7); g.fill();
    });
  });

  const ground = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#170a26'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) { // patch furrows
      g.fillStyle = row % 2 ? '#1d0f30' : '#150826';
      g.fillRect(0, row * 64, w, 64);
      g.fillStyle = 'rgba(120,90,200,.12)'; g.fillRect(0, row * 64, w, 3);
    }
    for (let i = 0; i < 260; i++) { // sprouts + tiny pumpkins
      const x = Math.random() * w, y = Math.random() * h;
      if (Math.random() < 0.12) {
        g.fillStyle = '#ff7a1a';
        g.beginPath(); g.ellipse(x, y, 5, 4, 0, 0, 7); g.fill();
        g.fillStyle = '#ffb020'; g.fillRect(x - 1, y - 6, 2, 3);
      } else {
        g.strokeStyle = 'rgba(90,200,110,.5)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y - 7); g.moveTo(x, y); g.lineTo(x - 3, y - 6); g.stroke();
      }
    }
  });
  ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
  ground.repeat.set(7, 5);

  const castle = canvasTex(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0a0512'; // hill
    g.beginPath(); g.moveTo(0, 512); g.quadraticCurveTo(512, 250, 1024, 512); g.closePath(); g.fill();
    g.fillStyle = '#120a20'; // keep + towers
    const tower = (x, tw, th) => {
      g.fillRect(x, 300 - th, tw, th + 120);
      for (let i = 0; i < 4; i++) g.fillRect(x + i * (tw / 4), 288 - th, tw / 5, 14);
    };
    g.fillRect(380, 220, 264, 200);
    for (let i = 0; i < 8; i++) g.fillRect(380 + i * 33, 206, 20, 16);
    tower(300, 70, 130); tower(654, 70, 130); tower(430, 54, 210); tower(540, 54, 210);
    g.fillStyle = '#1d0f30'; // roofs: spire triangles above the tall towers.
    g.beginPath(); g.moveTo(424, 92); g.lineTo(457, 20); g.lineTo(490, 92); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(534, 92); g.lineTo(567, 20); g.lineTo(600, 92); g.closePath(); g.fill();
    g.fillStyle = '#ffcf5e'; // lit windows
    const win = (x, y, ww = 10, hh = 16) => { g.fillRect(x, y, ww, hh); };
    for (let i = 0; i < 6; i++) win(400 + i * 38, 260);
    for (let i = 0; i < 5; i++) win(419 + i * 38, 320, 9, 14);
    win(328, 240); win(328, 290); win(682, 240); win(682, 290); win(450, 140); win(560, 140);
    g.fillStyle = '#ff9a2e'; win(505, 360, 16, 34); // gate glow
    g.strokeStyle = '#0a0512'; g.lineWidth = 10; // dead tree
    g.beginPath(); g.moveTo(120, 470); g.lineTo(132, 380); g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(132, 380); g.lineTo(90, 340); g.moveTo(132, 380); g.lineTo(176, 336);
    g.moveTo(128, 410); g.lineTo(92, 396); g.moveTo(130, 408); g.lineTo(168, 392); g.stroke();
    g.fillStyle = '#0a0512'; // fence
    for (let x = 700; x < 1000; x += 26) g.fillRect(x, 452, 6, 40);
    g.fillRect(700, 462, 300, 5);
  });

  const witch = canvasTex(256, 128, (g) => {
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = '#05030c';
    g.save(); g.translate(128, 66); g.rotate(-0.08);
    g.fillRect(-110, 8, 200, 7); // broomstick
    g.beginPath(); g.moveTo(90, -2); g.lineTo(128, 4); g.lineTo(128, 22); g.lineTo(90, 18); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-30, 8); g.lineTo(10, -52); g.lineTo(34, -50); g.lineTo(22, 10); g.closePath(); g.fill(); // cloak
    g.beginPath(); g.arc(26, -56, 13, 0, 7); g.fill(); // head
    g.beginPath(); g.moveTo(2, -62); g.lineTo(30, -108); g.lineTo(44, -60); g.closePath(); g.fill(); // hat
    g.fillRect(-2, -64, 52, 7);
    g.strokeStyle = '#05030c'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(-6, -34); g.lineTo(-52, 6); g.stroke(); // arm to broom
    g.beginPath(); g.moveTo(8, 8); g.lineTo(-24, 34); g.moveTo(20, 8); g.lineTo(2, 36); g.stroke(); // legs
    g.restore();
  });

  const wing = canvasTex(128, 96, (g) => {
    g.clearRect(0, 0, 128, 96);
    g.fillStyle = '#3a2350';
    g.beginPath();
    g.moveTo(126, 88); g.quadraticCurveTo(90, 40, 40, 26); g.quadraticCurveTo(20, 20, 4, 26);
    g.quadraticCurveTo(18, 34, 22, 48); g.quadraticCurveTo(10, 48, 6, 58);
    g.quadraticCurveTo(24, 62, 30, 74); g.quadraticCurveTo(52, 70, 66, 82);
    g.quadraticCurveTo(88, 80, 126, 92); g.closePath(); g.fill();
    g.strokeStyle = '#241533'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(120, 86); g.lineTo(30, 44); g.moveTo(120, 86); g.lineTo(66, 78); g.stroke();
  });

  const batSprite = canvasTex(64, 48, (g) => { // distant ambient bats
    g.clearRect(0, 0, 64, 48);
    g.fillStyle = '#0a0616';
    g.beginPath(); g.ellipse(32, 26, 6, 8, 0, 0, 7); g.fill();
    g.beginPath();
    g.moveTo(28, 24); g.quadraticCurveTo(16, 6, 2, 12); g.quadraticCurveTo(10, 16, 12, 26);
    g.quadraticCurveTo(18, 24, 26, 30); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(36, 24); g.quadraticCurveTo(48, 6, 62, 12); g.quadraticCurveTo(54, 16, 52, 26);
    g.quadraticCurveTo(46, 24, 38, 30); g.closePath(); g.fill();
  });

  const cape = canvasTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#2a0a4a'); grad.addColorStop(0.5, '#5a1a9a'); grad.addColorStop(1, '#2a0a4a');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(20,4,40,.5)';
    for (let i = 0; i < 7; i++) g.fillRect(i * 38 + 10, 0, 14, h);
    g.fillStyle = '#ffb020'; g.fillRect(0, 0, w, 10);
  });

  // Power-up tokens: dark coin, colored rim, glowing icon.
  function token(color, icon) {
    return canvasTex(96, 96, (g) => {
      g.clearRect(0, 0, 96, 96);
      const r = g.createRadialGradient(48, 48, 6, 48, 48, 46);
      r.addColorStop(0, '#241238'); r.addColorStop(0.8, '#12081f'); r.addColorStop(1, 'rgba(10,4,20,0)');
      g.fillStyle = r; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill();
      g.strokeStyle = color; g.lineWidth = 5; g.shadowColor = color; g.shadowBlur = 12;
      g.beginPath(); g.arc(48, 48, 38, 0, 7); g.stroke();
      g.shadowBlur = 8; g.fillStyle = color; g.strokeStyle = color;
      icon(g);
    });
  }
  const tokens = {
    laser: token('#49f6ff', (g) => {
      g.beginPath(); g.moveTo(54, 22); g.lineTo(36, 52); g.lineTo(46, 52); g.lineTo(40, 74);
      g.lineTo(60, 44); g.lineTo(49, 44); g.closePath(); g.fill();
    }),
    clone: token('#c77dff', (g) => {
      g.beginPath(); g.ellipse(48, 50, 8, 11, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(42, 46); g.quadraticCurveTo(28, 28, 16, 36); g.quadraticCurveTo(26, 40, 30, 52);
      g.closePath(); g.fill();
      g.beginPath(); g.moveTo(54, 46); g.quadraticCurveTo(68, 28, 80, 36); g.quadraticCurveTo(70, 40, 66, 52);
      g.closePath(); g.fill();
    }),
    shield: token('#49f6ff', (g) => {
      g.lineWidth = 6; g.beginPath(); g.arc(48, 48, 18, 0, 7); g.stroke();
      g.fillRect(44, 36, 8, 24); g.fillRect(36, 44, 24, 8);
    }),
    rapid: token('#ffb020', (g) => {
      g.lineWidth = 7; g.lineCap = 'round';
      [0, 1, 2].forEach((i) => {
        g.beginPath(); g.moveTo(30, 34 + i * 12); g.lineTo(48, 34 + i * 12); g.lineTo(40, 28 + i * 12);
        g.moveTo(48, 34 + i * 12); g.lineTo(40, 40 + i * 12); g.stroke();
      });
    }),
    pierce: token('#ffffff', (g) => {
      g.beginPath(); g.moveTo(48, 22); g.lineTo(62, 50); g.lineTo(52, 50); g.lineTo(52, 74);
      g.lineTo(44, 74); g.lineTo(44, 50); g.lineTo(34, 50); g.closePath(); g.fill();
    }),
    moon: token('#ffe9a8', (g) => {
      g.beginPath(); g.arc(48, 48, 20, 0, 7); g.fill();
      g.save(); g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(56, 42, 16, 0, 7); g.fill(); g.restore();
    }),
  };

  return {
    rind,
    face: {
      normal: [face('normal', 1), face('normal', 2)],
      scary: [face('scary', 1), face('scary', 2)],
      goofy: [face('goofy', 1), face('goofy', 2)],
      gourd: [face('gourd', 1, true), face('gourd', 2, true)],
      king: [face('king', 1, true), face('king', 2, true)],
      moon: [face('moon', 1, true), face('moon', 2, true)],
    },
    glow, knife, seed, orb, ring, mist, moon, ground, castle, witch, wing, batSprite, cape, tokens,
  };
}

// ------------------------------------------------------- shared geometry ----
let GEO = null;
function geo() {
  if (GEO) return GEO;
  const body = new THREE.SphereGeometry(1, 26, 18); // ribbed, squashed pumpkin
  const p = body.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.x, v.z);
    const k = 1 + 0.055 * Math.cos(a * 10);
    p.setXYZ(i, v.x * k, v.y * 0.85, v.z * k);
  }
  body.computeVertexNormals();
  const patch = new THREE.SphereGeometry(1.05, 20, 14, Math.PI / 2 - 0.62, 1.24, Math.PI / 2 - 0.52, 1.04);
  const pp = patch.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) * 0.85);
  patch.computeVertexNormals();
  GEO = {
    body,
    patch,
    stem: new THREE.CylinderGeometry(0.07, 0.13, 0.4, 8),
    sphere: new THREE.SphereGeometry(1, 18, 14),
    ring: new THREE.RingGeometry(0.86, 1, 48),
    plane: new THREE.PlaneGeometry(1, 1),
  };
  return GEO;
}

// Shared (cached) materials — pumpkins swap these, never clone them.
const MATS = { body: null, face: {}, misc: {} };
function bodyMats(T) {
  if (MATS.body) return MATS.body;
  const mk = (color, emissive, ei) => new THREE.MeshLambertMaterial({
    map: T.rind, bumpMap: T.rind, bumpScale: 0.5, color, emissive, emissiveIntensity: ei,
  });
  MATS.body = {
    orange: mk(0xffffff, 0x903500, 0.28),
    green: mk(0xa8e07f, 0x2a5a10, 0.3),
    pale: mk(0xffe2b8, 0x7a4a10, 0.3),
    ghost: mk(0xcfe4ff, 0x4a6a9a, 0.55),
    moon: new THREE.MeshLambertMaterial({ map: T.moon, color: 0xffffff, emissive: 0x8a7648, emissiveIntensity: 0.35 }),
  };
  return MATS.body;
}
function faceMat(T, variant, stage) {
  const key = variant + stage;
  if (!MATS.face[key]) {
    MATS.face[key] = new THREE.MeshBasicMaterial({
      map: T.face[variant][stage], transparent: true, depthWrite: false,
    });
  }
  return MATS.face[key];
}
function miscMats(T) {
  if (MATS.misc.stem) return MATS.misc;
  MATS.misc = {
    stem: new THREE.MeshLambertMaterial({ color: 0x2e5a1a }),
    gold: new THREE.MeshLambertMaterial({ color: 0xffb020, emissive: 0x7a4a00, emissiveIntensity: 0.5 }),
    jewel: new THREE.MeshBasicMaterial({ color: 0xff2e63 }),
    batBody: new THREE.MeshLambertMaterial({ color: 0x4a2e5a }),
    batDark: new THREE.MeshLambertMaterial({ color: 0x2e1a3a }),
    batEye: new THREE.MeshBasicMaterial({ color: 0xffb020 }),
    fang: new THREE.MeshBasicMaterial({ color: 0xfff6e8 }),
    cape: new THREE.MeshLambertMaterial({ map: T.cape, side: THREE.DoubleSide }),
    wingL: new THREE.MeshBasicMaterial({ map: T.wing, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
    // (both wings share this material; the right mesh is rotated, not mirrored)
  };
  return MATS.misc;
}

// ------------------------------------------------------------ pumpkins ------
export function buildPumpkin(T, variant = 'normal', body = 'orange') {
  const G = geo(), M = miscMats(T), B = bodyMats(T);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(G.body, B[body] || B.orange);
  const faceMesh = new THREE.Mesh(G.patch, faceMat(T, variant, 0));
  faceMesh.visible = false;
  faceMesh.renderOrder = 2;
  const stem = new THREE.Mesh(G.stem, M.stem);
  stem.position.y = 0.92; stem.rotation.z = 0.12;
  group.add(mesh, faceMesh, stem);
  let curVariant = variant;
  return {
    group,
    setVariant(v) { curVariant = v; },
    setBody(b) { mesh.material = B[b] || B.orange; },
    // stage 0 = intact, 1 = eyes, 2 = full face. angry swaps to the scary set.
    setCarve(stage, angry = false) {
      faceMesh.visible = stage > 0;
      if (stage > 0) faceMesh.material = faceMat(T, angry ? 'scary' : curVariant, stage - 1);
    },
  };
}

// ------------------------------------------------------------------ bat -----
export function buildBat(T, scale = 1) {
  const G = geo(), M = miscMats(T);
  const group = new THREE.Group();
  const body = new THREE.Mesh(G.sphere, M.batBody);
  body.scale.set(0.42, 0.36, 0.52);
  const head = new THREE.Mesh(G.sphere, M.batBody);
  head.position.set(0, 0.3, 0.28); head.scale.setScalar(0.3);
  const earG = new THREE.ConeGeometry(0.11, 0.28, 6);
  const earL = new THREE.Mesh(earG, M.batDark); earL.position.set(-0.17, 0.56, 0.28);
  const earR = new THREE.Mesh(earG, M.batDark); earR.position.set(0.17, 0.56, 0.28);
  const eyeG = new THREE.SphereGeometry(0.075, 10, 8);
  const eyeL = new THREE.Mesh(eyeG, M.batEye); eyeL.position.set(-0.12, 0.36, 0.52);
  const eyeR = new THREE.Mesh(eyeG, M.batEye); eyeR.position.set(0.12, 0.36, 0.52);
  const fangG = new THREE.ConeGeometry(0.035, 0.1, 6);
  const fangL = new THREE.Mesh(fangG, M.fang);
  fangL.position.set(-0.07, 0.22, 0.55); fangL.rotation.x = Math.PI;
  const fangR = fangL.clone(); fangR.position.x = 0.07;
  const wingG = new THREE.PlaneGeometry(1.5, 1.0);
  wingG.translate(-0.75, 0, 0); // pivot at the body
  const wingL = new THREE.Mesh(wingG, M.wingL);
  wingL.position.set(-0.25, 0.12, 0); wingL.rotation.y = 0.25;
  const wingR = new THREE.Mesh(wingG, M.wingL);
  wingR.position.set(0.25, 0.12, 0); wingR.rotation.y = Math.PI - 0.25;
  const glowS = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.glow, color: 0x8a4dff, transparent: true, opacity: 0.35, depthWrite: false,
  }));
  glowS.scale.set(2.6, 2.6, 1); glowS.position.y = -0.1;
  const shield = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.ring, color: 0x9ff6ff, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  shield.scale.set(2.4, 2.4, 1);
  group.add(body, head, earL, earR, eyeL, eyeR, fangL, fangR, wingL, wingR, glowS, shield);
  group.scale.setScalar(scale);
  return {
    group,
    flap(t, fast = false) {
      const w = Math.sin(t * (fast ? 26 : 13)) * 0.55;
      wingL.rotation.z = 0.35 + w; wingR.rotation.z = -0.35 - w;
    },
    setShield(frac) {
      shield.visible = frac > 0;
      shield.material.opacity = 0.35 + 0.55 * Math.min(1, frac);
    },
  };
}

// ----------------------------------------------------------------- bosses ---
export function buildBossAvatar(T, kind) {
  const G = geo(), M = miscMats(T), B = bodyMats(T);
  const group = new THREE.Group();
  const api = { group, setAngry() {}, update() {} };
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.glow, color: 0xff2e63, transparent: true, opacity: 0.4, depthWrite: false,
  }));
  halo.scale.set(16, 16, 1); halo.position.z = -2;

  if (kind === 0) { // GOURDOROTH — giant crowned gourd
    const p = buildPumpkin(T, 'gourd', 'orange');
    p.setCarve(2); p.group.scale.setScalar(5.2);
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.8, 12), M.gold);
    crown.add(band);
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.9, 6), M.gold);
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 1.25, 0.8, Math.sin(a) * 1.25);
      crown.add(spike);
      const jewel = new THREE.Mesh(G.sphere, M.jewel);
      jewel.scale.setScalar(0.16);
      jewel.position.set(Math.cos(a) * 1.48, 0, Math.sin(a) * 1.48);
      crown.add(jewel);
    }
    crown.position.y = 4.6; crown.scale.setScalar(1.5);
    group.add(p.group, crown, halo);
    group.userData.spin = crown;
    api.setAngry = () => p.setCarve(2, true);
    api.update = (dt, t) => { crown.rotation.y = t * 0.4; };
  } else if (kind === 1) { // THE PUMPKING — masked king with cape
    const p = buildPumpkin(T, 'king', 'pale');
    p.setCarve(2); p.group.scale.setScalar(4.4);
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(11, 8), M.cape);
    cape.position.set(0, -0.5, -1.8);
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.22, 8, 24), M.gold);
    circlet.position.y = 3.6; circlet.rotation.x = Math.PI / 2 - 0.25;
    const jewel = new THREE.Mesh(G.sphere, M.jewel);
    jewel.scale.setScalar(0.4); jewel.position.set(0, 3.9, 1.35);
    group.add(cape, p.group, circlet, jewel, halo);
    api.setAngry = () => p.setCarve(2, true);
    api.update = (dt, t) => { cape.rotation.x = Math.sin(t * 1.3) * 0.08; };
  } else { // MOONJACK — the harvest moon wakes up
    const ball = new THREE.Mesh(G.sphere, B.moon);
    ball.scale.set(5.2, 5.2, 4.2);
    const faceMesh = new THREE.Mesh(G.patch, faceMat(T, 'moon', 1));
    faceMesh.scale.set(5.2, 5.2, 4.2);
    faceMesh.renderOrder = 2;
    const ringM = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({
      color: 0xff9a3c, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      depthWrite: false, fog: false,
    }));
    ringM.scale.setScalar(7.4);
    group.add(ball, faceMesh, ringM, halo);
    api.setAngry = () => { faceMesh.material = faceMat(T, 'scary', 1); };
    api.update = (dt, t) => {
      ringM.rotation.z = t * 0.25;
      faceMesh.position.z = Math.sin(t * 0.9) * 0.15;
    };
  }
  return api;
}

// ------------------------------------------------------------ environment ---
export function buildEnvironment(scene, T) {
  const fogColor = new THREE.Color(0x150826);
  scene.background = new THREE.Color(0x0d0018);
  scene.fog = new THREE.FogExp2(fogColor.clone(), 0.0075);

  // Stars on a far shell (no fog out there).
  const starGeo = new THREE.BufferGeometry();
  const SN = 420, sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.08 + Math.random() * 1.2, r = 130 + Math.random() * 60;
    sp[i * 3] = Math.cos(a) * r * Math.cos(e);
    sp[i * 3 + 1] = 4 + Math.sin(e) * r * 0.6;
    sp[i * 3 + 2] = -40 - Math.random() * 130;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfd8ff, size: 1.7, sizeAttenuation: false, fog: false,
    transparent: true, opacity: 0.85,
  }));
  scene.add(stars);

  // The harvest moon + halo.
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.moon, fog: false, depthWrite: false }));
  moon.position.set(-20, 30, -115); moon.scale.set(26, 26, 1);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.glow, color: 0xffd76a, transparent: true, opacity: 0.5, fog: false, depthWrite: false,
  }));
  moonGlow.position.copy(moon.position); moonGlow.scale.set(52, 52, 1);
  scene.add(moonGlow, moon);

  // Castle Samhain on its hill, far down the flight path.
  const castle = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 60),
    new THREE.MeshBasicMaterial({ map: T.castle, transparent: true, fog: false })
  );
  castle.position.set(6, 12, -108);
  scene.add(castle);

  // The patch itself.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(220, 150),
    new THREE.MeshLambertMaterial({ map: T.ground, color: 0xbfa8ff })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -55);
  scene.add(ground);

  // Glowing patch pumpkins, instanced.
  const PN = 70;
  const patchMesh = new THREE.InstancedMesh(geo().body, new THREE.MeshLambertMaterial({
    map: T.rind, color: 0xff9a4a, emissive: 0xcc4400, emissiveIntensity: 0.4,
  }), PN);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < PN; i++) {
    const s = 0.35 + Math.random() * 0.65;
    dummy.position.set((Math.random() - 0.5) * 90, 0.28 * s, 6 - Math.random() * 95);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    patchMesh.setMatrixAt(i, dummy.matrix);
  }
  patchMesh.instanceMatrix.needsUpdate = true;
  scene.add(patchMesh);

  // Drifting ground mist.
  const mists = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.mist, transparent: true, opacity: 0.35 + Math.random() * 0.3, depthWrite: false,
    }));
    const w = 18 + Math.random() * 22;
    m.scale.set(w, w * 0.45, 1);
    m.position.set((Math.random() - 0.5) * 70, 1 + Math.random() * 5, 4 - Math.random() * 70);
    m.userData.speed = 0.3 + Math.random() * 0.5;
    scene.add(m); mists.push(m);
  }

  // Ambient circling bats.
  const bats = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.batSprite, transparent: true, depthWrite: false }));
    b.scale.set(2.2, 1.6, 1);
    b.userData = { cx: (Math.random() - 0.5) * 30, cy: 9 + Math.random() * 6, cz: -20 - Math.random() * 25, r: 4 + Math.random() * 5, s: 0.5 + Math.random() * 0.5, p: Math.random() * 9 };
    scene.add(b); bats.push(b);
  }

  // The witch crossing the moon.
  const witch = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 4.5),
    new THREE.MeshBasicMaterial({ map: T.witch, transparent: true, fog: false, depthWrite: false })
  );
  witch.position.set(-60, 27, -100);
  witch.visible = false;
  scene.add(witch);

  let witchT = -1, nextWitch = 14, eclipse = 0;
  const baseFog = fogColor.clone(), eclipseFog = new THREE.Color(0x05020c);
  const baseBg = new THREE.Color(0x0d0018);
  const baseMoon = new THREE.Color(0xffffff), bloodMoon = new THREE.Color(0xff5a2e);

  return {
    mistSprites: mists,
    setQuality(q) { // 0 low .. 2 high
      mists.forEach((m, i) => { m.visible = i < (q === 0 ? 4 : q === 1 ? 7 : 10); });
      patchMesh.count = q === 0 ? 36 : PN;
      stars.visible = q > 0;
    },
    setEclipse(f) { eclipse = Math.max(0, Math.min(1, f)); },
    update(dt, t, onWitch) {
      for (const m of mists) {
        m.position.x += m.userData.speed * dt;
        if (m.position.x > 42) m.position.x = -42;
      }
      stars.rotation.y = Math.sin(t * 0.02) * 0.03; // a shimmer, not a voyage
      patchMesh.material.emissiveIntensity = 0.36 + 0.1 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 17.7);
      moonGlow.material.opacity = 0.45 + 0.06 * Math.sin(t * 1.7);
      for (const b of bats) {
        const u = b.userData; u.p += dt * u.s;
        b.position.set(u.cx + Math.cos(u.p) * u.r, u.cy + Math.sin(u.p * 1.7) * 1.2, u.cz);
        b.scale.y = 1.6 * (0.7 + 0.3 * Math.abs(Math.sin(t * 9 + u.p)));
      }
      // Witch flyby.
      if (witchT < 0) {
        nextWitch -= dt;
        if (nextWitch <= 0) { witchT = 0; witch.visible = true; if (onWitch) onWitch(); }
      } else {
        witchT += dt;
        const k = witchT / 9;
        if (k >= 1) { witchT = -1; witch.visible = false; nextWitch = 34 + Math.random() * 30; }
        else {
          witch.position.x = -55 + k * 115;
          witch.position.y = 27 + Math.sin(k * 9) * 1.4;
        }
      }
      // Eclipse grading for MOONJACK.
      if (eclipse > 0.001) {
        scene.fog.color.copy(baseFog).lerp(eclipseFog, eclipse * 0.8);
        scene.background.copy(baseBg).lerp(eclipseFog, eclipse * 0.7);
        moon.material.color.copy(baseMoon).lerp(bloodMoon, eclipse);
      }
    },
  };
}
