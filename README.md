# ALLEN

**Tutor educativo con práctica guiada, planes adaptativos y seguimiento del progreso.**

Release estable: **1.2.4**

ALLEN utiliza una misma interfaz para el escritorio local y la aplicación en la nube.
En el escritorio se puede trabajar sin cuenta. La versión en la nube requiere inicio de sesión.

[Historial de cambios](CHANGELOG.md) · [Estado técnico](PLAN.md) · [Pilotos y costos](docs/PILOTO_ALLEN.md)

## Qué contiene este repositorio

| Ruta | Propósito |
| --- | --- |
| `api/` | Entrada de FastAPI en Vercel |
| `supabase/migrations/` | Migraciones del almacenamiento por cuenta |
| `backend/` | FastAPI, SQLite, cursos, aprendizaje, seguridad y licencias |
| `frontend/` | Interfaz compartida de ALLEN |
| `data/library/` | Biblioteca incluida |
| `distribution/` | Build Windows, instalador, Portable y eliminador |
| `tools/` | Herramientas administrativas como License Manager |
| `tests/` | Pruebas Python, E2E y JavaScript |
| `docs/` | Documentación oficial |

## Instalar ALLEN

La forma recomendada para usuarios es el instalador Windows generado por GitHub Actions:

`ALLEN-1.2.4-Setup-Windows-x64.exe`

También existe un Portable:

`ALLEN-1.2.4-Portable-Windows-x64.zip`

**Ninguno requiere Python instalado.**

Consulta [Instalación y primera ejecución](docs/INSTALLATION.md).

## Licencia offline

ALLEN 1.2.4 requiere una licencia firmada para la instalación comercial.

```text
ALLEN muestra Machine ID
        ↓
administrador genera .license
        ↓
ALLEN verifica firma + equipo + fechas
        ↓
aplicación activada
```

La cantidad de perfiles dentro de una instalación no está limitada por la licencia.

La clave privada de emisión **nunca** debe entrar al repositorio ni distribuirse con ALLEN.

Consulta [Licenciamiento offline](docs/LICENSING.md).

## Funciones principales

- Tutor y chat con modelo local opcional.
- Quizzes y ejercicios.
- Flashcards y repaso espaciado.
- Plan Allen.
- Aventuras educativas.
- Biblioteca local.
- Progreso y Evidence of Mastery.
- Teacher Studio.
- Importación PDF/TXT/Markdown.
- Course Quality.
- Question Bank.
- Curriculum Graph.
- Diagnóstico inicial.
- Versionado y Course Diff.
- Exportación/importación `.allenpack`.
- Backups y Recovery.
- Modo Feria.

Consulta [Tutorial completo de uso](docs/USAGE_GUIDE.md).

## Teacher Studio

```text
Material docente
  ↓
Borrador local
  ↓
Teacher Review
  ↓
Course Quality
  ↓
Publicar
  ↓
Curso para estudiantes
```

Consulta [Teacher Studio](docs/TEACHER_STUDIO.md).

## Desarrollo

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
python server.py --open
```

En Windows usa el Python de `.venv\Scripts`.

Pruebas:

```bash
python -m pytest -q
node --test tests/*.mjs
```

Consulta [Guía de desarrollo](docs/DEVELOPMENT.md).

## IA local

ALLEN puede conectarse a un servidor compatible con llama.cpp exclusivamente por loopback, por ejemplo:

`http://127.0.0.1:8080`

ALLEN no incluye modelos GGUF ni los descarga automáticamente.

## Privacidad

La edición local:

- escucha en `127.0.0.1`;
- guarda SQLite localmente por defecto;
- ofrece una copia de respaldo opcional en Supabase, cifrada en el dispositivo y enviada solo cuando el usuario lo solicita;
- no necesita telemetría;
- no publica conversaciones;
- mantiene el modelo local fuera del repositorio.

No subas bases SQLite, modelos, secretos, licencias emitidas o información real de estudiantes.

Consulta [Seguridad](SECURITY.md).

## Aplicación en la nube

Vercel dirige las solicitudes a `api/index.py`. El servidor verifica la identidad
y el rol de la cuenta. Cada solicitud utiliza una copia temporal de SQLite.
Los cambios se guardan cifrados en almacenamiento privado de Supabase.
Las copias temporales no sustituyen un respaldo duradero. La edición local
no migra sus datos automáticamente al iniciar sesión en la nube.

## Documentación

Empieza por [docs/INDEX.md](docs/INDEX.md).

Documentos clave:

- [Instalación](docs/INSTALLATION.md)
- [Tutorial de uso](docs/USAGE_GUIDE.md)
- [Arquitectura](docs/ARCHITECTURE.md)
- [Desarrollo](docs/DEVELOPMENT.md)
- [Licencias](docs/LICENSING.md)
- [Distribución Windows](docs/WINDOWS_DISTRIBUTION.md)
- [Operación y recuperación](docs/OPERATIONS.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Teacher Studio](docs/TEACHER_STUDIO.md)
- [Learning Intelligence](docs/LEARNING_INTELLIGENCE.md)
- [Reliability Core](docs/RELIABILITY_CORE.md)
- [Modo Feria](docs/FAIR_MODE.md)
- [CHANGELOG](CHANGELOG.md)

## Estado de plataforma

Objetivo principal: **Windows 10/11 x64**.

El código fuente puede ejecutarse en Linux para desarrollo, pero la distribución comercial validada se construye para Windows.

---

ALLEN · aprendizaje guiado en el escritorio y en la nube.
