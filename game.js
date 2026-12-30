const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const fireBtn = document.getElementById('fireBtn');
const summonBtn = document.getElementById('summonBtn');
const unitSelector = document.getElementById('unitSelector');
const actionButtons = document.getElementById('actionButtons');
const selectCannonBtn = document.getElementById('selectCannonBtn');
const selectArcherBtn = document.getElementById('selectArcherBtn');
const selectCavalryBtn = document.getElementById('selectCavalryBtn');
const selectInfantryBtn = document.getElementById('selectInfantryBtn');

let selectedUnit = 'CANNON'; // 'CANNON' | 'ARCHER' | 'CAVALRY' | 'INFANTRY'
const BASE_WIDTH = 1280;
const BASE_HEIGHT = 720;
canvas.width = BASE_WIDTH;
canvas.height = BASE_HEIGHT;

function resizeCanvas() {
  const w = document.documentElement.clientWidth || window.innerWidth;
  const h = document.documentElement.clientHeight || window.innerHeight;
  const availW = Math.max(w - 16, 200);
  const availH = Math.max(h - 16, 150);
  const ar = BASE_WIDTH / BASE_HEIGHT;
  let nw = availW, nh = availW / ar;
  if (nh > availH) { nh = availH; nw = availH * ar; }
  canvas.style.width = `${Math.floor(nw)}px`;
  canvas.style.height = `${Math.floor(nh)}px`;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function setSelectedUnit(unit) {
  selectedUnit = unit;
  if (selectCannonBtn) selectCannonBtn.classList.toggle('active', unit === 'CANNON');
  if (selectArcherBtn) selectArcherBtn.classList.toggle('active', unit === 'ARCHER');
  if (selectCavalryBtn) selectCavalryBtn.classList.toggle('active', unit === 'CAVALRY');
  if (selectInfantryBtn) selectInfantryBtn.classList.toggle('active', unit === 'INFANTRY');
  updateButtons();
}

selectCannonBtn?.addEventListener('click', e => { e.stopPropagation(); setSelectedUnit('CANNON'); });
selectArcherBtn?.addEventListener('click', e => { e.stopPropagation(); setSelectedUnit('ARCHER'); });
selectCavalryBtn?.addEventListener('click', e => { e.stopPropagation(); setSelectedUnit('CAVALRY'); });
selectInfantryBtn?.addEventListener('click', e => { e.stopPropagation(); setSelectedUnit('INFANTRY'); });

const assets = {
  background: null,
  parapetLeft: null,
  parapetRight: null,
  doorLeftClosed: null,
  doorRightClosed: null,
  doorLeftOpen: null,
  doorRightOpen: null,
  cannon: null,
  archer: null,
  horseFrames: [],
  infantryFrames: [],
  goblinFrames: [],
  shieldGoblinFrames: [],
  giantFrames: []
};

function loadImage(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function sliceSprite(img, count) {
  if (!img || img.naturalWidth === 0) return [];
  const fw = img.naturalWidth / count;
  const fh = img.naturalHeight;
  const arr = [];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('canvas');
    c.width = fw; c.height = fh;
    c.getContext('2d').drawImage(img, i * fw, 0, fw, fh, 0, 0, fw, fh);
    arr.push(c);
  }
  return arr;
}

const castle = { health: 1000, maxHealth: 1000, shakeTime: 0 };
const doorState = { openUntil: 0 };
const aimPointer = { x: 760, y: 465, pulse: 0 };
let levelState = 'PLAYING';
let allies = [];
let enemies = [];
let cannonballs = [];
let arrows = [];
let explosions = [];
let sparks = [];
let spawnTimer = 0;

const cannon = {
  x: 118, y: 215, w: 78, h: 56, angle: 0, recoil: 0, cooldown: 650, lastFire: 0, damage: 55,
  update() {
    if (selectedUnit === 'CANNON') {
      const target = Math.atan2(aimPointer.y - this.y, aimPointer.x - this.x);
      this.angle = Math.max(-0.55, Math.min(0.85, target));
    }
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - 0.8);
  },
  muzzle() {
    const len = 42 - this.recoil;
    return { x: this.x + Math.cos(this.angle) * len, y: this.y + Math.sin(this.angle) * len - 4 };
  },
  fire() {
    const now = Date.now();
    if (now - this.lastFire < this.cooldown || levelState !== 'PLAYING') return;
    this.lastFire = now; this.recoil = 10;
    const m = this.muzzle();
    const tx = Math.max(250, aimPointer.x), ty = aimPointer.y;
    const dx = tx - m.x, dy = ty - m.y;
    const frames = Math.max(18, Math.min(50, Math.hypot(dx, dy) / 16));
    const g = 0.42;
    cannonballs.push({ x: m.x, y: m.y, vx: dx / frames, vy: (dy - 0.5 * g * frames * frames) / frames, g, ty });
  },
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle * 0.65);
    if (assets.cannon) ctx.drawImage(assets.cannon, -this.w * 0.42 - this.recoil, -this.h * 0.62, this.w, this.h);
    ctx.restore();
  }
};

