from pathlib import Path

from backend.app import create_app


def test_data_root_override_is_used_for_portable_mode(tmp_path, monkeypatch):
    monkeypatch.setenv("ALLEN_DATA_ROOT", str(tmp_path))
    app = create_app()
    assert app.state.db.path == tmp_path / "allen.sqlite3"


def test_retired_windows_packages_are_absent():
    root = Path(__file__).resolve().parent.parent
    for path in ('distribution', 'requirements-build.txt',
                 '.github/workflows/windows-distribution.yml',
                 '.github/workflows/license-manager-windows.yml'):
        assert not (root / path).exists(), path


def test_source_launcher_uses_one_time_access():
    launcher = (Path(__file__).resolve().parent.parent / 'server.py').read_text()
    assert 'health_ready(app.state.instance_id)' in launcher
    assert 'issue_launch_token()' in launcher
    assert 'app.state.access_key' not in launcher
