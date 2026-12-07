# Especificación de Producto (PRD) — Monitor Agroclimático Áncash 3 km

**Contexto:** Hackathon IA PUCP 2026 (cierre: martes 8 de diciembre, 23:59).  
**Propósito de este documento:** Definir el objetivo de producto, la experiencia de usuario, las reglas de alerta y los límites del MVP para que el desarrollo de la interfaz y los flujos de usuario se alineen con el modelo de IA a ~3 km. *(Nota: la conexión técnica del modelo de inferencia y la descarga de datos en vivo serán revisadas por el integrante técnico del equipo; este documento define qué debe lograr el usuario y cómo debe presentarse la información).*

---

## 1. Objetivo del Producto y Problema que Resuelve

En la Cordillera Blanca y los valles interandinos de Áncash, los pronósticos globales estándar (como GFS a ~27 km) promedian fondos de valle, laderas agrícolas y cumbres nevadas dentro de una misma celda, generando sesgos térmicos de varios grados que ocultan bolsas de helada y microclimas húmedos.

**Objetivo del MVP:**  
Construir una aplicación web **ultraliviana, rápida y 2D** que traduzca las predicciones horarias de nuestro modelo de IA a **~3 km** (Temperatura a 2 m `T`, Humedad Relativa `RH` y viento a 10 m `U, V`) en **alertas agroclimáticas claras y accionables** para cultivos comerciales clave dentro de la grilla de Áncash, permitiendo a los usuarios consultar el riesgo de las próximas **24 a 72 horas** y **suscribirse a alertas por WhatsApp**.

**Usuario objetivo:**  
Abierto a cualquier persona que gestione o supervise cultivos comerciales y asociativos dentro del dominio modelado (productores, técnicos de campo, coordinadores de cooperativas o extensionistas agrarios). La interfaz debe estar en **español llano**, sin jerga meteorológica compleja, y diseñada para cargar bien incluso en conexiones móviles limitadas.

---

## 2. Recorrido del Usuario (User Flow en una sola vista principal)

El producto debe resolver toda la experiencia en una pantalla limpia, jerarquizada y responsiva (funcional en laptop y celular), organizada en **4 pasos**:

### Paso 1: Seleccionar Ubicación y Cultivo
* **Selector de lugar/distrito (estrictamente dentro de la grilla):** Lista precargada de zonas agrícolas reales dentro del dominio modelado (`lat -10.26° a -8.40°`, `lon -78.03° a -77.10°`), por ejemplo: **Yungay, Carhuaz, Marcará, Huaraz, Pamparomás, Caraz, Pariacoto y Yaután**. Al seleccionar un punto, se muestra su elevación real (DEM) como contexto.
* **Selector de cultivo:** 3 cultivos principales:
  1. **Papa comercial**
  2. **Flores de corte** (rosas / ornamentales)
  3. **Palta Hass de altura**
* **Opción "Otro cultivo":** Botón o enlace discreto que abre un modal sencillo para que el usuario sugiera agregar un nuevo cultivo en futuras versiones (sin prometer cálculo automático hoy).

### Paso 2: Visualizar los 2 Semáforos Diagnósticos (24–72 h)
Dos tarjetas principales con código de color claro (**Verde / Amarillo / Rojo**), mostrando únicamente el **diagnóstico físico y el nivel de riesgo** (sin recetar prescripciones agronómicas inventadas):
1. **Semáforo 1 — Alerta Térmica y de Helada Nocturna (próximas 24–48 h):** Muestra el nivel de riesgo, la temperatura mínima esperada en la madrugada (00:00–07:00 h, hora Perú UTC-5), la estimación a ras de dosel (cuando aplique) y la condición cualitativa del viento nocturno (Calma vs. Ventilado).
2. **Semáforo 2 — Presión Fitosanitaria por Humedad y Temperatura (próximas 48–72 h):** Muestra el nivel de riesgo para el patógeno correspondiente al cultivo y el contador de horas continuas favorables acumuladas.

