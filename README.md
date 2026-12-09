# AgroKallpa · El clima de tu chacra, noche a noche

**Hackathon IA PUCP 2026** · DSC PUCP × Grupo de Inteligencia Artificial PUCP (IA-PUCP)

AgroKallpa convierte el pronóstico global del clima (GFS, ~27 km) en un pronóstico a **3 km** para el Callejón de Huaylas y Conchucos (Áncash), y lo traduce en un **semáforo de riesgo por cultivo** (helada y hongos) que llega al agricultor por la web y por **Telegram**.

| | |
|---|---|
| 🌐 **Aplicativo** | https://agrokallpa.vercel.app |
| 🤖 **Bot de Telegram** | https://t.me/AgroKallpaBot |
| 🎬 **Video pitch** | _(pendiente: se agrega antes del cierre)_ |
| 🧠 **Pesos del modelo** | Hugging Face: https://huggingface.co/Mat11py/agrokallpa-v8 · Google Drive: https://drive.google.com/drive/folders/191EZkGek0aDBM6MBn0hdqV9ay99RcT74?usp=sharing |
| 📄 **Reporte del producto** | [REPORTE_PRODUCTO.md](REPORTE_PRODUCTO.md) |

![Mi chacra](docs/img/01-mi-chacra.jpg)

---

## Qué hace y para quién

**Para quién:** pequeños y medianos productores de **papa comercial, flores de corte y palta Hass de altura** de 18 distritos de Áncash (Caraz, Yungay, Mancos, Carhuaz, Marcará, Jangas, Huaraz, Recuay, Cátac, Pomabamba, San Luis, Chacas, Huari, Chavín de Huántar, Huaylas, Pamparomás, Pariacoto y Yaután), y los técnicos y cooperativas que los acompañan.

**Qué decisión le ayuda a tomar:** si esta noche debe proteger su cultivo de una **helada**, o vigilar sus hojas porque se viene una racha de **humedad** que favorece al hongo (rancha, moho gris o antracnosis). El pronóstico global no distingue el fondo del valle de la ladera ni del nevado; AgroKallpa sí, porque trabaja con cuadros de 3 km y el relieve real.

**Qué ve el usuario:**

- **Mi chacra:** un semáforo único (Sin riesgo · Atento · Peligro), la mínima de esta noche, el termómetro de helada, la racha de humedad, el día de mañana y los próximos días, con burbujas de ayuda en lenguaje simple.
- **Pronóstico:** una escena ilustrada que cambia con la hora, un deslizador y frases de "¿Qué pasará?".
- **Mapa:** el pronóstico a 3 km de temperatura, frío de madrugada, humedad y viento animado, con línea de tiempo y comparación "Antes y ahora" (global vs. 3 km).
- **Avisos por Telegram:** resumen diario a la hora elegida y aviso inmediato cuando un semáforo sube, sin pedir teléfono ni contraseña.
- **Compartir y PDF:** el aviso se reenvía por WhatsApp/Telegram con un toque o se descarga en una hoja A4.

| | |
|---|---|
| ![Inicio](docs/img/04-inicio-lugar.jpg) | ![Pronóstico](docs/img/02-pronostico.jpg) |
| ![Mapa a 3 km](docs/img/03-mapa.jpg) | ![Cómo funciona](docs/img/05-como-funciona.jpg) |

---

## Cómo funciona (de punta a punta)

```text
cron-job.org ──▶ GitHub Actions (5, 11, 17 y 23 h, hora Perú)
                   │
                   ├─ Open-Meteo GFS (17×13, ~27 km)  ──▶  Modelo V8 (PyTorch, pesos en Hugging Face)
                   │                                          │  70×35 celdas de 3 km · 72 h
                   │                                          ▼
                   │                                   rules.py (umbrales por cultivo)
                   │                                          │  semáforos 18 distritos × 3 cultivos
                   ▼                                          ▼
              notify.py ◀──── Supabase (Postgres + Storage: pronósticos, semáforos, grid.json) ────▶ Web Next.js (Vercel)
                   │
                   ▼
           Bot de Telegram (@AgroKallpaBot): resumen diario y aviso inmediato
```

1. **Pipeline** (`pipeline/`): descarga el GFS de Open-Meteo, ejecuta el modelo con `pipeline/v8_inference.py` (el mismo modelo de nuestra submission en Kaggle), aplica las reglas de `pipeline/rules.py` y guarda todo en Supabase.
2. **Web** (`app/`, `components/`, `lib/`): Next.js lee la última corrida válida; el modelo **no** corre en el navegador.
3. **Avisos** (`pipeline/notify.py` + `.github/workflows/notify.yml`): cada 30 min envía los resúmenes y, tras cada corrida, los avisos inmediatos.
4. **Lenguaje:** Groq (`openai/gpt-oss-120b`) solo redacta frases; cada cifra se valida contra el modelo y, si algo falla, se usa una plantilla fija.

