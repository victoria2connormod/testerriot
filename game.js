"use strict";

const startingDistricts = [
  { name: "Riverside", issue: "Transit disruption", tension: 48, grievance: 56 },
  { name: "Old Market", issue: "Housing concerns", tension: 36, grievance: 42 },
  { name: "North Park", issue: "School closures", tension: 27, grievance: 34 },
  { name: "East Quarter", issue: "Water access", tension: 58, grievance: 68 },
  { name: "Station District", issue: "Wage dispute", tension: 43, grievance: 51 },
  { name: "South Harbor", issue: "Service delays", tension: 51, grievance: 61 }
];

const state = {};
let districts = [];
let timer;

const $ = (selector) => document.querySelector(selector);
const grid = $("#district-grid");

const campaigns = {
  city: {
    description: "Manage a fictional police response through public-safety coordination, dialogue, and verified information.",
    eyebrow: "COORDINATE POLICE RESPONSE",
    title: "Police command",
    goalLabel: "De-escalation",
    goalText: "Bring tension down across the city while protecting safety.",
    fundLabel: "RESPONSE FUND",
    fundCaption: "Use funds for neighborhood support.",
    teamLabel: "RESPONSE TEAMS",
    teamCaption: "Teams return after each visit.",
    actions: [
      { title: "Open a dialogue channel", description: "Listen to residents and ease local tensions over time.", cost: "Uses 1 response team · 10 sec", kind: "dialogue" },
      { title: "Fund a support hub", description: "Meet urgent needs and create a welcoming place to regroup.", cost: "Costs $180 · 18 sec", kind: "relief" },
      { title: "Share a verified briefing", description: "Reduce rumors with clear information across the city.", cost: "Available now", kind: "briefing" }
    ]
  },
  crowd: {
    description: "Lead a fictional rioters' coalition using abstract public support, shared demands, and mutual aid to win civic change.",
    eyebrow: "COORDINATE THE COALITION",
    title: "Coalition desk",
    goalLabel: "Civic mandate",
    goalText: "Build public backing for the coalition’s demands without losing community safety.",
    fundLabel: "COMMUNITY FUND",
    fundCaption: "Use funds for mutual-aid work.",
    teamLabel: "ORGANIZER GROUPS",
    teamCaption: "Groups return after coordinating work.",
    actions: [
      { title: "Amplify the civic agenda", description: "Raise public awareness and build momentum for demands.", cost: "Uses 1 organizer group · 12 sec", kind: "agenda" },
      { title: "Coordinate shared demands", description: "Keep the coalition focused and strengthen public support.", cost: "Uses 1 organizer group · 12 sec", kind: "platform" },
      { title: "Organize mutual aid", description: "Support neighbors and protect community wellbeing.", cost: "Costs $160 · 18 sec", kind: "mutual-aid" }
    ]
  }
};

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
  grid.querySelector(".district-card").classList.add("selected");
}

function selectedIndex() {
  return Number(grid.querySelector(".selected")?.dataset.district ?? 0);
}

function setActionDetails() {
  const campaign = campaigns[state.side];
  campaign.actions.forEach((action, index) => {
    const slot = ["one", "two", "three"][index];
    $(`#action-${slot}-title`).textContent = action.title;
    $(`#action-${slot}-description`).textContent = action.description;
    $(`#action-${slot}-cost`).textContent = action.cost;
  });
}

function updateCampaignDetails() {
  const campaign = campaigns[state.side];
  $("#campaign-description").textContent = campaign.description;
  $("#side-eyebrow").textContent = campaign.eyebrow;
  $("#side-title").textContent = campaign.title;
  $("#goal-label").textContent = campaign.goalLabel;
  $("#goal-text").textContent = campaign.goalText;
  $("#fund-label").textContent = campaign.fundLabel;
  $("#fund-caption").textContent = campaign.fundCaption;
  $("#team-label").textContent = campaign.teamLabel;
  $("#team-caption").textContent = campaign.teamCaption;
  $("#city-side-button").classList.toggle("selected", state.side === "city");
  $("#city-side-button").setAttribute("aria-pressed", String(state.side === "city"));
  $("#crowd-side-button").classList.toggle("selected", state.side === "crowd");
  $("#crowd-side-button").setAttribute("aria-pressed", String(state.side === "crowd"));
  setActionDetails();
}

