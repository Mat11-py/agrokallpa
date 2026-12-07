---
name: AgroKallpa
description: Andén de consulta agroclimática a 3 km para Áncash, celular primero.
colors:
  brand-green-900: "#00540c"
  brand-orange-500: "#fc8400"
  brand-blue-700: "#0078cc"
  brand-lime-500: "#78c000"
  brand-lime-300: "#a8d800"
  snow: "#fcfcfc"
  ink: "#143016"
  ink-soft: "#2a4a2e"
  anden-edge-active: "#78c000"
  semaforo-rojo: "#d93025"
  paper: "#f4f7f1"
  focus: "#00540c"
  terrace-rest: "#b7c6b6"
  level-verde: "#146b2e"
  level-amarillo: "#7a5a00"
  level-rojo: "#a3201a"
  telegram-ink: "#2a1600"
  tg-bubble: "#e7f6d8"
  chart-ref: "#8aa08c"
typography:
  headline:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.555
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    lineHeight: 1.555
    letterSpacing: "normal"
  metric:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1.4
    letterSpacing: "normal"
  body:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "normal"
  label:
    fontFamily: "Nunito Sans, sans-serif"
    fontSize: "0.7rem"
    fontWeight: 700
    lineHeight: 1.428
    letterSpacing: "0.025em"
rounded:
  none: "0"
  lg: "0.5rem"
  field: "0.55rem"
  telegram: "0.7rem"
  dialog: "1rem"
  bubble: "1rem 1rem 0.3rem 1rem"
spacing:
  1-5: "0.375rem"
  2: "0.5rem"
  2-5: "0.625rem"
  3: "0.75rem"
  4: "1rem"
  5: "1.25rem"
  field-y: "0.45rem"
  field-x: "0.7rem"
  shelf-step: "0.85rem"
  terrace-step: "1.1rem"
  container: "72rem"
  tap: "2.5rem"
  cta: "2.75rem"
components:
  brand-bar:
    backgroundColor: "{colors.brand-green-900}"
    textColor: "{colors.snow}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
  anden:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "12px"
  diagnostic:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "12px"
  telegram-cta:
    backgroundColor: "{colors.brand-orange-500}"
    textColor: "{colors.telegram-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.telegram}"
    padding: "0.65rem 1.05rem"
    height: "{spacing.cta}"
  telegram-cta-hover:
    backgroundColor: "{colors.brand-orange-500}"
    textColor: "{colors.telegram-ink}"
    rounded: "{rounded.telegram}"
    padding: "0.65rem 1.05rem"
    height: "{spacing.cta}"
  button-primary:
    backgroundColor: "{colors.brand-green-900}"
    textColor: "{colors.snow}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  button-ghost:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  district-cell:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "6px"
  district-cell-active:
    backgroundColor: "{colors.brand-green-900}"
    textColor: "{colors.snow}"
    rounded: "{rounded.lg}"
    padding: "6px"
  crop-option:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "6px 8px"
    height: "{spacing.tap}"
  crop-option-active:
    backgroundColor: "{colors.brand-green-900}"
    textColor: "{colors.snow}"
    rounded: "{rounded.lg}"
    padding: "6px 8px"
    height: "{spacing.tap}"
  field:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0.45rem 0.7rem"
    height: "{spacing.tap}"
    width: "100%"
  level-chip-verde:
    textColor: "{colors.level-verde}"
    typography: "{typography.title}"
  level-chip-amarillo:
    textColor: "{colors.level-amarillo}"
    typography: "{typography.title}"
  level-chip-rojo:
    textColor: "{colors.level-rojo}"
    typography: "{typography.title}"
  tg-bubble:
    backgroundColor: "{colors.tg-bubble}"
    textColor: "{colors.ink}"
    rounded: "{rounded.bubble}"
    padding: "0.85rem 0.95rem"
  shelf-upper:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    padding: "0.5rem 0.7rem"
  shelf-lower:
    backgroundColor: "{colors.snow}"
    textColor: "{colors.ink}"
    padding: "0.5rem 0.7rem"
---

# Design System: AgroKallpa

## Overview

**Creative North Star: "Andén"**

