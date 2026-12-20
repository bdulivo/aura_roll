/**
 * =========================================================================
 * AURA ROLL — Motor 2D HTML5 Canvas (Sin backend, 100% cliente)
 * =========================================================================
 * Arquitectura:
 * 1. SoundEngine: Sonidos sintéticos con Web Audio API (sin archivos mp3).
 * 2. Físicas de la bola: Aceleración, fricción, gravedad (integración Verlet),
 *    coyote time, jump buffering, caída rápida (slam) y colisiones círculo-AABB.
 * 3. Validador de alcance: Comprueba que todos los saltos de cada nivel estén
 *    dentro de la envolvente física alcanzable.
 * 4. Game Feel ("Juice"): Estela de luz, chispas de rozamiento, onda expansiva,
 *    squash & stretch, screen shake y partículas.
 */

// -------------------------------------------------------------------------
// 1. MOTOR DE AUDIO SINTÉTICO (Web Audio API)
// -------------------------------------------------------------------------
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freqStart, freqEnd, duration, type = 'sine', volume = 0.12) {
    if (this.muted || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (e) {
      // Silencioso si el navegador bloquea el audio
    }
  }

  jump() {
    this.playTone(260, 620, 0.14, 'triangle', 0.13);
  }

  bounce() {
    this.playTone(300, 920, 0.22, 'sine', 0.16);
  }

  slam() {
    this.playTone(150, 48, 0.14, 'square', 0.08);
  }

  land(intensity = 0.5) {
    this.playTone(140, 65, 0.08, 'sine', Math.min(0.1, 0.04 + intensity * 0.06));
  }

  die() {
    this.playTone(280, 55, 0.3, 'sawtooth', 0.12);
    setTimeout(() => this.playTone(180, 40, 0.25, 'square', 0.08), 55);
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, n * 1.02, 0.22, 'triangle', 0.12), i * 85);
    });
  }
}

const sound = new SoundEngine();

// -------------------------------------------------------------------------
// 2. CONSTANTES FÍSICAS Y VALIDADOR DE SALTOS
// -------------------------------------------------------------------------
const PHYSICS = {
  gravity: 1650,
  maxFallSpeed: 1050,
  moveAccel: 2600,
  airAccel: 1850,
  maxSpeed: 375,
  groundFriction: 0.84,
  airFriction: 0.94,
  jumpVel: -630,       // Altura máx. exacta ~120.3px con Verlet
  slamVel: 880,
  coyoteTime: 0.11,    // Segundos de margen al salir de un borde
  jumpBuffer: 0.11     // Segundos de anticipación al pulsar saltar
};

/**
 * Calcula la envolvente física de un salto desde una velocidad inicial `launchVel`
 * hasta un desnivel `riseNeeded` (positivo = plataforma destino más alta).
 */
function getJumpReach(launchVel, riseNeeded, physics, playerRadius) {
  const g = physics.gravity;
  const v0 = Math.abs(launchVel);
  const maxRise = (v0 * v0) / (2 * g);

  if (riseNeeded > maxRise) {
    return { reachable: false, maxRise, maxGap: 0, ratioY: riseNeeded / maxRise, ratioX: Infinity };
  }

  // Tiempo de vuelo hasta descender a la altura de la plataforma destino:
  // -0.5*g*t^2 + v0*t - riseNeeded = 0 => t = (v0 + sqrt(v0^2 - 2*g*riseNeeded)) / g
  const disc = Math.max(0, v0 * v0 - 2 * g * riseNeeded);
  const flightTime = (v0 + Math.sqrt(disc)) / g;
  const maxGap = physics.maxSpeed * flightTime + playerRadius * 1.4;

  return {
    reachable: true,
    maxRise,
    maxGap,
    ratioY: maxRise > 0 ? Math.max(0, riseNeeded) / maxRise : 0
  };
}

/**
 * Verifica que todas las transiciones consecutivas entre plataformas de un nivel
 * estén dentro de la capacidad física de salto del jugador.
 */
