import { parseCSV, audit } from "./engine.mjs";
const $ = (id) => document.getElementById(id),
  names = {
    human: "Real data only",
    proxy: "Proxy-only GMM",
    label_dependent: "Different routes",
    aligned: "Aligned routes",
    oracle: "Covariance oracle",
  },
  arms = Object.keys(names);
let study,
  scenario,
  trials,
  n = 128,
  rho = 0.8,
  delta = 0.5,
  trial = 0,
  timer,
  request = 0,
  auditResult = null,
  exampleRequest = 0;
const sessionNotes = new Map();
const f = (x, d = 3) => Number(x).toFixed(d),
  pct = (x) => f(100 * x, 1) + "%";
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Sweep 20 saved trials";
}
function disable(value) {
  for (const id of [
    "play",
    "reset",
    "note-button",
    "export",
    "trial",
    "previous-trial",
    "next-trial",
  ])
    $(id).disabled = value;
}
function svg(width, height, label) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  e.setAttribute("viewBox", `0 0 ${width} ${height}`);
  e.setAttribute("role", "img");
  e.setAttribute("aria-label", label);
  return e;
}
function element(parent, tag, attrs, text) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  parent.append(e);
  return e;
}
function color(arm) {
  return arm === "label_dependent"
    ? "var(--accent)"
    : arm === "aligned"
      ? "var(--chart)"
      : "currentColor";
}
function coverage() {
  const width = 600,
    left = 175,
    right = width - 55,
    scale = (right - left) / 100;
  const chart = svg(
    width,
    285,
    arms
      .map((a) => names[a] + ": " + pct(scenario.metrics[a].coverage))
      .join("; "),
  );
  const target = left + 95 * scale;
  element(chart, "line", {
    x1: target,
    x2: target,
    y1: 20,
    y2: 264,
    stroke: "currentColor",
    "stroke-dasharray": "3 4",
    opacity: ".5",
  });
  element(
    chart,
    "text",
    {
      x: target - 3,
      y: 13,
      fill: "currentColor",
      "font-size": 14,
      "text-anchor": "end",
    },
    "95% nominal",
  );
  arms.forEach((a, i) => {
    const y = 35 + i * 46,
      m = scenario.metrics[a];
    element(
      chart,
      "text",
      { x: 0, y: y + 16, fill: "currentColor", "font-size": 14 },
      names[a],
    );
    element(chart, "rect", {
      x: left,
      y,
      width: Math.max(1, m.coverage * 100 * scale),
      height: 21,
      fill: color(a),
      opacity: a === "oracle" ? ".45" : "1",
    });
    element(
      chart,
      "text",
      {
        x: left + m.coverage * 100 * scale + 4,
        y: y + 16,
        fill: "currentColor",
        "font-size": 14,
      },
      pct(m.coverage),
    );
  });
  $("coverage-chart").replaceChildren(chart);
}
function intervals() {
  if (!trials) return;
  const row = trials[trial],
    width = 600,
    left = 175,
    right = width - 16;
  const bounds = arms.flatMap((a) => {
    const v = row.arms[a];
    return [
      v.theta - 1.959963984540054 * v.se,
      v.theta + 1.959963984540054 * v.se,
    ];
  });
  let low = Math.min(0.9, ...bounds) - 0.04,
    high = Math.max(1.1, ...bounds) + 0.04;
  const x = (v) => left + ((v - low) / (high - low)) * (right - left);
  const chart = svg(
    width,
    285,
    "Saved trial " +
      (trial + 1) +
      ". " +
      arms
        .map(
          (a) =>
            names[a] +
            ": estimate " +
            f(row.arms[a].theta) +
            ", " +
            (row.arms[a].covered ? "contains" : "misses") +
            " true mean 1",
        )
        .join("; "),
  );
  element(chart, "line", {
    x1: x(1),
    x2: x(1),
    y1: 18,
    y2: 258,
    stroke: "currentColor",
    "stroke-dasharray": "3 4",
  });
  element(
    chart,
    "text",
    {
      x: x(1),
      y: 12,
      "text-anchor": "middle",
      fill: "currentColor",
      "font-size": 14,
    },
    "truth 1",
  );
  arms.forEach((a, i) => {
    const y = 42 + i * 46,
      v = row.arms[a],
      lo = v.theta - 1.959963984540054 * v.se,
      hi = v.theta + 1.959963984540054 * v.se;
    element(
      chart,
      "text",
      { x: 0, y: y + 4, fill: "currentColor", "font-size": 14 },
      names[a],
    );
    element(chart, "line", {
      x1: x(lo),
      x2: x(hi),
      y1: y,
      y2: y,
      stroke: color(a),
      "stroke-width": 3,
    });
    element(chart, "circle", { cx: x(v.theta), cy: y, r: 4, fill: color(a) });
    element(
      chart,
      "text",
      {
        x: right,
        y: y + 19,
        "text-anchor": "end",
        fill: "currentColor",
        "font-size": 14,
      },
      f(v.theta) + " · " + (v.covered ? "covers 1" : "misses 1"),
    );
  });
  $("interval-chart").replaceChildren(chart);
  $("trial-number").textContent = trial + 1 + " / 1,000";
  $("trial").value = trial;
  $("previous-trial").disabled = trial === 0;
  $("next-trial").disabled = trial === 999;
  updateURL();
}
function updateURL() {
  const url = new URL(location.href);
  for (const [k, v] of Object.entries({ n, rho, delta, trial }))
    url.searchParams.set(k, v);
  history.replaceState(null, "", url);
}
function showSummary() {
  scenario = study.summary.scenarios.find(
    (s) => s.n === n && s.rho === rho && s.delta === delta,
  );
  $("scenario-title").textContent =
    `${n} labeled / ${10 * n} total · ρ ${rho} · δ ${delta}`;
  const p =
    study.population[`r${Math.round(rho * 10)}-d${Math.round(delta * 10)}`];
  $("population").textContent =
    `Analytic different-route target: ${f(p.theta, 6)}. True mean: 1. ${delta === 0 ? "No route shift: both synthetic arms are exact copies." : "The mismatched arm violates shared auxiliary moment compatibility."}`;
  coverage();
  $("metrics").replaceChildren();
  for (const a of arms) {
    const tr = document.createElement("tr"),
      m = scenario.metrics[a];
    for (const [j, v] of [
      names[a],
      f(m.bias, 5),
      f(m.rmse, 5),
      pct(m.coverage),
      f(m.mean_interval_width, 5),
    ].entries()) {
      const e = document.createElement(j === 0 ? "th" : "td");
      if (j === 0) e.scope = "row";
      e.textContent = v;
      tr.append(e);
    }
    $("metrics").append(tr);
  }
  $("metrics-caption").textContent = $("scenario-title").textContent;
  $("paired").textContent =
    `Aligned minus different-route coverage: ${f(scenario.paired_coverage_gain_pp, 2)} percentage points. Fixed-design Monte Carlo interval [${scenario.paired_coverage_mc95_pp.map((v) => f(v, 2)).join(", ")}]. ${scenario.gains} gains, ${scenario.losses} losses, ${scenario.ties} ties in interval coverage.`;
  for (const key of ["n", "rho", "delta"])
    for (const b of document.querySelectorAll(`[data-${key}]`))
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset[key]) === { n, rho, delta }[key]),
      );
}
async function select(keepTrial = false) {
  if (!study) return;
  stop();
  disable(true);
  trials = null;
  if (!keepTrial) trial = 0;
  showSummary();
  $("loading").textContent = "Loading saved trials…";
  $("interval-chart").replaceChildren();
  $("export-status").textContent = "";
  const current = ++request;
  try {
    const response = await fetch("data/" + scenario.id + ".json", {
      cache: "no-store",
    });
    if (!response.ok)
      throw Error("Trial evidence returned HTTP " + response.status);
    const bytes = await response.arrayBuffer();
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
    if (current !== request) return;
    if (digest !== scenario.data_sha256)
      throw Error("Trial evidence hash does not match the saved manifest");
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (data.id !== scenario.id || data.trials.length !== 1000)
      throw Error("Incomplete trial projection");
    trials = data.trials;
    disable(false);
    $("play").disabled = matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("loading").textContent = "Saved scenario verified against its manifest.";
    $("retry").hidden = true;
    intervals();
  } catch (e) {
    if (current !== request) return;
    trials = null;
    disable(true);
    $("loading").textContent =
      e.message + ". Trial review and export are unavailable.";
    $("retry").hidden = false;
  }
}
async function init() {
  disable(true);
  try {
    const r = await fetch("study.json", { cache: "no-store" });
    if (!r.ok) throw Error("Study manifest returned HTTP " + r.status);
    study = await r.json();
    if (
      study.summary.scenarios.length !== 18 ||
      study.reproduction.status !== "both_independently_checked"
    )
      throw Error("Incomplete registered study");
    const p = new URL(location.href).searchParams;
    if ([32, 128, 512].includes(Number(p.get("n")))) n = Number(p.get("n"));
    if (p.has("rho") && [0, 0.8].includes(Number(p.get("rho"))))
      rho = Number(p.get("rho"));
    if (p.has("delta") && [0, 0.5, 1].includes(Number(p.get("delta"))))
      delta = Number(p.get("delta"));
    trial = Math.max(0, Math.min(999, Math.floor(Number(p.get("trial")) || 0)));
    const gain = study.summary.primary_mean_paired_coverage_gain_pp;
    const findingAmount = document.createElement("strong");
    findingAmount.textContent = `+${f(gain, 1)} pp`;
    const findingContext = document.createElement("span");
    findingContext.textContent =
      "Mean coverage gain from aligning the routes across 12 shifted simulations, against deliberately incompatible generation.";
    $("finding").replaceChildren(findingAmount, findingContext);
    $("reproduction").textContent =
      "18,000 scenario-trials and 90,000 estimates per collection. Both independent checks passed. Four scientific artifacts were byte-identical in a fresh run; frozen inputs and analysis stayed unchanged.";
    const s = study.summary;
    $("primary-result").textContent =
      `Registered mean coverage gain across the twelve nonzero-shift scenarios: ${f(s.primary_mean_paired_coverage_gain_pp, 2)} percentage points, Monte Carlo interval [${s.primary_mc95_pp.map((v) => f(v, 2)).join(", ")}]. The comparator deliberately violates compatibility; this is not a gain over a valid estimator.`;
    await select(true);
  } catch (e) {
    study = null;
    disable(true);
    $("loading").textContent = e.message + ". Saved study unavailable.";
    $("retry").hidden = false;
  }
}
for (const key of ["n", "rho", "delta"])
  for (const b of document.querySelectorAll(`[data-${key}]`))
    b.onclick = () => {
      if (key === "n") n = Number(b.dataset.n);
      if (key === "rho") rho = Number(b.dataset.rho);
      if (key === "delta") delta = Number(b.dataset.delta);
      select();
    };
