/**
 * =========================================================================
 * AURA ROLL — Definición de los 5 niveles (Data-Driven)
 * =========================================================================
 * Coordenadas en el espacio del mundo (Y crece hacia abajo).
 * El suelo base suele estar alrededor de y = 460.
 *
 * Tipos de objetos:
 * - platforms: { x, y, w, h, moving?: { axis: 'x'|'y', range, speed } }
 * - spikes:    { x, y, w, h, dir: 'up'|'down' }
 * - pads:      { x, y, w, h, power } (trampolines de impulso)
 *
 * Todos los saltos y alturas han sido ajustados al alcance real de PHYSICS
 * (salto normal máx. ~120px de altura, trampolines según su potencia).
 */
const LEVELS = [
  {
    id: 1,
    name: 'DESPEGUE',
    color: '#22d3ee',
    spawn: { x: 100, y: 400 },
    goal: { x: 2560, y: 290, r: 28 },
    deathY: 760,
    platforms: [
      // Inicio seguro
      { x: 0, y: 460, w: 460, h: 160 },
      // Primer salto sencillo
      { x: 540, y: 430, w: 280, h: 190 },
      // Plataforma elevada para probar el deslizamiento
      { x: 900, y: 380, w: 340, h: 240 },
      // Sección con trampolín de impulso
      { x: 1320, y: 460, w: 240, h: 160 },
      // Meseta alta tras trampolín (altura cómoda para el pad de -820)
      { x: 1610, y: 295, w: 320, h: 325 },
      // Plataforma móvil horizontal (muy suave para el nivel 1)
      { x: 2010, y: 330, w: 140, h: 24, moving: { axis: 'x', range: 95, speed: 1.4 } },
      // Plataforma fija de llegada al portal
      { x: 2370, y: 350, w: 320, h: 270 }
    ],
    spikes: [
      // Par de pinchos fáciles de ver para aprender a saltar
      { x: 645, y: 404, w: 56, h: 26, dir: 'up' },
      // Segundo obstáculo en la plataforma larga
      { x: 1020, y: 354, w: 56, h: 26, dir: 'up' },
      { x: 1135, y: 354, w: 28, h: 26, dir: 'up' },
      // Pinchos en la meseta alta
      { x: 1740, y: 269, w: 56, h: 26, dir: 'up' }
    ],
    pads: [
      // Trampolín verde brillante hacia la meseta alta
      { x: 1465, y: 446, w: 68, h: 14, power: -820 }
    ]
  },
  {
    id: 2,
    name: 'IMPULSO NEÓN',
    color: '#a78bfa',
    spawn: { x: 90, y: 400 },
    goal: { x: 2450, y: 230, r: 28 },
    deathY: 760,
    platforms: [
      { x: 0, y: 460, w: 360, h: 160 },
      { x: 450, y: 410, w: 200, h: 210 },
      { x: 740, y: 350, w: 260, h: 270 },
      { x: 1090, y: 470, w: 180, h: 150 },
      { x: 1360, y: 290, w: 160, h: 24, moving: { axis: 'y', range: 70, speed: 1.8 } },
      { x: 1620, y: 270, w: 300, h: 350 },
      { x: 2020, y: 410, w: 200, h: 210 },
      { x: 2300, y: 290, w: 280, h: 330 }
    ],
    spikes: [
      { x: 520, y: 384, w: 28, h: 26, dir: 'up' },
      { x: 820, y: 324, w: 84, h: 26, dir: 'up' },
      { x: 1710, y: 244, w: 56, h: 26, dir: 'up' },
      { x: 1825, y: 244, w: 28, h: 26, dir: 'up' }
    ],
    pads: [
      { x: 1145, y: 456, w: 72, h: 14, power: -780 },
      { x: 2100, y: 396, w: 72, h: 14, power: -740 }
    ]
  },
  {
    id: 3,
    name: 'RITMO BINARIO',
    color: '#34d399',
    spawn: { x: 90, y: 400 },
    goal: { x: 2620, y: 240, r: 28 },
    deathY: 760,
    platforms: [
      { x: 0, y: 460, w: 320, h: 160 },
      { x: 400, y: 420, w: 150, h: 200 },
      { x: 640, y: 380, w: 150, h: 240 },
      { x: 880, y: 340, w: 150, h: 280 },
      { x: 1140, y: 360, w: 140, h: 24, moving: { axis: 'x', range: 110, speed: 2.0 } },
      { x: 1490, y: 340, w: 320, h: 280 },
      { x: 1900, y: 450, w: 190, h: 170 },
      { x: 2190, y: 300, w: 140, h: 24, moving: { axis: 'y', range: 80, speed: 2.1 } },
      { x: 2460, y: 300, w: 280, h: 320 }
    ],
    spikes: [
      { x: 460, y: 394, w: 28, h: 26, dir: 'up' },
      { x: 700, y: 354, w: 28, h: 26, dir: 'up' },
      { x: 1580, y: 314, w: 56, h: 26, dir: 'up' },
      { x: 1700, y: 314, w: 56, h: 26, dir: 'up' }
    ],
    pads: [
      { x: 1960, y: 436, w: 72, h: 14, power: -780 }
    ]
  },
  {
    id: 4,
    name: 'GRAVEDAD CERO',
    color: '#fb923c',
    spawn: { x: 90, y: 400 },
    goal: { x: 2740, y: 200, r: 28 },
    deathY: 760,
    platforms: [
      { x: 0, y: 460, w: 320, h: 160 },
      { x: 420, y: 470, w: 170, h: 150 },
      { x: 700, y: 305, w: 210, h: 315 },
      { x: 1020, y: 330, w: 140, h: 24, moving: { axis: 'y', range: 90, speed: 2.2 } },
      { x: 1280, y: 260, w: 260, h: 360 },
      { x: 1650, y: 440, w: 190, h: 180 },
      { x: 1940, y: 280, w: 140, h: 24, moving: { axis: 'x', range: 120, speed: 2.3 } },
      { x: 2300, y: 420, w: 170, h: 200 },
      { x: 2580, y: 260, w: 280, h: 360 }
    ],
    spikes: [
      { x: 780, y: 279, w: 56, h: 26, dir: 'up' },
      { x: 1365, y: 234, w: 84, h: 26, dir: 'up' },
      { x: 1685, y: 414, w: 28, h: 26, dir: 'up' }
    ],
    pads: [
      { x: 470, y: 456, w: 72, h: 14, power: -820 },
      { x: 1750, y: 426, w: 68, h: 14, power: -780 },
      { x: 2350, y: 406, w: 72, h: 14, power: -800 }
    ]
  },
  {
    id: 5,
    name: 'NÚCLEO FINAL',
    color: '#f43f5e',
    spawn: { x: 90, y: 400 },
    goal: { x: 2920, y: 210, r: 30 },
    deathY: 760,
    platforms: [
      { x: 0, y: 460, w: 300, h: 160 },
      { x: 390, y: 390, w: 120, h: 24, moving: { axis: 'x', range: 70, speed: 2.2 } },
      { x: 690, y: 350, w: 240, h: 270 },
      { x: 1030, y: 460, w: 160, h: 160 },
      { x: 1300, y: 290, w: 240, h: 330 },
      { x: 1650, y: 300, w: 120, h: 24, moving: { axis: 'y', range: 100, speed: 2.5 } },
      { x: 1890, y: 270, w: 250, h: 350 },
      { x: 2250, y: 430, w: 170, h: 190 },
      { x: 2530, y: 290, w: 130, h: 24, moving: { axis: 'x', range: 85, speed: 2.4 } },
      { x: 2770, y: 270, w: 280, h: 350 }
    ],
    spikes: [
      { x: 750, y: 324, w: 56, h: 26, dir: 'up' },
      { x: 840, y: 324, w: 28, h: 26, dir: 'up' },
      { x: 1380, y: 264, w: 84, h: 26, dir: 'up' },
      { x: 1960, y: 244, w: 56, h: 26, dir: 'up' },
      { x: 2050, y: 244, w: 28, h: 26, dir: 'up' }
    ],
    pads: [
      { x: 1075, y: 446, w: 72, h: 14, power: -840 },
      { x: 2300, y: 416, w: 72, h: 14, power: -780 }
    ]
  }
];
