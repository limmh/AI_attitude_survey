/* ==========================================================================
   1. FUNCTIONAL CORE (Pure functions: zero DOM, zero Canvas, zero mutation)
   ========================================================================== */

const POINT_PALETTE = [
  "#2563eb",
  "#7c3aed",
  "#059669",
  "#d97706",
  "#db2777",
  "#0891b2",
  "#4f46e5",
  "#65a30d"
];

function calculateAxisScore(questions, answers, targetAxis) {
  const axisQuestions = questions.filter((q) => q.axis === targetAxis);
  if (axisQuestions.length === 0) {
    return 0;
  }

  const rawSum = axisQuestions.reduce((acc, q) => {
    const val = answers[q.id] ?? 0;
    const directed = q.reverse ? -val : val;
    return acc + directed;
  }, 0);

  const maxPossible = axisQuestions.length * 2;
  const normalized = rawSum / maxPossible;
  return Math.round(normalized * 100) / 100;
}

function classifyQuadrant(quadrants, x, y) {
  const targetId =
    (x === 0 && y === 0) ? "O" :
    (x > 0 && y > 0)     ? "Q1" :
    (x === 0 && y > 0)   ? "Q1_Q2" :
    (x < 0 && y > 0)     ? "Q2" :
    (x < 0 && y === 0)   ? "Q2_Q3" :
    (x < 0 && y < 0)     ? "Q3" :
    (x === 0 && y < 0)   ? "Q3_Q4" :
    (x > 0 && y < 0)     ? "Q4" :
    "Q4_Q1";

  return quadrants.find((q) => q.id === targetId) || {
    id: targetId,
    name: targetId,
    summary: ""
  };
}

function classifyAxisLevel(score, levels) {
  if (!Array.isArray(levels) || levels.length === 0) {
    return "";
  }

  const EPS = 1e-9;

  for (let i = 0; i < levels.length; i += 1) {
    const band = levels[i];

    // Exact 0.00 midpoint check
    if (Math.abs(band.min) < EPS && Math.abs(band.max) < EPS) {
      if (Math.abs(score) < EPS) {
        return band.label;
      }
      continue;
    }

    const aboveMin = band.minInclusive
      ? score >= band.min - EPS
      : score > band.min + EPS;

    const belowMax = band.maxInclusive
      ? score <= band.max + EPS
      : score < band.max - EPS;

    if (aboveMin && belowMax) {
      return band.label;
    }
  }

  return "";
}

function capitalizeFirstLetter(text) {
  if (!text) {
    return "";
  }
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function formatTemplate(template, vars) {
  if (!template) {
    return "";
  }
  return Object.keys(vars).reduce(
    (str, key) => str.split("{" + key + "}").join(String(vars[key])),
    template
  );
}

function evaluateSurvey(surveyData, answers) {
  const x = calculateAxisScore(surveyData.questions, answers, "X");
  const y = calculateAxisScore(surveyData.questions, answers, "Y");
  const xLabel = classifyAxisLevel(x, surveyData.axes.X.levels);
  const yLabel = classifyAxisLevel(y, surveyData.axes.Y.levels);
  const quadrant = classifyQuadrant(surveyData.quadrants, x, y);
  return { x, y, xLabel, yLabel, quadrant };
}

function findUnansweredIds(questions, answers) {
  return questions
    .filter((q) => typeof answers[q.id] !== "number")
    .map((q) => q.id);
}

function getColorForIndex(index) {
  return POINT_PALETTE[index % POINT_PALETTE.length];
}

function addPlottedPoint(points, newPoint) {
  return [...points, newPoint];
}

function removePlottedPointById(points, targetId) {
  return points.filter((pt) => pt.id !== targetId);
}

function getInspectedPoint(points, selectedPointId) {
  if (points.length === 0) {
    return null;
  }
  if (selectedPointId) {
    const found = points.find((pt) => pt.id === selectedPointId);
    if (found) {
      return found;
    }
  }
  return points[points.length - 1];
}

function formatSignedCoord(val) {
  const fixed = val.toFixed(2);
  return val > 0 ? `+${fixed}` : fixed;
}

function getChartMetrics(canvasSize) {
  const margin = 124;
  const plotSize = canvasSize - margin * 2;
  const center = canvasSize / 2;
  const halfPlot = plotSize / 2;
  return { canvasSize, margin, plotSize, center, halfPlot };
}

function dataToCanvasCoords(x, y, metrics) {
  const px = metrics.center + x * metrics.halfPlot;
  const py = metrics.center - y * metrics.halfPlot;
  return { px, py };
}

function findNearestPointId(points, clickPx, clickPy, metrics, hitRadius) {
  let nearestId = null;
  let minDistance = hitRadius;

  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    const { px, py } = dataToCanvasCoords(pt.x, pt.y, metrics);
    const dist = Math.hypot(clickPx - px, clickPy - py);
    if (dist <= minDistance) {
      minDistance = dist;
      nearestId = pt.id;
    }
  }

  return nearestId;
}

