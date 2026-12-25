"use strict";

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 520;
const ROUND_LENGTH = 180;
const OBJECTIVE_RADIUS = 72;
const OBJECTIVES = [
  { name: "Market", x: 250, y: 260, progress: 50, owner: "neutral" },
  { name: "Harbor Square", x: 500, y: 260, progress: 50, owner: "neutral" },
  { name: "Civic Steps", x: 750, y: 260, progress: 50, owner: "neutral" }
];

const $ = (selector) => document.querySelector(selector);
const canvas = $("#battlefield");
const ctx = canvas.getContext("2d");
const state = {
  side: "police",
  units: [],
  selected: new Set(),
  activeOrder: "move",
  seconds: 0,
  policeScore: 0,
  crowdScore: 0,
  paused: false,
  speed: 1,
  finished: false,
  activeClashes: [],
  aiTimer: 0,
  lastFrame: 0,
  accumulator: 0,
  toastTimer: 0
};

const sideInfo = {
  police: {
    label: "Police",
    unitLabel: "Police units",
    plural: "police units",
    accent: "#8fc6ed",
    baseX: 80,
    regroupX: 110
  },
  crowd: {
    label: "Rioters",
    unitLabel: "Crowd groups",
    plural: "crowd groups",
    accent: "#e8bd76",
    baseX: 920,
    regroupX: 890
  }
};

function makeUnits() {
  const units = [];
  for (const side of ["police", "crowd"]) {
    const startX = sideInfo[side].baseX;
    const direction = side === "police" ? 1 : -1;
    for (let index = 0; index < 4; index += 1) {
      const y = 158 + index * 68;
      units.push({
        id: `${side}-${index + 1}`,
        side,
        index,
        x: startX + (index % 2) * 25 * direction,
        y,
        targetX: startX + (index % 2) * 25 * direction,
        targetY: y,
        morale: 100,
        order: "hold",
        aiObjective: null,
        autoRegroup: false
      });
    }
  }
  return units;
}

function resetGame(side = state.side) {
  state.side = side;
  state.units = makeUnits();
  state.selected.clear();
  state.activeOrder = "move";
  state.seconds = 0;
  state.policeScore = 0;
  state.crowdScore = 0;
  state.paused = false;
  state.speed = 1;
  state.finished = false;
  state.activeClashes = [];
  state.aiTimer = 0;
  state.accumulator = 0;
  OBJECTIVES.forEach((objective) => {
    objective.progress = 50;
    objective.owner = "neutral";
  });
  $("#end-screen").hidden = true;
  $("#round-status").textContent = "LIVE SCENARIO";
  $("#pause-button").textContent = "Pause";
  $("#speed-button").textContent = "1×";
  updateSideUi();
  renderUi();
  resizeCanvas();
  showToast(`${sideInfo[side].label} command selected`);
}