function validateLevelReachability(level, physics = PHYSICS, playerRadius = 18) {
  const issues = [];
  const platforms = level.platforms || [];
  const pads = level.pads || [];

  for (let i = 0; i < platforms.length - 1; i++) {
    const a = platforms[i];
    const b = platforms[i + 1];

    // Rango X/Y más favorable para plataformas móviles
    const aMaxRight = a.x + a.w + (a.moving && a.moving.axis === 'x' ? a.moving.range : 0);
    const aMinY = a.y - (a.moving && a.moving.axis === 'y' ? a.moving.range : 0);

    const bMinLeft = b.x - (b.moving && b.moving.axis === 'x' ? b.moving.range : 0);
    const bBestY = b.y + (b.moving && b.moving.axis === 'y' ? b.moving.range : 0);

    const gapX = Math.max(0, bMinLeft - aMaxRight);
    const riseNeeded = aMinY - bBestY; // > 0 si hay que subir

    // Comprobar si hay un trampolín sobre la plataforma origen `a`
    const padOnA = pads.find(
      (pad) => pad.x + pad.w > a.x && pad.x < a.x + a.w && Math.abs(pad.y + pad.h - a.y) <= 6
    );

    const launchVel = padOnA ? padOnA.power : physics.jumpVel;
    const launchOriginX = padOnA ? padOnA.x + padOnA.w * 0.5 : aMaxRight;
    const effectiveGapX = padOnA ? Math.max(0, bMinLeft - launchOriginX) : gapX;

    const reach = getJumpReach(launchVel, riseNeeded, physics, playerRadius);
    const ratioX = reach.maxGap > 0 ? effectiveGapX / reach.maxGap : Infinity;

    if (!reach.reachable || effectiveGapX > reach.maxGap) {
      issues.push({
        levelId: level.id,
        from: i,
        to: i + 1,
        type: 'unreachable',
        riseNeeded: Math.round(riseNeeded),
        maxRise: Math.round(reach.maxRise),
        gapX: Math.round(effectiveGapX),
        maxGap: Math.round(reach.maxGap)
      });
    } else if (reach.ratioY > 0.9 || ratioX > 0.9) {
      issues.push({
        levelId: level.id,
        from: i,
        to: i + 1,
        type: 'tight',
        riseNeeded: Math.round(riseNeeded),
        maxRise: Math.round(reach.maxRise),
        gapX: Math.round(effectiveGapX),
        maxGap: Math.round(reach.maxGap)
      });
    }
  }

  return issues;
}

function validateAllLevels() {
  if (typeof LEVELS === 'undefined') return [];
  const allIssues = [];
  for (const lvl of LEVELS) {
    const issues = validateLevelReachability(lvl);
    allIssues.push(...issues);
  }
  if (allIssues.length > 0) {
    console.warn('[Aura Roll] Advertencias de alcance en niveles:', allIssues);
  }
  return allIssues;
}

// -------------------------------------------------------------------------
// 3. REFERENCIAS DEL DOM Y ESTADO GLOBAL
// -------------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const container = document.getElementById('canvas-container');

const hudLevelName = document.getElementById('hud-level-name');
const hudDeaths = document.getElementById('hud-deaths');
const hudTime = document.getElementById('hud-time');
const progressBar = document.getElementById('progress-bar');

const overlayStart = document.getElementById('overlay-start');
const overlayClear = document.getElementById('overlay-clear');
const overlayLevels = document.getElementById('overlay-levels');
const levelsGrid = document.getElementById('levels-grid');

const btnPlay = document.getElementById('btn-play');
const btnLevels = document.getElementById('btn-levels');
const btnCloseLevels = document.getElementById('btn-close-levels');
const btnRestart = document.getElementById('btn-restart');
const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');
const btnReplayLevel = document.getElementById('btn-replay-level');
const btnNextLevel = document.getElementById('btn-next-level');

const clearTitle = document.getElementById('clear-title');
const clearTime = document.getElementById('clear-time');
const clearDeaths = document.getElementById('clear-deaths');

// Estado persistente de progreso en localStorage
let completedLevels = new Set();
try {
  const saved = JSON.parse(localStorage.getItem('aura_roll_completed') || '[]');
  if (Array.isArray(saved)) completedLevels = new Set(saved);
} catch (e) {}

function saveProgress() {
  try {
    localStorage.setItem('aura_roll_completed', JSON.stringify([...completedLevels]));
  } catch (e) {}
}

