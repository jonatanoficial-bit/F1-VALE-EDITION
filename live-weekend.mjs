import { gridLineup } from "./paddock.mjs";
import {
  buildTrackModel, classifyFinish, COMPOUNDS, deltaAtDistance, driveStep, ERS_CAPACITY, initializeCar,
  intervalAtGate, newTiming, recordTiming, stintFuel,
} from "./race-physics.mjs";
import { CIRCUITS_2026, DRIVERS_2026, REVELATION_DRIVERS } from "./data/game-data.mjs";
import { createTechnicalState, recordRaceResult, recordSprintResult, setupScore } from "./engine.mjs";

const TEAM = {
  mercedes:{name:"Mercedes",short:"MER",color:"#00d2be"}, ferrari:{name:"Ferrari",short:"FER",color:"#e8002d"}, mclaren:{name:"McLaren",short:"MCL",color:"#ff8700"},
  "red-bull":{name:"Red Bull",short:"RBR",color:"#3671c6"}, "racing-bulls":{name:"Racing Bulls",short:"RB",color:"#6692ff"}, alpine:{name:"Alpine",short:"ALP",color:"#2293d1"},
  haas:{name:"Haas",short:"HAS",color:"#b6babd"}, audi:{name:"Audi",short:"AUD",color:"#f50537"}, williams:{name:"Williams",short:"WIL",color:"#64c4ff"},
  "aston-martin":{name:"Aston Martin",short:"AMR",color:"#006f62"}, cadillac:{name:"Cadillac",short:"CAD",color:"#c9a66b"},
};
const NATIONALITY = {"Kimi Antonelli":"it","George Russell":"gb","Lewis Hamilton":"gb","Charles Leclerc":"mc","Lando Norris":"gb","Oscar Piastri":"au","Max Verstappen":"nl","Isack Hadjar":"fr","Liam Lawson":"nz","Arvid Lindblad":"gb","Pierre Gasly":"fr","Franco Colapinto":"ar","Oliver Bearman":"gb","Esteban Ocon":"fr","Gabriel Bortoleto":"br","Nico Hülkenberg":"de","Carlos Sainz":"es","Alexander Albon":"th","Fernando Alonso":"es","Lance Stroll":"ca","Valtteri Bottas":"fi","Sergio Pérez":"mx","Yuki Tsunoda":"jp"};
const COUNTRY_LABEL={it:"ITA",gb:"GBR",mc:"MON",au:"AUS",nl:"NED",fr:"FRA",nz:"NZL",ar:"ARG",br:"BRA",de:"GER",es:"ESP",th:"THA",ca:"CAN",fi:"FIN",mx:"MEX",jp:"JPN",pt:"POR"};
const SPEED_FACTOR = { 1: 1, 2: 2, 3: 3, 4: 4, 8: 8 };
const PIT_BASE={mercedes:2.35,ferrari:2.45,mclaren:2.32,"red-bull":2.28,"racing-bulls":2.65,alpine:2.75,haas:2.85,audi:2.70,williams:2.65,"aston-martin":2.72,cadillac:2.95};
const CONTROL={GREEN:{icon:"🟢",label:"PISTA LIVRE"},YELLOW:{icon:"🟡",label:"BANDEIRA AMARELA"},VSC:{icon:"VSC",label:"VIRTUAL SAFETY CAR"},SC:{icon:"SC",label:"SAFETY CAR"},RED:{icon:"🔴",label:"BANDEIRA VERMELHA"},BLACK_WHITE:{icon:"◩",label:"PRETA E BRANCA"},CHEQUERED:{icon:"🏁",label:"BANDEIRA QUADRICULADA"}};
const fmtTime=s=>{const n=Math.max(0,Math.ceil(s)),m=Math.floor(n/60),x=n%60;return `${String(m).padStart(2,"0")}:${String(x).padStart(2,"0")}`};
const clone=value=>JSON.parse(JSON.stringify(value));
const clamp=(n,a=0,b=100)=>Math.max(a,Math.min(b,n));
const rng=(seed)=>{let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);h+=0x6D2B79F5;h=Math.imul(h^(h>>>15),h|1);h^=h+Math.imul(h^(h>>>7),h|61);return((h^(h>>>14))>>>0)/4294967296};
const lapTime = value => {
  if (!Number.isFinite(value)) return "—";
  const milliseconds = Math.round(value * 1000);
  const minutes = Math.floor(milliseconds / 60_000);
  return `${minutes}:${((milliseconds % 60_000) / 1000).toFixed(3).padStart(6, "0")}`;
};
const slug=v=>v.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-");
const nationality = name => NATIONALITY[name] || ({
  Portugal: "pt", Japão: "jp", Brasil: "br", Itália: "it",
})[REVELATION_DRIVERS.find(driver => driver.name === name)?.nationality];
const flagHtml = name => {
  const code = nationality(name);
  if (!code) return "";
  const emoji = String.fromCodePoint(...[...code].map(letter => letter.charCodeAt(0) + 127365));
  return `<span class="driver-flag"><span aria-hidden="true">${emoji}</span><em>${COUNTRY_LABEL[code]}</em></span>`;
};
const esc = value => String(value).replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
})[char]);
const portrait = driver => DRIVERS_2026.some(item => item.id === driver.id)
  ? `<img src="assets/official/driver-${slug(driver.name)}.webp" alt="">`
  : `<span class="live-driver-initials" aria-hidden="true">${esc(driver.name.split(/\s+/).slice(0, 2).map(part => part[0]).join(""))}</span>`;


export const simulationSpeedMultiplier=value=>SPEED_FACTOR[value]||1;
export function rankRaceDrivers(drivers,lapSeconds){return drivers.slice().sort((a,b)=>Number(Boolean(a.retired))-Number(Boolean(b.retired))||(b.progress-(b.penalty||0)/lapSeconds)-(a.progress-(a.penalty||0)/lapSeconds))}
export function calculatePitTiming({pitLoss,teamId,crew=72,seed="pit"}){const service=clamp((PIT_BASE[teamId]||2.8)+(72-crew)*.012+(rng(seed)-.5)*.45,1.95,4.8),entry=pitLoss*.44,exit=pitLoss-entry;return{entry,service,exit,total:entry+service+exit}}

export function developedCarRating(career, circuit) {
  const stock = createTechnicalState(career.team).car;
  const car = career.technical.car;
  const weights = { aero: circuit.aero, chassis: circuit.tyre, power: circuit.power };
  const gain = Object.entries(weights).reduce((total, [key, weight]) => total + (car[key] - stock[key]) * weight, 0);
  return clamp(career.team.overall + gain / Object.values(weights).reduce((sum, weight) => sum + weight, 0));
}

export function driverGrid(career, circuit) {
  const teamId = career.team.id.replace("team-2026-", "");
  const grid = gridLineup(career);
  return grid.map((d,index)=>({
    ...d,team:TEAM[d.teamId],controlled:d.teamId===teamId,position:index+1,progress:Math.max(0,(22-index)*.002),best:null,last:null,
    tyre:100,tyreTemp:88,compound:index%3===0?"MÉDIO":"MACIO",startCompound:index%3===0?"MÉDIO":"MACIO",usedCompounds:[],engine:92,engineTemp:92,energy:100,ers:100,fuel:100,damage:0,trackWarnings:0,penalty:0,status:"RUNNING",retired:false,drs:false,speed:0,laps:0,inPit:false,pitRemaining:0,pitStops:0,plannedStops:circuit.tyre>80?2:1,pitHistory:[],pit:null,pitCooldown:0,lastPitLap:-20,totalPitTime:0,lastPitService:null,active:false,
    paceMode:"normal",engineMode:"standard",ersMode:"balanced",targetCompound:index%3===0?"DURO":"MÉDIO",pitLap:Math.max(8,Math.round(circuit.laps*.42)+(index%5)),eliminated:false,score:0,
  }));
}