/* ==========================================================================
   2. IMPERATIVE SHELL (Application state, DOM rendering & Canvas drawing)
   ========================================================================== */

const appState = {
  surveyData: null,
  answers: {},
  points: [],
  nextPointNumber: 1,
  isRemoveMode: false,
  hoveredPointId: null,
  selectedPointId: null,
  currentLang: "en-us"
};

const dom = {
  title: document.getElementById("survey-title"),
  subtitle: document.getElementById("survey-subtitle"),
  progressText: document.getElementById("progress-text"),
  progressFill: document.getElementById("progress-fill"),
  loadError: document.getElementById("load-error"),
  surveyForm: document.getElementById("survey-form"),
  scaleLegend: document.getElementById("scale-legend"),
  questionsContainer: document.getElementById("questions-container"),
  validationMessage: document.getElementById("validation-message"),
  resetBtn: document.getElementById("reset-btn"),
  resultsSection: document.getElementById("results-section"),
  latestSummary: document.getElementById("latest-summary"),
  pointLabelInput: document.getElementById("point-label-input"),
  removeModeBtn: document.getElementById("remove-mode-btn"),
  clearAllBtn: document.getElementById("clear-all-btn"),
  removeModeHint: document.getElementById("remove-mode-hint"),
  canvas: document.getElementById("quadrant-canvas"),
  pointsLegend: document.getElementById("points-legend"),
  languageSelect: document.getElementById("language-select")
};

function renderScaleHeader(scale, ui) {
  dom.scaleLegend.innerHTML = "";
  const spacer = document.createElement("div");
  spacer.className = "scale-legend-spacer";
  spacer.textContent = (ui && ui.statementHeader) ? ui.statementHeader : "Statement";
  dom.scaleLegend.appendChild(spacer);

  scale.forEach((item) => {
    const col = document.createElement("div");
    col.innerHTML = `${item.label}`;
    dom.scaleLegend.appendChild(col);
  });
}

function renderQuestions(surveyData) {
  dom.questionsContainer.innerHTML = "";

  surveyData.questions.forEach((q, idx) => {
    const row = document.createElement("div");
    row.className = "question-row";
    row.dataset.questionId = q.id;

    const textDiv = document.createElement("div");
    textDiv.className = "question-text";
    textDiv.innerHTML = `<span class="question-num">${idx + 1}.</span>${q.text}`;
    row.appendChild(textDiv);

    surveyData.scale.forEach((choice) => {
      const label = document.createElement("label");
      label.className = "radio-cell";

      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `q_${q.id}`;
      radio.value = String(choice.value);
      if (appState.answers[q.id] === choice.value) {
        radio.checked = true;
      }
      radio.addEventListener("change", () => {
        appState.answers[q.id] = choice.value;
        row.classList.remove("unanswered-highlight");
        updateProgressUI();
      });

      const mobileHint = document.createElement("span");
      mobileHint.className = "mobile-radio-label";
      mobileHint.textContent = choice.label;

      label.appendChild(radio);
      label.appendChild(mobileHint);
      row.appendChild(label);
    });

    dom.questionsContainer.appendChild(row);
  });
}