AgroKallpa es una herramienta de andenes de trabajo. Cada paso de la consulta es una franja horizontal de papel agrícola sobre nieve, cerrada por un borde de terraza escalonado. La jerarquía sale del peso de Nunito Sans y de la regla, no de un display de cartel. La barra de marca verde sostiene el logo; el lima marca el andén activo; el naranja queda para Telegram.

La densidad es de celular: controles de 40–44 px, texto secundario en tinta suave, medida de lectura cerca de 65–70ch. El semáforo se lee con color, palabra e ícono dibujado. El sistema rechaza el tablero agroclimático de tarjetas iguales y el mapa de calor como héroe.

**Key Characteristics:**
- Franjas de andén con terraza de dos escalones, sin radio ni sombra.
- Nunito Sans; rango por peso (500 / 600 / 700 / 800).
- Lima solo como borde activo, selección y detalle de estante.
- Naranja solo en la llamada a Telegram.
- Semáforo siempre con tinta de nivel, texto e ícono SVG.

## Colors

Paleta de logo sobre papel agrícola: verde de dosel, lima de terraza, azul de información, naranja reservado al aviso.

### Primary
- **Canopy Green** (`{colors.brand-green-900}`): barra de marca, selección de distrito y cultivo, botón primario del diálogo, caret, anillo de foco y línea de temperatura del gráfico.

### Secondary
- **Harvest Orange** (`{colors.brand-orange-500}`): relleno de la llamada «Recibir alertas en Telegram». La tinta sobre ese naranja es `{colors.telegram-ink}`.

### Tertiary
- **Glacier Blue** (`{colors.brand-blue-700}`): línea de humedad, lavado del estante de referencia 27 km, placeholder del mapa y sombra de horas de patógeno.
- **Andén Lime** (`{colors.brand-lime-500}` / `{colors.anden-edge-active}`): terraza activa del diagnóstico de helada y borde superior del estante IA 3 km.
- **Sprout Lime** (`{colors.brand-lime-300}`): frase corta en la barra de marca y fondo de selección de texto.

### Neutral
- **Snow** (`{colors.snow}`): fondo de página, diagnósticos, celdas, campos y pozo del logo.
- **Paper Andén** (`{colors.paper}`): fondo de cada franja de trabajo y pista del scrollbar.
- **Field Ink** (`{colors.ink}`): texto principal.
- **Soft Field Ink** (`{colors.ink-soft}`): apoyo, etiquetas de dato, leyenda del gráfico.
- **Rest Terrace** (`{colors.terrace-rest}`): los dos escalones de la terraza en reposo.
- **Chart Ref** (`{colors.chart-ref}`): línea discontinua de la referencia 27 km.

### Semaphore
- **Level Verde / Ámbar / Rojo** (`{colors.level-verde}`, `{colors.level-amarillo}`, `{colors.level-rojo}`): tinta del chip de nivel (palabra + ícono).
- **Semaphore Red** (`{colors.semaforo-rojo}`): lavado al 12 % de las horas que cruzan el umbral de helada.
- **Telegram Bubble** (`{colors.tg-bubble}`): fondo de la vista previa del aviso.

### Named Rules
**The Orange Telegram Rule.** El naranja de marca pinta la llamada a Telegram. No es tinta de cuerpo ni acento de tarjeta.

**The Semaphore Triple Rule.** Cada nivel lleva tinta de nivel, palabra en español e ícono SVG. El color solo no informa el riesgo.

**The Lime Edge Rule.** El lima marca el andén activo, la selección y el escalón IA. No rellena las franjas de trabajo.

## Typography

**Display Font:** Nunito Sans (con sans-serif)
**Body Font:** Nunito Sans (con sans-serif)
**Label/Mono Font:** Nunito Sans; no hay voz mono.

**Character:** Una sola familia humanista, cargada con `next/font`. El rango sale del peso y de un cambio de tamaño corto (lg → xl en el titular de paso a partir de `sm`).

