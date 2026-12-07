# AgroKallpa · Instrucciones para Cursor (MVP)

> **Rol de Cursor:** construir el MVP completo de AgroKallpa siguiendo este documento.
> **Fecha límite:** martes 8 de diciembre de 2026, 23:59 (hora Perú). Prioriza lo marcado como **[P0]**; **[P1]** solo si el P0 ya funciona de punta a punta.
> **Idioma de la app:** español llano, sin jerga meteorológica. Horas siempre en **hora Perú (UTC-5)**.

---

## 0. Antes de escribir código: diseño con Impeccable (obligatorio)

1. Instala el skill de diseño Impeccable en el proyecto:
   ```bash
   npx skills add pbakaus/impeccable
   ```
2. Ejecuta `/impeccable init` y usa como contexto este documento, la sección **9. Sistema visual** y el logo `public/brand/logo-agrokallpa.png`. Debe generar `PRODUCT.md` y `DESIGN.md`.
3. **Activa el navegador emergente de Impeccable (live mode)** para mostrarle los diseños al usuario: con el servidor de desarrollo corriendo (`npm run dev`), ejecuta `/impeccable live`. Cada pantalla o componente nuevo (selector, semáforos, gráfico, mapa, vista previa de Telegram) se le muestra al usuario en live mode **antes de darlo por terminado**, para que elija entre variantes o pida cambios.
4. Agrega `.impeccable/` al `.gitignore`.
5. Al cerrar cada fase, corre `/impeccable audit` o `/impeccable polish` sobre las pantallas tocadas.

---

## 0.1 Recursos externos (usa tus conectores)

| Recurso | Estado | Qué debe hacer Cursor |
|---|---|---|
| Modelo en Hugging Face | Repo privado **`Mat11py/agrokallpa-v8`** ya creado con su ficha. El equipo sube `v8_downscaling.pt` | Solo usarlo desde el pipeline con `hf_hub_download` |
| Bot de Telegram `@AgroKallpaBot` | Creado; el equipo tiene el token | Pedir que lo carguen en `.env.local` y en los secrets; nunca escribirlo en el código |
| Clave de Groq | El equipo la tiene | Igual que el token del bot |
| Supabase | Por crear | Con tu **conector de Supabase**: crear el proyecto `agrokallpa`, aplicar `supabase/schema.sql`, crear el bucket público `forecasts` y configurar RLS (sección 5) |
| GitHub | Por crear | Con tu **conector de GitHub**: crear el repositorio `agrokallpa` (privado hasta la entrega; se hace público el 8 de diciembre) y configurar los secrets de Actions (sección 10) |
| Vercel | Por crear | Con tu **conector de Vercel**: conectar el repo, cargar las variables de entorno y desplegar. Registrar el webhook del bot con la URL de producción |

Antes de crear o cambiar recursos externos, muestra al equipo qué vas a hacer y espera confirmación.

## 1. Qué es AgroKallpa

Aplicación web **ultraliviana y 2D** que convierte las predicciones horarias de nuestro modelo de IA a **~3 km** (temperatura a 2 m `T`, humedad relativa `RH`, viento a 10 m `U`, `V`) en **alertas agroclimáticas** para cultivos de Áncash (Cordillera Blanca y valles interandinos). El usuario consulta el riesgo de las próximas **24–72 h**, explora un **mapa interactivo** y se suscribe a **alertas por Telegram**.

**Por qué importa:** el GFS (~27 km) mezcla fondos de valle, laderas y nevados en una sola celda, con errores de varios grados que esconden heladas. Nuestro modelo (hackathon IA PUCP, score público 0.4956) baja esa información a 3 km.

**Usuarios:** productores, técnicos de campo, coordinadores de cooperativas y extensionistas. Conexión móvil limitada → todo debe cargar rápido en celular.

**Documento fuente:** `docs/PRD.md` (especificación de producto del equipo). Este archivo la ajusta: **Telegram reemplaza a WhatsApp**, se agrega un **mapa interactivo**, la redacción de mensajes usa **Groq**, y se incluyen **nubosidad y lluvia** de Open-Meteo.

