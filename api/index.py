"""Vercel ASGI entry point. Durable per-account data is stored in Supabase Storage."""
import os
import tempfile
from pathlib import Path

os.environ.setdefault('ALLEN_CLOUD_RUNTIME', 'true')
_runtime = tempfile.TemporaryDirectory(prefix='allen-runtime-')
os.environ.setdefault('ALLEN_DATA_ROOT', _runtime.name)
os.environ.setdefault('ALLEN_DB_PATH', str(Path(_runtime.name) / 'bootstrap.sqlite3'))

from backend.app import app  # noqa: E402