---

## Estructura del repositorio

```text
├── README.md                 ← este archivo
├── REPORTE_PRODUCTO.md       ← reporte del producto (plantilla oficial)
├── requirements.txt          ← dependencias de Python (notebook + pipeline)
├── train/                    ← notebook reproducible: data oficial → modelo → submission.csv
├── models/                   ← instrucciones para descargar los pesos (548 MB, fuera de GitHub)
├── pipeline/                 ← GFS → modelo V8 → reglas → Supabase / Telegram
│   ├── v8_inference.py       ← carga los pesos y genera el pronóstico a 3 km
│   ├── gfs_fetch.py          ← descarga el GFS de Open-Meteo
│   ├── rules.py              ← semáforos por cultivo (única fuente de verdad)
│   ├── notify.py             ← resúmenes y avisos de Telegram
│   ├── config/               ← distritos (18) y cultivos (3)
│   └── tests/                ← pytest
├── app/ components/ lib/     ← aplicativo web (Next.js + TypeScript + Tailwind)
├── supabase/schema.sql       ← esquema de la base de datos
├── public/brand/             ← logo y personaje (Kallpa)
└── docs/img/                 ← capturas del producto
```

---

## Instalación y ejecución

### Opción A · Usarlo sin instalar nada

Entra a **https://agrokallpa.vercel.app**, elige tu distrito y tu cultivo, y activa los avisos con el botón "Recibir avisos en Telegram".

### Opción B · Reproducir el modelo (notebook)

```bash
git clone https://github.com/Mat11-py/agrokallpa.git
cd agrokallpa
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
# Copia la data oficial de la competencia (Kaggle) dentro de data/
jupyter notebook train/
```

El notebook de `train/` (_pendiente de subir_) entrena el modelo solo con la data oficial y genera `submission.csv` y `v8_downscaling.pt`. Recomendado: GPU (Kaggle T4 o Colab).

### Opción C · Correr el pipeline del producto en local (sin claves)

Usa los pesos públicos de Hugging Face y el GFS de Open-Meteo; escribe el resultado en `pipeline/out/` sin tocar ninguna base de datos.

```bash
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r pipeline/requirements.txt
pytest pipeline/tests
python pipeline/run_pipeline.py --local
```

### Opción D · Correr la web en local

```bash
npm install
cp .env.example .env.local     # completa tus propias claves de Supabase/Telegram
npm run dev                    # http://localhost:3000
```

La web lee los datos de Supabase; sin claves propias, usa el aplicativo publicado (opción A).

---

## Pesos del modelo

Los pesos del modelo final (`v8_downscaling.pt`, **548 MB**) superan el límite de 100 MB de GitHub, por eso están fuera del repositorio:

- **Hugging Face (lo usa el producto):** https://huggingface.co/Mat11py/agrokallpa-v8 · `hf_hub_download("Mat11py/agrokallpa-v8", "v8_downscaling.pt")`
- **Google Drive (copia para el jurado):** https://drive.google.com/drive/folders/191EZkGek0aDBM6MBn0hdqV9ay99RcT74?usp=sharing

El código que los carga es `pipeline/v8_inference.py`, llamado desde `pipeline/run_pipeline.py`.

## Dependencias y claves

- Python: `requirements.txt` (raíz) y `pipeline/requirements.txt`.
- Web: `package.json`.
- **Ninguna clave de API está en el código.** Las claves viven en los secretos de GitHub Actions y en las variables de Vercel; `.env.example` solo lista los nombres.

| Variable | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Web |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Pipeline y servidor |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Bot y avisos |
| `ACCOUNT_SESSION_SECRET` | Sesión de la cuenta |
| `GROQ_API_KEY` | Redacción de frases (opcional) |
| `HF_REPO_ID`, `HF_TOKEN` | Descarga de pesos (el token es opcional: el repositorio es público) |

## Tecnologías

PyTorch · Open-Meteo (GFS) · Hugging Face Hub · GitHub Actions · cron-job.org · Supabase · Next.js · TypeScript · Tailwind · Vercel · MapLibre · OpenFreeMap · AWS Terrain Tiles · Telegram Bot API (grammY) · Groq · @react-pdf/renderer.

## Equipo

- Mateo Andrade Ballen
- Naomi Llontop Lobatón
- David Llontop Lobatón
- Viviana De Los Angeles Flores Montes
