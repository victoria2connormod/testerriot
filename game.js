"use strict";

const districts = [
  { name: "Riverside", issue: "Transit disruption", tension: 48, grievance: 56 },
  { name: "Old Market", issue: "Housing concerns", tension: 36, grievance: 42 },
  { name: "North Park", issue: "School closures", tension: 27, grievance: 34 },
  { name: "East Quarter", issue: "Water access", tension: 58, grievance: 68 },
  { name: "Station District", issue: "Wage dispute", tension: 43, grievance: 51 },
  { name: "South Harbor", issue: "Service delays", tension: 51, grievance: 61 }
].map((district) => ({ ...district, interventions: [] }));

const state = {
  seconds: 0,
  trust: 42,
  safety: 100,
  funds: 700,
  teams: 3,
  updateCooldown: 0,
  highTensionSeconds: 0,
  stableSeconds: 0,
  paused: false,
  speed: 1,
  finished: false,
  log: []
};

const grid = document.querySelector("#district-grid");
const $ = (selector) => document.querySelector(selector);
let timer;

function clamp(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value));
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function addLog(message) {
  state.log.unshift({ time: formatTime(state.seconds), message });
  state.log = state.log.slice(0, 3);
  renderLog();
}

function renderLog() {
  $("#activity-log").innerHTML = state.log.map((entry, index) =>
    `<li class="${index === 0 ? "latest" : ""}"><span class="activity-time">${entry.time}</span><span>${entry.message}</span></li>`
  ).join("");
}

function createDistrictCards() {
  grid.innerHTML = districts.map((district, index) => `
    <button class="district-card" type="button" data-district="${index}" aria-pressed="false">
      <span class="district-top">
        <span class="district-name">${district.name}</span>
        <span class="district-status"></span>
      </span>
      <span class="district-issue">${district.issue}</span>
      <span class="tension-row"><span>COMMUNITY TENSION</span><span class="tension-value"></span></span>
      <span class="meter"><span></span></span>
    </button>
  `).join("");
}

function selectedIndex() {
  return Number(grid.querySelector(".selected")?.dataset.district ?? 0);
}

function render() {
  $("#clock").textContent = formatTime(state.seconds);
  $("#trust-value").textContent = Math.round(state.trust);
  $("#safety-value").textContent = Math.round(state.safety);
  $("#fund-value").textContent = `$${state.funds}`;
  $("#team-value").textContent = state.teams;
  $("#trust-bar").style.width = `${state.trust}%`;
  $("#safety-bar").style.width = `${state.safety}%`;
  $("#trust-note").textContent = state.trust >= 65 ? "Strong" : state.trust >= 35 ? "Building" : "Low";
  $("#safety-note").textContent = state.safety >= 65 ? "Stable" : state.safety >= 30 ? "At risk" : "Critical";
  $("#safety-bar").style.background = state.safety < 35 ? "var(--red)" : state.safety < 65 ? "var(--amber)" : "var(--mint)";
  $("#pause-button").textContent = state.paused ? "Resume" : "Pause";
  $("#speed-button").textContent = `Speed: ${state.speed}x`;

  const chosen = selectedIndex();
  districts.forEach((district, index) => {
    const card = grid.querySelector(`[data-district="${index}"]`);
    const status = district.tension >= 70 ? "Urgent" : district.tension >= 40 ? "Strained" : "Calm";
    card.classList.toggle("selected", index === chosen);
    card.classList.toggle("strained", district.tension >= 40 && district.tension < 70);
    card.classList.toggle("critical", district.tension >= 70);
    card.classList.toggle("active", district.interventions.length > 0);
    card.setAttribute("aria-pressed", String(index === chosen));
    card.querySelector(".district-status").textContent = district.interventions.length > 0 ? `${status} · supported` : status;
    card.querySelector(".tension-value").textContent = `${Math.round(district.tension)}%`;
    card.querySelector(".meter span").style.width = `${district.tension}%`;
  });

  const selected = districts[chosen];
  $("#selected-name").textContent = selected.name;
  $("#selected-issue").textContent = selected.issue;
  $("#listen-button").disabled = state.teams < 1 || state.finished;
  $("#aid-button").disabled = state.funds < 180 || state.finished;
  $("#update-button").disabled = state.updateCooldown > 0 || state.finished;
  $("#update-cost").textContent = state.updateCooldown > 0 ? `Available in ${state.updateCooldown}s` : "Available now";
  $("#pause-button").disabled = state.finished;
  $("#speed-button").disabled = state.finished;
}

function startIntervention(index, kind) {
  const district = districts[index];
  const duration = kind === "listen" ? 10 : 18;
  district.interventions.push({ kind, remaining: duration });
}