function updateSideUi() {
  const isPolice = state.side === "police";
  $("#police-side-button").classList.toggle("active", isPolice);
  $("#police-side-button").setAttribute("aria-pressed", String(isPolice));
  $("#crowd-side-button").classList.toggle("active", !isPolice);
  $("#crowd-side-button").setAttribute("aria-pressed", String(!isPolice));
  $("#force-title").textContent = sideInfo[state.side].unitLabel;
  $("#cohesion-label").textContent = isPolice ? "SELECTED UNIT COHESION" : "SELECTED GROUP MORALE";
  document.documentElement.style.setProperty("--player-accent", sideInfo[state.side].accent);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function formatTime(secondsLeft) {
  const wholeSeconds = Math.max(0, Math.ceil(secondsLeft));
  const minutes = Math.floor(wholeSeconds / 60).toString().padStart(2, "0");
  const seconds = (wholeSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function selectedUnits() {
  return state.units.filter((unit) => state.selected.has(unit.id));
}

function selectUnit(id, additive = false) {
  const unit = state.units.find((item) => item.id === id);
  if (!unit || unit.side !== state.side) {
    if (!additive) state.selected.clear();
    renderUi();
    return;
  }
  if (!additive) state.selected.clear();
  if (additive && state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  renderUi();
}

function setOrder(order) {
  if (state.finished) return;
  const selection = selectedUnits();
  if (order === "move") {
    state.activeOrder = "move";
    document.querySelectorAll(".order-button").forEach((button) => {
      button.classList.toggle("active", button.dataset.order === "move");
    });
    showToast(selection.length ? "Move order ready — click a destination" : "Select a group, then click its destination");
    return;
  }
  if (!selection.length) {
    showToast("Select one or more groups first");
    return;
  }

  state.activeOrder = order;
  for (const unit of selection) {
    if (order === "hold") {
      unit.targetX = unit.x;
      unit.targetY = unit.y;
      unit.order = "hold";
      unit.aiObjective = null;
      unit.autoRegroup = false;
    } else if (order === "regroup") {
      unit.targetX = sideInfo[unit.side].regroupX;
      unit.targetY = 260 + (unit.index - 1.5) * 21;
      unit.order = "regroup";
      unit.aiObjective = null;
      unit.autoRegroup = true;
    }
  }
  document.querySelectorAll(".order-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.order === order);
  });
  showToast(order === "hold" ? "Selected groups will hold position" : "Selected groups are regrouping");
  renderUi();
}

function issueMove(x, y) {
  const selection = selectedUnits();
  if (!selection.length) {
    showToast("Select a group before issuing a move order");
    return;
  }
  selection.forEach((unit, index) => {
    const offset = (index - (selection.length - 1) / 2) * 18;
    unit.targetX = clamp(x, 36, MAP_WIDTH - 36);
    unit.targetY = clamp(y + offset, 42, MAP_HEIGHT - 42);
    unit.order = "move";
    unit.aiObjective = null;
    unit.autoRegroup = false;
  });
  state.activeOrder = "move";
  document.querySelectorAll(".order-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.order === "move");
  });
  showToast(`Move order issued to ${selection.length} ${selection.length === 1 ? "group" : "groups"}`);
  renderUi();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function orderAi() {
  const aiSide = state.side === "police" ? "crowd" : "police";
  const aiUnits = state.units.filter((unit) => unit.side === aiSide && !unit.autoRegroup);
  aiUnits.forEach((unit) => {
    const candidates = OBJECTIVES.map((objective, index) => {
      const allied = state.units.filter((friend) =>
        friend.side === aiSide && friend !== unit && friend.aiObjective === index
      ).length;
      const enemy = state.units.filter((other) => other.side !== aiSide
        && Math.hypot(other.x - objective.x, other.y - objective.y) < OBJECTIVE_RADIUS).length;
      const fromStartBonus = objective.x < MAP_WIDTH / 2
        ? (aiSide === "police" ? 20 : 0)
        : (aiSide === "crowd" ? 20 : 0);
      return {
        objective,
        index,
        score: allied * 145 + enemy * 44 + fromStartBonus + Math.hypot(unit.x - objective.x, unit.y - objective.y) * 0.15
      };
    });
    candidates.sort((a, b) => a.score - b.score);
    const choice = candidates[0];
    unit.aiObjective = choice.index;
    unit.targetX = choice.objective.x + (unit.index % 2 ? 18 : -18);
    unit.targetY = choice.objective.y + (unit.index < 2 ? -18 : 18);
    unit.order = "move";
  });
}

function updateSimulation(dt) {
  state.seconds += dt;
  state.aiTimer += dt;
  if (state.aiTimer >= 4.5) {
    state.aiTimer = 0;
    orderAi();
  }

  state.units.forEach((unit) => {
    const dx = unit.targetX - unit.x;
    const dy = unit.targetY - unit.y;
    const remaining = Math.hypot(dx, dy);
    const speed = unit.order === "regroup" ? 42 : 36;
    if (remaining > 2) {
      const travel = Math.min(remaining, speed * dt);
      unit.x += dx / remaining * travel;
      unit.y += dy / remaining * travel;
      if (remaining <= 2.1) unit.order = "hold";
    }
    if (unit.autoRegroup && remaining <= 4) {
      unit.autoRegroup = false;
      unit.order = "hold";
    }
  });

  state.activeClashes = findClashes();
  const zonePresence = OBJECTIVES.map((objective) => {
    const nearby = state.units.filter((unit) => Math.hypot(unit.x - objective.x, unit.y - objective.y) <= OBJECTIVE_RADIUS);
    const police = nearby.filter((unit) => unit.side === "police").length;
    const crowd = nearby.length - police;
    if (police > 0 && crowd === 0) {
      objective.progress = clamp(objective.progress + (5 + police * 2) * dt, 0, 100);
      objective.owner = objective.progress >= 55 ? "police" : "neutral";
    } else if (crowd > 0 && police === 0) {
      objective.progress = clamp(objective.progress - (5 + crowd * 2) * dt, 0, 100);
      objective.owner = objective.progress <= 45 ? "crowd" : "neutral";
    } else if (police > 0 && crowd > 0) {
      objective.owner = "contested";
    } else if (objective.progress > 55) {
      objective.owner = "police";
    } else if (objective.progress < 45) {
      objective.owner = "crowd";
    } else {
      objective.owner = "neutral";
    }
    return { police, crowd };
  });

  state.units.forEach((unit) => {
    const inContestedZone = OBJECTIVES.some((objective, index) =>
      zonePresence[index].police > 0 && zonePresence[index].crowd > 0
      && Math.hypot(unit.x - objective.x, unit.y - objective.y) <= OBJECTIVE_RADIUS
    );
    const inDirectClash = state.activeClashes.some((clash) => clash.police === unit || clash.crowd === unit);
    if (inDirectClash) {
      unit.morale = clamp(unit.morale - 4.2 * dt, 0, 100);
    } else if (inContestedZone) {
      unit.morale = clamp(unit.morale - 1.9 * dt, 0, 100);
    } else {
      unit.morale = clamp(unit.morale + (unit.order === "hold" ? 1.2 : 0.5) * dt, 0, 100);
    }
    if (unit.morale <= 12 && !unit.autoRegroup) {
      unit.targetX = sideInfo[unit.side].regroupX;
      unit.targetY = 260 + (unit.index - 1.5) * 21;
      unit.order = "regroup";
      unit.autoRegroup = true;
      if (unit.side === state.side) {
        showToast(`${unit.id.toUpperCase()} is regrouping to recover cohesion`);
      }
    }
  });

  OBJECTIVES.forEach((objective) => {
    if (objective.owner === "police") state.policeScore += 0.2 * dt;
    if (objective.owner === "crowd") state.crowdScore += 0.2 * dt;
  });

  if (state.policeScore >= 100 || state.crowdScore >= 100 || state.seconds >= ROUND_LENGTH) {
    finishGame();
  }
}

function findClashes() {
  const possiblePairs = [];
  const police = state.units.filter((unit) => unit.side === "police");
  const crowd = state.units.filter((unit) => unit.side === "crowd");
  police.forEach((policeUnit) => {
    crowd.forEach((crowdUnit) => {
      const gap = distance(policeUnit, crowdUnit);
      if (gap < 38) possiblePairs.push({ police: policeUnit, crowd: crowdUnit, gap });
    });
  });

  possiblePairs.sort((a, b) => a.gap - b.gap);
  const paired = new Set();
  return possiblePairs.filter((clash) => {
    if (paired.has(clash.police.id) || paired.has(clash.crowd.id)) return false;
    paired.add(clash.police.id);
    paired.add(clash.crowd.id);
    return true;
  });
}

function finishGame() {
  state.finished = true;
  state.paused = true;
  const winner = state.policeScore === state.crowdScore
    ? "draw"
    : state.policeScore > state.crowdScore ? "police" : "crowd";
  $("#round-status").textContent = "SCENARIO COMPLETE";
  $("#end-eyebrow").textContent = "SCENARIO COMPLETE";
  $("#end-title").textContent = winner === "draw"
    ? "Harbor Square is evenly held."
    : `${sideInfo[winner].label} control Harbor Square.`;
  $("#end-message").textContent = winner === "draw"
    ? "Neither side earned enough objective control to take the scenario."
    : `The ${sideInfo[winner].label.toLowerCase()} held public spaces long enough to win the scenario. Final score: ${Math.floor(state.policeScore)}–${Math.floor(state.crowdScore)}.`;
  $("#end-screen").hidden = false;
  $("#restart-button").focus();
}

function renderUi() {
  $("#clock").textContent = formatTime(ROUND_LENGTH - state.seconds);
  $("#police-score").textContent = Math.floor(state.policeScore).toString().padStart(2, "0");
  $("#crowd-score").textContent = Math.floor(state.crowdScore).toString().padStart(2, "0");
  $("#police-meter").style.width = `${state.policeScore}%`;
  $("#crowd-meter").style.width = `${state.crowdScore}%`;
  const policeMorale = state.units.filter((unit) => unit.side === "police").reduce((sum, unit) => sum + unit.morale, 0) / 4;
  const crowdMorale = state.units.filter((unit) => unit.side === "crowd").reduce((sum, unit) => sum + unit.morale, 0) / 4;
  $("#police-morale").textContent = `Unit cohesion ${Math.round(policeMorale)}%`;
  $("#crowd-morale").textContent = `Group morale ${Math.round(crowdMorale)}%`;
  $("#selection-count").textContent = `${state.selected.size} selected`;
  $("#pause-button").textContent = state.paused ? "Resume" : "Pause";
  $("#speed-button").textContent = `${state.speed}×`;
  $("#pause-button").disabled = state.finished;
  $("#speed-button").disabled = state.finished;
  $("#map-phase").textContent = state.activeClashes.length
    ? `${state.activeClashes.length} ACTIVE CLASH${state.activeClashes.length === 1 ? "" : "ES"}`
    : OBJECTIVES.some((objective) => objective.owner === "contested")
      ? "OBJECTIVE CONTESTED"
      : state.units.some((unit) => unit.order === "move")
        ? "UNITS DEPLOYING"
        : "OBJECTIVES IN PLAY";

  renderRoster();

  const chosen = selectedUnits();
  const avgMorale = chosen.length ? chosen.reduce((sum, unit) => sum + unit.morale, 0) / chosen.length : 0;
  $("#cohesion-value").textContent = chosen.length ? `${Math.round(avgMorale)}%` : "—";
  $("#cohesion-meter").style.width = `${avgMorale}%`;
  $("#cohesion-meter").style.background = avgMorale < 35 ? "var(--red)" : avgMorale < 65 ? "var(--amber)" : "var(--mint)";
  document.querySelectorAll(".order-button").forEach((button) => {
    button.disabled = state.finished || !chosen.length;
    button.classList.toggle("active", button.dataset.order === state.activeOrder);
  });

  $("#objective-row").innerHTML = OBJECTIVES.map((objective) => {
    const status = objective.owner === "contested"
      ? "Contested"
      : objective.owner === "neutral" ? "Unclaimed" : `${sideInfo[objective.owner].label} control`;
    const ownerClass = objective.owner === "neutral" ? "" : `${objective.owner}-held`;
    return `<div class="objective-card ${ownerClass} ${objective.owner === "contested" ? "contested" : ""}">
      <i class="objective-flag"></i><span class="objective-info"><strong>${objective.name}</strong><small>${status}</small></span>
      <span class="objective-progress"><span style="width:${objective.progress}%"></span></span>
    </div>`;
  }).join("");
}

function renderRoster() {
  const roster = state.units.filter((unit) => unit.side === state.side);
  const container = $("#unit-roster");
  const isCurrentRoster = roster.every((unit, index) =>
    container.children[index]?.dataset.unit === unit.id
  ) && container.children.length === roster.length;
  if (!isCurrentRoster) {
    container.innerHTML = roster.map((unit) => `
      <button class="unit-card ${unit.side === "crowd" ? "crowd-unit" : ""}" type="button" data-unit="${unit.id}" aria-pressed="false">
        <span class="unit-card-top"><strong>${unit.side === "police" ? "Unit" : "Group"} ${unit.index + 1}</strong><span class="unit-status"></span></span>
        <span class="unit-card-meter"><span></span></span>
      </button>
    `).join("");
  }
  roster.forEach((unit) => {
    const card = container.querySelector(`[data-unit="${unit.id}"]`);
    const selected = state.selected.has(unit.id);
    card.classList.toggle("selected", selected);
    card.setAttribute("aria-pressed", String(selected));
    const status = card.querySelector(".unit-status");
    status.textContent = unit.order;
    status.classList.toggle("moving", unit.order === "move" || unit.order === "regroup");
    card.querySelector(".unit-card-meter span").style.width = `${unit.morale}%`;
  });
}

function drawBuilding(x, y, width, height, label, variant = 0) {
  ctx.fillStyle = variant % 2 ? "#293337" : "#30383a";
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = variant % 2 ? "#394447" : "#41494a";
  ctx.fillRect(x + 5, y + 5, width - 10, height - 10);
  ctx.strokeStyle = "#58615f";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 5.5, y + 5.5, width - 11, height - 11);
  ctx.fillStyle = "#71807d";
  ctx.font = "700 9px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, x + width / 2, y + height / 2 + 3);
}

function drawMap() {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  ctx.fillStyle = "#202b2d";
  ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

  ctx.fillStyle = "#283133";
  ctx.fillRect(0, 0, MAP_WIDTH, 138);
  ctx.fillRect(0, 382, MAP_WIDTH, 138);
  for (let x = 20; x < MAP_WIDTH; x += 30) {
    ctx.fillStyle = (x / 30) % 2 ? "#343c3b" : "#303938";
    ctx.fillRect(x, 142, 14, 3);
    ctx.fillRect(x, 375, 14, 3);
  }
  ctx.fillStyle = "#343a39";
  ctx.fillRect(0, 148, MAP_WIDTH, 224);
  ctx.fillStyle = "#3e4440";
  ctx.fillRect(0, 152, MAP_WIDTH, 216);
  ctx.fillStyle = "#c3b68e";
  ctx.globalAlpha = 0.24;
  for (let x = 24; x < MAP_WIDTH; x += 84) {
    ctx.fillRect(x, 258, 43, 4);
  }
  ctx.globalAlpha = 1;

  drawBuilding(18, 14, 201, 112, "NORTH BLOCK", 0);
  drawBuilding(240, 14, 180, 112, "WAREHOUSE", 1);
  drawBuilding(442, 14, 239, 112, "TRANSIT HALL", 0);
  drawBuilding(703, 14, 278, 112, "HARBOR OFFICES", 1);
  drawBuilding(18, 394, 243, 108, "SOUTH BLOCK", 1);
  drawBuilding(282, 394, 199, 108, "CIVIC ANNEX", 0);
  drawBuilding(502, 394, 214, 108, "MARKET HALL", 1);
  drawBuilding(737, 394, 244, 108, "DOCK WORKS", 0);

  ctx.fillStyle = "#56615b";
  ctx.fillRect(464, 142, 72, 8);
  ctx.fillRect(464, 370, 72, 8);
  ctx.fillStyle = "#233139";
  ctx.fillRect(0, 234, 1000, 2);
  ctx.fillRect(0, 284, 1000, 2);
  ctx.fillRect(0, 334, 1000, 2);

  OBJECTIVES.forEach((objective, index) => drawObjective(objective, index));
  drawBaseAreas();
  drawWaypoints();
  state.units.forEach(drawUnit);
  state.activeClashes.forEach(drawClash);
}

function drawObjective(objective, index) {
  const contested = objective.owner === "contested";
  const color = contested ? "#ef8e82" : objective.owner === "police"
    ? "#8fc6ed"
    : objective.owner === "crowd" ? "#e8bd76" : "#b0b9ae";
  ctx.save();
  ctx.beginPath();
  ctx.arc(objective.x, objective.y, OBJECTIVE_RADIUS, 0, Math.PI * 2);
  ctx.fillStyle = contested ? "#ef8e8210" : `${color}12`;
  ctx.fill();
  ctx.setLineDash([5, 6]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `${color}9a`;
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(objective.x, objective.y, 18, 0, Math.PI * 2);
  ctx.fillStyle = "#162126e8";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = "700 10px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(index + 1), objective.x, objective.y);
  ctx.textBaseline = "alphabetic";

  ctx.strokeStyle = "#11191e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(objective.x, objective.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * objective.progress / 100);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(objective.x, objective.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * objective.progress / 100);
  ctx.stroke();
  ctx.restore();
}

function drawBaseAreas() {
  ctx.fillStyle = "#8fc6ed14";
  ctx.fillRect(0, 153, 100, 214);
  ctx.fillStyle = "#8fc6ed";
  ctx.font = "700 8px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("POLICE START", 12, 174);
  ctx.fillStyle = "#e8bd7614";
  ctx.fillRect(900, 153, 100, 214);
  ctx.fillStyle = "#e8bd76";
  ctx.textAlign = "right";
  ctx.fillText("CROWD START", 988, 174);
}

function drawWaypoints() {
  state.units.forEach((unit) => {
    if (unit.side !== state.side || unit.order !== "move" || Math.hypot(unit.x - unit.targetX, unit.y - unit.targetY) < 14) return;
    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = unit.side === "police" ? "#8fc6ed7a" : "#e8bd767a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(unit.x, unit.y);
    ctx.lineTo(unit.targetX, unit.targetY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(unit.targetX, unit.targetY, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawUnit(unit) {
  const color = unit.side === "police" ? "#8fc6ed" : "#e8bd76";
  const isSelected = state.selected.has(unit.id);
  ctx.save();
  if (isSelected) {
    ctx.beginPath();
    ctx.arc(unit.x, unit.y, 23, 0, Math.PI * 2);
    ctx.strokeStyle = "#80dbb3";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(unit.x, unit.y, 17, 0, Math.PI * 2);
  ctx.fillStyle = "#11191eea";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();

  const offsets = [[0, -5], [5, 0], [0, 5], [-5, 0]];
  ctx.fillStyle = color;
  offsets.forEach(([dx, dy]) => {
    ctx.beginPath();
    ctx.arc(unit.x + dx, unit.y + dy, 1.9, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "#edf1ee";
  ctx.font = "700 7px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(unit.side === "police" ? `P${unit.index + 1}` : `C${unit.index + 1}`, unit.x, unit.y + 23);

  ctx.fillStyle = "#101719";
  ctx.fillRect(unit.x - 12, unit.y + 27, 24, 3);
  ctx.fillStyle = unit.morale < 35 ? "#ef8e82" : color;
  ctx.fillRect(unit.x - 12, unit.y + 27, 24 * unit.morale / 100, 3);
  ctx.restore();
}

function drawClash(clash, index) {
  const x = (clash.police.x + clash.crowd.x) / 2;
  const y = (clash.police.y + clash.crowd.y) / 2;
  const pulse = 0.78 + Math.sin(state.seconds * 17 + index) * 0.22;

  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(x, y, 24 + pulse * 3, 0, Math.PI * 2);
  ctx.fillStyle = "#ef8e8225";
  ctx.fill();
  ctx.strokeStyle = "#ef8e82b0";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawClashingFigure(x - 8, y + 1, "#8fc6ed", 1);
  drawClashingFigure(x + 8, y + 1, "#e8bd76", -1);

  ctx.strokeStyle = "#f4d9aa";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 3, y - 1);
  ctx.lineTo(x, y - 5 - pulse * 2);
  ctx.lineTo(x + 3, y - 1);
  ctx.stroke();

  ctx.fillStyle = "#172024e8";
  ctx.fillRect(x - 17, y + 17, 34, 12);
  ctx.fillStyle = "#efaaa0";
  ctx.font = "700 7px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CLASH", x, y + 25);
  ctx.restore();
}

function drawClashingFigure(x, y, color, lean) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x + lean * 2, y - 8, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x, y - 5);
  ctx.lineTo(x + lean * 3, y + 1);
  ctx.moveTo(x + lean * 2, y - 3);
  ctx.lineTo(x + lean * 8, y - 1);
  ctx.moveTo(x + lean * 2, y - 3);
  ctx.lineTo(x + lean * 5, y + 2);
  ctx.moveTo(x + lean * 3, y + 1);
  ctx.lineTo(x - 2, y + 6);
  ctx.moveTo(x + lean * 3, y + 1);
  ctx.lineTo(x + 6, y + 5);
  ctx.stroke();
  ctx.restore();
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = MAP_WIDTH * dpr;
  canvas.height = MAP_HEIGHT * dpr;
  drawMap();
}

function handleCanvasClick(event) {
  if (state.finished) return;
  const bounds = canvas.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width * MAP_WIDTH;
  const y = (event.clientY - bounds.top) / bounds.height * MAP_HEIGHT;
  const clicked = state.units.find((unit) => Math.hypot(unit.x - x, unit.y - y) < 22);
  if (clicked) {
    if (clicked.side === state.side) selectUnit(clicked.id, event.shiftKey);
    else showToast(`${sideInfo[clicked.side].label} group`);
    return;
  }
  if (state.activeOrder === "move") issueMove(x, y);
}

function showToast(message) {
  const toast = $("#map-toast");
  toast.textContent = message;
  toast.classList.add("visible");
  state.toastTimer = 2.2;
}

function animate(timestamp) {
  if (!state.lastFrame) state.lastFrame = timestamp;
  const frameTime = Math.min((timestamp - state.lastFrame) / 1000, 0.08);
  state.lastFrame = timestamp;
  if (!state.paused && !state.finished) {
    state.accumulator += frameTime * state.speed;
    let stepped = false;
    while (state.accumulator >= 0.05) {
      updateSimulation(0.05);
      state.accumulator -= 0.05;
      stepped = true;
    }
    state.toastTimer -= frameTime;
    if (state.toastTimer <= 0) $("#map-toast").classList.remove("visible");
    if (stepped) renderUi();
  }
  drawMap();
  requestAnimationFrame(animate);
}

$("#unit-roster").addEventListener("click", (event) => {
  const button = event.target.closest("[data-unit]");
  if (button) selectUnit(button.dataset.unit, event.shiftKey);
});
$("#police-side-button").addEventListener("click", () => resetGame("police"));
$("#crowd-side-button").addEventListener("click", () => resetGame("crowd"));
$("#pause-button").addEventListener("click", () => {
  state.paused = !state.paused;
  $("#pause-button").textContent = state.paused ? "Resume" : "Pause";
});
$("#speed-button").addEventListener("click", () => {
  state.speed = state.speed === 1 ? 2 : 1;
  $("#speed-button").textContent = `${state.speed}×`;
});
document.querySelectorAll(".order-button").forEach((button) => {
  button.addEventListener("click", () => setOrder(button.dataset.order));
});
$("#restart-button").addEventListener("click", () => resetGame(state.side));
canvas.addEventListener("click", handleCanvasClick);
window.addEventListener("resize", resizeCanvas);
window.addEventListener("keydown", (event) => {
  if (event.target instanceof HTMLButtonElement) return;
  const keyOrders = { m: "move", h: "hold", r: "regroup" };
  const order = keyOrders[event.key.toLowerCase()];
  if (order) setOrder(order);
  if (event.key === "Escape") {
    state.selected.clear();
    renderUi();
  }
});

resetGame("police");
requestAnimationFrame(animate);
