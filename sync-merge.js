// Puts changes made before the cloud copy arrived on top of that copy, instead of writing over it.
// base = this device's record when sign-in finished, mine = the same record now, cloud = what the server holds.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function overlay(base, mine, cloud) {
  const out = { ...cloud };
  for (const k of new Set([...Object.keys(base || {}), ...Object.keys(mine || {})])) {
    const b = base?.[k], m = mine?.[k];
    if (same(b, m)) continue;
    const c = out[k];
    // Drawing a day fills in zeros. A zero nobody tapped is not a change.
    if (b === undefined && m === 0 && c !== undefined) continue;
    // Just Do It is a tally: add what was tapped here to what the cloud has.
    if (k === 'jdi' && typeof m === 'number' && typeof c === 'number') { out[k] = Math.max(0, c + m - (b || 0)); continue; }
    // Workout sets added here go after the ones the cloud has.
    if (Array.isArray(m) && Array.isArray(c) && same(m.slice(0, (b || []).length), b || [])) { out[k] = [...c, ...m.slice((b || []).length)]; continue; }
    if (m === undefined) delete out[k];
    else out[k] = isObj(m) && isObj(out[k]) ? overlay(b, m, out[k]) : m;
  }
  return out;
}
function overlayList(base, mine, cloud) {
  const was = new Map(base.map((x) => [x.id, x])), now = new Map(mine.map((x) => [x.id, x]));
  const out = cloud
    .filter((x) => now.has(x.id) || !was.has(x.id))
    .map((x) => (now.has(x.id) && was.has(x.id) && !same(was.get(x.id), now.get(x.id)) ? now.get(x.id) : x));
  const have = new Set(cloud.map((x) => x.id));
  return [...out, ...mine.filter((x) => !was.has(x.id) && !have.has(x.id))];
}
export function replay(base, mine, cloud) {
  return {
    habits: overlayList(base.habits, mine.habits, cloud.habits || mine.habits),
    logs: overlay(base.logs, mine.logs, cloud.logs || mine.logs),
    journal: overlayList(base.journal, mine.journal, cloud.journal || mine.journal),
  };
}