function updateProgressUI() {
  if (!appState.surveyData) {
    return;
  }
  const total = appState.surveyData.questions.length;
  const answered = Object.keys(appState.answers).length;
  const percent = total > 0 ? Math.round((answered / total) * 100) : 0;

  dom.progressText.textContent = formatTemplate(
    appState.surveyData.ui.answeredTemplate,
    { answered: answered, total: total, percent: percent }
  );
  dom.progressFill.style.width = `${percent}%`;
}

function setRemoveMode(active) {
  appState.isRemoveMode = active;
  dom.removeModeBtn.classList.toggle("active", active);
  dom.removeModeBtn.setAttribute("aria-pressed", String(active));
  if (appState.surveyData && appState.surveyData.ui) {
    dom.removeModeBtn.textContent = active ?
      appState.surveyData.ui.removePointsActiveBtn :
      appState.surveyData.ui.removePointsBtn;
  }
  dom.removeModeHint.hidden = !active;
  dom.canvas.classList.toggle("remove-cursor", active);
}

function renderSummaryBanner() {
  if (!appState.surveyData) {
    return;
  }

  const targetPt = getInspectedPoint(appState.points, appState.selectedPointId);
  if (!targetPt) {
    dom.resultsSection.hidden = true;
    return;
  }

  const ui = appState.surveyData.ui;
  const latestPt = appState.points[appState.points.length - 1];
  const isSelected = appState.selectedPointId !== null && targetPt.id !== latestPt.id;
  const prefix = isSelected ? ui.selectedResultPrefix : ui.latestResultPrefix;

  const xLabel = classifyAxisLevel(targetPt.x, appState.surveyData.axes.X.levels);
  const yLabel = classifyAxisLevel(targetPt.y, appState.surveyData.axes.Y.levels);
  const quadrant = classifyQuadrant(appState.surveyData.quadrants, targetPt.x, targetPt.y);
  const profileSummary = `${capitalizeFirstLetter(xLabel)}, ${yLabel}`;

  dom.latestSummary.innerHTML =
    `<strong>${prefix} (${targetPt.label}): (${formatSignedCoord(targetPt.x)}, ${formatSignedCoord(targetPt.y)}) - ${quadrant.name}</strong> <span>${profileSummary}</span>`;
}

function renderPointsLegend() {
  dom.pointsLegend.innerHTML = "";

  appState.points.forEach((pt) => {
    const li = document.createElement("li");
    li.className = "legend-item";

    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.backgroundColor = pt.color;

    const text = document.createElement("span");
    text.textContent = `${pt.label} (${formatSignedCoord(pt.x)}, ${formatSignedCoord(pt.y)})`;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "legend-remove-btn";
    removeBtn.title = formatTemplate(
      appState.surveyData.ui.removePointTooltip,
      { label: pt.label }
    );
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      appState.points = removePlottedPointById(appState.points, pt.id);
      if (appState.selectedPointId === pt.id) {
        appState.selectedPointId = null;
      }
      if (appState.points.length === 0 && appState.isRemoveMode) {
        setRemoveMode(false);
      }
      renderSummaryBanner();
      renderPointsLegend();
      drawQuadrantCanvas();
    });

    li.appendChild(swatch);
    li.appendChild(text);
    li.appendChild(removeBtn);
    dom.pointsLegend.appendChild(li);
  });
}