const archer = {
  x: 326, y: 268, w: 58, h: 58, recoil: 0, cooldown: 500, lastFire: 0, damage: 30,
  update() { if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - 0.6); },
  fire() {
    const now = Date.now();
    if (now - this.lastFire < this.cooldown || levelState !== 'PLAYING') return;
    this.lastFire = now; this.recoil = 6;
    const bx = this.x + 20, by = this.y - 4;
    const dx = aimPointer.x - bx, dy = aimPointer.y - by;
    const frames = Math.max(16, Math.min(44, Math.hypot(dx, dy) / 20));
    const g = 0.28;
    arrows.push({ x: bx, y: by, vx: dx / frames, vy: (dy - 0.5 * g * frames * frames) / frames, g });
  },
  draw() {
    ctx.save();
    ctx.translate(this.x - this.recoil, this.y);
    if (assets.archer) ctx.drawImage(assets.archer, -this.w / 2, -this.h / 2, this.w, this.h);
    ctx.restore();
  }
};

function summonAlly(type) {
  if (levelState !== 'PLAYING') return;
  const now = Date.now();
  doorState.openUntil = now + 900;
  const isCav = type === 'CAVALRY';
  allies.push({
    type,
    x: 245,
    y: 518 - (isCav ? 78 : 68),
    w: isCav ? 84 : 66,
    h: isCav ? 78 : 68,
    speed: isCav ? 2.2 : 1.4,
    hp: isCav ? 180 : 120,
    maxHp: isCav ? 180 : 120,
    damage: isCav ? 32 : 20,
    frame: 0,
    lastFrame: now,
    lastAtk: 0
  });
}

function spawnEnemy(type) {
  const now = Date.now();
  const cfg = {
    GOBLIN: { w: 72, h: 96, speed: 1.0, hp: 140, dmg: 18 },
    SHIELD: { w: 76, h: 98, speed: 0.85, hp: 230, dmg: 22 },
    GIANT:  { w: 120, h: 140, speed: 0.55, hp: 420, dmg: 40 }
  }[type];
  enemies.push({
    type, x: 1240, y: 518 - cfg.h, w: cfg.w, h: cfg.h,
    speed: cfg.speed, hp: cfg.hp, maxHp: cfg.hp, dmg: cfg.dmg,
    frame: 0, lastFrame: now, lastAtk: 0, flash: 0
  });
}

function updateButtons() {
  const now = Date.now();
  if (fireBtn) {
    const r = selectedUnit === 'ARCHER' ? (now - archer.lastFire < archer.cooldown) : (now - cannon.lastFire < cannon.cooldown);
    fireBtn.classList.toggle('reloading', r);
  }
}

fireBtn?.addEventListener('click', e => {
  e.stopPropagation();
  if (selectedUnit === 'ARCHER') archer.fire();
  else cannon.fire();
});

summonBtn?.addEventListener('click', e => {
  e.stopPropagation();
  if (selectedUnit === 'INFANTRY') summonAlly('INFANTRY');
  else summonAlly('CAVALRY');
});

