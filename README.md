# C+R, dos años

Una cuenta atrás privada desde el **14 de diciembre de 2026** hasta el **1 de enero de 2027 a las 00:00** (hora de España). Cada medianoche se abre una carta. Ella rompe el sello «C+R» y dentro encuentra lo que hayas preparado para ese día: textos, fotos, vídeos, canciones, enlaces o vales regalo.

- `/` es la página de ella: el calendario con las fotos alrededor. No tiene ningún enlace al panel.
- `/admin` es tu panel, protegido con usuario y contraseña.

## Cómo funciona el bloqueo

La hora la decide **siempre el servidor**, nunca el móvil.

- `GET /api/days` solo devuelve la fecha, la hora de apertura y si ya está abierto. Nunca el título ni el contenido.
- `GET /api/days/AAAA-MM-DD` responde `403` sin contenido mientras no sea la hora.
- Los archivos (fotos, vídeos, audios) no son públicos. Se guardan con un nombre aleatorio fuera de `public/` y se sirven por `/api/media/<id>`. Ese endpoint responde `404` si el archivo pertenece a un día que aún no se ha abierto. Las fotos del collage sí son públicas.
- La cuenta atrás de la pantalla se calcula con un desfase sacado de la hora del servidor. Adelantar el reloj del móvil no abre nada.
- Tú (con la sesión iniciada) lo ves todo, para la vista previa.

## La prueba del día (puzle)

Cualquier día puede tener, si tú lo activas, una prueba: un puzle con una foto vuestra que ella tiene que recomponer en el móvil en un tiempo límite antes de ver la carta. Por defecto ningún día la tiene, y los días sin prueba funcionan exactamente igual que antes.

**Qué ve ella.** Rompe el sello como siempre. En lugar de la carta aparece «Prueba del día: tienes X para completar el puzle» y un botón **Empezar**. Al pulsarlo ve la foto cortada en una cuadrícula y desordenada, con una cuenta atrás. Toca una pieza y luego otra para cambiarlas de sitio. Si la completa a tiempo, ve «¡Has completado el puzle!» y con **Siguiente** se abre la carta. Si se acaba el tiempo, le quedan los intentos que hayas configurado. Sin intentos, la carta se queda bloqueada aunque recargue o vuelva a entrar (tú puedes reiniciar los intentos desde el panel).

**Cómo se valida.** Igual que la hora, todo lo decide el servidor:

- Mientras la prueba no está superada, `GET /api/days/AAAA-MM-DD` responde `403` con `{ challenge: { gridSize, timeLimitSec, maxAttempts, attemptsLeft, attempt, lastFailed, serverNow } }` y ningún bloque.
- `POST /api/days/AAAA-MM-DD/challenge/start` crea el intento: el servidor guarda la hora de inicio y una baraja aleatoria (nunca resuelta). Si ya hay uno en curso devuelve ese mismo: recargar no rebaraja ni reinicia el tiempo. Si ella cierra la página, el tiempo sigue corriendo.
- `POST /api/days/AAAA-MM-DD/challenge/finish` recibe los intercambios `{ swaps: [[i, j], …] }`. El servidor los aplica sobre la baraja guardada y comprueba que queda resuelto y que `ahora − inicio ≤ tiempo límite + 5 s` (margen por la red). Si se supera, devuelve el día completo. El cliente nunca dice si ha ganado.
- Un intento en curso cuyo tiempo (más el margen) ya pasó cuenta como fallado en cuanto se consulta.
- `/api/media/<id>` no sirve los archivos de los bloques de un día con la prueba sin superar. La foto del puzle solo se sirve con un intento en curso o superado.
- La cuenta atrás se calcula con el desfase respecto a la hora del servidor: adelantar o atrasar el reloj del móvil no da más tiempo.
- Las peticiones `start` y `finish` desde otro sitio web (otro `Origin`) se rechazan.

**En el panel**, al final del editor de cada día está el apartado **Prueba**:

- la casilla «Pedir un puzle antes de abrir la carta» la activa o la quita (quitarla borra también sus intentos);
- la foto: súbela o elige una de las fotos que ya están en esa carta. Se recorta en cuadrado desde el centro. **Sin foto la prueba no se aplica** y la carta se abre directamente;
- la cuadrícula (3 × 3, 4 × 4 o 5 × 5), el tiempo en segundos (de 15 a 1800) y el número de intentos (de 1 a 10). Para una prueba nueva: 3 × 3, 120 segundos y 3 intentos;
- los intentos de ella con su estado y lo que tardó, y el botón **Reiniciar intentos**.