function drawQuadrantCanvas() {
  if (!appState.surveyData) {
    return;
  }

  const ctx = dom.canvas.getContext("2d");
  const size = dom.canvas.width;
  const metrics = getChartMetrics(size);
  const { margin, plotSize, center, halfPlot } = metrics;
  const axes = appState.surveyData.axes;

  ctx.clearRect(0, 0, size, size);

  // 1. Quadrant background tints
  // Q1: Top-Right (+X, +Y)
  ctx.fillStyle = "rgba(220, 252, 231, 0.55)";
  ctx.fillRect(center, margin, halfPlot, halfPlot);

  // Q2: Top-Left (-X, +Y)
  ctx.fillStyle = "rgba(219, 234, 254, 0.55)";
  ctx.fillRect(margin, margin, halfPlot, halfPlot);

  // Q3: Bottom-Left (-X, -Y)
  ctx.fillStyle = "rgba(254, 226, 226, 0.55)";
  ctx.fillRect(margin, center, halfPlot, halfPlot);

  // Q4: Bottom-Right (+X, -Y)
  ctx.fillStyle = "rgba(254, 243, 199, 0.55)";
  ctx.fillRect(center, center, halfPlot, halfPlot);

  // 2. Subtle minor grid lines (every 0.25)
  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
  ctx.lineWidth = 1;
  for (let step = -0.75; step <= 0.75; step += 0.25) {
    if (step === 0) continue;
    const offset = step * halfPlot;

    ctx.beginPath();
    ctx.moveTo(center + offset, margin);
    ctx.lineTo(center + offset, margin + plotSize);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(margin, center - offset);
    ctx.lineTo(margin + plotSize, center - offset);
    ctx.stroke();
  }

  // Outer plot border
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(margin, margin, plotSize, plotSize);

  // 3. Main Cartesian Axes
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;

  // X-axis
  ctx.beginPath();
  ctx.moveTo(margin - 8, center);
  ctx.lineTo(margin + plotSize + 8, center);
  ctx.stroke();

  // Y-axis
  ctx.beginPath();
  ctx.moveTo(center, margin - 8);
  ctx.lineTo(center, margin + plotSize + 8);
  ctx.stroke();

  // 4. Tick marks and numeric labels (-1.0, -0.5, 0.0, +0.5, +1.0)
  ctx.fillStyle = "#475569";
  ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  [-1.0, -0.5, 0.5, 1.0].forEach((tick) => {
    const xPos = center + tick * halfPlot;
    ctx.beginPath();
    ctx.moveTo(xPos, center - 5);
    ctx.lineTo(xPos, center + 5);
    ctx.stroke();
    ctx.fillText(tick > 0 ? `+${tick.toFixed(1)}` : tick.toFixed(1), xPos, center + 8);
    const yPos = center - tick * halfPlot;
    ctx.beginPath();
    ctx.moveTo(center - 5, yPos);
    ctx.lineTo(center + 5, yPos);
    ctx.stroke();
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(tick > 0 ? `+${tick.toFixed(1)}` : tick.toFixed(1), center - 9, yPos);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
  });

  // Origin 0.0
  ctx.textAlign = "right";
  ctx.fillText("0.0", center - 8, center + 8);

  // 5. Axis Endpoint Titles
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 13px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${axes.Y.positive.toUpperCase()} (+1.0)`, center, margin - 18);
  ctx.textBaseline = "top";
  ctx.fillText(`${axes.Y.negative.toUpperCase()} (-1.0)`, center, margin + plotSize + 18);

  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillText(`${axes.X.negative.toUpperCase()} (-1.0)`, margin - 14, center);
  ctx.textAlign = "left";
  ctx.fillText(`${axes.X.positive.toUpperCase()} (+1.0)`, margin + plotSize + 14, center);

  // 6. Quadrant Watermark Titles
  const qMap = {};
  appState.surveyData.quadrants.forEach((q) => {
    qMap[q.id] = q.name;
  });
  ctx.font = "600 13px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(21, 128, 61, 0.72)";
  ctx.fillText(qMap.Q1 || "Quadrant I", center + halfPlot * 0.5, margin + 26);
  ctx.fillStyle = "rgba(29, 78, 216, 0.72)";
  ctx.fillText(qMap.Q2 || "Quadrant II", center - halfPlot * 0.5, margin + 26);
  ctx.fillStyle = "rgba(185, 28, 28, 0.72)";
  ctx.fillText(qMap.Q3 || "Quadrant III", center - halfPlot * 0.5, margin + plotSize - 26);
  ctx.fillStyle = "rgba(180, 83, 9, 0.72)";
  ctx.fillText(qMap.Q4 || "Quadrant IV", center + halfPlot * 0.5, margin + plotSize - 26);

  // 7. Plotted User Points
  const inspectedPt = getInspectedPoint(appState.points, appState.selectedPointId);
  appState.points.forEach((pt) => {
    const { px, py } = dataToCanvasCoords(pt.x, pt.y, metrics);
    const isHovered = pt.id === appState.hoveredPointId;
    const isInspected = inspectedPt && pt.id === inspectedPt.id;
    const radius = isHovered || isInspected ? 10 : 8;
    // Outer halo when hovered or in Remove Mode
    if (isHovered || isInspected || appState.isRemoveMode) {
      ctx.beginPath();
      ctx.arc(px, py, radius + 5, 0, Math.PI * 2);
      ctx.fillStyle = appState.isRemoveMode
        ? "rgba(220, 38, 38, 0.22)"
        : "rgba(37, 99, 235, 0.20)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = pt.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    // Point label above dot
    ctx.font = "700 12px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    const textY = py - radius - 5 < margin + 12 ? py + radius + 16 : py - radius - 5;
    ctx.fillText(pt.label, px, textY);
  });
}

function getCanvasPointerCoords(event) {
  const rect = dom.canvas.getBoundingClientRect();
  const scaleX = dom.canvas.width / rect.width;
  const scaleY = dom.canvas.height / rect.height;
  return {
    px: (event.clientX - rect.left) * scaleX,
    py: (event.clientY - rect.top) * scaleY
  };
}

function handleFormSubmit(event) {
  event.preventDefault();
  if (!appState.surveyData) {
    return;
  }

  const unanswered = findUnansweredIds(appState.surveyData.questions, appState.answers);
  if (unanswered.length > 0) {
    dom.validationMessage.textContent = formatTemplate(
      appState.surveyData.ui.validationTemplate,
      {
        total: appState.surveyData.questions.length,
        remaining: unanswered.length
      }
    );
    dom.validationMessage.hidden = false;
    unanswered.forEach((id) => {
      const row = dom.questionsContainer.querySelector(`[data-question-id="${id}"]`);
      if (row) {
        row.classList.add("unanswered-highlight");
      }
    });
    const firstRow = dom.questionsContainer.querySelector(`[data-question-id="${unanswered[0]}"]`);
    if (firstRow) {
      firstRow.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return;
  }

  dom.validationMessage.hidden = true;
  const result = evaluateSurvey(appState.surveyData, appState.answers);
  const customLabel = dom.pointLabelInput.value.trim();
  const label = customLabel !== "" ? customLabel : `#${appState.nextPointNumber}`;
  const color = getColorForIndex(appState.nextPointNumber - 1);
  const newPoint = {
    id: `pt_${Date.now()}_${appState.nextPointNumber}`,
    label,
    x: result.x,
    y: result.y,
    color
  };

  appState.points = addPlottedPoint(appState.points, newPoint);
  appState.nextPointNumber += 1;
  appState.selectedPointId = null;
  dom.pointLabelInput.value = "";
  dom.resultsSection.hidden = false;
  renderSummaryBanner();
  renderPointsLegend();
  drawQuadrantCanvas();
  dom.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function handleResetAnswers() {
  appState.answers = {};
  dom.validationMessage.hidden = true;
  dom.pointLabelInput.value = "";
  const radios = dom.questionsContainer.querySelectorAll('input[type="radio"]');
  radios.forEach((r) => {
    r.checked = false;
  });
  const rows = dom.questionsContainer.querySelectorAll(".question-row");
  rows.forEach((row) => {
    row.classList.remove("unanswered-highlight");
  });
  updateProgressUI();
}

function initEventListeners() {
  dom.surveyForm.addEventListener("submit", handleFormSubmit);
  dom.resetBtn.addEventListener("click", handleResetAnswers);

  dom.removeModeBtn.addEventListener("click", () => {
    setRemoveMode(!appState.isRemoveMode);
    drawQuadrantCanvas();
  });

  dom.clearAllBtn.addEventListener("click", () => {
    appState.points = [];
    appState.hoveredPointId = null;
    appState.selectedPointId = null;
    if (appState.isRemoveMode) {
      setRemoveMode(false);
    }
    renderSummaryBanner();
    renderPointsLegend();
    drawQuadrantCanvas();
  });

  dom.canvas.addEventListener("mousemove", (event) => {
    if (appState.points.length === 0) {
      return;
    }
    const { px, py } = getCanvasPointerCoords(event);
    const metrics = getChartMetrics(dom.canvas.width);
    const hitId = findNearestPointId(appState.points, px, py, metrics, 16);
    if (hitId !== appState.hoveredPointId) {
      appState.hoveredPointId = hitId;
      if (!appState.isRemoveMode) {
        dom.canvas.style.cursor = hitId ? "pointer" : "default";
      }
      drawQuadrantCanvas();
    }
  });

  dom.canvas.addEventListener("click", (event) => {
    if (appState.points.length === 0) {
      return;
    }

    const { px, py } = getCanvasPointerCoords(event);
    const metrics = getChartMetrics(dom.canvas.width);
    const hitId = findNearestPointId(appState.points, px, py, metrics, 18);
    if (appState.isRemoveMode) {
      if (hitId) {
        appState.points = removePlottedPointById(appState.points, hitId);
        if (appState.hoveredPointId === hitId) {
          appState.hoveredPointId = null;
        }
        if (appState.selectedPointId === hitId) {
          appState.selectedPointId = null;
        }
        if (appState.points.length === 0) {
          setRemoveMode(false);
        }
        renderSummaryBanner();
        renderPointsLegend();
        drawQuadrantCanvas();
      }
    } else {
      // Normal Mode: clicking a point inspects it, clicking empty space resets to latest
      appState.selectedPointId = hitId;
      renderSummaryBanner();
      drawQuadrantCanvas();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && appState.isRemoveMode) {
      setRemoveMode(false);
      drawQuadrantCanvas();
    }
  });

  dom.languageSelect.addEventListener("change", (event) => {
    loadLocale(event.target.value);
  });
}

function applyUiTranslations(ui) {
  if (!ui) {
    return;
  }

  const textNodes = document.querySelectorAll("[data-i18n]");
  textNodes.forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (ui[key]) {
      el.textContent = ui[key];
    }
  });

  const placeholderNodes = document.querySelectorAll("[data-i18n-placeholder]");
  placeholderNodes.forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (ui[key]) {
      el.setAttribute("placeholder", ui[key]);
    }
  });
}