* **Integración discreta del diferencial IA (27 km vs. 3 km):** No debe ser un paso aparte ni una pantalla extra. Debe aparecer como un **dato secundario integrado** dentro de la tarjeta principal (ej. *"Mínima IA (3 km): 1.2 °C · Ref. global (27 km): 7.5 °C (corrección local: -6.3 °C)"*), demostrando al instante el valor del *downscaling*.
* **Referencias oficiales:** Al pie de los semáforos, incluir enlaces discretos a guías técnicas oficiales de referencia (SENAMHI / MIDAGRI / CIP) y una nota breve indicando que los umbrales son referenciales y calibrables por variedad local.

### Paso 3: Explorar la Evolución Horaria (24–72 h)
* **Gráfico 2D liviano:** Línea de tiempo hora por hora (en hora local Perú, UTC-5) mostrando `T` (°C) y `RH` (%), con **sombreado visual** en las franjas horarias donde se cruzan los umbrales críticos de madrugada o saturación húmeda.

### Paso 4: Suscripción y Vista Previa de Alerta por WhatsApp
* **Formulario simple de suscripción:** Permite al usuario ingresar su **número de WhatsApp** para suscribirse a las alertas de la combinación *Lugar + Cultivo* seleccionada (independientemente de si es agricultor, técnico o coordinador).
* **Vista previa y copia inmediata (clave para la demo):** Muestra en pantalla una tarjeta tipo mensaje de WhatsApp con la alerta real generada para las condiciones actuales (texto breve en español llano, con emojis de semáforo, < 50 KB) y un botón de **"Copiar mensaje"** o **"Probar envío / Abrir en WhatsApp"** para demostrar el valor en vivo sin depender de bots externos complejos.

---

## 3. Reglas de Negocio y Umbrales Exactos por Cultivo

### Reglas físicas transversales
* **Ajuste de dosel (50 cm):** Para cultivos de porte bajo (**Papa comercial** y **Flores de corte**), la temperatura a ras de planta suele caer entre $1.6^\circ\text{C}$ y $2.0^\circ\text{C}$ por debajo de la temperatura a 2 m. Se aplica un ajuste referencial de $-1.8^\circ\text{C}$ ($T_{\text{dosel}} \approx T_{2\text{m}} - 1.8^\circ\text{C}$) y se muestran ambos valores. Para **Palta Hass** (copa arbórea), se evalúa $T_{2\text{m}}$ directamente.
* **Punto de rocío ($T_d$):** Se calcula a partir de `T` y `RH` (fórmula de Magnus) para identificar condensación foliar cuando $T - T_d \le 1.5^\circ\text{C}$.
* **Uso acotado del viento (`U, V`):** Se calcula $v = \sqrt{U^2 + V^2}$ únicamente como etiqueta cualitativa de apoyo en el Semáforo 1 (**Calma:** $< 2\text{ m/s}$, favorece inversión térmica; **Ventilado:** $> 4\text{ m/s}$, atenúa el enfriamiento radiativo).

### Semáforo 1: Alerta Térmica y de Helada Nocturna (ventana 00:00–07:00 UTC-5, próximas 24–48 h)

| Cultivo | 🟢 Verde (Normal) | 🟡 Amarillo (Precaución) | 🔴 Rojo (Alerta Crítica) | Nota de interpretación |
| :--- | :--- | :--- | :--- | :--- |
| **Papa comercial** | $T_{\text{mín}} > 3.5^\circ\text{C}$ | $1.0^\circ\text{C} < T_{\text{mín}} \le 3.5^\circ\text{C}$ | $T_{\text{mín}} \le 1.0^\circ\text{C}$ | A $T_{2\text{m}} = 1.0^\circ\text{C}$, el dosel bordea $-0.8^\circ\text{C}$ (umbral de daño severo: $-1^\circ\text{C}$ a $-2^\circ\text{C}$). |
| **Flores de corte** | $T_{\text{mín}} > 4.0^\circ\text{C}$ | $2.0^\circ\text{C} < T_{\text{mín}} \le 4.0^\circ\text{C}$ | $T_{\text{mín}} \le 2.0^\circ\text{C}$ | Pétalos y botones sufren daño comercial desde $0^\circ\text{C}$ en tejido ($T_{\text{dosel}}$). |
| **Palta Hass de altura** | $T_{\text{mín}} > 7.0^\circ\text{C}$ | $0.0^\circ\text{C} < T_{\text{mín}} \le 7.0^\circ\text{C}$ | $T_{\text{mín}} \le 0.0^\circ\text{C}$ | Evaluado en $T_{2\text{m}}$ directo: $< 7^\circ\text{C}$ afecta floración/cuajado; $\le 0^\circ\text{C}$ daña brotes y follaje. |