La **Vista previa** del día incluye el puzle. Se juega en tu navegador y no cuenta como intento suyo. «Ver solo la carta» se salta el puzle.

En la lista de días, los que tienen prueba muestran «Con puzle».

## Arrancar en local

Necesitas **Node 22.13 o posterior** (recomendado Node 24). La base de datos usa el SQLite que ya viene con Node, así que no hay nada nativo que compilar.

```bash
npm install
cp .env.example .env     # y rellena las variables (ver abajo)
npm run dev              # http://localhost:3000
```

La primera vez se crean solos `data/app.db`, los 19 días y seis fotos de ejemplo en el collage.

### Variables de entorno (`.env`)

| Variable | Qué es |
| --- | --- |
| `ADMIN_USER` | Usuario del panel |
| `ADMIN_PASSWORD` | Contraseña del panel. Que sea larga |
| `SESSION_SECRET` | Secreto de 32 caracteres o más para firmar la sesión. Genera uno con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `APP_TIMEZONE` | `Europe/Madrid` |
| `DATABASE_PATH` | Fichero SQLite. Por defecto `./data/app.db` |
| `UPLOAD_DIR` | Carpeta de archivos subidos. Por defecto `./uploads` |
| `MAX_UPLOAD_MB` | Límite por archivo. Por defecto 500 |
| `DEBUG_NOW` | Solo en desarrollo: simula otra hora del servidor, por ejemplo `2026-12-31T23:59:30+01:00`. En producción se ignora |

### Probar un desbloqueo sin esperar

En `.env` pon `DEBUG_NOW=2026-12-31T23:59:30+01:00`, reinicia `npm run dev` y abre `/`. Verás el 31 abierto y el 1 de enero con 30 segundos de cuenta atrás. Al llegar a cero, la página pregunta al servidor y la tarjeta se abre. Quita `DEBUG_NOW` al terminar.

El reloj simulado empieza en `DEBUG_NOW` al arrancar el servidor y avanza con normalidad, así que las cuentas atrás (también la del puzle) llegan a cero. Cada vez que reinicias `npm run dev` vuelve a empezar en `DEBUG_NOW`.

### Probar el puzle

1. Con `DEBUG_NOW` en un día ya abierto (por ejemplo `2026-12-20T12:00:00+01:00`), en el panel activa la prueba en uno de esos días, elige la foto y pon un tiempo corto (por ejemplo 20 segundos) y 1 o 2 intentos.
2. Abre `/` en otra ventana privada (sin tu sesión), rompe el sello y pulsa **Empezar**.
3. Prueba a resolverlo, a dejar que se acabe el tiempo y a recargar a mitad: el puzle sigue donde estaba y el tiempo no se reinicia.
4. Con **Reiniciar intentos**, en el panel, vuelves a empezar.

## Usar el panel

1. Entra en `/admin/login`.
2. **Días**: la lista de los 19 días. Si un día ya abierto está vacío, aparece un aviso arriba. En cada día puedes:
   - cambiar la hora de apertura (en hora de España) y el título de la carta;
   - añadir bloques: texto o carta (con Markdown), foto, vídeo (archivo, YouTube o Vimeo), audio (archivo o Spotify), enlace, cita y vale regalo;
   - reordenarlos con las flechas y eliminarlos. Todo se guarda solo mientras escribes;
   - pulsar **Vista previa** para ver la animación del sello y la carta tal como la verá ella.
3. **Collage**: sube vuestras fotos (varias a la vez), elimina las de ejemplo y ajusta de cada una la posición, el giro (de −15° a 15°), el tamaño, el desplazamiento, la capa y el pie de foto. A la izquierda tienes una vista previa en vivo en tamaño ordenador y móvil.

Formatos admitidos: JPG, PNG, WEBP, GIF y AVIF para fotos; MP4, WEBM y MOV para vídeo; MP3, M4A, AAC, WAV y OGG para audio. Las fotos HEIC del iPhone no se ven en todos los navegadores: expórtalas como JPG (en el iPhone: Ajustes, Cámara, Formatos, «Más compatible»).

## Desplegar en Railway

Railway sirve bien aquí porque permite un **volumen persistente**, donde viven la base de datos y los archivos. Vercel o Netlify no sirven, porque no guardan archivos subidos.