// Estado del juego
let currentLevelIndex = 0;
let levelData = null;
let activePlatforms = [];
let gameState = 'menu'; // 'menu' | 'playing' | 'cleared'
let worldTime = 0;
let levelTimer = 0;
let levelDeaths = 0;
let deathRespawnTimer = 0;

// Controles activos
const keys = {
  left: false,
  right: false,
  up: false,
  down: false
};

// Cámara y screen shake
const camera = { x: 0, y: 0, shakeTime: 0, shakeMag: 0 };

// Entidad del jugador (la bolita)
const player = {
  x: 100,
  y: 400,
  r: 18,
  vx: 0,
  vy: 0,
  grounded: false,
  standingPlatform: null,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  slamming: false,
  dead: false,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
  trail: [],
  sparkTimer: 0
};

// Efectos visuales: partículas y ondas expansivas
let particles = [];
let shockwaves = [];

// Fondo de estrellas minimalistas
const stars = Array.from({ length: 65 }, (_, i) => ({
  x: (i * 197) % 1600,
  y: (i * 113) % 700,
  size: 1 + (i % 3) * 0.7,
  speed: 0.15 + (i % 4) * 0.08,
  alpha: 0.2 + (i % 5) * 0.12
}));

// -------------------------------------------------------------------------
// 4. UTILIDADES DE RESIZE Y CARGA DE NIVELES
// -------------------------------------------------------------------------
let viewW = 900;
let viewH = 540;

function resizeCanvas() {
  const rect = container.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = Math.max(320, rect.width);
  viewH = Math.max(320, rect.height);
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener('resize', resizeCanvas);

function loadLevel(index, resetDeaths = true) {
  currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  levelData = LEVELS[currentLevelIndex];

  activePlatforms = levelData.platforms.map((p) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    dx: 0,
    dy: 0
  }));

  hudLevelName.textContent = `NIVEL ${levelData.id} · ${levelData.name}`;
  if (resetDeaths) {
    levelDeaths = 0;
    levelTimer = 0;
  }
  hudDeaths.textContent = levelDeaths;
  hudTime.textContent = `${levelTimer.toFixed(1)}s`;

  respawnPlayer();
  renderLevelsGrid();
}

function respawnPlayer() {
  player.x = levelData.spawn.x;
  player.y = levelData.spawn.y;
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.standingPlatform = null;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.slamming = false;
  player.dead = false;
  player.scaleX = 1;
  player.scaleY = 1;
  player.trail = [];
  deathRespawnTimer = 0;

  camera.x = Math.max(0, player.x - viewW * 0.28);
  camera.y = player.y - viewH * 0.62;
}

function renderLevelsGrid() {
  levelsGrid.innerHTML = '';
  LEVELS.forEach((lvl, idx) => {
    const isCurrent = idx === currentLevelIndex;
    const isDone = completedLevels.has(lvl.id);
    const btn = document.createElement('button');
    btn.className = `py-3 rounded-xl font-mono-tech font-bold text-sm border transition flex flex-col items-center justify-center gap-0.5 ${
      isCurrent
        ? 'bg-cyan-400/20 border-cyan-300 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
        : isDone
          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25'
          : 'bg-slate-800/80 border-white/10 text-slate-300 hover:bg-slate-700/80'
    }`;
    btn.innerHTML = `<span>${lvl.id}</span>${isDone ? '<span class="text-[9px]">OK</span>' : ''}`;
    btn.addEventListener('click', () => {
      sound.init();
      overlayLevels.classList.add('hidden');
      overlayStart.classList.add('hidden');
      overlayClear.classList.add('hidden');
      gameState = 'playing';
      loadLevel(idx, true);
    });
    levelsGrid.appendChild(btn);
  });
}

// -------------------------------------------------------------------------
// 5. EFECTOS VISUALES (Partículas, Ondas Expansivas, Screen Shake)
// -------------------------------------------------------------------------
function triggerShake(magnitude, duration) {
  camera.shakeMag = Math.max(camera.shakeMag, magnitude);
  camera.shakeTime = Math.max(camera.shakeTime, duration);
}