async function loadLocale(langCode) {
  try {
    const response = await fetch("locales/" + langCode + ".json");
    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }
    const data = await response.json();
    appState.surveyData = data;
    appState.currentLang = langCode;
    document.documentElement.lang = langCode;

    try {
      localStorage.setItem("preferredLang", langCode);
    } catch (storageErr) {
      // Ignore storage errors in restricted browser contexts
    }

    dom.loadError.hidden = true;
    dom.validationMessage.hidden = true;
    dom.title.textContent = data.title;
    applyUiTranslations(data.ui);
    setRemoveMode(appState.isRemoveMode);
    renderScaleHeader(data.scale, data.ui);
    renderQuestions(data);
    updateProgressUI();

    if (appState.points.length > 0) {
      renderSummaryBanner();
      renderPointsLegend();
      drawQuadrantCanvas();
    }
  } catch (error) {
    const fallbackMsg =
      (appState.surveyData && appState.surveyData.ui && appState.surveyData.ui.loadError)
        ? appState.surveyData.ui.loadError
        : "Unable to load language file. Serve this folder via a local HTTP server or GitHub Pages.";
    dom.loadError.textContent = fallbackMsg;
    dom.loadError.hidden = false;
  }
}

async function initApp() {
  initEventListeners();

  let savedLang = "en-us";
  try {
    const stored = localStorage.getItem("preferredLang");
    if (stored) {
      savedLang = stored;
    }
  } catch (storageErr) {
    // Ignore storage errors
  }

  try {
    const manifestResp = await fetch("locales/languages.json");
    if (manifestResp.ok) {
      const languages = await manifestResp.json();
      dom.languageSelect.innerHTML = "";
      languages.forEach((langItem) => {
        const opt = document.createElement("option");
        opt.value = langItem.code;
        opt.textContent = langItem.label;
        dom.languageSelect.appendChild(opt);
      });

      const hasSaved = languages.some((item) => item.code === savedLang);
      if (!hasSaved && languages.length > 0) {
        savedLang = languages[0].code;
      }
      dom.languageSelect.value = savedLang;
    }
  } catch (manifestErr) {
    // Fallback to default "en-us" if manifest cannot be fetched
  }

  await loadLocale(savedLang);
}

initApp();
