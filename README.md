# La Espárrago Rock Radio — webapp

Reproductor web de **La Espárrago Rock Radio**, la emisora de rock en directo 24 horas.
Es la versión para navegador de la app Android ([repositorio](https://github.com/reychango/laesparragorock)),
con la misma paleta, los mismos textos de estado y las mismas reglas de metadatos y carátulas.

- Producción: <https://radio-webapp-eight.vercel.app>
- App Android (APK): <https://github.com/reychango/laesparragorock/releases/latest/download/app-ads-release.apk>
- Política de privacidad: <https://radio-webapp-eight.vercel.app/privacidad/>
- Apoyo al proyecto: <https://ko-fi.com/juanfra1973>

La web **no tiene anuncios, ni cuentas, ni registro, ni caducidad**.

## Funcionalidades

- **Directo** con motor de audio propio: Cloudflare Worker como fuente principal, proxy de
  Vercel como respaldo, reconexión con espera progresiva (2/4/8/15 s) y vigilancia del
  handshake y de los cortes. Al pausar se destruye el elemento `Audio`, de modo que reanudar
  nunca reproduce audio atrasado.
- **Metadatos** cada 5 s desde `/api/metadata`, con el troceo `artista - título` de la app
  Android (máximo dos partes y `Unknown Artist` cuando falta el separador).
- **Carátulas** desde `/api/cover`: Deezer primero, iTunes después, validando título y artista
  con la lógica de `TitleMatcher.kt` (cobertura de tokens ≥ 75 %, similitud Dice de artista
  ≥ 0,6). Si no hay coincidencia se muestra `public/logo.png`.
- **Historial** de las 5 últimas canciones, deduplicado por artista + título y persistido en
  `localStorage`.
- **Tema** oscuro por defecto y alternativa clara, persistida con la misma clave que Android
  (`is_dark_theme`) y aplicada sobre `<html>`.
- **Controles del sistema** vía `navigator.mediaSession` (título, artista, carátula y acciones
  play/pause/stop).
- **Compartir** la canción en curso y la app con Web Share API y caída a portapapeles.
- Volumen inicial 0,8, persistido y accesible por teclado.

## Stack

- React 19 + Vite 7 (JavaScript, sin TypeScript).
- CSS propio con variables (paleta exacta de `ui/theme/Color.kt`): `#1A202C`, `#2D3748`,
  `#E2E8F0`, `#B93F36` y `#E0D6C3`.
- `lucide-react` para los iconos.
- Funciones **Edge** de Vercel para los endpoints.
- Cloudflare Worker (`cloudflare-worker.js`) para el streaming HTTPS.

## Estructura

```
api/
  metadata.js        # /api/metadata  -> { hasSong, artist, title, raw }
  cover.js           # /api/cover     -> { coverUrl, source }
  radio-stream.js    # /api/radio-stream (respaldo del Worker)
public/
  logo.png           # carátula de reserva
  icon-192.png       # iconos PWA / favicon
  icon-512.png
  apple-touch-icon.png
  site.webmanifest
  privacidad/        # política de privacidad publicada en /privacidad/
src/
  RadioApp.jsx       # composición de la página
  config.js          # URLs, claves de almacenamiento y constantes
  hooks/
    useRadioEngine.js  # motor de audio, reconexión y volumen
    useNowPlaying.js   # sondeo de metadatos, carátulas e historial
  components/
    CardPlayer.jsx     # tarjeta del reproductor
    HistoryPanel.jsx   # historial de canciones
  lib/
    storage.js       # localStorage tolerante a fallos
    share.js         # Web Share API + portapapeles
  index.css
cloudflare-worker.js  # Worker desplegado aparte en Cloudflare
vercel.json
```

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run build    # genera dist/
npm run preview
```

`npm run dev` proxya las funciones de Vercel:

| Ruta                  | Destino en desarrollo                                              |
| --------------------- | ----------------------------------------------------------------- |
| `/api/radio-stream`   | servidor de la emisora (`listen2myradio.com:10718`)               |
| `/api/metadata`       | `stats?sid=1&json=1` del mismo servidor                           |
| `/api/cover`          | despliegue de producción (la función edge no corre en Vite)       |

No hay variables de entorno: la aplicación no usa secretos.

## Endpoints

### `GET /api/metadata`

Consulta `http://uk2freenew.listen2myradio.com:10718/stats?sid=1&json=1` (timeout 8 s) y
normaliza el campo `songtitle`:

```json
{ "hasSong": true, "artist": "Los Planetas", "title": "Un buen día", "raw": "Los Planetas - Un buen día" }
```

Sin separador `" - "`, el artista es `Unknown Artist`. Caché `s-maxage=5`; los errores se
devuelven como JSON con `no-store`.

### `GET /api/cover?artist=…&title=…`

Busca en Deezer y, si no hay resultado válido, en iTunes. Devuelve
`{ "coverUrl": "https://…", "source": "deezer" | "itunes" }` o `{ "coverUrl": null }`.
Caché larga para los aciertos (`s-maxage=86400`) y corta para los fallos.

### `GET /api/radio-stream`

Respaldo del directo: retransmite el stream con UA de VLC, CORS abierto y `no-store`. Se usa
solo si el Worker de Cloudflare no responde.

## Cloudflare Worker

El Worker `radioproxy.reychango.workers.dev` es la fuente principal del audio (HTTPS, sin el
límite de duración de las funciones de Vercel). Su código está en `cloudflare-worker.js` y se
despliega **a mano** en el panel de Cloudflare: cambiar el archivo del repositorio no actualiza
el Worker en producción.

## Despliegue

Vercel despliega automáticamente cada push a `main`. No hay pasos manuales ni variables de
entorno; basta con que `npm run build` termine sin errores.

## Enlaces

- App Android y APK: <https://github.com/reychango/laesparragorock>
- Ko-fi: <https://ko-fi.com/juanfra1973>
- Privacidad: <https://radio-webapp-eight.vercel.app/privacidad/>
- Amigos: [reychango.es](https://www.reychango.es) · [huetortajar.com](https://www.huetortajar.com)
