# Mando a distancia desde el móvil — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Controlar la presentación (avanzar, retroceder, votos, revelar) desde el móvil, emparejado por QR, usando ntfy.sh como canal.

**Architecture:** El ordenador (`index.html`) genera un canal secreto, muestra un QR hacia `/mando?c=<canal>` y escucha `https://ntfy.sh/<canal>/sse`. El móvil (`mando.html`) publica órdenes JSON con `fetch POST https://ntfy.sh/<canal>`. La lógica pura compartida (canal, parseo de órdenes, URL) vive en `js/mando-core.js`, cargable en navegador y en Node.

**Tech Stack:** HTML/CSS/JS sin build; `qrcode-generator` 2.0.4 (MIT) vendorizado; tests con `node:test` y Playwright (`playwright` como devDependency, navegador `channel:'msedge'`).

**Spec:** `docs/superpowers/specs/2026-12-16-mando-movil-design.md`

## Global Constraints

- Servicio: `https://ntfy.sh`, sin cuenta; 250 mensajes/día por IP que publica → el ordenador NUNCA publica.
- Canal: `rof-` + 16 caracteres de `[a-z0-9]` generados con `crypto.getRandomValues`; clave de `localStorage`: `rof-mando-canal`.
- Órdenes válidas (únicas): `{"c":"next"}`, `{"c":"prev"}`, `{"c":"vote","v":"A"|"B","d":1|-1}`, `{"c":"reveal"}`, `{"c":"hello"}`.
- URL del mando: `<origin>/mando?c=<canal>` (Vercel `cleanUrls` sirve `mando.html` en `/mando`; en local `file://` usar `mando.html?c=`).
- El QR se genera en local; el canal no se envía a ningún servicio salvo ntfy.sh.
- Teclado, ratón y botones existentes se comportan exactamente igual que antes.
- Textos de la interfaz en español; estilo visual con las variables CSS de `index.html` (`--deep`, `--lime`, `--gold`, `--red`, fuentes Space Grotesk / Space Mono / Bungee).

## Review Focus

- Mensaje de ntfy con texto que no es JSON o con orden desconocida (p. ej. alguien publica "hola") → se ignora sin error. *Test en Task 1.*
- Se corta la conexión SSE (wifi del colegio) → `EventSource` reconecta solo y el panel vuelve a "esperando" hasta el próximo `hello`/orden. *Comprobación manual en Task 4.*
- Recargar el ordenador a mitad de exposición → mismo canal desde `localStorage`, el móvil sigue funcionando sin reescanear. *Test en Task 3.*
- Abrir `/mando` sin `?c=` o con canal inválido → mensaje claro "Escanea el QR de la pantalla", sin botones activos. *Test en Task 2.*
- Votar o revelar desde el móvil estando en otra diapositiva → el ordenador salta a la diapositiva "Tarjeta" para que se vea. *Test en Task 3.*

---

### Task 1: Núcleo compartido `mando-core.js`

**Files:**
- Create: `js/mando-core.js`
- Create: `tests/mando-core.test.js`
- Modify: `package.json` (script `"test": "node --test tests/"`)

**Interfaces:**
- Produces (en `window.MandoCore` y `module.exports`):
  - `newChannel(): string` → `/^rof-[a-z0-9]{16}$/`
  - `isChannel(s: unknown): boolean`
  - `parseCommand(text: string): Command|null` — devuelve objeto normalizado o `null` si no es una orden válida.
  - `remoteUrl(pageHref: string, channel: string): string` — `https://x.vercel.app/` → `https://x.vercel.app/mando?c=…`; `file:///…/index.html` → `file:///…/mando.html?c=…`.
  - `NTFY = 'https://ntfy.sh'`

- [ ] **Step 1: Tests** — `newChannel` cumple el patrón y dos llamadas difieren; `isChannel('rof-abc')===false`; `parseCommand('{"c":"next"}')` → `{c:'next'}`; `parseCommand('{"c":"vote","v":"B","d":-1}')` → `{c:'vote',v:'B',d:-1}`; devuelven `null`: `'hola'`, `'{"c":"vote","v":"C","d":1}'`, `'{"c":"vote","v":"A","d":5}'`, `'{"c":"borrar"}'`, `'null'`; `remoteUrl` en los dos casos anteriores.
- [ ] **Step 2:** `npm test` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar. Script clásico envuelto en IIFE que asigna a `window.MandoCore` si existe `window` y a `module.exports` si existe `module`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `Mando: núcleo compartido con tests`.

### Task 2: Página del mando `mando.html`

**Files:**
- Create: `mando.html`
- Create: `tests/e2e.mjs` (Playwright; añadir `playwright` a devDependencies y script `"test:e2e": "node tests/e2e.mjs"`)

**Interfaces:**
- Consumes: `MandoCore.isChannel`, `MandoCore.NTFY` (Task 1).
- Produces: página que publica `JSON.stringify(cmd)` con `fetch(NTFY+'/'+canal,{method:'POST',body})`.