canvas.addEventListener('pointerdown', e => {
  const r = canvas.getBoundingClientRect();
  aimPointer.x = Math.max(220, Math.min(BASE_WIDTH - 20, (e.clientX - r.left) * (BASE_WIDTH / r.width)));
  aimPointer.y = Math.max(80, Math.min(BASE_HEIGHT - 40, (e.clientY - r.top) * (BASE_HEIGHT / r.height)));
});

function explode(x, y) {
  explosions.push({ x, y, r: 12, life: 1 });
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
    sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 1, col: i % 2 ? '#ffcc00' : '#ff4500' });
  }
}

async function init() {
  assets.background = await loadImage('assets/background.png');
  assets.parapetLeft = await loadImage('assets/parapet_left.png');
  assets.parapetRight = await loadImage('assets/parapet_right.png');
  assets.doorLeftClosed = await loadImage('assets/door_1.png');
  assets.doorRightClosed = await loadImage('assets/door_2.png');
  assets.doorLeftOpen = await loadImage('assets/door_1_open.png');
  assets.doorRightOpen = await loadImage('assets/door_2_open.png');
  assets.cannon = await loadImage('assets/CANNON.png');
  assets.archer = await loadImage('assets/archer.png');
  assets.horseFrames = sliceSprite(await loadImage('assets/horse_walk.png'), 8);
  assets.infantryFrames = sliceSprite(await loadImage('assets/infentry_walk.png'), 8);
  assets.goblinFrames = sliceSprite(await loadImage('assets/goblin_walk.png'), 8);
  assets.shieldGoblinFrames = sliceSprite(await loadImage('assets/goblin_shield_walk.png'), 8);
  assets.giantFrames = sliceSprite(await loadImage('assets/giant_walk.png'), 8);

  spawnEnemy('GOBLIN');
  requestAnimationFrame(loop);
}

function loop() {
  const now = Date.now();
  update(now);
  render(now);
  requestAnimationFrame(loop);
}

function update(now) {
  if (levelState !== 'PLAYING') return;
  aimPointer.pulse += 0.08;
  cannon.update();
  archer.update();
  updateButtons();

  // Enemy wave spawner
  if (now - spawnTimer > 4200 && enemies.length < 5) {
    spawnTimer = now;
    const r = Math.random();
    spawnEnemy(r < 0.5 ? 'GOBLIN' : (r < 0.8 ? 'SHIELD' : 'GIANT'));
  }

  // Allies update
  for (let i = allies.length - 1; i >= 0; i--) {
    const a = allies[i];
    const target = enemies.find(e => e.x - (a.x + a.w) < 28 && e.x > a.x - 20);
    if (target) {
      if (now - a.lastAtk > 700) {
        a.lastAtk = now;
        target.hp -= a.damage;
        target.flash = now;
        sparks.push({ x: target.x + 12, y: target.y + target.h / 2, vx: 2, vy: -2, life: 0.8, col: '#ffd700' });
      }
    } else if (a.x < BASE_WIDTH - 40) {
      a.x += a.speed;
      if (now - a.lastFrame > 110) {
        const fs = a.type === 'CAVALRY' ? assets.horseFrames : assets.infantryFrames;
        if (fs.length) a.frame = (a.frame + 1) % fs.length;
        a.lastFrame = now;
      }
    }
    if (a.hp <= 0) allies.splice(i, 1);
  }

  // Enemies update
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.hp <= 0) { enemies.splice(i, 1); continue; }
    const ally = allies.find(a => (a.x + a.w) - e.x > -24 && a.x < e.x);
    if (ally) {
      if (now - e.lastAtk > 850) { e.lastAtk = now; ally.hp -= e.dmg; }
    } else if (e.x > 248) {
      e.x -= e.speed;
      if (now - e.lastFrame > 140) {
        e.frame = (e.frame + 1) % 8;
        e.lastFrame = now;
      }
    } else if (now - e.lastAtk > 900) {
      e.lastAtk = now;
      castle.health = Math.max(0, castle.health - e.dmg);
      castle.shakeTime = now;
      if (castle.health <= 0) levelState = 'GAME_OVER';
    }
  }

  // Cannonballs
  for (let i = cannonballs.length - 1; i >= 0; i--) {
    const b = cannonballs[i];
    b.x += b.vx; b.y += b.vy; b.vy += b.g;
    const hit = enemies.find(e => Math.hypot(b.x - (e.x + e.w / 2), b.y - (e.y + e.h / 2)) < 45);
    if (hit || (b.vy > 0 && b.y >= b.ty) || b.y > 540) {
      explode(b.x, b.y);
      enemies.forEach(e => {
        if (Math.hypot(b.x - (e.x + e.w / 2), b.y - (e.y + e.h / 2)) < 90) {
          e.hp -= cannon.damage; e.flash = now;
        }
      });
      cannonballs.splice(i, 1);
    }
  }

  // Arrows
  for (let i = arrows.length - 1; i >= 0; i--) {
    const ar = arrows[i];
    ar.x += ar.vx; ar.y += ar.vy; ar.vy += ar.g;
    const hit = enemies.find(e => Math.hypot(ar.x - (e.x + e.w / 2), ar.y - (e.y + e.h / 2)) < 40);
    if (hit) { hit.hp -= archer.damage; hit.flash = now; arrows.splice(i, 1); continue; }
    if (ar.y > 540 || ar.x > BASE_WIDTH) arrows.splice(i, 1);
  }

  for (let i = explosions.length - 1; i >= 0; i--) { explosions[i].r += 3; explosions[i].life -= 0.08; if (explosions[i].life <= 0) explosions.splice(i, 1); }
  for (let i = sparks.length - 1; i >= 0; i--) { sparks[i].x += sparks[i].vx; sparks[i].y += sparks[i].vy; sparks[i].vy += 0.25; sparks[i].life -= 0.05; if (sparks[i].life <= 0) sparks.splice(i, 1); }
}