---

## 2. Arquitectura (decisión cerrada)

**El modelo NO corre en la web.** Un proceso programado en Python corre el modelo completo y guarda resultados listos; la web y el bot solo leen.

```
GitHub Actions (cron cada 6 h)
  1. Descarga GFS de Open-Meteo (grilla 17×13 + extras por distrito)
  2. Descarga v8_downscaling.pt desde Hugging Face Hub (548 MB, con caché)
  3. Corre v8_inference.infer()  → campos 70×35×4 por hora (72 h)
  4. Calcula semáforos por distrito × cultivo (reglas en Python, única fuente de verdad)
  5. Guarda en Supabase: corrida, pronóstico por distrito, semáforos, grilla del mapa
  6. Envía alertas de Telegram (Groq redacta, plantilla de respaldo)

Next.js en Vercel  ──lee──▶  Supabase (tablas + Storage público con la grilla)
Bot de Telegram (webhook en Vercel, grammY) ──lee/escribe──▶ Supabase
```

| Pieza | Tecnología |
|---|---|
| Web | Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, desplegado en Vercel |
| Gráfico horario | Recharts |
| Mapa interactivo | MapLibre GL JS + capa canvas propia (heatmap) sobre un mapa base gratuito (OpenFreeMap o CARTO Positron) |
| Base de datos | Supabase (Postgres + Storage público) |
| Modelo + reglas + envío de alertas | Python 3.11 en GitHub Actions (torch CPU, numpy, pandas, requests, supabase-py) |
| Pesos del modelo | Hugging Face Hub (repo de modelo, descarga con `huggingface_hub`) |
| Bot | Telegram Bot API con **grammY** (webhook en una ruta de Vercel) |
| Redacción de mensajes | Groq, modelo `openai/gpt-oss-120b`, con plantilla fija de respaldo |

---

## 3. Estructura del repositorio

```
agrokallpa/
├─ app/                         # Next.js (App Router)
│  ├─ page.tsx                  # vista principal (4 pasos + mapa)
│  ├─ api/telegram/route.ts     # webhook del bot (grammY)
│  ├─ api/suggest-crop/route.ts # guarda sugerencias de "Otro cultivo"
│  └─ api/preview/route.ts      # vista previa del mensaje (Groq + respaldo)
├─ components/                  # selector, semáforos, gráfico, mapa, preview, confiabilidad
├─ lib/                         # supabase client, tipos, colores, escalas del mapa
├─ public/brand/logo-agrokallpa.png
├─ pipeline/                    # Python: corre en GitHub Actions
│  ├─ run_pipeline.py           # orquestador
│  ├─ gfs_fetch.py              # descarga GFS de Open-Meteo
│  ├─ v8_inference.py           # módulo de inferencia del modelo (ya existe, NO modificar la lógica)
│  ├─ rules.py                  # semáforos por cultivo (única fuente de verdad)
│  ├─ grid_export.py            # grilla compacta para el mapa
│  ├─ notify.py                 # alertas Telegram + Groq + plantilla
│  ├─ config/districts.json     # distritos con píxel y elevación
│  ├─ config/crops.json         # umbrales por cultivo (de docs/PRD.md)
│  ├─ static.npz                # copia del archivo oficial (DEM y coordenadas)
│  └─ requirements.txt
├─ supabase/schema.sql
├─ .github/workflows/forecast.yml
├─ docs/PRD.md
├─ PRODUCT.md / DESIGN.md       # generados por Impeccable
└─ README.md
```

Archivos que entrega el equipo (ya existen): `v8_inference.py`, `static.npz`, el logo y `docs/PRD.md`. El `v8_downscaling.pt` (548 MB) **no va al repo**: se sube a Hugging Face Hub.

---

## 4. Pipeline de datos y modelo [P0]

### 4.1 Descarga del GFS (`pipeline/gfs_fetch.py`)

