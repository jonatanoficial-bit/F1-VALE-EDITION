"""Conclui um GP por perfil de toque no Chromium e no WebKit para Linux."""
import json
import os
import re
from pathlib import Path
from shutil import which

from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("F1_TEST_URL", "http://127.0.0.1:8112")
SAVE_KEY = "f1-vale-gold-edition:career:v1"
CAPTURES = os.environ.get("F1_TEST_CAPTURES")


def skip_intro(page, qa=False):
    page.goto(URL + ("/?qa" if qa else "/"))
    page.get_by_role("button", name="Pular abertura").tap()


def saved(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", SAVE_KEY)


def fits_without_scrolling(locator, page):
    bounds = locator.bounding_box()
    assert bounds and bounds["height"] >= 44 and bounds["width"] >= 44, bounds
    assert 0 <= bounds["y"] < bounds["y"] + bounds["height"] <= page.viewport_size["height"] + 1, bounds


def run_gp(browser, device, title, slug):
    with browser.new_context(**device) as context:
        page = context.new_page()
        page.set_default_timeout(12_000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        skip_intro(page, qa=True)
        page.evaluate("""async (key) => {
            const eng = await import('/engine.mjs');
            const paddock = await import('/paddock.mjs');
            const career = eng.createCareer({name:'Teste mobile', teamId:'audi', origin:'estrategista'});
            career.saveId = 'mobile-gp-2026';
            const team = career.team.drivers.map(driver => driver.id);
            const grid = paddock.gridLineup(career);
            const ids = grid.map(entry => entry.id);
            const order = [team[0], ...ids.filter(id => !team.includes(id)), team[1]];
            career.technical.weekend.qualifying = order.map((driverId, index) => ({driverId, position:index+1}));
            career.calendar.raceDue = true;
            localStorage.setItem(key, JSON.stringify(career));
        }""", SAVE_KEY)
        skip_intro(page, qa=True)
        page.locator("#continue-career").tap()
        page.locator("#advance-day").tap()
        expect(page.locator(".live-session-label")).to_have_text("CORRIDA")
        expect(page.locator("#mobile-race-lap")).to_have_text("VOLTA 1/58")
        dash = page.locator("#mobile-dash")
        expect(dash).to_be_visible()
        expect(dash).to_contain_text("km/h")
        expect(dash).to_contain_text("Marcha")
        expect(dash).to_contain_text("Carro à frente")
        expect(page.locator("#driver-dash")).not_to_be_visible()
        pause = page.locator('[data-live="pause"]')
        box = page.locator('[data-live="open-pit"]')
        speed = page.locator("[data-live-speed]")
        for control in [pause, box, speed, *page.locator(".race-tabs button").all()]:
            fits_without_scrolling(control, page)
        assert page.evaluate("""() => {
            const panel = document.querySelector('.broadcast-main');
            const track = document.querySelector('.track-map').getBoundingClientRect();
            return panel.scrollWidth <= panel.clientWidth + 1 && panel.scrollHeight <= panel.clientHeight + 1 &&
                   track.height >= 120 && track.bottom <= panel.getBoundingClientRect().bottom;
        }""")
        viewport = page.viewport_size
        page.set_viewport_size({"width": viewport["height"], "height": viewport["width"]})
        expect(dash).to_be_visible()
        for control in [box, pause, speed, *page.locator(".race-tabs button").all()]:
            fits_without_scrolling(control, page)
        if CAPTURES:
            page.screenshot(path=str(Path(CAPTURES) / f"{slug}-paisagem.png"))
        page.set_viewport_size(viewport)
        if CAPTURES:
            page.screenshot(path=str(Path(CAPTURES) / f"{slug}-pista.png"))

        page.get_by_role("button", name="Tempos", exact=True).tap()
        expect(page.locator("#timing-list button")).to_have_count(22)
        page.locator("#timing-list button:not(.is-player)").first.tap()
        box.tap()
        dialog = page.get_by_role("dialog", name="Parada no box")
        expect(dialog).to_contain_text("Selecione um piloto da sua equipe.")
        expect(dialog.get_by_role("button", name="Confirmar parada")).to_be_disabled()
        dialog.get_by_role("button", name="Fechar box").tap()
        page.locator("#timing-list button.is-player").first.tap()

        strategy = page.get_by_role("button", name="Estratégia", exact=True)
        strategy.tap()
        page.get_by_text("Telemetria ao vivo", exact=True).tap()
        expect(page.locator("#mobile-telemetry-dash")).to_contain_text("Acelerador")
        page.get_by_text("Telemetria ao vivo", exact=True).tap()
        page.locator('[data-strategy="paceMode"]').select_option("attack")
        page.get_by_role("button", name="Pista", exact=True).tap()
        box.tap()
        tyre = dialog.get_by_label("Próximo pneu")
        original = tyre.input_value()
        chosen = "DURO" if original != "DURO" else "MÉDIO"
        tyre.select_option(chosen)
        dialog.get_by_role("button", name="Fechar box").tap()
        box.tap()
        expect(tyre).to_have_value(original)
        tyre.select_option(chosen)
        if CAPTURES:
            page.screenshot(path=str(Path(CAPTURES) / f"{slug}-box.png"))
        dialog.get_by_role("button", name="Confirmar parada").tap()
        expect(box).to_have_text("Box ✓")
        box.tap()
        dialog.get_by_role("button", name="Cancelar parada").tap()
        expect(box).to_have_text("Box")
        box.tap()
        expect(tyre).to_have_value(chosen)
        dialog.get_by_role("button", name="Confirmar parada").tap()
        expect(box).to_have_text("Box ✓")

        speed.select_option("2")
        expect(speed).to_have_value("2")
        pause.tap()
        expect(page.locator("#mobile-race-lap")).to_have_text(re.compile(r"VOLTA (?:[2-9]|[1-5]\d)/58"))
        page.evaluate("""() => {
            Object.defineProperty(document, "hidden", {configurable:true, value:true});
            document.dispatchEvent(new Event("visibilitychange"));
            delete document.hidden;
        }""")
        expect(pause).to_have_text("Continuar")
        checkpoint = saved(page)["technical"]["weekend"]["liveRace"]
        assert checkpoint["elapsed"] > 0
        assert any(driver["controlled"] and driver["paceMode"] == "attack" for driver in checkpoint["drivers"])
        skip_intro(page, qa=True)
        page.locator("#continue-career").tap()
        page.locator("#advance-day").tap()
        expect(pause).to_have_text("Continuar")
        assert saved(page)["technical"]["weekend"]["liveRace"]["elapsed"] == checkpoint["elapsed"]
        pause.tap()
        expect(page.locator(".podium-screen h1")).to_have_text("PÓDIO", timeout=65_000)
        page.get_by_role("button", name="Voltar ao paddock").tap()
        result = saved(page)
        weekend = result["technical"]["weekend"]
        assert result["simulation"]["completedRaces"] == 1 and len(weekend["raceResult"]) == 22
        assert "liveRace" not in weekend
        assert len(result["championship"]["rounds"]) == 1
        cars = weekend["telemetryReport"]["RACE"]
        assert max(entry["laps"] for entry in weekend["raceResult"]) == 58
        driver = next(car for car in cars if car["id"] == result["team"]["drivers"][0]["id"])
        assert any(stop["compound"] == chosen for stop in driver["pitHistory"]), driver["pitHistory"]
        assert all(car["best"] and len(car["best"]["sectors"]) == 3 for car in cars)
        assert not errors, errors
        print(f"{title}: 58 voltas em Albert Park, troca de pneus, pausa/retomada, classificação de 22 carros e pódio. Toque em retrato e paisagem.", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        targets = [
            ("chromium", "Pixel 7", "Android · perfil Pixel 7 em Chromium"),
            ("webkit", "iPhone 13", "iPhone · perfil iPhone 13 em WebKit para Linux"),
        ]
        for slug, profile, title in targets:
            if os.environ.get("F1_TEST_ENGINE") not in [None, slug]:
                continue
            options = {"executable_path": os.environ.get("CHROMIUM_PATH") or which("chromium"),
                       "args": ["--no-sandbox"]} if slug == "chromium" else {}
            engine = getattr(pw, slug)
            with engine.launch(**options) as browser:
                run_gp(browser, pw.devices[profile], title, slug)