function useListeningTeam() {
  if (state.teams < 1 || state.finished) return;
  const index = selectedIndex();
  state.teams -= 1;
  startIntervention(index, "listen");
  state.trust = clamp(state.trust + 1.5);
  addLog(`A listening team is meeting residents in ${districts[index].name}.`);
  render();
}

function openReliefHub() {
  if (state.funds < 180 || state.finished) return;
  const index = selectedIndex();
  state.funds -= 180;
  startIntervention(index, "aid");
  state.safety = clamp(state.safety + 2);
  addLog(`A relief hub is opening in ${districts[index].name}.`);
  render();
}

function shareVerifiedUpdate() {
  if (state.updateCooldown > 0 || state.finished) return;
  state.updateCooldown = 24;
  state.trust = clamp(state.trust + 5);
  addLog("City hall shared a verified update with every neighborhood.");
  render();
}

function step() {
  if (state.paused || state.finished) return;
  state.seconds += 1;
  state.updateCooldown = Math.max(0, state.updateCooldown - 1);
  let citywideUpdateActive = state.updateCooldown > 14;

  districts.forEach((district) => {
    let tensionChange = 0.18 + district.grievance * 0.0035 + Math.max(0, district.tension - 55) * 0.012;
    district.interventions.forEach((intervention) => {
      if (intervention.kind === "listen") {
        tensionChange -= 1.35;
        district.grievance -= 0.18;
      } else if (intervention.kind === "aid") {
        tensionChange -= 0.75;
        district.grievance -= 0.72;
      }
      intervention.remaining -= 1;
    });
    district.interventions = district.interventions.filter((intervention) => {
      if (intervention.remaining > 0) return true;
      if (intervention.kind === "listen") {
        state.teams += 1;
        addLog(`The listening team in ${district.name} has wrapped up.`);
      } else {
        addLog(`The relief hub in ${district.name} has served its scheduled shift.`);
      }
      return false;
    });
    if (citywideUpdateActive) tensionChange -= 0.32;
    district.tension = clamp(district.tension + tensionChange);
    district.grievance = clamp(district.grievance, 10, 100);
    if (district.tension > 72) state.safety -= (district.tension - 72) * 0.012;
    else if (district.tension < 43) state.safety += 0.09;
  });

  const averageTension = districts.reduce((sum, district) => sum + district.tension, 0) / districts.length;
  if (averageTension > 55) state.trust -= 0.09;
  else if (averageTension < 38) state.trust += 0.08;
  state.trust = clamp(state.trust);
  state.safety = clamp(state.safety);

  if (districts.every((district) => district.tension <= 30) && state.safety >= 50) {
    state.stableSeconds += 1;
  } else {
    state.stableSeconds = 0;
  }

  const criticalDistricts = districts.filter((district) => district.tension >= 90).length;
  state.highTensionSeconds = criticalDistricts >= 3 ? state.highTensionSeconds + 1 : 0;

  if (state.stableSeconds >= 12) {
    finishGame(true);
  } else if (state.safety <= 0 || state.highTensionSeconds >= 15) {
    finishGame(false);
  }

  render();
}

function finishGame(won) {
  state.finished = true;
  clearInterval(timer);
  $("#end-eyebrow").textContent = won ? "SCENARIO COMPLETE" : "SCENARIO ENDED";
  $("#end-title").textContent = won ? "A city moving forward." : "The city needs more support.";
  $("#end-message").textContent = won
    ? `You sustained calmer conditions across Harbor City for 12 seconds. The city found a way forward in ${formatTime(state.seconds)}.`
    : "Public safety has become critical. Try sharing verified information early and focusing support on neighborhoods with the highest tension.";
  $("#end-screen").hidden = false;
  $("#restart-button").focus();
}

function restart() {
  window.location.reload();
}

createDistrictCards();
$("#activity-log").innerHTML = "";
addLog("Harbor City is seeing rising concerns in several neighborhoods.");
grid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-district]");
  if (!card || state.finished) return;
  grid.querySelector(".selected")?.classList.remove("selected");
  card.classList.add("selected");
  render();
});
$("#listen-button").addEventListener("click", useListeningTeam);
$("#aid-button").addEventListener("click", openReliefHub);
$("#update-button").addEventListener("click", shareVerifiedUpdate);
$("#pause-button").addEventListener("click", () => {
  state.paused = !state.paused;
  render();
});
$("#speed-button").addEventListener("click", () => {
  state.speed = state.speed === 1 ? 2 : 1;
  clearInterval(timer);
  timer = setInterval(step, 1000 / state.speed);
  render();
});
$("#restart-button").addEventListener("click", restart);

render();
timer = setInterval(step, 1000);