- Si el reto entrega un helper oficial (`gfs_forecast.py`), **úsalo y respeta su formato**. Si no, implementa así:
- Endpoint de Open-Meteo GFS (`/v1/gfs`), **una sola llamada con varias coordenadas** separadas por comas: los 221 puntos de la grilla GFS de `static.npz` (`gfs_lats` × `gfs_lons`, 17 × 13, paso 0.25°).
- Parámetros obligatorios:
  - `hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m`
  - `wind_speed_unit=ms`
  - **`elevation=nan`**: desactiva la corrección por altura de Open-Meteo y usa la altura media de la celda, que es lo que el modelo vio al entrenar. Sin esto, las entradas no son consistentes con el entrenamiento.
  - **`cell_selection=nearest`**
  - `timezone=UTC`, `past_days=1`, `forecast_days=4` (el modelo necesita contexto de 6 horas hacia atrás y 2 hacia adelante).
- Conversión a las unidades del entrenamiento:
  - `T` en **Kelvin** = °C + 273.15; `RH` en %.
  - Viento en componentes (convención meteorológica, la dirección indica **de dónde viene**): `U = -ws · sin(dir)`, `V = -ws · cos(dir)`, con `dir` en radianes.
  - Arreglo `X` con forma `(N, 17, 13, 4)`, orden `[RH, T, U, V]`, **fila 0 = norte** (igual que `gfs_lats`, que va de -7.25 a -11.25).
  - `times` como strings `YYYYMMDDHH` en UTC.
- **Extras por distrito** (segunda llamada, solo los 8 puntos de los distritos): `cloud_cover`, `precipitation_probability` y `precipitation`. Si `precipitation_probability` llega vacío para GFS, usa `precipitation` (mm).
- Reintentos: 3 con espera exponencial. Si falla todo, **no borres la última corrida buena** (ver 4.5).

### 4.2 Inferencia (`pipeline/v8_inference.py`, ya existe)

```python
import torch
from huggingface_hub import hf_hub_download
import v8_inference as v8

path = hf_hub_download(repo_id=HF_REPO_ID, filename="v8_downscaling.pt", token=HF_TOKEN)
art = torch.load(path, map_location="cpu", weights_only=False)
pred = v8.infer(X, times, art, device="cpu")   # (N, 70, 35, 4), fila 0 = SUR, [RH, T(K), U, V]
```

- El módulo ya hace todo: ventanas temporales, 4 U-Nets × 5 semillas, ridge, mezcla y recorte. **No reimplementar ni cambiar la lógica.**
- Pasar `X` con todas las horas de contexto y **recortar después** a las horas a mostrar (de "ahora" a +72 h).
- Usa la caché de Actions (`actions/cache`) para la carpeta de Hugging Face y no descargar los 548 MB en cada corrida.
- Guarda también la **referencia 27 km** por distrito: el valor del GFS crudo interpolado bilinealmente al punto (para el dato "IA 3 km vs global 27 km").

### 4.3 Distritos (`pipeline/config/districts.json`)

Píxel más cercano calculado con `static.npz` (grilla WRF: lat -10.264 a -8.403, lon -78.033 a -77.104; fila 0 = sur). Coordenadas aproximadas: **verifícalas** (código + fuente oficial) antes de la demo.

| id | Distrito | lat | lon | fila | col | Elevación de la celda 3 km |
|---|---|---|---|---|---|---|
| caraz | Caraz | -9.048 | -77.810 | 45 | 8 | 2293 m |
| yungay | Yungay | -9.139 | -77.745 | 42 | 11 | 2952 m |
| carhuaz | Carhuaz | -9.282 | -77.645 | 36 | 14 | 2871 m |
| marcara | Marcará | -9.322 | -77.604 | 35 | 16 | 2882 m |
| huaraz | Huaraz | -9.527 | -77.528 | 27 | 18 | 3187 m |
| pamparomas | Pamparomás | -9.075 | -77.982 | 44 | 2 | 3290 m |
| pariacoto | Pariacoto | -9.558 | -77.889 | 26 | 5 | 1293 m |
| yautan | Yaután | -9.510 | -77.997 | 28 | 1 | 887 m |

