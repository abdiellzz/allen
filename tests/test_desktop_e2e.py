import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

from backend.database import Database


def _free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1",0))
        return s.getsockname()[1]


def _wait(url,seconds=20):
    deadline=time.time()+seconds
    while time.time()<deadline:
        try:
            with urllib.request.urlopen(url,timeout=1):
                return
        except OSError:
            time.sleep(.2)
    raise RuntimeError("ALLEN no inició para la prueba E2E.")


def test_desktop_guided_learning_smoke_and_viewports():
    with tempfile.TemporaryDirectory() as tmp:
        db_path=Path(tmp)/"allen.sqlite3"
        db=Database(db_path)
        db.remember(1,onboarded=True)
        port=_free_port()
        env={**os.environ,"ALLEN_DB_PATH":str(db_path)}
        process=subprocess.Popen(
            [sys.executable,"-m","uvicorn","tests.e2e_server:app","--host","127.0.0.1","--port",str(port),"--log-level","error"],
            env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL
        )
        try:
            base=f"http://127.0.0.1:{port}"
            _wait(base+"/api/health")
            with sync_playwright() as p:
                browser=p.chromium.launch()
                page=browser.new_page(viewport={"width":1366,"height":768})
                console_security_errors=[]
                page.on("console",lambda msg: console_security_errors.append(msg.text) if "Refused to apply inline style" in msg.text or "Content Security Policy" in msg.text else None)
                page.goto(base+"/teacher",wait_until="networkidle")
                page.locator('#content h1 #nom').wait_for()
                assert page.locator('.brand[href="#Inicio"]').is_visible()
                assert page.locator('#content .mas').is_visible()
                def menu(selector):
                    if not page.locator('#who-menu').is_visible():
                        page.locator('#who').click()
                    page.locator('#who-menu '+selector).click()

                for width,height in ((1280,720),(1366,768),(1440,900),(1920,1080)):
                    page.set_viewport_size({"width":width,"height":height})
                    page.wait_for_timeout(100)
                    overflow=page.evaluate("document.documentElement.scrollWidth-window.innerWidth")
                    assert overflow <= 2, f"horizontal overflow {overflow}px at {width}x{height}"

                page.set_viewport_size({"width":1366,"height":768})
                page.keyboard.press("Control+K")
                page.locator("#command-palette:not([hidden])").wait_for()
                page.locator("#command-input").fill("progreso")
                page.locator('#command-results [role="option"]').first.wait_for()
                page.keyboard.press("Escape")
                assert page.locator("#command-palette").get_attribute("hidden") is not None

                theme_before=page.evaluate("document.documentElement.dataset.theme")
                menu("#theme-toggle")
                page.keyboard.press("Escape")
                theme_after=page.evaluate("document.documentElement.dataset.theme")
                assert theme_after != theme_before

                menu('[data-page="Cursos"]')
                page.get_by_role("heading",name="Aprende con una ruta, no con páginas sueltas.").wait_for()
                assert page.locator("img[src*='allen-course-official.svg']").count()>=1

                menu('[data-page="Teacher Studio"]')
                page.get_by_role("heading",name="Diseña, revisa y mejora cursos con trazabilidad.").wait_for()
                assert page.locator("#course-file").count()==1
                assert page.locator("img[src*='allen-teaching-official.svg']").count()>=1

                page.locator("#course-title").fill("Curso E2E")
                page.locator("#course-subject").fill("Redes")
                page.locator("#course-file").set_input_files({
                    "name":"curso.md",
                    "mimeType":"text/markdown",
                    "buffer":b"# Redes\nIPv4 identifica interfaces de red. DNS traduce nombres a direcciones IP. DHCP asigna parametros de red.\n# Seguridad\nMFA agrega otra comprobacion de identidad. Los backups permiten recuperar informacion."
                })
                page.get_by_role("button",name="Analizar y crear borrador").click()
                page.get_by_role("heading",name="Curso E2E").last.wait_for()
                page.get_by_role("button",name="Guardar revisión y aprobar").click()
                page.get_by_role("button",name="Publicar").wait_for()
                page.get_by_role("button",name="Publicar").click()
                page.get_by_text("Publicado",exact=True).wait_for()

                with page.expect_file_chooser() as chooser_info:
                    page.get_by_role("button",name="Nueva versión").click()
                chooser_info.value.set_files({
                    "name":"curso-v2.md",
                    "mimeType":"text/markdown",
                    "buffer":b"# Redes\nIPv4 identifica interfaces de red. DNS traduce nombres a direcciones IP y usa cache. DHCP asigna parametros de red.\n# Seguridad\nMFA agrega otra comprobacion de identidad. Los backups permiten recuperar informacion.\n# Monitoreo\nLos registros ayudan a observar eventos y diagnosticar problemas."
                })
                page.get_by_text("v2 lista para revisión").wait_for()
                page.get_by_role("button",name="Guardar revisión y aprobar").click()
                page.get_by_role("button",name="Publicar").wait_for()
                page.get_by_role("button",name="Publicar").click()
                page.get_by_text("Publicado",exact=True).wait_for()

                menu('[data-page="Cursos"]')
                page.locator("#student-course-list").get_by_role("heading",name="Curso E2E").wait_for()
                page.get_by_role("button",name="Diagnóstico y empezar").click()
                page.locator("#diagnostic-form").wait_for()
                fields=page.locator("#diagnostic-form fieldset")
                for idx in range(fields.count()):
                    fields.nth(idx).locator('input[type="radio"]').first.check()
                page.get_by_role("button",name="Terminar diagnóstico").click()
                page.get_by_role("button",name="Empezar mi ruta").wait_for()
                page.get_by_role("button",name="Empezar mi ruta").click()
                page.locator(".allen-step-rail").wait_for()
                assert page.locator(".guided-course-shell").count()==1

                menu('[data-page="Tarjetas"]')
                page.get_by_text("¡Todo al día!").wait_for()
                assert "${AllenMascot" not in page.locator("#content").inner_text()

                menu('[data-page="Configuración"]')
                page.get_by_text("PROTECCIÓN DE DATOS").wait_for()
                page.get_by_role("button",name="Comprobar estado").click()
                page.get_by_text("Base íntegra").wait_for()
                assert console_security_errors==[], console_security_errors
                browser.close()
        finally:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired: process.kill()
