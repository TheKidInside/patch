// Pins "now" to Thursday 21 January 2027, inside the first cycle. drive.js can move it on.
(() => {
  const Real = Date;
  let offset = new Real(2027, 0, 21, 9, 0, 0).getTime() - Real.now();
  window.__addDays = (n) => { offset += n * 86400000; };
  window.Date = class extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); }
    static now() { return Real.now() + offset; }
  };
  localStorage.clear();
})();
