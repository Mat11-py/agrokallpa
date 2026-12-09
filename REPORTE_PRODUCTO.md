# Reporte del producto · AgroKallpa

**Integrantes:** Mateo Andrade Ballen, Naomi Llontop Lobatón, David Llontop Lobatón, Viviana De Los Angeles Flores Montes
**Producto:** https://agrokallpa.vercel.app · Bot de Telegram: https://t.me/AgroKallpaBot
**Video pitch:** https://youtu.be/1O2JoQkXTaI

---

## 1. ¿Qué modelo o arquitectura usaron?

Usamos un **ensamble (modelo V8)** que hace *downscaling* del GFS (~27 km, grilla 17×13) a la grilla WRF de 3 km (70×35) para las cuatro variables de la competencia: humedad relativa (RH), temperatura (T) y viento (U, V). El ensamble combina cuatro familias de **U-Net** (D·V1.1, Dw, Ew y Gw), cada una entrenada con 5 semillas, y una **regresión Ridge global** por variable. Las entradas son el GFS interpolado a la grilla fina, la altitud y otros campos estáticos del relieve (`static.npz`), y la hora y el día del año codificados como seno y coseno. La salida se mezcla con pesos fijos por variable: Ridge 0.30 / 0.70 / 0.40 / 0.20 (RH / T / U / V) y el resto repartido entre las U-Nets (0.175, 0.075, 0.15 y 0.20).

La función de pérdida es el **RMSE normalizado** por la escala de cada variable (la misma métrica de la competencia; DEN = 25.36 / 2.065 / 2.678 / 2.088). Hicimos una **validación temporal**: entrenamos con el pasado y validamos en bloques posteriores sin mezclar fechas (fold principal del 16 al 30 de junio de 2024, 112 horas evaluadas; fold de control desde el 1 de junio). Así evitamos que el modelo "vea el futuro".

| | |
|---|---|
| Arquitectura | Ensamble de 4 familias U-Net × 5 semillas + Ridge global, mezcla ponderada por variable |
| Parámetros / tamaño de los pesos | ~137 M valores float32 · **548 MB** (`v8_downscaling.pt`, en Hugging Face y Google Drive) |
| Score en el leaderboard público | **0.49557** |
| Score en tu validación local | **≈ 0.4765** (fold 16–30 jun 2024) · 0.4743 (fold desde 1 jun) · climatología: 0.15–0.26 |
| Tiempo de inferencia (24 horas de pronóstico) y hardware | **≈ 20 s** en la CPU de GitHub Actions (77.8 s para las ~96 h de cada corrida), sin GPU |

En temperatura, el error del modelo es de **≈ 1 °C**, frente a **≈ 2 °C** de la climatología; ese grado de diferencia es justamente el que decide si una helada daña o no al cultivo.

## 2. ¿Para quién es y qué problema le resuelve?

Es para **pequeños y medianos productores de papa comercial, flores de corte y palta Hass de altura** de 18 distritos del Callejón de Huaylas, Conchucos y la vertiente occidental de Áncash (de Yaután, a 887 m, hasta Cátac, a 3644 m), y para los técnicos y cooperativas que los asesoran. En estas zonas una sola helada puede quemar las flores o la papa en una noche, y varias horas seguidas de humedad alta encienden la rancha, el moho gris o la antracnosis.

El problema es que los pronósticos que tienen a mano (apps genéricas o el GFS) usan cuadros de ~27 km que mezclan el fondo del valle, la ladera y el nevado: suelen marcar varios grados más frío que el valle y no sirven para decidir **qué hacer esta noche en mi chacra**. AgroKallpa responde esa pregunta concreta: ¿tengo que proteger mi cultivo de la helada esta madrugada? ¿se viene una racha de humedad que favorece al hongo?

## 3. ¿Cuál es la propuesta de valor del producto?

