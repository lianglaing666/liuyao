(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.LiuyaoCalendar = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const ELEMENT_BY_BRANCH = {
    子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火",
    午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水"
  };

  const TERM_DEFS = [
    ["小寒", 285, 1, 5], ["大寒", 300, 1, 20],
    ["立春", 315, 2, 4], ["雨水", 330, 2, 19],
    ["惊蛰", 345, 3, 5], ["春分", 0, 3, 20],
    ["清明", 15, 4, 4], ["谷雨", 30, 4, 20],
    ["立夏", 45, 5, 5], ["小满", 60, 5, 21],
    ["芒种", 75, 6, 5], ["夏至", 90, 6, 21],
    ["小暑", 105, 7, 7], ["大暑", 120, 7, 22],
    ["立秋", 135, 8, 7], ["处暑", 150, 8, 23],
    ["白露", 165, 9, 7], ["秋分", 180, 9, 23],
    ["寒露", 195, 10, 8], ["霜降", 210, 10, 23],
    ["立冬", 225, 11, 7], ["小雪", 240, 11, 22],
    ["大雪", 255, 12, 7], ["冬至", 270, 12, 22]
  ].map(([name, longitude, month, day]) => ({ name, longitude, month, day }));

  const termCache = new Map();
  const DAY_MS = 86400000;
  const DEG = Math.PI / 180;

  const mod = (n, m) => ((n % m) + m) % m;
  const pad = (n) => String(n).padStart(2, "0");

  function normalizeDegrees(value) {
    return mod(value, 360);
  }

  function signedAngleDifference(value, target) {
    return mod(value - target + 180, 360) - 180;
  }

  function julianDate(timestamp) {
    return timestamp / DAY_MS + 2440587.5;
  }

  function apparentSolarLongitude(timestamp) {
    const jd = julianDate(timestamp);
    const t = (jd - 2451545) / 36525;
    const meanLongitude = normalizeDegrees(
      280.46646 + 36000.76983 * t + 0.0003032 * t * t
    );
    const meanAnomaly = normalizeDegrees(
      357.52911 + 35999.05029 * t - 0.0001537 * t * t
    ) * DEG;
    const equation =
      (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(meanAnomaly) +
      (0.019993 - 0.000101 * t) * Math.sin(2 * meanAnomaly) +
      0.000289 * Math.sin(3 * meanAnomaly);
    const omega = (125.04 - 1934.136 * t) * DEG;
    return normalizeDegrees(
      meanLongitude + equation - 0.00569 - 0.00478 * Math.sin(omega)
    );
  }

  function getSolarTermTime(year, termIndex) {
    const key = `${year}:${termIndex}`;
    if (termCache.has(key)) return new Date(termCache.get(key).getTime());

    const term = TERM_DEFS[termIndex];
    if (!term) throw new RangeError(`Unknown solar term index: ${termIndex}`);

    const center = Date.UTC(year, term.month - 1, term.day, 12, 0, 0);
    let low = center - 5 * DAY_MS;
    let high = center + 5 * DAY_MS;

    for (let i = 0; i < 64; i += 1) {
      const middle = (low + high) / 2;
      const diff = signedAngleDifference(
        apparentSolarLongitude(middle),
        term.longitude
      );
      if (diff < 0) low = middle;
      else high = middle;
    }

    const result = new Date((low + high) / 2);
    termCache.set(key, result);
    return new Date(result.getTime());
  }

  function getJieEvents(year) {
    const events = [];
    for (let y = year - 1; y <= year + 1; y += 1) {
      for (let index = 0; index < 24; index += 2) {
        events.push({
          year: y,
          index,
          name: TERM_DEFS[index].name,
          time: getSolarTermTime(y, index)
        });
      }
    }
    return events.sort((a, b) => a.time - b.time);
  }

  function getYearPillar(date) {
    const civilYear = date.getFullYear();
    const lichun = getSolarTermTime(civilYear, 2);
    const ganzhiYear = date.getTime() < lichun.getTime() ? civilYear - 1 : civilYear;
    const cycleIndex = mod(ganzhiYear - 4, 60);
    return {
      cycleIndex,
      stemIndex: cycleIndex % 10,
      branchIndex: cycleIndex % 12,
      text: STEMS[cycleIndex % 10] + BRANCHES[cycleIndex % 12],
      ganzhiYear
    };
  }

  function getMonthPillar(date, yearPillar) {
    const events = getJieEvents(date.getFullYear());
    const timestamp = date.getTime();
    let current = null;
    let next = null;

    for (const event of events) {
      if (event.time.getTime() <= timestamp) current = event;
      if (event.time.getTime() > timestamp) {
        next = event;
        break;
      }
    }

    if (!current) throw new Error("Unable to determine the current solar-term month.");

    const branchByJieIndex = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0];
    const branchIndex = branchByJieIndex[current.index / 2];
    const offsetFromYin = mod(branchIndex - 2, 12);
    const yinMonthStem = (yearPillar.stemIndex % 5) * 2 + 2;
    const stemIndex = mod(yinMonthStem + offsetFromYin, 10);

    return {
      stemIndex,
      branchIndex,
      text: STEMS[stemIndex] + BRANCHES[branchIndex],
      jieName: current.name,
      jieTime: current.time,
      nextJieName: next ? next.name : "",
      nextJieTime: next ? next.time : null
    };
  }

  function getDayPillar(date, dayStartsAt23) {
    let year = date.getFullYear();
    let month = date.getMonth();
    let day = date.getDate();

    if (dayStartsAt23 && date.getHours() >= 23) {
      const next = new Date(year, month, day + 1, 12, 0, 0);
      year = next.getFullYear();
      month = next.getMonth();
      day = next.getDate();
    }

    const utcDayNumber = Math.floor(Date.UTC(year, month, day) / DAY_MS);
    const cycleIndex = mod(utcDayNumber + 25567 + 10, 60);
    return {
      cycleIndex,
      stemIndex: cycleIndex % 10,
      branchIndex: cycleIndex % 12,
      text: STEMS[cycleIndex % 10] + BRANCHES[cycleIndex % 12]
    };
  }

  function getHourPillar(date, dayPillar) {
    const branchIndex = Math.floor(mod(date.getHours() + 1, 24) / 2);
    const stemIndex = mod((dayPillar.stemIndex % 5) * 2 + branchIndex, 10);
    return {
      stemIndex,
      branchIndex,
      text: STEMS[stemIndex] + BRANCHES[branchIndex]
    };
  }

  function getEmptyBranches(dayCycleIndex) {
    const xunStart = Math.floor(dayCycleIndex / 10) * 10;
    return [
      BRANCHES[(xunStart + 10) % 12],
      BRANCHES[(xunStart + 11) % 12]
    ];
  }

  function chineseDay(day) {
    const digits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    if (day <= 10) return `初${digits[day]}`;
    if (day < 20) return `十${digits[day - 10]}`;
    if (day === 20) return "二十";
    if (day < 30) return `廿${digits[day - 20]}`;
    return "三十";
  }

  function getLunarInfo(date) {
    try {
      const parts = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
        year: "numeric",
        month: "long",
        day: "numeric"
      }).formatToParts(date);
      const value = (type) => (parts.find((part) => part.type === type) || {}).value || "";
      const yearName = value("yearName");
      const month = value("month");
      const dayNumber = Number(value("day"));
      return {
        yearName,
        month,
        day: dayNumber,
        text: `${yearName ? `${yearName}年 ` : ""}${month}${chineseDay(dayNumber)}`
      };
    } catch (error) {
      return { yearName: "", month: "", day: 0, text: "农历日期不可用" };
    }
  }

  function formatDateTime(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatTermTime(date) {
    if (!date) return "";
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function getTimeZoneLabel(date) {
    try {
      const name = Intl.DateTimeFormat().resolvedOptions().timeZone || "本机时间";
      const offset = -date.getTimezoneOffset();
      const sign = offset >= 0 ? "+" : "-";
      return `${name}（UTC${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}）`;
    } catch (error) {
      return "本机时间";
    }
  }

  function getCalendarInfo(date, options) {
    const opts = Object.assign({ dayStartsAt23: false }, options || {});
    const yearPillar = getYearPillar(date);
    const monthPillar = getMonthPillar(date, yearPillar);
    const dayPillar = getDayPillar(date, opts.dayStartsAt23);
    const hourPillar = getHourPillar(date, dayPillar);
    const lunar = getLunarInfo(date);
    const dayBranch = BRANCHES[dayPillar.branchIndex];
    const monthBranch = BRANCHES[monthPillar.branchIndex];

    return {
      date,
      dateText: formatDateTime(date),
      timezone: getTimeZoneLabel(date),
      lunar,
      pillars: {
        year: yearPillar.text,
        month: monthPillar.text,
        day: dayPillar.text,
        hour: hourPillar.text
      },
      yearPillar,
      monthPillar,
      dayPillar,
      hourPillar,
      monthBranch,
      monthElement: ELEMENT_BY_BRANCH[monthBranch],
      dayBranch,
      dayElement: ELEMENT_BY_BRANCH[dayBranch],
      dayClash: BRANCHES[(dayPillar.branchIndex + 6) % 12],
      monthClash: BRANCHES[(monthPillar.branchIndex + 6) % 12],
      emptyBranches: getEmptyBranches(dayPillar.cycleIndex),
      jieName: monthPillar.jieName,
      jieTimeText: formatTermTime(monthPillar.jieTime),
      nextJieName: monthPillar.nextJieName,
      nextJieTimeText: formatTermTime(monthPillar.nextJieTime),
      dayStartsAt23: opts.dayStartsAt23
    };
  }

  return {
    STEMS,
    BRANCHES,
    ELEMENT_BY_BRANCH,
    TERM_DEFS,
    apparentSolarLongitude,
    getSolarTermTime,
    getCalendarInfo,
    getDayPillar,
    formatDateTime
  };
});