function spawnShockwave(x, y, color, maxRadius = 48, lineWidth = 4) {
  shockwaves.push({
    x,
    y,
    r: 6,
    maxRadius,
    color,
    lineWidth,
    alpha: 0.95
  });
}

function spawnParticles(x, y, count, color, speedMin = 60, speedMax = 240, life = 0.45, spread = Math.PI * 2, angleBase = 0) {
  for (let i = 0; i < count; i++) {
    const angle = angleBase + (Math.random() - 0.5) * spread;
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 2.2 + Math.random() * 3.8,
      color,
      life,
      maxLife: life,
      gravity: 380
    });
  }
}

function killPlayer() {
  if (player.dead) return;
  player.dead = true;
  deathRespawnTimer = 0.55;
  levelDeaths++;
  hudDeaths.textContent = levelDeaths;
  sound.die();
  triggerShake(10, 0.28);
  spawnParticles(player.x, player.y, 26, levelData.color, 90, 340, 0.55);
  spawnParticles(player.x, player.y, 14, '#f43f5e', 70, 260, 0.45);
  spawnShockwave(player.x, player.y, '#f43f5e', 75, 5);
}

function winLevel() {
  if (gameState === 'cleared') return;
  gameState = 'cleared';
  sound.win();
  completedLevels.add(levelData.id);
  saveProgress();
  spawnShockwave(levelData.goal.x, levelData.goal.y, '#fbbf24', 110, 6);
  spawnParticles(levelData.goal.x, levelData.goal.y, 35, '#fbbf24', 80, 320, 0.7);

  clearTitle.textContent = currentLevelIndex === LEVELS.length - 1 ? '¡JUEGO COMPLETADO!' : `¡NIVEL ${levelData.id} SUPERADO!`;
  clearTime.textContent = `${levelTimer.toFixed(1)}s`;
  clearDeaths.textContent = levelDeaths;
  btnNextLevel.textContent = currentLevelIndex === LEVELS.length - 1 ? 'Jugar de nuevo' : 'Siguiente →';

  setTimeout(() => {
    if (gameState === 'cleared') overlayClear.classList.remove('hidden');
  }, 280);
}

// -------------------------------------------------------------------------
// 6. ACTUALIZACIÓN DE FÍSICAS Y LÓGICA
// -------------------------------------------------------------------------
function updatePlatforms(dt) {
  for (const p of activePlatforms) {
    const prevX = p.x;
    const prevY = p.y;
    if (p.moving) {
      const offset = Math.sin(worldTime * p.moving.speed) * p.moving.range;
      if (p.moving.axis === 'x') p.x = p.baseX + offset;
      if (p.moving.axis === 'y') p.y = p.baseY + offset;
    }
    p.dx = p.x - prevX;
    p.dy = p.y - prevY;
  }
}