- La elevación es el **promedio de la celda de 3 km**, no la del pueblo; en la UI debe decir "Elevación promedio de la zona (celda 3 km)".
- Agrega un test que falle si algún distrito queda fuera de la grilla.
- **Prohibido** agregar localidades fuera del dominio (Chimbote, Casma, Huarmey, Moro, Jimbe).

### 4.4 Semáforos (`pipeline/rules.py`, única fuente de verdad)

Implementa **exactamente** las reglas y tablas de `docs/PRD.md` (sección 3). Resumen:

- **Punto de rocío** (Magnus): `Td = b·γ/(a−γ)`, con `γ = ln(RH/100) + a·T/(b+T)`, `a = 17.62`, `b = 243.12` (T en °C).
- **Ajuste de dosel:** papa y flores → `T_dosel = T_2m − 1.8 °C` (mostrar ambos valores); palta → `T_2m` directo.
- **Viento cualitativo:** `v = √(U²+V²)`: **Calma** < 2 m/s, **Ventilado** > 4 m/s, **Moderado** en medio. Solo como etiqueta, nunca para recomendar fumigación.
- **Semáforo 1 (helada nocturna):** mínimas en la ventana 00:00–07:00 hora Perú de las noches dentro de las **próximas 48 h**. Umbrales por cultivo según el PRD. Etiqueta extra con nubosidad nocturna: si es menor a 30 %, "Cielo despejado: mayor probabilidad de helada radiativa".
- **Semáforo 2 (presión fitosanitaria):** racha máxima de horas continuas favorables en las **próximas 72 h**, con las condiciones y umbrales por patógeno del PRD. Bandera auxiliar si la probabilidad de lluvia es de 50 % o más en las próximas 24 h: "Posible lluvia en 24 h: considerar lavado en aplicaciones de contacto".
- Salida por distrito × cultivo: nivel (`verde`/`amarillo`/`rojo`), cifras clave (T mín 2 m, T dosel, referencia 27 km, corrección local, horas de racha, viento, nubosidad, lluvia) y el texto de la nota del PRD.
- Tests unitarios con casos límite de cada umbral.

### 4.5 Persistencia y respaldo

- Inserta una fila en `runs` con estado `running` → `ok` / `failed`. La web siempre muestra la **última corrida `ok`** y su hora: "Actualizado: dom 07:10 · GFS 06Z".
- Si una corrida falla, la anterior sigue visible. **Esto es crítico para la demo en vivo del 12 de diciembre.**

### 4.6 Grilla del mapa (`pipeline/grid_export.py`)

- Exporta a Supabase Storage (bucket público `forecasts`, archivo `latest/grid.json`, más una copia con el id de la corrida):
  - Metadatos: límites de la grilla, `wrf_lats`, `wrf_lons`, horas en UTC, escala y offset por variable.
  - Variables por hora (72 h, filas 0 = sur): `t_c`, `rh`, `wind_speed`, `u`, `v`, y un campo `tmin_night` (mínima nocturna de la próxima noche).
  - Cuantiza a enteros (int16 con escala/offset) y comprime: el archivo debe pesar **≤ 1.5 MB**.

### 4.7 Workflow (`.github/workflows/forecast.yml`)

- `schedule` cada 6 h, desfasado ~4 h respecto de las corridas del GFS (por ejemplo, `0 4,10,16,22 * * *` UTC), más `workflow_dispatch` para correrlo a mano.
- Secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `HF_REPO_ID`, `HF_TOKEN`, `TELEGRAM_BOT_TOKEN`, `GROQ_API_KEY`.
- Timeout de 30 min. Registra en el log el tiempo de cada etapa.

---

## 5. Base de datos (`supabase/schema.sql`) [P0]

