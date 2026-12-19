"""Start ALLEN on the loopback interface only."""
import sys
import threading
import time
import http.client
import json
import webbrowser


def health_ready(expected_instance: str | None = None) -> bool:
    connection=http.client.HTTPConnection("127.0.0.1",8787,timeout=0.75)
    try:
        connection.request("GET","/api/health",headers={"Host":"127.0.0.1:8787"})
        response=connection.getresponse()
        if response.status != 200:
            return False
        payload=json.loads(response.read().decode("utf-8"))
        if payload.get("ok") is not True:
            return False
        return expected_instance is None or payload.get("instance")==expected_instance
    except (OSError,ValueError,json.JSONDecodeError,http.client.HTTPException):
        return False
    finally:
        connection.close()


if __name__ == '__main__':
    try:
        import uvicorn
    except ImportError:
        print('Faltan dependencias. Crea un entorno virtual e instala requirements-dev.txt; consulta docs/DEVELOPMENT.md.')
        sys.exit(1)
    from backend.app import app
    if '--open' in sys.argv:
        def open_when_ready():
            for _ in range(60):
                if health_ready(app.state.instance_id):
                    webbrowser.open('http://127.0.0.1:8787/?access=' + app.state.issue_launch_token())
                    return
                time.sleep(0.5)
        threading.Thread(target=open_when_ready, daemon=True).start()
    uvicorn.run(app, host='127.0.0.1', port=8787, access_log=False)
