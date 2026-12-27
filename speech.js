// Dictation, in English or Filipino, with the browser's own recogniser. Nothing is sent to any other service by Patch.
const KEY = 'patch-lang';
export const canHear = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);
export const lang = () => { try { return localStorage.getItem(KEY) === 'fil-PH' ? 'fil-PH' : 'en-US'; } catch { return 'en-US'; } };
export const setLang = (l) => { try { localStorage.setItem(KEY, l); } catch { /* asked again next time */ } };
export const langSwitch = (act) => `<span class="jlang" role="group" aria-label="Language you speak">${[['en-US', 'EN', 'English'], ['fil-PH', 'FIL', 'Filipino']].map(([k, t, n]) => `<button type="button" data-j="${act}" data-v="${k}" data-f="${act}-${k}" aria-pressed="${lang() === k}" aria-label="${n}">${t}</button>`).join('')}</span>`;

let cur = null;
export const listening = () => !!cur;
// heard(final, interim): final text comes once, interim replaces the interim before it. ended(why) when it stops.
export function listen({ heard, ended = () => {} }) {
  stop();
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) { ended('This browser cannot listen. Use the microphone on your keyboard instead.'); return false; }
  const me = { rec: null, ended, off: false, quick: 0 };
  const run = () => {
    const r = me.rec = new Rec(); let began = Date.now(), done = 0;
    r.lang = lang(); r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let fin = '', mid = '';
      // Some phones send the same final piece twice; only what is new is passed on.
      for (let i = done; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) { fin += (fin ? '\n' : '') + t.trim(); done = i + 1; } else mid += t; }
      if (cur === me) heard(fin, mid.trim());
    };
    r.onerror = (e) => { if (cur !== me || e.error === 'no-speech' || e.error === 'aborted') return; finish(/not-allowed|service-not-allowed/.test(e.error) ? 'The microphone is blocked. Allow it in your phone settings, or type instead.' : e.error === 'network' ? 'Dictation needs the internet. You can still type.' : 'The microphone stopped (' + e.error + '). You can still type.'); };
    // It stops by itself after a silence: carry on, unless it stops at once every time.
    r.onend = () => { if (cur !== me) return; me.quick = Date.now() - began < 700 ? me.quick + 1 : 0; if (me.quick > 3) finish('The microphone keeps stopping. Use the microphone on your keyboard instead.'); else { began = Date.now(); try { run(); } catch { finish(''); } } };
    r.start();
  };
  const finish = (why) => { if (cur !== me) return; cur = null; try { me.rec.stop(); } catch { /* already stopped */ } ended(why); };
  me.finish = finish; cur = me;
  try { run(); } catch { finish('The microphone could not start. You can still type.'); return false; }
  return true;
}
export function stop() { cur?.finish(''); }
// Spoken goals: a pause (a new final piece) or the word "next" starts another one.
export function splitGoals(t) {
  return t.split(/\n+|[.;!?]+(?=\s|$)|[,\s]*(?<!\b(?:the|my|our|this|a|very|what|whats|each|every)\s+)\b(?:next(?:\s+(?:goal|one))?|susunod(?:\s+na)?)\b[,\s]*/i).map((x) => x.trim().replace(/^(?:and|then|also|tapos|at)\s+/i, '').replace(/[,\s]+$/, '')).filter((x) => x.length > 1).map((x) => x[0].toUpperCase() + x.slice(1));
}
