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

export function reportHtml(report) {
  const results = Object.entries(report ?? {}).filter(([id, drivers]) => Object.hasOwn(sessions, id) && driversFor(drivers).length).reverse();
  if (!results.length) return "";
  return results.map(([id, data], index) => {
    const drivers = driversFor(data);
    const hasTrace = drivers.some(driver => safeTrace(traceFor(driver)).length > 1);
    const title = sessions[id];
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
        <canvas data-telemetry-chart="${id}" width="800" height="230" role="img" aria-label="Velocidade em km/h ao longo da volta em ${title}"></canvas>
      </figure><button class="button button--dark" data-telemetry-export="${id}">Baixar CSV da telemetria</button>` :
        '<p class="session-report__note">Nenhuma volta com amostras registradas. Envie o carro à pista e conclua uma volta cronometrada.</p>'}
    </details>`;
  }).join("");
}

export function paintReportCharts(root, report) {
  for (const canvas of root.querySelectorAll("[data-telemetry-chart]")) {
    const ctx = canvas.getContext("2d");
    const left = 43, right = 785, top = 13, bottom = 201;
    ctx.fillStyle = "#0d141a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 1;
    ctx.font = "13px monospace";
    ctx.fillStyle = "#c1cbd4";
    ctx.strokeStyle = "#30404e";
    ctx.textAlign = "right";
    for (const speed of [0, 90, 180, 270, 360]) {
      const y = bottom - speed / 360 * (bottom - top);
      ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
      ctx.fillText(speed, left - 6, y + 4);
    }
    ctx.textAlign = "center";
    for (const fraction of [0, 1 / 3, 2 / 3, 1]) {
      const x = left + fraction * (right - left);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.fillText(`${Math.round(fraction * 100)}%`, Math.min(right - 6, x), bottom + 19);
    }
    for (const [index, driver] of driversFor(report[canvas.dataset.telemetryChart]).entries()) {
      const trace = safeTrace(traceFor(driver));
      if (trace.length < 2) continue;
      ctx.strokeStyle = colors[index];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const [sampleIndex, [distance, speed]] of trace.entries()) {
        const x = left + distance / 1000 * (right - left);
        const y = bottom - Math.min(360, Math.max(0, speed)) / 360 * (bottom - top);
        if (sampleIndex === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

export function telemetryCsv(report, session) {
  if (!Object.hasOwn(sessions, session)) return "";
  const rows = driversFor(report?.[session]).flatMap((driver, index) => {
    const lap = driver.best?.trace?.length ? driver.best : driver.last;
    return safeTrace(lap?.trace).map(([distance, speed, throttle, brake, time]) =>
      [index + 1, lap.valid === true ? 1 : 0, distance / 10, time, speed, throttle, brake].join(","));
  });
  return ["carro,volta_valida,distancia_pct,tempo_s,velocidade_kmh,acelerador_pct,freio_pct", ...rows].join("\r\n") + "\r\n";
}
