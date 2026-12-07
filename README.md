# AgroKallpa

Alertas agroclimáticas a 3 km para productores, técnicos, cooperativas y extensionistas de Áncash. La web y el bot de Telegram leen la última corrida buena del modelo del equipo. No corre el modelo en el navegador.

## Para quién

Personas que gestionan papa comercial, flores de corte o palta Hass de altura en Caraz, Yungay, Carhuaz, Marcará, Huaraz, Pamparomás, Pariacoto y Yaután.

## Arquitectura

```
GitHub Actions (cron cada 6 h)
  GFS Open-Meteo → V8 → reglas → Supabase (tablas + grilla) → alertas Telegram

Next.js  ──lee──▶  Supabase
Bot grammY (webhook) ──lee/escribe──▶ Supabase
```

El GFS (~27 km) se baja con `v8_inference.infer()`. Los pesos están en Hugging Face: `Mat11py/agrokallpa-v8`.

## Uso local

Web:

```bash
npm install
npm run dev
```

Copia `.env.example` a `.env.local`. No subas valores reales.

Pipeline (Python 3.11; en esta máquina también corre 3.12):

```bash
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r pipeline/requirements.txt
pytest pipeline/tests
python pipeline/run_pipeline.py
```

`--local` escribe solo `pipeline/out`. Con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` guarda la corrida.

## Variables

| Variable | Dónde |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Web |
| `SUPABASE_SERVICE_ROLE_KEY` | Servidor y Actions |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Webhook y alertas |
| `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME` | Login Widget / deep links (default `AgroKallpaBot`) |
| `ACCOUNT_SESSION_SECRET` | Cookie de sesión de Mi cuenta (fallback: bot token) |
| `GROQ_API_KEY` | Redacción; si falta, se usa la plantilla |
| `HF_REPO_ID`, `HF_TOKEN` | Actions |

## App y bot

- App: `https://agrokallpa.vercel.app`
- Bot: `https://t.me/AgroKallpaBot`
- Login Widget: en BotFather, `/setdomain` → `agrokallpa.vercel.app`
- Resúmenes por hora: workflow `notify.yml` (cron cada hora a :05 UTC)

## Limitaciones

- El viento sigue siendo la variable más difícil (±1,6 m/s). Por eso no se recomiendan ventanas de fumigación.
- Los umbrales son referenciales y calibrables por variedad local.
- El pronóstico depende del GFS de Open-Meteo.
- Si una corrida falla, la web sigue mostrando la última corrida `ok`.
- Las guías oficiales quedan como `TODO_URL_SENAMHI`, `TODO_URL_MIDAGRI` y `TODO_URL_CIP`.

## Créditos

Hackathon IA PUCP 2026. Datos AIRE-ANDINO. Modelo V8 del equipo.
