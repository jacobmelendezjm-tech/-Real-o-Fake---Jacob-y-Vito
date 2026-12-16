# Mando a distancia desde el móvil — diseño

## Para qué
Jacob expone la web proyectada desde un ordenador y quiere manejarla desde su móvil, como un mando de TV, sin volver al teclado: avanzar, retroceder y llevar la votación final.

## Objetivos
- Avanzar / retroceder entre los 14 pasos (igual que las flechas del teclado).
- Votación: +/− para el Expediente A y el B, y "Revelar el falso".
- Emparejar escaneando un QR que se muestra en la pantalla grande.

## No objetivos
- Saltar a una diapositiva concreta.
- Que el móvil refleje en directo la diapositiva en la que está el ordenador (gastaría el doble de mensajes; ver límites).
- Cuentas, contraseñas o servidor propio.

## Anti-objetivos
- Que el mando pueda fallar en mitad de la clase sin dejar alternativa: el teclado y el ratón siguen funcionando siempre igual.
- Que un compañero pueda controlar la presentación adivinando el canal.

## Restricciones
- La web es un único `index.html` estático en Vercel, sin backend.
- ntfy.sh (comprobado 2026-12-16): admite CORS desde cualquier origen, entrega en directo por SSE, sin cuenta permite 250 mensajes/día por IP que publica. Una exposición ≈ 50 mensajes.

## Enfoques considerados
1. **ntfy.sh (elegido)** — canal público con nombre secreto; sin configuración, va por HTTPS normal (difícil de bloquear). Contra: servicio de terceros con límite diario.
2. PeerJS (WebRTC directo) — sin cuentas y más rápido, pero las redes de colegios suelen bloquear WebRTC.
3. Vercel + Upstash propio — sin límites de terceros, pero requiere activar la base de datos y es más complejo.

Jacob eligió el 1.

## Diseño
- **Ordenador (index.html):** un botón "Mando" en la cabecera (y la tecla `M`) abre un panel con el QR, el enlace en texto y un indicador "Mando conectado / esperando". Genera un canal aleatorio `rof-<16 caracteres>` que se guarda en `localStorage`, para que recargar la página no obligue a volver a escanear; un botón "Nuevo código" lo cambia. Se suscribe con `EventSource('https://ntfy.sh/<canal>/sse')` en cuanto existe el canal (también tras recargar), y reconecta solo si se corta.
- **Órdenes:** mensajes JSON `{"c":"next"|"prev"|"vote","v":"A"|"B","d":1|-1}` y `{"c":"reveal"}`. El ordenador las aplica con las mismas funciones que ya usan el teclado y los botones (`go`, votos, revelar). "Revelar" desde el móvil revela directamente (la confirmación se hace en el móvil). Mensajes que no se entienden se ignoran.
- **Móvil (mando.html?c=<canal>):** página propia con el mismo estilo de la web. Botones grandes ◀ Anterior / Siguiente ▶; sección de votación con +/− para CrocoViva (A) y SkyForge (B) y su recuento local; botón "Revelar el falso" con doble pulsación para confirmar. Vibración corta al pulsar, si el móvil lo admite. Si un envío falla, lo avisa en pantalla.
- **Al conectar** el móvil manda `{"c":"hello"}` para que el ordenador muestre "Mando conectado".
- **QR:** generado en local con una librería pequeña incluida en el proyecto (no un servicio externo, para no filtrar el canal).

## Decisiones mías (revisables)
- Página aparte `mando.html` en vez de un modo dentro de `index.html`: más ligera en el móvil y más fácil de mantener.
- El recuento de votos en el móvil es local (lo que tú has pulsado); el número que vale es el del ordenador.
- Sin eco ordenador → móvil, para no gastar mensajes.
