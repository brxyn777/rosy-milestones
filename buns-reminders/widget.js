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

const GROUND = "#2C2C2E", INK = "#FFFFFF", GRAY = "#FFFFFFB3", MUTED = "#FFFFFF8C", PINK = "#FF76B1", LATE = "#FFB08A";
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });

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
    const f = ctx.family, W = ctx.width, H = ctx.height, { rows, open, last, title } = look(ctx), tall = f === "extraLarge" || f === "extraWide";
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: PINK, color: INK, lineGap: 3, spacing: 0, align: "leading", padding: { horizontal: 4, bottom: 4 }, ...FULL };
    const due = (x, font) => t(meta(x, ctx), font, x.pri === 1 ? "semibold" : "regular", { color: ctx.state.done[x.id] ? MUTED : isLate(x, ctx.now, ctx.timeZone) ? LATE : x.pri === 1 ? PINK : GRAY, privacy: true, ...LEFT });
    const head = (font, o) => t(title, font, "bold", { contentTransition: "numericText", accentable: true, minScale: 0.8, ...LEFT, ...o });

    if (f === "small") {
      const x = open[0];
      const undo = Button({ action: "undo", hidden: !last }, Icon("arrow-bend-up-left", { label: "Undo", font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing" }));
      const top = x && meta(x, ctx) ? t(when(x, ctx, true) || WORD[x.pri] + " priority", 13, "regular", { color: isLate(x, ctx.now, ctx.timeZone) ? LATE : x.pri === 1 ? PINK : GRAY, minScale: 0.9, privacy: true, ...LEFT }) : t(x ? title : "Reminders", 13, "regular", { color: GRAY, ...LEFT });
      return VStack({ ...root, margin: { top: -4 } }, HStack({ spacing: 0, height: 32, maxWidth: "infinity" }, top, undo),
        x ? t(x.text, x.text.length > 32 ? 13 : 15, "semibold", { lineLimit: 3, minScale: 0.8, margin: { top: -4 }, privacy: true, ...LEFT }) : t(title, 20, "bold", LEFT),
        Spacer({ minLength: 0 }),
        x ? Button({ action: "toggle", args: { id: x.id } }, t("Done", 15, "semibold", { color: GROUND, background: PINK, width: 64, height: 36, clip: "capsule", margin: { leading: -4, bottom: -4 } })) : null);
    }
    const none = t("Nothing to remember", 15, "regular", { color: GRAY });
    if (!rows.length) return VStack({ ...root, spacing: 8, padding: 4 }, head(tall ? 28 : 20), none, Spacer());

    // One column of rows under the count, all on one ground.
    const long = rows.some(x => meta(x, ctx) && x.text.length > (f === "medium" ? 32 : 30)), font = tall ? 17 : f === "large" ? 15 : 13, top = tall ? 56 : 40;
    const most = Math.floor((H - 36 - top) / (font * (long ? 3.6 : 2.4) + (long ? 14 : 13))), least = f === "medium" ? 1 : f === "large" ? 4 : 6;
    const h = Math.floor((H - 36 - top) / Math.max(1, f === "medium" ? Math.min(most, Math.max(2, rows.length)) : Math.min(most, Math.max(least, rows.length))));
    const row = x => { const on = !!ctx.state.done[x.id];
      return Button({ action: "toggle", args: { id: x.id } }, HStack({ spacing: 12, height: h, maxWidth: "infinity" },
        Icon(on ? "check-circle" : "circle", { style: on ? "fill" : "regular", label: on ? "Done" : "Not done", font: tall ? 28 : 20, color: PINK }),
        VStack({ align: "leading", spacing: 4, ...LEFT }, t(x.text, font, "semibold", { lineLimit: 2, color: on ? MUTED : INK, privacy: true, ...LEFT }), meta(x, ctx) ? due(x, tall ? 15 : font) : null))); };
    return VStack(root, List({ id: "r", spacing: 0 }, Header({ height: top, padding: { bottom: top - 32 } }, head(tall ? 28 : f === "large" ? 20 : 17)), rows.map(row)));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const n = look(ctx).open.length; return VStack({ spacing: 0 }, Icon("list-checks", { font: 20, label: "Reminders" }), Text(n ? String(n) : "Done", { font: n ? 20 : 13, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const { open, title } = look(ctx), x = open[0], w = x && meta(x, ctx);
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(x ? x.text : title, { font: 15, weight: "semibold", lineLimit: 2, minScale: 0.75, privacy: true, textAlign: "leading" }),
        w ? Text(w, { font: 15, color: "secondary", lineLimit: 1, minScale: 0.75, privacy: true }) : Text(x ? title : "Reminders", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const { open, title } = look(ctx); return Text(open.length ? title : "Reminders: " + title.toLowerCase(), { lineLimit: 1 }); },
  },
};
