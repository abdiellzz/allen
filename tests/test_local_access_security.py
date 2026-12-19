from fastapi.testclient import TestClient

from backend.app import create_app


def test_local_api_requires_ephemeral_launch_secret(tmp_path):
    app = create_app(
        tmp_path / "allen.sqlite3",
        require_license=False,
        require_local_access=True,
    )
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200

        blocked = client.get("/api/bootstrap")
        assert blocked.status_code == 403

        wrong = client.get("/?access=wrong-secret", follow_redirects=False)
        assert wrong.status_code == 403

        launch_token = app.state.issue_launch_token()
        launch = client.get(
            "/?access=" + launch_token,
            follow_redirects=False,
        )
        assert launch.status_code == 303
        cookie = launch.headers.get("set-cookie", "")
        assert "HttpOnly" in cookie
        assert "SameSite=strict" in cookie
        assert launch_token not in cookie

        replay_client = TestClient(app)
        replay = replay_client.get("/?access=" + launch_token, follow_redirects=False)
        assert replay.status_code == 403

        allowed = client.get("/api/bootstrap")
        assert allowed.status_code == 200
        assert "token" in allowed.json()


def test_security_headers_are_applied_to_blocked_responses(tmp_path):
    app = create_app(
        tmp_path / "allen.sqlite3",
        require_license=False,
        require_local_access=True,
    )
    with TestClient(app) as client:
        response = client.get("/api/bootstrap")
        assert response.status_code == 403
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["referrer-policy"] == "no-referrer"
        assert response.headers["cache-control"] == "no-store"
        assert "frame-ancestors 'none'" in response.headers["content-security-policy"]
        assert response.headers["permissions-policy"] == "camera=(), microphone=(), geolocation=()"


def test_additional_preview_hosts_require_explicit_configuration(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient

    monkeypatch.delenv("ALLEN_ADDITIONAL_ALLOWED_HOSTS", raising=False)
    app = create_app(tmp_path / "default.sqlite3", require_license=False)
    with TestClient(app, base_url="http://preview.invalid") as client:
        assert client.get("/api/health").status_code == 400

    monkeypatch.setenv("ALLEN_ADDITIONAL_ALLOWED_HOSTS", "preview.invalid")
    app = create_app(
        tmp_path / "preview.sqlite3",
        require_license=False,
        require_local_access=True,
    )
    with TestClient(app, base_url="http://preview.invalid") as client:
        embedded = client.get("/api/health", headers={"sec-fetch-site": "cross-site"})
        assert embedded.status_code == 200
        assert "frame-ancestors *" in embedded.headers["content-security-policy"]
        assert "x-frame-options" not in embedded.headers
        assert embedded.headers["cross-origin-resource-policy"] == "cross-origin"

        # An authorized preview can bootstrap without the desktop cookie, even
        # when Arena sends cross-site iframe navigation headers.
        page = client.get("/", headers={"sec-fetch-site": "cross-site"})
        assert page.status_code == 200
        bootstrap = client.get("/api/bootstrap", headers={"sec-fetch-site": "cross-site"})
        assert bootstrap.status_code == 200
        assert "token" in bootstrap.json()

        wrong_origin = client.get(
            "/api/health",
            headers={"origin": "https://unrelated.invalid", "sec-fetch-site": "cross-site"},
        )
        assert wrong_origin.status_code == 403

    # A local preview proxy may forward the authorized host separately.
    with TestClient(app, base_url="http://127.0.0.1:8787") as client:
        assert client.get("/api/bootstrap").status_code == 403
        proxied = client.get(
            "/api/health",
            headers={"x-forwarded-host": "preview.invalid", "sec-fetch-site": "cross-site"},
        )
        assert proxied.status_code == 200
        assert "frame-ancestors *" in proxied.headers["content-security-policy"]

    app = create_app(
        tmp_path / "desktop.sqlite3",
        require_license=False,
        require_local_access=True,
    )
    with TestClient(app) as client:
        desktop = client.get("/api/health")
        assert "frame-ancestors 'none'" in desktop.headers["content-security-policy"]
        assert desktop.headers["x-frame-options"] == "DENY"
        assert desktop.headers["cross-origin-resource-policy"] == "same-origin"
        assert client.get("/").status_code == 403
