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
    repo.ts                   consultas; la única puerta al contenido valida la hora
    auth.ts                   sesión JWT en cookie httpOnly, límite de intentos
  app/
    page.tsx                  la página de ella
    api/days, api/media       API pública (solo lo ya abierto)
    api/admin/*               API del panel (cada ruta exige sesión)
    admin/login, admin/(panel)   el panel
  components/
    public/                   calendario, carta con sello, collage
    blocks/BlockView.tsx      cómo se pinta cada tipo de bloque
    admin/                    editor de días, subida de archivos, collage
  styles/                     tokens.css, base.css, app.css, admin.css
seed/photos/                  fotos de ejemplo del collage (Wikimedia Commons)
```

### Esquema de datos

- `days`: `date` (AAAA-MM-DD), `unlock_at` (instante UTC), `title`, `is_special`
- `blocks`: `day_id`, `position`, `type` (text, image, video, audio, link, quote, coupon), `title`, `body`, `url`, `caption`, `media_id`
- `media`: `filename` (UUID en disco), `mime`, `size`, `kind`
- `collage_photos`: `media_id`, `slot`, `offset_x`, `offset_y`, `rotation`, `scale`, `z_index`, `caption`, `credit`
