// User-defined workflows: an ordered list of safe, reversible steps. Validated before saving and before running.

export const STEP_TYPES = {
  space: { label: 'Switch to space', arg: 'space' },
  silent: { label: 'Silent Mode', arg: 'onoff' },
  night: { label: 'Night light', arg: 'onoff' },
  theme: { label: 'Theme', arg: 'theme' },
  open: { label: 'Open app', arg: 'app' },
  timer: { label: 'Start timer (minutes)', arg: 'minutes' },
  notify: { label: 'Show a reminder', arg: 'text' },
};
export const MAX_STEPS = 8;

/** @returns {{ok:true, wf:any}|{ok:false, error:string}} */
export function validate(wf, { spaces = [], apps = {} } = {}) {
  const name = String(wf?.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) return { ok: false, error: 'Give the workflow a name.' };
  if (name.length > 40) return { ok: false, error: 'Keep the name under 40 characters.' };
  const steps = Array.isArray(wf.steps) ? wf.steps : [];
  if (!steps.length) return { ok: false, error: 'Add at least one step.' };
  if (steps.length > MAX_STEPS) return { ok: false, error: `Up to ${MAX_STEPS} steps.` };
  const out = [];
  for (const [i, st] of steps.entries()) {
    const def = STEP_TYPES[st?.type];
    if (!def) return { ok: false, error: `Step ${i + 1}: unknown step.` };
    let v = st.value;
    if (def.arg === 'space' && !spaces.some(s => s.id === v)) return { ok: false, error: `Step ${i + 1}: choose a space.` };
    if (def.arg === 'app' && !apps[v]) return { ok: false, error: `Step ${i + 1}: choose an app.` };
    if (def.arg === 'onoff') v = v === true || v === 'on';
    if (def.arg === 'theme' && !['dark', 'light'].includes(v)) return { ok: false, error: `Step ${i + 1}: choose dark or light.` };
    if (def.arg === 'minutes') { v = Number(v); if (!(v > 0 && v <= 600)) return { ok: false, error: `Step ${i + 1}: minutes must be 1–600.` }; }
    if (def.arg === 'text') { v = String(v ?? '').trim().slice(0, 120); if (!v) return { ok: false, error: `Step ${i + 1}: write the reminder.` }; }
    out.push({ type: st.type, value: v });
  }
  return { ok: true, wf: { id: wf.id || 'wf-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, steps: out } };
}

export function describe(st, { spaces = [], apps = {} } = {}) {
  switch (st.type) {
    case 'space': return `Switch to ${spaces.find(s => s.id === st.value)?.name ?? st.value}`;
    case 'silent': return `Silent Mode ${st.value ? 'on' : 'off'}`;
    case 'night': return `Night light ${st.value ? 'on' : 'off'}`;
    case 'theme': return `${st.value === 'dark' ? 'Dark' : 'Light'} theme`;
    case 'open': return `Open ${apps[st.value]?.name ?? st.value}`;
    case 'timer': return `${st.value}-minute timer`;
    case 'notify': return `Remind: “${st.value}”`;
    default: return st.type;
  }
}

/** Run steps through injected actions. Stops at the first failing step and reports it. */
export async function run(wf, actions) {
  const done = [];
  for (const st of wf.steps) {
    try { await actions[st.type](st.value); done.push(st); }
    catch (e) { return { ok: false, done, failed: st, error: e.message }; }
  }
  return { ok: true, done };
}
