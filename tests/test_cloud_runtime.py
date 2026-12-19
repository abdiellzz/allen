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


def test_vercel_rewritten_entrypoint_restores_requested_static_asset(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    application = create_app(str(tmp_path / 'rewritten-static.sqlite3'))
    with TestClient(application) as client:
        response = client.get('/api/index', params={'__allen_original_path': '/static/styles/app.css'})
    assert response.status_code == 200
    assert 'text/css' in response.headers['content-type']
    assert 'box-sizing' in response.text


def test_vercel_rewritten_entrypoint_restores_api_route_and_query(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    application = create_app(str(tmp_path / 'rewritten-api.sqlite3'))
    with TestClient(application) as client:
        response = client.get('/api/index', params={'__allen_original_path': '/api/cloud/status'})
    assert response.status_code == 200
    assert response.json() == {'required': True}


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


def test_cloud_roles_trust_only_supabase_app_metadata(monkeypatch):
    from starlette.requests import Request
    import httpx
    from backend.cloud_runtime import authenticate

    user_id = str(uuid.uuid4())
    monkeypatch.setenv('ALLEN_SUPABASE_URL', 'https://example.supabase.co')
    monkeypatch.setenv('ALLEN_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    monkeypatch.setenv('ALLEN_DATABASE_ENCRYPTION_KEY', base64.urlsafe_b64encode(os.urandom(32)).decode())

    async def handle(request):
        return httpx.Response(200, json={
            'id': user_id,
            'app_metadata': {'allen_role': 'teacher'},
            'user_metadata': {'allen_role': 'admin'},
        })

    async def verify():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            request = Request({'type': 'http', 'headers': [(b'authorization', b'Bearer test-token')]})
            return await authenticate(request, client)

    assert asyncio.run(verify()) == (user_id, 'test-token', 'teacher')


def test_cloud_roles_default_to_student_for_unrecognized_metadata(monkeypatch):
    from starlette.requests import Request
    import httpx
    from backend.cloud_runtime import authenticate

    user_id = str(uuid.uuid4())
    monkeypatch.setenv('ALLEN_SUPABASE_URL', 'https://example.supabase.co')
    monkeypatch.setenv('ALLEN_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    monkeypatch.setenv('ALLEN_DATABASE_ENCRYPTION_KEY', base64.urlsafe_b64encode(os.urandom(32)).decode())

    async def handle(request):
        return httpx.Response(200, json={'id': user_id, 'app_metadata': {'allen_role': 'root'}})

    async def verify():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
            request = Request({'type': 'http', 'headers': [(b'authorization', b'Bearer test-token')]})
            return await authenticate(request, client)

    assert asyncio.run(verify()) == (user_id, 'test-token', 'student')


def test_cloud_student_role_cannot_enter_teacher_api(monkeypatch, tmp_path):
    from fastapi.testclient import TestClient
    from backend.app import create_app
    import backend.cloud_runtime as cloud_runtime

    monkeypatch.setenv('ALLEN_CLOUD_RUNTIME', 'true')
    async def student_identity(request, client):
        return str(uuid.uuid4()), 'verified-token', 'student'
    monkeypatch.setattr(cloud_runtime, 'authenticate', student_identity)
    application = create_app(str(tmp_path / 'role-gate.sqlite3'))
    with TestClient(application) as client:
        response = client.get('/api/teacher/courses')
    assert response.status_code == 403
    assert response.json()['role_required'] == 'teacher'


def test_cloud_databases_are_separate_per_authenticated_user():
    os.environ['ALLEN_SUPABASE_URL'] = 'https://example.supabase.co'
    os.environ['ALLEN_SUPABASE_PUBLISHABLE_KEY'] = 'sb_publishable_test'
    os.environ['ALLEN_DATABASE_ENCRYPTION_KEY'] = base64.urlsafe_b64encode(os.urandom(32)).decode()
    asyncio.run(_verify_account_isolation())


async def _verify_account_isolation():
    objects = {}
    uploads = []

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
            uploads.append(object_key)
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
            assert first.path.parent != second.path.parent
            import sqlite3
            from contextlib import closing
            with closing(sqlite3.connect(first.path)) as conn:
                conn.execute('PRAGMA user_version = 123')
            original = first.path.read_bytes(), second.path.read_bytes()
            assert original[0] != original[1]
            await first.close(persist=True)
            await second.close(persist=True)

            assert not first.path.exists() and not second.path.exists()
            first_again = await AccountDatabase.open(first_id, 'first-token', client)
            second_again = await AccountDatabase.open(second_id, 'second-token', client)
            try:
                assert first_again.existed and second_again.existed
                assert first_again.path.read_bytes() == original[0]
                assert second_again.path.read_bytes() == original[1]
                for _ in range(5):
                    await first_again.save()
                assert len(uploads) == 2
                with closing(sqlite3.connect(first_again.path)) as conn:
                    conn.execute('PRAGMA user_version = 124')
                await first_again.save()
                assert len(uploads) == 3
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


def test_cloud_permissions_matrix():
    from backend.cloud_policy import denied_role
    for path, method, minimum in [
        ('/api/system/recovery/snapshot', 'POST', 'admin'),
        ('/api/settings', 'PUT', 'admin'),
        ('/api/teacher/import', 'POST', 'teacher'),
        ('/api/backup/export', 'POST', 'teacher'),
        ('/api/profiles/2', 'DELETE', 'teacher'),
    ]:
        for role in ('student', 'unknown'):
            assert denied_role(path, method, role) == minimum
        assert denied_role(path, method, 'admin') is None
        assert denied_role(path, method, 'teacher') == ('admin' if minimum == 'admin' else None)
    assert denied_role('/api/study-plans', 'POST', 'student') is None
    assert denied_role('/api/settings', 'GET', 'student') is None
