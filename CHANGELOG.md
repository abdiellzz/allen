# Changelog

Todos los cambios relevantes de ALLEN se documentan aquí.

## [Unreleased]

### Limpieza de distribución (2026-12-19)

- Se retiran los instaladores, el empaquetado Portable, el eliminador y los dos
  procesos de compilación para Windows. El código se conserva en el historial.
- El arranque desde fuentes comprueba la identidad del servidor y usa un token de un solo uso.
- El entorno cloud utiliza un directorio temporal privado generado por el sistema.


### Persistencia por cuenta y aprendizaje adaptativo (2026-12-19)

- Se separaron las rutas de estudio y las reglas de autorización cloud.
- Las copias temporales se aíslan por cuenta y se limpian al cerrar. Se evita
  la subida de bases sin cambios tras comprobar el estado de SQLite.
- Plan Allen explica qué tema prioriza según errores, dominio y tarjetas pendientes.
  Las sesiones finalizadas ignoran eventos posteriores y los fallos de guardado se notifican.
- Se recuperaron el resumen de progreso y la navegación con Ctrl+K. Se corrigió
  la superposición que bloqueaba el menú de cuenta.
- Se incorporaron una calculadora de costos y una [guía de pilotos](docs/PILOTO_ALLEN.md).
- Verificación local de la entrega `3ce9c06`: 136 pruebas Python y 45 JavaScript
  aprobadas, incluido el recorrido de Chromium. Transporte cloud simulado en pruebas.
  No se verificaron los servicios de producción ni la capacidad bajo carga.

### Limpieza y depuración profunda (2026-12-03)
- Inicio vuelve a detectar «tengo examen de…» y a enviar la pregunta a Preguntar; se elimina el binding duplicado que ya no se usaba.
- Un `localStorage` dañado (pasos de la libreta) ya no deja la pantalla en blanco.
- Progreso: se restaura el recomendador que faltaba, «1 día» en singular, las materias sin tiempo dejan de aparecer con 0 min y los segundos sueltos muestran «<1 min».
- Método Allen vuelve a renderizar en lugar de caer en el chat.
- Cualquier fallo de render queda contenido: la vista anterior no se pierde y el título enfocado no dibuja un anillo.
- Base de datos: PRAGMAs una sola vez por conexión, `one()` no carga toda la tabla, la semana de progreso se limita a 7 días y se añaden índices para sesiones, quizzes, guardados y conversaciones.
- API: los endpoints de conversaciones y tarjetas validan el perfil antes de tocar datos; los nombres se recortan y ya no se acepta uno en blanco.
- Se eliminan importaciones, módulos y CSS sin uso (`components/continuity.js`, `backend/mobile_tutor.py`, utilidades huérfanas).
- CSP sin excepciones: los últimos `style=` en línea (cometas decorativos y patrones de la portada) pasan a clases CSS.

### Plataforma
- Se elimina por completo la versión para celular y Android. El repositorio, las pruebas, la documentación y la distribución contienen únicamente la aplicación web de escritorio.
- Se elimina también el sitio público estático (`public/`), su configuración y el proyecto de Vercel que lo publicaba. Ya no hay landing, páginas públicas ni una segunda preview: solo queda la herramienta funcional de ALLEN.
- `/` sirve directamente la aplicación de escritorio; ya no redirige a una experiencia separada. El Modo Feria conserva su entrada de escritorio en `/fair`.