function circleRectOverlap(cx, cy, r, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

function updatePlayer(dt) {
  if (player.dead) {
    deathRespawnTimer -= dt;
    if (deathRespawnTimer <= 0) {
      respawnPlayer();
    }
    return;
  }

  const wasGrounded = player.grounded;

  // Acompañar a la plataforma móvil sobre la que estaba el jugador ANTES de resolver físicas
  if (wasGrounded && player.standingPlatform) {
    player.x += player.standingPlatform.dx;
    player.y += player.standingPlatform.dy;
  }

  // 1. Movimiento horizontal con aceleración y fricción suave
  const accel = player.grounded ? PHYSICS.moveAccel : PHYSICS.airAccel;
  if (keys.left) player.vx -= accel * dt;
  if (keys.right) player.vx += accel * dt;

  if (!keys.left && !keys.right) {
    const friction = player.grounded ? PHYSICS.groundFriction : PHYSICS.airFriction;
    player.vx *= Math.pow(friction, dt * 60);
    if (Math.abs(player.vx) < 8) player.vx = 0;
  }

  player.vx = Math.max(-PHYSICS.maxSpeed, Math.min(PHYSICS.maxSpeed, player.vx));

  // 2. Coyote time y buffer de salto
  if (player.grounded) {
    player.coyoteTimer = PHYSICS.coyoteTime;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  // Ejecutar salto si hay buffer y margen de coyote time
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = PHYSICS.jumpVel;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.slamming = false;

    player.scaleX = 0.72;
    player.scaleY = 1.32;
    sound.jump();
    spawnShockwave(player.x, player.y + player.r * 0.7, levelData.color, 46, 3.5);
    spawnParticles(player.x, player.y + player.r, 10, levelData.color, 40, 150, 0.3, Math.PI, -Math.PI / 2);
  }

  // 3. Caída rápida / Slam con flecha abajo
  if (keys.down && !player.grounded && !player.slamming) {
    player.slamming = true;
    player.vy = Math.max(player.vy, PHYSICS.slamVel);
    player.scaleX = 0.7;
    player.scaleY = 1.38;
    sound.slam();
  }

  // 4. Gravedad e integración Velocity-Verlet (altura de salto independiente del framerate)
  const prevVy = player.vy;
  player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);
  const avgVy = (prevVy + player.vy) * 0.5;

  // 5. Mover X y resolver colisiones horizontales
  player.x += player.vx * dt;
  if (player.x - player.r < 0) {
    player.x = player.r;
    player.vx = 0;
  }

  for (const p of activePlatforms) {
    if (circleRectOverlap(player.x, player.y, player.r, p.x, p.y, p.w, p.h)) {
      // Solo bloquear lateralmente si el centro de la bola está dentro de la altura del bloque
      // (evita expulsiones bruscas al acercarse a los bordes superiores)
      if (player.y > p.y && player.y < p.y + p.h) {
        if (player.vx > 0 && player.x < p.x + p.w * 0.5) {
          player.x = p.x - player.r;
          player.vx = 0;
        } else if (player.vx < 0 && player.x > p.x + p.w * 0.5) {
          player.x = p.x + p.w + player.r;
          player.vx = 0;
        }
      }
    }
  }

  // 6. Mover Y y resolver colisiones verticales
  const prevY = player.y;
  player.y += avgVy * dt;
  player.grounded = false;
  player.standingPlatform = null;

  for (const p of activePlatforms) {
    if (circleRectOverlap(player.x, player.y, player.r, p.x, p.y, p.w, p.h)) {
      const prevPlatTop = p.y - p.dy;
      if (player.vy >= 0 && prevY <= prevPlatTop + player.r * 0.65) {
        const impactSpeed = player.vy;
        const clampedX = Math.max(p.x, Math.min(player.x, p.x + p.w));
        const dx = player.x - clampedX;
        const surfaceOffset = Math.sqrt(Math.max(0, player.r * player.r - dx * dx));

        player.y = p.y - surfaceOffset;
        player.vy = 0;
        player.grounded = true;
        player.standingPlatform = p;

        if (!wasGrounded) {
          if (player.slamming || impactSpeed > 650) {
            player.scaleX = 1.42;
            player.scaleY = 0.62;
            triggerShake(player.slamming ? 7 : 3, 0.16);
            spawnShockwave(player.x, p.y, levelData.color, player.slamming ? 64 : 36, 3);
            spawnParticles(player.x, p.y, player.slamming ? 14 : 6, levelData.color, 50, 190, 0.35, Math.PI, -Math.PI / 2);
            sound.land(1);
          } else if (impactSpeed > 180) {
            player.scaleX = 1.24;
            player.scaleY = 0.78;
            sound.land(impactSpeed / 700);
          }
          player.slamming = false;
        }
      } else if (player.vy < 0 && prevY >= p.y + p.h - p.dy - player.r * 0.65) {
        player.y = p.y + p.h + player.r;
        player.vy = 0;
      }
    }
  }

  // 7. Rotación visual de la bola según velocidad horizontal
  player.rotation += (player.vx / player.r) * dt;

  // 8. Recuperar suavemente el squash & stretch hacia (1, 1)
  const stretchBonus = Math.min(0.18, Math.abs(player.vx) / PHYSICS.maxSpeed * 0.14);
  const targetScaleX = player.grounded ? 1 + stretchBonus : 1 - Math.min(0.14, Math.abs(player.vy) / 1400);
  const targetScaleY = player.grounded ? 1 - stretchBonus * 0.7 : 1 + Math.min(0.18, Math.abs(player.vy) / 1200);
  player.scaleX += (targetScaleX - player.scaleX) * Math.min(1, dt * 14);
  player.scaleY += (targetScaleY - player.scaleY) * Math.min(1, dt * 14);

  // 9. Estela de deslizamiento (trail)
  player.trail.push({
    x: player.x,
    y: player.y,
    r: player.r,
    alpha: 0.55
  });
  if (player.trail.length > 18) player.trail.shift();

  // 10. Chispas al deslizarse rápido por el suelo
  if (player.grounded && Math.abs(player.vx) > 130) {
    player.sparkTimer -= dt;
    if (player.sparkTimer <= 0) {
      player.sparkTimer = 0.045;
      const dir = player.vx > 0 ? Math.PI : 0;
      spawnParticles(
        player.x - Math.sign(player.vx) * 6,
        player.y + player.r - 2,
        1,
        levelData.color,
        40,
        120,
        0.25,
        0.7,
        dir - (player.vx > 0 ? -0.35 : 0.35)
      );
    }
  }

  // 11. Colisión con trampolines (bounce pads) con altura consistente
  for (const pad of levelData.pads) {
    if (circleRectOverlap(player.x, player.y, player.r, pad.x, pad.y - 4, pad.w, pad.h + 4)) {
      player.y = Math.min(player.y, pad.y - player.r);
      player.vy = pad.power;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.slamming = false;
      player.scaleX = 0.68;
      player.scaleY = 1.42;
      sound.bounce();
      triggerShake(4, 0.12);
      spawnShockwave(pad.x + pad.w / 2, pad.y, '#4ade80', 62, 4);
      spawnParticles(pad.x + pad.w / 2, pad.y, 14, '#4ade80', 80, 260, 0.4, Math.PI, -Math.PI / 2);
    }
  }

  // 12. Colisión con pinchos (hitbox ligeramente más justa que el dibujo)
  for (const s of levelData.spikes) {
    if (circleRectOverlap(player.x, player.y, player.r - 4, s.x + 5, s.y + 6, s.w - 10, s.h - 6)) {
      killPlayer();
      return;
    }
  }

  // 13. Caída al vacío
  if (player.y - player.r > levelData.deathY) {
    killPlayer();
    return;
  }

  // 14. Llegada al portal dorado (meta)
  const g = levelData.goal;
  const distGoal = Math.hypot(player.x - g.x, player.y - g.y);
  if (distGoal < player.r + g.r) {
    winLevel();
  }
}

