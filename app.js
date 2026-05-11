const dashboardData = {
  lineName: "Assembly-L1",
  workOrder: "KATYQ000813",
  workOrderQty: 325,
  shiftStart: "07:00:00",
  shiftEnd: "16:00:00",
  standardTaktSeconds: 48,
  actualCycleSeconds: 48,
  breakSchedule: [
    { start: "12:00:00", end: "13:00:00" }
  ],
  rejectStations: [
    { stationId: "ST03", processName: "Short Test & Polarity Test", rejectQty: 5 },
    { stationId: "ST05", processName: "Short Test After Press Welding", rejectQty: 2 },
    { stationId: "ST06", processName: "Internal Resistance Welding Test", rejectQty: 1 },
    { stationId: "ST08", processName: "Heat Sealing Process", rejectQty: 8 },
    { stationId: "ST10", processName: "Air Leak Test", rejectQty: 12 },
    { stationId: "ST11", processName: "Laser Marking", rejectQty: 4 },
    { stationId: "ST12", processName: "Brushing & Oiling", rejectQty: 3 },
    { stationId: "ST13", processName: "Aluminium Foil", rejectQty: 2 },
    { stationId: "ST14", processName: "Packing", rejectQty: 3 }
  ],
  downtimeEvents: [
    { stationId: "ST08", stationName: "Heat Sealing Process", durationMinutes: 12 },
    { stationId: "ST10", stationName: "Air Leak Test", durationMinutes: 7 }
  ],
  runningNoOutputEvents: [
    { durationMinutes: 4 }
  ]
};

function parseTodayTime(timeText, baseDate = new Date()) {
  const [hours, minutes, seconds] = timeText.split(":").map(Number);
  const date = new Date(baseDate);
  date.setHours(hours, minutes, seconds || 0, 0);
  return date;
}

function calculateOverlapMs(rangeStart, rangeEnd, blockStart, blockEnd) {
  const start = Math.max(rangeStart.getTime(), blockStart.getTime());
  const end = Math.min(rangeEnd.getTime(), blockEnd.getTime());
  return Math.max(0, end - start);
}

function getBreakWindows(baseDate) {
  return dashboardData.breakSchedule.map((item) => ({
    startDate: parseTodayTime(item.start, baseDate),
    endDate: parseTodayTime(item.end, baseDate)
  }));
}

function getEffectiveWorkMs(startDate, endDate, breakWindows) {
  if (endDate <= startDate) {
    return 0;
  }

  let totalMs = endDate.getTime() - startDate.getTime();
  breakWindows.forEach((breakItem) => {
    totalMs -= calculateOverlapMs(startDate, endDate, breakItem.startDate, breakItem.endDate);
  });
  return Math.max(0, totalMs);
}

function getLineStatus(now, shiftStart, shiftEnd, breakWindows) {
  if (now < shiftStart) return "BELUM SHIFT";
  if (now >= shiftEnd) return "SHIFT SELESAI";
  if (breakWindows.some((item) => now >= item.startDate && now < item.endDate)) return "BREAK";
  return "RUNNING";
}

function sumRejects(stations) {
  return stations.reduce((sum, item) => sum + item.rejectQty, 0);
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}

function formatPercent(value) {
  return `${value.toFixed(1)}%`;
}

function formatClock(date) {
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function formatHourMinute(ms) {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}j ${String(minutes).padStart(2, "0")}m`;
}

function formatCompactHourMinute(ms) {
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}'${String(minutes).padStart(2, "0")}`;
}

function clampPercent(value) {
  return Math.max(0, Math.min(value, 100));
}

