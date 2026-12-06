(function () {
  "use strict";

  const RECORD_KEY = "liuyao.records.v1";
  const SETTINGS_KEY = "liuyao.settings.v1";
  const $ = (selector, rootNode) => (rootNode || document).querySelector(selector);
  const $$ = (selector, rootNode) => Array.from((rootNode || document).querySelectorAll(selector));

  const state = {
    view: "cast",
    mode: "single",
    tosses: [],
    lastToss: null,
    busy: false,
    locked: false,
    castRunId: 0,
    castContext: null,
    currentRecord: null,
    currentChart: null,
    records: [],
    settings: {
      coinRule: "back3",
      dayStartsAt23: false
    },
    toastTimer: null
  };

  const els = {
    navChart: $("#navChart"),
    topTime: $("#topTime"),
    questionInput: $("#questionInput"),
    dateInput: $("#dateInput"),
    nowButton: $("#nowButton"),
    timezoneHint: $("#timezoneHint"),
    modeSwitch: $("#modeSwitch"),
    modeHint: $("#modeHint"),
    coinRuleLabel: $("#coinRuleLabel"),
    castLineList: $("#castLineList"),
    castButton: $("#castButton"),
    castButtonText: $("#castButtonText"),
    resetCastButton: $("#resetCastButton"),
    progressText: $("#progressText"),
    progressBar: $("#progressBar"),
    coinTray: $("#coinTray"),
    coinResult: $("#coinResult"),
    openExampleButton: $("#openExampleButton"),
    chartTitle: $("#chartTitle"),
    chartInfo: $("#chartInfo"),
    oracleHead: $("#oracleHead"),
    chartBody: $("#chartBody"),
    copyTopButton: $("#copyTopButton"),
    copyButton: $("#copyButton"),
    exportButton: $("#exportButton"),
    savedNote: $("#savedNote"),
    historySearch: $("#historySearch"),
    historyCount: $("#historyCount"),
    historyList: $("#historyList"),
    historyEmpty: $("#historyEmpty"),
    newCastButton: $("#newCastButton"),
    exportDataButton: $("#exportDataButton"),
    importDataButton: $("#importDataButton"),
    importFileInput: $("#importFileInput"),
    clearDataButton: $("#clearDataButton"),
    toast: $("#toast")
  };

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function toDateTimeLocal(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function parseLocalDateTime(value) {
    if (!value) return null;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!match) return null;
    const date = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      0,
      0
    );
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function getTimeZoneText(date) {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "本机时间";
      const offset = -date.getTimezoneOffset();
      const sign = offset >= 0 ? "+" : "-";
      return `${zone}（UTC${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}）`;
    } catch (error) {
      return "本机时间";
    }
  }

  function updateTopTime() {
    const now = new Date();
    els.topTime.textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  function updateTimezoneHint() {
    const date = parseLocalDateTime(els.dateInput.value) || new Date();
    els.timezoneHint.textContent = `本机时区：${getTimeZoneText(date)}`;
  }

  function loadSettings() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
      if (parsed && (parsed.coinRule === "back3" || parsed.coinRule === "char3")) {
        state.settings.coinRule = parsed.coinRule;
      }
      if (parsed && (parsed.dayBoundary === "midnight" || parsed.dayBoundary === "zi")) {
        state.settings.dayStartsAt23 = parsed.dayBoundary === "zi";
      }
    } catch (error) {
      // Keep defaults when local storage is unavailable or corrupt.
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({
        coinRule: state.settings.coinRule,
        dayBoundary: state.settings.dayStartsAt23 ? "zi" : "midnight"
      }));
    } catch (error) {
      showToast("设置无法保存，请检查浏览器存储权限。");
    }
  }

  function syncSettingsControls() {
    const coin = $(`input[name="coinRule"][value="${state.settings.coinRule}"]`);
    if (coin) coin.checked = true;
    const boundary = $(`input[name="dayBoundary"][value="${state.settings.dayStartsAt23 ? "zi" : "midnight"}"]`);
    if (boundary) boundary.checked = true;
    els.coinRuleLabel.textContent = state.settings.coinRule === "char3" ? "字 3 · 背 2" : "背 3 · 字 2";
  }

  function loadRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECORD_KEY) || "[]");
      state.records = Array.isArray(parsed) ? parsed.filter(isValidRecord) : [];
    } catch (error) {
      state.records = [];
    }
  }

  function persistRecords() {
    try {
      localStorage.setItem(RECORD_KEY, JSON.stringify(state.records));
      return true;
    } catch (error) {
      showToast("本地保存失败，请导出备份并检查浏览器空间。");
      return false;
    }
  }

  function isValidRecord(record) {
    if (!record || typeof record !== "object") return false;
    if (!Array.isArray(record.values) || record.values.length !== 6) return false;
    if (record.values.some((value) => ![6, 7, 8, 9].includes(value))) return false;
    if (!record.dateISO || Number.isNaN(new Date(record.dateISO).getTime())) return false;
    return typeof record.question === "string";
  }

  function makeId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return `liuyao-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function saveRecord(record) {
    state.records.unshift(record);
    persistRecords();
  }

  function showToast(message) {
    window.clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    state.toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("is-visible");
    }, 2400);
  }

  function switchView(viewName) {
    const target = $(`#view-${viewName}`);
    if (!target) return;
    if (viewName === "chart" && !state.currentChart) {
      showToast("还没有可查看的卦盘。");
      return;
    }

    $$(".view").forEach((view) => {
      view.hidden = view !== target;
      view.classList.toggle("is-active", view === target);
    });
    $$(".nav-item").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === viewName);
    });

    state.view = viewName;
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (viewName === "history") renderHistory();
    if (viewName === "settings") syncSettingsControls();
  }

  function navigateFromButton(button) {
    const target = button.dataset.view;
    if (!target) return;
    if (target === "cast" && state.view !== "cast") {
      if (state.tosses.length === 0) resetCastState(false);
      switchView("cast");
      return;
    }
    switchView(target);
  }

  function setFormLocked(locked) {
    state.locked = locked;
    els.questionInput.disabled = locked;
    els.dateInput.disabled = locked;
    els.nowButton.disabled = locked;
    $$("button", els.modeSwitch).forEach((button) => {
      button.disabled = locked;
    });
  }

  function resetCastState(clearQuestion) {
    state.castRunId += 1;
    state.tosses = [];
    state.lastToss = null;
    state.busy = false;
    state.castContext = null;
    setFormLocked(false);
    if (clearQuestion) els.questionInput.value = "";
    els.dateInput.value = toDateTimeLocal(new Date());
    updateTimezoneHint();
    renderCastLines();
  }

  function selectMode(mode) {
    if (state.locked) return;
    state.mode = mode === "instant" ? "instant" : "single";
    $$("button", els.modeSwitch).forEach((button) => {
      button.classList.toggle("is-active", button.dataset.mode === state.mode);
    });
    els.modeHint.textContent = state.mode === "instant"
      ? "点一次生成六个独立结果，并依次展开六爻。"
      : "每点一次生成一爻，共点六次。";
    renderCastLines();
  }

  function yaoHtml(yang, extraClass) {
    const spans = yang ? "<span></span>" : "<span></span><span></span>";
    return `<div class="yao ${yang ? "yang" : "yin"} ${extraClass || ""}">${spans}</div>`;
  }

  function positionName(index) {
    return ["初", "二", "三", "四", "五", "上"][index];
  }

  function renderCastLines() {
    const nextIndex = state.tosses.length < 6 ? state.tosses.length : -1;
    const rows = [];

    for (let index = 5; index >= 0; index -= 1) {
      const toss = state.tosses[index];
      const classes = ["cast-line"];
      if (toss) classes.push("is-filled");
      if (toss && (toss.value === 6 || toss.value === 9)) classes.push("is-moving");
      if (!toss && index === nextIndex) classes.push("is-next");

      const lineClass = toss ? "" : "placeholder";
      const preview = toss
        ? yaoHtml(toss.value === 7 || toss.value === 9, lineClass)
        : yaoHtml(false, "placeholder");
      const result = toss
        ? `<div class="line-result ${toss.value === 6 || toss.value === 9 ? "moving" : ""}"><b>${escapeHtml(LiuyaoEngine.formatValue(toss.value))}</b>${escapeHtml(toss.faces.join(" · "))}</div>`
        : `<div class="line-result"><b>${positionName(index)}爻</b>${index === nextIndex ? "下一爻" : "未摇"}</div>`;

      rows.push(`
        <div class="${classes.join(" ")}">
          <div class="position">${positionName(index)}</div>
          <div class="line-preview">${preview}</div>
          ${result}
        </div>
      `);
    }

    els.castLineList.innerHTML = rows.join("");
    els.progressText.textContent = `${state.tosses.length} / 6`;
    els.progressBar.style.width = `${(state.tosses.length / 6) * 100}%`;

    if (state.busy) {
      els.castButtonText.textContent = "摇卦中…";
      els.castButton.disabled = true;
    } else if (state.tosses.length >= 6) {
      els.castButtonText.textContent = "排盘中…";
      els.castButton.disabled = true;
    } else if (state.mode === "instant" && state.tosses.length === 0) {
      els.castButtonText.textContent = "一键摇六爻";
      els.castButton.disabled = false;
    } else {
      els.castButtonText.textContent = `摇第${["一", "二", "三", "四", "五", "六"][state.tosses.length]}爻`;
      els.castButton.disabled = false;
    }

    if (state.lastToss) {
      els.coinTray.innerHTML = state.lastToss.faces
        .map((face) => `<span class="coin">${face}</span>`)
        .join("");
      const lineNumber = Math.max(1, state.tosses.length);
      els.coinResult.textContent = `第${["一", "二", "三", "四", "五", "六"][lineNumber - 1]}爻：${LiuyaoEngine.formatValue(state.lastToss.value)}`;
    } else {
      els.coinTray.innerHTML = `<span class="coin-placeholder">${state.busy ? "铜钱正在摇动…" : "等待第一爻"}</span>`;
      els.coinResult.textContent = state.mode === "instant"
        ? "点击按钮，一次生成六个独立爻值。"
        : "点击下方按钮，三枚铜钱同时摇出。";
    }
  }

  function getCastDate() {
    const date = parseLocalDateTime(els.dateInput.value);
    if (!date) {
      showToast("请选择有效的起卦时间。");
      return null;
    }
    return date;
  }

  function startCastContext(date) {
    if (state.castContext) return;
    state.castContext = {
      question: els.questionInput.value.trim() || "未填写",
      dateISO: date.toISOString(),
      mode: state.mode,
      coinRule: state.settings.coinRule,
      dayStartsAt23: state.settings.dayStartsAt23
    };
    setFormLocked(true);
  }

  function handleCastClick() {
    if (state.busy || state.tosses.length >= 6) return;
    const date = getCastDate();
    if (!date) return;

    if (state.tosses.length === 0) startCastContext(date);
    const runId = ++state.castRunId;
    const activeCoinRule = state.castContext ? state.castContext.coinRule : state.settings.coinRule;

    if (state.mode === "single") {
      const toss = LiuyaoEngine.coinToss(activeCoinRule);
      state.tosses.push(toss);
      state.lastToss = toss;
      renderCastLines();
      if (state.tosses.length === 6) {
        state.busy = true;
        renderCastLines();
        window.setTimeout(() => {
          if (runId === state.castRunId) finishCast();
        }, 520);
      }
      return;
    }

    state.busy = true;
    state.tosses = [];
    state.lastToss = null;
    renderCastLines();
    const generated = Array.from({ length: 6 }, () => LiuyaoEngine.coinToss(activeCoinRule));

    generated.forEach((toss, index) => {
      window.setTimeout(() => {
        if (runId !== state.castRunId) return;
        state.tosses.push(toss);
        state.lastToss = toss;
        renderCastLines();
        if (index === generated.length - 1) {
          window.setTimeout(() => {
            if (runId === state.castRunId) finishCast();
          }, 680);
        }
      }, 120 + index * 190);
    });
  }

  function finishCast() {
    if (!state.castContext || state.tosses.length !== 6) return;
    const record = {
      id: makeId(),
      createdAt: new Date().toISOString(),
      dateISO: state.castContext.dateISO,
      question: state.castContext.question,
      mode: state.castContext.mode,
      coinRule: state.castContext.coinRule,
      dayStartsAt23: state.castContext.dayStartsAt23,
      values: state.tosses.map((toss) => toss.value)
    };

    try {
      const chart = buildChartForRecord(record);
      saveRecord(record);
      state.currentRecord = record;
      state.currentChart = chart;
      els.navChart.disabled = false;
      resetCastState(false);
      renderChart(record, chart);
      switchView("chart");
    } catch (error) {
      state.busy = false;
      showToast(error.message || "排盘失败，请重新起卦。");
      renderCastLines();
    }
  }

  function buildChartForRecord(record) {
    return LiuyaoEngine.buildChart(
      record.values,
      new Date(record.dateISO),
      {
        mode: record.mode,
        coinRule: record.coinRule,
        dayStartsAt23: Boolean(record.dayStartsAt23)
      }
    );
  }

  function renderChart(record, chart) {
    const calendar = chart.calendar;
    const question = record.question || "未填写";
    els.chartTitle.textContent = question;

    els.chartInfo.innerHTML = `
      <div class="card-title"><h2>起卦档案</h2><span>CAST RECORD</span></div>
      <div class="chart-question">
        <span class="status-tag">${record.demo ? "示例卦盘" : "已排盘"}</span>
        <p>${escapeHtml(record.mode === "instant" ? "一键六爻 · 三枚铜钱" : "逐爻模式 · 三枚铜钱")}</p>
      </div>
      <dl class="meta-list">
        <div class="meta-row"><dt>起卦时间</dt><dd>${escapeHtml(calendar.dateText)}</dd></div>
        <div class="meta-row"><dt>农历</dt><dd>${escapeHtml(calendar.lunar.text)}</dd></div>
        <div class="meta-row"><dt>月建 / 日辰</dt><dd>${calendar.monthBranch} / ${calendar.dayBranch}</dd></div>
        <div class="meta-row"><dt>旬空</dt><dd>${calendar.emptyBranches.join(" · ")}</dd></div>
        <div class="meta-row"><dt>月令节</dt><dd>${escapeHtml(calendar.jieName)} ${escapeHtml(calendar.jieTimeText)}</dd></div>
        <div class="meta-row"><dt>时区</dt><dd>${escapeHtml(calendar.timezone)}</dd></div>
      </dl>
      <div class="pillars">
        <div class="pillar"><small>年柱</small><b>${calendar.pillars.year}</b></div>
        <div class="pillar"><small>月柱</small><b>${calendar.pillars.month}</b></div>
        <div class="pillar"><small>日柱</small><b>${calendar.pillars.day}</b></div>
        <div class="pillar"><small>时柱</small><b>${calendar.pillars.hour}</b></div>
      </div>
      <div class="raw-values">
        <span>六爻原始值 · 初爻至六爻</span>
        <div>${chart.values.map((value) => `<i class="${value === 6 || value === 9 ? "moving" : ""}">${value}</i>`).join("")}</div>
      </div>
    `;

    els.oracleHead.innerHTML = `
      <div class="oracle-name primary"><small>本卦</small><b>${escapeHtml(chart.original.name)}</b></div>
      <div class="oracle-name"><small>互卦</small><b>${escapeHtml(chart.nuclear.name)}</b></div>
      <div class="oracle-name"><small>${chart.movingPositions.length ? "变卦" : "无动爻"}</small><b>${escapeHtml(chart.movingPositions.length ? chart.changed.name : "静卦")}</b></div>
    `;

    const rows = chart.lines.slice().reverse().map((line) => {
      const role = line.world ? '<span class="role-badge">世</span>' : line.response ? '<span class="role-badge">应</span>' : "";
      const move = line.moving ? `<span class="move-badge">${line.value === 6 ? "×" : "○"}</span>` : "";
      const hidden = line.hidden.length
        ? `<span class="hidden-line">伏 ${line.hidden.map((item) => `${item.relation}${item.ganzhi}`).join(" ")}</span>`
        : "";
      const statusHtml = line.statuses.length
        ? `<div class="statuses">${line.statuses.map((status) => {
          const cls = status === "动" ? "is-moving" : status === "空" ? "is-empty" : (status === "月破" || status === "日冲") ? "is-break" : "";
          return `<span class="status-chip ${cls}">${status}</span>`;
        }).join("")}</div>`
        : "";
      const changedYang = Boolean(chart.changedBits[line.position - 1]);

      return `
        <tr class="${line.moving ? "moving-row" : ""}">
          <td class="god-cell">${line.god}</td>
          <td class="relation-cell">
            <b>${line.relation}</b>
            <span>${line.ganzhi} · ${line.element}</span>
            ${hidden}
          </td>
          <td class="role-cell">${role}${move}${statusHtml}</td>
          <td class="line-cell">${yaoHtml(line.yang)}</td>
          <td class="change-cell">${yaoHtml(changedYang)}</td>
        </tr>
      `;
    });

    els.chartBody.innerHTML = rows.join("");
    els.savedNote.textContent = record.demo ? "示例卦盘 · 未保存" : "已保存到本地";
    els.copyTopButton.disabled = false;
    els.copyButton.disabled = false;
    els.exportButton.disabled = false;
  }

  function openRecord(record) {
    try {
      const chart = buildChartForRecord(record);
      state.currentRecord = record;
      state.currentChart = chart;
      els.navChart.disabled = false;
      renderChart(record, chart);
      switchView("chart");
    } catch (error) {
      showToast("这条卦例无法排盘，数据可能已损坏。");
    }
  }

  function openExample() {
    const date = new Date(2026, 11, 6, 21, 30, 0, 0);
    const record = {
      id: "sample",
      demo: true,
      createdAt: new Date().toISOString(),
      dateISO: date.toISOString(),
      question: "下个月是否适合换工作？",
      mode: "single",
      coinRule: "back3",
      dayStartsAt23: false,
      values: [7, 8, 9, 8, 7, 7]
    };
    openRecord(record);
    showToast("这是示例卦盘，不会写入历史记录。");
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        area.style.pointerEvents = "none";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        if (!copied) throw new Error("Copy command failed");
      }
      showToast("完整卦盘已复制，可以粘贴给 AI 解卦。");
    } catch (error) {
      showToast("复制失败，请改用导出图片。");
    }
  }

  function copyCurrentChart() {
    if (!state.currentRecord || !state.currentChart) return;
    const text = LiuyaoEngine.formatChartForAI(state.currentChart, state.currentRecord);
    copyText(text);
  }

  function drawText(ctx, text, x, y, size, color, align, font) {
    ctx.fillStyle = color;
    ctx.font = `${size}px ${font || '"Microsoft YaHei", "PingFang SC", sans-serif'}`;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, size, color, font, maxLines) {
    const chars = Array.from(String(text || ""));
    const lines = [];
    let current = "";
    ctx.font = `${size}px ${font || '"Microsoft YaHei", "PingFang SC", sans-serif'}`;
    for (const char of chars) {
      const test = current + char;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = char;
        if (maxLines && lines.length >= maxLines - 1) break;
      } else {
        current = test;
      }
    }
    if (current && (!maxLines || lines.length < maxLines)) lines.push(current);
    lines.forEach((line, index) => {
      drawText(ctx, line, x, y + index * lineHeight, size, color, "left", font);
    });
    return lines.length;
  }

  function drawYao(ctx, yang, centerX, y, width, color) {
    ctx.fillStyle = color;
    const height = 7;
    if (yang) {
      ctx.fillRect(centerX - width / 2, y, width, height);
    } else {
      const gap = 24;
      const half = (width - gap) / 2;
      ctx.fillRect(centerX - width / 2, y, half, height);
      ctx.fillRect(centerX + gap / 2, y, half, height);
    }
  }

  async function exportCurrentChart() {
    if (!state.currentRecord || !state.currentChart) return;
    const record = state.currentRecord;
    const chart = state.currentChart;
    const canvas = document.createElement("canvas");
    canvas.width = 1240;
    canvas.height = 1580;
    const ctx = canvas.getContext("2d");
    const serif = '"Songti SC", "STSong", "SimSun", serif';
    const sans = '"Microsoft YaHei", "PingFang SC", sans-serif';

    ctx.fillStyle = "#f3eddf";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "rgba(151,45,36,.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(42, 42, canvas.width - 84, canvas.height - 84);

    ctx.strokeStyle = "#972d24";
    ctx.strokeRect(72, 70, 45, 45);
    drawText(ctx, "爻", 94.5, 93, 24, "#972d24", "center", serif);
    drawText(ctx, "六爻排盘", 136, 84, 30, "#25211c", "left", serif);
    drawText(ctx, "LIU YAO CHART · 排盘结果", 137, 113, 10, "#9a8b74", "left", sans);
    drawText(ctx, chart.calendar.dateText, 1168, 82, 13, "#776c5d", "right", sans);
    drawText(ctx, chart.calendar.timezone, 1168, 105, 9, "#a69780", "right", sans);

    ctx.strokeStyle = "rgba(151,45,36,.24)";
    ctx.beginPath();
    ctx.moveTo(72, 143);
    ctx.lineTo(1168, 143);
    ctx.stroke();

    drawText(ctx, "占问", 72, 174, 11, "#972d24", "left", sans);
    drawWrappedText(ctx, record.question || "未填写", 72, 211, 1000, 35, 27, "#25211c", serif, 2);

    drawText(ctx, `农历：${chart.calendar.lunar.text}`, 72, 281, 12, "#776c5d", "left", sans);
    drawText(ctx, `四柱：${chart.calendar.pillars.year}年　${chart.calendar.pillars.month}月　${chart.calendar.pillars.day}日　${chart.calendar.pillars.hour}时`, 392, 281, 12, "#776c5d", "left", sans);
    drawText(ctx, `月建 ${chart.calendar.monthBranch}　日辰 ${chart.calendar.dayBranch}　旬空 ${chart.calendar.emptyBranches.join("")}`, 72, 309, 12, "#776c5d", "left", sans);
    drawText(ctx, `起卦：${record.mode === "instant" ? "一键六爻" : "逐爻起卦"}　铜钱：${record.coinRule === "char3" ? "字3背2" : "背3字2"}　爻值：${chart.values.join(" ")}`, 72, 337, 11, "#9a8b74", "left", sans);

    const nameCenters = [260, 620, 980];
    const names = [
      ["本卦", chart.original.name],
      ["互卦", chart.nuclear.name],
      [chart.movingPositions.length ? "变卦" : "无动爻", chart.movingPositions.length ? chart.changed.name : "静卦"]
    ];
    names.forEach((item, index) => {
      drawText(ctx, item[0], nameCenters[index], 379, 11, "#a69780", "center", sans);
      drawText(ctx, item[1], nameCenters[index], 412, index === 0 ? 28 : 25, index === 0 ? "#972d24" : "#25211c", "center", serif);
    });

    const tableLeft = 72;
    const tableRight = 1168;
    const tableTop = 455;
    const headerHeight = 48;
    const rowHeight = 137;
    const boundaries = [72, 178, 420, 522, 835, 1168];
    const headers = ["六神", "六亲 / 纳甲", "世应", "本卦", "变卦"];

    ctx.strokeStyle = "rgba(205,190,163,.95)";
    ctx.strokeRect(tableLeft, tableTop, tableRight - tableLeft, headerHeight + rowHeight * 6);
    boundaries.slice(1, -1).forEach((x) => {
      ctx.beginPath();
      ctx.moveTo(x, tableTop);
      ctx.lineTo(x, tableTop + headerHeight + rowHeight * 6);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(tableLeft, tableTop + headerHeight);
    ctx.lineTo(tableRight, tableTop + headerHeight);
    ctx.stroke();

    headers.forEach((header, index) => {
      drawText(ctx, header, (boundaries[index] + boundaries[index + 1]) / 2, tableTop + headerHeight / 2, 10, "#9a8b74", "center", sans);
    });

    chart.lines.slice().reverse().forEach((line, index) => {
      const rowTop = tableTop + headerHeight + index * rowHeight;
      const rowMiddle = rowTop + rowHeight / 2;
      if (line.moving) {
        ctx.fillStyle = "rgba(151,45,36,.065)";
        ctx.fillRect(tableLeft + 1, rowTop, tableRight - tableLeft - 2, rowHeight);
      } else if (index % 2 === 0) {
        ctx.fillStyle = "rgba(255,255,255,.18)";
        ctx.fillRect(tableLeft + 1, rowTop, tableRight - tableLeft - 2, rowHeight);
      }
      ctx.strokeStyle = "rgba(205,190,163,.72)";
      ctx.beginPath();
      ctx.moveTo(tableLeft, rowTop + rowHeight);
      ctx.lineTo(tableRight, rowTop + rowHeight);
      ctx.stroke();

      drawText(ctx, line.god, 125, rowMiddle, 14, "#776c5d", "center", sans);
      drawText(ctx, line.relation, 299, rowMiddle - 17, 15, line.moving ? "#972d24" : "#25211c", "center", sans);
      drawText(ctx, `${line.ganzhi} · ${line.element}`, 299, rowMiddle + 8, 12, "#776c5d", "center", sans);
      if (line.statuses.length) {
        drawText(ctx, line.statuses.join(" · "), 299, rowMiddle + 31, 9, "#9b6b54", "center", sans);
      }

      const role = line.world ? "世" : line.response ? "应" : "—";
      drawText(ctx, role, 471, rowMiddle - (line.moving ? 11 : 0), 14, "#745b32", "center", serif);
      if (line.moving) {
        drawText(ctx, line.value === 6 ? "×" : "○", 471, rowMiddle + 17, 20, "#972d24", "center", serif);
      }

      drawYao(ctx, line.yang, 679, rowMiddle - 4, 230, line.moving ? "#972d24" : "#312b23");
      ctx.save();
      ctx.globalAlpha = 0.47;
      drawYao(ctx, Boolean(chart.changedBits[line.position - 1]), 1002, rowMiddle - 4, 220, "#5e5346");
      ctx.restore();
    });

    drawText(ctx, "排盘说明", 72, 1355, 11, "#972d24", "left", sans);
    drawText(ctx, "老阴 6 为动爻，变阳；老阳 9 为动爻，变阴。月破、日冲、旬空等均为基础状态标记。", 72, 1384, 10, "#776c5d", "left", sans);
    drawText(ctx, `月令节：${chart.calendar.jieName} ${chart.calendar.jieTimeText}　时区：${chart.calendar.timezone}`, 72, 1412, 10, "#9a8b74", "left", sans);
    drawText(ctx, "本图仅含排盘信息，不包含吉凶判断。", 72, 1466, 11, "#972d24", "left", serif);
    drawText(ctx, "六爻排盘 · 本地生成", 1168, 1466, 9, "#a69780", "right", sans);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      showToast("图片生成失败，请稍后重试。");
      return;
    }
    const date = new Date(record.dateISO);
    const filename = `liuyao-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.png`;
    downloadBlob(blob, filename);
    showToast("卦盘图片已生成。");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function renderHistory() {
    const query = els.historySearch.value.trim().toLowerCase();
    const filtered = state.records.filter((record) => {
      if (!query) return true;
      try {
        const chart = buildChartForRecord(record);
        const haystack = `${record.question} ${chart.original.name} ${chart.changed.name}`.toLowerCase();
        return haystack.includes(query);
      } catch (error) {
        return record.question.toLowerCase().includes(query);
      }
    });

    els.historyCount.textContent = `共 ${state.records.length} 条`;
    els.historyList.innerHTML = "";

    if (filtered.length === 0) {
      els.historyEmpty.hidden = false;
      const heading = $("h2", els.historyEmpty);
      const paragraph = $("p", els.historyEmpty);
      if (state.records.length === 0) {
        heading.textContent = "还没有卦例";
        paragraph.textContent = "完成一次起卦后，会自动保存在当前设备。";
      } else {
        heading.textContent = "没有匹配的卦例";
        paragraph.textContent = "换一个关键词试试。";
      }
      return;
    }

    els.historyEmpty.hidden = true;
    els.historyList.innerHTML = filtered.map((record) => {
      let chart = null;
      try {
        chart = buildChartForRecord(record);
      } catch (error) {
        chart = null;
      }
      const date = new Date(record.dateISO);
      const month = `${date.getMonth() + 1}月`;
      const hexText = chart
        ? `${chart.original.name}${chart.movingPositions.length ? ` → ${chart.changed.name}` : "（静卦）"}`
        : "数据异常";
      const pillars = chart ? `${chart.calendar.pillars.year}年 ${chart.calendar.pillars.month}月 ${chart.calendar.pillars.day}日` : "";
      return `
        <article class="history-item">
          <div class="history-date"><b>${pad(date.getDate())}</b><span>${month} ${date.getFullYear()}</span></div>
          <div class="history-main">
            <h3>${escapeHtml(record.question || "未填写")}</h3>
            <p>${escapeHtml(hexText)} · ${escapeHtml(pillars)} · ${record.mode === "instant" ? "一键六爻" : "逐爻"}</p>
          </div>
          <div class="history-actions">
            <button class="icon-button" type="button" data-record-open="${escapeHtml(record.id)}">查看</button>
            <button class="icon-button" type="button" data-record-delete="${escapeHtml(record.id)}">删除</button>
          </div>
        </article>
      `;
    }).join("");
  }

  function deleteRecord(id) {
    const record = state.records.find((item) => item.id === id);
    if (!record) return;
    if (!window.confirm(`删除“${record.question || "未填写"}”这条卦例？`)) return;
    state.records = state.records.filter((item) => item.id !== id);
    persistRecords();
    if (state.currentRecord && state.currentRecord.id === id) {
      state.currentRecord = null;
      state.currentChart = null;
      els.navChart.disabled = true;
      if (state.view === "chart") switchView("history");
    }
    renderHistory();
    showToast("卦例已删除。");
  }

  function downloadBackup() {
    const payload = {
      app: "liuyao-chart",
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: {
        coinRule: state.settings.coinRule,
        dayBoundary: state.settings.dayStartsAt23 ? "zi" : "midnight"
      },
      records: state.records
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const date = new Date();
    downloadBlob(blob, `liuyao-backup-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}.json`);
    showToast(`已导出 ${state.records.length} 条卦例。`);
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const source = Array.isArray(parsed) ? parsed : parsed.records;
      if (!Array.isArray(source)) throw new Error("文件格式不正确");

      const existing = new Set(state.records.map((record) => record.id));
      let imported = 0;
      for (const item of source) {
        if (!isValidRecord(item)) continue;
        const record = {
          id: item.id || makeId(),
          createdAt: item.createdAt || new Date().toISOString(),
          dateISO: item.dateISO,
          question: String(item.question || "未填写").slice(0, 200),
          mode: item.mode === "instant" ? "instant" : "single",
          coinRule: item.coinRule === "char3" ? "char3" : "back3",
          dayStartsAt23: Boolean(item.dayStartsAt23),
          values: item.values.slice()
        };
        if (existing.has(record.id)) continue;
        existing.add(record.id);
        state.records.push(record);
        imported += 1;
      }
      state.records.sort((a, b) => new Date(b.dateISO) - new Date(a.dateISO));
      persistRecords();
      renderHistory();
      showToast(imported ? `已导入 ${imported} 条卦例。` : "没有发现可导入的新卦例。");
    } catch (error) {
      showToast("导入失败，请选择本应用导出的 JSON 文件。");
    } finally {
      els.importFileInput.value = "";
    }
  }

  function clearAllRecords() {
    if (state.records.length === 0) {
      showToast("目前没有可清空的卦例。");
      return;
    }
    if (!window.confirm(`确定清空全部 ${state.records.length} 条卦例？此操作无法撤销。`)) return;
    state.records = [];
    state.currentRecord = null;
    state.currentChart = null;
    els.navChart.disabled = true;
    persistRecords();
    renderHistory();
    showToast("全部卦例已清空。");
  }

  function bindEvents() {
    document.addEventListener("click", (event) => {
      const viewButton = event.target.closest("[data-view]");
      if (viewButton && !viewButton.disabled) {
        navigateFromButton(viewButton);
      }
    });

    els.modeSwitch.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (button) selectMode(button.dataset.mode);
    });

    els.castButton.addEventListener("click", handleCastClick);
    els.resetCastButton.addEventListener("click", () => {
      resetCastState(false);
      showToast("已重新开始，本爻记录未保存。");
    });
    els.nowButton.addEventListener("click", () => {
      if (state.locked) return;
      els.dateInput.value = toDateTimeLocal(new Date());
      updateTimezoneHint();
    });
    els.dateInput.addEventListener("change", updateTimezoneHint);
    els.openExampleButton.addEventListener("click", openExample);
    els.copyTopButton.addEventListener("click", copyCurrentChart);
    els.copyButton.addEventListener("click", copyCurrentChart);
    els.exportButton.addEventListener("click", exportCurrentChart);

    els.historySearch.addEventListener("input", renderHistory);
    els.historyList.addEventListener("click", (event) => {
      const openButton = event.target.closest("[data-record-open]");
      const deleteButton = event.target.closest("[data-record-delete]");
      if (openButton) {
        const record = state.records.find((item) => item.id === openButton.dataset.recordOpen);
        if (record) openRecord(record);
      }
      if (deleteButton) deleteRecord(deleteButton.dataset.recordDelete);
    });

    $$('input[name="coinRule"]').forEach((input) => {
      input.addEventListener("change", () => {
        if (!input.checked) return;
        state.settings.coinRule = input.value;
        els.coinRuleLabel.textContent = input.value === "char3" ? "字 3 · 背 2" : "背 3 · 字 2";
        saveSettings();
        showToast("铜钱规则已更新，下次起卦生效。");
      });
    });

    $$('input[name="dayBoundary"]').forEach((input) => {
      input.addEventListener("change", () => {
        if (!input.checked) return;
        state.settings.dayStartsAt23 = input.value === "zi";
        saveSettings();
        showToast("日期规则已更新，下次起卦生效。");
      });
    });

    els.newCastButton.addEventListener("click", () => {
      resetCastState(true);
      switchView("cast");
    });
    els.exportDataButton.addEventListener("click", downloadBackup);
    els.importDataButton.addEventListener("click", () => els.importFileInput.click());
    els.importFileInput.addEventListener("change", () => importBackup(els.importFileInput.files[0]));
    els.clearDataButton.addEventListener("click", clearAllRecords);

    window.addEventListener("online", () => showToast("已恢复联网。"));
    window.addEventListener("offline", () => showToast("当前处于离线状态，排盘仍可使用。"));
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    if (location.protocol !== "http:" && location.protocol !== "https:") return;
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // The app remains usable without offline caching.
    });
  }

  function initialize() {
    loadSettings();
    loadRecords();
    syncSettingsControls();
    els.dateInput.value = toDateTimeLocal(new Date());
    updateTimezoneHint();
    updateTopTime();
    renderCastLines();
    bindEvents();
    registerServiceWorker();
    window.setInterval(updateTopTime, 30000);

    const params = new URLSearchParams(location.search);
    if (params.get("demo") === "1") openExample();
  }

  initialize();
})();