1. **Sube el proyecto a GitHub** (repositorio privado). `.gitignore` ya excluye `.env`, `data/` y `uploads/`.
2. En Railway: **New Project**, luego **Deploy from GitHub repo** y elige el repositorio.
3. En el servicio, **Settings**, luego **Volumes**, luego **Add Volume**, con *mount path* `/data`.
4. En **Variables** añade:
   ```
   ADMIN_USER=…
   ADMIN_PASSWORD=…
   SESSION_SECRET=…            (uno nuevo, distinto del de tu ordenador)
   APP_TIMEZONE=Europe/Madrid
   DATABASE_PATH=/data/app.db
   UPLOAD_DIR=/data/uploads
   MAX_UPLOAD_MB=500
   ```
   Railway pone `PORT` solo y `next start` lo usa. La versión de Node la toma de `.nvmrc` (24).
5. Comprueba en **Settings** que el *build command* sea `npm run build` y el *start command* `npm start` (lo detecta solo).
6. En **Settings**, luego **Networking**, pulsa **Generate Domain**. Si quieres un dominio propio, añádelo ahí mismo.
7. Abre `https://tu-dominio/admin/login`, entra y prepara los días. A ella solo le mandas `https://tu-dominio/`.

**Importante:** sin el volumen, cada despliegue borraría la base de datos y las fotos. Antes de mandarle el enlace, haz un despliegue de prueba, sube algo y vuelve a desplegar para comprobar que sigue ahí.

### Copia de seguridad

Todo lo que importa está en el volumen: `app.db` y la carpeta `uploads/`. En local basta con copiar `data/` y `uploads/`. En Railway puedes usar las copias de seguridad del volumen (**Volumes**, luego **Backups**).

### Otro servidor (VPS)

```bash
npm ci
npm run build
DATABASE_PATH=/var/lib/cr/app.db UPLOAD_DIR=/var/lib/cr/uploads npm start
```

Ponlo detrás de un proxy con HTTPS (Caddy o Nginx). La cookie de sesión es `Secure` en producción. Si usas Nginx, sube `client_max_body_size` (por ejemplo a `600m`) para los vídeos.

## Estructura

```
src/
  proxy.ts                    protege /admin (primera barrera)
  lib/
    env.ts                    configuración y la hora del servidor
    time.ts                   zona horaria Europe/Madrid, los 19 días
    db.ts                     SQLite (node:sqlite): esquema y datos iniciales
    repo.ts                   consultas; la única puerta al contenido valida la hora y la prueba
    puzzle.ts                 lógica del puzle (barajar, aplicar intercambios, comprobar)
    auth.ts                   sesión JWT en cookie httpOnly, límite de intentos
  app/
    page.tsx                  la página de ella
    api/days, api/media       API pública (solo lo ya abierto)
    api/days/[date]/challenge start y finish de la prueba del día
    api/admin/*               API del panel (cada ruta exige sesión)
    admin/login, admin/(panel)   el panel
  components/
    public/                   calendario, carta con sello, puzzle (PuzzleChallenge), collage
    blocks/BlockView.tsx      cómo se pinta cada tipo de bloque
    admin/                    editor de días, prueba (ChallengeEditor), subida de archivos, collage
  styles/                     tokens.css, base.css, app.css, admin.css
seed/photos/                  fotos de ejemplo del collage (Wikimedia Commons)
```

### Esquema de datos

- `days`: `date` (AAAA-MM-DD), `unlock_at` (instante UTC), `title`, `is_special`
- `blocks`: `day_id`, `position`, `type` (text, image, video, audio, link, quote, coupon), `title`, `body`, `url`, `caption`, `media_id`
- `media`: `filename` (UUID en disco), `mime`, `size`, `kind`
- `collage_photos`: `media_id`, `slot`, `offset_x`, `offset_y`, `rotation`, `scale`, `z_index`, `caption`, `credit`
- `challenges`: `day_id` (único: una prueba por día), `type` (`puzzle`), `media_id` (la foto; sin ella la prueba no se aplica), `grid_size`, `time_limit_sec`, `max_attempts`
- `challenge_attempts`: `challenge_id`, `started_at` (hora del servidor), `shuffle` (JSON con la baraja inicial: `shuffle[casilla] = pieza`), `status` (`in_progress`, `passed`, `failed`), `finished_at`

Las tablas nuevas se crean solas al arrancar (`CREATE TABLE IF NOT EXISTS`), sin tocar los datos que ya hay.