function render(now) {
  ctx.clearRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
  ctx.save();
  if (now - castle.shakeTime < 120) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);

  // Layer 0: Background
  if (assets.background) ctx.drawImage(assets.background, 0, 0, BASE_WIDTH, BASE_HEIGHT);

  // Layer 1: Castle Doors (open or closed)
  const isOpen = now < doorState.openUntil;
  if (isOpen) {
    if (assets.doorLeftOpen) ctx.drawImage(assets.doorLeftOpen, 200, 355, 28, 128);
    if (assets.doorRightOpen) ctx.drawImage(assets.doorRightOpen, 266, 355, 28, 128);
  } else {
    if (assets.doorLeftClosed) ctx.drawImage(assets.doorLeftClosed, 212, 355, 36, 128);
    if (assets.doorRightClosed) ctx.drawImage(assets.doorRightClosed, 248, 355, 36, 128);
  }

  // Layer 2: Cannon & Archer behind parapet overlay
  cannon.draw();
  archer.draw();

  // Layer 2.5: Front Parapet Wall Overlays (one for Cannon tower, one for Archer tower)
  if (assets.parapetLeft) {
    ctx.drawImage(assets.parapetLeft, 48, 188, 140, 68);
  }
  if (assets.parapetRight) {
    ctx.drawImage(assets.parapetRight, 268, 258, 118, 58);
  }

  // Allies
  allies.forEach(a => {
    const fs = a.type === 'CAVALRY' ? assets.horseFrames : assets.infantryFrames;
    if (fs[a.frame]) ctx.drawImage(fs[a.frame], a.x, a.y, a.w, a.h);
  });

  // Enemies (flipped horizontally to face left)
  enemies.forEach(e => {
    const fs = e.type === 'GOBLIN' ? assets.goblinFrames : (e.type === 'SHIELD' ? assets.shieldGoblinFrames : assets.giantFrames);
    ctx.save();
    ctx.translate(e.x + e.w / 2, e.y + e.h / 2);
    // goblin_walk.png ডানদিকে মুখ করা, তাই শুধু GOBLIN-কে ফ্লিপ করা হচ্ছে।
    // goblin_shield_walk.png এবং giant_walk.png আগে থেকেই বামদিকে মুখ করা!
    if (e.type === 'GOBLIN') {
      ctx.scale(-1, 1);
    }
    if (now - e.flash < 120) ctx.filter = 'brightness(1.8)';
    if (fs[e.frame]) ctx.drawImage(fs[e.frame], -e.w / 2, -e.h / 2, e.w, e.h);
    ctx.restore();

    // Enemy HP bar
    if (e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x + 8, e.y - 10, e.w - 16, 6);
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(e.x + 8, e.y - 10, (e.w - 16) * (e.hp / e.maxHp), 6);
    }
  });

  // Projectiles & VFX
  cannonballs.forEach(b => {
    ctx.fillStyle = '#1e272e';
    ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, Math.PI * 2); ctx.fill();
  });
  arrows.forEach(ar => {
    ctx.save(); ctx.translate(ar.x, ar.y); ctx.rotate(Math.atan2(ar.vy, ar.vx));
    ctx.strokeStyle = '#8b4513'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(12, 0); ctx.stroke();
    ctx.restore();
  });
  explosions.forEach(ex => {
    ctx.save(); ctx.globalAlpha = Math.max(0, ex.life);
    ctx.fillStyle = '#ff9500'; ctx.beginPath(); ctx.arc(ex.x, ex.y, ex.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });
  sparks.forEach(sp => {
    ctx.save(); ctx.globalAlpha = Math.max(0, sp.life);
    ctx.fillStyle = sp.col; ctx.beginPath(); ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  });

  // Aim pointer
  ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(aimPointer.x, aimPointer.y, 14 + Math.sin(aimPointer.pulse) * 3, 0, Math.PI * 2); ctx.stroke();

  ctx.restore();

  // Castle HP HUD
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(24, 24, 220, 22);
  ctx.fillStyle = '#2ecc71';
  ctx.fillRect(26, 26, 216 * (castle.health / castle.maxHealth), 18);
  ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 220, 22);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`CASTLE HP: ${castle.health} / ${castle.maxHealth}`, 36, 40);

  if (levelState === 'GAME_OVER') {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    ctx.fillStyle = '#ff4d4d';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CASTLE DESTROYED!', BASE_WIDTH / 2, BASE_HEIGHT / 2);
  }
}