```sql
create table runs (
  id uuid primary key default gen_random_uuid(),
  gfs_cycle_utc timestamptz, created_at timestamptz default now(),
  status text check (status in ('running','ok','failed')), model_version text default 'V8',
  grid_path text, error text
);
create table district_forecast (
  run_id uuid references runs(id) on delete cascade, district_id text, valid_utc timestamptz,
  t_c real, rh real, u real, v real, td_c real, t_ref27_c real,
  cloud_cover real, precip_prob real, precip_mm real,
  primary key (run_id, district_id, valid_utc)
);
create table semaforos (
  run_id uuid references runs(id) on delete cascade, district_id text, crop_id text,
  s1_level text, s2_level text, details jsonb,
  primary key (run_id, district_id, crop_id)
);
create table subscriptions (
  chat_id bigint, district_id text, crop_id text, active boolean default true,
  created_at timestamptz default now(), last_alert_at timestamptz, last_levels jsonb,
  primary key (chat_id, district_id, crop_id)
);
create table crop_suggestions (
  id bigserial primary key, crop text, district_id text, created_at timestamptz default now()
);
```

- RLS: lectura pública solo de `runs` (status `ok`), `district_forecast` y `semaforos`. `subscriptions` y `crop_suggestions` solo vía service role (rutas de servidor y pipeline).
- Guarda únicamente el `chat_id` de Telegram: **ningún número de teléfono ni nombre**.

---

## 6. Web: una sola vista, 4 pasos + mapa [P0, salvo indicación]

Responsiva (celular primero), liviana (JS inicial < 200 KB sin contar el mapa, que se carga en diferido), todo en 2D.

**Encabezado:** logo, frase corta ("Alertas agroclimáticas a 3 km para Áncash") y "Actualizado: …".

**Paso 1: lugar y cultivo**
- Selector de distrito (los 8 de la tabla) con su elevación de celda.
- Selector de cultivo: Papa comercial, Flores de corte, Palta Hass de altura.
- Enlace discreto "¿Otro cultivo?": abre un modal que guarda la sugerencia en `crop_suggestions`, sin prometer cálculo.
- La selección se refleja en la URL (`?d=huaraz&c=papa`) para poder compartir enlaces.

**Paso 2: dos semáforos**
- Tarjeta 1, helada nocturna (próximas 48 h): nivel, mínima esperada (2 m y dosel), hora de la mínima, viento nocturno (Calma/Moderado/Ventilado) y etiqueta de cielo despejado si aplica.
- Tarjeta 2, presión fitosanitaria (próximas 72 h): nivel, patógeno del cultivo, racha de horas favorables y bandera de lluvia si aplica.
- **Dato IA integrado** (secundario, dentro de la tarjeta 1): "Mínima IA (3 km): 1.2 °C · Ref. global (27 km): 7.5 °C (corrección local: −6.3 °C)".
- Al pie: enlaces a guías oficiales (SENAMHI / MIDAGRI / CIP) y la nota "Umbrales referenciales, calibrables por variedad local". **No inventes URLs**: deja marcadores `TODO_URL_SENAMHI`, etc., para que el equipo los complete.
- Bloque "¿Qué tan confiable es?" (plegable): el modelo reduce el error frente al pronóstico global. En validación, el error típico de temperatura es ~1.0 °C contra ~2.0 °C de la referencia climatológica, y el viento sigue siendo la variable más difícil (±1.6 m/s). Por eso no se recomiendan ventanas de fumigación.

**Paso 3: evolución horaria (72 h)**
- Gráfico de líneas con T (°C) y RH (%) por hora (hora Perú), con doble eje.
- **Sombreado** de las franjas que cruzan umbrales del cultivo elegido (madrugadas bajo el umbral de helada y horas favorables al patógeno).
- Línea punteada opcional con la referencia de 27 km para T.

**Paso 4: alertas por Telegram**
- Botón principal "Recibir alertas en Telegram" → enlace profundo `https://t.me/AgroKallpaBot?start=<district>_<crop>` (por ejemplo `huaraz_papa`; solo letras, números y `_`, máximo 64 caracteres).
- **Vista previa** con estilo de burbuja de Telegram del mensaje real que llegaría para esa combinación (generado por `api/preview`, Groq con plantilla de respaldo), con botón "Copiar mensaje".

