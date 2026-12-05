# ALLEN — investigación y rediseño de interfaces

Fecha: 4 de diciembre de 2026.

## Objetivo

Repensar la experiencia completa de ALLEN —aplicación de escritorio y Modo Feria— sin cambiar su propuesta central: aprender localmente, con privacidad, sin presión y con un siguiente paso claro.

No se copia la apariencia de una empresa. Se adoptan prácticas repetidas en sistemas de diseño maduros y se adaptan al contexto educativo de ALLEN.

## Qué hacen las empresas y qué adopta ALLEN

| Fuente | Práctica observada | Decisión aplicada |
|---|---|---|
| [Material Design 3 — Foundations](https://m3.material.io/foundations) y [color roles](https://m3.material.io/styles/color/roles) | Los tokens nombran decisiones; los roles de color separan superficies, acciones, errores y contenido. Las parejas de color se diseñan para conservar contraste en temas claros y oscuros. | `frontend/styles/tokens.css` define roles compartidos (`canvas`, `surface`, `brand`, `accent`, `danger`, `on-brand`) y no una paleta distinta por pantalla. |
| [Microsoft Fluent 2 — Accessibility](https://fluent2.microsoft.design/accessibility) | WCAG AA, jerarquía semántica, foco visible y administrado, retorno del foco al cerrar diálogos, reflujo hasta 400 % y contenido que llega a 320 px. | Foco visible común, navegación con título de página, foco posterior a cambios de ruta, trampa de foco en el buscador, retorno al disparador y objetivos táctiles de al menos 44 px. |
| [Microsoft Fluent 2 — Navigation](https://fluent2.microsoft.design/components/web/react/core/nav/usage) | La navegación debe ser breve, orientada a tareas y predecible; la búsqueda no sustituye una estructura coherente. | La aplicación agrupa por Aprender, Practicar y Progreso; las acciones secundarias quedan en menús o pantallas específicas. |
| [Shopify Polaris — Information architecture](https://polaris.shopify.com/foundations/foundations/information-architecture) | Navegación estructural, asociativa y utilitaria; divulgación progresiva para no cargar decisiones de una vez. | Inicio responde “qué hago ahora”; “Más formas de aprender” y los detalles avanzados se abren bajo demanda; filtros y ajustes no compiten con la lección. |
| [Shopify Polaris — Color](https://polaris.shopify.com/foundations/design/colors) y [contenido](https://polaris.shopify.com/foundations/content/help-documentation) | El color comunica estado, no decora; el texto debe ser directo, humano y centrado en la siguiente acción. | Verde para continuidad/éxito, naranja para foco y acción destacada, rojo para error; títulos y botones orientados a tareas; menos texto promocional. |
| [IBM Carbon — Color](https://carbondesignsystem.com/elements/color/overview/) y [Buttons](https://www.carbondesignsystem.com/building-blocks/core/components/button/guidelines) | Los tokens de interacción tienen roles; el foco exige 3:1; una acción primaria domina cada pantalla. | Un CTA principal por región, botones secundarios de menor énfasis, foco con color y grosor consistentes, estados de selección que no dependen solo del color. |
| [Atlassian — Design tokens](https://atlassian.design/foundations/tokens/design-tokens), [spacing](https://atlassian.design/foundations/spacing) y [elevation](https://atlassian.design/foundations/elevation) | Los tokens son la fuente de verdad; una escala de espacio produce ritmo; elevación y superficies cambian también en modo oscuro. | Escala 4/8 px, radios y sombras compartidos, bordes para superficies planas, sombras reservadas para overlays y elementos realmente elevados. |

## Diagnóstico previo

1. **Fragmentación visual.** Escritorio y Feria usaban verdes, naranjas, fondos, radios y sombras diferentes.
2. **Jerarquía desigual.** Algunas pantallas mostraban varias acciones con el mismo peso; otras centraban casi todo el texto aunque la tarea pedía lectura y comparación.
3. **Navegación con semántica incompleta.** El buscador de escritorio no retenía el foco ni permitía recorrer resultados con flechas.
4. **Cambios de ruta poco anunciados.** El contenido cambiaba, pero el título del documento y el foco no siempre reflejaban la nueva página.
5. **Temas y accesibilidad superpuestos.** Los overrides de alto contraste, oscuro, reducción de movimiento y texto grande existían, pero no partían de los mismos roles.

## Sistema resultante

- **Una fuente de tokens:** `frontend/styles/tokens.css`, compartida por la aplicación y el Modo Feria.
- **Color con propósito:** verde bosque = marca/continuidad; naranja = acción/foco; rojo = error; superficies neutras = lectura. El modo oscuro y el alto contraste conservan los mismos roles.
- **Ritmo espacial:** múltiplos de 4 px, con 8 px como unidad de layout; tarjetas y controles no inventan separaciones arbitrarias.
- **Jerarquía:** un siguiente paso dominante, resúmenes secundarios, detalle bajo demanda.
- **Tipografía:** una sola familia de sistema, títulos compactos, cuerpo legible y textos de apoyo sin competir con la acción.
- **Interacción:** foco visible, objetivos táctiles amplios, movimiento breve y desactivable, navegación por teclado.
- **Escritorio:** navegación lateral persistente, sesión sin navegación competidora y una anchura mínima estable para evitar reflujos de una interfaz táctil.

## Lógica de navegación revisada

### Escritorio

- Cada ruta actualiza `document.title`.
- La navegación por hash mueve el foco al encabezado de la página sólo cuando el cambio proviene de una acción de navegación; los refrescos internos no roban foco.
- El buscador (`Ctrl/Cmd+K`) retiene Tab dentro del diálogo, permite ArrowUp/ArrowDown/Home/End, marca la opción activa con `aria-selected`, abre con Enter y devuelve el foco al disparador.
- Escape cierra el diálogo y limpia su estado.
- Los grupos de navegación mantienen `aria-current=page` en la sección real aunque una subpágina (por ejemplo, Matemáticas) se agrupe bajo Practicar.

## Validación

- Contraste de parejas críticas de tokens mediante script automatizado.
- Pruebas estáticas de cobertura de tokens, navegación por teclado y metadatos.
- Suite Python y Node existente.
- `compileall`, Ruff y Bandit cuando haya cambios de Python o de seguridad.
- Las pruebas E2E con navegador sólo se reportan como ejecutadas si Chromium está disponible; no se sustituyen por inspección estática.

## Límites de esta iteración

La arquitectura de aprendizaje, los formatos de datos y los flujos educativos se conservan. La mejora de lógica se concentra en navegación, foco, estado de menús, metadatos y presentación de acciones; no se reemplazan los motores de recomendación ni el almacenamiento local.