function calculateMetrics(now = new Date()) {
  const shiftStart = parseTodayTime(dashboardData.shiftStart, now);
  const shiftEnd = parseTodayTime(dashboardData.shiftEnd, now);
  const breakWindows = getBreakWindows(now);
  const status = getLineStatus(now, shiftStart, shiftEnd, breakWindows);
  const activeEnd = now < shiftStart ? shiftStart : now > shiftEnd ? shiftEnd : now;
  const effectiveWorkMs = getEffectiveWorkMs(shiftStart, activeEnd, breakWindows);
  const actualOutput = Math.floor(effectiveWorkMs / (dashboardData.actualCycleSeconds * 1000));
  const idealOutput = Math.floor(effectiveWorkMs / (dashboardData.standardTaktSeconds * 1000));
  const totalReject = sumRejects(dashboardData.rejectStations);
  const goodOutput = Math.max(0, actualOutput - totalReject);
  const defectRate = actualOutput === 0 ? 0 : (totalReject / actualOutput) * 100;
  const yieldRate = actualOutput === 0 ? 0 : (goodOutput / actualOutput) * 100;
  const achievement = idealOutput === 0 ? 0 : (actualOutput / idealOutput) * 100;
  const outputGap = actualOutput - idealOutput;
  const totalPlannedMs = getEffectiveWorkMs(shiftStart, shiftEnd, breakWindows);
  const standardCapacity = Math.floor(totalPlannedMs / (dashboardData.standardTaktSeconds * 1000));
  const lineEfficiency = standardCapacity === 0 ? 0 : (goodOutput / standardCapacity) * 100;
  const expectedWorkMs = actualOutput * dashboardData.standardTaktSeconds * 1000;
  const breakdownLossMinutes = dashboardData.downtimeEvents.reduce((sum, item) => sum + item.durationMinutes, 0);
  const runningNoOutputMinutes = dashboardData.runningNoOutputEvents.reduce((sum, item) => sum + item.durationMinutes, 0);
  const topRejectStation = [...dashboardData.rejectStations].sort((a, b) => b.rejectQty - a.rejectQty)[0];

  return {
    now,
    status,
    effectiveWorkMs,
    actualOutput,
    idealOutput,
    totalReject,
    goodOutput,
    defectRate,
    yieldRate,
    achievement,
    outputGap,
    lineEfficiency,
    expectedWorkMs,
    breakdownLossMinutes,
    runningNoOutputMinutes,
    topRejectStation,
    standardCapacity
  };
}

function setRingProgress(elementId, percent) {
  const el = document.getElementById(elementId);
  el.style.setProperty("--progress", clampPercent(percent));
}

function renderDashboard() {
  const metrics = calculateMetrics(new Date());

  document.getElementById("currentClock").textContent = formatClock(metrics.now);
  document.getElementById("lineStatusText").textContent = metrics.status;
  document.getElementById("lineIdentity").textContent = dashboardData.lineName;
  document.getElementById("lineNameText").textContent = dashboardData.lineName;
  document.getElementById("workOrderText").textContent = dashboardData.workOrder;
  document.getElementById("woQtyText").textContent = `${formatNumber(dashboardData.workOrderQty)} pcs`;
  document.getElementById("effectiveWorkTime").textContent = formatHourMinute(metrics.effectiveWorkMs);

  document.getElementById("achievementNow").textContent = formatPercent(metrics.achievement);
  document.getElementById("actualOutputNow").textContent = formatNumber(metrics.actualOutput);
  document.getElementById("idealOutputNow").textContent = formatNumber(metrics.idealOutput);
  document.getElementById("outputGapNow").textContent = `${metrics.outputGap >= 0 ? "+" : ""}${formatNumber(metrics.outputGap)}`;

  document.getElementById("yieldRateNow").textContent = formatPercent(metrics.yieldRate);
  document.getElementById("grossOutputNow").textContent = formatNumber(metrics.actualOutput);
  document.getElementById("goodOutputNow").textContent = formatNumber(metrics.goodOutput);

  document.getElementById("lineEfficiencyNow").textContent = formatPercent(metrics.lineEfficiency);
  document.getElementById("actualWorkText").textContent = formatCompactHourMinute(metrics.effectiveWorkMs);
  document.getElementById("expectedWorkText").textContent = formatCompactHourMinute(metrics.expectedWorkMs);

  document.getElementById("rejectTotalText").textContent = `${formatNumber(metrics.totalReject)} pcs`;
  document.getElementById("topRejectText").textContent = `${metrics.topRejectStation.stationId} - ${metrics.topRejectStation.rejectQty} pcs`;
  document.getElementById("defectRateNow").textContent = formatPercent(metrics.defectRate);
  document.getElementById("breakdownTimeNow").textContent = `${formatNumber(metrics.breakdownLossMinutes)} min`;
  document.getElementById("runningNoOutputNow").textContent = `${formatNumber(metrics.runningNoOutputMinutes)} min`;

  setRingProgress("achievementGauge", metrics.achievement);
  setRingProgress("yieldRing", metrics.yieldRate);
  setRingProgress("productivityRing", metrics.lineEfficiency);
}

renderDashboard();
setInterval(renderDashboard, 1000);