function render() {
  $("#clock").textContent = formatTime(state.seconds);
  $("#trust-value").textContent = Math.round(state.support);
  $("#safety-value").textContent = Math.round(state.safety);
  $("#fund-value").textContent = `$${state.funds}`;
  $("#team-value").textContent = state.teams;
  $("#trust-bar").style.width = `${state.support}%`;
  $("#safety-bar").style.width = `${state.safety}%`;
  $("#trust-note").textContent = state.support >= 65 ? "Strong" : state.support >= 35 ? "Building" : "Low";
  $("#safety-note").textContent = state.safety >= 65 ? "Stable" : state.safety >= 30 ? "At risk" : "Critical";
  $("#safety-bar").style.background = state.safety < 35 ? "var(--red)" : state.safety < 65 ? "var(--amber)" : "var(--mint)";
  $("#pause-button").textContent = state.paused ? "Resume" : "Pause";
  $("#speed-button").textContent = `Speed: ${state.speed}x`;

  const chosen = selectedIndex();
  districts.forEach((district, index) => {
    const card = grid.querySelector(`[data-district="${index}"]`);
    const status = district.tension >= 70 ? "High tension" : district.tension >= 40 ? "Strained" : "Calm";
    card.classList.toggle("selected", index === chosen);
    card.classList.toggle("strained", district.tension >= 40 && district.tension < 70);
    card.classList.toggle("critical", district.tension >= 70);
    card.classList.toggle("active", district.interventions.length > 0);
    card.setAttribute("aria-pressed", String(index === chosen));
    card.querySelector(".district-status").textContent = district.interventions.length > 0 ? `${status} · active` : status;
    card.querySelector(".tension-value").textContent = `${Math.round(district.tension)}%`;
    card.querySelector(".meter span").style.width = `${district.tension}%`;
  });

  const selected = districts[chosen];
  $("#selected-name").textContent = selected.name;
  $("#selected-issue").textContent = selected.issue;

  const objective = state.side === "city"
    ? Math.round(districts.filter((district) => district.tension <= 30).length / districts.length * 100)
    : Math.round(state.mandate);
  $("#objective-value").textContent = `${objective}%`;
  $("#objective-bar").style.width = `${objective}%`;

  const actionButtons = [$("#action-one-button"), $("#action-two-button"), $("#action-three-button")];
  actionButtons.forEach((button, index) => {
    const action = campaigns[state.side].actions[index];
    const needsTeam = action.kind === "dialogue" || action.kind === "agenda" || action.kind === "platform";
    const needsFunds = action.kind === "relief" ? 180 : action.kind === "mutual-aid" ? 160 : 0;
    button.disabled = state.finished || (needsTeam && state.teams < 1) || state.funds < needsFunds;
  });
  $("#action-three-cost").textContent = state.side === "city"
    ? (state.updateCooldown > 0 ? `Available in ${state.updateCooldown}s` : "Available now")
    : `Costs $160 · 18 sec`;
  $("#pause-button").disabled = state.finished;
  $("#speed-button").disabled = state.finished;
}

function startIntervention(index, kind, duration) {
  districts[index].interventions.push({ kind, remaining: duration });
}

function takeAction(slot) {
  if (state.finished) return;
  const action = campaigns[state.side].actions[slot];
  const index = selectedIndex();
  const district = districts[index];

  if (state.side === "city") {
    if (action.kind === "dialogue" && state.teams > 0) {
      state.teams -= 1;
      state.support = clamp(state.support + 1.5);
      startIntervention(index, "dialogue", 10);
      addLog(`A dialogue channel opened in ${district.name}.`);
    } else if (action.kind === "relief" && state.funds >= 180) {
      state.funds -= 180;
      state.safety = clamp(state.safety + 2);
      startIntervention(index, "relief", 18);
      addLog(`A support hub is serving ${district.name}.`);
    } else if (action.kind === "briefing" && state.updateCooldown === 0) {
      state.updateCooldown = 24;
      state.support = clamp(state.support + 5);
      addLog("City hall shared a verified briefing across Harbor City.");
    }
  } else if (action.kind === "agenda" && state.teams > 0) {
    state.teams -= 1;
    state.support = clamp(state.support + 2);
    startIntervention(index, "agenda", 12);
    addLog(`The coalition amplified its civic agenda in ${district.name}.`);
  } else if (action.kind === "platform" && state.teams > 0) {
    state.teams -= 1;
    state.support = clamp(state.support + 1.5);
    startIntervention(index, "platform", 12);
    addLog(`The coalition aligned its shared demands in ${district.name}.`);
  } else if (action.kind === "mutual-aid" && state.funds >= 160) {
    state.funds -= 160;
    state.safety = clamp(state.safety + 3);
    startIntervention(index, "mutual-aid", 18);
    addLog(`A mutual-aid effort is supporting ${district.name}.`);
  }

  render();
}

