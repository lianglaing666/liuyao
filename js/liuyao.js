(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.LiuyaoEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const ELEMENT_BY_BRANCH = {
    子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火",
    午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水"
  };
  const GENERATES = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const CONTROLS = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };
  const GODS = ["青龙", "朱雀", "勾陈", "螣蛇", "白虎", "玄武"];

  const TRIGRAMS = {
    "111": {
      key: "qian", name: "乾", symbol: "☰", element: "金",
      inner: ["甲子", "甲寅", "甲辰"], outer: ["壬午", "壬申", "壬戌"]
    },
    "110": {
      key: "dui", name: "兑", symbol: "☱", element: "金",
      inner: ["丁巳", "丁卯", "丁丑"], outer: ["丁亥", "丁酉", "丁未"]
    },
    "101": {
      key: "li", name: "离", symbol: "☲", element: "火",
      inner: ["己卯", "己丑", "己亥"], outer: ["己酉", "己未", "己巳"]
    },
    "100": {
      key: "zhen", name: "震", symbol: "☳", element: "木",
      inner: ["庚子", "庚寅", "庚辰"], outer: ["庚午", "庚申", "庚戌"]
    },
    "011": {
      key: "xun", name: "巽", symbol: "☴", element: "木",
      inner: ["辛丑", "辛亥", "辛酉"], outer: ["辛未", "辛巳", "辛卯"]
    },
    "010": {
      key: "kan", name: "坎", symbol: "☵", element: "水",
      inner: ["戊寅", "戊辰", "戊午"], outer: ["戊申", "戊戌", "戊子"]
    },
    "001": {
      key: "gen", name: "艮", symbol: "☶", element: "土",
      inner: ["丙辰", "丙午", "丙申"], outer: ["丙戌", "丙子", "丙寅"]
    },
    "000": {
      key: "kun", name: "坤", symbol: "☷", element: "土",
      inner: ["乙未", "乙巳", "乙卯"], outer: ["癸丑", "癸亥", "癸酉"]
    }
  };

  const HEXAGRAM_NAMES = {
    乾: {
      乾: "乾为天", 兑: "天泽履", 离: "天火同人", 震: "天雷无妄",
      巽: "天风姤", 坎: "天水讼", 艮: "天山遁", 坤: "天地否"
    },
    兑: {
      乾: "泽天夬", 兑: "兑为泽", 离: "泽火革", 震: "泽雷随",
      巽: "泽风大过", 坎: "泽水困", 艮: "泽山咸", 坤: "泽地萃"
    },
    离: {
      乾: "火天大有", 兑: "火泽睽", 离: "离为火", 震: "火雷噬嗑",
      巽: "火风鼎", 坎: "火水未济", 艮: "火山旅", 坤: "火地晋"
    },
    震: {
      乾: "雷天大壮", 兑: "雷泽归妹", 离: "雷火丰", 震: "震为雷",
      巽: "雷风恒", 坎: "雷水解", 艮: "雷山小过", 坤: "雷地豫"
    },
    巽: {
      乾: "风天小畜", 兑: "风泽中孚", 离: "风火家人", 震: "风雷益",
      巽: "巽为风", 坎: "风水涣", 艮: "风山渐", 坤: "风地观"
    },
    坎: {
      乾: "水天需", 兑: "水泽节", 离: "水火既济", 震: "水雷屯",
      巽: "水风井", 坎: "坎为水", 艮: "水山蹇", 坤: "水地比"
    },
    艮: {
      乾: "山天大畜", 兑: "山泽损", 离: "山火贲", 震: "山雷颐",
      巽: "山风蛊", 坎: "山水蒙", 艮: "艮为山", 坤: "山地剥"
    },
    坤: {
      乾: "地天泰", 兑: "地泽临", 离: "地火明夷", 震: "地雷复",
      巽: "地风升", 坎: "地水师", 艮: "地山谦", 坤: "坤为地"
    }
  };

  const PALACE_ORDER = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
  const palaceMap = buildPalaceMap();

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function boolsToKey(bits) {
    return bits.map((bit) => (bit ? "1" : "0")).join("");
  }

  function getTrigramFromBits(bits) {
    return TRIGRAMS[boolsToKey(bits)];
  }

  function trigramBits(name) {
    return Object.keys(TRIGRAMS).find((key) => TRIGRAMS[key].name === name).split("").map(Number);
  }

  function toggle(bits, index) {
    const result = bits.slice();
    result[index] = result[index] ? 0 : 1;
    return result;
  }

  function getHexagramFromBits(bits) {
    const lower = getTrigramFromBits(bits.slice(0, 3));
    const upper = getTrigramFromBits(bits.slice(3, 6));
    return {
      bits: bits.slice(),
      key: boolsToKey(bits),
      lower,
      upper,
      name: HEXAGRAM_NAMES[upper.name][lower.name],
      symbol: `${upper.symbol}\n${lower.symbol}`
    };
  }

  function buildPalaceMap() {
    const map = new Map();
    for (const palaceName of PALACE_ORDER) {
      const base = trigramBits(palaceName);
      let bits = base.concat(base);
      const palaceElement = TRIGRAMS[base.join("")].element;

      const add = (stateBits, world, response, stage) => {
        const hexagram = getHexagramFromBits(stateBits);
        map.set(hexagram.key, {
          palaceName,
          palaceElement,
          world,
          response,
          stage,
          pureBits: base.concat(base)
        });
      };

      add(bits, 6, 3, "本宫");
      for (let i = 0; i < 5; i += 1) {
        bits = toggle(bits, i);
        const world = i + 1;
        add(bits, world, mod(world + 2, 6) + 1, `${["一", "二", "三", "四", "五"][i]}世`);
      }
      bits = toggle(bits, 3);
      add(bits, 4, 1, "游魂");
      for (let i = 0; i < 3; i += 1) bits = toggle(bits, i);
      add(bits, 3, 6, "归魂");
    }
    return map;
  }

  function getHexagramInfo(bits) {
    const hexagram = getHexagramFromBits(bits);
    const palace = palaceMap.get(hexagram.key);
    return Object.assign({}, hexagram, palace);
  }

  function splitGanzhi(ganzhi) {
    return { stem: ganzhi[0], branch: ganzhi[1] };
  }

  function getLineGanzhi(bits, position) {
    const lower = getTrigramFromBits(bits.slice(0, 3));
    const upper = getTrigramFromBits(bits.slice(3, 6));
    const source = position <= 3 ? lower.inner[position - 1] : upper.outer[position - 4];
    const split = splitGanzhi(source);
    return {
      stem: split.stem,
      branch: split.branch,
      text: source,
      element: ELEMENT_BY_BRANCH[split.branch]
    };
  }

  function getRelation(palaceElement, lineElement) {
    if (palaceElement === lineElement) return "兄弟";
    if (GENERATES[lineElement] === palaceElement) return "父母";
    if (GENERATES[palaceElement] === lineElement) return "子孙";
    if (CONTROLS[palaceElement] === lineElement) return "妻财";
    if (CONTROLS[lineElement] === palaceElement) return "官鬼";
    return "未知";
  }

  function getSixGods(dayStemIndex) {
    const startByStem = [0, 0, 1, 1, 2, 3, 4, 4, 5, 5];
    const start = startByStem[dayStemIndex];
    return Array.from({ length: 6 }, (_, index) => GODS[(start + index) % 6]);
  }

  function nuclearBits(bits) {
    return [bits[1], bits[2], bits[3], bits[2], bits[3], bits[4]];
  }

  function createEmptyHiddenList() {
    return Array.from({ length: 6 }, () => []);
  }

  function addHiddenLines(lines, originalHex, calendar) {
    const hidden = createEmptyHiddenList();
    const visible = new Set(lines.map((line) => line.relation));
    const allRelations = ["父母", "兄弟", "子孙", "妻财", "官鬼"];
    const pureBits = originalHex.pureBits;
    const pureHex = getHexagramInfo(pureBits);

    for (const relation of allRelations) {
      if (visible.has(relation)) continue;
      for (let position = 1; position <= 6; position += 1) {
        const lineGanzhi = getLineGanzhi(pureBits, position);
        if (getRelation(pureHex.palaceElement, lineGanzhi.element) !== relation) continue;
        const statuses = [];
        if (calendar.emptyBranches.includes(lineGanzhi.branch)) statuses.push("空");
        hidden[position - 1].push({
          relation,
          ganzhi: lineGanzhi.text,
          stem: lineGanzhi.stem,
          branch: lineGanzhi.branch,
          element: lineGanzhi.element,
          statuses
        });
        break;
      }
    }

    lines.forEach((line, index) => {
      line.hidden = hidden[index];
    });
  }

  function buildLineStatus(line, calendar) {
    const statuses = [];
    if (line.moving) statuses.push("动");
    if (calendar.emptyBranches.includes(line.branch)) statuses.push("空");

    if (line.branch === calendar.monthBranch) {
      statuses.push("临月");
    } else if (line.branch === calendar.monthClash) {
      statuses.push("月破");
    }

    if (line.branch === calendar.dayBranch) {
      statuses.push("临日");
    } else if (line.branch === calendar.dayClash) {
      statuses.push("日冲");
    }
    return statuses;
  }

  function valueToBits(value) {
    return value === 7 || value === 9 ? 1 : 0;
  }

  function buildChart(values, date, options) {
    if (!Array.isArray(values) || values.length !== 6) {
      throw new Error("六爻必须正好包含六个爻值。");
    }
    if (values.some((value) => ![6, 7, 8, 9].includes(value))) {
      throw new Error("爻值只能是 6、7、8、9。");
    }

    const opts = Object.assign({
      coinRule: "back3",
      dayStartsAt23: false,
      mode: "single",
      calendar: null
    }, options || {});

    const calendar = opts.calendar || root.LiuyaoCalendar.getCalendarInfo(date, {
      dayStartsAt23: opts.dayStartsAt23
    });
    const originalBits = values.map(valueToBits);
    const movingPositions = values
      .map((value, index) => (value === 6 || value === 9 ? index + 1 : null))
      .filter(Boolean);
    const changedBits = originalBits.map((bit, index) => (
      movingPositions.includes(index + 1) ? (bit ? 0 : 1) : bit
    ));

    const original = getHexagramInfo(originalBits);
    const changed = getHexagramInfo(changedBits);
    const nuclear = getHexagramInfo(nuclearBits(originalBits));
    const gods = getSixGods(calendar.dayPillar.stemIndex);

    const lines = Array.from({ length: 6 }, (_, index) => {
      const position = index + 1;
      const lineGanzhi = getLineGanzhi(originalBits, position);
      const changedGanzhi = getLineGanzhi(changedBits, position);
      const line = {
        position,
        positionName: ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"][index],
        value: values[index],
        yang: Boolean(originalBits[index]),
        moving: values[index] === 6 || values[index] === 9,
        oldYin: values[index] === 6,
        oldYang: values[index] === 9,
        god: gods[index],
        relation: getRelation(original.palaceElement, lineGanzhi.element),
        stem: lineGanzhi.stem,
        branch: lineGanzhi.branch,
        ganzhi: lineGanzhi.text,
        element: lineGanzhi.element,
        changedGanzhi: changedGanzhi.text,
        changedBranch: changedGanzhi.branch,
        changedElement: changedGanzhi.element,
        changedRelation: getRelation(original.palaceElement, changedGanzhi.element),
        world: position === original.world,
        response: position === original.response,
        hidden: []
      };
      line.statuses = buildLineStatus(line, calendar);
      return line;
    });

    addHiddenLines(lines, original, calendar);

    return {
      values: values.slice(),
      originalBits,
      changedBits,
      movingPositions,
      original,
      changed,
      nuclear,
      calendar,
      lines,
      relationSet: Array.from(new Set(lines.map((line) => line.relation))),
      options: opts
    };
  }

  function formatValue(value) {
    return {
      6: "老阴 ×",
      7: "少阳 —",
      8: "少阴 --",
      9: "老阳 ○"
    }[value];
  }

  function formatLineForAI(line) {
    const yinYang = line.yang ? "阳" : "阴";
    const moving = line.moving ? "动" : "静";
    const status = line.statuses.length ? line.statuses.join("、") : "无";
    const role = line.world ? "世" : line.response ? "应" : "—";
    const changed = line.moving ? ` → 变 ${line.changedGanzhi} ${line.changedRelation}` : "";
    const hidden = line.hidden.length
      ? `；伏神：${line.hidden.map((item) => `${item.relation}${item.ganzhi}`).join("、")}`
      : "";
    return `${line.positionName}：${formatValue(line.value)}，${yinYang}，${line.god}，${line.relation}${line.ganzhi}（${line.element}），${role}，${moving}，状态 ${status}${changed}${hidden}`;
  }

  function formatChartForAI(chart, record) {
    const rows = chart.lines
      .slice()
      .reverse()
      .map(formatLineForAI)
      .join("\n");
    const valueText = chart.values.join(" ");
    const movingText = chart.movingPositions.length
      ? chart.movingPositions.map((position) => `${["初", "二", "三", "四", "五", "上"][position - 1]}爻`).join("、")
      : "无";
    const coinRule = chart.options.coinRule === "char3"
      ? "字 3、背 2"
      : "背 3、字 2";
    const modeText = chart.options.mode === "instant" ? "一键六爻" : "逐爻起卦";

    return [
      "【六爻排盘】",
      `占问：${record.question || "未填写"}`,
      `起卦时间：${chart.calendar.dateText}`,
      `时区：${chart.calendar.timezone}`,
      `农历：${chart.calendar.lunar.text}`,
      `四柱：${chart.calendar.pillars.year}年 ${chart.calendar.pillars.month}月 ${chart.calendar.pillars.day}日 ${chart.calendar.pillars.hour}时`,
      `月建：${chart.calendar.monthBranch}　日辰：${chart.calendar.dayBranch}`,
      `旬空：${chart.calendar.emptyBranches.join("")}`,
      `节气：${chart.calendar.jieName}（${chart.calendar.jieTimeText}）`,
      `起卦方式：${modeText}，三枚铜钱（${coinRule}）`,
      `原始爻值（初爻到上爻）：${valueText}`,
      `动爻：${movingText}`,
      `本卦：${chart.original.name}（${chart.original.palaceName}宫，${chart.original.palaceElement}）`,
      `互卦：${chart.nuclear.name}`,
      `变卦：${chart.changed.name}`,
      "",
      "本卦明细（上爻到初爻）：",
      rows,
      "",
      "说明：以上仅为排盘结果，不含吉凶判断。"
    ].join("\n");
  }

  function coinToss(coinRule) {
    const backs = Array.from({ length: 3 }, () => {
      if (typeof crypto !== "undefined" && crypto.getRandomValues) {
        const bytes = new Uint8Array(1);
        crypto.getRandomValues(bytes);
        return bytes[0] < 128 ? 1 : 0;
      }
      return Math.random() < 0.5 ? 1 : 0;
    });
    const backCount = backs.reduce((sum, item) => sum + item, 0);
    const value = coinRule === "char3"
      ? 9 - backCount
      : 6 + backCount;
    return {
      faces: backs.map((back) => (back ? "背" : "字")),
      backs: backCount,
      value
    };
  }

  return {
    STEMS,
    BRANCHES,
    ELEMENT_BY_BRANCH,
    TRIGRAMS,
    palaceMap,
    getTrigramFromBits,
    getHexagramFromBits,
    getHexagramInfo,
    getLineGanzhi,
    getRelation,
    getSixGods,
    buildChart,
    formatValue,
    formatChartForAI,
    coinToss
  };
});