$("retry").onclick = () => (study ? select(true) : init());
$("trial").oninput = () => {
  stop();
  trial = Number($("trial").value);
  intervals();
};
for (const [id, step] of [
  ["previous-trial", -1],
  ["next-trial", 1],
]) {
  $(id).onclick = () => {
    if (!trials) return;
    stop();
    trial = Math.max(0, Math.min(999, trial + step));
    intervals();
  };
}
$("reset").onclick = () => {
  stop();
  trial = 0;
  intervals();
};
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  let steps = 0;
  $("play").textContent = "Stop sweep";
  timer = setInterval(() => {
    if (!trials || steps >= 20 || trial === 999) {
      stop();
      return;
    }
    trial++;
    steps++;
    intervals();
    if (steps === 20 || trial === 999) stop();
  }, 180);
};
function noteKey() {
  return "moment-compass/" + scenario.id;
}
function noteText() {
  if (sessionNotes.has(noteKey())) return sessionNotes.get(noteKey());
  try {
    return localStorage.getItem(noteKey()) || "";
  } catch {
    return "";
  }
}
$("note-button").onclick = () => {
  stop();
  $("note-context").textContent = scenario.id;
  $("note").value = noteText();
  $("note-dialog").showModal();
  $("note").focus();
};
$("save-note").onclick = () => {
  sessionNotes.set(noteKey(), $("note").value);
  try {
    localStorage.setItem(noteKey(), $("note").value);
    $("export-status").textContent =
      "Note saved in this browser and included in evidence exports.";
  } catch {
    $("export-status").textContent =
      "Storage unavailable. Note kept for this tab only; export evidence before closing or reloading.";
  }
};
function download(name, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + "\n"], {
      type: "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("export").onclick = () => {
  if (!trials) return;
  stop();
  download("moment-compass-" + scenario.id + "-trial-" + trial + ".json", {
    schema: 1,
    scenario,
    trial: trials[trial],
    population:
      study.population[`r${Math.round(rho * 10)}-d${Math.round(delta * 10)}`],
    records_sha256: study.records_sha256,
    scenario_data_sha256: scenario.data_sha256,
    note: noteText(),
    scope: study.summary.scope,
  });
  $("export-status").textContent =
    "Exported this exact saved trial, scenario, source hashes and note.";
};
function clearAudit(message) {
  auditResult = null;
  $("export-audit").disabled = true;
  $("audit-result").textContent = message;
}
function cancelExample() {
  exampleRequest++;
  $("example").disabled = false;
  $("example").textContent = "Load authored example";
}
$("csv").oninput = () => {
  cancelExample();
  clearAudit("Table changed. Calculate again before exporting.");
};
for (const id of ["labeled-route", "unlabeled-route"])
  $(id).oninput = () => {
    cancelExample();
    clearAudit("Route memo changed. Calculate again before exporting.");
  };
