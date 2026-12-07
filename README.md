# AgroKallpa

Alertas agroclimáticas a 3 km para cultivos de Áncash.

La web está en construcción. Ver `CURSOR_AgroKallpa_MVP.md` y `docs/PRD.md`.

## Local

```bash
npm install
npm run dev
```

Pipeline (Python 3.11):

```bash
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r pipeline/requirements.txt
pytest pipeline/tests
python pipeline/run_pipeline.py --local
```

Los pesos se bajan de Hugging Face (`HF_REPO_ID`, `HF_TOKEN`). En local también vale `AGROKALLPA_WEIGHTS` con la ruta del `.pt`.

Variables: copia `.env.example` a `.env.local`. No subas valores reales.
