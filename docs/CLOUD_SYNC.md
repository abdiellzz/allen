# Cuenta, datos alojados y copias cifradas

En modo Vercel, Supabase Auth identifica cada cuenta. FastAPI se ejecuta como función ASGI y prepara un SQLite temporal en `/tmp` solo para atender una petición; la base persistente se cifra con AES-256-GCM y vive como objeto privado en Supabase Storage, en una carpeta propia por usuario. La función reserva un bloqueo por cuenta para serializar las peticiones y evita entregar un cambio como correcto si no pudo guardarlo en Supabase. No se usa el disco local como almacenamiento permanente.

En instalaciones de escritorio, el modo normal sigue usando su SQLite local. La cuenta/nube es opcional en escritorio y no cambia ese comportamiento.

## Cuentas y privacidad

- Supabase Auth gestiona correo, contraseña, confirmación de correo y tokens.
- La API valida cada token contra Supabase Auth antes de abrir la base de esa cuenta.
- Cada archivo de base de datos usa un objeto privado cuyo nombre incluye el UUID del propietario. Las políticas de `storage.objects` validan el UUID con `auth.uid()`.
- Los archivos persistentes se cifran en el servidor antes de subirse. La clave AES-256 es un secreto de Vercel; nunca va al navegador ni al repositorio.
- La base SQLite temporal se elimina junto con el entorno efímero de la función. No poner datos de producción en el directorio `/tmp` esperando que persistan.
- La interfaz permite además guardar/restaurar un respaldo manual cifrado con una contraseña que solo conoce el usuario. Esa contraseña no se conserva ni se transmite con el respaldo.
- La función usa un bloqueo con vencimiento por usuario para evitar que dos peticiones sobrescriban simultáneamente su archivo de base.

## Roles cloud

En Vercel no se usa el PIN local de profesor como mecanismo de autorización. Cada solicitud API exige un access token válido de Supabase Auth; la función obtiene el rol desde `app_metadata.allen_role` devuelto por el endpoint verificado de Supabase. No se confía en `user_metadata`, porque el usuario puede modificarlo desde el cliente. Si el rol falta o no es válido, el acceso queda limitado a `student`.

| Rol | Permisos cloud |
| --- | --- |
| `student` | Funciones de aprendizaje y datos de su propia cuenta. |
| `teacher` | Lo anterior, Teacher Studio, Feria, respaldos y recuperación de su propia cuenta. |
| `admin` | Lo anterior y configuración global de esa cuenta (`/api/settings`) y API de sistema. |

La base de datos sigue aislada por UUID de usuario: asignar `teacher` o `admin` **no** concede acceso a los datos de otras cuentas. Todavía no hay organización/clases compartidas ni consola Allen para asignar roles. Para asignar uno, un administrador del proyecto debe usar Supabase Auth Admin API para actualizar `app_metadata`, por ejemplo `{ "allen_role": "teacher" }`; nunca colocar una `service_role` key en el navegador ni en el repositorio. El usuario no puede elevar su rol editando su perfil normal.

En escritorio se conserva el PIN local de profesor. La modificación del rol cloud no desactiva autenticación, aislamiento de datos, autorización de rutas ni cifrado.

## Configuración necesaria en Vercel

Crear estas variables **en el proyecto correcto**:

- `ALLEN_CLOUD_RUNTIME=true`
- `ALLEN_SUPABASE_URL=https://gsuacnbifczkejubiodj.supabase.co`
- `ALLEN_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…` (clave pública, protegida por Auth/RLS)
- `ALLEN_DATABASE_ENCRYPTION_KEY=` una clave aleatoria Base64URL de 32 bytes, como variable `sensitive` de Vercel

No crear ni exponer una `service_role` key. `api/index.py` configura el runtime Python de Vercel y `vercel.json` enruta la aplicación ASGI. El bucket privado, políticas por usuario, tabla/bloqueos y funciones RPC se crean con las migraciones dentro de `supabase/migrations/`.

Supabase Auth exige confirmar el correo. El dominio final de Vercel debe agregarse a `site_url` y `uri_allow_list` cuando se conozca; la configuración actual permite la vista previa y localhost para pruebas.

## Estado

El esquema de Auth/Storage y la lógica de persistencia cifrada están preparados en este proyecto. La publicación no se completa automáticamente: falta configurar las variables sensibles en el proyecto Vercel correcto, desplegar el código de esta rama y probar registro, confirmación, alta/lectura/actualización del archivo en un despliegue real. No dar por productivo el servicio hasta completar esas verificaciones.