function updateEffects(dt) {
  for (let i = player.trail.length - 1; i >= 0; i--) {
    player.trail[i].alpha -= dt * 2.2;
    if (player.trail[i].alpha <= 0) player.trail.splice(i, 1);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.gravity * dt;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.r += (sw.maxRadius - sw.r) * Math.min(1, dt * 11) + 40 * dt;
    sw.alpha -= dt * 2.8;
    if (sw.alpha <= 0 || sw.r >= sw.maxRadius) shockwaves.splice(i, 1);
  }

  const lookAhead = player.vx * 0.25;
  const targetCamX = Math.max(0, player.x + lookAhead - viewW * 0.34);
  const targetCamY = Math.max(-160, Math.min(200, player.y - viewH * 0.6));
  camera.x += (targetCamX - camera.x) * Math.min(1, dt * 6.5);
  camera.y += (targetCamY - camera.y) * Math.min(1, dt * 5);

  if (camera.shakeTime > 0) {
    camera.shakeTime = Math.max(0, camera.shakeTime - dt);
  }
}

// -------------------------------------------------------------------------
// 7. RENDERIZADO (Canvas 2D con estilo neón minimalista)
// -------------------------------------------------------------------------
function drawBackground() {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  bgGrad.addColorStop(0, '#060812');
  bgGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.fillStyle = '#e2e8f0';
  for (const st of stars) {
    const sx = ((st.x - camera.x * st.speed) % viewW + viewW) % viewW;
    const sy = ((st.y - camera.y * st.speed * 0.5) % viewH + viewH) % viewH;
    ctx.globalAlpha = st.alpha;
    ctx.beginPath();
    ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const gridSize = 64;
  const offsetX = -(camera.x * 0.4) % gridSize;
  const offsetY = -(camera.y * 0.4) % gridSize;

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = offsetX; x < viewW; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, viewH);
  }
  for (let y = offsetY; y < viewH; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(viewW, y);
  }
  ctx.stroke();
}

