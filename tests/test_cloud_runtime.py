import asyncio
import base64
import os
import uuid

import httpx

from backend.cloud_runtime import AccountDatabase


def test_vercel_https_origin_survives_internal_http_proxy(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    monkeypatch.setenv('VERCEL_PROJECT_PRODUCTION_URL', 'allen-cloud-one.vercel.app')
    monkeypatch.setenv('VERCEL_PROJECT_NAME', 'allen-cloud')
    application = create_app(str(tmp_path / 'origin.sqlite3'))
    with TestClient(application) as client:
        response = client.get(
            '/',
            headers={
                'origin': 'https://allen-cloud-one.vercel.app',
                'x-forwarded-proto': 'http',
            },
        )
    assert response.status_code == 200
    assert 'ALLEN' in response.text


def test_vercel_rewritten_entrypoint_serves_app_without_account_session(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    monkeypatch.setenv('VERCEL_PROJECT_PRODUCTION_URL', 'allen-cloud-one.vercel.app')
    application = create_app(str(tmp_path / 'vercel-entry.sqlite3'))
    with TestClient(application) as client:
        response = client.get('/api/index')
    assert response.status_code == 200
    assert '<html' in response.text.lower()


def test_cloud_home_allows_browser_cross_site_document_navigation(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    monkeypatch.setenv('VERCEL_PROJECT_PRODUCTION_URL', 'allen-cloud-one.vercel.app')
    monkeypatch.setenv('VERCEL_PROJECT_NAME', 'allen-cloud')
    application = create_app(str(tmp_path / 'navigation.sqlite3'))
    with TestClient(application) as client:
        response = client.get('/', headers={'sec-fetch-site': 'cross-site'})
    assert response.status_code == 200
    assert 'ALLEN' in response.text


def test_cloud_databases_are_separate_per_authenticated_user():
    os.environ['ALLEN_SUPABASE_URL'] = 'https://example.supabase.co'
    os.environ['ALLEN_SUPABASE_PUBLISHABLE_KEY'] = 'sb_publishable_test'
    os.environ['ALLEN_DATABASE_ENCRYPTION_KEY'] = base64.urlsafe_b64encode(os.urandom(32)).decode()
    asyncio.run(_verify_account_isolation())


async def _verify_account_isolation():
    objects = {}

    async def handle(request):
        path = request.url.path
        if path.endswith('/rpc/claim_account_database_lock'):
            return httpx.Response(200, json=True)
        if path.endswith('/rpc/release_account_database_lock'):
            return httpx.Response(200, json=True)
        if request.method == 'GET' and '/storage/v1/object/authenticated/' in path:
            object_key = path.split('/allen-account-databases/', 1)[1]
            content = objects.get(object_key)
            return httpx.Response(200, content=content) if content else httpx.Response(404)
        if request.method == 'POST' and '/storage/v1/object/' in path:
            object_key = path.split('/allen-account-databases/', 1)[1]
            objects[object_key] = request.content
            return httpx.Response(200, json={'Key': object_key})
        return httpx.Response(500)

    transport = httpx.MockTransport(handle)
    client = httpx.AsyncClient(transport=transport)
    first_id, second_id = str(uuid.uuid4()), str(uuid.uuid4())
    try:
        first = await AccountDatabase.open(first_id, 'first-token', client)
        second = await AccountDatabase.open(second_id, 'second-token', client)
        try:
            assert first.path != second.path
            assert first.path.exists() and second.path.exists()
            await first.close(persist=True)
            await second.close(persist=True)

            first_again = await AccountDatabase.open(first_id, 'first-token', client)
            second_again = await AccountDatabase.open(second_id, 'second-token', client)
            try:
                assert first_again.existed and second_again.existed
                assert first_again.path.read_bytes() == first.path.read_bytes()
                assert second_again.path.read_bytes() == second.path.read_bytes()
                assert first_id in next(key for key in objects if first_id in key)
                assert second_id in next(key for key in objects if second_id in key)
            finally:
                await first_again.close(persist=False)
                await second_again.close(persist=False)
        finally:
            await first.close(persist=False)
            await second.close(persist=False)
    finally:
        await client.aclose()