### Semáforo 2: Presión Fitosanitaria (racha máxima de horas continuas en próximas 48–72 h)

| Cultivo y Patógeno | Condición de "Hora Favorable" | 🟢 Verde (Bajo) | 🟡 Amarillo (Vigilancia) | 🔴 Rojo (Riesgo Alto) |
| :--- | :--- | :--- | :--- | :--- |
| **Papa comercial** — *Rancha* (*Phytophthora infestans*) | $10^\circ\text{C} \le T \le 20^\circ\text{C}$ **y** ($RH \ge 90\%$ **o** $T - T_d \le 1.5^\circ\text{C}$) | $< 5\text{ h}$ continuas | $5\text{ a }7\text{ h}$ continuas | $\ge 8\text{ h}$ continuas *(máximo riesgo si $T$ promedio en $12\text{–}15^\circ\text{C}$ y $RH \ge 95\%$)* |
| **Flores de corte** — *Moho gris* (*Botrytis cinerea*) | $10^\circ\text{C} \le T \le 22^\circ\text{C}$ **y** ($RH \ge 90\%$ **o** $T - T_d \le 1.5^\circ\text{C}$) | $< 6\text{ h}$ continuas | $6\text{ a }9\text{ h}$ continuas | $\ge 10\text{ h}$ continuas *(óptimo en $15\text{–}20^\circ\text{C}$)* |
| **Palta Hass de altura** — *Antracnosis* (*Colletotrichum gloeosporioides*) | $15^\circ\text{C} \le T \le 30^\circ\text{C}$ **y** $RH \ge 85\%$ | $< 6\text{ h}$ continuas | $6\text{ a }9\text{ h}$ continuas | $\ge 10\text{ h}$ continuas *(crítico si $T \ge 20^\circ\text{C}$)* |

---

## 4. Guardrails: Qué NO Debe Incluir el MVP

Para mantener el producto técnicamente honesto, liviano y terminable antes del martes 8 de diciembre:
1. **NO incluir ventanas de fumigación por viento:** El error relativo del modelo en viento ($\pm 1.7\text{ m/s}$) supera el límite operativo seguro de aspersión ($\le 2.0\text{ m/s}$).
2. **NO incluir localidades fuera de la grilla:** Excluir estrictamente zonas costeras (Chimbote, Casma, Huarmey) y puntos fuera del borde oeste como **Moro** o **Jimbe**.
3. **NO incluir mapas 3D pesados:** Toda visualización debe ser 2D ligera para garantizar usabilidad móvil.
4. **NO incluir traducción automática al quechua:** Los traductores automáticos generan Quechua II sureño, de baja inteligibilidad en Áncash (donde se habla Quechua I). La accesibilidad en lengua local queda reservada para Fase 2 mediante audios prevalidados.
5. **NO prescribir recetas agronómicas cerradas:** Mostrar diagnósticos claros y enlaces oficiales, evitando recomendar dosis o productos químicos específicos.

---

## 5. Integraciones Complementarias Recomendadas (A evaluación del equipo técnico)

Estas dos integraciones **no son obligatorias** para el núcleo del MVP, pero se recomiendan si el equipo técnico confirma que suman valor sin retrasar la entrega:

1. **Variables contextuales extra desde Open-Meteo (misma API sin costo adicional):**
   * *Nubosidad nocturna (%):* Permite añadir una etiqueta en el Semáforo 1 (*"Cielo despejado: alta probabilidad de helada radiativa"*).
   * *Precipitación (mm / probabilidad):* Permite añadir una bandera auxiliar en el Semáforo 2 (*"Posible lluvia en las próximas 24 h: considerar riesgo de lavado en aplicaciones de contacto"*).
2. **LLM ligero para redacción del mensaje de WhatsApp (opcional):**
   * Recibe únicamente el JSON determinista ya calculado por los semáforos y redacta un boletín natural de 4 líneas en español llano (con prohibición estricta de inventar cifras). Como respaldo seguro sin dependencias externas, se debe mantener una plantilla fija de texto.