function drawRoundRect(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPlatforms() {
  const accent = levelData.color;
  for (const p of activePlatforms) {
    ctx.save();
    ctx.fillStyle = '#0f172a';
    drawRoundRect(p.x, p.y, p.w, p.h, 8);
    ctx.fill();

    ctx.strokeStyle = p.moving ? '#a855f7' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.shadowColor = p.moving ? '#a855f7' : accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = p.moving ? '#c084fc' : accent;
    drawRoundRect(p.x + 2, p.y, p.w - 4, 4.5, 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSpikes() {
  for (const s of levelData.spikes) {
    const count = Math.max(1, Math.round(s.w / 28));
    const spikeW = s.w / count;

    ctx.save();
    ctx.fillStyle = '#f43f5e';
    ctx.shadowColor = '#f43f5e';
    ctx.shadowBlur = 12;

    for (let i = 0; i < count; i++) {
      const sx = s.x + i * spikeW;
      ctx.beginPath();
      ctx.moveTo(sx + 2, s.y + s.h);
      ctx.lineTo(sx + spikeW / 2, s.y);
      ctx.lineTo(sx + spikeW - 2, s.y + s.h);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(sx + spikeW * 0.35, s.y + s.h);
      ctx.lineTo(sx + spikeW / 2, s.y + 7);
      ctx.lineTo(sx + spikeW * 0.65, s.y + s.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
    }
    ctx.restore();
  }
}

function drawPads() {
  for (const pad of levelData.pads) {
    const pulse = 0.8 + Math.sin(worldTime * 7) * 0.2;
    ctx.save();
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 16 * pulse;
    ctx.fillStyle = '#4ade80';
    drawRoundRect(pad.x, pad.y, pad.w, pad.h, 6);
    ctx.fill();

    const arrowY = pad.y - 10 - (worldTime * 18) % 14;
    ctx.globalAlpha = Math.max(0, 1 - ((pad.y - 10 - arrowY) / 14));
    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pad.x + pad.w / 2 - 8, arrowY + 6);
    ctx.lineTo(pad.x + pad.w / 2, arrowY);
    ctx.lineTo(pad.x + pad.w / 2 + 8, arrowY + 6);
    ctx.stroke();
    ctx.restore();
  }
}

function drawGoal() {
  const g = levelData.goal;
  ctx.save();
  ctx.translate(g.x, g.y);

  const pulse = 1 + Math.sin(worldTime * 4) * 0.1;
  ctx.shadowColor = '#fbbf24';
  ctx.shadowBlur = 28;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, g.r * pulse + 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(worldTime * 1.8);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, g.r - 2, i * (Math.PI * 2 / 3), i * (Math.PI * 2 / 3) + 1.1);
    ctx.stroke();
  }

  const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, g.r * 0.65);
  coreGrad.addColorStop(0, '#ffffff');
  coreGrad.addColorStop(0.5, '#fbbf24');
  coreGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, g.r * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTrailAndPlayer() {
  if (player.dead) return;
  const accent = levelData.color;

  for (let i = 0; i < player.trail.length; i++) {
    const t = player.trail[i];
    const ratio = i / player.trail.length;
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.alpha * ratio * 0.6);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r * (0.35 + ratio * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(player.x, player.y);
  const tilt = Math.max(-0.22, Math.min(0.22, player.vx / PHYSICS.maxSpeed * 0.18));
  ctx.rotate(tilt);
  ctx.scale(player.scaleX, player.scaleY);

  ctx.shadowColor = accent;
  ctx.shadowBlur = 24;

  const grad = ctx.createRadialGradient(-5, -6, 2, 0, 0, player.r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, accent);
  grad.addColorStop(1, '#0284c7');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, player.r, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(player.rotation);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, player.r * 0.52, 0, Math.PI * 1.15);
  ctx.stroke();

  ctx.restore();
}

function drawEffects() {
  for (const sw of shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.alpha);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = sw.lineWidth;
    ctx.shadowColor = sw.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.shadowColor = pt.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function render() {
  drawBackground();

  ctx.save();
  let sx = 0;
  let sy = 0;
  if (camera.shakeTime > 0) {
    sx = (Math.random() - 0.5) * camera.shakeMag * 2;
    sy = (Math.random() - 0.5) * camera.shakeMag * 2;
  }
  ctx.translate(-Math.round(camera.x + sx), -Math.round(camera.y + sy));

  drawPlatforms();
  drawPads();
  drawSpikes();
  drawGoal();
  drawTrailAndPlayer();
  drawEffects();

  ctx.restore();
}

// -------------------------------------------------------------------------
// 8. BUCLE PRINCIPAL (requestAnimationFrame)
// -------------------------------------------------------------------------
let lastTime = 0;

function gameLoop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min(0.035, (timestamp - lastTime) / 1000);
  lastTime = timestamp;

  worldTime += dt;
  updatePlatforms(dt);

  if (gameState === 'playing') {
    if (!player.dead) {
      levelTimer += dt;
      hudTime.textContent = `${levelTimer.toFixed(1)}s`;
    }
    updatePlayer(dt);

    const progress = Math.max(0, Math.min(100, ((player.x - levelData.spawn.x) / (levelData.goal.x - levelData.spawn.x)) * 100));
    progressBar.style.width = `${progress.toFixed(1)}%`;
  }

  updateEffects(dt);
  render();
  requestAnimationFrame(gameLoop);
}

// -------------------------------------------------------------------------
// 9. EVENTOS DE TECLADO, TÁCTIL E INTERFAZ
// -------------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
    e.preventDefault();
  }
  sound.init();

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
    if (!keys.up) {
      player.jumpBufferTimer = PHYSICS.jumpBuffer;
    }
    keys.up = true;
  }
  if (e.key === 'r' || e.key === 'R') {
    if (gameState === 'playing') respawnPlayer();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') keys.up = false;
});