### Hierarchy
- **Headline** (800, 1.125rem / 1.25rem desde `sm`, 1.555, tracking −0.025em): título del primer andén, «Lugar y cultivo».
- **Title** (800, 1.125rem, 1.555): títulos de diagnóstico y de los andenes siguientes.
- **Metric** (800, 1.25rem en mínimas; 1.5rem en la racha fitosanitaria): cifras de consulta.
- **Body** (400, 0.875rem, 1.625 en párrafos de apoyo; medida 65–70ch): explicación, notas, demo.
- **Label** (700, 0.7rem, tracking 0.025em, mayúsculas): términos del `dl` de helada.

### Named Rules
**The Weight-Not-Scale Rule.** La jerarquía se construye con 700–800 frente a 400–600. No hay un display por encima de 1.5rem en esta superficie.

## Layout

La consulta es una pila de andenes a ancho completo. El contenido vive en un contenedor de 72rem (`max-w-6xl`) con padding lateral de 12 px, 16 px desde `sm`. El primer andén usa padding vertical de 12 px; los andenes siguientes, 16 px.

El ritmo observado es 6–8 px dentro de un grupo (celdas, cultivos), 12 px entre bloques de un andén y 16 px en el salto de dos columnas. A partir de `lg` (1024 px) el primer andén se parte en `minmax(0, 0.92fr)` + `minmax(0, 1.08fr)`: lugar y cultivo a la izquierda, los dos diagnósticos a la derecha. Por debajo, todo apila. Los distritos van en cuatro columnas; los cultivos en una columna y tres desde `sm` (640 px).

La barra de marca envuelve: logo, frase, «Actualizado» y la llamada a Telegram. En celular la llamada baja a una fila propia. El salto al contenido y el `scroll-behavior: smooth` (anulado con `prefers-reduced-motion`) son parte del recorrido.

## Elevation & Depth

El mundo es plano. Los andenes declaran `box-shadow: none`. La profundidad sale del papel sobre nieve, del filete de 1 px de los diagnósticos y de la terraza de dos escalones (4 px + hueco + 4 px). El diálogo de sugerencia es la única superficie que pide sombra: usa el `--shadow` por defecto de Tailwind. El velo del diálogo es `rgb(0 84 12 / 0.45)`.

### Shadow Vocabulary
- **Terrace rest** (`none`; escalones `#b7c6b6` de 4 px): cierre de cada andén.
- **Terrace active** (`none`; escalones `{colors.anden-edge-active}` de 4 px): cierre del diagnóstico de helada.
- **Dialog default** (`0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)`): sombra heredada de Tailwind en el `<dialog>`.

### Named Rules
**The Flat Terrace Rule.** Las franjas de trabajo no se elevan. La terraza dibuja el canto; no hay sombra de reposo ni de hover en el andén.

## Shapes

Los andenes y los diagnósticos son rectángulos a ras, radio 0. Los controles táctiles (celdas, cultivos, botones de 8×12 px) usan radio de 8 px (`0.5rem`). El campo de texto usa 0.55rem; la llamada a Telegram, 0.7rem. El diálogo redondea a 1rem. La burbuja de vista previa corta una esquina: `1rem 1rem 0.3rem 1rem`.

La firma geométrica es la terraza: dos barras de 4 px, la inferior desplazada 1.1rem en el andén y 0.85rem en el diagnóstico activo. El estante IA repite el escalón con un margen izquierdo de 0.85rem y un filete superior lima de 3 px.

Bordes: diagnóstico 1 px `color-mix(in srgb, brand-green-900 16%, white)`; celdas y cultivos en reposo  `color-mix(..., 28%, white)`; campo 1.5 px `color-mix(..., 35%, white)`; banner demo 1 px `color-mix(..., 18%, white)`.

## Components

Controles claros y de campo: relleno verde cuando están activos, borde suave en reposo, llamada naranja solo para Telegram.

### Buttons
- **Shape:** radio 8 px en primario, contorno y fantasma; radio 0.7rem en Telegram.
- **Primary:** fondo Canopy Green, texto Snow, peso 800, padding 8×12 px («Enviar sugerencia»).
- **Telegram:** fondo Harvest Orange, tinta `{colors.telegram-ink}`, peso 800, mínimo 2.75rem, padding 0.65rem 1.05rem. Hover: `filter: brightness(0.96)`.
- **Outline:** borde Canopy Green, peso 800, padding 8×12 px («Copiar mensaje»).
- **Ghost:** sin borde, peso 700, padding 8×12 px («Cerrar»).
- **Text link:** Canopy Green, subrayado con offset 4 px («¿Otro cultivo?»).
- **Focus:** outline 3 px `{colors.focus}`, offset 3 px.