**Mapa interactivo [P0]** (estilo Meteored, solo con nuestro modelo a 3 km)
- MapLibre GL con mapa base claro y gratuito, centrado en el dominio y con el contorno del área cubierta.
- Capa heatmap dibujada en canvas desde `grid.json`, con **suavizado bilineal** y transparencia ~65 %. Selector de variable: **Temperatura (°C)**, **Humedad (%)**, **Viento (m/s, con flechas de dirección)** y **Mínima nocturna (°C)**.
- Escalas de color continuas y accesibles con leyenda (Temperatura: azul → amarillo → rojo; Humedad: marrón claro → azul; Viento: verde → violeta). El color del mapa nunca debe parecer un semáforo.
- Barra de tiempo con las 72 h (hora Perú), botón de reproducir y paso a paso.
- Al tocar un punto: popup con los 4 valores, la hora y la elevación de la celda.
- Marcadores de los 8 distritos; al tocar uno, se selecciona en el Paso 1.
- Rendimiento: la grilla se descarga una vez; cambiar de hora o de variable debe tardar < 100 ms en un celular medio.

---

## 7. Bot de Telegram (@AgroKallpaBot) [P0]

- Webhook en `app/api/telegram/route.ts` con grammY. Valida el header `X-Telegram-Bot-Api-Secret-Token`.
- **`/start <district>_<crop>`** (desde la web): crea o activa la suscripción y responde con el estado actual y lo que recibirá.
- **`/start` sin parámetro:** teclados en línea para elegir distrito y luego cultivo.
- **`/estado`:** semáforos actuales de sus suscripciones (de la última corrida `ok`).
- **`/cambiar`, `/pausar`, `/reanudar`, `/baja`.** `/baja` desactiva y confirma.
- Un mismo usuario puede tener varias combinaciones (máximo 3).
- **Envío de alertas** (`pipeline/notify.py`, después de cada corrida):
  - **Resumen diario** una vez al día, en la corrida más cercana a las 18:00 hora Perú, con el panorama de la noche y las próximas 72 h.
  - **Aviso inmediato** si algún semáforo **sube** de nivel respecto de `last_levels` (por ejemplo, de amarillo a rojo). No repetir el mismo aviso en 12 h.
  - Respetar los límites de Telegram (~25 mensajes por segundo); reintentar ante errores 429.

---

## 8. Redacción con Groq [P0]

- Modelo: `openai/gpt-oss-120b` en Groq (API compatible con OpenAI). La clave va en `GROQ_API_KEY` (secret de Actions y variable de Vercel).
- **Entrada:** solo el JSON determinista ya calculado por `rules.py` para la combinación del usuario (distrito, cultivo, niveles, cifras, etiquetas y notas). Nunca datos crudos del modelo.
- **Prompt de sistema** (resumen): "Redacta en español llano una alerta de máximo 6 líneas para un productor. Usa SOLO las cifras del JSON, sin redondear distinto ni agregar números. No recomiendes productos, dosis ni fumigación. Empieza con el emoji del nivel más alto (🟢/🟡/🔴). Incluye la mínima esperada, la hora, la racha de humedad y, si existen, las etiquetas de cielo despejado y lluvia. Cierra con: 'Umbrales referenciales. Más info: agrokallpa.vercel.app'."
- **Validación obligatoria antes de enviar:** extrae todos los números del texto y verifica que cada uno exista en el JSON (tolerancia 0.05). Valida también largo (≤ 700 caracteres) y emoji inicial correcto. Si falla la validación, Groq da error o tarda más de 8 s, usa la **plantilla fija**.
- Plantilla fija de respaldo (ejemplo):
  ```
  🔴 AgroKallpa · Huaraz · Papa comercial
  Helada: mínima esperada 0.8 °C a las 05:00 (dosel −1.0 °C). Viento: calma.
  Cielo despejado: mayor probabilidad de helada radiativa.
  Rancha: 6 h seguidas favorables (vigilancia).
  Umbrales referenciales. Más info: agrokallpa.vercel.app
  ```
- Registra en el log si se usó Groq o la plantilla.

---

## 9. Sistema visual (colores del logo)

Logo: `public/brand/logo-agrokallpa.png` (fondo transparente). Colores extraídos del logo:

