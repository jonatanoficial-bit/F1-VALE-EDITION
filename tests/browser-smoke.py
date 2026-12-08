"""Requer Playwright e Chromium. Aponte F1_TEST_URL para o servidor local."""
import json
import os
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("F1_TEST_URL", "http://127.0.0.1:8099")
SAVE_KEY = "f1-vale-gold-edition:career:v1"


def skip_intro(page, suffix=""):
    page.goto(URL + suffix)
    page.get_by_role("button", name="Pular abertura").click()


def new_career(page):
    page.get_by_role("button", name="Nova carreira").click()
    page.locator('[name="name"]').fill("Auditoria Vale")
    page.get_by_role("button", name="Assinar contrato").click()
    expect(page.locator(".career-hero h1")).to_be_visible()


def phase(page, title):
    expect(page.locator(".live-session-label")).to_have_text(title)


def complete_session(page):
    page.locator('[data-live="pause"]').click()
    page.locator('[data-live="next-session"]').click(timeout=35_000)


def read_save(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", SAVE_KEY)


with sync_playwright() as runner:
    from shutil import which
    browser = runner.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH") or which("chromium"),
        args=["--no-sandbox"],
    )
    origin = urlsplit(URL).netloc
    desktop = browser.new_page(viewport={"width": 1440, "height": 900})
    errors, external, missing = [], [], []
    desktop.on("pageerror", lambda error: errors.append(str(error)))
    desktop.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    desktop.on("request", lambda req: external.append(req.url) if urlsplit(req.url).netloc != origin else None)
    desktop.on("response", lambda res: missing.append(res.url) if res.status >= 400 else None)
    skip_intro(desktop, "/?qa")
    new_career(desktop)
    desktop.locator('#main-nav [data-page="settings"]').click()
    desktop.get_by_role("button", name="115%").click()
    assert read_save(desktop)["preferences"]["fontScale"] == 115
    desktop.locator('#main-nav [data-page="car"]').click()
    setup = desktop.locator('input[name="rearWing"]')
    setup.press("ArrowRight")
    assert desktop.locator('input[name="rearWing"] + strong').inner_text() == "51"
    desktop.get_by_role("button", name="Salvar acerto").click()
    assert read_save(desktop)["technical"]["setup"]["rearWing"] == 51
    desktop.locator('#main-nav [data-page="weekend"]').click()
    expect(desktop.locator(".calendar-card")).to_have_count(23)
    expect(desktop.locator('[data-action="start-weekend"]')).to_have_count(0)

    for _ in range(4):
        desktop.locator("#advance-day").click()
    phase(desktop, "TREINO LIVRE 1")
    expect(desktop.locator("#timing-list button")).to_have_count(22)
    desktop.locator('[data-live="toggle-track"]').click()
    complete_session(desktop)
    phase(desktop, "TREINO LIVRE 2")
    desktop.locator('[data-live="exit"]').click()
    assert len(read_save(desktop)["technical"]["weekend"]["practiceRuns"]) == 1
    desktop.locator("#advance-day").click()
    phase(desktop, "TREINO LIVRE 2")
    for phase_name in ["TREINO LIVRE 3", "Q1", "Q2", "Q3", "CORRIDA"]:
        complete_session(desktop)
        phase(desktop, phase_name)
    desktop.locator('[data-live="exit"]').click()
    assert len(read_save(desktop)["technical"]["weekend"]["qualifying"]) == 22
    desktop.locator("#advance-day").click()
    phase(desktop, "CORRIDA")
    race_control = desktop.locator('[data-strategy="paceMode"]')
    race_control.select_option("attack")
    desktop.evaluate("""() => {
        window.testRaceControl = document.querySelector('[data-strategy="paceMode"]');
    }""")
    desktop.locator('[data-live="pit"]').click()
    desktop.locator('[data-live="pause"]').click()
    desktop.wait_for_timeout(350)
    assert desktop.evaluate("window.testRaceControl.isConnected && window.testRaceControl.value === 'attack'")
    desktop.locator('[data-live="pause"]').click()
    desktop.locator('[data-live="exit"]').click()
    checkpoint = read_save(desktop)["technical"]["weekend"]["liveRace"]
    assert checkpoint["elapsed"] > 0
    skip_intro(desktop, "/?qa")
    desktop.locator("#continue-career").click()
    desktop.locator("#advance-day").click()
    phase(desktop, "CORRIDA")
    expect(desktop.locator('[data-live="pause"]')).to_have_text("Continuar")
    expect(desktop.locator('[data-strategy="paceMode"]')).to_have_value("attack")
    assert read_save(desktop)["technical"]["weekend"]["liveRace"]["elapsed"] == checkpoint["elapsed"]
    desktop.locator('[data-live="pause"]').click()
    expect(desktop.locator(".podium-screen h1")).to_have_text("PÓDIO", timeout=40_000)
    desktop.get_by_role("button", name="Voltar ao paddock").click()
    race = read_save(desktop)
    assert len(race["technical"]["weekend"]["raceResult"]) == 22
    assert len(race["championship"]["rounds"]) == 1
    assert len(race["trophies"]) == 1
    weekend = race["technical"]["weekend"]
    assert "liveRace" not in weekend
    cars = weekend["telemetryReport"]["RACE"]
    assert len(cars) == 2 and all(car["best"] and len(car["best"]["sectors"]) == 3 for car in cars)
    desktop.locator('#main-nav [data-page="telemetry"]').click()
    expect(desktop.locator('canvas[data-telemetry-chart="RACE"][data-show-reference]')).to_be_visible()
    expect(desktop.get_by_role("heading", name="Referência F1 2026")).to_be_visible()
    assert desktop.locator(".calibration-reference").inner_text().find("07/03/2026") >= 0
    with desktop.expect_download() as telemetry_download:
        desktop.locator('[data-telemetry-export="RACE"]').click()
    assert "distancia_pct,tempo_s,velocidade_kmh,acelerador_pct,freio_pct,marcha,rpm" in telemetry_download.value.path().read_text()
    desktop.locator('#main-nav [data-page="championship"]').click()
    expect(desktop.get_by_role("heading", name="CAMPEONATO 2026")).to_be_visible()

    with desktop.expect_download() as download:
        desktop.get_by_role("button", name="Exportar save").click()
    assert json.loads(download.value.path().read_text())["saveId"] == race["saveId"]
    desktop.evaluate("(key) => localStorage.setItem(key, '{')", SAVE_KEY)
    skip_intro(desktop, "/?qa")
    expect(desktop.locator("#save-status")).to_contain_text("Cópia de segurança disponível")
    desktop.locator("#continue-career").click()
    desktop.get_by_role("button", name="Salvar agora").click()
    assert read_save(desktop)["saveId"] == race["saveId"]
    desktop.get_by_role("button", name="Voltar ao menu").click()
    desktop.locator("#import-file").set_input_files({"name": "ruim.json", "mimeType": "application/json", "buffer": b"{}"})
    expect(desktop.locator("#toast-region")).to_contain_text("inválido ou incompleto")
    desktop.once("dialog", lambda dialog: dialog.accept())
    desktop.locator("#import-file").set_input_files(download.value.path())
    expect(desktop.locator(".career-hero h1")).to_be_visible()
    assert read_save(desktop)["championship"]["rounds"] == race["championship"]["rounds"]

    # Abre uma etapa Sprint usando uma carreira de teste com o calendário posicionado.
    desktop.evaluate("""async key => {
        const e = await import('/engine.mjs');
        const data = await import('/data/game-data.mjs');
        const c = e.createCareer({name: 'Teste Sprint', teamId:'audi', origin:'estrategista'});
        const round = data.CIRCUITS_2026.findIndex(circuit => circuit.sprint);
        c.technical.weekend.round = round;
        c.technical.weekend.circuit = data.CIRCUITS_2026[round];
        c.calendar.raceDue = true;
        localStorage.setItem(key,JSON.stringify(c));
    }""", SAVE_KEY)
    skip_intro(desktop, "/?qa")
    desktop.locator("#continue-career").click()
    desktop.locator("#advance-day").click()
    phase(desktop, "TREINO LIVRE 1")
    complete_session(desktop)
    phase(desktop, "CLASSIFICAÇÃO SPRINT")
    complete_session(desktop)
    phase(desktop, "SPRINT")
    expect(desktop.locator('[data-strategy="plannedStops"]')).to_have_value("0")
    complete_session(desktop)
    phase(desktop, "Q1")
    desktop.locator('[data-live="exit"]').click()
    assert read_save(desktop)["simulation"]["completedSprints"] == 1
    desktop.locator("#advance-day").click()
    phase(desktop, "Q1")
    for phase_name in ["Q2", "Q3", "CORRIDA"]:
        complete_session(desktop)
        phase(desktop, phase_name)
    desktop.locator('[data-live="pause"]').click()
    expect(desktop.locator(".podium-screen h1")).to_have_text("PÓDIO", timeout=40_000)
    assert read_save(desktop)["simulation"]["completedSprints"] == 1
    assert read_save(desktop)["simulation"]["completedRaces"] == 1
    assert not errors and not external and not missing, (errors, external, missing)
    print("Desktop: backup, importação, exportação, TL, Q1–Q3, GP, Sprint e controles aprovados.")

    for width, height in [(360, 800), (390, 844), (844, 390)]:
        page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        skip_intro(page)
        new_career(page)
        if width < 760:
            page.get_by_role("button", name="Menu", exact=True).click()
            page.get_by_text("Paddock", exact=True).tap()
            page.locator('#mobile-links [data-page="inbox"]').tap()
        for _ in range(4):
            page.locator("#advance-day").click()
        phase(page, "TREINO LIVRE 1")
        expect(page.locator('[data-live-speed]')).to_be_visible()
        expect(page.locator('[data-live="speed"]').first).not_to_be_visible()
        page.locator('[data-live-speed]').select_option("4")
        expect(page.get_by_role("img", name="Traçado derivado de GPS de Albert Park")).to_be_visible()
        assert page.locator(".sector-markers text").count() == 3
        assert page.locator(".track-sector").count() == 3
        page.get_by_role("button", name="Seguir piloto").tap()
        expect(page.get_by_role("button", name="Mapa completo")).to_have_attribute("aria-pressed", "true")
        page.get_by_role("button", name="Estratégia", exact=True).tap()
        expect(page.locator('[data-live="toggle-track"]')).to_be_visible()
        page.locator('[data-live="toggle-track"]').tap()
        page.get_by_role("button", name="Tempos", exact=True).tap()
        expect(page.locator("#timing-list button")).to_have_count(22)
        page.get_by_role("button", name="Pista", exact=True).tap()
        expect(page.locator("#mobile-dash")).to_be_visible()
        assert page.evaluate("document.querySelector('#live-weekend').scrollWidth <= innerWidth")
        page.locator('[data-live="exit"]').tap()
        expect(page.locator("#app")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if width == 390:
            page.evaluate("""key => {
                const career = JSON.parse(localStorage.getItem(key));
                career.technical.weekend.qualifying = Object.values(career.championship.drivers)
                    .map((driver, index) => ({driverId:driver.driverId, position:index+1}));
                localStorage.setItem(key,JSON.stringify(career));
            }""", SAVE_KEY)
            skip_intro(page, "/?qa")
            page.locator("#continue-career").tap()
            page.locator("#advance-day").tap()
            phase(page, "CORRIDA")
            page.get_by_role("button", name="Estratégia", exact=True).tap()
            page.get_by_text("Ajustes finos", exact=True).tap()
            page.locator('[data-strategy="ersMode"]').select_option("deploy")
            page.locator('[data-live="pit"]').tap()
            expect(page.locator('[data-live="pit"]')).to_have_text("Cancelar parada")
            page.get_by_role("button", name="Pista", exact=True).tap()
            page.locator('[data-live="pause"]').tap()
            expect(page.locator(".podium-screen h1")).to_have_text("PÓDIO", timeout=40_000)
            page.get_by_role("button", name="Voltar ao paddock").tap()
            assert read_save(page)["simulation"]["completedRaces"] == 1
            page.get_by_role("button", name="Menu", exact=True).tap()
            page.locator('#mobile-links summary').get_by_text("Engenharia", exact=True).tap()
            page.locator('#mobile-links [data-page="telemetry"]').tap()
            expect(page.get_by_role("heading", name="Referência F1 2026")).to_be_visible()
            expect(page.locator('canvas[data-telemetry-chart="RACE"][data-show-reference]')).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            print("Mobile 390 × 844: GP completo, box, ERS, pódio e gráfico comparativo aprovados.")
        page.close()
        print(f"Mobile {width} × {height}: menu, criação, sessão inicial e saída aprovados.")

    browser.close()