function trackGeometry(path) {
  const points = [...path.matchAll(/[ML]([0-9]+) ([0-9]+)/g)].map(([,x,y]) => [Number(x), Number(y)]);
  points.push(points[0]);
  const distances = [0];
  for (let index = 1; index < points.length; index++) {
    distances.push(distances[index - 1] + Math.hypot(
      points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
  }
  const distance = progress => {
    const position = Math.min(points.length - 1, Math.max(0, progress * (points.length - 1)));
    const index = Math.min(points.length - 2, Math.floor(position));
    return distances[index] + (distances[index + 1] - distances[index]) * (position - index);
  };
  return progress => distance(progress) / distances.at(-1);
}

export function mountLiveWeekend(root,careerState,callbacks={}){
  let career=clone(careerState);
  const circuit=career.technical.weekend.circuit||CIRCUITS_2026[0];
  const qa = new URLSearchParams(location.search).has("qa");
  const durationFor = phase => ({ Q1: 1080, Q2: 900, Q3: 720, SQ: 600 })[phase] || 3600;
  const track = buildTrackModel(circuit);
  const mapFraction = track.reference ? trackGeometry(circuit.trackPath) : progress => progress;
  const markerPositions = [0, ...track.sectors].map(mapFraction);
  const savedForecast = career.technical.weekend.liveRace?.weather?.forecast;
  const rainEvent = savedForecast ? savedForecast === "CHUVA PREVISTA"
    : rng(`${career.saveId}:${career.season}:${circuit.id}:weather`) > .64;
  const sim={phase:"practice",segment:"TL1",practice:1,elapsed:0,duration:durationFor("TL1"),speed:1,running:false,finished:false,drivers:driverGrid(career,circuit),selectedId:career.team.drivers[0]?.id,grid:null,sprintGrid:null,events:["Direção de prova: pista liberada."],radio:[{sender:"Lara",text:"Pista aberta. Confirme o programa dos dois carros.",priority:"normal"}],lastFrame:performance.now(),lastPaint:0,q1Out:[],q2Out:[],raceStarted:false,eventIndex:0,nextEventAt:240,raceControl:"GREEN",neutralRemaining:0,stats:{safetyCars:0,virtualSafetyCars:0,redFlags:0,retirements:0,penalties:0},weather:{condition:"SECO",air:24+Math.round(rng(circuit.id)*8),track:31+Math.round(rng(`${circuit.id}:track`)*12),rain:0,wet:0,forecast:rainEvent?"CHUVA PREVISTA":"ESTÁVEL"}};
  let raf=0,path=null,pathLength=1;
  const fullMap = "0 0 1000 520";
  let compactMap = fullMap;
  let accumulator = 0;
  sim.camera = "track";
  sim.mobileTab = "track";
  sim.checkered = false;
  const timingRows = new Map();
  const carMarkers = new Map();
  const compactLayout = matchMedia("(max-width: 880px), (max-width: 1000px) and (max-height: 520px) and (orientation: landscape)");
  const playerCarRating = developedCarRating(career, circuit);

  const pointAt = progress => path?.getPointAtLength(mapFraction(((progress % 1) + 1) % 1) * pathLength);

  const selected=()=>sim.drivers.find(d=>d.id===sim.selectedId)||sim.drivers[0];
  const isRaceSession=()=>sim.phase==="race"||sim.phase==="sprint";
  const isQualifyingSession=()=>sim.phase==="qualifying"||sim.phase==="sprint-qualifying";
  const sessionLaps=()=>sim.phase==="sprint"?Math.max(18,Math.round(circuit.laps*.34)):circuit.laps;
  const sessionName=()=>sim.phase==="practice"?`TREINO LIVRE ${sim.practice}`:sim.phase==="sprint-qualifying"?"CLASSIFICAÇÃO SPRINT":sim.phase==="sprint"?"SPRINT":sim.phase==="qualifying"?sim.segment:sim.phase==="race"?"CORRIDA":"PÓDIO";
  const sessionColor=()=>sim.phase==="race"?"#e8002d":sim.phase==="sprint"?"#ff5c00":isQualifyingSession()?"#b45cff":"#d9a632";
  const raceOrder = () => sim.drivers.slice().sort((a, b) =>
    Number(a.retired) - Number(b.retired) || b.progress - a.progress);
  const order = () => isRaceSession()
    ? sim.finished ? classifyFinish(sim.drivers) : raceOrder()
    : sim.drivers.slice().sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity));
  const activeCount=()=>sim.segment==="Q2"?16:sim.segment==="Q3"?10:22;
  const leader=()=>order().find(d=>!d.retired);
  const gapText = (driver, lead = leader()) => {
    if (driver.retired) return "DNF";
    if (!lead) return "—";
    if (driver === lead) return "LÍDER";
    const laps = Math.floor(lead.progress) - Math.floor(driver.progress);
    if (sim.finished && laps > 0) return `+${laps} V`;
    if (!sim.finished && lead.progress - driver.progress >= 1) return `+${Math.floor(lead.progress - driver.progress)} V`;
    if (sim.finished && Number.isFinite(driver.finishTime) && Number.isFinite(lead.finishTime)) {
      return `+${Math.max(0, driver.finishTime + driver.penalty - lead.finishTime - lead.penalty).toFixed(3)}`;
    }
    const interval = intervalAtGate(driver, lead);
    return interval === null ? "—" : `+${interval.toFixed(3)}`;
  };
  const raceControlMeta=()=>CONTROL[sim.raceControl]||CONTROL.GREEN;

  function render(){
    const rc=raceControlMeta();root.hidden=false;
    root.innerHTML = `<div class="broadcast-shell" data-view="${sim.mobileTab}" style="--session:${sessionColor()}">
      <header class="broadcast-header">
        <div class="broadcast-brand"><b>VALE</b><span>RACE CONTROL</span></div>
        <div class="broadcast-event"><b>${circuit.flag} ${esc(circuit.grandPrix)}</b><small>${career.season} · Etapa ${circuit.round} · ${(track.metres/1000).toFixed(3)} km</small><small id="mobile-race-lap" class="mobile-race-lap"></small></div>
        <div class="race-control-status" id="race-control-status" data-status="${sim.raceControl}"><strong>${rc.icon}</strong><span>${rc.label}</span></div>
        <div class="broadcast-clock"><small>${sessionName()}</small><strong id="live-clock">${fmtTime(sim.duration)}</strong></div>
        <button class="broadcast-exit" data-live="exit">Sair <span>e salvar</span></button>
      </header>
      <div class="session-toolbar">
        <div class="weather-hud desktop-weather"><b data-weather-condition>${sim.weather.condition}</b><span data-weather-values></span></div>
        <div class="speed-bank" aria-label="Comandos da sessão">
          ${[1, 2, 4, 8].map(speed => `<button data-live="speed" data-value="${speed}" aria-pressed="${sim.speed===speed}" class="${sim.speed===speed?"is-active":""}">${speed}×</button>`).join("")}
          <button data-live="pause">${sim.running?"Pausar":sim.elapsed?"Continuar":"Iniciar"}</button>
          <label class="speed-select"><select aria-label="Velocidade da simulação" data-live-speed>
            ${[1,2,4,8].map(speed=>`<option value="${speed}" ${sim.speed===speed?"selected":""}>${speed}×</option>`).join("")}
          </select></label>
          ${isRaceSession() ? '<button class="quick-pit" data-live="open-pit">Box</button>' : ''}
        </div>
        <div class="race-tabs" role="group" aria-label="Painel da corrida">
          ${[["track","Pista"],["strategy","Estratégia"],["timing","Tempos"]].map(([key,label])=>`<button type="button" data-live="mobile-tab" data-value="${key}" aria-pressed="${sim.mobileTab===key}">${label}</button>`).join("")}
        </div>
      </div>
      <main class="broadcast-main">
        <aside class="timing-tower" aria-label="Classificação ao vivo"><div class="timing-title"><b>POSIÇÃO</b><span id="live-lap-label">TEMPO</span></div><div id="timing-list"></div></aside>
        <section class="track-stage">
          <header class="track-heading"><div><p class="live-session-label">${sessionName()}</p><h1>${esc(circuit.name)}</h1></div><button class="camera-button" data-live="camera" aria-pressed="${sim.camera==="driver"}">Seguir piloto</button></header>
          <div class="track-map">
            <svg viewBox="0 0 1000 520" role="img" aria-label="Traçado ${track.reference ? "derivado de GPS" : "esquemático"} de ${esc(circuit.name)}">
              <path class="track-shadow" d="${circuit.trackPath}"/>
              <path id="live-track-line" class="track-line" d="${circuit.trackPath}"/>
              ${[0,1,2].map(index => {
                const offset = markerPositions[index] * 1000;
                const length = (markerPositions[index + 1] - markerPositions[index]) * 1000 - 4;
                return `<path class="track-sector track-sector--${index+1}" d="${circuit.trackPath}" pathLength="1000" stroke-dasharray="${length} ${1000-length}" stroke-dashoffset="${-offset}"/>`;
              }).join("")}
              <g class="sector-markers"></g>
              <g id="car-layer">${sim.drivers.map((driver,index)=>`<g class="map-car ${driver.controlled?"is-player":""}" data-car="${esc(driver.id)}"><circle r="${driver.controlled?13:9}" fill="${driver.team.color}"/><text x="0" y="3">${index+1}</text></g>`).join("")}</g>
            </svg>
            <div class="track-key"><span>S1</span><span>S2</span><span>S3</span></div>
          </div>
          <div class="driver-dash" id="driver-dash" aria-label="Dados do piloto selecionado"></div>
          <div class="mobile-dash" id="mobile-dash" aria-label="Painel do piloto"></div>
          <div class="race-control"><div class="race-control-flag" id="race-flag-icon" data-status="${sim.raceControl}">${rc.icon}</div><div><b id="race-flag-label">${rc.label}</b><span id="race-message">${esc(sim.events[0])}</span></div></div>
          <div id="session-summary" class="session-summary" hidden></div>
        </section>
        <aside class="pit-wall">
          <h2 class="pit-wall-heading">Estratégia e telemetria</h2>
          <div id="driver-selector" class="driver-selector">${career.team.drivers.map(driver=>`<button data-live="select-driver" data-id="${esc(driver.id)}" class="${sim.selectedId===driver.id?"is-active":""}">${portrait(driver)}<span>${flagHtml(driver.name)} ${esc(driver.name.split(" ").pop())}</span></button>`).join("")}</div>
          <div id="telemetry-panel"></div>
          <details class="mobile-telemetry"><summary>Telemetria ao vivo</summary>
            <div class="driver-dash" id="mobile-telemetry-dash"></div>
          </details>
          <div class="weather-hud mobile-weather"><b data-weather-condition>${sim.weather.condition}</b><span data-weather-values></span></div>
        </aside>
      </main>
      <footer class="broadcast-footer"><span id="phase-progress">${sessionName()}</span><div class="footer-track"><i id="phase-bar"></i></div><span>${sim.weather.forecast}</span></footer>
      ${isRaceSession() ? `<dialog class="quick-pit-dialog" aria-labelledby="quick-pit-title">
        <form method="dialog"><button class="pit-dialog-close" aria-label="Fechar box" autofocus>×</button></form>
        <h2 id="quick-pit-title">Parada no box</h2>
        <p class="quick-pit-driver"></p><p class="quick-pit-status" role="status"></p>
        <label class="control-label">Próximo pneu<select data-quick-compound>${Object.keys(COMPOUNDS).map(code=>`<option value="${code}">${code}</option>`).join("")}</select></label>
        <button class="pit-primary" data-live="confirm-pit">Confirmar parada</button>
      </dialog>` : ''}
    </div>`;
    timingRows.clear();
    carMarkers.clear();
    for (const car of root.querySelectorAll("[data-car]")) carMarkers.set(car.dataset.car, car);
    path=root.querySelector("#live-track-line");pathLength=path?.getTotalLength()||1;
    if (path) {
      const bounds = path.getBBox();
      const margin = 42;
      compactMap = `${bounds.x - margin} ${bounds.y - margin} ${bounds.width + 2 * margin} ${bounds.height + 2 * margin}`;
      root.querySelector(".sector-markers").innerHTML = [0, 1, 2].map(index => {
        const point = path.getPointAtLength(pathLength * markerPositions[index]);
        return `<circle cx="${point.x}" cy="${point.y}" r="6"/><text x="${point.x}" y="${point.y - 18}">${index ? "S"+(index+1) : "LARGADA"}</text>`;
      }).join("");
    }
    root.onclick=handleClick;root.oninput=handleInput;
    root.onchange = event => {
      if (event.target.dataset.setup) persist("Acerto atualizado durante a sessão.");
      if (event.target.hasAttribute("data-live-speed")) setSpeed(Number(event.target.value));
      if (event.target.hasAttribute("data-strategy")) {
        handleInput(event);
        paint(true);
      }
    };
    root.querySelector(".mobile-telemetry").ontoggle = () => paint(true);
    paint(true);
  }

  function pitDetail(d){if(!d.inPit||!d.pit)return d.pitHistory.length?`Último pit: serviço ${d.pitHistory.at(-1).service.toFixed(2)}s · total ${d.pitHistory.at(-1).total.toFixed(2)}s`:"Nenhuma parada realizada";const p=d.pit,stage=p.elapsed<p.entry?"ENTRADA":p.elapsed<p.entry+p.service?"SERVIÇO":"SAÍDA";return `${stage} · ${Math.max(0,d.pitRemaining).toFixed(1)}s restantes · total previsto ${p.total.toFixed(2)}s`}
  function telemetryHtml(){
    const d=selected(),setup=career.technical.setup;
    const header = `<h2>${flagHtml(d.name)} ${esc(d.name)}</h2><p class="driver-status"></p>`;
    const send = `<button class="pit-primary" data-live="toggle-track" ${!d.controlled||d.eliminated||sim.finished?"disabled":""}>${d.active?"Recolher ao box":"Enviar à pista"}</button>`;
    if(sim.phase==="practice")return `<section class="driver-live">${header}${send}<h3>Acerto do carro</h3>${[["frontWing","Asa dianteira"],["rearWing","Asa traseira"],["suspension","Suspensão"],["brakeBalance","Balanço de freio"]].map(([key,label])=>`<label class="live-range"><span>${label}<b>${setup[key]}</b></span><input data-setup="${key}" type="range" min="0" max="100" value="${setup[key]}" ${!d.controlled||sim.finished?"disabled":""}></label>`).join("")}</section>`;
    if(isQualifyingSession())return `<section class="driver-live">${header}${send}<p class="strategy-note">A volta de saída fica fora da classificação. Envie os dois carros antes de iniciar o relógio.</p></section>`;
    if (isRaceSession()) {
      const expanded = !compactLayout.matches;
      const choice = (label, key, values) => `<label class="control-label">${label}<select data-strategy="${key}">
        ${values.map(([value,text])=>`<option value="${value}" ${String(d[key])===String(value)?"selected":""}>${text}</option>`).join("")}
      </select></label>`;
      return `<section class="driver-live">${raceReadout(d)}
        <fieldset class="strategy-controls" ${!d.controlled||sim.finished||d.retired?"disabled":""}>
          ${choice("Ritmo", "paceMode", [["conserve","Poupar"],["normal","Normal"],["attack","Atacar"]])}
          ${choice("Próximo pneu", "targetCompound", Object.keys(COMPOUNDS).map(code=>[code,code]))}
          <button class="pit-primary pit-stop" data-live="pit"></button>
          <details class="strategy-details" ${expanded?"open":""}><summary>Ajustes finos</summary>
            ${choice("Motor", "engineMode", [["conserve","Conservar"],["standard","Padrão"],["push","Potência máxima"]])}
            ${choice("ERS", "ersMode", [["harvest","Recarregar"],["balanced","Equilibrado"],["deploy","Atacar"]])}
            ${choice("Plano de box", "plannedStops", (sim.phase==="sprint"?[0,1,2,3]:[1,2,3]).map(n=>[n,`${n} parada${n===1?"":"s"}`]))}
            <label class="control-label">Volta da parada<input data-strategy="pitLap" type="number" min="2" max="${sessionLaps()-1}" value="${d.pitLap}"></label>
          </details>
        </fieldset>
        <details class="radio-details" ${expanded?"open":""}><summary>Rádio da equipe</summary><div class="team-radio"></div></details>
      </section>`;
    }
    return `<section class="driver-live"><h2>Fim de semana concluído</h2><p>Resultado e troféu foram gravados no save.</p></section>`;
  }

  function raceReadout(driver) {
    const remaining = Math.max(0, sessionLaps() - driver.progress);
    const multiplier = { conserve: .93, standard: 1, push: 1.07 }[driver.engineMode];
    const margin = driver.fuelKg - remaining * track.fuelPerLap * multiplier;
    return `<div class="race-readout">
      <h2>${flagHtml(driver.name)} ${esc(driver.name)}</h2>
      <p>P${driver.position} · ${driver.retired ? esc(driver.status) : driver.finishTime !== null ? "Bandeirada" : gapText(driver)}</p>
      <div class="strategy-stats">
        <div><span>Combustível</span><strong>${driver.fuelKg.toFixed(1)} kg</strong></div>
        <div><span>Margem estimada</span><strong class="${margin < 0 ? "low-fuel" : ""}">${margin >= 0 ? "+" : ""}${margin.toFixed(1)} kg</strong></div>
        <div class="strategy-extra"><span>Motor</span><strong>${Math.round(driver.engineTemp)} °C</strong></div>
        <div class="strategy-extra"><span>Freios</span><strong>${Math.round(driver.brakeTemp)} °C</strong></div>
      </div>
      <p class="pit-detail">${pitDetail(driver)}</p>
    </div>`;
  }

  function paintDash(dash, driver) {
    const lap = driver.timing.best;
    const delta = deltaAtDistance(driver, sim.elapsed);
    const deltaLabel = delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(3)}`;
    const sectors = driver.timing.sectors.length ? driver.timing.sectors : driver.timing.last?.sectors || [];
    const throttle = driver.speed > 0 ? driver.throttle : 0;
    const brake = driver.speed > 0 ? driver.brake : 0;
    const mode = driver.inPit || !driver.active ? "BOX" : driver.aeroOpen ? "AERO RETA" : "AERO CURVA";
    dash.innerHTML = `
      <div class="dash-driver"><b>${esc(driver.name)}</b><span>${driver.retired ? esc(driver.status) : mode}</span></div>
      <div class="dash-primary">
        <div class="dash-speed"><strong>${Math.round(driver.speed)}</strong><span>km/h</span></div>
        <div class="dash-gear"><strong>${driver.speed >= 1 ? driver.gear : "N"}</strong><span>Marcha</span></div>
        <div class="dash-rpm"><span>RPM <b>${driver.speed >= 1 ? driver.rpm : 0}</b></span><meter min="0" max="13500" value="${driver.speed >= 1 ? driver.rpm : 0}"></meter></div>
        <div class="dash-delta ${delta > 0 ? "is-slower" : delta !== null ? "is-faster" : ""}"><strong>${deltaLabel}</strong><span>Δ volta</span></div>
      </div>
      <div class="dash-sectors">${[0,1,2].map(index=>`<div><span>S${index+1}</span><strong>${Number.isFinite(sectors[index]) ? sectors[index].toFixed(3) : "—"}</strong></div>`).join("")}<div><span>Melhor volta</span><strong>${lapTime(lap?.time)}</strong></div></div>
      <div class="dash-electrics">
        <div><span>Acelerador <b>${throttle}%</b></span><meter class="throttle" min="0" max="100" value="${throttle}"></meter></div>
        <div><span>Freio <b>${brake}%</b></span><meter class="brake" min="0" max="100" value="${brake}"></meter></div>
        <div><span>ERS <b>${driver.ersMJ.toFixed(2)} MJ</b></span><meter class="ers" min="0" max="${ERS_CAPACITY}" value="${driver.ersMJ}"></meter></div>
      </div>
      <div class="dash-resources"><span><b>${driver.compound}</b> · ${Math.round(driver.tyre)}% · ${Math.round(driver.tyreTemp)} °C · ${driver.tyreAge.toFixed(1)} V</span><span>${driver.fuelKg.toFixed(1)} kg</span><span>${driver.electricalPowerKW>0?"+" : ""}${driver.electricalPowerKW} kW</span></div>`;
  }

  function paintMobileDash(driver, sorted) {
    const dash = root.querySelector("#mobile-dash");
    const ahead = sorted[driver.position - 2];
    const delta = isRaceSession() ? (ahead ? gapText(driver, ahead) : "—") : lapTime(driver.best);
    const position = isRaceSession() ? `P${driver.position} · ` : "";
    dash.innerHTML = `
      <div class="mobile-dash__identity"><b>${position}${esc(driver.name)}</b><span>${driver.retired ? esc(driver.status) : driver.inPit ? "No box" : `${driver.compound} · ${Math.round(driver.tyre)}%`}</span></div>
      <div class="mobile-dash__metrics">
        <div><strong>${Math.round(driver.speed)}</strong><small>km/h</small></div>
        <div><strong>${driver.speed >= 1 ? driver.gear : "N"}</strong><small>Marcha</small></div>
        <div><strong>${delta}</strong><small>${isRaceSession() ? "Carro à frente" : "Melhor volta"}</small></div>
      </div>`;
  }

  function pitCommand(driver) {
    if (!driver.controlled) return { label: "Box", status: "Selecione um piloto da sua equipe.", blocked: true };
    if (driver.retired) return { label: "Box", status: "Carro fora da corrida.", blocked: true };
    if (driver.inPit) return { label: "No box", status: pitDetail(driver), blocked: true };
    if (sim.checkered || sim.finished || Math.floor(driver.progress) >= sessionLaps() - 1) {
      return { label: "Box", status: "Parada indisponível na volta final.", blocked: true };
    }
    if (driver.pitCooldown > 0) return { label: "Box", status: "Aguarde uma volta após a parada.", blocked: true };
    return driver.pitRequested
      ? { label: "Box ✓", status: "Entrada no fim da volta.", blocked: false }
      : { label: "Box", status: "Escolha o próximo pneu e confirme a parada.", blocked: false };
  }

  function paintQuickPit(driver) {
    const state = pitCommand(driver);
    const shortcut = root.querySelector('[data-live="open-pit"]');
    shortcut.textContent = state.label;
    shortcut.dataset.requested = String(driver.pitRequested);
    const dialog = root.querySelector(".quick-pit-dialog");
    if (!dialog.open) return;
    const confirm = dialog.querySelector('[data-live="confirm-pit"]');
    const status = dialog.querySelector(".quick-pit-status");
    dialog.querySelector(".quick-pit-driver").textContent = driver.name;
    if (status.textContent !== state.status) status.textContent = state.status;
    dialog.querySelector("[data-quick-compound]").disabled = state.blocked || driver.pitRequested;
    confirm.disabled = state.blocked;
    confirm.textContent = driver.pitRequested ? "Cancelar parada" : "Confirmar parada";
  }

  function updateRacePanel(panel, driver) {
    panel.querySelector(".race-readout").outerHTML = raceReadout(driver);
    const radio = panel.querySelector(".team-radio");
    radio.innerHTML = `${sim.radio.slice(0,3).map(item =>
      `<p class="${item.priority}"><strong>${esc(item.sender)}</strong> ${esc(item.text)}</p>`).join("")}`;
    const controls = panel.querySelector(".strategy-controls");
    controls.disabled = !driver.controlled || driver.retired || driver.finishTime !== null || sim.finished;
    const pit = controls.querySelector('[data-live="pit"]');
    pit.disabled = pitCommand(driver).blocked;
    pit.textContent = driver.inPit ? pitDetail(driver) : driver.retired ? "CARRO FORA" :
      driver.pitCooldown > 0 ? "Aguarde uma volta" : driver.pitRequested ? "Cancelar parada" : "Chamar para o box";
    for (const key of ["pitLap", "targetCompound"]) {
      const field = controls.querySelector(`[data-strategy="${key}"]`);
      if (field !== document.activeElement) field.value = driver[key];
    }
  }

  function paintTiming(list, sorted, lead) {
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    for (const [index, driver] of sorted.entries()) {
      let row = timingRows.get(driver.id);
      if (!row) {
        row = document.createElement("button");
        row.type = "button";
        row.dataset.live = "select-driver";
        row.dataset.id = driver.id;
        row.innerHTML = `<b></b><i style="--team:${driver.team.color}"></i><span>${flagHtml(driver.name)} <strong>${esc(driver.name.split(" ").pop().slice(0, 14))}</strong></span><small></small>`;
        row.setAttribute("aria-label", driver.name);
        timingRows.set(driver.id, row);
      }
      row.className = "timing-row";
      row.classList.toggle("is-player", driver.controlled);
      row.classList.toggle("is-out", driver.eliminated || driver.retired);
      row.classList.toggle("is-pit", driver.inPit);
      row.setAttribute("aria-pressed", String(driver.id === sim.selectedId));
      row.firstElementChild.textContent = index + 1;
      row.lastElementChild.textContent = isRaceSession()
        ? driver.inPit ? `PIT ${driver.pitRemaining.toFixed(1)}s` : gapText(driver, lead)
        : driver.best ? lapTime(driver.best) : "SEM TEMPO";
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
    }
    if (focused && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }

  function paint(force=false){
    const now=performance.now();if(!force&&now-sim.lastPaint<110)return;sim.lastPaint=now;const sorted=order(),lead=sorted.find(d=>!d.retired);sorted.forEach((d,i)=>d.position=i+1);
    const compact = compactLayout.matches;
    const mapVisible = !compact || sim.mobileTab === "track";
    const strategyVisible = !compact || sim.mobileTab === "strategy";
    const list = root.querySelector("#timing-list");
    if (!list) return;
    if (force || !compact || sim.mobileTab === "timing") paintTiming(list, sorted, lead);
    const lap = isRaceSession() ? `VOLTA ${clamp(Math.floor(lead?.progress || 0) + 1, 1, sessionLaps())}/${sessionLaps()}` : "";
    root.querySelector("#live-lap-label").textContent = lap || "TEMPO";
    root.querySelector("#mobile-race-lap").textContent = lap || sim.weather.condition;
    const clock=root.querySelector("#live-clock");if(clock)clock.textContent=fmtTime(isRaceSession()?sim.elapsed:sim.duration-sim.elapsed);
    const bar=root.querySelector("#phase-bar");if(bar)bar.style.width=`${clamp((isRaceSession()?(lead?.progress||0)/sessionLaps():sim.elapsed/sim.duration)*100)}%`;
    const meta=raceControlMeta(),rc=root.querySelector("#race-control-status"),ri=root.querySelector("#race-flag-icon"),rl=root.querySelector("#race-flag-label");if(rc){rc.dataset.status=sim.raceControl;rc.querySelector("strong").textContent=meta.icon;rc.querySelector("span").textContent=meta.label}if(ri){ri.dataset.status=sim.raceControl;ri.textContent=meta.icon}if(rl)rl.textContent=meta.label;
    for (const label of root.querySelectorAll("[data-weather-condition]")) label.textContent = sim.weather.condition;
    for (const label of root.querySelectorAll("[data-weather-values]")) {
      label.textContent = `AR ${sim.weather.air}° · PISTA ${Math.round(sim.weather.track)} °C · UMIDADE DA PISTA ${Math.round(sim.weather.wet)}%`;
    }
    const panel = root.querySelector("#telemetry-panel");
    const driver = selected();
    if (panel.dataset.driverId !== driver.id) {
      panel.innerHTML = telemetryHtml();
      panel.dataset.driverId = driver.id;
    }
    if (isRaceSession()) {
      if (strategyVisible || force) updateRacePanel(panel, driver);
      if (compact) paintQuickPit(driver);
    } else {
      const status = panel.querySelector(".driver-status");
      if (status) status.textContent = driver.eliminated ? "Eliminado" : driver.active ? "Em pista" : "Nos boxes";
      const send = panel.querySelector('[data-live="toggle-track"]');
      if (send) {
        send.textContent = driver.active ? "Recolher ao box" : "Enviar à pista";
        send.disabled = !driver.controlled || driver.eliminated || sim.finished;
      }
    }
    if (!compact) paintDash(root.querySelector("#driver-dash"), driver);
    if (compact && strategyVisible && root.querySelector(".mobile-telemetry").open) {
      paintDash(root.querySelector("#mobile-telemetry-dash"), driver);
    }
    if (!mapVisible) return;
    if (compact) paintMobileDash(driver, sorted);
    const svg = path?.ownerSVGElement;
    if (svg) {
      const point = pointAt(driver.progress);
      const view = sim.camera === "driver" ? `${point.x - 220} ${point.y - 130} 440 260` : compact ? compactMap : fullMap;
      if (svg.getAttribute("viewBox") !== view) svg.setAttribute("viewBox", view);
    }
    for(const d of sim.drivers){const car=carMarkers.get(d.id);if(!car||d.eliminated&&isQualifyingSession()){if(car)car.style.opacity=".15";continue}const point=pointAt(d.progress);if(point)car.setAttribute("transform",`translate(${point.x} ${point.y})`);car.style.opacity=d.retired?".12":d.active||isRaceSession()?"1":".32"}
  }

  function pushEvent(text,radio=null){sim.events.unshift(text);sim.events=sim.events.slice(0,20);const msg=root.querySelector("#race-message");if(msg)msg.textContent=text;if(radio){sim.radio.unshift(radio);sim.radio=sim.radio.slice(0,8)}}
  function setControl(status,duration=0,message=""){sim.raceControl=status;sim.neutralRemaining=duration;if(message)pushEvent(message)}
  function updateWeather(dt){if(rainEvent&&isRaceSession()){const lap=leader()?.progress||0,target=lap>sessionLaps()*.28&&lap<sessionLaps()*.72?72:0;sim.weather.rain+=Math.sign(target-sim.weather.rain)*Math.min(Math.abs(target-sim.weather.rain),dt*1.1)}sim.weather.wet=clamp(sim.weather.wet+(sim.weather.rain>8?dt*.7:-dt*.28));sim.weather.track=clamp(sim.weather.track+(sim.weather.rain>10?-dt*.03:dt*.008),18,48);sim.weather.condition=sim.weather.rain>48?"CHUVA FORTE":sim.weather.rain>8?"CHUVA":sim.weather.wet>18?"PISTA ÚMIDA":"SECO"}
  function setupFit(driver){return driver.controlled ? setupScore(career.technical, circuit) : 90;}
  const rivalTeamRating = id => career.paddock?.rivals[id]?.overall ?? 68;
  function clearCar(driver, race = false) {
    const fuel = race ? stintFuel(track, sessionLaps()) : Math.max(12, track.fuelPerLap * 8);
    initializeCar(driver, fuel);
    driver.timing = newTiming(0, race && driver.progress >= 0);
    driver.best = null;
    driver.last = null;
    driver.finishTime = null;
  }

  function driveCar(driver, dt, { gapSeconds, maxProgress, neutral } = {}) {
    const qualifying = isQualifyingSession(), racing = isRaceSession();
    const rating = driver.controlled ? playerCarRating : rivalTeamRating(driver.teamId);
    const ability = (driver.overall * .6 + rating * .3 + setupFit(driver) * .1 - 90) / 480;
    const reference = (qualifying || racing ? 1 : .974) + ability;
    const previous = driver.progress;
    driver.progress += driveStep(driver, track, dt, {
      performance: reference, trackTemp: sim.weather.track, wetness: sim.weather.wet, neutral,
      gapSeconds, maxProgress, session: qualifying ? "qualifying" : racing ? "race" : "practice",
      reliability: driver.controlled ? career.technical.car.reliability : 70,
    });
    recordTiming(driver, previous, driver.progress, sim.elapsed - dt, dt, driver.controlled,
      ["RED", "SC", "VSC", "YELLOW"].includes(neutral), track.sectors);
    driver.best = driver.timing.best?.time ?? null;
    driver.last = driver.timing.last?.time ?? null;
  }

  function timedSessionTick(dt) {
    const contenders = sim.drivers.filter(driver => !driver.eliminated).slice(0, activeCount());
    for (const [index, driver] of contenders.entries()) {
      if (!driver.controlled) driver.active = sim.elapsed >= 8 + index * 3;
      if (!driver.active) continue;
      if (driver.fuelKg < track.fuelPerLap * .2 || driver.tyre < 23) {
        const best = driver.timing.best;
        const oldProgress = Math.ceil(driver.progress);
        clearCar(driver);
        driver.timing = newTiming(sim.elapsed);
        driver.timing.best = best;
        driver.best = best?.time ?? null;
        driver.progress = oldProgress;
        driver.tyre = 100;
        driver.active = !driver.controlled;
        if (driver.controlled) pushEvent(`${driver.name} recolheu. Novo jogo e combustível disponíveis.`);
        continue;
      }
      driveCar(driver, dt);
    }
  }
  function chooseIncidentDriver(seed){const eligible=sim.drivers.filter(d=>!d.retired&&!d.inPit&&d.finishTime===null);return eligible[Math.floor(rng(seed)*eligible.length)]}
  function maybeRaceEvent(){
    if(sim.elapsed<sim.nextEventAt||sim.raceControl!=="GREEN")return;const index=sim.eventIndex++,roll=rng(`${career.saveId}:${career.season}:${circuit.id}:${sim.phase}:event:${index}`),lap=Math.floor(leader()?.progress||0)+1;sim.nextEventAt+=220+Math.round(rng(`${circuit.id}:spacing:${index}`)*160);
    if(roll<.07&&sim.stats.redFlags<1){sim.stats.redFlags++;setControl("RED",55,`🔴 Bandeira vermelha na volta ${lap}. Sessão interrompida; relógio e carros neutralizados.`);return}
    if(roll<.16&&sim.stats.safetyCars<2){sim.stats.safetyCars++;setControl("SC",110,"SC Safety Car na pista. Pelotão deve reduzir e não pode ultrapassar.");return}
    if(roll<.27&&sim.stats.virtualSafetyCars<2){sim.stats.virtualSafetyCars++;setControl("VSC",70,"VSC acionado. Todos devem respeitar o delta mínimo.");return}
    if(roll<.39){setControl("YELLOW",28,`🟡 Bandeira amarela no setor ${1+index%3}. Ultrapassagens proibidas.`);return}
    if(roll<.49){const d=chooseIncidentDriver(`limits:${index}`);if(!d)return;d.trackWarnings++;setControl("BLACK_WHITE",18,`◩ Bandeira preta e branca para ${d.name}: limites de pista (${d.trackWarnings}/3).`);if(d.trackWarnings>=3){d.penalty+=5;sim.stats.penalties++;pushEvent(`${d.name} recebe +5s por reincidência nos limites de pista.`)}return}
    if(roll<.55&&sim.stats.retirements<4){const d=chooseIncidentDriver(`retirement:${index}`);if(!d)return;d.retired=true;d.status=rng(`cause:${index}`)>.5?"DNF · FALHA MECÂNICA":"DNF · ACIDENTE";d.speed=0;sim.stats.retirements++;setControl(roll<.525?"VSC":"YELLOW",roll<.525?65:32,`${d.name} abandona: ${d.status.replace("DNF · ","").toLowerCase()}.`);return}
    const selectedDriver=sim.drivers.find(d=>d.controlled&&!d.retired);if(selectedDriver){const messages=["Ritmo estável. Cuide da temperatura dos pneus.","Janela de boxes atualizada conforme o tráfego.","Piloto, use a energia elétrica em reta. O modo de ataque consome a reserva mais rápido.",rainEvent?"Chuva no radar. Prepare intermediários.":"Condições estáveis até a bandeirada."];pushEvent(`Rádio: ${messages[index%messages.length]}`,{sender:"Lara",text:messages[index%messages.length],priority:index%3===0?"urgent":"normal"})}
  }
  function updateControl(dt){if(!sim.neutralRemaining)return;sim.neutralRemaining-=dt;if(sim.neutralRemaining<=0){sim.neutralRemaining=0;setControl("GREEN",0,"🟢 Pista liberada. Bandeira verde e ultrapassagens autorizadas.")}}
  function finishPit(d){const p=d.pit;d.inPit=false;d.tyre=100;d.compound=p.compound;d.tyreTemp=COMPOUNDS[d.compound].cold;d.tyreAge=0;d.usedCompounds.push(d.compound);d.pitCooldown=1;d.totalPitTime+=p.total;d.pitHistory.push({...p,lap:d.lastPitLap,compound:d.compound});d.lastPitService=p.service;d.pit=null;d.pitRemaining=0;const nextFraction=(d.pitStops+1)/(d.plannedStops+1);d.pitLap=clamp(Math.round(sessionLaps()*nextFraction),Math.floor(d.progress)+2,sessionLaps()-1);pushEvent(`${d.name}: serviço ${p.service.toFixed(2)}s, tempo total de box ${p.total.toFixed(2)}s, pneus ${d.compound.toLowerCase()}.`,d.controlled?{sender:"Diego",text:`Parada concluída em ${p.service.toFixed(2)}s; perda total ${p.total.toFixed(2)}s.`,priority:"normal"}:null)}
  function neutralRaceStep(driver) {
    driver.speed = driver.velocity = driver.throttle = driver.brake = driver.electricalPowerKW = 0;
    driver.aeroOpen = false;
    driver.timing.valid = false;
  }

  function raceTick(dt) {
    updateWeather(dt);
    if (!sim.checkered) {
      updateControl(dt);
      maybeRaceEvent();
    }
    const neutral = sim.raceControl;
    if (neutral === "RED") {
      for (const driver of sim.drivers) neutralRaceStep(driver);
      return;
    }
    sim.wetRace ||= sim.weather.wet >= 18;
    const running = raceOrder().filter(driver => !driver.retired && driver.finishTime === null);
    const constrained = ["SC", "VSC", "YELLOW"].includes(neutral);
    let ahead = null;
    for (const driver of running) {
      let available = dt;
      if (driver.inPit) {
        const used = Math.min(available, driver.pitRemaining);
        driver.pitRemaining -= used;
        driver.pit.elapsed += used;
        available -= used;
        const rolling = driver.pit.elapsed < driver.pit.entry || driver.pit.elapsed >= driver.pit.entry + driver.pit.service;
        driver.speed = rolling ? 80 : 0;
        driver.velocity = driver.speed / 3.6;
        driver.throttle = driver.brake = driver.electricalPowerKW = 0;
        driver.aeroOpen = false;
        if (driver.pitRemaining < 1e-6) finishPit(driver);
        if (available < 1e-6) continue;
      }

      const oldLap = Math.floor(driver.progress);
      const gapSeconds = ahead
        ? Math.max(0, ahead.progress - driver.progress) * track.metres / Math.max(18, ahead.velocity)
        : Infinity;
      const maxProgress = constrained && ahead ? Math.max(driver.progress, ahead.progress - 8 / track.metres) : Infinity;
      driveCar(driver, available, { gapSeconds, maxProgress, neutral });
      ahead = driver;

      const lap = Math.floor(driver.progress);
      if (lap > oldLap) {
        driver.laps = lap;
        if (driver.pitCooldown > 0) driver.pitCooldown--;
        if (sim.checkered || lap >= sessionLaps()) {
          driver.finishTime = driver.timing.passes.at(-1).time;
          driver.progress = lap;
          driver.speed = driver.velocity = 0;
          if (!sim.checkered) {
            sim.checkered = true;
            sim.finishDeadline = sim.elapsed + circuit.lapSeconds * 3.5;
            setControl("CHEQUERED", 0, "Bandeira quadriculada. Os carros completam a volta em andamento.");
          }
          continue;
        }
      }
      if (driver.fuelKg <= 0 || driver.damage >= 100) {
        driver.retired = true;
        driver.status = driver.fuelKg <= 0 ? "DNF · SEM COMBUSTÍVEL" : "DNF · FALHA MECÂNICA";
        driver.speed = driver.velocity = 0;
        sim.stats.retirements++;
        pushEvent(`${driver.name} abandona: ${driver.status.split(" · ")[1].toLowerCase()}.`);
        ahead = null;
        continue;
      }
      if (sim.checkered || driver.pitCooldown > 0 || lap >= sessionLaps() - 1) continue;
      const wetNeeded = sim.weather.wet > 34 && COMPOUNDS[driver.compound].water === 0;
      const dries = sim.weather.wet < 13 && COMPOUNDS[driver.compound].water > 0 && !driver.controlled;
      const scheduled = lap >= driver.pitLap && driver.pitStops < driver.plannedStops;
      if (wetNeeded && !driver.controlled) {
        driver.targetCompound = sim.weather.wet > 63 ? "CHUVA" : "INTERMEDIÁRIO";
        driver.pitRequested = true;
      } else if (dries) {
        driver.targetCompound = "MÉDIO";
        driver.pitRequested = true;
      } else if (scheduled || (!driver.controlled && driver.tyre < 18)) {
        driver.pitRequested = true;
      }
      if (driver.pitRequested && driver.progress % 1 >= .94) startPit(driver);
    }
    if (sim.checkered && sim.elapsed >= sim.finishDeadline) {
      for (const driver of sim.drivers.filter(item => !item.retired && item.finishTime === null)) {
        driver.retired = true;
        driver.status = "DNF · SEM BANDEIRADA";
        sim.stats.retirements++;
      }
    }
    if (sim.drivers.every(driver => driver.retired || driver.finishTime !== null)) {
      if (sim.phase === "sprint") finishSprint();
      else finishRace();
    }
  }

  function tick(now) {
    const wallTime = Math.min(.08, (now - sim.lastFrame) / 1000);
    sim.lastFrame = now;
    accumulator += wallTime * (qa ? 4400 : simulationSpeedMultiplier(sim.speed));
    const step = .25;
    while (accumulator >= step && sim.running && !sim.finished) {
      const dt = isRaceSession() ? step : Math.min(step, sim.duration - sim.elapsed);
      if (dt <= 0) { finishSession(); break; }
      accumulator -= dt;
      sim.elapsed += dt;
      if (isRaceSession()) raceTick(dt);
      else {
        timedSessionTick(dt);
        if (sim.elapsed >= sim.duration) finishSession();
      }
    }
    paint();
    if (sim.running) raf = requestAnimationFrame(tick);
  }

  function saveTelemetry() {
    const weekend = career.technical.weekend;
    weekend.telemetryReport ||= {};
    weekend.telemetryReport[sim.segment] = sim.drivers.filter(driver => driver.controlled).map(driver => ({
      id: driver.id, name: driver.name, best: driver.timing.best, last: driver.timing.last,
      completedLaps: Math.floor(driver.progress), fuelKg: +driver.fuelKg.toFixed(2),
      sourceModel: "2026",
      pitHistory: driver.pitHistory.map(stop => ({ lap: stop.lap + 1, compound: stop.compound, time: +stop.total.toFixed(2) })),
    }));
  }
  function finishSession(){sim.running=false;sim.finished=true;sim.elapsed=sim.duration;saveTelemetry();if(sim.phase==="practice")finishPractice();else if(isQualifyingSession())finishQualifying();else if(sim.phase==="sprint")finishSprint();else if(sim.phase==="race")finishRace()}
  function finishPractice(){const sorted=order();career.technical.weekend.practiceRuns.push({session:`TL${sim.practice}`,pace:sorted[0]?.best ?? null,setup:Math.round(Object.values(career.technical.setup).reduce((a,b)=>a+b,0)/4),tyreWear:Math.round(100-(selected()?.tyre||100))});career.technical.weekend.telemetry={pace:selected()?.best ?? null,setup:Math.round(Object.values(career.technical.setup).reduce((a,b)=>a+b,0)/4),tyreWear:Math.round(100-(selected()?.tyre||100)),confidence:68+sim.practice*8};const button=circuit.sprint?"AVANÇAR PARA CLASSIFICAÇÃO SPRINT":sim.practice<3?`AVANÇAR PARA TL${sim.practice+1}`:"AVANÇAR PARA CLASSIFICAÇÃO";showSummary(`TL${sim.practice} CONCLUÍDO`,sorted.slice(0,10),button);persist(`TL${sim.practice} concluído em ${circuit.name}.`)}
  function finishQualifying(){const sorted=order().filter(d=>!d.eliminated);if(sim.phase==="sprint-qualifying"){const grid=sorted.slice();grid.forEach((d,i)=>d.position=i+1);sim.sprintGrid=grid;showSummary("GRID DA SPRINT DEFINIDO",grid.slice(0,10),"INICIAR SPRINT");persist(`Grid da Sprint definido para ${circuit.name}.`);return}if(sim.segment==="Q1"){const out=sorted.slice(16);out.forEach(d=>d.eliminated=true);sim.q1Out=out;showSummary("Q1 CONCLUÍDO",sorted.slice(0,16),"AVANÇAR PARA Q2");persist("Telemetria de Q1 gravada.")}else if(sim.segment==="Q2"){const out=sorted.slice(10);out.forEach(d=>d.eliminated=true);sim.q2Out=out;showSummary("Q2 CONCLUÍDO",sorted.slice(0,10),"AVANÇAR PARA Q3");persist("Telemetria de Q2 gravada.")}else{const top=sorted.slice(0,10),grid=[...top,...sim.q2Out,...sim.q1Out];grid.forEach((d,i)=>d.position=i+1);sim.grid=grid;career.technical.weekend.qualifying=grid.map(d=>({driverId:d.id,name:d.name,teamId:d.teamId,position:d.position,bestLap:d.best}));career.technical.weekend.phase="grid-set";showSummary("GRID DE LARGADA DEFINIDO",grid.slice(0,10),"INICIAR CORRIDA");persist(`Grid completo definido para ${circuit.name}.`)}}
  function showMobileTab(value) {
    sim.mobileTab = value;
    root.querySelector(".broadcast-main").scrollTop = 0;
    root.querySelector(".broadcast-shell").dataset.view = value;
    root.querySelectorAll('[data-live="mobile-tab"]').forEach(item => {
      item.setAttribute("aria-pressed", String(item.dataset.value === value));
    });
  }
  function showSummary(title,drivers,button){showMobileTab("track");const pause=root.querySelector('[data-live="pause"]');if(pause)pause.disabled=true;const box=root.querySelector("#session-summary");if(!box)return;box.hidden=false;box.innerHTML=`<div class="summary-card"><p class="eyebrow">Resultado da sessão</p><h2>${title}</h2><div class="summary-results">${drivers.slice(0,10).map((d,i)=>`<span><b>P${i+1}</b><i style="--team:${d.team.color}"></i>${flagHtml(d.name)} ${esc(d.name)}<small>${isRaceSession()?gapText(d,drivers[0]):d.best?lapTime(d.best):"—"}</small></span>`).join("")}</div><button class="pit-primary" data-live="next-session">${button}</button></div>`}
  function resetDrivers(keepGrid = false) {
    accumulator = 0;
    for (const driver of sim.drivers) {
      Object.assign(driver, { active: false, tyre: 100, laps: 0, inPit: false, progress: 0 });
      if (!keepGrid) driver.eliminated = false;
      clearCar(driver);
    }
  }
  function nextSession(){const box=root.querySelector("#session-summary");if(box)box.hidden=true;sim.finished=false;sim.elapsed=0;sim.running=false;if(sim.phase==="practice"&&circuit.sprint){sim.phase="sprint-qualifying";sim.segment="SQ";sim.duration=durationFor("SQ");resetDrivers()}else if(sim.phase==="practice"&&sim.practice<3){sim.practice++;sim.segment=`TL${sim.practice}`;sim.duration=durationFor(sim.segment);resetDrivers()}else if(sim.phase==="practice"||sim.phase==="sprint"){sim.phase="qualifying";sim.segment="Q1";sim.duration=durationFor("Q1");sim.q1Out=[];sim.q2Out=[];resetDrivers()}else if(sim.phase==="sprint-qualifying"){startRaceLike("sprint");return}else if(sim.phase==="qualifying"&&sim.segment==="Q1"){sim.segment="Q2";sim.duration=durationFor("Q2");resetDrivers(true)}else if(sim.phase==="qualifying"&&sim.segment==="Q2"){sim.segment="Q3";sim.duration=durationFor("Q3");resetDrivers(true)}else if(sim.phase==="qualifying"){startRaceLike("race");return}render()}
  function startRaceLike(type) {
    sim.phase = type;
    sim.segment = type === "sprint" ? "SPRINT" : "RACE";
    sim.duration = circuit.lapSeconds * sessionLaps();
    sim.elapsed = 0;
    sim.finished = sim.running = sim.checkered = sim.wetRace = false;
    sim.eventIndex = sim.neutralRemaining = 0;
    sim.nextEventAt = 240;
    sim.raceControl = "GREEN";
    sim.stats = { safetyCars: 0, virtualSafetyCars: 0, redFlags: 0, retirements: 0, penalties: 0 };
    sim.weather.wet = sim.weather.rain = 0;
    sim.weather.condition = "SECO";
    accumulator = 0;
    const grid = (type === "sprint" ? sim.sprintGrid : sim.grid) || order();
    sim.drivers = grid.map((driver, index) => {
      const compound = index < 10 ? "MACIO" : "MÉDIO";
      const planned = type === "sprint" ? 0 : circuit.tyre > 82 ? 2 : 1;
      const pitLap = Math.max(4, Math.round(sessionLaps() / (planned + 1)) + index % 5 - 2);
      const car = {
        ...driver, active: true, eliminated: false, position: index + 1, progress: -index * 8 / track.metres,
        tyre: 100, compound, startCompound: compound, usedCompounds: [compound], laps: 0,
        pitStops: 0, plannedStops: planned, pitHistory: [], pit: null, pitRemaining: 0, pitRequested: false,
        pitCooldown: 0, lastPitLap: -20, totalPitTime: 0, lastPitService: null, inPit: false,
        damage: 0, trackWarnings: 0, penalty: 0, status: "RUNNING", retired: false,
        pitLap, targetCompound: compound === "MACIO" ? "MÉDIO" : "DURO",
      };
      clearCar(car, true);
      return car;
    });
    pushEvent(type === "sprint" ? "Grid da Sprint pronto. Parada opcional." : "Grid pronto. Em corrida seca, complete uma parada e use dois compostos secos.");
    render();
  }

  function requestPit(driver) {
    if (pitCommand(driver).blocked) return;
    driver.pitRequested = !driver.pitRequested;
    pushEvent(driver.pitRequested
      ? `${driver.name} recebeu a ordem. Entrada no fim da volta.`
      : `Parada de ${driver.name} cancelada.`);
  }

  function startPit(driver) {
    const lap = Math.floor(driver.progress);
    if (!driver.controlled && sim.phase === "race" && sim.weather.wet < 18 &&
        driver.pitStops === 0 && driver.targetCompound === driver.startCompound) {
      driver.targetCompound = driver.startCompound === "MACIO" ? "MÉDIO" : "DURO";
    }
    const crew = career.team.staff.filter(item => ["Operações", "Corrida"].includes(item.department));
    const rating = driver.controlled && crew.length ? crew.reduce((sum, person) => sum + person.rating, 0) / crew.length : 72;
    const timing = calculatePitTiming({ pitLoss: circuit.pitLoss, teamId: driver.teamId, crew: rating,
      seed: `${driver.id}:pit:${driver.pitStops}:${lap}` });
    driver.inPit = true;
    driver.pitRequested = false;
    driver.pitStops++;
    driver.lastPitLap = lap;
    driver.lastPitService = timing.service;
    driver.pit = { ...timing, elapsed: 0, compound: driver.targetCompound };
    driver.pitRemaining = timing.total;
    driver.timing.valid = false;
    pushEvent(`${driver.name} entrou nos boxes. Perda projetada: ${timing.total.toFixed(2)}s.`);
  }
  function meetsDryRule(driver) {
    const dryCompounds = new Set(driver.usedCompounds.filter(compound => ["MACIO", "MÉDIO", "DURO"].includes(compound)));
    return driver.pitHistory.length > 0 && dryCompounds.size >= 2;
  }
  function raceRows() {
    for (const driver of sim.drivers) {
      if (sim.phase === "race" && !sim.wetRace && !meetsDryRule(driver) && !driver.retired) {
        driver.penalty += 20;
        sim.stats.penalties++;
      }
    }
    const result = classifyFinish(sim.drivers);
    return result.map((driver, index) => ({
      driverId: driver.id, name: driver.name, teamId: driver.teamId, teamName: driver.team.name,
      flag: COUNTRY_LABEL[nationality(driver.name)] || "🏁", position: index + 1,
      compound: driver.compound, tyre: Math.round(driver.tyre), pitStops: driver.pitStops,
      pitService: driver.lastPitService, totalPitTime: +driver.totalPitTime.toFixed(2),
      penalty: driver.penalty, status: driver.retired ? "DNF" : "FINISHED",
      reason: driver.retired ? driver.status : null, bestLap: driver.best,
      laps: Math.floor(driver.progress), finishTime: driver.finishTime, gapLabel: gapText(driver, result[0]),
      ruleCompliant: sim.phase === "sprint" || sim.wetRace || meetsDryRule(driver),
    }));
  }

  function finishSprint() {
    if (sim.finished) return;
    sim.running = false;
    sim.finished = true;
    sim.raceControl = "CHEQUERED";
    saveTelemetry();
    delete career.technical.weekend.liveRace;
    const saved = recordSprintResult(career, raceRows(), { ...sim.stats, season: career.season, circuitId: circuit.id });
    if (saved.ok) career = saved.state;
    persist(saved.reason);
    showSummary("SPRINT CONCLUÍDA", order().slice(0, 10), "AVANÇAR PARA CLASSIFICAÇÃO");
  }

  function finishRace() {
    sim.running = false;
    sim.finished = true;
    sim.raceControl = "CHEQUERED";
    saveTelemetry();
    delete career.technical.weekend.liveRace;
    const saved = recordRaceResult(career, raceRows(), { ...sim.stats, season: career.season, circuitId: circuit.id });
    if (saved.ok) career = saved.state;
    persist(saved.reason);
    sim.phase = "podium";
    renderPodium(classifyFinish(sim.drivers).filter(driver => !driver.retired), saved.seasonComplete);
  }
  function renderPodium(result, yearEnded) {
    cancelAnimationFrame(raf);
    const medals = ["🏆", "🥈", "🥉"];
    const places = ["first", "second", "third"];
    const stage = [1, 0, 2].filter(index => result[index]).map(index => {
      const driver = result[index];
      return `<article class="podium-place ${places[index]}"><span>${medals[index]}</span>${portrait(driver)}<h2>${flagHtml(driver.name)} ${esc(driver.name)}</h2><b>${driver.team.name}</b><i>${index + 1}</i></article>`;
    }).join("");
    const update = yearEnded
      ? `<p class="podium-year">Temporada ${career.season} preparada · ${career.status === "employed" ? "Pré-temporada" : "Novas propostas no paddock"}</p>` : "";
    root.innerHTML = `<section class="podium-screen"><div class="confetti-layer"></div><button class="broadcast-exit" data-live="exit">SAIR E SALVAR</button><p class="eyebrow">${circuit.flag} ${esc(circuit.grandPrix.toUpperCase())}</p><h1>${stage ? "PÓDIO" : "SEM CLASSIFICADOS"}</h1><div class="podium-stage">${stage}</div>${update}<div class="podium-actions"><button class="pit-primary" data-live="exit">VOLTAR AO PADDOCK</button></div></section>`;
    root.querySelector(".podium-actions button").focus();
  }
  function saveRaceCheckpoint() {
    if (!isRaceSession() || sim.finished || sim.elapsed === 0) return;
    const {
      phase, elapsed, drivers, weather, stats, wetRace, raceControl, eventIndex,
      nextEventAt, neutralRemaining, checkered, finishDeadline,
    } = sim;
    career.technical.weekend.liveRace = {
      version: 2, circuitId: circuit.id, phase, elapsed, drivers, weather, stats, wetRace,
      raceControl, eventIndex, nextEventAt, neutralRemaining, checkered, finishDeadline,
    };
  }

  function restoreRaceCheckpoint(checkpoint) {
    if (![1, 2].includes(checkpoint?.version) || checkpoint.circuitId !== circuit.id ||
        !["race", "sprint"].includes(checkpoint.phase) || ![checkpoint.elapsed, checkpoint.eventIndex,
          checkpoint.nextEventAt, checkpoint.neutralRemaining].every(Number.isFinite) ||
        !Object.hasOwn(CONTROL, checkpoint.raceControl) || checkpoint.elapsed <= 0 ||
        !checkpoint.weather || !checkpoint.stats || !Array.isArray(checkpoint.drivers) ||
        checkpoint.drivers.length !== sim.drivers.length ||
        (checkpoint.phase === "sprint" && (!circuit.sprint || career.technical.weekend.sprintResult))) return false;

    const lineup = new Map(sim.drivers.map(driver => [driver.id, driver]));
    const restored = [];
    const numeric = ["velocity", "speed", "tyre", "tyreTemp", "fuelKg", "ersMJ",
      "engineTemp", "brakeTemp", "tyreAge", "rpm", "throttle", "brake", "gear", "electricalPowerKW",
      "penalty", "damage", "pitStops", "pitRemaining", "pitCooldown", "pitLap", "totalPitTime"];
    for (const saved of checkpoint.drivers) {
      const driver = saved && lineup.get(saved.id);
      const timing = saved?.timing;
      if (!driver || !numeric.every(key => Number.isFinite(saved[key]) && (key === "electricalPowerKW" || saved[key] >= 0)) ||
          !Number.isFinite(saved.progress) || saved.progress < -.1 || saved.progress > circuit.laps + 2 || !Object.hasOwn(COMPOUNDS, saved.compound) ||
          !Object.hasOwn(COMPOUNDS, saved.targetCompound) || !timing || !Array.isArray(timing.passes) ||
          !Array.isArray(timing.samples) || !Array.isArray(timing.sectors) || !Array.isArray(saved.pitHistory) ||
          !Array.isArray(saved.usedCompounds) || (saved.inPit && (!saved.pit || !Object.hasOwn(COMPOUNDS, saved.pit.compound)))) return false;
      const bridge = checkpoint.version === 1
        ? { timing: newTiming(checkpoint.elapsed, false), best: null, last: null } : {};
      restored.push({ ...saved, ...bridge, name: driver.name, team: driver.team,
        teamId: driver.teamId, overall: driver.overall, controlled: driver.controlled });
      lineup.delete(saved.id);
    }

    const fields = ["phase", "elapsed", "wetRace", "raceControl", "eventIndex", "nextEventAt", "neutralRemaining", "checkered", "finishDeadline"];
    Object.assign(sim, Object.fromEntries(fields.map(key => [key, checkpoint[key]])));
    for (const key of ["air", "track", "rain", "wet"]) {
      if (Number.isFinite(checkpoint.weather[key])) sim.weather[key] = checkpoint.weather[key];
    }
    for (const key of Object.keys(sim.stats)) {
      if (Number.isFinite(checkpoint.stats[key])) sim.stats[key] = checkpoint.stats[key];
    }
    sim.drivers = restored;
    sim.segment = sim.phase === "sprint" ? "SPRINT" : "RACE";
    sim.duration = circuit.lapSeconds * sessionLaps();
    pushEvent("Corrida retomada do ponto salvo. A simulação continua pausada.");
    render();
    return true;
  }

  function persist(message){career.updatedAt=new Date().toISOString();callbacks.onSave?.(clone(career),message)}
  function pauseForBackground() {
    if (!document.hidden || !isRaceSession() || sim.finished || sim.elapsed === 0) return;
    sim.running = false;
    cancelAnimationFrame(raf);
    root.querySelector('[data-live="pause"]').textContent = "Continuar";
    saveRaceCheckpoint();
    persist("");
  }

  function repaintLayout() {
    paint(true);
  }

  function destroy() {
    cancelAnimationFrame(raf);
    document.removeEventListener("visibilitychange", pauseForBackground);
    compactLayout.removeEventListener("change", repaintLayout);
    root.onclick = null;
    root.oninput = null;
    root.onchange = null;
    root.hidden = true;
    root.innerHTML = "";
  }

  function exitLive() {
    saveRaceCheckpoint();
    persist("Fim de semana salvo.");
    destroy();
    callbacks.onExit?.(clone(career));
  }
  function handleInput(event) {
    const driver = selected();
    if (sim.finished || !driver.controlled || driver.retired) return;
    const { setup, strategy } = event.target.dataset;
    if (setup) {
      career.technical.setup[setup] = Number(event.target.value);
      event.target.previousElementSibling.querySelector("b").textContent = event.target.value;
    }
    if (strategy && event.target.value !== "" && event.target.validity.valid) {
      driver[strategy] = ["pitLap", "plannedStops"].includes(strategy) ? Number(event.target.value) : event.target.value;
    }
  }

  function setSpeed(speed) {
    if (![1, 2, 4, 8].includes(speed)) return;
    sim.speed = speed;
    root.querySelectorAll('[data-live="speed"]').forEach(button => {
      const active = Number(button.dataset.value) === speed;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    root.querySelector("[data-live-speed]").value = String(speed);
  }

  function handleClick(event) {
    const button = event.target.closest("[data-live]");
    if (!button) return;
    const { live: action, id, value } = button.dataset;
    if (action === "exit") return exitLive();
    if (action === "mobile-tab") {
      showMobileTab(value);
      paint(true);
      return;
    }
    if (action === "camera") {
      sim.camera = sim.camera === "driver" ? "track" : "driver";
      button.setAttribute("aria-pressed", String(sim.camera === "driver"));
      button.textContent = sim.camera === "driver" ? "Mapa completo" : "Seguir piloto";
      paint(true);
      return;
    }
    if (action === "speed") setSpeed(Number(value));
    if (action === "pause" && !sim.finished) {
      sim.running = !sim.running;
      button.textContent = sim.running ? "Pausar" : "Continuar";
      if (sim.running) {
        sim.lastFrame = performance.now();
        raf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(raf);
        if (isRaceSession() && sim.elapsed > 0) {
          saveRaceCheckpoint();
          persist("");
        }
      }
    }
    if (action === "select-driver") {
      sim.selectedId = id;
      root.querySelectorAll('[data-live="select-driver"]').forEach(item => item.classList.toggle("is-active", item.dataset.id === id));
      paint(true);
    }
    if (action === "next-session" && sim.finished) return nextSession();
    const driver = selected();
    if (action === "open-pit") {
      const dialog = root.querySelector(".quick-pit-dialog");
      dialog.querySelector("[data-quick-compound]").value = driver.targetCompound;
      dialog.showModal();
      paintQuickPit(driver);
      return;
    }
    if (action === "confirm-pit") {
      if (pitCommand(driver).blocked) return;
      const dialog = root.querySelector(".quick-pit-dialog");
      if (!driver.pitRequested) driver.targetCompound = dialog.querySelector("[data-quick-compound]").value;
      requestPit(driver);
      dialog.close();
      paint(true);
      return;
    }
    if (!driver.controlled || sim.finished || driver.eliminated || driver.retired) return;
    if (action === "toggle-track") {
      driver.active = !driver.active;
      driver.speed = driver.velocity = 0;
      driver.timing.valid = false;
      if (driver.active) {
        driver.progress = Math.ceil(driver.progress);
        Object.assign(driver.timing, { start: sim.elapsed, splitAt: sim.elapsed, sectors: [], samples: [], peak: 0 });
      }
      paint(true);
      root.querySelector('[data-live="toggle-track"]').focus();
    }
    if (action === "pit") {
      requestPit(driver);
      paint(true);
    }
  }

  const weekend = career.technical.weekend;
  document.addEventListener("visibilitychange", pauseForBackground);
  compactLayout.addEventListener("change", repaintLayout);
  const savedGrid = weekend.qualifying;
  const grid = Array.isArray(savedGrid) && savedGrid.length === sim.drivers.length
    ? savedGrid.map(entry => sim.drivers.find(driver => driver.id === entry.driverId))
    : [];
  const practiceDone = Math.max(0, ...weekend.practiceRuns.map(run => Number(run.session?.match(/^TL([1-3])$/)?.[1]) || 0));
  resetDrivers();
  if (!restoreRaceCheckpoint(weekend.liveRace)) {
    render();
    if (grid.length && grid.every(Boolean) && new Set(grid).size === sim.drivers.length) {
      sim.grid = grid;
      startRaceLike("race");
    } else if (weekend.sprintResult) {
      sim.phase = "sprint";
      nextSession();
    } else if (practiceDone) {
      sim.practice = practiceDone;
      nextSession();
    }
  }
  return { destroy };
}
