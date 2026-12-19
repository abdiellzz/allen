"""Per-account persistence for the Vercel runtime.

SQLite is used only as a request workspace in /tmp; durable state lives in a
private Supabase Storage object owned by the authenticated account.
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import logging
from contextlib import closing
import os
import sqlite3
import tempfile
from functools import lru_cache
import time
import uuid
from contextvars import ContextVar
from pathlib import Path

import httpx
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ACTIVE_DB_PATH: ContextVar[Path | None] = ContextVar('allen_active_db_path', default=None)


@lru_cache(maxsize=1)
def _workspace_root() -> tempfile.TemporaryDirectory:
    """Private, process-scoped root for account files and temporary snapshots."""
    return tempfile.TemporaryDirectory(prefix='allen-cloud-')


def enabled() -> bool:
    return os.environ.get('ALLEN_CLOUD_RUNTIME', '').lower() in {'1', 'true', 'yes'}


def _settings() -> tuple[str, str, bytes]:
    url = os.environ.get('ALLEN_SUPABASE_URL', '').rstrip('/')
    key = os.environ.get('ALLEN_SUPABASE_PUBLISHABLE_KEY', '')
    encoded = os.environ.get('ALLEN_DATABASE_ENCRYPTION_KEY', '')
    try:
        encryption_key = base64.urlsafe_b64decode(encoded + '=' * (-len(encoded) % 4))
    except (ValueError, TypeError):
        encryption_key = b''
    if not url.startswith('https://') or not key.startswith('sb_publishable_'):
        raise RuntimeError('Cloud runtime is missing Supabase public configuration.')
    if len(encryption_key) != 32:
        raise RuntimeError('Cloud runtime is missing its 256-bit database encryption key.')
    return url, key, encryption_key


class AccountDatabase:
    def __init__(self, user_id: str, access_token: str, path: Path, client: httpx.AsyncClient):
        self.user_id = user_id
        self.access_token = access_token
        self.path = path
        self.client = client
        self.url, self.key, self.encryption_key = _settings()
        self.lock_token = str(uuid.uuid4())
        self._saved_digest = None
        self.existed = False
        self.locked = False

    @property
    def headers(self) -> dict[str, str]:
        return {
            'apikey': self.key,
            'Authorization': f'Bearer {self.access_token}',
        }

    async def acquire(self, timeout: float = 20.0) -> None:
        deadline = time.monotonic() + timeout
        while True:
            response = await self.client.post(
                f'{self.url}/rest/v1/rpc/claim_account_database_lock',
                headers={**self.headers, 'Content-Type': 'application/json'},
                json={'p_token': self.lock_token},
            )
            if response.is_error:
                raise RuntimeError('Supabase could not reserve this account database.')
            if response.json() is True:
                self.locked = True
                return
            if time.monotonic() >= deadline:
                raise TimeoutError('This account is being used in another request. Try again shortly.')
            await asyncio.sleep(0.35)

    async def release(self) -> None:
        if not self.locked:
            return
        try:
            await self.client.post(
                f'{self.url}/rest/v1/rpc/release_account_database_lock',
                headers={**self.headers, 'Content-Type': 'application/json'},
                json={'p_token': self.lock_token},
            )
        finally:
            self.locked = False

    async def load(self) -> bool:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        object_path = f'{self.user_id}/allen.sqlite3.enc'
        response = await self.client.get(
            f'{self.url}/storage/v1/object/authenticated/allen-account-databases/{object_path}',
            headers=self.headers,
        )
        if response.status_code == 404:
            return False
        if response.is_error:
            raise RuntimeError('Supabase could not load this account database.')
        encrypted = response.content
        if len(encrypted) < 20 or encrypted[:8] != b'ALLENDB1':
            raise RuntimeError('The stored account database has an invalid envelope.')
        try:
            database = AESGCM(self.encryption_key).decrypt(encrypted[8:20], encrypted[20:], self.user_id.encode())
        except Exception as exc:
            raise RuntimeError('The stored account database could not be decrypted.') from exc
        self.path.write_bytes(database)
        self._saved_digest = hashlib.sha256(database).digest()
        self.existed = True
        return True

    async def save(self) -> None:
        # SQLite may leave committed pages in its WAL until checkpointed.
        if not self.locked or not self.path.is_file():
            raise RuntimeError('Account workspace is unavailable.')
        with closing(sqlite3.connect(self.path, timeout=10)) as connection:
            busy, _, _ = connection.execute('PRAGMA wal_checkpoint(TRUNCATE)').fetchone()
            if busy:
                raise RuntimeError('Account checkpoint is incomplete.')
        if self.path.stat().st_size + 36 > 50_000_000:
            raise RuntimeError('This account database exceeds the private storage limit.')
        database = self.path.read_bytes()
        digest = hashlib.sha256(database).digest()
        if digest == self._saved_digest:
            logging.getLogger('allen.cloud').info('account_upload_skipped bytes=%d', len(database))
            return
        nonce = os.urandom(12)
        ciphertext = AESGCM(self.encryption_key).encrypt(nonce, database, self.user_id.encode())
        encrypted = b'ALLENDB1' + nonce + ciphertext
        if len(encrypted) > 50_000_000:
            raise RuntimeError('This account database exceeds the private storage limit.')
        response = await self.client.post(
            f'{self.url}/storage/v1/object/allen-account-databases/{self.user_id}/allen.sqlite3.enc',
            headers={
                **self.headers,
                'Content-Type': 'application/octet-stream',
                'x-upsert': 'true',
            },
            content=encrypted,
        )
        if not response.is_success:
            raise RuntimeError('Supabase could not save this account database.')
        self._saved_digest = digest
        self.existed = True
        logging.getLogger('allen.cloud').info('account_uploaded bytes=%d', len(encrypted))

    @classmethod
    async def open(cls, user_id: str, access_token: str, client: httpx.AsyncClient) -> 'AccountDatabase':
        directory = Path(_workspace_root().name) / str(uuid.UUID(user_id))
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        path = directory / f'{uuid.uuid4()}.sqlite3'
        account = cls(user_id, access_token, path, client)
        await account.acquire()
        try:
            found = await account.load()
            if not found:
                # Initialize the per-account schema and its default profile.
                from .database import Database
                Database(path)
            return account
        except BaseException:
            await account.close(persist=False)
            raise

    async def close(self, persist: bool) -> None:
        try:
            if persist:
                await self.save()
        finally:
            try:
                await self.release()
            finally:
                for suffix in ('-wal', '-shm', '-journal', ''):
                    Path(str(self.path) + suffix).unlink(missing_ok=True)


async def authenticate(request, client: httpx.AsyncClient) -> tuple[str, str, str] | None:
    authorization = request.headers.get('authorization', '')
    scheme, _, token = authorization.partition(' ')
    if scheme.lower() != 'bearer' or not token or len(token) > 8192:
        return None
    url, key, _ = _settings()
    response = await client.get(
        f'{url}/auth/v1/user',
        headers={'apikey': key, 'Authorization': f'Bearer {token}'},
    )
    if response.status_code in (401, 403):
        return None
    if response.is_error:
        raise RuntimeError('Supabase authentication is temporarily unavailable.')
    user = response.json()
    user_id = str(user.get('id', ''))
    try:
        uuid.UUID(user_id)
    except (ValueError, AttributeError):
        return None
    # Only Supabase app_metadata is trusted for authorization. user_metadata is
    # user-editable and must never grant elevated Allen roles.
    app_metadata = user.get('app_metadata') if isinstance(user.get('app_metadata'), dict) else {}
    role = app_metadata.get('allen_role', 'student')
    if not isinstance(role, str) or role not in {'admin', 'teacher', 'student'}:
        role = 'student'
    return user_id, token, role