init();


// ===== MOBILE FULLSCREEN & AUTO-ROTATE (LANDSCAPE LOCK) =====
const fullscreenBtn = document.getElementById('fullscreenBtn');
const enterFullscreenBtn = document.getElementById('enterFullscreenBtn');

async function enterFullscreenAndLockLandscape() {
  const docEl = document.documentElement;
  try {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (docEl.requestFullscreen) {
        await docEl.requestFullscreen({ navigationUI: 'hide' });
      } else if (docEl.webkitRequestFullscreen) {
        await docEl.webkitRequestFullscreen();
      }
    }
  } catch (e) {
    // Fullscreen fallback
  }

  try {
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape');
    }
  } catch (e) {
    // Browser may restrict orientation lock on desktop/iOS Safari
  }

  setTimeout(resizeCanvas, 150);
}

function toggleFullscreen() {
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try {
      if (document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (e) {}
    try {
      if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
    } catch (e) {}
  } else {
    enterFullscreenAndLockLandscape();
  }
}

if (fullscreenBtn) {
  fullscreenBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFullscreen();
  });
}

if (enterFullscreenBtn) {
  enterFullscreenBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    enterFullscreenAndLockLandscape();
  });
}

// মোবাইলে গেমের প্রথম ট্যাপেই অটোমেটিক ফুলস্ক্রিন ও ল্যান্ডস্কেপ চেষ্টা করবে
let autoFsTried = false;
function tryAutoFullscreenOnFirstTouch() {
  if (autoFsTried) return;
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (isTouch) {
    autoFsTried = true;
    enterFullscreenAndLockLandscape();
  }
}
document.addEventListener('pointerdown', tryAutoFullscreenOnFirstTouch, { once: true });
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 150));
document.addEventListener('fullscreenchange', () => setTimeout(resizeCanvas, 120));
