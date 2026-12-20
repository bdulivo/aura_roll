# Aura Roll — Documento de Idea y Diseño (GDD)

## 1. Resumen Ejecutivo
**Aura Roll** es un videojuego web 2D de plataformas y precisión, minimalista y de estética neón oscura, diseñado para ejecutarse **100% en el navegador (sin backend)**. El jugador controla una bolita de energía que debe deslizarse por plataformas, esquivar obstáculos y alcanzar el portal dorado en **5 niveles diseñados**.

* **Enfoque de desarrollo:** Pensado para ser rápido y limpio de programar con un agente de IA (Google Antigravity), evitando librerías pesadas y sin depender de imágenes ni audios externos.
* **Estado actual de diseño:** Foco principal en el **Nivel 1** y el motor base; los niveles 2 al 5 siguen una estructura escalable basada en datos.

---

## 2. Estética y Dirección Visual
* **Estilo:** Geométrico / Neón minimalista sobre fondo oscuro (`#07090f` – `#0f172a`).
* **Por qué esta estética:** Todo se renderiza por código en HTML5 `<canvas>` (círculos, rectángulos redondeados, gradientes radiales, sombras con `shadowBlur` y partículas). Esto elimina por completo la necesidad de *spritesheets* o archivos gráficos externos y asegura un contraste alto y moderno.
* **Código de colores funcional:**
  * **Cian / Color por nivel:** Jugador (bolita), plataformas principales y efectos de energía.
  * **Rojo / Rosa (`#f43f5e`):** Obstáculos peligrosos (pinchos).
  * **Verde neón (`#4ade80`):** Trampolines de impulso (*bounce pads*).
  * **Morado (`#a855f7`):** Plataformas móviles.
  * **Dorado (`#fbbf24`):** Portal / meta de cada nivel.

---

## 3. Controles y Mecánicas Principales
| Acción | Teclado | Descripción |
| :--- | :--- | :--- |
| **Deslizarse** | `←` / `→` (o `A` / `D`) | Movimiento lateral con aceleración y fricción suave para sensación fluida. |
| **Saltar** | `↑` / `Espacio` (o `W`) | Salto con *coyote time* (~110 ms) y *jump buffer* para que responda con precisión. |
| **Caída rápida (*Slam*)** | `↓` (o `S`) | Acelera la caída en picado para aterrizar con precisión o generar impacto. |
| **Reiniciar rápido** | `R` | Reinicia al instante el nivel actual sin pantallas de carga. |

*(También se incluyen botones táctiles automáticos para pantallas móviles).*

---

## 4. Efectos Visuales y "Game Feel" (*Juice*)
Los efectos de movimiento y salto son el sello distintivo del juego:

* **Al deslizarse a los costados (`←` `→`):**
  * **Estela de luz (*trail*):** Rastro de círculos degradados que siguen a la bolita y se desvanecen.
  * **Inclinación y estiramiento horizontal:** Deformación sutil en la dirección del movimiento.
  * **Rotación interna:** Una marca luminosa dentro de la esfera gira proporcionalmente a la velocidad.
  * **Chispas de rozamiento:** Partículas que saltan desde la base al moverse rápido sobre una plataforma.
* **Al saltar (`↑`):**
  * **Onda expansiva:** Un aro brillante que se expande y desvanece en el punto de despegue.
  * ***Squash & stretch*:** La bolita se estira verticalmente al despegar y se aplasta un instante al aterrizar.
  * ***Screen shake*:** Ligera vibración de cámara en aterrizajes fuertes, rebotes y colisiones.
* **Al chocar o caer al vacío:**
  * Explosión de partículas + onda de choque roja + reaparición automática en menos de un segundo.
* **Audio procedimental:** Sonidos sintéticos cortos (salto, rebote, caída, choque y victoria) generados con **Web Audio API**, sin archivos `.mp3`.

---

## 5. Estructura de Niveles (Data-Driven)
El juego consta de **5 niveles con principio y fin**. Para facilitar su creación y ajuste posterior, cada nivel se define como un objeto estructurado con coordenadas:

* `id` y `name`: Identificador y nombre del nivel.
* `color`: Color de acento visual del nivel.
* `spawn`: Coordenadas iniciales de la bolita.
* `goal`: Coordenadas y radio del portal de meta.
* `platforms`: Lista de plataformas estáticas o móviles (`moving: { axis, range, speed }`).
* `spikes`: Lista de pinchos y su posición.
* `pads`: Lista de trampolines de impulso y su potencia.

El progreso de niveles completados se guarda localmente en el navegador usando **`localStorage`**.

---

## 6. Arquitectura Técnica y Despliegue
* **Stack:** HTML5 + CSS (Tailwind opcional) + JavaScript/TypeScript puro con `<canvas>` y `requestAnimationFrame`.
* **Cero backend:** No requiere servidor ni base de datos. Puede abrirse directamente en local o desplegarse como archivo estático en cualquier hosting (GitHub Pages, Netlify, Vercel, etc.).
* **Estructura sugerida si se usa Vite/Node:**
  * `index.html` — Contenedor, HUD y modales.
  * `styles.css` — Tema oscuro, tipografías y botones.
  * `game.js` (o `main.ts`) — Bucle principal, físicas, renderizado y audio.
  * `levels.js` (o `levels.ts`) — Datos de los 5 niveles.
  * *Build final:* `npm run build` genera una carpeta `dist/` lista para ejecutarse directamente en el navegador.

---

## 7. Posibles Mejoras Futuras
* Diseñar mecánicas únicas para los niveles 2 al 5 (ej. plataformas que se desvanecen, muros rebotables o gravedad invertida).
* Añadir coleccionables opcionales (orbes de energía) por nivel.
* Guardar el **mejor tiempo** de cada nivel en `localStorage`.