| Token | Hex | Uso |
|---|---|---|
| `brand-green-900` | `#00540C` | Color principal: textos de marca, encabezados, botón primario |
| `brand-orange-500` | `#FC8400` | Acento: enlaces destacados, CTA de Telegram, detalles |
| `brand-blue-700` | `#0078CC` | Elementos informativos, gráfico (línea de RH) |
| `brand-sky-400` | `#00A8FC` | Detalles suaves, estados hover informativos |
| `brand-lime-500` | `#78C000` | Detalles positivos, ilustraciones |
| `brand-lime-300` | `#A8D800` | Fondos sutiles de acento |
| `snow` | `#FCFCFC` | Fondo base |

- **Los colores de semáforo son fijos y distintos de la marca:** verde `#1E8E3E`, ámbar `#F2B600`, rojo `#D93025`. Cada nivel va acompañado de texto e ícono, nunca solo color (accesibilidad).
- Contraste mínimo AA en todo el texto. El naranja de marca no se usa para texto pequeño sobre blanco.
- Estilo: limpio, cálido y rural-moderno; tarjetas con esquinas suaves, mucho aire, tipografía legible (por ejemplo, Inter o Nunito Sans), íconos simples. Nada de aspecto genérico de plantilla: Impeccable debe proponer variantes en live mode.

---

## 10. Variables de entorno

| Variable | Dónde |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Vercel |
| `SUPABASE_SERVICE_ROLE_KEY` | Vercel (solo servidor) y Actions |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Vercel y Actions (token) |
| `GROQ_API_KEY` | Vercel y Actions |
| `HF_REPO_ID` (= `Mat11py/agrokallpa-v8`), `HF_TOKEN` (token de lectura de Hugging Face) | Actions |

Crea `.env.example` con todas las variables y **nunca** subas valores reales.

---

## 11. Plan de trabajo por fases

| Fase | Contenido | Criterio de aceptación |
|---|---|---|
| 1 [P0] | Impeccable init; esqueleto Next.js; tokens de color; schema Supabase | Live mode abre y muestra el layout base con el logo |
| 2 [P0] | `gfs_fetch.py` + inferencia V8 + `rules.py` + guardado en Supabase; workflow manual | Una corrida `workflow_dispatch` termina `ok` y llena las tablas; tests de reglas pasan |
| 3 [P0] | Web: pasos 1–3 leyendo de Supabase | Cambiar distrito o cultivo actualiza semáforos y gráfico en < 300 ms |
| 4 [P0] | Mapa interactivo con grilla y barra de tiempo | 4 variables, reproducción de 72 h y popup funcionando en celular |
| 5 [P0] | Bot de Telegram + Groq + vista previa + alertas desde el pipeline | Flujo web → Telegram → `/estado` completo; mensaje validado o con plantilla |
| 6 [P1] | Cron activo, pulido con Impeccable, README, capturas para el video | Workflow programado corre solo; `/impeccable audit` sin problemas graves |

---

## 12. Guardrails (no hacer)

1. **No** recomendar ventanas de fumigación ni usar el viento para eso.
2. **No** incluir localidades fuera de la grilla del modelo.
3. **No** mapas 3D ni librerías pesadas de visualización.
4. **No** traducción automática al quechua (queda para la fase 2, con audios validados).
5. **No** recetar productos, dosis ni prácticas agronómicas cerradas.
6. **No** modificar la lógica de `v8_inference.py` ni reemplazar el modelo por otra fuente de pronóstico: la app debe usar **nuestro modelo** de punta a punta.
7. **No** inventar URLs, cifras de validación ni datos de distritos: usar los de este documento o dejar `TODO`.
8. **No** guardar números de teléfono ni datos personales.

---

## 13. README (entregable del repositorio público)

Incluir: qué es AgroKallpa y para quién; diagrama de la arquitectura; cómo se usa el modelo (enlace al notebook V8 de Kaggle y a los pesos en Hugging Face); cómo correr local (web y pipeline); variables de entorno; enlace a la app y al bot; limitaciones honestas (error del viento, umbrales referenciales, dependencia del GFS de Open-Meteo); y créditos (Hackathon IA PUCP 2026, datos AIRE-ANDINO).