function bindTouchButton(id, keyName, isJump = false) {
  const btn = document.getElementById(id);
  if (!btn) return;
  const press = (e) => {
    e.preventDefault();
    sound.init();
    btn.classList.add('active');
    if (isJump && !keys[keyName]) player.jumpBufferTimer = PHYSICS.jumpBuffer;
    keys[keyName] = true;
  };
  const release = (e) => {
    e.preventDefault();
    btn.classList.remove('active');
    keys[keyName] = false;
  };
  btn.addEventListener('touchstart', press, { passive: false });
  btn.addEventListener('touchend', release, { passive: false });
  btn.addEventListener('touchcancel', release, { passive: false });
  btn.addEventListener('mousedown', press);
  btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', release);
}

bindTouchButton('t-left', 'left');
bindTouchButton('t-right', 'right');
bindTouchButton('t-down', 'down');
bindTouchButton('t-up', 'up', true);

btnPlay.addEventListener('click', () => {
  sound.init();
  overlayStart.classList.add('hidden');
  gameState = 'playing';
  loadLevel(0, true);
});

btnLevels.addEventListener('click', () => {
  sound.init();
  renderLevelsGrid();
  overlayLevels.classList.toggle('hidden');
});

btnCloseLevels.addEventListener('click', () => {
  overlayLevels.classList.add('hidden');
});

btnRestart.addEventListener('click', () => {
  sound.init();
  overlayClear.classList.add('hidden');
  overlayStart.classList.add('hidden');
  gameState = 'playing';
  respawnPlayer();
});

btnSound.addEventListener('click', () => {
  sound.init();
  const muted = sound.toggleMute();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
});

btnReplayLevel.addEventListener('click', () => {
  sound.init();
  overlayClear.classList.add('hidden');
  gameState = 'playing';
  loadLevel(currentLevelIndex, true);
});

btnNextLevel.addEventListener('click', () => {
  sound.init();
  overlayClear.classList.add('hidden');
  gameState = 'playing';
  const nextIndex = (currentLevelIndex + 1) % LEVELS.length;
  loadLevel(nextIndex, true);
});

// Arranque inicial
window.addEventListener('load', () => {
  validateAllLevels();
  resizeCanvas();
  loadLevel(0, true);
  requestAnimationFrame(gameLoop);
});