### Chips
- **District cell:** nieve, borde mixto 28 %, radio 8 px, padding 6 px (8 px desde `sm`). Activo (`aria-pressed="true"`): fondo y borde Canopy Green, texto Snow.
- **Crop option:** mismo reposo; activo el mismo relleno verde. Altura mínima 2.5rem. El radio es texto oculto (`sr-only`).
- **Level chip:** inline, gap 0.35rem, peso 800, ícono 20 px, tinta de nivel. Sin pastilla de fondo.

### Cards / Containers
- **Andén:** papel, radio 0, sin sombra, terraza en reposo.
- **Diagnostic:** nieve, filete mixto 16 %, padding 12 px / 16 px desde `sm`. El de helada añade la terraza lima.
- **Shelf:** estante superior con lavado azul 10 %; estante inferior desplazado, lavado lima 18 %, filete lima 3 px.
- **Map placeholder:** lavado azul 8 % sobre nieve, mínimo 7rem, texto centrado.
- **Dialog:** nieve, radio 1rem, padding interno 20 px, ancho `min(28rem, calc(100% - 2rem))`.

### Inputs / Fields
- **Style:** ancho completo, mínimo 2.5rem, nieve, tinta Field Ink, radio 0.55rem, padding 0.45rem 0.7rem, borde 1.5 px mixto 35 %.
- **Focus:** el anillo global de 3 px.
- **Error / Disabled:** no hay tratamiento propio en Fase 1.

### Navigation
Barra Canopy Green, texto Snow. Logo en pozo de nieve con radio 8 px; alto del logo 32 px, 44 px desde `sm`. Frase en Sprout Lime. «Actualizado» en peso 600; la línea UTC-5 en peso 500 al 90 % de opacidad. La llamada a Telegram vive también en esta barra. El enlace de salto es nieve sobre verde y aparece al foco.

### Signature: andén y estante IA
Cada paso es una franja `.anden` con terraza de dos escalones. El diagnóstico de helada lleva la terraza lima y, en su borde inferior, el estante de dos pisos: referencia global 27 km arriba, mínima IA 3 km abajo. Ese escalón es la corrección local hecha forma.

### Signature: gráfico horario
SVG a ancho completo. Temperatura en Canopy Green 2.4 px; humedad en Glacier Blue 2.4 px; referencia 27 km en Chart Ref 1.5 px, trazo 5 4. Horas de helada: Semaphore Red al 12 %. Horas de patógeno: Glacier Blue al 12 %. Leyenda en Label de apoyo con trazos de 2×16 px.

## Do's and Don'ts

### Do:
- **Do** cerrar cada paso de trabajo con la terraza de dos escalones de 4 px sobre papel `{colors.paper}`.
- **Do** pintar el diagnóstico activo y el estante IA con el lima `{colors.anden-edge-active}`.
- **Do** reservar `{colors.brand-orange-500}` para la llamada a Telegram, con tinta `{colors.telegram-ink}`.
- **Do** componer el semáforo con tinta de nivel, palabra e ícono SVG de trazo 2.
- **Do** usar Nunito Sans y construir jerarquía con pesos 700–800.
- **Do** mantener el foco visible: outline 3 px `{colors.focus}`, offset 3 px.
- **Do** teñir la selección con `{colors.brand-lime-300}` sobre `{colors.brand-green-900}` y el caret con Canopy Green.

### Don't:
- **Don't** sustituir las franjas de andén por una grilla de tarjetas iguales con icono, título y texto.
- **Don't** elevar los andenes con sombra; el reposo es `box-shadow: none`.
- **Don't** redondear el andén ni el diagnóstico; el radio 0 es el canto de la terraza.
- **Don't** usar Harvest Orange como color de texto sobre nieve ni como acento de tarjeta.
- **Don't** informar un nivel de semáforo solo con color.
- **Don't** convertir el mapa en el héroe de la consulta; en esta fase es un andén de espera.
- **Don't** introducir una segunda familia tipográfica para el display.