El agricultor recibe, **sin instalar nada ni registrarse con teléfono**, un semáforo único por cultivo (Sin riesgo · Atento · Peligro) con la hora de la mínima, cuántos grados faltan para que su cultivo se dañe y cuántas horas durará la humedad alta. Llega donde ya está: un **resumen diario en Telegram** a la hora que elija y un **aviso inmediato** cuando el riesgo sube, con silencio nocturno configurable. Puede **compartirlo por WhatsApp** o descargar una hoja **PDF** para el técnico o la cooperativa.

Detrás hay un pronóstico 9 veces más fino (3 km) que corre solo cuatro veces al día, a costo cero de infraestructura (GitHub Actions, Supabase y Vercel en sus planes gratuitos), con lo que el servicio puede escalar a más distritos sin servidores dedicados.

## 4. ¿Por qué tu producto es diferente a algo usual?

- **Pronóstico propio a 3 km, no un reenvío del GFS:** el modelo V8 corrige el sesgo de altitud del pronóstico global usando el relieve real. En la sección "Cómo funciona" y en el modo "Antes y ahora" del mapa, el usuario ve la diferencia entre el cuadro global y el pronóstico a 3 km.
- **Habla en decisiones, no en variables:** en vez de "T2m = 1.8 °C" dice "Esta noche: atento con tus flores. Lo más frío: 2 °C a las 5 a. m.". Los umbrales por cultivo están en un solo archivo (`rules.py`) que usan la web y los avisos, así que nunca se contradicen.
- **IA generativa con barandas:** un LLM (Groq) solo redacta el texto del aviso; cada número se valida contra el modelo y, si algo no cuadra, se usa una plantilla fija. El semáforo nunca lo decide el LLM.
- **Diseño para el campo:** lenguaje sin tecnicismos, escena ilustrada que cambia con la hora, personaje guía (Kallpa), y una experiencia pensada para el celular.

## 5. ¿Cómo usa el producto la salida de tu modelo?

1. **cron-job.org** dispara un workflow de **GitHub Actions** cuatro veces al día (5, 11, 17 y 23 h, hora Perú).
2. `gfs_fetch.py` descarga el GFS más reciente de **Open-Meteo**; `v8_inference.py` descarga los pesos de **Hugging Face** (`Mat11py/agrokallpa-v8`) y genera ~72 h de RH, T, U y V a 3 km. Un suavizado corrige el salto de las 00 UTC.
3. `rules.py` extrae la celda de cada distrito y calcula, por cultivo, la mínima nocturna, la temperatura en las hojas, las rachas de humedad y el viento, y asigna el semáforo.
4. Todo se guarda en **Supabase**: los semáforos y series por distrito en Postgres y la grilla completa comprimida (`grid.json`) en Storage. Las corridas de más de 7 días se borran solas.
5. La **web (Next.js en Vercel)** lee la última corrida válida: semáforos en "Mi chacra", serie horaria en "Pronóstico" y la grilla completa pintada sobre el relieve en el "Mapa".
6. `notify.py` (cada 30 min) envía los resúmenes diarios y, tras cada corrida, los avisos cuando un semáforo sube.

## 6. Limitaciones y próximos pasos

**Limitaciones:**

- La **lluvia** viene directamente del GFS global (no la reduce de escala el modelo); por eso es solo informativa y nunca sube el semáforo.
- Cubrimos **18 distritos** con coordenadas aproximadas de cada pueblo. Algunas celdas de valles muy encajonados (por ejemplo, Chavín) heredan un sesgo de altitud.
- El modelo se entrenó con un periodo corto de datos, y el horizonte útil es de ~3 días. Los umbrales de daño por cultivo vienen de bibliografía agronómica y aún no los han validado productores locales.
- Telegram es menos usado que WhatsApp en el campo; lo mitigamos con el botón "Compartir por WhatsApp".

**Próximos pasos:**

- Integrar un canal de WhatsApp (WhatsApp Business API).
- Validar los umbrales en campo con cooperativas y técnicos.
- Ampliar la cobertura a más distritos de Áncash y a otras cuencas andinas reentrenando con más años de WRF.
- Hacer el *downscaling* de la precipitación.
- Agregar avisos por voz y en quechua.
