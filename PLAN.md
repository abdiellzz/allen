# ALLEN — Plan técnico por fases

**Estado al 19 de diciembre de 2026.** Primera entrega implementada sobre `885a925`.
Consulta el [historial de cambios](CHANGELOG.md) para ver qué se probó.
Siguen pendientes la validación con servicios reales, la carga concurrente,
la recuperación remota y los pilotos comerciales. La evaluación inicial que
sigue se conserva como referencia histórica.

**Fecha de revisión:** 19 de diciembre de 2026
**Base del informe:** revisión fechada el 19 de diciembre de 2026, que evaluó `main` en `58226db`.
**Estado contrastado:** rama activa en `af49960`; incluye cambios cloud y de autenticación posteriores a la base del informe.

## 1. Objetivo y reglas de ejecución

Convertir ALLEN en un producto educativo mantenible, seguro y verificable, conservando su identidad visual, el valor pedagógico y los datos de las personas usuarias. La dirección cloud-first concuerda con la instrucción previa de que Allen deje de funcionar como producto exclusivamente local; la migración de datos y la retirada de rutas antiguas no se harán sin inventario, respaldo comprobado y autorización.

Reglas:

- Trabajar por cambios pequeños, reversibles y con pruebas de regresión; no hacer una reescritura total.
- No borrar ni sobrescribir datos, funcionalidades o pruebas para hacer pasar una comprobación.
- No desplegar, cambiar credenciales, tratar datos reales ni contratar servicios sin autorización explícita.
- No confiar en permisos enviados por el navegador; comprobar cada operación y cada recurso en el servidor.
- No declarar que una función, migración o despliegue funciona hasta tener evidencia repetible.
- Mantener informes y mensajes al cliente sin nombres de proveedores ni detalles sensibles de implementación.

## 2. Contraste del informe con la rama actual

| Hallazgo del informe | Evidencia comprobada en la rama actual | Evaluación y prioridad |
| --- | --- | --- |
| La ejecución histórica en `main` tenía la suite Python en rojo. | El registro indicado corresponde al commit base `58226db`; el job Python falló y el job JavaScript pasó. La descarga de los registros detallados no estuvo disponible en esta revisión. La prueba de pausa de sesión señalada por el informe pasa al ejecutarla de forma aislada en el código actual (1 pasada). | **P0 — parcialmente corroborado.** No asumir que la causa histórica sigue abierta. Reproducir con el entorno completo y conservar la prueba. |
| La prueba de galería móvil fallaba al verificar imágenes. | La versión móvil y esa prueba no están en el árbol rastreado de la rama actual; fueron retiradas en la limpieza que antecede a esta rama. El informe está describiendo un producto distinto del que hoy contiene la rama. No es posible reproducir la aserción contra el código actual. | **P0 — no aplicable sin decisión de alcance.** No restaurar ni volver a eliminar esta experiencia sin confirmar si debe formar parte del producto futuro. |
| El PIN docente local impedía el primer uso cloud. | La rama ya separa el flujo cloud del PIN local y añade comprobaciones de rol para ciertas rutas. El PIN continúa en la edición de escritorio. La autorización cloud actual cubre rutas docentes, respaldos y administración, pero no resuelve roles institucionales, grupos/clases compartidos ni una consola de asignación. | **P0 — corrección parcial presente; autorización institucional incompleta.** Añadir pruebas negativas y definir el modelo organizativo antes de ampliar permisos. |
| Backend y frontend concentran demasiadas responsabilidades. | `backend/app.py` tiene 1.721 líneas y unas 105 rutas. `frontend/app.js` ocupa unos 135 KB. La cifra del informe para el backend (1.519 líneas) es anterior a los cambios cloud. | **P1 — confirmado.** Modularizar incrementalmente cuando los contratos actuales estén cubiertos por pruebas. |
| La propuesta cloud todavía no demostraba persistencia ni una arquitectura escalable. | La rama ya contiene persistencia cloud cifrada por cuenta y bloqueo de escritura. Sin embargo, cada solicitud carga y vuelve a guardar una base SQLite completa por cuenta; hay un límite de archivo de 50 MB y serialización por cuenta. No hay en las pruebas de este entorno evidencia de carga, disponibilidad sostenida ni restauración real tras reinicio del servicio. Los datos permanecen aislados por cuenta individual; no hay pertenencia a institución, clase o curso entre cuentas. | **P0/P1 — progreso real, escalabilidad y colaboración sin demostrar.** Medir el comportamiento y aprobar el destino de datos antes de cambiarlo. |
| El tutor móvil no ofrecía generación abierta y el informe pedía transparencia. | El tutor móvil ya no forma parte de la rama rastreada. El código de escritorio aún incluye textos y estados relativos a modelo local; no hay evidencia de que esa capacidad esté disponible para una sesión alojada. | **P1 — alcance y promesas de producto por definir.** No anunciar tutor generativo cloud ni eliminar alternativas guiadas hasta comprobar capacidad y calidad. |
| La seguridad local no basta para menores y uso multiinstitución. | Existe una base de controles y pruebas de seguridad, y la rama introduce autenticación cloud por cuenta. La revisión actual no demuestra acceso cruzado institucional, asignación de roles dentro del producto, recuperación/revocación completa de sesiones, límites de abuso en todos los endpoints, ni una restauración cloud real. | **P0/P1 — quedan verificaciones críticas.** Evaluación de amenazas y pruebas de aislamiento antes de uso institucional. No se afirma certificación. |
| La experiencia debe mantener marca, accesibilidad, rendimiento y estados de error. | El informe propone medición, pero no aporta métricas de descarga, tiempos, dispositivos reales ni resultados pedagógicos. La rama cuenta con varias capas visuales y pruebas estáticas; no se verificó la interfaz alojada en navegador durante esta auditoría. | **P1 — evidencia insuficiente.** Crear línea base visual, accesible y de rendimiento antes de optimizar. |
| La viabilidad comercial necesita validación, no más menús. | No se encontró evidencia en los artefactos revisados de un piloto institucional, línea base de aprendizaje, ahorro docente o disposición a pagar. | **P2 — hipótesis sin validar.** Entrevistas/piloto y métricas consentidas antes de fijar planes o promesas comerciales. |

