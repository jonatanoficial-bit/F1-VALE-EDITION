const colors = ["#edbd67", "#8ed8ed"];
const escape = value => String(value ?? "").replace(/[&<>'"]/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;",
})[char]);
const sessions = { TL1: "Treino livre 1", TL2: "Treino livre 2", TL3: "Treino livre 3",
  SQ: "Classificação Sprint", SPRINT: "Sprint", Q1: "Q1", Q2: "Q2", Q3: "Q3", RACE: "Corrida" };
const validNumber = value => typeof value === "number" && Number.isFinite(value);
const seconds = value => validNumber(value) ? value.toFixed(3) : "—";
const lapLabel = value => validNumber(value)
  ? `${Math.floor(Math.round(value * 1000) / 60_000)}:${((Math.round(value * 1000) % 60_000) / 1000).toFixed(3).padStart(6, "0")}`
  : "—";
const traceFor = driver => driver.best?.trace?.length ? driver.best.trace : driver.last?.trace;
const safeTrace = trace => Array.isArray(trace)
  ? trace.filter(row => Array.isArray(row) && row.slice(0, 5).length === 5 && row.slice(0, 5).every(validNumber) && row[0] >= 0 && row[0] <= 1000)
  : [];
const driversFor = value => Array.isArray(value) ? value.filter(driver => driver && typeof driver === "object").slice(0, 2) : [];

export function referenceSummary(reference) {
  if (!reference) return "";
  const { validation, session, date, wetReference } = reference;
  const sessionLabel = reference.sessionName === "Practice 3" ? "Treino livre 3" : "Classificação";
  const dateLabel = date.split("-").reverse().join("/");
  return `<aside class="calibration-reference" aria-label="Referência F1 2026">
    <header><div><h2>Referência F1 2026</h2><p>${sessionLabel} · ${dateLabel} · slick · carro #${validation.driver}</p></div>
      <a href="https://api.openf1.org/v1/laps?session_key=${session}&amp;driver_number=${validation.driver}&amp;lap_number=${validation.lap}" target="_blank" rel="noopener noreferrer">Fonte OpenF1</a></header>
    <dl><div><dt>Volta</dt><dd>${lapLabel(validation.time)}</dd></div>
      ${validation.sectors.map((sector,index)=>`<div><dt>S${index+1}</dt><dd>${seconds(sector)}</dd></div>`).join("")}
      <div><dt>Pico medido</dt><dd>${validation.speedPeak} <small>km/h</small></dd></div></dl>
    ${wetReference ? `<p>Classificação em intermediários · ${lapLabel(wetReference.time)}</p>` : ""}
  </aside>`;
}

export function reportHtml(report, reference) {
  const results = Object.entries(report ?? {}).filter(([id, drivers]) => Object.hasOwn(sessions, id) && driversFor(drivers).length).reverse();
  if (!results.length) return "";
  return results.map(([id, data], index) => {
    const drivers = driversFor(data);
    const hasTrace = drivers.some(driver => safeTrace(traceFor(driver)).length > 1);
    const title = sessions[id];
    const canCompare = reference && drivers.some(driver => driver.sourceModel === "2026" && safeTrace(traceFor(driver)).length > 1);
    return `<details class="session-report" ${index === 0 ? "open" : ""}>
      <summary>${title}</summary>
      <div class="session-report__drivers">
        ${drivers.map((driver, driverIndex) => `<article style="--trace-color:${colors[driverIndex]}">
          <h3>${escape(driver.name)}</h3>
          <dl><div><dt>Melhor volta válida</dt><dd>${lapLabel(driver.best?.time)}</dd></div>
          <div><dt>Velocidade máxima na volta</dt><dd>${validNumber(driver.best?.speedTrap) ? `${driver.best.speedTrap} km/h` : "—"}</dd></div>
          <div><dt>Setores da melhor volta</dt><dd>${[0,1,2].map(i => seconds(driver.best?.sectors?.[i])).join(" / ")}</dd></div>
          <div><dt>Combustível ao fim da sessão</dt><dd>${validNumber(driver.fuelKg) ? `${driver.fuelKg.toFixed(1)} kg` : "—"}</dd></div></dl>
          ${Array.isArray(driver.pitHistory) && driver.pitHistory.length ? `<p>${driver.pitHistory.length} paradas concluídas</p>` : ""}
        </article>`).join("")}
      </div>
      ${hasTrace ? `<figure><figcaption>Velocidade por distância · melhor volta válida ou última volta disponível</figcaption>
        ${canCompare ? '<span class="reference-key">Linha tracejada · volta medida pelo OpenF1</span>' : ""}
        <canvas data-telemetry-chart="${id}" ${canCompare ? 'data-show-reference' : ""} width="800" height="230" role="img" aria-label="Velocidade em km/h ao longo da volta em ${title}"></canvas>
      </figure><button class="button button--dark" data-telemetry-export="${id}">Baixar CSV da telemetria</button>` :
        '<p class="session-report__note">Nenhuma volta com amostras registradas. Envie o carro à pista e conclua uma volta cronometrada.</p>'}
    </details>`;
  }).join("");
}

