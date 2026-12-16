# ¿Real o fake? · Detectives del greenwashing

Web interactiva para la ACT 4 Greenwashing (MP0 1708 Sostenibilidad).
Autores: Jacob Abraham Meléndez Sierra y Vito.

Es una web estática: `index.html` (la presentación), `mando.html` (el mando del móvil) y `js/`.
No necesita instalar dependencias para verla. Las fuentes se cargan de Google Fonts, así que hace falta internet.

## Verla en local (VS Code)

1. Abre esta carpeta en VS Code (Archivo → Abrir carpeta).
2. Instala la extensión **Live Server** (de Ritwick Dey).
3. Clic derecho en `index.html` → **Open with Live Server**.

También puedes usar la terminal: `npm run dev` y abrir http://localhost:3000

## Desplegar en Vercel

Opción A, desde la terminal de VS Code:

    npm i -g vercel
    vercel          # primera vez: inicia sesión y acepta las opciones por defecto
    vercel --prod   # publica la versión final

Opción B, con GitHub:

1. Sube la carpeta a un repositorio de GitHub.
2. En vercel.com → Add New → Project → importa el repositorio.
3. Framework Preset: **Other**. No hace falta comando de build. Deploy.

## Cómo presentar

- Flechas ← → o barra espaciadora: avanzar o retroceder (14 pasos, igual que el guion).
- Portada: mueve el ratón o arrastra la línea; clic en el cocodrilo o en los cazas.
- Tarjeta del detective: botones + y − para contar votos y "Revelar el falso" (doble clic).
- Botón **Mando** (o tecla M): muestra un QR. Escanéalo con el móvil y podrás avanzar, retroceder,
  votar y revelar desde el móvil. Las órdenes viajan por [ntfy.sh](https://ntfy.sh) (gratis, sin cuenta,
  unos 250 mensajes al día por conexión; una exposición gasta unos 50). El teclado sigue funcionando igual.

## Tests

    npm install
    npm test            # lógica del mando
    npm run test:e2e    # pruebas en el navegador (usa Microsoft Edge)