### Evidencia de pruebas local de esta revisión

- `pytest -q` no llegó a completar la recolección: el entorno de esta sesión carece de `tkinter` y de Playwright. No equivale a una suite Python completa fallida ni aprobada.
- La prueba de regresión de sesión indicada en el informe pasó al aislarla con una sustitución temporal del módulo de interfaz ausente en el entorno de pruebas; el código del repositorio no se modificó para ello. El resultado no sustituye a la ejecución completa de CI.
- Las pruebas Python que sí pudieron recolectarse: **105 pasaron** en la última ejecución de esta rama.
- La suite JavaScript completa: **24 pasaron y 11 fallaron**. Los fallos actuales incluyen imports a `frontend/components/continuity.js` que no existe en la rama, aserciones sobre comportamientos visuales/exportaciones que no están en el código actual y una expectativa antigua incompatible con la configuración cloud presente. Debe determinarse por caso si falta una capacidad o si la prueba quedó desactualizada; no eliminar ni relajar pruebas sin análisis.
- Las dos pruebas de sincronización cloud pasaron en la ejecución dirigida. La compilación Python pasó.
- No se pudo ejecutar en este entorno el análisis estático, el análisis de dependencias ni las pruebas de escritorio completas: las herramientas requeridas no están instaladas. El último registro histórico confirmó esos pasos antes del fallo de pytest, pero no constituye evidencia para la revisión actual.
- La rama contiene una corrección de enrutamiento que conserva la ruta original al servir página, estilos y API; las pruebas locales para esos recorridos pasan. Esto no es una comprobación visual real del sitio alojado.

## 3. Plan de implementación

### Fase 1 — Recuperar un baseline confiable y el recorrido de inicio (P0)

**Acciones**
1. Instalar el conjunto de pruebas declarado por el repositorio en un entorno reproducible y ejecutar CI completo sin exclusiones.
2. Investigar uno por uno los 11 fallos JavaScript y clasificar: regresión funcional, contrato cambiado o prueba obsoleta. Actualizar solo después de documentar la correspondencia entre prueba y capacidad.
3. Ejecutar recorridos de navegador con base sintética: primera visita, alta/inicio de sesión, primer perfil, aprendizaje, error de conexión, recarga y salida; probar también rutas de estilos, módulos y API.
4. Verificar los roles `student`, `teacher` y `admin` desde el servidor con pruebas positivas y negativas. Confirmar que una persona estudiante puede empezar sin entrar a administración y que la interfaz no le ofrece acciones que serán rechazadas.
5. Registrar el estado de cada despliegue y hacer una prueba real solo con autorización del responsable; no publicar una corrección si sus comprobaciones previas fallan.