$("example").onclick = async () => {
  const current = ++exampleRequest;
  $("example").disabled = true;
  $("example").textContent = "Loading example…";
  clearAudit(
    "Loading authored example. Editing your input will cancel the load.",
  );
  try {
    const r = await fetch("example.csv", { cache: "no-store" });
    if (!r.ok) throw Error("Example returned HTTP " + r.status);
    const text = await r.text();
    if (current !== exampleRequest) return;
    $("csv").value = text;
    $("labeled-route").value = "original";
    $("unlabeled-route").value = "unlabeled shift +0.5";
    clearAudit(
      "Loaded authored trial 0: n128, rho .8, delta .5. Press Calculate locally.",
    );
  } catch (e) {
    if (current === exampleRequest)
      clearAudit(
        e.message + ". Try loading the example again, or paste your own table.",
      );
  } finally {
    if (current === exampleRequest) {
      $("example").disabled = false;
      $("example").textContent = "Load authored example";
    }
  }
};
$("clear").onclick = () => {
  cancelExample();
  $("csv").value = "";
  clearAudit("Table cleared. No calculation retained.");
};
$("calculate").onclick = () => {
  cancelExample();
  clearAudit("Checking input…");
  try {
    const rows = parseCSV($("csv").value),
      result = audit(rows);
    auditResult = {
      schema: 1,
      result,
      labeled_route: $("labeled-route").value,
      unlabeled_route: $("unlabeled-route").value,
      input_csv: $("csv").value,
      scope: result.scope,
    };
    $("audit-result").textContent =
      `${result.synth.n} labeled / ${result.synth.N} rows. Synthetic GMM estimate ${f(result.synth.theta, 6)}, nominal 95% interval [${result.synth.interval.map((x) => f(x, 6)).join(", ")}]. Proxy-only estimate ${f(result.proxy.theta, 6)}; real-only mean ${f(result.human_mean, 6)}. Synthetic stratum means: labeled ${f(result.stratum_means.A_labeled, 4)}, unlabeled ${f(result.stratum_means.A_unlabeled, 4)}. These differences are descriptive, not a compatibility test or coverage guarantee.`;
    $("export-audit").disabled = false;
  } catch (e) {
    clearAudit(e.message);
  }
};
$("export-audit").onclick = () => {
  if (auditResult) download("moment-compass-local-review.json", auditResult);
};
$("theme").onclick = () => {
  const dark = document.body.classList.toggle("dark");
  $("theme").textContent = dark ? "Light view" : "Dark view";
  $("theme").setAttribute("aria-pressed", String(dark));
};
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) stop();
}).observe(document.querySelector(".trial-view"));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
matchMedia("(prefers-reduced-motion: reduce)").addEventListener(
  "change",
  () => {
    stop();
    if (trials)
      $("play").disabled = matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
  },
);
new ResizeObserver(() => {
  if (scenario) coverage();
  if (trials) intervals();
}).observe($("coverage-chart"));
init();

$("text-size").onclick = () => {
  const large =
    document.documentElement.style.getPropertyValue("--font-scale") === "1.25";
  document.documentElement.style.setProperty(
    "--font-scale",
    large ? "1" : "1.25",
  );
  $("text-size").textContent = large ? "Larger text" : "Normal text";
  $("text-size").setAttribute("aria-pressed", String(!large));
};
