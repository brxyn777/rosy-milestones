// Buns reminders. A chat adds to data.json: {"at": now, "items": [{"id", "text", "due": "" | "2026-12-29" | "2026-12-29T15:00" (local time), "priority": "high" | "normal" | "low"}]}. text: 45 characters at most. Ticks are kept on the iPhone.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" };
const DAY = 86400000, HOUR = 3600000, REST = 60000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const P = (light, dark) => ({ light, dark });
const PINK = P("#FFDFEA", "#3B3475"), CREAM = P("#FFF8F1", "#242049"), INK = P("#34306B", "#FFF1F6"), GRAY = P("#34306BC7", "#FFF1F6B8"), MUTED = P("#34306BA6", "#FFF1F694");
const ROSE = P("#C2216B", "#FF9CC4"), LATE = P("#B0380B", "#FFB08A"), FUR = P("#FF9DBC", "#FFC2CF"), EAR = P("#FF76A3", "#FF8FB0"), BOW = "#A67CE8", FACE = "#34306B";
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });

// Buns, w wide, seen down to her chin. Eyes open while something is left, closed and happy when all is done.
const buns = (w, happy) => {
  const u = w / 100, at = (x, y, node) => HStack({ offset: { x: x * u, y: y * u } }, node), oval = (x, y, a, b, fill, rotation = 0) => at(x, y, Ellipse({ fill, width: a * u, height: b * u, rotation }));
  const path = (x, y, a, b, d, paint) => at(x, y, Path({ d, width: a * u, height: b * u, ...paint })), pen = { stroke: FACE, lineWidth: Math.max(1.5, 2.4 * u), lineCap: "round" };
  const eye = x => happy ? path(x - 1, 58, 10, 6, [["M", 0, 1], ["Q", 0.5, -0.7, 1, 1]], pen) : oval(x, 55, 8, 10, FACE);
  const wing = (x, d) => path(x, 27, 13, 17, d, { fill: BOW });
  return ZStack({ align: "topLeading", width: w, height: 88 * u, frameAlign: "topLeading", label: happy ? "Buns, happy" : "Buns" },
    oval(17, 0, 23, 54, FUR, -14), oval(23, 9, 11, 36, EAR, -14),
    path(56, 4, 42, 40, [["M", 0, 0.95], ["C", 0, 0.3, 0.3, -0.05, 0.62, 0], ["C", 0.95, 0.06, 1.08, 0.6, 0.92, 0.98], ["C", 0.8, 0.8, 0.62, 0.66, 0.5, 1], ["Z"]], { fill: FUR }),
    oval(10, 32, 80, 64, FUR),
    wing(17, [["M", 1, 0.5], ["C", 0.6, 0, 0.1, -0.05, 0, 0.12], ["L", 0, 0.88], ["C", 0.1, 1.05, 0.6, 1, 1, 0.5], ["Z"]]), wing(33, [["M", 0, 0.5], ["C", 0.4, 0, 0.9, -0.05, 1, 0.12], ["L", 1, 0.88], ["C", 0.9, 1.05, 0.4, 1, 0, 0.5], ["Z"]]), oval(27.5, 31, 9, 9, "#8A5FD0"),
    eye(33), eye(60), oval(20, 67, 12, 7, EAR), oval(69, 67, 12, 7, EAR), oval(47.5, 64, 6, 4, "#D8437E"),
    path(44, 69, 13, 6, [["M", 0, 0], ["Q", 0.5, 1.3, 1, 0]], pen));
};

const str = v => (typeof v === "string" ? v.trim() : "");
const hasTime = due => due.length > 10, dueAt = due => new Date(hasTime(due) ? due : due + "T00:00").getTime();
const isLate = (x, now, zone) => !!x.due && (hasTime(x.due) ? dueAt(x.due) < now : dayOf(x.due, zone) < dayOf(now, zone));
// What shows: all that is open, and what was ticked today, so that a tick can be taken back.
const look = ctx => {
  const { items, done } = ctx.state, today = dayOf(ctx.now, ctx.timeZone), rank = x => !x.due ? 2 : today - dayOf(x.due, ctx.timeZone) > 14 ? 3 : 1,
    sunk = x => done[x.id] && ctx.now - done[x.id] >= REST ? 1 : 0;   // long overdue goes last. A ticked row keeps its place for a minute, then sinks
  const rows = items.filter(x => !done[x.id] || dayOf(done[x.id], ctx.timeZone) === today).sort((a, b) => sunk(a) - sunk(b) || a.pri - b.pri || rank(a) - rank(b) || a.due.localeCompare(b.due));
  const open = rows.filter(x => !done[x.id]), last = rows.filter(x => done[x.id]).sort((a, b) => done[b.id] - done[a.id])[0];
  return { rows, open, last, today, title: open.length ? count(open.length, "reminder") : rows.length ? "All done" : "All clear" };
};
const when = (x, ctx, short) => {
  if (!x.due) return "";
  const day = dayOf(x.due, ctx.timeZone), n = day - dayOf(ctx.now, ctx.timeZone), late = !ctx.state.done[x.id] && isLate(x, ctx.now, ctx.timeZone);
  const time = hasTime(x.due) ? formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: ctx.units?.hours !== 24, timeZone: ctx.timeZone }).format(dueAt(x.due)) : "";
  const word = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n > 1 && n < 7 ? sayDay(day, ctx.locale, { weekday: "short" }) : sayDay(day, ctx.locale, { month: "short", day: "numeric" });
  if (short) return late ? "Late" : n === 0 && time ? time : word;
  return late ? "Late, " + (n === 0 ? time : word) : word + (time ? ", " + time : "");
};