**Dependencias:** entorno de QA reproducible; cuentas de prueba sintéticas; decisión sobre si la experiencia móvil retirada vuelve a ser alcance de producto.
**Riesgos:** confundir una prueba heredada con una regresión real; dejar sin cobertura una función eliminada en la rama; que la instalación de dependencias falte en CI.
**Aceptación:** suites completas verdes sin skips; prueba de navegador del primer uso; página, estilos, módulos y API reciben contenido del tipo esperado; primer acceso no devuelve error de PIN; estudiante sin privilegios no puede ejecutar operaciones docentes ni administrativas; evidencia archivada sin datos personales.

### Fase 2 — Identidad, permisos y límites de cuenta (P0)

**Acciones**
1. Especificar el modelo de identidad: estudiante, docente, administrador institucional y operador; diferenciar cuentas personales, instituciones, clases, cursos y perfiles educativos.
2. Definir relaciones y propiedad de cada recurso. Validar en cada lectura y escritura la relación entre persona, institución, curso y perfil; no basta con filtrar por un ID proporcionado por el cliente.
3. Diseñar asignación, revocación, recuperación y caducidad de sesiones, con privilegio mínimo y registro de auditoría sin contenido de conversaciones ni datos de menores.
4. Cubrir intentos entre cuentas e instituciones con pruebas negativas, incluidas exportaciones, respaldos, importaciones y administración de cursos.
5. Documentar el proceso inicial para crear la primera cuenta administradora y recuperar acceso, sin incorporar secretos al cliente.

**Dependencias:** decisión de producto sobre las instituciones y los actores que pueden invitar usuarios; evaluación de privacidad aplicable.
**Riesgos:** elevar permisos por error; convertir perfiles educativos en cuentas sin necesidad; hacer visibles datos entre instituciones; bloquear una cuenta sin ruta de recuperación.
**Aceptación:** matriz de permisos aprobada; ninguna operación permite leer o cambiar datos ajenos; rol desconocido queda con permiso mínimo; se prueban revocación y recuperación; los registros no contienen identificadores o contenido sensibles innecesarios.

### Fase 3 — Datos, migración y continuidad (P0/P1)

**Acciones**
1. Inventariar bases locales, copias cifradas, esquemas y formatos de importación; crear datos sintéticos representativos sin cargar datos reales.
2. Definir un flujo de migración validado, repetible e idempotente desde las bases existentes hacia cuentas cloud; preservar IDs y relaciones cuando sea seguro, reportar conflictos y no sobrescribir en silencio.
3. Probar respaldo, restauración y recuperación tras interrupción y cambio de dispositivo; documentar cómo verificar una restauración.
4. Medir tamaño de base, latencia y contención del guardado integral actual. Comparar opciones de persistencia duradera y recuperación con estimación de costo y operación.
5. Presentar la arquitectura objetivo y un ensayo de migración/rollback. Cualquier cambio destructivo, eliminación de almacenamiento anterior o uso de datos reales requiere autorización separada.

**Dependencias:** aprobación del modelo de cuenta/institución; acceso autorizado a un conjunto de prueba; arquitectura objetivo aprobada.
**Riesgos:** pérdida o duplicación de progreso; colisiones entre perfiles; datos cifrados sin recuperación de clave; bloqueos o escrituras incompletas; costes variables.
**Aceptación:** migración repetida no duplica datos; conteos y relaciones coinciden; backup se restaura en un entorno limpio; no se anuncia continuidad entre dispositivos hasta probarla; plan de rollback ensayado con datos sintéticos.

### Fase 4 — Modularidad y rendimiento sin reescritura total (P1)

**Acciones**
1. Extraer primero dominios pequeños del backend (cuentas/permisos, perfiles, aprendizaje, cursos y administración), conservando rutas y contratos existentes.
2. Separar en el frontend navegación, sesión/estado, pantallas y adaptadores de API; mantener identidad visual y compatibilidad de enlaces.
3. Establecer un catálogo de contratos y tipos de datos compartidos; eliminar duplicación solo después de pruebas de paridad.
4. Medir carga inicial, solicitudes, tamaño de recursos, memoria y tiempos de las rutas más usadas; optimizar el cuello de botella medido, no por intuición.
5. Reemplazar el guardado integral por solicitud solo tras comparar disponibilidad, consistencia, costo y capacidad de recuperación con arquitectura aprobada.

