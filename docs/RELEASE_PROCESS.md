# Proceso de release

## 1. Preparación

Confirma que `main` está verde.

Ejecuta localmente:

```bash
python -m pytest -q
node --test tests/*.mjs
```

## 2. Versión

Actualiza de forma coherente:

- `VERSION`;
- `backend/version.py`;
- `tests/test_release_version.py`;
- `CHANGELOG.md`;
- documento de release si es una release significativa.

## 3. Documentación

Revisa:

- README;
- docs/INDEX.md;
- instalación;
- licensing;
- distribución;
- troubleshooting.

No publiques instrucciones de una versión anterior como si fueran actuales.

## 4. Seguridad

Comprueba que no existan:

- `license_private_key.pem`;
- `*.license`;
- SQLite reales;
- GGUF;
- tokens;
- backups;
- documentos privados.

## 5. PR

Usa una rama de release o feature. No mezcles hasta que CI esté verde.

## 6. Verificación web

Comprueba ambos trabajos de tests y revisa la vista previa de la aplicación.
Con una cuenta de ensayo, valida acceso, aislamiento de perfiles, guardado,
recarga, recuperación y cierre de sesión. Registra la revisión probada y
conserva la última versión funcional para una reversión.
