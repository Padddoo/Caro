/*
 * dc-lite.js – Mini-Laufzeit für die Physik-Seiten.
 * Rendert ein <template id="dc-template"> mit {{ platzhaltern }}, <sc-if>, <sc-for>,
 * onClick/onChange-Handlern und ref-Callbacks. Die Logik steht in
 * <script type="text/x-dc"> als  class Component extends DCLogic { renderVals() {...} }.
 * Kein Build-Schritt, keine Abhängigkeiten.
 */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; this.__dirty = false; }
    setState(patch) {
      const p = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      this.state = Object.assign({}, this.state, p);
      this.__schedule();
    }
    forceUpdate() { this.__schedule(); }
    __schedule() {
      if (this.__dirty) return;
      this.__dirty = true;
      queueMicrotask(() => { this.__dirty = false; if (this.__render) this.__render(); });
    }
  }
  window.DCLogic = DCLogic;

  const WHOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;
  const ANY = /\{\{\s*([^}]+?)\s*\}\}/g;

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return parseFloat(path);
    const parts = path.split('.');
    let v = scope;
    for (const k of parts) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function str(v) { return v == null ? '' : String(v); }

  /* Erzeugt aus dem Template einen frischen DOM-Baum (noch nicht im Dokument) */
  function build(srcNode, scope, out) {
    for (const n of Array.from(srcNode.childNodes)) {
      if (n.nodeType === 3) {
        const t = n.nodeValue;
        out.appendChild(document.createTextNode(t.indexOf('{{') < 0 ? t : t.replace(ANY, (_, p) => str(lookup(p, scope)))));
        continue;
      }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'sc-if') {
        const m = (n.getAttribute('value') || '').match(WHOLE);
        if (m && lookup(m[1], scope)) build(n, scope, out);
        continue;
      }
      if (tag === 'sc-for') {
        const m = (n.getAttribute('list') || '').match(WHOLE);
        const as = n.getAttribute('as') || 'item';
        const list = m ? lookup(m[1], scope) : null;
        (list || []).forEach((item, i) => {
          const s = Object.create(scope); s[as] = item; s.$index = i;
          build(n, s, out);
        });
        continue;
      }
      const isSvg = n.namespaceURI === 'http://www.w3.org/2000/svg';
      const el = isSvg ? document.createElementNS(n.namespaceURI, n.tagName) : document.createElement(n.tagName);
      el.__h = null; el.__props = null;
      for (const a of Array.from(n.attributes)) {
        const name = a.name, val = a.value;
        if (name.startsWith('hint-')) continue;
        const whole = val.match(WHOLE);
        if (name.startsWith('on') && whole) {
          const fn = lookup(whole[1], scope);
          if (typeof fn === 'function') {
            let type = name.slice(2);
            if (type === 'change' && tag === 'input') {
              const t = (n.getAttribute('type') || 'text').toLowerCase();
              type = (t === 'checkbox' || t === 'radio') ? 'change' : 'input';
            }
            (el.__h = el.__h || {})[type] = fn;
          }
          continue;
        }
        if (name === 'ref' && whole) { el.__ref = lookup(whole[1], scope); el.setAttribute('data-dcref', ''); continue; }
        if ((name === 'value' || name === 'checked') && tag === 'input') {
          const v = whole ? lookup(whole[1], scope) : val;
          (el.__props = el.__props || {})[name] = name === 'checked' ? !!v : str(v);
          if (name === 'checked') { if (v) el.setAttribute('checked', ''); } else el.setAttribute('value', str(v));
          continue;
        }
        let v = val.indexOf('{{') < 0 ? val : (whole ? lookup(whole[1], scope) : val.replace(ANY, (_, p) => str(lookup(p, scope))));
        if (v === false || v == null) continue;
        el.setAttribute(name, v === true ? '' : str(v));
      }
      if (tag !== 'input' && !el.hasAttribute('data-dcref')) build(tag === 'template' ? n.content : n, scope, el);
      else if (el.hasAttribute('data-dcref')) build(n, scope, el);
      out.appendChild(el);
    }
  }

  function dispatch(e) { const h = e.currentTarget.__h; if (h && h[e.type]) h[e.type](e); }
  function wire(el) {
    if (el.nodeType !== 1) return;
    if (el.__h) for (const t in el.__h) { el.__wired = el.__wired || {}; if (!el.__wired[t]) { el.addEventListener(t, dispatch); el.__wired[t] = true; } }
    if (el.__props) for (const k in el.__props) { if (el[k] !== el.__props[k]) el[k] = el.__props[k]; }
    for (const c of el.childNodes) wire(c);
  }

  /* Gleicht den lebenden DOM-Baum an den neuen an (erhält 3D-Canvas, Fokus, Scroll) */
  function morph(live, next) {
    if (live.nodeType !== next.nodeType || live.nodeName !== next.nodeName) {
      wire(next); live.parentNode.replaceChild(next, live); return;
    }
    if (live.nodeType === 3) { if (live.nodeValue !== next.nodeValue) live.nodeValue = next.nodeValue; return; }
    if (live.nodeType !== 1) return;
    // Attribute
    for (const a of Array.from(live.attributes)) if (!next.hasAttribute(a.name)) live.removeAttribute(a.name);
    for (const a of Array.from(next.attributes)) if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
    live.__h = next.__h; live.__ref = next.__ref; live.__props = next.__props;
    if (live.__h) for (const t in live.__h) { live.__wired = live.__wired || {}; if (!live.__wired[t]) { live.addEventListener(t, dispatch); live.__wired[t] = true; } }
    if (live.__props) for (const k in live.__props) { if (live[k] !== live.__props[k]) live[k] = live.__props[k]; }
    if (live.hasAttribute('data-dcref')) return; // Inhalt gehört dem Skript (z. B. Three.js)
    morphChildren(live, next);
  }
  function morphChildren(live, next) {
    const L = Array.from(live.childNodes), N = Array.from(next.childNodes);
    for (let i = 0; i < N.length; i++) {
      if (i < L.length) morph(L[i], N[i]);
      else { wire(N[i]); live.appendChild(N[i]); }
    }
    for (let i = N.length; i < L.length; i++) live.removeChild(L[i]);
  }

  function boot() {
    const tpl = document.getElementById('dc-template');
    const root = document.getElementById('dc-root');
    const code = document.querySelector('script[type="text/x-dc"]');
    if (!tpl || !root || !code) return;
    const Component = new Function('DCLogic', code.textContent + '\n;return Component;')(DCLogic);
    const inst = new Component({});
    let mounted = false;
    inst.__render = function () {
      const vals = inst.renderVals ? inst.renderVals() : {};
      const frag = document.createElement('div');
      build(tpl.content, vals, frag);
      morphChildren(root, frag);
      root.querySelectorAll('[data-dcref]').forEach((el) => {
        if (typeof el.__ref === 'function' && el.__refDone !== el.__ref) { el.__refDone = el.__ref; el.__ref(el); }
      });
      if (mounted && inst.componentDidUpdate) inst.componentDidUpdate();
    };
    inst.__render();
    mounted = true;
    if (inst.componentDidMount) inst.componentDidMount();
    window.addEventListener('pagehide', () => { if (inst.componentWillUnmount) inst.componentWillUnmount(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