**Dependencias:** Fases 1–3 aprobadas; suites estables; pruebas de contrato y rendimiento de referencia.
**Riesgos:** regresiones de integración; migraciones incompatibles; aumento de complejidad por modularizar sin límites claros; costos de operación.
**Aceptación:** módulos con dependencias explícitas; contratos estables; no se pierden capacidades; pruebas de dominio y de recorrido completas; mejoras de rendimiento medidas frente a la línea base; plan de reversión por cambio.

### Fase 5 — Aprendizaje, accesibilidad y confianza (P1/P2)

**Acciones**
1. Mapear la experiencia esencial como diagnóstico → explicación → práctica → comprobación → recomendación de repaso, manteniendo las demás herramientas existentes.
2. Revisar accesibilidad por teclado, foco, contraste, lectores de pantalla, lenguaje y estados de carga/error/vacío.
3. Mantener explícitos los límites del tutor guiado y del generativo; si se evalúa una modalidad generativa, probar exactitud, seguridad educativa, fundamentación, coste y escalamiento humano antes de habilitarla.
4. Definir con docentes ejercicios equivalentes antes/después y mediciones agregadas mínimas; no usar puntos manipulables como calificación oficial.
5. Ejecutar un piloto institucional pequeño y consentido solo después de las fases de seguridad y privacidad; no instrumentar datos de menores sin aprobación adecuada.

**Dependencias:** resultados de pruebas de seguridad y privacidad; participación voluntaria de docentes; autorización para cualquier piloto.
**Riesgos:** gamificación que no mide aprendizaje; sesgos o respuestas dañinas; recopilación excesiva; atribuir mejoras sin método válido.
**Aceptación:** recorrido comprensible y accesible; límites del tutor visibles; línea base aprobada antes de fijar metas; evaluación pedagógica documentada; no se publican resultados sin evidencia suficiente.

### Fase 6 — Preparación operativa y comercial (P1/P2)

**Acciones**
1. Asegurar comprobaciones obligatorias en integración: pruebas, revisión estática, dependencias, secretos, políticas de rama y aprobación humana.
2. Definir telemetría mínima, alertas, límites de abuso y retención; omitir contenido educativo y datos identificables de logs.
3. Practicar respaldo/restauración, respuesta a incidentes, rotación de secretos y recuperación de cuentas.
4. Elaborar matriz de costos, soporte y capacidad usando mediciones reales. Presentar cualquier servicio de pago por separado para aprobación previa.
5. Validar el caso de uso con instituciones de Panamá/Latinoamérica antes de fijar precios o prometer escalabilidad, precisión o resultados.

**Dependencias:** Fases 1–5; responsable operativo; presupuesto aprobado si se requiere.
**Riesgos:** falsa sensación de seguridad por análisis automatizado; gastos inesperados; problemas legales o de protección de menores; publicar sin capacidad de soporte.
**Aceptación:** CI obligatorio y revisado; respuesta y restauración ensayadas; presupuesto/costos aprobados; riesgos residuales publicados internamente; métricas de piloto y disposición a pagar sustentadas en evidencia.

## 4. Decisiones que requieren aprobación

Antes de empezar cambios estructurales, confirmar:

1. **Alcance de dispositivos:** la edición móvil y sus pruebas aparecen en la base histórica, pero no en la rama actual. ¿Se deben recuperar como parte del producto cloud-first o se mantiene el alcance actual de una sola interfaz?
2. **Modelo institucional:** ¿ALLEN debe admitir cuentas individuales solamente, o instituciones con docentes, clases y estudiantes compartidos? El informe propone acceso multiinstitución; la rama actual aún no lo ofrece.
3. **Migración de datos:** autorizar el diseño y ensayo con datos sintéticos. La migración de datos reales y la eliminación de copias antiguas se pedirán aparte y no se harán sin autorización.
4. **Infraestructura y costos:** aprobar primero una comparación sin compras. No contratar ni habilitar servicios de pago sin autorización explícita.
5. **Publicación:** autorizar por separado cualquier despliegue o cambio de producción. Las pruebas locales no equivalen a validación real del sitio.

## 5. Siguiente paso

Revisar este plan y responder con las decisiones de la sección 4. Con aprobación, la primera implementación será la **Fase 1**, limitada a reproducir, clasificar y corregir la estabilidad del recorrido de inicio, con pruebas antes y después. No se iniciará una reestructuración amplia ni una migración de datos hasta que se aprueben sus dependencias y criterios.
