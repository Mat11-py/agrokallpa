# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, desplegado en Vercel. Gráfico horario con Recharts. Mapa con MapLibre GL JS y capa canvas propia. Base de datos: Supabase (Postgres + Storage público). Pipeline Python 3.11 en GitHub Actions (torch CPU, numpy, pandas, requests, supabase-py). Bot de Telegram con grammY (webhook en Vercel). Redacción de mensajes con Groq (`openai/gpt-oss-120b`) y plantilla fija de respaldo.

## Users

Productores, técnicos de campo, coordinadores de cooperativas y extensionistas que gestionan o supervisan cultivos comerciales y asociativos en la Cordillera Blanca y los valles interandinos de Áncash. Consultan el riesgo de las próximas 24–72 h desde el celular, a menudo con conexión limitada.

## Product Purpose

Traducir las predicciones horarias del modelo de IA a ~3 km (temperatura a 2 m, humedad relativa, viento a 10 m) en alertas agroclimáticas claras. El usuario consulta el riesgo de 24–72 h, explora un mapa interactivo y se suscribe a alertas por Telegram. El GFS (~27 km) mezcla fondos de valle, laderas y nevados en una sola celda; el modelo del equipo baja esa información a 3 km.

El éxito del MVP es una consulta de punta a punta: elegir distrito y cultivo, ver los dos semáforos, leer la evolución horaria, abrir el mapa y recibir o previsualizar la alerta de Telegram.

## Positioning

AgroKallpa no reetiqueta el GFS: corre el modelo propio de downscaling a 3 km y aplica reglas por cultivo. El dato secundario “mínima IA (3 km) vs referencia global (27 km)” muestra la corrección local. El viento se usa solo como etiqueta cualitativa; no se recomiendan ventanas de fumigación.

## Operating Context

Consulta web en una sola vista, celular primero, en español llano y hora Perú (UTC-5). El modelo no corre en la web: un proceso programado descarga GFS, infiere, calcula semáforos y guarda resultados listos. La web y el bot de Telegram solo leen la última corrida `ok`. Demo en vivo prevista el 12 de diciembre de 2026; si una corrida falla, la anterior debe seguir visible.

Hackathon IA PUCP 2026. Cierre de entrega: martes 8 de diciembre de 2026, 23:59 hora Perú.

## Capabilities and Constraints

- Distritos dentro de la grilla: Caraz, Yungay, Carhuaz, Marcará, Huaraz, Pamparomás, Pariacoto, Yaután. Prohibido agregar localidades fuera del dominio (Chimbote, Casma, Huarmey, Moro, Jimbe).
- Cultivos: papa comercial, flores de corte, palta Hass de altura. “Otro cultivo” solo guarda una sugerencia; no promete cálculo.
- Dos semáforos por distrito × cultivo: helada nocturna (48 h, ventana 00:00–07:00 hora Perú) y presión fitosanitaria (72 h). Niveles verde / amarillo / rojo. Umbrales y notas en `docs/PRD.md`.
- Ajuste de dosel −1.8 °C para papa y flores; palta usa T a 2 m. Punto de rocío por Magnus. Viento: Calma < 2 m/s, Moderado, Ventilado > 4 m/s. Solo etiqueta; nunca para fumigación.
- Mapa 2D del modelo a 3 km: temperatura, humedad, viento y mínima nocturna; 72 h.
- Alertas por Telegram (`@AgroKallpaBot`), no WhatsApp. Enlace profundo `https://t.me/AgroKallpaBot?start=<district>_<crop>`.
- Groq redacta a partir del JSON de reglas; si falla la validación, se usa plantilla fija.
- Horas siempre en hora Perú. Etiqueta de elevación: “Elevación promedio de la zona (celda 3 km)”.
- JS inicial < 200 KB sin contar el mapa (carga diferida). App 2D.
- No recomendar productos, dosis ni fumigación. No inventar URLs, cifras de validación ni datos de distritos. No guardar teléfono ni nombre: solo `chat_id` de Telegram.
- `pipeline/v8_inference.py` es la inferencia oficial; no se reimplementa ni se cambia su lógica. Los pesos viven en Hugging Face (`Mat11py/agrokallpa-v8`).
- URLs de guías oficiales quedan como `TODO_URL_SENAMHI`, `TODO_URL_MIDAGRI`, `TODO_URL_CIP` hasta que el equipo las complete.
- Cifras de confiabilidad confirmadas: error típico de temperatura ~1.0 °C vs ~2.0 °C de la referencia climatológica; viento ±1.6 m/s (el PRD cita ±1.7 m/s como motivo para no recomendar fumigación). Score público del modelo: 0.4956.
- Decisiones abiertas: URLs oficiales; token de Hugging Face; carga de secrets; creación de recursos externos (Supabase, GitHub, Vercel) pendiente de confirmación del equipo.

## Brand Commitments

Nombre: AgroKallpa. Logo: `public/brand/logo-agrokallpa.png`. Interfaz en español llano, sin jerga meteorológica. Los colores de semáforo son fijos y distintos de la marca: cada nivel lleva texto e ícono, nunca solo color.

## Evidence on Hand

- Especificación: `docs/PRD.md`, `CURSOR_AgroKallpa_MVP.md`
- Inferencia: `pipeline/v8_inference.py`, `pipeline/static.npz`
- Logo: `public/brand/logo-agrokallpa.png`
- No hay testimonios, capturas de producto, URLs de guías oficiales ni pesos `.pt` en el repo. No fabricarlos.

## Product Principles

1. El diagnóstico sale de reglas deterministas; el texto nunca inventa cifras.
2. Mostrar el valor del downscaling a 3 km sin convertirlo en un paso aparte.
3. Cargar rápido en celular y seguir mostrando la última corrida buena si una nueva falla.
4. Hablar claro, en hora Perú, sin jerga ni recetas agronómicas.
5. Solo cubrir el dominio del modelo y solo los cultivos con reglas escritas.

## Accessibility & Inclusion

Contraste mínimo AA. Semáforo siempre con color, texto e ícono. Interfaz pensada para celular y conexión limitada. Sin traducción automática al quechua en el MVP.