function step() {
  if (state.paused || state.finished) return;
  state.seconds += 1;
  state.updateCooldown = Math.max(0, state.updateCooldown - 1);
  const briefingActive = state.side === "city" && state.updateCooldown > 14;

  districts.forEach((district) => {
    let tensionChange = 0.18 + district.grievance * 0.0035 + Math.max(0, district.tension - 55) * 0.012;
    district.interventions.forEach((intervention) => {
      if (intervention.kind === "dialogue") {
        tensionChange -= 1.65;
        district.grievance -= 0.25;
        state.support += 0.04;
      } else if (intervention.kind === "relief") {
        tensionChange -= 1.05;
        district.grievance -= 0.78;
      } else if (intervention.kind === "agenda") {
        tensionChange += 0.12;
        state.mandate += 2.4;
        state.support += 0.4;
      } else if (intervention.kind === "platform") {
        tensionChange -= 0.16;
        state.mandate += 0.85;
        state.support += 0.65;
      } else if (intervention.kind === "mutual-aid") {
        tensionChange -= 0.55;
        district.grievance -= 0.45;
        state.mandate += 0.25;
        state.support += 0.16;
        state.safety += 0.3;
      }
      intervention.remaining -= 1;
    });

    district.interventions = district.interventions.filter((intervention) => {
      if (intervention.remaining > 0) return true;
      if (intervention.kind === "dialogue" || intervention.kind === "agenda" || intervention.kind === "platform") {
        state.teams += 1;
      }
      const finishedAction = {
        dialogue: "The dialogue session",
        relief: "The support hub shift",
        agenda: "The civic agenda campaign",
        platform: "The coalition coordination session",
        "mutual-aid": "The mutual-aid shift"
      }[intervention.kind];
      addLog(`${finishedAction} in ${district.name} has wrapped up.`);
      return false;
    });

    if (briefingActive) tensionChange -= 0.32;
    district.tension = clamp(district.tension + tensionChange);
    district.grievance = clamp(district.grievance, 10, 100);
    if (district.tension > 72) state.safety -= (district.tension - 72) * 0.012;
    else if (district.tension < 43) state.safety += 0.09;
  });

  const averageTension = districts.reduce((sum, district) => sum + district.tension, 0) / districts.length;
  if (averageTension > 55) state.support -= 0.09;
  else if (averageTension < 38) state.support += 0.08;
  state.support = clamp(state.support);
  state.safety = clamp(state.safety);
  state.mandate = clamp(state.mandate);

  const cityGoalMet = districts.every((district) => district.tension <= 30)
    && state.support >= 50
    && state.safety >= 50;
  const crowdGoalMet = state.mandate >= 95
    && state.support >= 65
    && state.safety >= 50;
  state.stableSeconds = (state.side === "city" ? cityGoalMet : crowdGoalMet)
    ? state.stableSeconds + 1
    : 0;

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
  const crowdVictory = state.side === "crowd";
  $("#end-eyebrow").textContent = won ? "SCENARIO COMPLETE" : "SCENARIO ENDED";
  $("#end-title").textContent = won
    ? (crowdVictory ? "A civic mandate heard." : "A city moving forward.")
    : "The city needs more support.";
  $("#end-message").textContent = won
    ? (crowdVictory
      ? `The coalition built a lasting civic mandate while protecting safety. Harbor City found a path forward in ${formatTime(state.seconds)}.`
      : `You sustained calmer conditions across Harbor City. The city found a way forward in ${formatTime(state.seconds)}.`)
    : "Community safety has become critical. Try another approach, and keep the wellbeing of every neighborhood in view.";
  $("#end-screen").hidden = false;
  $("#restart-button").focus();
}

function startCampaign(side) {
  clearInterval(timer);
  districts = startingDistricts.map((district) => ({ ...district, interventions: [] }));
  Object.assign(state, {
    side,
    seconds: 0,
    support: 42,
    safety: 100,
    funds: side === "city" ? 700 : 640,
    teams: 3,
    mandate: 0,
    updateCooldown: 0,
    highTensionSeconds: 0,
    stableSeconds: 0,
    paused: false,
    speed: 1,
    finished: false,
    log: []
  });
  createDistrictCards();
  updateCampaignDetails();
  addLog(side === "city"
    ? "Harbor City is seeing rising concerns in several neighborhoods."
    : "A neighborhood coalition has organized around shared civic demands.");
  render();
  timer = setInterval(step, 1000);
}

$("#city-side-button").addEventListener("click", () => startCampaign("city"));
$("#crowd-side-button").addEventListener("click", () => startCampaign("crowd"));
grid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-district]");
  if (!card || state.finished) return;
  grid.querySelector(".selected")?.classList.remove("selected");
  card.classList.add("selected");
  render();
});
$("#action-one-button").addEventListener("click", () => takeAction(0));
$("#action-two-button").addEventListener("click", () => takeAction(1));
$("#action-three-button").addEventListener("click", () => takeAction(2));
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
$("#restart-button").addEventListener("click", () => startCampaign(state.side));

startCampaign("city");
