# Pesos del modelo V8

`v8_downscaling.pt` (548 MB) supera el límite de 100 MB de GitHub, por eso no está en este repositorio.

- Hugging Face (lo usa el producto): https://huggingface.co/Mat11py/agrokallpa-v8
- Google Drive (copia): https://drive.google.com/drive/folders/191EZkGek0aDBM6MBn0hdqV9ay99RcT74?usp=sharing

```python
from huggingface_hub import hf_hub_download
path = hf_hub_download("Mat11py/agrokallpa-v8", "v8_downscaling.pt")
```

El producto carga estos mismos pesos en `pipeline/v8_inference.py` (llamado desde `pipeline/run_pipeline.py`).