const LEVEL = { high: 1, normal: 2, low: 3 }, WORD = { 1: "High", 3: "Low" };
const meta = (x, ctx) => [WORD[x.pri], when(x, ctx)].filter(Boolean).join(" · ");   // "High · Today, 3:00 PM"

widget = {
  layout: 2,
  initialState: { items: [], done: {}, at: 0 },   // done: id -> the time of the tick
  refreshMinutes: 60,
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state, seen = new Set();
    s.at = d && Date.parse(d.at) || 0;
    s.items = (d && Array.isArray(d.items) ? d.items : []).filter(x => x && str(x.text)).map(x => ({ id: str(x.id) || str(x.text), text: str(x.text).slice(0, 120), pri: LEVEL[str(x.priority).toLowerCase()] || 2, due: /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(str(x.due)) && !isNaN(dueAt(str(x.due))) ? str(x.due) : "" }))
      .filter(x => !seen.has(x.id) && seen.add(x.id)).slice(0, 30);
    for (const id in s.done) if (!seen.has(id) && ctx.now - s.done[id] > 8 * DAY) delete s.done[id];
  },
  actions: {
    toggle(ctx, a) { const d = ctx.state.done; if (d[a.id]) delete d[a.id]; else d[a.id] = ctx.now; },
    undo(ctx) { const { last } = look(ctx); if (last) delete ctx.state.done[last.id]; },
  },
  leftOut: { medium: ["undo"], large: ["undo"], extraLarge: ["undo"] },   // there a second tap on the row takes it back
  timeline(ctx) {
    const times = ctx.state.items.filter(x => hasTime(x.due) && !ctx.state.done[x.id]).flatMap(x => { const at = dueAt(x.due); return [at - HOUR, at + 1000, at + HOUR]; }).filter(at => at > ctx.now && at < ctx.now + 2 * DAY).sort((a, b) => a - b).slice(0, 9);
    times.push(...Object.values(ctx.state.done).map(at => at + REST).filter(at => at > ctx.now).sort((a, b) => a - b).slice(-3));
    return [...times.map(at => ({ at, state: {} })), ...midnights(ctx.now)].sort((a, b) => a.at - b.at);
  },
  relevantNow(ctx) { return ctx.state.items.some(x => hasTime(x.due) && !ctx.state.done[x.id] && Math.abs(ctx.now - dueAt(x.due)) < HOUR); },
  render(ctx) {
    const f = ctx.family, W = ctx.width, H = ctx.height, { rows, open, last, today, title } = look(ctx), happy = !open.length, small = f === "small", xl = f === "extraLarge", wide = f === "extraWide";
    const root = (ground, ...kids) => ZStack({ align: "topLeading", fullBleed: true, padding: 0, containerBackground: { linear: [ground, ground] }, tint: ROSE, color: INK, design: "rounded", lineGap: 3, ...FULL }, kids);
    const due = (x, font, o) => t(meta(x, ctx), font, x.pri === 1 ? "semibold" : "regular", { color: ctx.state.done[x.id] ? MUTED : isLate(x, ctx.now, ctx.timeZone) ? LATE : x.pri === 1 ? ROSE : GRAY, privacy: true, ...o });
    const band = (w, h, bw, x) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", background: PINK }, HStack({ offset: { x, y: h - bw * 0.84 } }, buns(bw, happy)));
    const row = (h, font, lines) => x => { const on = !!ctx.state.done[x.id];
      return Button({ action: "toggle", args: { id: x.id } }, HStack({ spacing: 12, height: h, maxWidth: "infinity" },
        Icon(on ? "check-circle" : "circle", { style: on ? "fill" : "regular", label: on ? "Done" : "Not done", font: 20, color: ROSE }),
        VStack({ align: "leading", spacing: 4, ...LEFT }, t(x.text, font, "semibold", { lineLimit: lines(x), color: on ? MUTED : INK, privacy: true, ...LEFT }), meta(x, ctx) ? due(x, font, LEFT) : null))); };
    const none = VStack({ align: "leading", spacing: 4, ...FULL, frameAlign: "leading" }, t("All clear", 20, "bold"), t("Nothing to remember", 15, "regular", { color: GRAY }));

    if (small) {
      const x = open[0], bw = 74;
      const undo = Button({ action: "undo", hidden: !last }, Icon("arrow-bend-up-left", { label: "Undo", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing" }));
      return root(PINK, HStack({ offset: { x: W - bw - 8, y: H - bw * 0.8 } }, buns(bw, happy)),
        VStack({ align: "leading", spacing: 0, padding: { horizontal: 20, top: 12, bottom: 20 }, ...FULL },
          HStack({ spacing: 0, height: 32, maxWidth: "infinity" }, x && meta(x, ctx) ? t(when(x, ctx, true) || WORD[x.pri] + " priority", 13, "regular", { color: isLate(x, ctx.now, ctx.timeZone) ? LATE : GRAY, minScale: 0.9, privacy: true, ...LEFT }) : t(x ? title : "Reminders", 13, "regular", { color: GRAY, ...LEFT }), undo),
          x ? t(x.text, x.text.length > 32 ? 13 : 15, "semibold", { lineLimit: 3, minScale: 0.8, margin: { top: -4 }, privacy: true, ...LEFT }) : t(title, 20, "bold", LEFT),
          Spacer({ minLength: 0 }),
          x ? Button({ action: "toggle", args: { id: x.id } }, t("Done", 15, "semibold", { color: PINK, background: INK, width: 64, height: 36, clip: "capsule", margin: { leading: -4, bottom: -4 } })) : null));
    }
    const head = (height, words = title) => Header({ height, padding: { bottom: height - 32 } }, t(words, 17, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.8, ...LEFT }));
    if (f === "medium") {
      const pw = 104, two = rows.every(x => x.text.length < 25 || (!meta(x, ctx) && x.text.length < 46)), h = (H - 76) / (two ? 2 : 1);
      return root(CREAM, HStack({ spacing: 0, ...FULL }, band(pw, H, 96, 4),
        VStack({ ...FULL, align: "leading", padding: { leading: 16, trailing: 20, top: 16, bottom: 20 } }, rows.length ? List({ id: "r", spacing: 0 }, head(40), rows.map(row(h, two || rows.some(x => x.text.length > 40) ? 13 : 15, x => two ? (meta(x, ctx) ? 1 : 2) : 4))) : none)));
    }
    const hero = VStack({ align: "leading", spacing: 2 }, t("Buns reminders", 15, "regular", { color: GRAY }), t(open.length ? open.length + " left" : title, 34, "bold", { contentTransition: "numericText", accentable: true }));
    const long = rows.some(x => meta(x, ctx) && x.text.length > 32);
    const list = (room, most) => rows.length ? List({ id: "r", spacing: 0 }, head(40, open.length ? "Next up" : "Done today"), rows.map(row(Math.min(72, Math.floor((room - 40) / Math.max(2, Math.min(long ? Math.floor((room - 40) / 61) : most, rows.length)))), long ? 13 : 15, () => 2))) : none;
    if (wide) return root(CREAM, HStack({ spacing: 0, ...FULL },
      ZStack({ align: "topLeading", width: W / 2, height: H }, band(W / 2, H, 220, W / 2 - 224), VStack({ align: "leading", spacing: 0, padding: 20, ...FULL, frameAlign: "topLeading" }, hero)),
      VStack({ align: "leading", spacing: 12, padding: { horizontal: 20, top: 16, bottom: 20 }, ...FULL }, list(H - 36, 4))));
    // The tall one: the count, the rows, and Buns below them, larger while there are few rows.
    if (xl) {
      const n = rows.length, bw = n < 4 ? 280 : 140, most = 5, room = H - 94 - bw * 0.84 - (n > most ? 28 : 0), h = Math.min(72, Math.floor(room / Math.max(1, Math.min(n, most))));
      return root(PINK, HStack({ offset: { x: W - bw - 12, y: H - bw * 0.84 } }, buns(bw, happy)),
        VStack({ align: "leading", spacing: 12, padding: { horizontal: 20, top: 20, bottom: bw * 0.84 }, ...FULL }, hero, n ? List({ id: "r", spacing: 0 }, rows.map(row(h, 15, () => 2))) : t("Nothing to remember", 15, "regular", { color: GRAY })));
    }
    return root(CREAM, VStack({ spacing: 0, ...FULL },
      ZStack({ align: "topLeading", width: W, height: 100 }, band(W, 100, 108, W - 124), VStack({ align: "leading", spacing: 0, padding: 20, height: 100, frameAlign: "leading" }, hero)),
      VStack({ align: "leading", spacing: 12, padding: { horizontal: 20, top: 12, bottom: 20 }, background: CREAM, ...FULL }, list(H - 132, 4))));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const n = look(ctx).open.length; return VStack({ spacing: 0 }, Icon("rabbit", { font: 20, style: "fill", label: "Buns" }), Text(n ? String(n) : "Done", { font: n ? 20 : 13, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const { open, title } = look(ctx), x = open[0], w = x && meta(x, ctx);
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(x ? x.text : title, { font: 15, weight: "semibold", lineLimit: 2, minScale: 0.75, privacy: true, textAlign: "leading" }),
        w ? Text(w, { font: 15, color: "secondary", lineLimit: 1, minScale: 0.75, privacy: true }) : Text("Buns" + (x ? ", " + open.length + " left" : ""), { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const { open, title } = look(ctx); return Text(open.length ? open.length + " on your Buns list" : "Buns: " + title.toLowerCase(), { lineLimit: 1 }); },
  },
};
