"""Vercel ASGI entry point. Durable per-account data is stored in Supabase Storage."""
import os

os.environ.setdefault('ALLEN_CLOUD_RUNTIME', 'true')
os.environ.setdefault('ALLEN_DATA_ROOT', '/tmp/allen-runtime')
os.environ.setdefault('ALLEN_DB_PATH', '/tmp/allen-runtime/bootstrap.sqlite3')

from backend.app import app  # noqa: E402
