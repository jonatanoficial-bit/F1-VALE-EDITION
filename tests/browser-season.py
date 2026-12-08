"""End an actual last GP and continue into the next year with touch controls."""
import os
from shutil import which
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("F1_TEST_URL", "http://127.0.0.1:8109")
KEY = "f1-vale-gold-edition:career:v1"


def read_save(page):
    return page.evaluate("(key) => JSON.parse(localStorage.getItem(key))", KEY)


def season_menu(page):
    page.goto(URL + "/?qa")
    page.get_by_role("button", name="Pular abertura").tap()


def start_race(page):
    page.locator("#advance-day").tap()
    expect(page.locator(".live-session-label")).to_have_text("CORRIDA")
    page.locator('[data-live="pause"]').tap()
    expect(page.get_by_role("heading", name="PÓDIO")).to_be_visible(timeout=45_000)


with sync_playwright() as runner:
    browser = runner.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH") or which("chromium"),
        args=["--no-sandbox"],
    )
    page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    season_menu(page)
    page.get_by_role("button", name="Nova carreira").tap()
    page.locator('input[name="name"]').fill("Vale")
    expect(page.locator('input[name="nationality"]')).not_to_be_visible()
    page.get_by_role("button", name="Assinar contrato").tap()
    expect(page.locator(".mobile-nav")).to_be_visible()
    expect(page.locator(".sidebar")).not_to_be_visible()
    expect(page.get_by_role("region", name="Meta entre GPs")).to_be_visible()
    page.get_by_role("button", name="Menu", exact=True).tap()
    expect(page.locator("#mobile-links")).to_be_visible()
    expect(page.get_by_role("button", name="Exportar save")).not_to_be_visible()
    page.get_by_role("button", name="Fechar menu", exact=True).tap()

    # Use valid historical races to get to the final GP. The finale is run through the live engine.
    fixture = page.evaluate("""async key => {
      const engine = await import('./engine.mjs');
      const { gridLineup } = await import('./paddock.mjs');
      const { CIRCUITS_2026 } = await import('./data/game-data.mjs');
      let state = JSON.parse(localStorage.getItem(key));
      for (const circuit of CIRCUITS_2026.slice(0,-1)) {
        state.calendar.raceDue = true;
        const results = gridLineup(state).map((d,i) => ({
          driverId:d.id,name:d.name,teamId:d.teamId,position:i+1,status:'FINISHED'
        }));
        const result = engine.recordRaceResult(state, results, {season:2026,circuitId:circuit.id});
        if (!result.ok) throw new Error(result.reason);
        state = engine.nextGrandPrix(result.state).state;
      }
      const lineup = gridLineup(state);
      state.week = 23;
      state.calendar.raceDue = true;
      state.technical.weekend.qualifying = lineup.map((driver,index)=>({
        driverId:driver.id,position:index+1
      }));
      localStorage.setItem(key,JSON.stringify(state));
      return { driver: state.team.drivers[1], age: state.team.drivers[1].age, budget: state.cash };
    }""", KEY)

    season_menu(page)
    page.locator("#continue-career").tap()
    expect(page.get_by_text("contratos vencem após o último GP", exact=False)).to_be_visible()
    page.locator('.mobile-nav [data-page="contracts"]').tap()
    page.get_by_role("button", name=f'Renovar {fixture["driver"]["name"]}').tap()
    renewed_salary = round(fixture["driver"]["salary"] * 1.5)
    page.locator('#action-dialog input[name="salary"]').fill(str(renewed_salary))
    page.get_by_role("button", name="Enviar renovação").tap()
    pending = read_save(page)
    assert pending["team"]["drivers"][1]["salary"] == fixture["driver"]["salary"]
    assert pending["team"]["drivers"][1]["renewal"]["begins"] == 2027

    start_race(page)
    expect(page.locator(".podium-year")).to_contain_text("Temporada 2027 preparada")
    archived = read_save(page)
    assert archived["season"] == 2027 and archived["calendar"]["day"] == 1
    assert archived["seasonHistory"][0]["season"] == 2026
    assert len(archived["seasonHistory"][0]["championship"]["rounds"]) == 23
    assert not archived["championship"]["rounds"]
    assert archived["team"]["drivers"][1]["salary"] == renewed_salary
    assert archived["team"]["drivers"][1]["age"] == fixture["age"] + 1

    # Reload from the podium before touching a confirmation or leaving the track.
    season_menu(page)
    expect(page.locator("#continue-career")).to_contain_text("2027")
    page.locator("#continue-career").tap()
    expect(page.locator(".career-hero h1")).to_have_text("Pré-temporada 2027")
    expect(page.locator("#advance-day")).to_have_text("Avançar dia")
    page.get_by_text("Balanço de 2026", exact=False).tap()
    expect(page.get_by_text("Custos da entressafra")).to_be_visible()
    assert read_save(page)["cash"] == archived["cash"]
    assert read_save(page)["careerTotals"]["seasons"] == 1
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    # Start, run and save a GP in the new championship.
    page.evaluate("""async key => {
      const state = JSON.parse(localStorage.getItem(key));
      const { gridLineup } = await import('./paddock.mjs');
      state.calendar.raceDue = true;
      state.technical.weekend.qualifying = gridLineup(state).map((driver,index)=>({
        driverId:driver.id,position:index+1
      }));
      localStorage.setItem(key,JSON.stringify(state));
    }""", KEY)
    season_menu(page)
    page.locator("#continue-career").tap()
    start_race(page)
    page.get_by_role("button", name="Voltar ao paddock").tap()
    next_year = read_save(page)
    assert next_year["championship"]["rounds"][0]["season"] == 2027
    assert len(next_year["seasonHistory"][0]["championship"]["rounds"]) == 23
    assert not errors, errors
    print("Mobile: final de 2026, renovação, virada automática, reload no pódio e primeiro GP de 2027 aprovados.")
    browser.close()