export function paintReportCharts(root, report, reference) {
  for (const canvas of root.querySelectorAll("[data-telemetry-chart]")) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) continue;
    const pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    const ctx = canvas.getContext("2d");
    const left = 34, right = width - 15, top = 13, bottom = height - 25;
    const limit = 370;
    const xFor = distance => left + distance * (right - left);
    const yFor = speed => bottom - Math.min(limit, Math.max(0, speed)) / limit * (bottom - top);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.fillStyle = "#0d141a";
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = 1;
    ctx.font = "11px monospace";
    ctx.fillStyle = "#c1cbd4";
    ctx.strokeStyle = "#30404e";
    ctx.textAlign = "right";
    for (const speed of [0, 90, 180, 270, 360]) {
      const y = yFor(speed);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
      ctx.fillText(speed, left - 6, y + 4);
    }
    const compare = canvas.hasAttribute("data-show-reference") ? reference : null;
    ctx.textAlign = "center";
    for (const fraction of [0, ...(compare?.gates || [1/3, 2/3]), 1]) {
      const x = xFor(fraction);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.fillText(`${Math.round(fraction * 100)}%`, Math.min(right - 3, x), bottom + 17);
    }
    function draw(trace, color, dash, lineWidth) {
      if (trace.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const [index, [distance, speed]] of trace.entries()) {
        const point = [xFor(distance), yFor(speed)];
        if (index === 0) ctx.moveTo(...point);
        else ctx.lineTo(...point);
      }
      ctx.stroke();
    }
    if (compare) {
      const speeds = [...compare.comparisonSpeed, compare.comparisonSpeed[0]];
      draw(speeds.map((speed,index) => [index / (speeds.length - 1), speed]), "#e5ebf0", [4, 3], 1.3);
    }
    for (const [index, driver] of driversFor(report[canvas.dataset.telemetryChart]).entries()) {
      draw(safeTrace(traceFor(driver)).map(([distance,speed]) => [distance/1000,speed]), colors[index], [], 2);
    }
  }
}

export function telemetryCsv(report, session) {
  if (!Object.hasOwn(sessions, session)) return "";
  const rows = driversFor(report?.[session]).flatMap((driver, index) => {
    const lap = driver.best?.trace?.length ? driver.best : driver.last;
    return safeTrace(lap?.trace).map(([distance, speed, throttle, brake, time, gear, rpm]) =>
      [index + 1, lap.valid === true ? 1 : 0, distance / 10, time, speed, throttle, brake,
        validNumber(gear) ? gear : "", validNumber(rpm) ? rpm : ""].join(","));
  });
  return ["carro,volta_valida,distancia_pct,tempo_s,velocidade_kmh,acelerador_pct,freio_pct,marcha,rpm", ...rows].join("\r\n") + "\r\n";
}