- [ ] **Step 1: Test e2e (parte mando)** — con Playwright (`chromium.launch({channel:'msedge'})`, viewport 390×844) interceptar `https://ntfy.sh/**` con `page.route` y registrar cuerpos. Casos: al cargar `mando.html?c=<canal válido>` se envía `{"c":"hello"}`; pulsar Siguiente → `{"c":"next"}`; Anterior → `{"c":"prev"}`; `+` de B → `{"c":"vote","v":"B","d":1}` y el recuento local de B muestra `1`; `−` de B dos veces → recuento `0` (no baja de 0); Revelar: primera pulsación no envía nada y cambia el texto a "¿Seguro? Pulsa otra vez", segunda envía `{"c":"reveal"}`; sin `?c=` → texto "Escanea el QR de la pantalla" y botones `disabled`; si la ruta responde 429 → aparece aviso de error visible.
- [ ] **Step 2:** `npm run test:e2e` → FAIL.
- [ ] **Step 3:** Implementar la maqueta aprobada: cabecera "Mando · ● estado", botones ◀ Anterior / Siguiente ▶ grandes (mínimo 96px de alto), bloque VOTACIÓN con CrocoViva (A) / SkyForge (B) y `[−] n [+]`, botón "Revelar el falso" en rojo con doble pulsación (se desarma a los 4 s). `navigator.vibrate?.(15)` al pulsar. Estado "● conectado" tras un POST correcto, "● error al enviar" en rojo si falla. `touch-action:manipulation` para evitar zoom por doble toque.
- [ ] **Step 4:** `npm run test:e2e` → PASS.
- [ ] **Step 5:** Commit `Mando: página del móvil`.

### Task 3: Ordenador — panel QR y recepción de órdenes

**Files:**
- Create: `js/qrcode.js` (copia de `qrcode-generator@2.0.4/qrcode.js`, cabecera de licencia MIT intacta)
- Modify: `index.html` — `nav.top` (línea ~95, botón antes de `#stepLabel`), CSS del panel, script final (bloque `/* votos y revelación */`, líneas ~470-480, y `keydown`, líneas ~448-450)
- Modify: `tests/e2e.mjs`

**Interfaces:**
- Consumes: `MandoCore.newChannel/isChannel/parseCommand/remoteUrl/NTFY`, `qrcode(0,'M')` de `js/qrcode.js`.
- Produces (dentro del bloque de script existente):
  - `step(d: 1|-1): void` — misma lógica que hoy hace `keydown` (con la regla de scroll solo al cambiar de sección); `keydown` pasa a usarla.
  - `vote(L:'A'|'B', d:1|-1): void` — la lógica del click actual; los botones pasan a usarla.
  - `doReveal(): void` — revela sin el paso de confirmación; el botón del ordenador mantiene su doble pulsación y luego llama a `doReveal()`.
  - `applyCommand(cmd): void` — `next`→`step(1)`, `prev`→`step(-1)`, `vote`→ ir a `tarjeta` si no está y `vote()`, `reveal`→ ir a `tarjeta` y `doReveal()`, `hello`→ estado conectado.

- [ ] **Step 1: Test e2e (parte ordenador)** — abrir `index.html` a 1280×800 interceptando `https://ntfy.sh/*/sse` con una respuesta SSE simulada que entrega mensajes en el formato real de ntfy (`data: {"event":"message","message":"<json>"}`). Casos: `M` abre el panel con un `<svg>`/`<img>` de QR y un enlace que contiene `/mando.html?c=rof-`; tras recargar el canal del enlace es el mismo; mensaje `hello` → panel muestra "Mando conectado"; `next` → `#stepLabel` = `02 / 14`; `prev` → `01 / 14`; `vote B +1` ×2 → `#vB` = `2` y `#stepLabel` = `14 / 14`; `reveal` → `#revealBox` tiene clase `on`; mensaje `hola` → nada cambia y no hay error en consola; flechas del teclado siguen moviendo `#stepLabel` igual que antes.
- [ ] **Step 2:** `npm run test:e2e` → FAIL.
- [ ] **Step 3:** Implementar: botón "Mando" en `nav.top` (visible también en móvil), panel modal (cerrar con Esc / clic fuera / botón) con QR grande, enlace en texto, botón "Nuevo código", estado "Esperando al móvil…" / "Mando conectado". Canal desde `localStorage['rof-mando-canal']` o nuevo; abrir el `EventSource` al cargar si ya hay canal o al abrir el panel la primera vez. En `onerror` el estado vuelve a "esperando" (EventSource reconecta solo). `<script src="js/qrcode.js">` y `<script src="js/mando-core.js">` antes del script principal.
- [ ] **Step 4:** `npm run test:e2e` y `npm test` → PASS.
- [ ] **Step 5:** Commit `Mando: panel QR y control remoto en el ordenador`.

### Task 4: Prueba real con ntfy.sh y despliegue

**Files:** ninguno nuevo (ajustes si la prueba falla).

- [ ] **Step 1:** Servir en local (`npx serve . -l 3000`), abrir el ordenador en Playwright, leer el canal del enlace, abrir `/mando?c=…` en otra página **sin** interceptar ntfy, pulsar Siguiente y votar; comprobar en la primera página `#stepLabel` = `02 / 14` y `#vA` actualizado (≤ 3 s).
- [ ] **Step 2:** Capturas a 1280×800 (panel abierto) y 390×844 (`mando.html`) y revisarlas.
- [ ] **Step 3:** Actualizar el pie de `index.html` y el README con una línea: "Botón Mando: controla la presentación desde el móvil".
- [ ] **Step 4:** Commit, `git push` (Vercel despliega solo) y comprobar que `https://real-o-fake-jacob-vito.vercel.app/mando` responde 200.