### Interfaz y lógica de aprendizaje
- Rediseño de la aplicación de escritorio: navegación más tranquila, inicio centrado en el siguiente paso, práctica sin distracciones y jerarquía visual consistente en claro y oscuro.
- Inicio reorganizado como panel «Hoy»: continuidad, recomendación y repaso en la columna principal; resumen, objetivo diario y sesiones recientes en una columna de apoyo. Se retiran paneles promocionales duplicados.
- Nueva capa `frontend/styles/redesign.css`, con tokens compartidos, superficies sobrias, foco visible y movimiento reducido. La interfaz queda limitada a escritorio.
- Sistema visual compartido para escritorio y Modo Feria: tokens de color, tipografía, espacio, radios, foco y elevación; contraste AA verificado para las parejas críticas.
- Navegación de escritorio con título de página, foco posterior a cambios de ruta y buscador con flechas, `aria-selected`, `aria-activedescendant`, contención de foco y retorno al disparador.
- Investigación aplicada de [Material Design 3](https://m3.material.io/foundations), [Microsoft Fluent 2](https://fluent2.microsoft.design/accessibility), [Shopify Polaris](https://polaris.shopify.com/foundations/foundations/information-architecture), [IBM Carbon](https://carbondesignsystem.com/elements/color/overview/) y [Atlassian Design](https://atlassian.design/foundations/tokens/design-tokens). Criterios y decisiones en `docs/UI_REDESIGN_RESEARCH.md`.

### Seguridad
- Actualiza `pypdf` de 6.19.0 a 6.21.4: `pip-audit` detectaba 18 vulnerabilidades conocidas en la versión fijada. La importación de PDF conserva sus límites y validaciones.

### Corrección de bugs (cacería del 2026-10-11)
- El detector de autolesiones reconoce las frases que escriben los niños («me quiero morir», «me voy a matar»…).
- Borrar un perfil lo elimina también de los snapshots de recuperación.
- «Me llamo Juan y quiero…» ya no renombra el perfil.
- Quizzes: la respuesta comprobada queda fijada; el diagnóstico no repite el examen y se hace una vez; el examen ya no se adivina por la plantilla de los distractores.
- Un curso aprobado sigue aprobado al repasarlo o al publicar una nueva versión; editar un curso publicado publica una versión nueva en vez de despublicarlo.
- Exámenes de más de 10 preguntas y sesiones completadas que se reabrían.
- Respaldos: un único límite de 30 MB para exportar, cifrar y restaurar.
- Licencias: el atraso del reloj no se salta reinstalando, una licencia dañada no bloquea otra y el License Manager no emite renovaciones inválidas.
- Respuestas tipo `1e10000000`, Course Packs mal formados, fechas UTC de SQLite, bloqueo heredado del Modo Feria y doble lanzador.
- Tests que fallaban en Windows o por la noche (zona horaria). Detalle: `docs/BUG_HUNT_2026-10-11.md`.

## [1.2.4] — 2026-10-08

### Seguridad y robustez
- Protege el launcher contra procesos locales que intenten suplantar ALLEN en el puerto 8787.
- Reduce /api/health a una identidad efímera de readiness, sin exponer versión ni metadatos del producto.
- Obliga a configurar el PIN docente antes del primer uso comercial.
- Protege eliminación de perfiles y cambios globales sensibles con sesión docente.
- Añade límites de profundidad, tamaño y complejidad a Course Packs/estructuras importadas.
- Rechaza PDF cifrado y limita texto extraído por página.
- Elimina SQL dinámico evitable detectado por Bandit y documenta únicamente los identificadores dinámicos cerrados por allowlist.
- Añade Bandit SAST y pruebas de material secreto al CI.
- Añade regresiones para secuestro de puerto, primer PIN, privilegios administrativos y estructuras maliciosas.


## [1.2.3] — 2026-10-08

### Segunda auditoría técnica
- Caché de biblioteca local con invalidación por cambios de archivos.
- Course Quality detecta objetivos genéricos y distractores que reutilizan respuestas correctas de otros temas.
- El generador de exámenes deja de usar fragmentos verdaderos de otros temas como opciones incorrectas.
- Nuevas pruebas de regresión para rendimiento y calidad pedagógica.
- Revisión completa de los hallazgos del informe técnico original contra main 1.2.2.


## [1.2.2] — 2026-10-08

### Auditoría y seguridad
- Corrige el launcher distribuido y añade smoke test real del servidor empaquetado.
- Evita exponer respuestas y secretos de evaluaciones a estudiantes antes de enviar respuestas.
- Endurece progreso de cursos, simulacros y examen final contra manipulación desde el cliente.
- Añade autorización docente con PIN protegido por scrypt, sesión HttpOnly, rate limiting y rotación de sesión.
- Aísla Modo Feria de la API principal y exige autorización docente para salir.
- Sustituye el token de apertura reutilizable por un token de un solo uso.
- Cifra backups exportados con AES-256-GCM y scrypt; bloquea exportación JSON sin cifrar en builds distribuidos.
- Protege la clave privada del License Manager con PEM cifrado y herramienta de migración.
- Refuerza Machine ID manteniendo compatibilidad con licencias 1.2.x existentes.

### Fiabilidad e integridad
- Incluye conversaciones y estados en backup/restore y valida esquema y claves foráneas.
- Centraliza timestamps UTC y día pedagógico según la zona horaria local.
- Activa WAL y synchronous=NORMAL en SQLite.
- Hace atómicas la revisión/publicación de cursos y el envío del examen final.
- Limita planes de estudio a 365 días y deduplica telemetría de estudio repetida.
- Corrige errores de CSP, Tarjetas y estilos dinámicos.

### Calidad
- Añade compileall y Ruff para detectar sintaxis/nombres indefinidos antes de Playwright.
- Amplía regresiones para licencias, backups cifrados, roles docentes, timezone, progreso, CSP y launcher.
- Verifica instalador/portable y License Manager en GitHub Actions.


## [1.2.1] — 2026-10-07

### Seguridad
- Protege la API local con un secreto efímero por ejecución y cookie HttpOnly/SameSite=Strict.
- Verifica criptográficamente la licencia anterior antes de renovarla en License Manager.
- Actualiza pypdf a 6.19.0 y cryptography a 50.0.2.
- Añade pip-audit a CI y Dependabot semanal.
- Fija GitHub Actions a SHAs inmutables y limita GITHUB_TOKEN a lectura.
- Endurece permisos del PEM privado en Linux/macOS.
- Añade cabeceras COOP/CORP, X-Frame-Options y Permissions-Policy.


### Repositorio y documentación
- Limpieza de scripts raíz obsoletos anteriores a la distribución 1.2.0.
- Documentación reorganizada bajo `docs/`.
- Nuevas guías de instalación, arquitectura, desarrollo, operación, releases y troubleshooting.
- Tutorial operativo ampliado para License Manager en Windows y Linux.
- Workflow de tests simplificado a `main` y pull requests.
- Reglas de higiene para impedir secretos, licencias emitidas y artefactos generados.
- Prueba automática de estructura/documentación del repositorio.

## [1.2.0] — 2026-10-07

### Licencias offline
- Activación obligatoria mediante archivo `.license` firmado con Ed25519.
- La instalación muestra un Machine ID estable y privado.
- Cada licencia queda vinculada a un Machine ID específico.
- Fechas de inicio y vencimiento firmadas: reinstalar ALLEN no reinicia la licencia.
- Renovación mediante un nuevo archivo sin reinstalar ni perder datos.
- Detección básica de retroceso del reloj del sistema.
- Perfiles, estudiantes y profesores sin límite por instalación.
- Nuevo panel de licencia en Configuración.
- Nuevo ALLEN License Manager privado para crear y renovar licencias.
- La clave privada no se incluye en ALLEN ni en el repositorio.

## [1.1.1] — 2026-10-07

### Eliminación completa
- Nuevo archivo `Eliminar ALLEN completamente.bat` incluido en el Portable y el instalador.
- Confirmación explícita escribiendo `BORRAR` antes de eliminar datos.
- Elimina instalación, perfiles, progreso, SQLite, backups, snapshots, configuración local, accesos directos y temporales propios de ALLEN.
- Ejecuta primero el desinstalador oficial cuando existe para limpiar correctamente el registro de Windows.
- El portable elimina también su propia carpeta y `ALLEN-Data`.
- No elimina modelos GGUF ni instalaciones externas de llama.cpp.


## [1.1.0] — 2026-10-07

### Distribución Windows
- Nuevo ejecutable empaquetado con runtime propio mediante PyInstaller.
- Nuevo paquete Portable para Windows x64; los datos viven en `ALLEN-Data` junto a la aplicación.
- Nuevo instalador por usuario con Inno Setup, accesos directos y desinstalador.
- El instalador conserva perfiles, progreso y backups en `%LOCALAPPDATA%\ALLEN` al desinstalar.
- Launcher gráfico con acciones para abrir y cerrar ALLEN sin depender de una consola.
- Nuevo workflow de GitHub Actions que construye y publica ambos artefactos.
- Self-test del ejecutable empaquetado antes de generar los paquetes.


## [1.0.0] — 2026-10-07

Primera versión estable de ALLEN.

### Experiencia de aprendizaje
- Tutor educativo local y privado en español.
- Plan Allen, Aventuras, Quizzes, Flashcards, Biblioteca y Simulacro.
- Continuidad de aprendizaje y recomendaciones locales.
- Cursos con diagnóstico inicial, rutas guiadas y Evidence of Mastery.
- Repaso espaciado por tema y progreso persistente.
- Learning Journey gráfico por unidad.
- Dashboard de progreso con mastery, tiempo activo, materias y actividad reciente.

### Teacher Studio
- Importación de PDF, TXT y Markdown.
- Revisión explícita antes de publicar.
- Course Quality, Curriculum Graph y Question Bank.
- Teacher Analytics.
- Course Packs portables.
- Versionado de cursos, historial y Course Diff con conservación de progreso.

### Fiabilidad y privacidad
- SQLite local con migraciones versionadas.
- Snapshots rotativos y Recovery local.
- Backups exportables e importables.
- Sin cuentas obligatorias ni APIs de pago.
- Modelo local opcional mediante llama.cpp/GGUF.
- CSP, TrustedHost, protección de acciones con token local y límites de tamaño.

### Interfaz
- Modos Estudiante y Profesor.
- Home con continuidad, recomendaciones y mastery explicable.
- Command Palette con Ctrl/Cmd + K.
- Dark mode persistente.
- Composición de escritorio verificada en 1920×1080, 1440×900 y 1366×768.
- Estados de carga con skeletons, errores recuperables, empty states y focus-visible.
- Respeto a prefers-reduced-motion.

### Calidad
- Suite frontend con Node test.
- Suite Python y pruebas E2E con Playwright.
- Flujos E2E de cursos, Teacher Studio, versionado, diagnóstico, Recovery, búsqueda y tema.
