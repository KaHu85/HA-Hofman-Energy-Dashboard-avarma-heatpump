// Avarma-Wärmepumpe: Karte für den Display-Nachbau.
// Wrappt die Standard-Karte "picture-elements" und setzt die nötigen Styles selbst
// (dunkler Hintergrund, mitskalierende Schrift über container-type, Dreh-Animation),
// damit kein card-mod nötig ist.
class AvarmaSchemaCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.image) throw new Error("image fehlt");
    this._config = config;
    this._build();
  }

  async _build() {
    const helpers = await window.loadCardHelpers();
    const conf = { ...this._config, type: "picture-elements" };
    const card = await helpers.createCardElement(conf);
    if (this._hass) card.hass = this._hass;
    this._card = card;
    this.replaceChildren(card);
    this._applyStyle(0);
  }

  _applyStyle(tries) {
    const sr = this._card && this._card.shadowRoot;
    const haCard = sr && sr.querySelector("ha-card");
    if (!haCard) {
      if (tries < 100) setTimeout(() => this._applyStyle(tries + 1), 100);
      return;
    }
    Object.assign(haCard.style, {
      background: "#06090d", borderRadius: "16px", overflow: "hidden", containerType: "inline-size",
    });
    if (!sr.querySelector("style[data-avarma]")) {
      const st = document.createElement("style");
      st.dataset.avarma = "1";
      st.textContent = "@keyframes wpspin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}";
      sr.appendChild(st);
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (this._card) {
      this._card.hass = hass;
      this._applyStyle(100); // falls die Karte neu gezeichnet wurde: Styles erneut setzen (ohne Wiederholungen)
    }
  }

  getCardSize() {
    return this._card && this._card.getCardSize ? this._card.getCardSize() : 8;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

// Wert ohne Einheit für das Schema (Einheit steht wie am Display im Bild unter dem Strich).
// Wird von picture-elements als "custom:avarma-wert" eingebunden; Tippen öffnet die Detailansicht.
class AvarmaWert extends HTMLElement {
  setConfig(config) {
    this._config = config;
    if (!this._bound) {
      this._bound = true;
      this.style.cursor = "pointer";
      this.addEventListener("click", () => {
        this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._config.entity } }));
      });
    }
  }

  set hass(hass) {
    const st = hass && this._config && hass.states[this._config.entity];
    let t = "–";
    if (st && st.state !== "unavailable" && st.state !== "unknown") {
      t = hass.formatEntityState ? hass.formatEntityState(st) : st.state;
      const u = st.attributes.unit_of_measurement;
      if (u && t.endsWith(u)) t = t.slice(0, -u.length).trim();
    }
    if (this.textContent !== t) this.textContent = t;
  }
}
if (!customElements.get("avarma-wert")) customElements.define("avarma-wert", AvarmaWert);

if (!customElements.get("avarma-schema-card")) {
  customElements.define("avarma-schema-card", AvarmaSchemaCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-schema-card", name: "Avarma Display-Nachbau", description: "Arbeitsstatus wie am Display der Wärmepumpe" });
}

// Balkendiagramm aus den Monats-/Jahrestabellen eines Sensors (Attribute "monate"/"jahre"),
// z. B. Heizkosten je Monat für WP, Heizöl, Gas … – ohne Zusatzkarten, Farben folgen dem Theme.
const AV_MON = ["Jän", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
class AvarmaBarCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.entity || !Array.isArray(config.series)) throw new Error("entity und series nötig");
    this._c = { field: "kosten", unit: "", period: "monate", months: 12, days: 30, decimals: 0, stacked: false, ...config };
    this._key = null;
    this.style.display = "block";  // eigene Elemente sind sonst "inline" und melden die Breite 0
  }

  set hass(hass) {
    const st = hass.states[this._c.entity];
    const data = st && st.attributes[this._c.period];
    const key = JSON.stringify(data || null);
    if (key === this._key) return;
    this._key = key;
    this._data = data || {};
    this._render(this._data);
  }

  connectedCallback() {
    // bei geänderter Breite neu zeichnen, damit die Balken die Karte ausfüllen
    if (!this._ro && window.ResizeObserver) {
      this._ro = new ResizeObserver(() => {
        const w = this._width();
        if (this._data && Math.abs(w - (this._w || 0)) > 8) this._render(this._data);
      });
      this._ro.observe(this);
    }
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._ro = null;
  }

  _width() {
    return Math.round(this.getBoundingClientRect ? this.getBoundingClientRect().width : this.clientWidth || 0);
  }

  _fmt(v) {
    return v.toLocaleString("de-AT", { minimumFractionDigits: this._c.decimals, maximumFractionDigits: this._c.decimals });
  }

  _render(data) {
    let c = this._c;
    let keys = Object.keys(data).sort();
    if (c.period === "monate") keys = keys.slice(-c.months);
    if (c.period === "tage") keys = keys.slice(-c.days);
    const label = (k) => (c.period === "monate" ? `${AV_MON[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}`
      : c.period === "tage" ? `${+k.slice(8, 10)}.${+k.slice(5, 7)}.` : k);
    const val = (k, s) => {
      const f = data[k] && (c.field ? data[k][c.field] : data[k]);
      const v = f && typeof f === "object" ? f[s.key] : null;
      return typeof v === "number" ? v : null;
    };
    // Reihen ohne einen einzigen Wert ausblenden (z. B. „WP ohne PV“, wenn keine PV eingerichtet ist)
    if (c.hide_empty) c = { ...c, series: c.series.filter((s) => keys.some((k) => val(k, s) !== null)) };
    const tot = (k) => c.series.reduce((a, s) => a + Math.max(val(k, s) || 0, 0), 0);
    const vals = c.stacked ? keys.map(tot) : keys.flatMap((k) => c.series.map((s) => val(k, s))).filter((v) => v !== null);
    const esc = (t) => String(t).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[m]);
    const legend = c.series.map((s) => `<span class="lg"><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("");
    let body;
    if (!vals.length) {
      body = `<div class="empty">Noch keine Daten${c.hint ? " – " + esc(c.hint) : ""}</div>`;
    } else {
      const max0 = Math.max(0, ...vals), min0 = Math.min(0, ...vals);
      const pad = (max0 - min0 || 1) * 0.12;  // Luft für die Werte über/unter den Balken
      const max = max0 + (max0 > 0 ? pad : 0), min = min0 - (min0 < 0 ? pad : 0);
      const H = 240, top = 10, bottom = 30, left = 46, n = c.stacked ? 1 : c.series.length, gap = 4;
      this._w = this._width();
      const avail = Math.max((this._w || 600) - 40, 280);  // Kartenbreite abzüglich Rand
      const slot = Math.max((avail - left - 10) / keys.length, c.stacked ? 9 : n * 16 + 24);  // Platz je Balkengruppe
      const inner = c.stacked ? Math.max(slot * 0.3, 2) : 24;  // Abstand zwischen den Gruppen
      const bw = Math.min(42, (slot - inner - (n - 1) * gap) / n), gw = n * bw + (n - 1) * gap, ggap = slot - gw;
      const W = Math.max(left + 10 + keys.length * slot, avail);
      const span = max - min || 1, ph = H - top - bottom;
      const y = (v) => top + ((max - v) / span) * ph;
      const step = Math.pow(10, Math.floor(Math.log10(span / 4))) * ([1, 2, 2.5, 5, 10].find((m) => span / 4 / Math.pow(10, Math.floor(Math.log10(span / 4))) <= m) || 10);
      let svg = "";
      for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) {
        svg += `<line x1="${left}" x2="${W}" y1="${y(t)}" y2="${y(t)}" class="grid${Math.abs(t) < 1e-9 ? " zero" : ""}"/>`;
        svg += `<text x="${left - 6}" y="${y(t) + 4}" class="ax" text-anchor="end">${this._fmt(t)}</text>`;
      }
      const showVals = bw >= 14 && (!c.stacked || bw >= 26);
      keys.forEach((k, i) => {
        const x0 = left + 10 + i * slot + ggap / 2;
        if (c.stacked) {
          let acc = 0;
          const tip = c.series.map((s) => `${s.name}: ${this._fmt(val(k, s) || 0)} ${c.unit}`).join("\n");
          c.series.forEach((s) => {
            const v = Math.max(val(k, s) || 0, 0);
            if (!v) return;
            const yt = y(acc + v), h = Math.max(y(acc) - yt, 1);
            svg += `<rect x="${x0}" y="${yt}" width="${bw}" height="${h}" fill="${s.color}"><title>${esc(label(k))}\n${esc(tip)}</title></rect>`;
            acc += v;
          });
          if (showVals && acc) svg += `<text x="${x0 + bw / 2}" y="${y(acc) - 5}" class="v" text-anchor="middle">${this._fmt(acc)}</text>`;
          const every = Math.ceil(keys.length / Math.max(Math.floor(avail / 56), 1));
          const last = i === keys.length - 1;
          if (last || (i % every === 0 && keys.length - 1 - i >= Math.max(every * 0.75, 1)))
            svg += `<text x="${last ? x0 + gw : x0 + gw / 2}" y="${H - 8}" class="ax lbl" text-anchor="${last ? "end" : "middle"}">${esc(label(k))}</text>`;
          return;
        }
        c.series.forEach((s, j) => {
          const v = val(k, s);
          if (v === null) return;
          const x = x0 + j * (bw + gap), y0 = y(Math.max(v, 0)), h = Math.max(Math.abs(y(v) - y(0)), 1);
          svg += `<rect x="${x}" y="${y0}" width="${bw}" height="${h}" rx="3" fill="${s.color}"><title>${esc(s.name)} ${esc(label(k))}: ${this._fmt(v)} ${esc(c.unit)}</title></rect>`;
          if (showVals) svg += `<text x="${x + bw / 2}" y="${v >= 0 ? y0 - 5 : y0 + h + 13}" class="v" text-anchor="middle">${this._fmt(v)}</text>`;
        });
        svg += `<text x="${x0 + gw / 2}" y="${H - 8}" class="ax lbl" text-anchor="middle">${esc(label(k))}</text>`;
      });
      body = `<div class="scroll"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg></div>`;
    }
    this.innerHTML = `<ha-card header="${esc(c.title || "")}"><div class="wrap">
      <div class="unit">${esc(c.unit)}${c.subtitle ? " · " + esc(c.subtitle) : ""}</div>
      <div class="legend">${legend}</div>${body}${c.note ? `<div class="note">${esc(c.note)}</div>` : ""}</div>
      <style>
        .wrap{padding:0 16px 16px}.unit{color:var(--secondary-text-color);font-size:14px;margin-bottom:6px}
        .legend{display:flex;flex-wrap:wrap;gap:6px 16px;margin-bottom:8px;font-size:15px;color:var(--primary-text-color)}
        .lg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
        .scroll{overflow-x:auto}.grid{stroke:var(--divider-color);stroke-width:1}.zero{stroke:var(--secondary-text-color)}
        .ax{fill:var(--secondary-text-color);font-size:13px}.lbl{fill:var(--primary-text-color);font-size:14px}
        .v{fill:var(--primary-text-color);font-size:12px;font-weight:600}
        .note{color:var(--secondary-text-color);font-size:14px;margin-top:8px;line-height:1.4}
        .empty{color:var(--secondary-text-color);padding:24px 0;font-size:15px}
      </style></ha-card>`;
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-bar-card")) {
  customElements.define("avarma-bar-card", AvarmaBarCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-bar-card", name: "Avarma Balkendiagramm", description: "Monats-/Jahreswerte (Kosten, Ersparnis, CO₂) als Balken" });
}

// Herkunft des WP-Stroms: „Jetzt“ (Leistung) und je Zeitraum ein 100-%-Balken PV · Akku · Netz.
const AV_SRC = [
  { key: "pv", name: "PV", icon: "mdi:solar-power", color: "#fbc02d" },
  { key: "akku", name: "Akku", icon: "mdi:home-battery", color: "#26a69a" },
  { key: "netz", name: "Netz", icon: "mdi:transmission-tower", color: "#ef5350" },
];
class AvarmaSourceCard extends HTMLElement {
  setConfig(config) {
    this._c = {
      power: "sensor.wp_leistung_elektrisch",
      periods: [["heute", "Heute"], ["woche", "Woche"], ["monat", "Monat"], ["jahr", "Jahr"]],
      ...config,
    };
    this._key = null;
  }

  set hass(hass) {
    const c = this._c, num = (e) => { const v = parseFloat(hass.states[e] && hass.states[e].state); return isNaN(v) ? null : v; };
    const p = hass.states[c.power], a = (p && p.attributes) || {};
    const now = { total: num(c.power), pv: a.jetzt_pv_w, akku: a.jetzt_akku_w, netz: a.jetzt_netz_w };
    const rows = c.periods.map(([per, name]) => {
      const r = { name };
      AV_SRC.forEach((s) => (r[s.key] = num(`sensor.wp_strom_aus_${s.key}_${per}`)));
      return r;
    });
    const key = JSON.stringify([now, rows]);
    if (key === this._key) return;
    this._key = key;
    this._render(now, rows);
  }

  _bar(r, unit, dec) {
    const parts = AV_SRC.filter((s) => r[s.key] !== null && r[s.key] !== undefined);
    const total = parts.reduce((t, s) => t + Math.max(r[s.key], 0), 0);
    const f = (v) => v.toLocaleString("de-AT", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (!total) return `<div class="bar empty">–</div>`;
    const seg = parts.map((s) => {
      const pc = (100 * Math.max(r[s.key], 0)) / total;
      return pc > 0 ? `<div class="seg" style="width:${pc}%;background:${s.color}" title="${s.name}: ${f(r[s.key])} ${unit} (${Math.round(pc)} %)">${pc >= 9 ? Math.round(pc) + " %" : ""}</div>` : "";
    }).join("");
    const det = parts.map((s) => `<span><i style="background:${s.color}"></i>${s.name} <b>${f(r[s.key])}</b> ${unit}</span>`).join("");
    return `<div class="bar">${seg}</div><div class="det">${det}</div>`;
  }

  _render(now, rows) {
    const f0 = (v) => (v === null || v === undefined ? "–" : Math.round(v).toLocaleString("de-AT"));
    const nowHtml = `<div class="now"><div class="big"><ha-icon icon="mdi:heat-pump"></ha-icon>
        <div><div class="lbl">Wärmepumpe jetzt</div><div class="val">${f0(now.total)} <small>W</small></div></div></div>
        ${this._bar(now, "W", 0)}</div>`;
    const per = rows.map((r) => {
      const t = AV_SRC.reduce((s, x) => s + Math.max(r[x.key] || 0, 0), 0);
      return `<div class="row"><div class="rh"><span>${r.name}</span><span class="tot">${t.toLocaleString("de-AT", { maximumFractionDigits: 1 })} kWh</span></div>${this._bar(r, "kWh", 1)}</div>`;
    }).join("");
    const legend = AV_SRC.map((s) => `<span><ha-icon icon="${s.icon}" style="color:${s.color}"></ha-icon>${s.name}</span>`).join("");
    this.innerHTML = `<ha-card header="${this._c.title || "Woher kommt der Strom der Wärmepumpe?"}"><div class="wrap">
      <div class="legend">${legend}</div>${nowHtml}<div class="sep"></div>${per}
      <div class="note">Netz wird zuerst der WP zugerechnet, dann der Akku, der Rest ist PV.</div></div>
      <style>
        .wrap{padding:0 16px 16px}.legend{display:flex;gap:18px;margin-bottom:12px;font-size:15px;color:var(--primary-text-color)}
        .legend ha-icon{--mdc-icon-size:20px;margin-right:4px;vertical-align:-4px}
        .now .big{display:flex;align-items:center;gap:12px;margin-bottom:10px}.now ha-icon{--mdc-icon-size:36px;color:var(--state-icon-color)}
        .lbl{color:var(--secondary-text-color);font-size:14px}.val{font-size:30px;font-weight:600;line-height:1.1}.val small{font-size:16px;font-weight:400}
        .bar{display:flex;height:30px;border-radius:8px;overflow:hidden;background:var(--divider-color)}
        .bar.empty{align-items:center;justify-content:center;color:var(--secondary-text-color);font-size:13px}
        .seg{display:flex;align-items:center;justify-content:center;color:#111;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden}
        .det{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px;font-size:14px;color:var(--secondary-text-color)}
        .det b{color:var(--primary-text-color);font-weight:600}.det i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px}
        .sep{height:1px;background:var(--divider-color);margin:16px 0}.row{margin-bottom:16px}
        .rh{display:flex;justify-content:space-between;font-size:16px;margin-bottom:6px;color:var(--primary-text-color)}.tot{font-weight:600}
        .note{color:var(--secondary-text-color);font-size:13px}
      </style></ha-card>`;
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-source-card")) {
  customElements.define("avarma-source-card", AvarmaSourceCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-source-card", name: "Avarma Stromherkunft", description: "WP-Strom nach PV, Akku und Netz" });
}

// Verlaufsgraph mit Entitäten, die erst zur Laufzeit feststehen (z. B. die in den Optionen gewählten Raumfühler):
// feste Entitäten + Listen aus Attributen eines Sensors → Standard-Karte "history-graph".
class AvarmaHistoryCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.source) throw new Error("source fehlt");
    this._c = { entities: [], attributes: ["fuehler"], hours_to_show: 48, ...config };
    this._list = null;
  }

  set hass(hass) {
    this._hass = hass;
    const st = hass.states[this._c.source], a = (st && st.attributes) || {};
    const list = [...this._c.entities];
    for (const k of this._c.attributes) for (const e of [].concat(a[k] || [])) if (e && !list.includes(e)) list.push(e);
    const usable = list.filter((e) => hass.states[e]).map((e) => ({ entity: e, name: this._name(hass, e) }));
    const key = JSON.stringify(usable);
    if (key !== this._list) {
      this._list = key;
      this._build(usable);
    } else if (this._card) {
      this._card.hass = hass;
    }
  }

  // Kurzer Name ohne Gerät davor: eigener Entitätsname (z. B. „Aussen“), sonst bei nur „Temperatur“ der Gerätename
  _name(hass, e) {
    const ent = hass.entities && hass.entities[e];
    const dev = ent && ent.device_id && hass.devices && hass.devices[ent.device_id];
    const dname = dev && (dev.name_by_user || dev.name);
    let n = (hass.states[e].attributes.friendly_name || e).trim();
    if (dname && n.startsWith(dname + " ")) n = n.slice(dname.length + 1).trim();
    if (dname && /^(temperatur|temperature|temp)$/i.test(n)) n = dname;
    return n;
  }

  async _build(entities) {
    const helpers = await window.loadCardHelpers();
    const card = await helpers.createCardElement({ type: "history-graph", title: this._c.title, hours_to_show: this._c.hours_to_show, entities });
    card.hass = this._hass;
    this._card = card;
    this.replaceChildren(card);
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-history-card")) {
  customElements.define("avarma-history-card", AvarmaHistoryCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-history-card", name: "Avarma Verlauf (gewählte Fühler)", description: "Verlaufsgraph inkl. der in den Optionen gewählten Fühler" });
}

// Liste aus einem Attribut (z. B. Verlauf der Übergangszeit) als Tabelle mit fester Höhe und Scrollbalken.
class AvarmaListCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.entity) throw new Error("entity fehlt");
    this._c = { attribute: "verlauf", rows: 10, max_height: 420, empty: "Noch keine Einträge.", ...config };
    this._key = null;
  }

  set hass(hass) {
    const st = hass.states[this._c.entity];
    const rows = [].concat((st && st.attributes[this._c.attribute]) || []);
    const key = JSON.stringify(rows);
    if (key === this._key) return;
    this._key = key;
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const body = rows.length
      ? `<table>${rows.map((r) => `<tr><td class="t">${esc(r.zeit)}</td><td>${esc(r.text)}</td></tr>`).join("")}</table>`
      : `<div class="leer">${esc(this._c.empty)}</div>`;
    this.innerHTML = `<ha-card header="${esc(this._c.title || "")}"><style>
        .wrap { max-height: ${Number(this._c.max_height) || 420}px; overflow-y: auto; padding: 0 16px 16px; }
        table { width: 100%; border-collapse: collapse; font-size: 14px; }
        td { padding: 6px 8px; border-bottom: 1px solid var(--divider-color); vertical-align: top; }
        td.t { white-space: nowrap; color: var(--secondary-text-color); width: 1%; }
        .leer { color: var(--secondary-text-color); }
        .n { padding: 0 16px 12px; color: var(--secondary-text-color); font-size: 12px; }
      </style><div class="wrap">${body}</div>${rows.length ? `<div class="n">${rows.length} Einträge (neueste oben)</div>` : ""}</ha-card>`;
    this._fit();
  }

  // genau `rows` Zeilen sichtbar, Rest scrollen (Höhe aus der echten Zeilenhöhe, passt auf Handy und PC).
  // fill_row: so hoch wie die Nachbarn in derselben Reihe (z. B. Einstellungen rechts daneben); allein in der Reihe
  // (Handy, untereinander) gilt `rows`.
  _fit() {
    if (this._fitting) return;
    this._fitting = true;
    requestAnimationFrame(() => {
      this._fitting = false;
      const wrap = this.querySelector(".wrap"), trs = this.querySelectorAll("tr");
      if (!wrap) return;
      const n = Number(this._c.rows) || 10;
      let max = trs.length > n ? trs[n].offsetTop - trs[0].offsetTop : 0;
      const setzen = (v) => { const neu = v > 0 ? `${Math.round(v)}px` : "none"; if (wrap.style.maxHeight !== neu) wrap.style.maxHeight = neu; };
      if (!this._c.fill_row) return setzen(max);
      // erst klein machen, damit die Reihe von den Nachbarn bestimmt wird, dann messen
      const vorher = wrap.style.maxHeight;
      wrap.style.maxHeight = "120px";
      requestAnimationFrame(() => {
        const ziel = this._reihe();
        if (!ziel) { wrap.style.maxHeight = vorher; return setzen(max); }
        const card = this.querySelector("ha-card");
        const rand = (card ? card.getBoundingClientRect().height : 0) - wrap.getBoundingClientRect().height;
        setzen(Math.max(120, ziel.hoehe - rand - ziel.eigen_rand));
      });
    });
  }

  // Höhe der höchsten Nachbarn in derselben Reihe: nach oben laufen, bis ein Grid Geschwister auf gleicher Höhe hat
  _reihe() {
    let el = this;
    const card = this.querySelector("ha-card");
    for (let i = 0; i < 12 && el; i++) {
      const p = el.parentNode instanceof ShadowRoot ? el.parentNode.host : el.parentNode;
      if (!(p instanceof Element)) return null;
      if (getComputedStyle(p).display.includes("grid")) {
        const r = el.getBoundingClientRect();
        const nachbarn = [...p.children].filter((c) => c !== el && Math.abs(c.getBoundingClientRect().top - r.top) < 4);
        if (nachbarn.length) {
          if (!this._ro && window.ResizeObserver) {
            this._ro = new ResizeObserver((es) => {
              const k = es.map((e) => Math.round(e.contentRect.width)).join();
              if (k !== this._rok) { this._rok = k; this._fit(); }  // nur bei geänderter Breite (Fenster, Spalten)
            });
            nachbarn.forEach((c) => this._ro.observe(c));
          }
          const eigen_rand = r.height - (card ? card.getBoundingClientRect().height : r.height);
          return { hoehe: Math.max(...nachbarn.map((c) => c.getBoundingClientRect().height)), eigen_rand };
        }
      }
      el = p;
    }
    return null;
  }

  connectedCallback() {
    this._fit();
    setTimeout(() => this._fit(), 800);  // Nachbarn sind beim ersten Zeichnen oft noch nicht fertig
    if (this._c && this._c.fill_row && !this._wr) {
      this._wr = () => { if (this._ro) { this._ro.disconnect(); this._ro = null; } this._fit(); };
      window.addEventListener("resize", this._wr);
    }
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._ro = null;
    if (this._wr) window.removeEventListener("resize", this._wr);
    this._wr = null;
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-list-card")) {
  customElements.define("avarma-list-card", AvarmaListCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-list-card", name: "Avarma Liste", description: "Einträge aus einem Attribut als scrollbare Tabelle" });
}

// Temperaturkurve der Wetterprognose (stündlich) – ohne Zusatzkarten. Optional wird das Fenster schattiert,
// das die eigene Regelung als „Vorausschau“ nutzt (Attribut fein.vorschau des Regelungs-Sensors).
class AvarmaForecastCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.entity) throw new Error("entity fehlt");
    this._c = { hours: 24, title: "Temperaturprognose", ...config };
    this.style.display = "block";
  }

  set hass(hass) {
    this._hass = hass;
    if (this._sub === undefined && hass.connection) {
      this._sub = null;
      hass.connection.subscribeMessage((msg) => { this._fc = msg.forecast || []; this._render(); },
        { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: this._c.entity })
        .then((unsub) => { this._sub = unsub; })
        .catch(() => { this._fc = []; this._render(); });
    }
    const rg = this._c.regelung && hass.states[this._c.regelung];
    const vs = rg && rg.attributes.fein ? Number(rg.attributes.fein.vorschau) || 0 : 0;
    if (vs !== this._vs) { this._vs = vs; this._render(); }
  }

  connectedCallback() {
    if (!this._ro && window.ResizeObserver) {
      this._ro = new ResizeObserver(() => { if (Math.abs(this._width() - (this._w || 0)) > 8) this._render(); });
      this._ro.observe(this);
    }
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._ro = null;
    if (this._sub) this._sub();
    this._sub = undefined;
  }

  _width() {
    return Math.round(this.getBoundingClientRect ? this.getBoundingClientRect().width : this.clientWidth || 0);
  }

  _render() {
    const c = this._c, esc = (s) => String(s ?? "").replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);
    const f1 = (v) => v.toLocaleString("de-AT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const now = Date.now();
    const pts = (this._fc || []).map((f) => [Date.parse(f.datetime), Number(f.temperature)])
      .filter((p) => !isNaN(p[0]) && !isNaN(p[1]) && p[0] >= now - 3600e3).slice(0, Number(c.hours) + 1);
    let body;
    if (pts.length < 2) {
      body = `<div class="empty">${this._fc ? "Keine Stundenprognose verfügbar." : "Lade Prognose …"}</div>`;
    } else {
      const W = Math.max(this._w = this._width() - 32, 280), H = 220, L = 38, R = 8, T = 22, B = 26;
      const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
      const vals = pts.map((p) => p[1]);
      let lo = Math.floor(Math.min(...vals) - 1), hi = Math.ceil(Math.max(...vals) + 1);
      const x = (t) => L + (t - t0) / (t1 - t0) * (W - L - R), y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
      let svg = "";
      const step = Math.max(1, Math.ceil((hi - lo) / 5));
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step)
        svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid${v === 0 ? " zero" : ""}"/><text x="${L - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}°</text>`;
      if (this._vs > 0) {
        const a = Math.max(now, t0), b = Math.min(now + this._vs * 3600e3, t1);
        if (b > a) svg += `<rect x="${x(a)}" y="${T}" width="${x(b) - x(a)}" height="${H - T - B}" class="vs"><title>Vorausschau der Regelung: ${this._vs} h</title></rect>`
          + `<text x="${x(a) + 4}" y="${T + 13}" class="vst">Vorausschau ${this._vs} h</text>`;
      }
      const hrs = (t1 - t0) / 3600e3, every = hrs > 30 ? 6 : 3;
      pts.forEach((p) => {
        const d = new Date(p[0]);
        if (d.getHours() % every === 0)
          svg += `<text x="${x(p[0])}" y="${H - 8}" class="ax" text-anchor="middle">${d.getHours() === 0 ? d.toLocaleDateString("de-AT", { weekday: "short" }) : d.getHours() + "h"}</text>`;
      });
      const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
      svg += `<path d="${line}L${x(t1)},${H - B}L${x(t0)},${H - B}Z" class="area"/><path d="${line}" class="ln"/>`;
      if (now > t0 && now < t1) svg += `<line x1="${x(now)}" x2="${x(now)}" y1="${T}" y2="${H - B}" class="now"/>`;
      const iMin = vals.indexOf(Math.min(...vals)), iMax = vals.indexOf(Math.max(...vals));
      [[iMax, -8], [iMin, 16]].forEach(([i, dy]) => {
        svg += `<text x="${Math.min(Math.max(x(pts[i][0]), L + 14), W - R - 14)}" y="${y(pts[i][1]) + dy}" class="mm" text-anchor="middle">${f1(pts[i][1])}°</text>`;
      });
      pts.forEach((p) => {
        const d = new Date(p[0]);
        svg += `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="6" class="hit"><title>${d.toLocaleString("de-AT", { weekday: "short", hour: "2-digit", minute: "2-digit" })}: ${f1(p[1])} °C</title></circle>`;
      });
      body = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>`;
    }
    this.innerHTML = `<ha-card header="${esc(c.title)}"><div class="wrap">${body}</div><style>
        .wrap{padding:0 16px 16px}.grid{stroke:var(--divider-color);stroke-width:1}.zero{stroke:#42a5f5;stroke-dasharray:4 3}
        .ax{fill:var(--secondary-text-color);font-size:12px}.ln{fill:none;stroke:#ff7043;stroke-width:2.5;stroke-linejoin:round}
        .area{fill:#ff7043;opacity:.12}.now{stroke:var(--primary-text-color);stroke-width:1;stroke-dasharray:3 3;opacity:.6}
        .vs{fill:var(--primary-color);opacity:.10}.vst{fill:var(--secondary-text-color);font-size:11px}
        .mm{fill:var(--primary-text-color);font-size:12px;font-weight:600}.hit{fill:transparent}
        .empty{color:var(--secondary-text-color);padding:24px 0;font-size:15px}
      </style></ha-card>`;
  }

  getCardSize() {
    return 5;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-forecast-card")) {
  customElements.define("avarma-forecast-card", AvarmaForecastCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-forecast-card", name: "Avarma Temperaturprognose", description: "Stündliche Temperaturprognose einer Wetter-Entität als Kurve" });
}

// Parameter-Karte: Standard-Zeilen (Eingabefeld) und dahinter je ein Feld mit der Werkseinstellung,
// Überschrift „Werk (9 kW)“ in der Titelzeile über dieser Spalte.
class AvarmaParamCard extends HTMLElement {
  setConfig(config) {
    if (!config || !Array.isArray(config.entities)) throw new Error("entities fehlt");
    this._c = config;
    this._rows = null;
    this._build();
  }

  set hass(hass) {
    this._hass = hass;
    (this._rows || []).forEach((r) => { r.hass = hass; });
    this._werk();
  }

  // Werkseinstellung und Modell kommen aus den Attributen der Entität (Modell in den Optionen der Integration wählbar)
  _werk() {
    if (!this._hass || !this._werkEl) return;
    let modell = null;
    this._c.entities.forEach((e, i) => {
      const a = (this._hass.states[e.entity] || {}).attributes || {};
      if (!("werkseinstellung" in a)) return;
      const w = a.werkseinstellung;
      const t = w === null ? "aus" : String(w).replace(".", ",");
      if (this._werkEl[i].textContent !== t) this._werkEl[i].textContent = t;
      modell = modell || a.modell;
    });
    if (modell && this._kopfEl) {
      const h = `Werk<br>(${modell.replace(/[&<>"]/g, "")})`;
      if (this._kopfEl.innerHTML !== h) this._kopfEl.innerHTML = h;
    }
  }

  getCardSize() { return 1 + (this._c ? this._c.entities.length : 0); }

  async _build() {
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    const c = this._c;
    this.innerHTML = `<ha-card><div class="kopf"><div class="titel">${esc(c.title || "")}</div><div class="werkkopf">${esc(c.werk_title || "Werk (9 kW)").replace(" ", "<br>")}</div></div>
      <div class="liste"></div><style>
      .kopf { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; padding: 24px 16px 12px; }
      .titel { font-size: var(--ha-card-header-font-size, 24px); line-height: 1.3; color: var(--ha-card-header-color, var(--primary-text-color)); }
      .werkkopf { width: 64px; flex: none; text-align: center; font-size: 12px; line-height: 1.3; white-space: nowrap; color: var(--secondary-text-color); }
      .liste { padding: 0 16px 16px; }
      .zeile { display: flex; align-items: center; gap: 8px; }
      .zeile + .zeile { margin-top: 8px; }
      .ent { flex: 1; min-width: 0; }
      .werk { width: 64px; flex: none; box-sizing: border-box; height: 56px; display: flex; align-items: center; justify-content: flex-end;
        padding: 0 12px; border-radius: 4px 4px 0 0; background: var(--mdc-text-field-fill-color, rgba(127,127,127,.12));
        border-bottom: 1px dashed rgba(127,127,127,.35); color: var(--disabled-text-color, rgba(127,127,127,.6)); font-size: 16px; opacity: .75; }
      </style></ha-card>`;
    const helpers = await window.loadCardHelpers();
    const liste = this.querySelector(".liste");
    this._rows = [];
    this._werkEl = [];
    this._kopfEl = this.querySelector(".werkkopf");
    for (const e of c.entities) {
      const row = helpers.createRowElement({ entity: e.entity, name: e.name });
      if (this._hass) row.hass = this._hass;
      this._rows.push(row);
      const z = document.createElement("div");
      z.className = "zeile";
      const ent = document.createElement("div");
      ent.className = "ent";
      ent.appendChild(row);
      const w = document.createElement("div");
      w.className = "werk";
      w.textContent = e.werk ?? "–";
      this._werkEl.push(w);
      z.append(ent, w);
      liste.appendChild(z);
    }
    this._werk();
    this._ausrichten(0);
    if (!this._ro && window.ResizeObserver) {
      this._ro = new ResizeObserver(() => this._ausrichten(0));
      this._ro.observe(this);
    }
  }

  // Werk-Feld genau auf Höhe und Größe des Eingabefelds der Zeile legen (das liegt tief im Shadow-DOM)
  _ausrichten(versuch) {
    const suche = (el, d = 0) => {
      if (!el || d > 6) return null;
      const r = el.shadowRoot;
      if (r) {
        const f = r.querySelector("ha-input, ha-textfield, ha-select, ha-slider");
        if (f) return f;
        for (const k of r.querySelectorAll("*")) { const t = suche(k, d + 1); if (t) return t; }
      }
      return null;
    };
    let fehlt = false;
    this.querySelectorAll(".zeile").forEach((z, i) => {
      const feld = suche(this._rows[i]);
      const w = z.querySelector(".werk");
      const fr = feld && feld.getBoundingClientRect();
      if (!fr || !fr.height) { fehlt = true; return; }
      const zr = z.getBoundingClientRect();
      z.style.alignItems = "flex-start";
      w.style.marginTop = `${Math.round(fr.top - zr.top)}px`;
      w.style.height = `${Math.round(fr.height)}px`;
    });
    if (fehlt && versuch < 30) setTimeout(() => this._ausrichten(versuch + 1), 200);
  }
}
if (!customElements.get("avarma-param-card")) {
  customElements.define("avarma-param-card", AvarmaParamCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-param-card", name: "Avarma Parameter", description: "Parameter mit Werkseinstellung daneben" });
}

// ---------------------------------------------------------------- Kältekreis-Ampel
// rows: [{name, formel, a, b?, unit, dec?, zone:[rot<, gelb<, grün bis, gelb bis], soll?: {entity, lo, hi, r_lo, r_hi},
//         skala?: [min, max], text?: "Richtwert"}]; Zahlen in zone dürfen {entity, add} sein (z. B. EEV-Mindestöffnung P64).
class AvarmaAmpelCard extends HTMLElement {
  _root() {  // eigener Schattenbaum: Stile bleiben in der Karte (sonst greifen z. B. .row-Regeln der Nachbarkarte)
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    this._c = { title: "Kältekreis-Ampel", rows: [], ...config };
    this._key = null;
  }

  set hass(hass) {
    const c = this._c;
    const num = (e) => { const s = hass.states[e]; const v = parseFloat(s && s.state); return isNaN(v) ? null : v; };
    const z = (x) => {  // Grenze fest oder aus Entitäten: {entity, minus?, add?}
      if (!x || typeof x !== "object") return x;
      const e = num(x.entity), m = x.minus ? num(x.minus) : 0;
      return e === null || m === null ? null : e - m + (x.add || 0);
    };
    const run = !c.running || (hass.states[c.running] && hass.states[c.running].state === "on");
    const zs = c.zeit && hass.states[c.zeit], heute = (zs && zs.attributes && zs.attributes.heute) || null;
    const zl = !run && zs && zs.attributes && zs.attributes.zuletzt;  // Stillstand: letzte Werte aus ruhigem Betrieb
    const alt = zl && zl.werte ? zl : null;
    const rows = c.rows.map((r) => {
      const a = num(r.a), b = r.b ? num(r.b) : 0;
      let v = a === null || b === null ? null : a - b;
      if (alt && r.key) v = alt.werte[r.key] ?? null;
      // fehlt ein Grenzwert (Entität nicht verfügbar), gilt die Seite als offen statt alles rot zu färben
      let zone = (r.zone || []).map(z).map((x, i) => (x === null ? (i < 2 ? -1e9 : 1e9) : x)), soll = null, param = null, text = r.text || "";
      if (r.soll) {
        soll = alt && alt.soll != null ? alt.soll : num(r.soll.entity);
        const st = hass.states[r.soll.entity];
        param = alt && alt.parameter ? alt.parameter : st && st.attributes && st.attributes.parameter;
        if (soll !== null) zone = [soll + r.soll.r_lo, soll + r.soll.lo, soll + r.soll.hi, soll + r.soll.r_hi];
        text = soll === null ? "Soll unbekannt" : `Soll ${this._f(soll, 1)} K${param ? ` (${param})` : ""}`;
        r = { ...r, sub: `${this._f(r.soll.lo, 0, true)} … ${this._f(r.soll.hi, 0, true)} K um das Soll` };
      }
      return { ...r, v, zone, text, zt: heute && r.key ? heute[r.key] || null : undefined };
    });
    const key = JSON.stringify([run, alt && alt.zeit, rows.map((r) => [r.v, r.zone, r.text, r.zt])]);
    if (key === this._key) return;
    this._key = key;
    this._render(run, rows, alt);
  }

  _f(v, dec, sign) {
    const s = v.toLocaleString("de-AT", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return sign && v > 0 ? "+" + s : s.replace("-", "−");
  }

  _zeit(r) {
    const z = r.zt;
    if (!z || !z.min_gesamt) return "Heute: noch keine Werte aus ruhigem Betrieb";
    const m = (x) => (x >= 60 ? `${Math.floor(x / 60)} h ${String(x % 60).padStart(2, "0")} min` : `${x} min`);
    const teil = (k, wort) => (z[`${k}_min`] || z[`${k}_mal`]
      ? `<span class="${k}">${wort} ${m(z[`${k}_min`])} (${z[`${k}_mal`]}×${z[`${k}_laengste_min`] ? `, längstens ${m(z[`${k}_laengste_min`])}` : ""})</span>`
      : "");
    const unten = r.wort_unter || "darunter", oben = r.wort_ueber || "darüber";
    const t = [teil("unter", unten), teil("ueber", oben)].filter(Boolean).join(" · ");
    return `Heute <b>${z.im_prozent} %</b> im Bereich (von ${m(z.min_gesamt)})${t ? " · " + t : " · nie daneben"}`;
  }

  _farbe(v, [g1, y1, y2, r2]) {
    if (v === null) return "grau";
    if (v < g1) return "rot";
    if (v < y1) return "gelb";
    if (v <= y2) return "gruen";
    if (v <= r2) return "gelb";
    return "rot";
  }

  _skala(r) {
    if (r.skala) return r.skala;
    const p = r.zone.filter((x) => x !== null && Math.abs(x) < 1e6);
    let lo = Math.min(...p), hi = Math.max(...p);
    const pad = Math.max((hi - lo) * 0.3, 1);
    return [lo - pad, hi + pad];
  }

  _bar(r, farbe) {
    const [lo, hi] = this._skala(r), w = (x) => Math.min(100, Math.max(0, ((x - lo) / (hi - lo)) * 100));
    const [g1, y1, y2, r2] = r.zone.map((x) => (x === null ? NaN : x));
    const segs = [[lo, g1, "rot"], [g1, y1, "gelb"], [y1, y2, "gruen"], [y2, r2, "gelb"], [r2, hi, "rot"]]
      .filter(([a, b]) => !isNaN(a) && !isNaN(b) && b > a)
      .map(([a, b, k]) => `<i class="z ${k}" style="left:${w(a)}%;width:${w(b) - w(a)}%"></i>`).join("");
    const m = r.v === null ? "" : `<b class="mk ${farbe}" style="left:${w(r.v)}%"></b>`;
    return `<div class="bar">${segs}${m}</div>`;
  }

  _render(run, rows, alt) {
    const zeigen = run || !!alt;
    const body = rows.map((r) => {
      const farbe = zeigen ? this._farbe(r.v, r.zone) : "grau";
      const ist = !zeigen || r.v === null ? "–" : `${this._f(r.v, r.dec === undefined ? 1 : r.dec)}<small>${r.unit ? " " + r.unit : ""}</small>`;
      return `<div class="row">
        <div class="kw"><div class="n">${r.name}</div><div class="fo">${r.formel || ""}</div></div>
        <div class="ist">${ist}</div>
        <div class="dot ${farbe}"></div>
        <div class="rw"><div>${r.text}</div>${r.sub ? `<div class="fo">${r.sub}</div>` : ""}</div>
        <div class="bw">${zeigen ? this._bar(r, farbe) : ""}</div>
        ${r.zt === undefined ? "" : `<div class="zt">${this._zeit(r)}</div>`}
      </div>`;
    }).join("");
    const info = run ? "" : alt
      ? `<div class="info"><ha-icon icon="mdi:pause-circle-outline"></ha-icon>Der Kompressor steht – angezeigt werden die letzten Werte aus ruhigem Betrieb (${alt.zeit}).</div>`
      : `<div class="info"><ha-icon icon="mdi:information-outline"></ha-icon>Der Kompressor steht – die Kennwerte sind nur im Betrieb aussagekräftig.</div>`;
    this._root().innerHTML = `<ha-card header="${this._c.title}"><div class="wrap${!run && alt ? " alt" : ""}">${info}
      <div class="head"><span>Kennwert <small>(Display-Name, unserer in Klammern)</small></span><span class="r">aktuell</span><span></span><span>Richtwert</span></div>
      ${body}
      <div class="leg"><span><i class="dot gruen"></i>im Richtwert</span><span><i class="dot gelb"></i>auffällig, beobachten</span><span><i class="dot rot"></i>deutlich daneben</span></div>
      <div class="note">${this._c.note || ""}</div>
      <details class="erk"><summary>So liest du die Ampel</summary><div class="in">
        <p><b>Kennwert:</b> fett der Name, klein darunter die Formel – mit den Kürzeln vom Display der WP und unseren Namen in Klammern.</p>
        <p><b>Aktuell</b> ist der Wert jetzt, der <b>Punkt</b> zeigt, ob er im Richtbereich liegt (grün), knapp daneben (gelb) oder deutlich daneben (rot). Der <b>Balken</b> darunter zeigt den ganzen Bereich: grün = Richtbereich, gelb/rot = außerhalb; der Strich ist der aktuelle Wert.</p>
        <p><b>„Heute … im Bereich“</b> sagt, wie lange der Wert heute im ruhigen Betrieb im Richtbereich lag, wie oft er hinausging (erst ab 1 Minute) und wie lange höchstens. Gezählt wird am gleitenden 5-Minuten-Mittel – das normale Pendeln des Ventils um sein Soll ist so kein Ausreißer.</p>
        <p><b>Steht der Kompressor</b>, gleichen sich die Drücke an; dann zeigt die Ampel die letzten Werte aus ruhigem Betrieb mit Uhrzeit.</p>
        <p>Ein einzelner gelber oder roter Punkt ist kein Grund zur Sorge – erst wenn ein Wert über <b>Tage</b> oft daneben liegt (siehe Tabelle „Zeit im Richtbereich je Tag“), lohnt ein genauerer Blick.</p>
      </div></details></div>
      <style>
        ha-card{height:100%;box-sizing:border-box}
        .wrap{padding:0 16px 16px}
        .head,.row{display:grid;grid-template-columns:minmax(0,1fr) 118px 28px minmax(120px,190px);column-gap:14px;align-items:center}
        .head{font-size:13px;color:var(--secondary-text-color);padding:0 4px 6px;border-bottom:1px solid var(--divider-color)}
        .head small{font-size:12px}.head .r{text-align:right}
        .row{padding:10px 4px 8px;border-bottom:1px solid var(--divider-color);row-gap:6px}
        .n{font-size:16px;font-weight:600;color:var(--primary-text-color)}
        .fo{font-size:13px;color:var(--secondary-text-color);margin-top:2px}
        .ist{text-align:right;font-size:20px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
        .ist small{font-size:13px;font-weight:400;color:var(--secondary-text-color)}
        .rw{font-size:15px;color:var(--primary-text-color)}
        .dot{width:16px;height:16px;border-radius:50%;justify-self:center;box-shadow:0 0 8px currentColor}
        .dot.gruen{background:#43c45a;color:rgba(67,196,90,.55)}.dot.gelb{background:#f5c33b;color:rgba(245,195,59,.55)}
        .dot.rot{background:#ef5350;color:rgba(239,83,80,.55)}.dot.grau{background:#8a96a3;color:transparent}
        .bw,.zt{grid-column:1 / -1}
        .zt{font-size:12px;color:var(--secondary-text-color);margin-top:-2px}.zt b{color:var(--primary-text-color)}
        .zt .unter,.zt .ueber{color:var(--primary-text-color)}
        .bar{position:relative;height:6px;border-radius:3px;background:rgba(127,127,127,.18);overflow:visible}
        .z{position:absolute;top:0;height:100%;opacity:.45}.z.gruen{background:#43c45a}.z.gelb{background:#f5c33b}.z.rot{background:#ef5350}
        .z:first-child{border-radius:3px 0 0 3px}.z:last-of-type{border-radius:0 3px 3px 0}
        .mk{position:absolute;top:-4px;width:4px;height:14px;margin-left:-2px;border-radius:2px;background:var(--primary-text-color);box-shadow:0 0 0 2px var(--card-background-color,#000)}
        .leg{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:12px;font-size:14px;color:var(--secondary-text-color)}
        .leg .dot{display:inline-block;width:11px;height:11px;margin-right:6px;vertical-align:-1px;box-shadow:none}
        .note{margin-top:10px;font-size:13px;font-style:italic;color:var(--secondary-text-color)}
        .alt .row .ist,.alt .row .dot{opacity:.7}
        details.erk{margin-top:12px;border:1px solid var(--divider-color);border-radius:12px;padding:0 12px}
        details.erk summary{cursor:pointer;padding:10px 0;font-size:14px;font-weight:600;color:var(--primary-text-color);list-style:none;display:flex;align-items:center;gap:8px}
        details.erk summary::-webkit-details-marker{display:none}
        details.erk summary::before{content:"▸";transition:transform .15s;display:inline-block}
        details.erk[open] summary::before{transform:rotate(90deg)}
        details.erk .in{font-size:13px;line-height:1.5;color:var(--secondary-text-color);padding-bottom:10px}
        details.erk .in b{color:var(--primary-text-color)}details.erk .in p{margin:0 0 8px}details.erk .in ul{margin:0 0 8px;padding-left:18px}
        .info{display:flex;gap:8px;align-items:center;margin-bottom:10px;padding:8px 12px;border-radius:10px;background:rgba(127,127,127,.12);font-size:14px}
        @media (max-width:600px){.head,.row{grid-template-columns:minmax(0,1fr) 100px 22px}.head span:last-child{display:none}
          .rw{grid-column:1 / -1;font-size:13px;color:var(--secondary-text-color)}.rw .fo{display:inline;margin-left:6px}.ist{font-size:17px}}
      </style></ha-card>`;
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-ampel-card")) {
  customElements.define("avarma-ampel-card", AvarmaAmpelCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-ampel-card", name: "Avarma Kältekreis-Ampel", description: "Kennwerte des Kältekreises mit Richtwert und Ampel" });
}

// ---------------------------------------------------------------- COP-Kachel netto | brutto
// Sieht aus wie eine senkrechte Kachel; die Wertzeile ist geteilt: links netto (Abtauen abgezogen), rechts brutto.
// Ohne Attribut `ohne_abtau_abzug` (Option aus) zeigt sie nur den Wert wie eine normale Kachel.
class AvarmaCopCard extends HTMLElement {
  _root() {  // eigener Schattenbaum: Stile bleiben in der Karte (sonst greifen z. B. .row-Regeln der Nachbarkarte)
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = { name: "COP", icon: "mdi:approximately-equal", ...config };
    this._key = null;
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    const num = (v) => { const x = parseFloat(v); return isNaN(x) ? null : x; };
    const netto = s ? num(s.state) : null, brutto = s && s.attributes ? num(s.attributes.ohne_abtau_abzug) : null;
    const key = JSON.stringify([netto, brutto, s && s.state]);
    if (key === this._key) return;
    this._key = key;
    const f = (v) => (v === null ? "–" : v.toLocaleString("de-AT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const wert = brutto === null
      ? `<div class="w">${s && netto === null ? s.state : f(netto)}</div>`
      : `<div class="w geteilt"><span title="netto: Wärmeentzug beim Abtauen abgezogen"><b>${f(netto)}</b><small>netto</small></span><i></i>` +
        `<span title="brutto: wie Zähler/Display, ohne Abzug"><b>${f(brutto)}</b><small>brutto</small></span></div>`;
    this._root().innerHTML = `<ha-card><div class="k">
        <ha-icon icon="${this._c.icon}"></ha-icon><div class="n">${this._c.name}</div>${wert}</div>
      <style>
        ha-card{height:100%;cursor:pointer}
        .k{height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px 8px;text-align:center}
        ha-icon{--mdc-icon-size:24px;color:var(--tile-color,var(--state-icon-color));margin-bottom:4px}
        ha-card{overflow:hidden}
        .n{font-size:var(--ha-font-size-m,14px);font-weight:var(--ha-font-weight-medium,500);color:var(--primary-text-color);
           white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;line-height:1.4}
        .w{font-size:var(--ha-font-size-s,12px);color:var(--secondary-text-color);line-height:1.5;white-space:nowrap;max-width:100%}
        .geteilt{display:grid;grid-template-columns:1fr 1px 1fr;align-items:center;column-gap:8px;width:100%;margin-top:2px}
        .geteilt span{display:flex;flex-direction:column;align-items:center;min-width:0;line-height:1.2}
        .geteilt b{font-weight:600;color:var(--primary-text-color);font-size:var(--ha-font-size-m,14px)}
        .geteilt small{font-size:11px;color:var(--secondary-text-color)}
        .geteilt i{width:1px;height:26px;background:var(--divider-color,rgba(127,127,127,.4))}
      </style></ha-card>`;
    this._root().querySelector("ha-card").onclick = () =>
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._c.entity } }));
  }

  getCardSize() {
    return 2;
  }

  getGridOptions() {
    return { columns: 3, rows: 2 };
  }
}

if (!customElements.get("avarma-cop-card")) {
  customElements.define("avarma-cop-card", AvarmaCopCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-cop-card", name: "Avarma COP netto | brutto", description: "COP/JAZ mit und ohne Abzug des Abtauens" });
}

// ---------------------------------------------------------------- Energie-Kachel mit automatischer Einheit
// Sieht aus wie eine senkrechte Kachel. kWh-Werte ab 1.000 als MWh, damit sie in schmale Kacheln passen;
// Nachkommastellen nach Größe (unter 100: 2, unter 1.000: 1; MWh: 2, ab 10 MWh: 1).
function avEnergie(v, unit) {
  const fmt = (x, d) => x.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
  let kwh = unit === "Wh" ? v / 1000 : unit === "MWh" ? v * 1000 : v;
  // ab 999,95 würde „1.000,0 kWh“ gerundet – dann schon MWh
  if (Math.abs(kwh) >= 999.95) { const m = kwh / 1000; return `${fmt(m, Math.abs(m) >= 10 ? 1 : 2)} MWh`; }
  return `${fmt(kwh, Math.abs(kwh) >= 100 ? 1 : 2)} kWh`;
}

class AvarmaKachel extends HTMLElement {
  _root() {  // eigener Schattenbaum: Stile bleiben in der Karte (sonst greifen z. B. .row-Regeln der Nachbarkarte)
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = { ...config };
    this._key = null;
  }

  set hass(hass) {
    const s = hass.states[this._c.entity];
    const a = (s && s.attributes) || {};
    const v = s ? parseFloat(s.state) : NaN;
    const unit = a.unit_of_measurement;
    let txt;
    if (!s) txt = "nicht verfügbar";
    else if (isNaN(v)) txt = hass.formatEntityState ? hass.formatEntityState(s) : s.state;
    else if (["kWh", "Wh", "MWh"].includes(unit)) txt = avEnergie(v, unit);
    else txt = hass.formatEntityState ? hass.formatEntityState(s) : `${s.state} ${unit || ""}`;
    const name = this._c.name || a.friendly_name || this._c.entity;
    const icon = this._c.icon || a.icon || "mdi:lightning-bolt";
    const key = JSON.stringify([txt, name, icon]);
    if (key === this._key) return;
    this._key = key;
    this._root().innerHTML = `<ha-card><div class="k"><ha-icon icon="${icon}"></ha-icon><div class="n">${name}</div><div class="w">${txt}</div></div>
      <style>
        ha-card{height:100%;cursor:pointer;overflow:hidden}
        .k{height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:10px 8px;text-align:center}
        ha-icon{--mdc-icon-size:24px;color:var(--tile-color,var(--state-icon-color));margin-bottom:8px}
        .n,.w{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
        .n{font-size:var(--ha-font-size-m,14px);font-weight:var(--ha-font-weight-medium,500);color:var(--primary-text-color);line-height:1.4}
        .w{font-size:var(--ha-font-size-s,12px);color:var(--secondary-text-color);line-height:1.5}
      </style></ha-card>`;
    this._root().querySelector("ha-card").onclick = () =>
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._c.entity } }));
  }

  getCardSize() {
    return 2;
  }

  getGridOptions() {
    return { columns: 4, rows: 2 };
  }
}

if (!customElements.get("avarma-kachel")) {
  customElements.define("avarma-kachel", AvarmaKachel);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-kachel", name: "Avarma Energie-Kachel", description: "Kachel mit automatischer Einheit (kWh/MWh)" });
}

// ---------------------------------------------------------------- Kältemittel-Füllmenge (Vermutung)
// Liest den Sensor der Integration (Zustand + Attribute) und zeigt die Kriterien kompakt wie die Ampel.
class AvarmaFuellCard extends HTMLElement {
  _root() {  // eigener Schattenbaum: Stile bleiben in der Karte (sonst greifen z. B. .row-Regeln der Nachbarkarte)
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    this._c = { entity: "sensor.wp_kaltemittel_fullmenge_vermutung", title: "Kältemittel-Füllmenge (Hinweis)", ...config };
    this._key = null;
  }

  set hass(hass) {
    const s = hass.states[this._c.entity];
    const key = JSON.stringify(s ? [s.state, s.attributes] : null);
    if (key === this._key) return;
    this._key = key;
    this._render(s);
  }

  _z(v, d = 1) {
    return typeof v === "number" ? v.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−") : (v ?? "–");
  }

  _render(s) {
    const st = s ? s.state : "nicht verfügbar", a = (s && s.attributes) || {};
    const farbe = st === "unauffällig" ? "gruen" : st.startsWith("Tendenz") ? "gelb" : st.startsWith("Verdacht") ? "rot"
      : st.startsWith("Hinweis") ? "lila" : "grau";
    let body = "";
    if (Array.isArray(a.kriterien)) {
      const zeile = (k) => {
        const i = k.kennwert.indexOf(" (");
        const n = i > 0 ? k.kennwert.slice(0, i) : k.kennwert, sub = i > 0 ? k.kennwert.slice(i + 2).replace(")", "") : "";
        const [grenze, ...zusatz] = k.grenze.split(", ");  // Zusatzbedingung unter den Namen, die Spalte rechts ist schmal
        const pz = (k.einheit || "").startsWith("%");
        const w = `${this._z(k.wert, pz || (k.einheit || "") === "" ? 0 : 1)}${pz ? " %" : k.einheit ? " " + k.einheit : ""}`;
        return `<div class="row${k.erfuellt ? " an" : ""}">
          <div class="kw"><div class="n">${n}${k.an_th ? ` <span class="th" title="aus TH gerechnet (TH kommt aus dem Hochdruck Pd) – diese Zeichen hängen zusammen">TH</span>` : ""}</div>${sub ? `<div class="fo">${sub.replace(/</g, "&lt;")}</div>` : ""}${zusatz.length ? `<div class="fo">${zusatz.join(", ")}</div>` : ""}</div>
          <div class="v">${w}</div><span class="dot ${k.erfuellt ? "gelb" : "gruen"}" title="${k.erfuellt ? "Zeichen trifft zu" : "unauffällig"}"></span>
          <div class="g">${grenze.replace(/</g, "&lt;").replace(/ /g, "&nbsp;")}</div></div>`;
      };
      const grp = (r, icon) => {
        const ks = a.kriterien.filter((k) => k.richtung === r), n = ks.filter((k) => k.erfuellt).length;
        return `<div class="tab"><div class="gh"><span class="chip ${n >= 3 ? "rot" : n === 2 ? "gelb" : "gruen"}"><ha-icon icon="${icon}"></ha-icon>Zeichen für ${r} Kältemittel</span>
            <span class="cnt">${n} von ${ks.length}</span></div>
          <div class="kopf"><span>Kennwert</span><span class="r">Wert</span><span></span><span>auffällig ab</span></div>${ks.map(zeile).join("")}</div>`;
      };
      body = `<div class="sub">Median aus ${a.proben} min stabilem Betrieb (${a.seit} – ${a.letzte_probe}) · Kompressor ≥ 15 min an, 10 min kein Abtauen</div>
        ${grp("zu viel", "mdi:arrow-up-bold-circle-outline")}${grp("zu wenig", "mdi:arrow-down-bold-circle-outline")}
        <div class="anz">Die Einschätzung oben kommt aus <b>Unterkühlung und Überhitzung zusammen</b> (Median der Proben): Unterkühlung hoch und Überhitzung nicht hoch → Tendenz/Verdacht zu viel; Unterkühlung niedrig und Überhitzung hoch → zu wenig; beide hoch → das Ventil, nicht die Füllmenge. Die Zeichen oben dienen zum Nachvollziehen (<span class="th">TH</span> = aus TH gerechnet, hängen zusammen).<br><b>Nur ein Hinweis aus den Fühlerwerten – keine Messung.</b> Ein defekter oder falsch messender Fühler verfälscht ihn; sicher ist nur die Prüfung durch einen Fachbetrieb.</div>
        <details class="erk"><summary>So entsteht die Vermutung</summary><div class="in">
          <p>Die Menge Kältemittel lässt sich ohne Waage nicht messen. Sie zeigt sich aber im <b>Zusammenspiel</b> mehrerer Werte – einzeln sagt keiner viel, weil das Expansionsventil (EEV) die Überhitzung laufend nachregelt.</p>
          <p><b>Wie ein Kältetechniker liest:</b> Entscheidend ist das Paar <b>Unterkühlung / Überhitzung</b>. Unterkühlung hoch und Überhitzung niedrig oder normal = <b>zu viel</b>. Unterkühlung niedrig und Überhitzung hoch = <b>zu wenig</b>. <b>Beide hoch</b> (und das Ventil auf der Mindestöffnung) = es kommt zu wenig durchs Ventil, das Kältemittel staut sich davor – das ist <b>Drosselung</b> (Ventil, Filter, Engstelle), keine Überfüllung. Darum zählen Unterkühlung, Heißgas und Kondensation über Vorlauf nur als „zu viel“, wenn die Überhitzung höchstens 1 K über Soll liegt; bei „beide hoch“ zeigt die Karte „Hinweis: Ventil drosselt“.</p>
          <p><b>Zu viel Kältemittel</b> staut sich als Flüssigkeit im Wärmetauscher: Die <b>Unterkühlung</b> steigt, das Gas kommt fast „nass“ zum Verdichter (<b>Heißgas-Überhitzung</b> klein, <b>Überhitzung</b> unter Soll), die Kondensation liegt weit über dem Vorlauf und das Ventil drosselt bis zum <b>Anschlag</b> (P64), ohne die Überhitzung halten zu können.</p>
          <p><b>Zu wenig Kältemittel</b> (z. B. Leck): kaum Flüssigkeit im Wärmetauscher (<b>Unterkühlung</b> sehr klein), das Gas wird stark überhitzt (<b>Überhitzung</b> über Soll, <b>Heißgas-Überhitzung</b> groß) und das Ventil öffnet fast ganz, um noch genug Kältemittel durchzulassen.</p>
          <p>Bewertet wird der <b>Median der letzten 2 Stunden ruhigen Betriebs</b> (Kompressor ≥ 15 min an, 10 min nach dem Abtauen, Frequenz seit 10 min höchstens ± 4 Hz). Ändert sich die Frequenz, laufen Drücke und Temperaturen ein paar Minuten nach – diese Zeit zählt nicht. Beim Ventil zählen die 30 Minuten vor einem Abtauen nicht: Dann ist der Verdampfer vereist, und das Ventil geht oft von selbst auf die Mindestöffnung.</p>
          <p><b>Warum „TH“ markiert ist:</b> TH misst die WP nicht direkt, sie rechnet es aus dem Hochdruck Pd. Unterkühlung, Heißgas-Überhitzung und Kondensation über Vorlauf hängen alle an TH und bewegen sich gemeinsam. Bei echter Überfüllung tun sie das zu Recht (Flüssigkeit staut sich, Druck steigt) – sie zeigen aber auch gemeinsam aus, wenn nur Pd kurz danebenliegt. Darum zählen sie zusammen höchstens 2 Zeichen. Den Verlauf von Pd, TH und den anderen Rohwerten siehst du weiter unten unter „Rohwerte“.</p>
          <p><b>Was tun?</b> „Tendenz“: ein paar Tage beobachten, ob es bleibt. „Verdacht“ über mehrere Tage: Werte notieren (Screenshot dieser Karte und der Ampel) und mit dem Fachbetrieb sprechen. Am Kältekreis (R290, brennbar!) nur zertifizierte Fachbetriebe arbeiten lassen.</p>
        </div></details>
        ${(a.zustaende || []).map((z) => `<div class="hinweis">⚠️ ${z}</div>`).join("")}`;
    } else {
      body = `<div class="sub">${a.hinweis || ""} (${a.proben || 0} von ${a.proben_noetig || 30} Proben)</div>`;
    }
    this._root().innerHTML = `<ha-card header="${this._c.title}"><div class="wrap">
      <div class="st"><span class="dot ${farbe}"></span>${st}</div>${body}
      <div class="note">Nur eine Vermutung aus Temperaturen und Ventilstellung – kein Ersatz für Manometer und Waage beim Fachbetrieb. Arbeiten am Kältekreis (R290!) nur durch zertifizierte Fachbetriebe.</div></div>
      <style>
        ha-card{height:100%;box-sizing:border-box}
        .wrap{padding:0 16px 16px}
        .st{display:flex;align-items:center;gap:10px;font-size:20px;font-weight:600;margin-bottom:6px}
        .dot{width:16px;height:16px;border-radius:50%;flex:none;box-shadow:0 0 8px currentColor}
        .dot.gruen{background:#43c45a;color:rgba(67,196,90,.55)}.dot.gelb{background:#f5c33b;color:rgba(245,195,59,.55)}
        .dot.rot{background:#ef5350;color:rgba(239,83,80,.55)}.dot.grau{background:#8a96a3;color:transparent}.dot.lila{background:#9b59b6;color:rgba(155,89,182,.55)}
        .sub{font-size:13px;color:var(--secondary-text-color);margin-bottom:10px}
        .tab{border:1px solid var(--divider-color);border-radius:12px;overflow:hidden;margin-top:10px}
        .gh{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:rgba(127,127,127,.10)}
        .chip{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:600}
        .chip ha-icon{--mdc-icon-size:20px}.chip.gruen ha-icon{color:#43c45a}.chip.gelb ha-icon{color:#f5c33b}.chip.rot ha-icon{color:#ef5350}
        .cnt{font-size:13px;color:var(--secondary-text-color)}
        .kopf,.row{display:grid;grid-template-columns:minmax(0,1fr) 76px 22px 82px;column-gap:10px;align-items:center;padding:7px 12px}
        .kopf{font-size:12px;color:var(--secondary-text-color);border-bottom:1px solid var(--divider-color);padding-top:5px;padding-bottom:5px}
        .kopf .r,.v{text-align:right}
        .row{border-bottom:1px solid var(--divider-color)}.row:last-child{border-bottom:none}
        .row:nth-of-type(odd){background:rgba(127,127,127,.05)}
        .row.an{background:rgba(245,195,59,.14)}
        .n{font-size:15px;font-weight:500;color:var(--primary-text-color)}
        .fo{font-size:12px;color:var(--secondary-text-color);margin-top:1px}
        .v{font-size:15px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
        .row .dot{width:12px;height:12px;justify-self:center}
        .th{display:inline-block;font-size:10px;font-weight:600;line-height:1;padding:2px 4px;border-radius:4px;vertical-align:middle;
            color:var(--secondary-text-color);border:1px solid var(--divider-color,rgba(127,127,127,.4))}
        .g{font-size:13px;color:var(--secondary-text-color);white-space:nowrap}
        .anz{margin-top:10px;font-size:14px}
        details.erk{margin-top:12px;border:1px solid var(--divider-color);border-radius:12px;padding:0 12px}
        details.erk summary{cursor:pointer;padding:10px 0;font-size:14px;font-weight:600;color:var(--primary-text-color);list-style:none;display:flex;align-items:center;gap:8px}
        details.erk summary::-webkit-details-marker{display:none}
        details.erk summary::before{content:"▸";transition:transform .15s;display:inline-block}
        details.erk[open] summary::before{transform:rotate(90deg)}
        details.erk .in{font-size:13px;line-height:1.5;color:var(--secondary-text-color);padding-bottom:10px}
        details.erk .in b{color:var(--primary-text-color)}details.erk .in p{margin:0 0 8px}details.erk .in ul{margin:0 0 8px;padding-left:18px}

        .hinweis{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(245,195,59,.12);font-size:13px}
        .note{margin-top:10px;font-size:12px;font-style:italic;color:var(--secondary-text-color)}
      </style></ha-card>`;
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-fuell-card")) {
  customElements.define("avarma-fuell-card", AvarmaFuellCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-fuell-card", name: "Avarma Kältemittel-Füllmenge", description: "Vermutung zur Füllmenge mit allen Kriterien" });
}

// ---------------------------------------------------------------- Reihe: Karten nebeneinander, gleiche Höhe
// cards: Liste von Kartenkonfigurationen, breiten: CSS-Spalten (z. B. "5fr 7fr"); unter 900 px untereinander.
class AvarmaReihe extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config.cards)) throw new Error("cards fehlt");
    this._c = { breiten: config.cards.map(() => "1fr").join(" "), ...config };
    this._kids = null;
    this._bau();
  }

  async _bau() {
    const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
    const wrap = document.createElement("div");
    wrap.className = "reihe";
    this._kids = this._c.cards.map((cc) => {
      let el;
      if (helpers) el = helpers.createCardElement(cc);
      else { el = document.createElement(cc.type.replace("custom:", "")); el.setConfig(cc); }
      const z = document.createElement("div");
      z.className = "zelle";
      z.appendChild(el);
      wrap.appendChild(z);
      return el;
    });
    this.innerHTML = `<style>
      .reihe{display:grid;grid-template-columns:${this._c.breiten};gap:var(--ha-section-grid-row-gap,8px) 12px;align-items:stretch;height:100%}
      .zelle{min-width:0;display:flex;flex-direction:column}.zelle>*{flex:1 1 auto;display:block}
      @media (max-width:900px){.reihe{grid-template-columns:1fr}}
    </style>`;
    this.appendChild(wrap);
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    (this._kids || []).forEach((k) => (k.hass = hass));
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-reihe")) {
  customElements.define("avarma-reihe", AvarmaReihe);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-reihe", name: "Avarma Reihe", description: "Karten nebeneinander mit gleicher Höhe" });
}

// ---------------------------------------------------------------- Vorlauf-Tacho mit mitwandernden Bereichen
// Liest sensor.wp_vorlauf_soll_wirksam (Attribute: ist, zonen, skala, art, quelle, lage).
// modus "ist": TOut mit Zeiger, Farbbereiche relativ zum wirksamen Soll (blau/gelb/grün/rot).
// modus "soll": das wirksame Soll (OTC, P02, P03 oder P04) – der Name sagt, woher es kommt.
class AvarmaTachoCard extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = { modus: "ist", name: "TOut", ...config };
    this._key = null;
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    const a = (s && s.attributes) || {};
    const num = (v) => { const x = parseFloat(v); return isNaN(x) ? null : x; };
    const soll = s ? num(s.state) : null;
    const ist = this._c.modus === "ist" ? num(a.ist) : soll;
    const key = JSON.stringify([soll, ist, a.zonen, a.skala, a.art, a.quelle]);
    if (key === this._key) return;
    this._key = key;
    const FARBE = { blau: "#3fa9f5", gelb: "#fbc02d", gruen: "#43a047", rot: "#e5484d", orange: "#e5484d", neutral: "#8a8f98" };
    const [lo, hi] = a.skala || [10, 60];
    const pos = (v) => Math.min(Math.max((v - lo) / (hi - lo), 0), 1);
    const R = 80, CX = 100, CY = 100, W = 18;
    const pt = (f, r = R) => [CX - r * Math.cos(Math.PI * f), CY - r * Math.sin(Math.PI * f)];
    const bogen = (f0, f1, farbe) => {
      if (f1 - f0 <= 0.0005) return "";
      const [x0, y0] = pt(f0), [x1, y1] = pt(f1);
      return `<path d="M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}" stroke="${farbe}" stroke-width="${W}" fill="none"/>`;
    };
    let boegen = "";
    if (this._c.modus === "ist") {
      let f0 = 0;
      for (const [grenze, farbe] of a.zonen || [[null, "neutral"]]) {
        const f1 = grenze === null ? 1 : pos(grenze);
        boegen += bogen(f0, Math.max(f0, f1), FARBE[farbe] || FARBE.neutral);
        f0 = Math.max(f0, f1);
      }
    } else {
      boegen = bogen(0, 1, "var(--divider-color, rgba(127,127,127,.3))") + (soll === null ? "" : bogen(0, pos(soll), "var(--primary-color, #3fa9f5)"));
    }
    let zeiger = "";
    if (this._c.modus === "ist" && ist !== null) {
      const f = pos(ist), [x, y] = pt(f, R + W / 2 + 2), [xi, yi] = pt(f, R - W / 2 - 6);
      zeiger = `<line x1="${xi.toFixed(2)}" y1="${yi.toFixed(2)}" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="var(--primary-text-color)" stroke-width="4" stroke-linecap="round"/>`;
    }
    const fmt = (v) => (v === null ? "–" : v.toLocaleString("de-AT", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
    const name = this._c.modus === "soll"
      ? (a.art === "ww" ? "Soll Warmwasser (P04)" : a.art === "kuehlen" ? "Soll Kühlen (P03)"
        : (a.quelle || "").startsWith("Heizkurve") ? "Soll (Heizkurve)" : a.quelle ? "Soll (fest, P02)" : this._c.name)
      : this._c.name;
    const LAGE = { blau: "unter Einschaltpunkt", gelb: a.art === "kuehlen" ? "kühlt herunter" : "heizt auf", gruen: "im Regelbereich",
                   rot: a.art === "kuehlen" ? "über Einschaltpunkt" : "über Soll" };
    const unter = this._c.modus === "ist"
      ? (a.art === "ww" ? "Warmwasser – keine Bewertung" : a.lage ? LAGE[a.lage] || "" : "")
      : (a.art === "heizen" && a.hysterese_p06 != null ? `Hysterese P06 ${fmt(a.hysterese_p06)} K` : "");
    this._root().innerHTML = `<ha-card><div class="t">
        <svg viewBox="0 0 200 118" role="img" aria-label="${name}: ${fmt(ist)} °C">${boegen}${zeiger}
          <text x="100" y="96" text-anchor="middle" class="v">${fmt(ist)} °C</text></svg>
        <div class="n">${name}</div><div class="u">${unter}</div></div>
      <style>
        ha-card{height:100%;cursor:pointer;overflow:hidden}
        .t{height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px 12px 8px}
        svg{width:100%;max-width:260px;display:block}
        .v{font-size:26px;fill:var(--primary-text-color);font-family:inherit}
        .n{font-size:var(--ha-font-size-m,14px);color:var(--primary-text-color);margin-top:2px;text-align:center}
        .u{font-size:12px;color:var(--secondary-text-color);min-height:16px;text-align:center}
      </style></ha-card>`;
    this._root().querySelector("ha-card").onclick = () =>
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true,
        detail: { entityId: this._c.modus === "ist" && this._c.ist_entity ? this._c.ist_entity : this._c.entity } }));
  }

  getCardSize() {
    return 4;
  }

  getGridOptions() {
    return { columns: 6, rows: 4 };
  }
}

if (!customElements.get("avarma-tacho")) {
  customElements.define("avarma-tacho", AvarmaTachoCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-tacho", name: "Avarma Vorlauf-Tacho", description: "Vorlauf mit Regelbereich relativ zum wirksamen Soll" });
}

// ---------------------------------------------------------------- Zoom-Leiste für Zeitachsen (gemeinsam)
// Fenster ziehen = verschieben, Griffe links/rechts = Bereich ändern, ⟲ = ganzer Zeitraum. Die Karte braucht
// _spanne() → [t0, t1], _view ([a, b] oder null), _render() und _zeichnen() (nur das Diagramm neu, beim Ziehen).
const AV_ZOOM_HTML = `<div class="zl"><button class="zr" title="Ganzen Zeitraum zeigen">⟲</button><div class="zt"><div class="zw"><i class="zh l"></i><i class="zh r"></i></div></div></div>`;
const AV_ZOOM_CSS = `.zl{display:flex;align-items:center;gap:10px;margin:6px 0 2px}
  .zr{font:inherit;font-size:18px;line-height:1;width:32px;height:32px;border-radius:50%;border:none;background:none;color:var(--secondary-text-color);cursor:pointer}
  .zt{position:relative;flex:1;height:30px;border-radius:15px;background:rgba(127,127,127,.18)}
  .zw{position:absolute;top:0;height:100%;min-width:24px;border-radius:15px;background:rgba(210,210,210,.6);cursor:grab;touch-action:none}
  .zh{position:absolute;top:7px;width:6px;height:16px;border-left:2px solid #fff;border-right:2px solid #fff;cursor:ew-resize;padding:0 4px;margin:0 -4px}
  .zh.l{left:10px}.zh.r{right:10px}`;
function avViewX(view, L, W, R) {  // Zeit → x im gerade gezeigten Bereich
  const [a, b] = view;
  return (t) => L + ((t - a) / (b - a)) * (W - L - R);
}
function avTicks(view, x, T, B, cls) {  // Zeitstriche passend zur Zoomstufe
  const [a, b] = view, sp = b - a;
  const st = sp <= 2 * 3600 ? 900 : sp <= 4 * 3600 ? 1800 : sp <= 8 * 3600 ? 3600 : sp <= 14 * 3600 ? 7200 : 10800;
  let s = "";
  for (let t = Math.ceil(a / st) * st; t <= b; t += st) {
    const d = new Date(t * 1000);
    s += `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${B}" class="${cls}"/><text x="${x(t)}" y="${B + 16}" class="ax" text-anchor="middle">${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}</text>`;
  }
  return s;
}
function avZoomBinden(root, card) {
  const zt = root.querySelector(".zt"), zw = root.querySelector(".zw");
  if (!zt) return;
  const setz = () => {
    const [t0, t1] = card._spanne(), [a, b] = card._view || [t0, t1];
    zw.style.left = ((a - t0) / (t1 - t0)) * 100 + "%";
    zw.style.width = ((b - a) / (t1 - t0)) * 100 + "%";
  };
  setz();
  root.querySelector(".zr").onclick = () => { card._view = null; card._render(); };
  let modus = null, x0 = 0, v0 = null, plan = false;
  zw.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    modus = ev.target.classList.contains("l") ? "l" : ev.target.classList.contains("r") ? "r" : "m";
    x0 = ev.clientX;
    const [t0, t1] = card._spanne();
    v0 = (card._view || [t0, t1]).slice();
    if (zw.setPointerCapture) zw.setPointerCapture(ev.pointerId);
  });
  zw.addEventListener("pointermove", (ev) => {
    if (!modus) return;
    const [t0, t1] = card._spanne(), dt = ((ev.clientX - x0) / zt.getBoundingClientRect().width) * (t1 - t0), min = 1800;
    let [a, b] = v0;
    if (modus === "m") { a += dt; b += dt; if (a < t0) { b += t0 - a; a = t0; } if (b > t1) { a -= b - t1; b = t1; } }
    else if (modus === "l") a = Math.min(Math.max(t0, a + dt), b - min);
    else b = Math.max(Math.min(t1, b + dt), a + min);
    card._view = [a, b];
    setz();
    if (!plan) { plan = true; requestAnimationFrame(() => { plan = false; card._zeichnen(); }); }
  });
  const los = () => { if (modus) { modus = null; card._render(); } };
  zw.addEventListener("pointerup", los);
  zw.addEventListener("pointercancel", los);
}
// Füllmengen-Anzeige je Momentaufnahme: Median der letzten 30 min, Unterkühlung und Überhitzung nur zusammen
// (+1 eher zu viel, +2 zu viel, −1 eher zu wenig, −2 zu wenig; beide hoch = Ventil drosselt = 0).
const AV_FUELL = { passt: ["#43a047", "unauffällig"], eher_viel: ["#f5c33b", "Tendenz: eher zu viel"], viel: ["#e5484d", "Verdacht: zu viel"],
  eher_wenig: ["#8ec5f5", "Tendenz: eher zu wenig"], wenig: ["#2f6fd6", "Verdacht: zu wenig"], kurz: ["#9aa5b1", "noch zu wenig Daten"] };
function avFuellIndex(sc, sh) {
  const a = (sc - 6) / 4, erlaubt = sh <= 1 ? 3 : 3 - (sh - 1) * 1.5, wenig = Math.min(-a, (sh - 1) / 3), viel = Math.min(a, erlaubt);
  const f = Math.max(-2.5, Math.min(2.5, viel > 0 ? viel : wenig > 0 ? -wenig : 0));
  return { f, st: f >= 2 ? "viel" : f >= 1 ? "eher_viel" : f <= -2 ? "wenig" : f <= -1 ? "eher_wenig" : "passt" };
}
function avFuellAnzeige(P) {
  const med = (l) => { const x = [...l].sort((a, b) => a - b); return x[x.length >> 1]; };
  let j0 = 0;
  return P.map((p) => {
    while (P[j0] && P[j0][0] <= p[0] - 1800) j0++;
    const w = []; for (let j = j0; j < P.length && P[j][0] <= p[0]; j++) w.push(P[j]);
    if (w.length < 4) return { t: p[0], f: null, st: "kurz", n: w.length };
    const sc = med(w.map((q) => q[7])), sh = med(w.map((q) => q[9]));
    return { t: p[0], ...avFuellIndex(sc, sh), sc, sh, n: w.length };
  });
}
function avDoppelZoom(svgEl, card, W, L, R) {  // Doppelklick / Doppeltippen: 1 Stunde um diese Stelle
  const hin = (clientX) => {
    if (card._view) { card._view = null; card._render(); return; }  // schon hineingezoomt → wieder alles
    const r = svgEl.getBoundingClientRect(), cx = ((clientX - r.left) / r.width) * W;
    if (cx < L || cx > W - R) return;
    const [t0, t1] = card._spanne(), [a, b] = card._view || [t0, t1];
    const t = a + ((cx - L) / (W - L - R)) * (b - a);
    let von = t - 1800, bis = t + 1800;
    if (von < t0) { bis += t0 - von; von = t0; }
    if (bis > t1) { von -= bis - t1; bis = t1; }
    card._view = [Math.max(t0, von), bis];
    card._render();
  };
  svgEl.addEventListener("dblclick", (ev) => { ev.preventDefault(); hin(ev.clientX); });
  let letzt = 0;
  svgEl.addEventListener("touchend", (ev) => {
    const j = Date.now();
    if (j - letzt < 350 && ev.changedTouches && ev.changedTouches[0]) { ev.preventDefault(); hin(ev.changedTouches[0].clientX); letzt = 0; }
    else letzt = j;
  });
}
function avZoomAuf(card, von, bis) {  // auf einen Abschnitt springen (± 30 min Rand)
  const [t0, t1] = card._spanne(), rand = Math.max(1800, (bis - von) / 2);
  card._view = [Math.max(t0, von - rand), Math.min(t1, bis + rand)];
  card._render();
}

// ---------------------------------------------------------------- Füllmenge: Momentaufnahmen übereinander
// Liest sensor.wp_kaltemittel_fullmenge_momentaufnahmen (Attribute grenzen, punkte). Jeder Kennwert ist auf seine eigenen
// Grenzen umgerechnet: +1 = Grenze „zu viel“, −1 = Grenze „zu wenig“, 0 = Mitte – so passen K und Ventilschritte auf eine Skala.
class AvarmaFuellVerlaufCard extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = { title: "Kältemittel-Füllmenge – Hinweis (24 h)", ...config };
    this._det = false;  // einfache Ansicht: eine Linie; Details: die fünf Einzelwerte
    this._hist = null;
    this._key = null;
    this._an = new Set(["sc", "sh", "eev"]);  // standardmäßig sichtbar; Heißgas und TH − TOut zuschaltbar
  }

  set hass(hass) {
    this._hass = hass;
    if (this._c.kompressor && (!this._geholt || Date.now() - this._geholt > 300000)) this._holen();
    const s = hass.states[this._c.entity];
    const a = (s && s.attributes) || {};
    const pts = Array.isArray(a.punkte) ? a.punkte : [];
    const key = pts.length ? pts.length + ":" + pts[pts.length - 1][0] : "leer";
    if (key === this._key) return;
    this._key = key;
    this._pts = pts;
    this._g = a.grenzen || {};
    this._mitte = a.eev_mitte;
    this._render();
  }

  async _holen() {  // Kompressor, Abtauen, Ölrückführung und Hz – um die Lücken zu begründen
    this._geholt = Date.now();
    const c = this._c, ids = [c.kompressor, c.abtauen, c.oel, c.hz].filter(Boolean);
    const ende = new Date(), start = new Date(ende.getTime() - 25 * 3600000);
    try {
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: ende.toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false });
      const h = {};
      for (const id of ids) h[id] = ((res && res[id]) || []).map((x) => [x.lu !== undefined ? x.lu : Date.parse(x.last_updated || x.last_changed) / 1000, x.s !== undefined ? x.s : x.state]);
      this._hist = h;
      this._key = null;
      if (this._pts) this._render();
    } catch (e) { /* ohne Verlauf bleiben die Lücken einfach schraffiert */ }
  }

  _grund(t) {  // warum zu diesem Zeitpunkt keine Momentaufnahme
    const c = this._c, h = this._hist;
    const wert = (id, tt) => { const p = h[id] || []; let lo = 0, hi = p.length - 1, i = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (p[m][0] <= tt) { i = m; lo = m + 1; } else hi = m - 1; } return i < 0 ? null : p[i]; };
    const k = wert(c.kompressor, t);
    if (!k || k[1] !== "on") return "aus";
    if (c.abtauen && (wert(c.abtauen, t) || [])[1] === "on") return "abtauen";
    if (c.oel && (wert(c.oel, t) || [])[1] === "on") return "oel";
    if (t - k[0] < 900) return "anlauf";
    for (const id of [c.abtauen, c.oel].filter(Boolean)) {
      const e = wert(id, t);
      if (e && e[1] !== "on" && t - e[0] < 600) return "nach_abtauen";
    }
    if (c.hz) {
      const p = h[c.hz] || [], vs = [];
      let lo = 0, hi = p.length;  // erster Eintrag ab t − 600 (binäre Suche – läuft bei jedem Zoom-Schritt für 24 h je Minute)
      while (lo < hi) { const m = (lo + hi) >> 1; if (p[m][0] < t - 600) lo = m + 1; else hi = m; }
      for (let i = lo; i < p.length && p[i][0] <= t; i++) { const v = parseFloat(p[i][1]); if (!isNaN(v)) vs.push(v); }
      const vor = wert(c.hz, t - 600); if (vor) { const v = parseFloat(vor[1]); if (!isNaN(v)) vs.push(v); }
      if (vs.length && Math.max(...vs) - Math.min(...vs) > 4) return "frequenz";
    }
    return "sonst";
  }

  _anzeige() {
    return avFuellAnzeige(this._pts || []);
  }

  // Einfache Ansicht: große Antwort mit Skala, darunter ein Kästchen je Stunde
  _einfach() {
    const P = this._pts || [], anz = this._anzeige(), med = (l) => { const x = [...l].sort((p, q) => p - q); return x[x.length >> 1]; };
    const z = (v, d = 1) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("de-AT", { minimumFractionDigits: d, maximumFractionDigits: d }));
    const letzte = P.slice(-40);  // ≈ die letzten 2 Stunden bewerteter Lauf
    const jetzt = letzte.length >= 8 ? { sc: med(letzte.map((p) => p[7])), sh: med(letzte.map((p) => p[9])) } : null;
    const u = jetzt ? avFuellIndex(jetzt.sc, jetzt.sh) : null;
    const TXT = { passt: ["✓", "Unauffällig – kein Hinweis auf eine falsche Füllmenge"], eher_viel: ["↑", "Tendenz: eher zu viel Kältemittel"],
                  viel: ["↑", "Verdacht: zu viel Kältemittel"], eher_wenig: ["↓", "Tendenz: eher zu wenig Kältemittel"], wenig: ["↓", "Verdacht: zu wenig Kältemittel"] };
    const F = AV_FUELL, kopf = u ? TXT[u.st] : ["…", "Noch zu wenig Daten"], farbe = u ? F[u.st][0] : "#8a96a3";
    const pos = u ? ((u.f + 2.5) / 5) * 100 : 50;
    // Stunden: volle Uhrstunden, die letzte ist die laufende
    const ende = Math.floor(Date.now() / 3600000) * 3600 + 3600, GT = { aus: "WP aus", abtauen: "Abtauen", oel: "Ölrückführung", anlauf: "Anlauf nach Start",
      nach_abtauen: "nach Abtauen", frequenz: "Frequenzwechsel", sonst: "keine Daten" };
    let kacheln = "", n = 0, gut = 0;
    const stunden = [];
    for (let h = ende - 24 * 3600; h < ende; h += 3600) {
      const l = anz.filter((a) => a.t >= h && a.t < h + 3600 && a.f !== null), d = new Date(h * 1000), hh = String(d.getHours()).padStart(2, "0");
      let st = null, info;
      if (l.length >= 2) {
        const f = med(l.map((a) => a.f));
        st = f >= 2 ? "viel" : f >= 1 ? "eher_viel" : f <= -2 ? "wenig" : f <= -1 ? "eher_wenig" : "passt";
        n++; if (st === "passt") gut++;
        info = `${F[st][1]} · ${l.length * 3} min bewertet · Unterkühlung ${z(med(l.map((a) => a.sc)))} K · Überhitzung ${z(med(l.map((a) => a.sh)))} K über Soll`;
      } else {
        const g = {};
        if (this._hist) for (let t = h; t < Math.min(h + 3600, Date.now() / 1000); t += 60) { const r = this._grund(t); g[r] = (g[r] || 0) + 1; }
        const top = Object.entries(g).sort((x1, x2) => x2[1] - x1[1])[0];
        info = "nicht bewertbar" + (top ? ` – meist ${GT[top[0]]}` : "");
      }
      stunden.push(h);
      kacheln += `<button class="std" data-h="${h}" data-i="${hh}:00–${hh}:59 · ${info}" style="background:${st ? F[st][0] : "rgba(140,150,160,.22)"}">${st ? TXT[st][0] : ""}</button>`;
    }
    const achse = stunden.map((h) => { const d = new Date(h * 1000).getHours(); return `<span>${d % 3 === 0 ? String(d).padStart(2, "0") : ""}</span>`; }).join("");
    this._root().innerHTML = `<ha-card header="${this._c.title}"><div class="ew">
      <div class="antw"><span class="ic" style="background:${farbe}">${kopf[0]}</span><div><div class="gr1">${kopf[1]}</div>
        <div class="kl">${jetzt ? `Unterkühlung ${z(jetzt.sc)} K · Überhitzung ${z(jetzt.sh)} K über Soll (Median der letzten ~2 h ruhigen Laufs)` : "Wird nach etwa 30 Minuten ruhigem Lauf bewertet."}</div></div></div>
      <div class="hw">Nur ein Hinweis aus den Fühlerwerten der WP – keine Messung. Ein defekter oder falsch messender Fühler verfälscht ihn. Sicher ist nur die Prüfung durch einen Fachbetrieb.</div>
      <div class="skala"><div class="sb"></div>${u ? `<div class="zg" style="left:${pos}%"></div>` : ""}</div>
      <div class="sl"><span>eher zu wenig</span><span>unauffällig</span><span>eher zu viel</span></div>
      <div class="ut">Letzte 24 Stunden${n ? ` – ${Math.round((100 * gut) / n)} % der bewerteten Stunden unauffällig` : ""}</div>
      <div class="kach">${kacheln}</div><div class="kach ach">${achse}</div>
      <div class="inf">Stunde antippen für Details.</div>
      <div class="leg2"><span><i style="background:#43a047">✓</i>unauffällig</span><span><i style="background:#f5c33b">↑</i>Tendenz zu viel</span><span><i style="background:#e5484d">↑</i>Verdacht zu viel</span>
        <span><i style="background:#8ec5f5">↓</i>Tendenz zu wenig</span><span><i style="background:#2f6fd6">↓</i>Verdacht zu wenig</span><span><i style="background:rgba(140,150,160,.35)"></i>nicht bewertbar</span></div>
      <details><summary>Wie entsteht der Hinweis?</summary><div class="in">
        <p>Auf zu viel Kältemittel <b>deutet</b> hin, wenn die <b>Unterkühlung hoch</b> und die <b>Überhitzung nicht hoch</b> ist. Zu wenig: Unterkühlung <b>niedrig</b>, Überhitzung <b>hoch</b>. Sind beide hoch, drosselt das Ventil – das ist keine Frage der Füllmenge.</p>
        <p>Bewertet wird nur ruhiger Betrieb (nicht kurz nach dem Start, beim Abtauen oder wenn die Frequenz springt). Eine Stunde ohne ruhigen Betrieb bleibt grau. Das ist eine Einschätzung aus Temperaturen, keine Messung – sicher sagt es nur der Fachbetrieb mit Manometer und Waage.</p>
      </div></details>
      <button class="det">Details: Einzelwerte und Verlauf</button></div>
      <style>
        .ew{padding:0 16px 16px}
        .antw{display:flex;align-items:center;gap:14px;margin:2px 0 14px}
        .ic{width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:28px;font-weight:700;flex:none}
        .gr1{font-size:22px;font-weight:600;color:var(--primary-text-color);line-height:1.2}
        .kl{font-size:13px;color:var(--secondary-text-color);margin-top:3px}
        .hw{font-size:12px;color:var(--secondary-text-color);border-left:3px solid #f5c33b;padding:4px 8px;margin:-4px 0 12px;background:rgba(245,195,59,.08);border-radius:0 6px 6px 0}
        .skala{position:relative;height:16px;margin:4px 0}
        .sb{position:absolute;inset:0;border-radius:8px;background:linear-gradient(to right,#2f6fd6 0 10%,#8ec5f5 10% 30%,#43a047 30% 70%,#f5c33b 70% 90%,#e5484d 90% 100%);opacity:.85}
        .zg{position:absolute;top:-6px;width:6px;height:28px;margin-left:-3px;border-radius:3px;background:var(--primary-text-color);box-shadow:0 0 0 2px var(--card-background-color,#1c1c1c)}
        .sl{display:flex;justify-content:space-between;font-size:12px;color:var(--secondary-text-color);margin-bottom:16px}
        .ut{font-size:14px;font-weight:600;color:var(--primary-text-color);margin-bottom:8px}
        .kach{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px}
        .std{height:40px;border:none;border-radius:6px;color:#fff;font-size:15px;font-weight:700;padding:0;cursor:pointer}
        .std:hover,.std:focus{outline:2px solid var(--primary-text-color)}
        .ach{margin-top:4px}.ach span{font-size:11px;color:var(--secondary-text-color);text-align:center;white-space:nowrap}
        .inf{min-height:20px;margin:8px 0;font-size:13px;color:var(--secondary-text-color)}
        .leg2{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--secondary-text-color)}
        .leg2 span{display:inline-flex;align-items:center;gap:5px}.leg2 i{width:18px;height:16px;border-radius:4px;font-style:normal;color:#fff;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
        details{margin:12px 0}summary{cursor:pointer;font-weight:500}.in{font-size:13px;color:var(--secondary-text-color)}
        .det{font:inherit;font-size:13px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color);border-radius:14px;padding:5px 14px;cursor:pointer}
        @media (max-width:600px){.std{height:34px;font-size:11px;border-radius:4px}.kach{gap:2px}}
      </style></ha-card>`;
    const root = this._root(), inf = root.querySelector(".inf");
    root.querySelector(".det").onclick = () => { this._det = true; this._view = null; this._render(); };
    root.querySelectorAll(".std").forEach((b) => {
      b.onmouseenter = () => { if (inf) inf.textContent = b.dataset.i; };
      b.onclick = () => { const h = +b.dataset.h; this._det = true; this._view = [h, h + 3600]; this._render(); };
    });
  }

  _render() {
    if (!this._det) { this._einfach(); return; }
    const pts = this._pts, W = 1000, H = 450, L = 54, R = 12, T = 64, B = 392, YMAX = 2.5;
    const LINIEN = [
      { k: "sc", i: 1, r: 7, name: "Unterkühlung", formel: "TH − Ty", farbe: "#e5484d", th: true, unit: "K" },
      { k: "sh", i: 3, r: 9, name: "Überhitzung zum Soll", formel: "Ts − TL − Soll", farbe: "#3fa9f5", th: false, unit: "K" },
      { k: "eev", i: 5, r: 11, name: "Expansionsventil", formel: "EEV-Schritte", farbe: "#43a047", th: false, unit: "Schritte" },
      { k: "dsh", i: 2, r: 8, name: "Heißgas-Überhitzung", formel: "Td − TH", farbe: "#f5a623", th: true, unit: "K" },
      { k: "appr", i: 4, r: 10, name: "Kondensation über Vorlauf", formel: "TH − TOut", farbe: "#c06bd6", th: true, unit: "K" },
    ];
    // Details: Rohwerte der Momentaufnahmen (ungeglättet, passend zum Streifen)
    const roh = (i) => pts.map((p) => p[i]);
    const ST = { norm: ["#43a047", "im Normbereich"], tendenz_viel: ["#f5c33b", "Tendenz zu viel"], verdacht_viel: ["#e5484d", "Verdacht zu viel"],
                 tendenz_wenig: ["#8ec5f5", "Tendenz zu wenig"], verdacht_wenig: ["#2f6fd6", "Verdacht zu wenig"],
                 drosselung: ["#9b59b6", "Ventil drosselt"], pendel: ["#26a69a", "Ventil pendelt"], widerspruechlich: ["#8a8f98", "widersprüchlich"] };
    const MAP = ST, GUT = "norm";
    const jetzt = Date.now() / 1000, t0 = jetzt - 86400;
    this._t0 = t0; this._t1 = jetzt;
    const view = this._view || [t0, jetzt], x = avViewX(view, L, W, R);
    const y = (v) => T + ((YMAX - Math.max(-YMAX, Math.min(YMAX, v))) / (2 * YMAX)) * (B - T);
    const z = (v, d = 1) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("de-AT", { minimumFractionDigits: d, maximumFractionDigits: d }));
    // Bereiche
    let svg = `<rect x="${L}" y="${y(YMAX)}" width="${W - L - R}" height="${y(1) - y(YMAX)}" fill="#e5484d" opacity=".10"/>
      <rect x="${L}" y="${y(1)}" width="${W - L - R}" height="${y(-1) - y(1)}" fill="#43a047" opacity=".10"/>
      <rect x="${L}" y="${y(-1)}" width="${W - L - R}" height="${y(-YMAX) - y(-1)}" fill="#2f6fd6" opacity=".10"/>
      <line x1="${L}" x2="${W - R}" y1="${y(1)}" y2="${y(1)}" class="gr"/><line x1="${L}" x2="${W - R}" y1="${y(-1)}" y2="${y(-1)}" class="gr"/>
      <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="null"/>
      <text x="${L + 8}" y="${y(YMAX) + 16}" class="zone">über der Grenze</text>
      <text x="${L + 8}" y="${y(0) - 6}" class="zone">im Bereich</text>
      <text x="${L + 8}" y="${y(-YMAX) - 8}" class="zone">unter der Grenze</text>
      <text x="${L - 6}" y="${y(1) + 4}" class="ax" text-anchor="end">Grenze</text>
      <text x="${L - 6}" y="${y(-1) + 4}" class="ax" text-anchor="end">Grenze</text>`;
    // Zeitachse
    svg += avTicks(view, x, T, B, "tick");
    svg += `<defs><clipPath id="cp"><rect x="${L}" y="0" width="${W - L - R}" height="${H}"/></clipPath></defs><g clip-path="url(#cp)">`;
    // Statusstreifen: gleiche Einordnung hintereinander = ein Abschnitt, beschriftet wenn breit genug
    const segs = [];
    pts.forEach((p, k) => {
      const st = p[6], l = segs[segs.length - 1];
      if (l && l.st === st && p[0] - l.bis <= 400) l.bis = p[0] + 180;
      else segs.push({ st, von: p[0], bis: p[0] + 180 });
    });
    for (const sg of segs) {
      const a = x(sg.von), b = Math.max(x(sg.bis), a + 2), f = (MAP[sg.st] || MAP[GUT]);
      const zeit = (t) => { const d = new Date(t * 1000); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
      svg += `<rect x="${a}" y="${T - 40}" width="${b - a}" height="22" fill="${f[0]}" rx="2"></rect>`;
      if (sg.st !== GUT && sg.st !== "kurz") {
        svg += `<rect x="${a}" y="${T}" width="${b - a}" height="${B - T}" fill="${f[0]}" opacity=".12"/>`;
        if (b - a > 80) svg += `<text x="${a + 4}" y="${T - 25}" class="st">${f[1]}</text>`;
      }
    }
    // Lücken ohne Momentaufnahme (> 10 min): grau schraffiert, damit klar ist, dass dort bewusst nicht bewertet wird
    svg += `<defs><pattern id="sr" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(150,150,150,.35)" stroke-width="3"/></pattern></defs>`;
    const GRUND = { aus: ["#4b5563", "WP aus"], abtauen: ["#94a3b8", "Abtauen"], oel: ["#a78bfa", "Ölrückführung"], anlauf: ["#e2c26b", "Anlauf"],
                    nach_abtauen: ["#cbd5e1", "nach Abtauen"], frequenz: ["#d6a77a", "Frequenzwechsel"], sonst: ["#6b7280", "keine Daten"] };
    this._grundZeit = {};
    const luecke = (von, bis) => {
      if (bis - von <= 600) return;
      // Grund je Minute, gleiche Gründe hintereinander = ein Abschnitt im Streifen
      if (this._hist) {
        let st = null, a0 = von;
        for (let t = von; ; t = Math.min(t + 60, bis)) {
          const g = t >= bis ? null : this._grund(t);
          if (g) this._grundZeit[g] = (this._grundZeit[g] || 0) + Math.min(60, bis - t);
          if (g !== st) {
            if (st && !(t < view[0] || a0 > view[1])) {
              const a = Math.max(x(a0), L), b = Math.min(x(t), W - R), f = GRUND[st];
              if (b - a >= 1) {
                svg += `<rect x="${a}" y="${T - 40}" width="${b - a}" height="22" fill="${f[0]}" opacity=".85"></rect>`;
                if (b - a > 6 * f[1].length + 8) svg += `<text x="${a + 4}" y="${T - 25}" class="gt">${f[1]}</text>`;
              }
            }
            st = g; a0 = t;
          }
          if (t >= bis) break;
        }
      }
      if (bis < view[0] || von > view[1]) return;
      const a = Math.max(x(von), L), b = Math.min(x(bis), W - R);
      if (b - a < 1) return;
      svg += `<rect x="${a}" y="${T}" width="${b - a}" height="${B - T}" fill="url(#sr)"></rect>`;
      if (b - a > 150) svg += `<text x="${(a + b) / 2}" y="${(T + B) / 2 + 36}" class="lk" text-anchor="middle">keine Bewertung</text>`;
    };
    const hhmm = (t) => { const d = new Date(t * 1000); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    if (pts.length) {
      luecke(t0, pts[0][0]);
      for (let k = 1; k < pts.length; k++) luecke(pts[k - 1][0] + 180, pts[k][0]);
      luecke(pts[pts.length - 1][0] + 180, jetzt);
    }
    svg += `</g><text x="${L - 6}" y="${T - 25}" class="ax" text-anchor="end">Lage</text><g clip-path="url(#cp)">`;
    // Linien (Lücken ab 10 min = nicht ruhiger Betrieb)
    for (const l of LINIEN) {
      if (!this._an.has(l.k)) continue;
      const g = roh(l.i);
      let d = "", prev = null;
      pts.forEach((p, k) => {
        d += `${prev === null || p[0] - prev > 600 ? "M" : "L"}${x(p[0]).toFixed(1)} ${y(g[k]).toFixed(1)} `;
        prev = p[0];
      });
      if (d) svg += `<path d="${d}" stroke="${l.farbe}" stroke-width="3" fill="none" stroke-linejoin="round" ${l.th ? 'stroke-dasharray="8 4"' : ""}/>`;
    }
    svg += `</g>`;
    if (this._nurSvg) { const s = this._root().querySelector(".plot svg"); if (s) { s.innerHTML = svg; return; } }
    svg += `<line id="cur" x1="0" x2="0" y1="${T - 22}" y2="${B}" class="cur" style="display:none"/>`;
    const legende = LINIEN.map((l) => `<button class="chip${this._an.has(l.k) ? "" : " aus"}" data-k="${l.k}"><svg width="24" height="10"><line x1="0" x2="24" y1="5" y2="5" stroke="${l.farbe}" stroke-width="3" ${l.th ? 'stroke-dasharray="7 4"' : ""}/></svg>${l.name}${l.th ? ' <span class="th">TH</span>' : ""}</button>`).join("");
    const stleg = Object.values(MAP).map(([f, n]) => `<span class="lg"><i style="background:${f}"></i>${n}</span>`).join("");
    // Auffällige Abschnitte als Liste – auf 24 h sind 10-Minuten-Abschnitte zu schmal für eine Beschriftung
    const auff = {};
    for (const sg of segs) if (sg.st !== GUT && sg.st !== "kurz") (auff[sg.st] = auff[sg.st] || []).push(`<button class="spr" data-von="${sg.von}" data-bis="${sg.bis}" title="Hierhin zoomen">${hhmm(sg.von)}–${hhmm(sg.bis)}</button>`);
    const anteil = pts.length ? Math.round(100 * pts.filter((p) => p[6] === GUT).length / pts.length) : null;
    const gz_ = this._grundZeit || {}, gsum = Object.values(gz_).reduce((a, b) => a + b, 0);
    const GN = { frequenz: "Frequenzwechsel", anlauf: "Anlauf nach Start", aus: "WP aus", abtauen: "Abtauen", nach_abtauen: "nach Abtauen", oel: "Ölrückführung", sonst: "keine Daten" };
    const hstr = (s) => (s / 3600).toLocaleString("de-AT", { maximumFractionDigits: 1 }) + " h";
    const gruende = gsum ? `<div class="gr">Nicht bewertet: <b>${hstr(gsum)}</b> – ` + Object.entries(gz_).sort((a, b) => b[1] - a[1])
      .map(([g, s2]) => `${GN[g] || g} ${hstr(s2)}`).join(" · ") + `. Bewertet wird nur ruhiger Betrieb, sonst verfälschen Übergänge das Ergebnis.</div>` : "";
    const liste = `<div class="auff">${gruende}<b>${anteil === null ? "" : anteil + " % der Momentaufnahmen im Normbereich."}</b>` +
      (Object.keys(auff).length ? Object.entries(auff).map(([st, l]) => `<div><span style="color:${(MAP[st] || MAP[GUT])[0]}">●</span> <b>${(MAP[st] || MAP[GUT])[1]}</b> (${l.length}×, antippen zum Hinzoomen): ${l.join(" ")}</div>`).join("")
        : " Keine auffälligen Abschnitte.") + `</div>`;
    const g = this._g, gz = (k, u, d = 1) => (g[k] ? `${z(g[k][1], d)} / ${z(g[k][0], d)} ${u}` : "–");
    this._root().innerHTML = `<ha-card header="${this._c.title}"><div class="wrap">
      <div class="kopf2"><button class="det">← Einfache Ansicht</button>
        <span class="hint2">Doppelklick ins Diagramm = 1 Stunde · grau schraffiert = keine Bewertung</span></div>
      ${pts.length ? `<div class="plot"><svg viewBox="0 0 ${W} ${H - 40}" preserveAspectRatio="xMidYMid meet">${svg}</svg><div class="tip" style="display:none"></div></div>${AV_ZOOM_HTML}`
        : `<div class="leer">Noch keine Momentaufnahmen – sie entstehen im ruhigen Betrieb (Kompressor ≥ 15 min an, 10 min nach dem Abtauen), alle 3 Minuten.</div>`}
      <div class="leg">${legende}</div><div class="leg st2">${stleg}</div>${liste}
      <details><summary>So liest du die Grafik</summary><div class="in">
        <p><b>Detail-Ansicht</b> für Kältetechniker: die fünf Einzelwerte. Ein einzelner Wert über oder unter der Grenze heißt noch <b>nicht</b> zu viel oder zu wenig Kältemittel – erst zusammen ergeben sie ein Bild (siehe einfache Ansicht).</p>
        <p><b>Kurz:</b> Der farbige Streifen oben sagt, wie jede Momentaufnahme eingeordnet ist – grün ist gut. Die Linien zeigen, warum: Liegen sie im grünen Band, passt alles. Standardmäßig sind Unterkühlung, Überhitzung und Ventil zu sehen (über 15 Minuten geglättet); Heißgas und Kondensation über Vorlauf lassen sich unten zuschalten.</p>
        <p>Jede Linie ist ein Kennwert, umgerechnet auf <b>seine eigenen Grenzen</b>: Die obere Linie „Grenze“ ist die Schwelle, ab der er als Zeichen für <b>zu viel</b> Kältemittel zählt, die untere die für <b>zu wenig</b>, die Mitte liegt dazwischen. So lassen sich Kelvin und Ventilschritte übereinanderlegen.</p>
        <p>Grenzen (zu viel / zu wenig): Unterkühlung ${gz("sc", "K")} · Heißgas-Überhitzung ${gz("dsh", "K")} · Überhitzung zum Soll ${gz("shd", "K")} · Kondensation über Vorlauf ${g.appr ? z(g.appr[1]) + " K (nur Richtung zu viel)" : "–"} · Ventil ${gz("eev", "Schritte", 0)}, Mitte ${z(this._mitte, 0)} Schritte = üblicher Arbeitsbereich knapp über der Mindestöffnung P64 (zu viel zählt nur, wenn die Überhitzung dabei nicht über Soll liegt).</p>
        <p><b>Lesen wie ein Kältetechniker:</b> Unterkühlung oben und Überhitzung nahe oder über der Mitte = Überfüllung. Unterkühlung unten und Überhitzung unten = zu wenig. <b>Unterkühlung oben, Überhitzung unten (also hoch) und Ventil oben (auf der Mindestöffnung)</b> = <b>Ventil drosselt</b> (lila im Streifen) – das ist keine Überfüllung. Die gestrichelten Werte zählen darum nur als „zu viel“, wenn die Überhitzung höchstens 1 K über Soll liegt.</p>
        <p><b>Gestrichelt (TH):</b> Diese drei werden aus TH gerechnet (TH aus dem Hochdruck Pd) und bewegen sich gemeinsam. Sie zählen zusammen höchstens 2 Zeichen; für „Verdacht“ muss Überhitzung oder Ventil (durchgezogen) dazukommen.</p>
        <p><b>Streifen „Lage“:</b> die Einordnung jeder einzelnen Momentaufnahme nach derselben Regel wie die Karte oben. Die Karte selbst bewertet den <b>Median der letzten 2 Stunden</b> – einzelne gelbe oder rote Striche hier sind normal, entscheidend ist, ob es über Stunden so bleibt.</p>
        <p>Gezeigt wird nur der ruhige Betrieb (alle 3 min, Frequenz seit 10 min höchstens ± 4 Hz); Lücken (grau schraffiert, „keine Bewertung“) = WP aus, Anlauf, Frequenzwechsel, Abtauen oder Ölrückführung – die Rohwerte dazu zeigt die Kältekreis-Analyse ohne Lücken. Maus oder Finger auf die Grafik zeigt die echten Werte. <b>Doppelklick bzw. Doppeltippen</b> zoomt auf 1 Stunde, die Leiste darunter verschiebt und verfeinert, ⟲ zeigt wieder alles.</p>
      </div></details></div>
      <style>
        .wrap{padding:0 16px 14px}
        .plot{position:relative}
        svg{width:100%;display:block;font-family:inherit}
        .gr{stroke:var(--secondary-text-color);stroke-width:1;stroke-dasharray:3 3;opacity:.7}
        .null{stroke:var(--divider-color,rgba(127,127,127,.4));stroke-width:1}
        .tick{stroke:var(--divider-color,rgba(127,127,127,.25));stroke-width:1}
        .cur{stroke:var(--primary-text-color);stroke-width:1;opacity:.6}
        .ax{font-size:12px;fill:var(--secondary-text-color)}
        .zone{font-size:13px;font-weight:600;fill:var(--secondary-text-color);opacity:.9}
        .leg{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:8px;font-size:13px;color:var(--primary-text-color)}
        .lg{display:inline-flex;align-items:center;gap:6px}.lg small{color:var(--secondary-text-color)}
        .chip{font:inherit;font-size:13px;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--divider-color,rgba(127,127,127,.4));
              background:none;color:var(--primary-text-color);border-radius:14px;padding:3px 10px;cursor:pointer}
        .chip.aus{opacity:.45}.st2{font-size:12px;color:var(--secondary-text-color)}
        .auff{margin-top:10px;font-size:13px;line-height:1.6;color:var(--primary-text-color)}
        .kopf2{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:-6px 0 4px}
        .det{font:inherit;font-size:13px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color);border-radius:14px;padding:3px 12px;cursor:pointer}
        .hint2{font-size:12px;color:var(--secondary-text-color)}
        .lk{font-size:13px;fill:var(--secondary-text-color);opacity:.8}
        .gt{font-size:11px;font-weight:600;fill:#fff}.gr{color:var(--secondary-text-color);margin-bottom:4px}
        .spr{font:inherit;font-size:12px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color);
             border-radius:10px;padding:1px 7px;margin:2px 2px 0 0;cursor:pointer}
        ${AV_ZOOM_CSS}
        .st{font-size:12px;font-weight:600;fill:#fff}
        .lg i{display:inline-block;width:14px;height:10px;border-radius:2px}
        .th{font-size:10px;font-weight:600;padding:1px 4px;border-radius:4px;border:1px solid var(--divider-color,rgba(127,127,127,.4));color:var(--secondary-text-color)}
        .tip{position:absolute;top:8px;pointer-events:none;background:var(--card-background-color,#1c1c1c);border:1px solid var(--divider-color);
             border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.45;box-shadow:0 2px 8px rgba(0,0,0,.3);min-width:220px;z-index:2}
        .tip b{font-size:13px}.tip .r{display:flex;justify-content:space-between;gap:12px}
        .leer{padding:24px 0;color:var(--secondary-text-color)}
        details{margin-top:10px}summary{cursor:pointer;font-weight:500}.in{font-size:13px;color:var(--secondary-text-color)}
      </style></ha-card>`;
    this._root().querySelectorAll(".chip").forEach((b) => (b.onclick = () => {
      const k = b.dataset.k; this._an.has(k) ? this._an.delete(k) : this._an.add(k); this._render();
    }));
    const db = this._root().querySelector(".det");
    if (db) db.onclick = () => { this._det = false; this._view = null; this._render(); };
    this._root().querySelectorAll(".spr").forEach((b) => (b.onclick = () => avZoomAuf(this, +b.dataset.von, +b.dataset.bis)));
    avZoomBinden(this._root(), this);
    const plot = this._root().querySelector(".plot");
    if (!plot) return;
    const svgEl = plot.querySelector("svg"), tip = plot.querySelector(".tip"), cur = plot.querySelector("#cur");
    const zeigen = (ev) => {
      const r = svgEl.getBoundingClientRect(), cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
      if (cx < L || cx > W - R) { tip.style.display = "none"; cur.style.display = "none"; return; }
      const t = view[0] + ((cx - L) / (W - L - R)) * (view[1] - view[0]);
      // Momentaufnahme nur, wenn die Maus in ihrem 3-Minuten-Abschnitt steht (so wie der Streifen sie zeichnet), sonst Lücke
      let best = null;
      for (const p of pts) if (t >= p[0] - 30 && t < p[0] + 180) { best = p; break; }
      if (!best) {  // Lücke: Uhrzeit und Grund zeigen
        const g = this._hist ? this._grund(t) : null, GT = { aus: ["#4b5563", "WP aus"], abtauen: ["#94a3b8", "Abtauen"], oel: ["#a78bfa", "Ölrückführung"],
          anlauf: ["#e2c26b", "Anlauf (erste 15 min nach Start)"], nach_abtauen: ["#cbd5e1", "nach Abtauen (10 min)"], frequenz: ["#d6a77a", "Frequenzwechsel"], sonst: ["#6b7280", "keine Daten"] };
        const f = GT[g] || ["#6b7280", "keine Bewertung"], dd = new Date(t * 1000);
        let hz = "";
        if (this._hist && this._c.hz) {
          const p = this._hist[this._c.hz] || [], vs = [];
          let jetztHz = null;
          for (const [tt, s2] of p) { const v = parseFloat(s2); if (isNaN(v)) continue; if (tt <= t) jetztHz = v; if (tt >= t - 600 && tt <= t) vs.push(v); }
          if (jetztHz !== null) vs.push(jetztHz);
          if (jetztHz !== null) hz = `<div class="r"><span>Kompressor</span><span>${z(jetztHz, 0)} Hz${vs.length > 1 ? ` (10 min: ${z(Math.min(...vs), 0)}–${z(Math.max(...vs), 0)} Hz)` : ""}</span></div>`;
        }
        cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.setAttribute("y1", T - 40); cur.style.display = "";
        tip.innerHTML = `<b>${dd.toLocaleString("de-AT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</b> · <span style="color:${f[0]}">●</span> ${f[1]}` +
          `<div class="r"><span>keine Bewertung – nur ruhiger Betrieb zählt</span></div>${hz}`;
        const px2 = (cx / W) * r.width;
        tip.style.left = (px2 > r.width / 2 ? px2 - 240 : px2 + 12) + "px";
        tip.style.display = "";
        return;
      }
      const d = new Date(best[0] * 1000), st = ST[best[6]] || ST.norm;
      cur.setAttribute("x1", x(best[0])); cur.setAttribute("x2", x(best[0])); cur.setAttribute("y1", T - 40); cur.style.display = "";
      tip.innerHTML = `<b>${d.toLocaleString("de-AT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</b> · <span style="color:${st[0]}">●</span> ${st[1]}` +
        LINIEN.map((l) => `<div class="r"><span><span style="color:${l.farbe}">●</span> ${l.name}</span><span>${z(best[l.r], l.unit === "Schritte" ? 0 : 1)} ${l.unit}</span></div>`).join("") +
        `<div class="r"><span>Spreizung</span><span>${z(best[12])} K</span></div>`;
      const px = (x(best[0]) / W) * r.width;
      tip.style.left = (px > r.width / 2 ? px - 240 : px + 12) + "px";
      tip.style.display = "";
    };
    svgEl.addEventListener("mousemove", zeigen);
    svgEl.addEventListener("touchstart", zeigen, { passive: true });
    svgEl.addEventListener("mouseleave", () => { tip.style.display = "none"; cur.style.display = "none"; });
    avDoppelZoom(svgEl, this, W, L, R);
  }

  _spanne() {
    return [this._t0 || Date.now() / 1000 - 86400, this._t1 || Date.now() / 1000];
  }

  _zeichnen() {
    this._nurSvg = true;
    try { this._render(); } finally { this._nurSvg = false; }
  }

  getCardSize() {
    return 10;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-fuell-verlauf")) {
  customElements.define("avarma-fuell-verlauf", AvarmaFuellVerlaufCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-fuell-verlauf", name: "Avarma Füllmenge Momentaufnahmen", description: "Kennwerte der Füllmengen-Vermutung auf gemeinsamer Skala übereinander" });
}

// ---------------------------------------------------------------- Kältekreis-Analyse: Rohwerte übereinander, markiert
// Holt den Verlauf (HA-History, alle 5 min neu) von TH, TL, Td, Ts, Ty, TOut (°C, linke Achse) und Pd, Ps, Hz, EEV
// (% vom Maximum, rechte Achse) und markiert darüber Abtauen, Anlauf und die Einordnung der Füllmengen-Momentaufnahmen.
class AvarmaKkAnalyseCard extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.reihen) throw new Error("reihen fehlt");
    this._c = { title: "Kältekreis-Analyse", stunden: 24, ...config };
    this._aus = new Set(this._c.aus || []);
    this._stunden = this._c.stunden;
  }

  set hass(hass) {
    this._hass = hass;
    const jetzt = Date.now();
    if (!this._geholt || jetzt - this._geholt > 300000) this._holen();
  }

  async _holen() {
    this._geholt = Date.now();
    const ende = new Date(), start = new Date(ende.getTime() - this._stunden * 3600000);
    const c0 = this._c;
    const ids = [...new Set(c0.reihen.map((r) => r.entity).concat([c0.kompressor, c0.abtauen, c0.oel, c0.betrieb, c0.nacht, c0.e1].filter(Boolean)))];
    try {
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(), end_time: ende.toISOString(),
        entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false });
      this._daten = {};
      for (const id of ids) {
        const roh = (res && res[id]) || [];
        const pts = [];
        for (const x of roh) {
          const t = x.lu !== undefined ? x.lu : Date.parse(x.last_updated || x.last_changed) / 1000;
          const s = x.s !== undefined ? x.s : x.state;
          pts.push([t, s]);
        }
        this._daten[id] = pts;
      }
      this._t0 = start.getTime() / 1000; this._t1 = ende.getTime() / 1000;
      this._zustaende();
      this._render();
    } catch (e) {
      this._fehler = String(e && e.message ? e.message : e);
      this._render();
    }
  }

  _wert(id, t) {  // letzter Wert vor t (Zahl oder Text)
    const p = this._daten[id] || [];
    let lo = 0, hi = p.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (p[m][0] <= t) { i = m; lo = m + 1; } else hi = m - 1; }
    return i < 0 ? null : p[i][1];
  }

  // Zustände je Minute → Abschnitte für die Zeilen Betrieb, Ventil und Extras (einmal je Abruf, nicht bei jedem Zoom-Schritt)
  _zustaende() {
    const c = this._c, t0 = this._t0, t1 = this._t1;
    const hzId = (c.reihen.find((r) => r.unit === "Hz") || {}).entity, eevId = (c.reihen.find((r) => r.unit === "Schritte") || {}).entity;
    const roh = (id, t) => { const p = this._daten[id] || []; let lo = 0, hi = p.length - 1, i = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (p[m][0] <= t) { i = m; lo = m + 1; } else hi = m - 1; } return i < 0 ? null : p[i]; };
    const an = (id, t) => !!id && (roh(id, t) || [])[1] === "on";
    const zahl = (id, t) => { const v = parseFloat((roh(id, t) || [])[1]); return isNaN(v) ? null : v; };
    const spanne = (id, von, bis) => {  // max − min eines Zahlenwerts in [von, bis]
      const p = this._daten[id] || []; let lo = 0, hi = p.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (p[m][0] < von) lo = m + 1; else hi = m; }
      const vs = []; const v0 = zahl(id, von); if (v0 !== null) vs.push(v0);
      for (let i = lo; i < p.length && p[i][0] <= bis; i++) { const v = parseFloat(p[i][1]); if (!isNaN(v)) vs.push(v); }
      return vs.length ? Math.max(...vs) - Math.min(...vs) : 0;
    };
    const mom = c.momente && this._hass.states[c.momente] ? this._hass.states[c.momente].attributes : {};
    const p64 = mom && mom.grenzen && mom.grenzen.eev ? mom.grenzen.eev[1] - 2 : 90;
    // Aufreißen des Ventils: um ≥ 30 Schritte in 150 s (Kompressor an, kein Abtauen/Öl) – wie in der Integration
    const auf = [];
    if (eevId) {
      const p = this._daten[eevId] || [];
      for (let i = 0; i < p.length; i++) {
        const [t, s] = p[i], v = parseFloat(s);
        if (isNaN(v) || !an(c.kompressor, t) || an(c.abtauen, t) || an(c.oel, t)) continue;
        let mn = v;
        for (let j = i - 1; j >= 0 && p[j][0] >= t - 150; j--) { const w = parseFloat(p[j][1]); if (!isNaN(w)) mn = Math.min(mn, w); }
        const vor = zahl(eevId, t - 150); if (vor !== null) mn = Math.min(mn, vor);
        if (v - mn >= 30 && (!auf.length || t - auf[auf.length - 1][0] >= 300)) auf.push([t, mn, v]);
      }
    }
    this._auf = auf;
    const pendelt = (t) => {
      const a = auf.filter((e) => e[0] <= t && e[0] >= t - 4500);
      if (a.length < 4) return false;
      const iv = a.slice(1).map((e, k) => (e[0] - a[k][0]) / 60).sort((x1, x2) => x1 - x2), med = iv[iv.length >> 1];
      const unten = a.map((e) => e[1]).sort((x1, x2) => x1 - x2)[a.length >> 1];
      return med >= 6 && med <= 30 && unten <= p64 + 10;
    };
    const starts = [], enden = [];
    for (const id of [c.kompressor]) { let alt = null; for (const [t, s] of this._daten[id] || []) { if (s === "on" && alt !== "on") starts.push(t); alt = s; } }
    for (const id of [c.abtauen, c.oel].filter(Boolean)) { let alt = null; for (const [t, s] of this._daten[id] || []) { if (s !== "on" && alt === "on") enden.push(t); alt = s; } }
    starts.sort((a, b) => a - b); enden.sort((a, b) => a - b);
    const letzt = (l, t) => { let r = null; for (const x of l) { if (x <= t) r = x; else break; } return r; };
    const zeilen = { betrieb: [], ventil: [], extra: [] };
    const push = (z, st, t) => { const l = zeilen[z][zeilen[z].length - 1]; if (l && l.st === st && t - l.bis <= 61) l.bis = t + 60; else if (st) zeilen[z].push({ st, von: t, bis: t + 60 }); };
    for (let t = Math.ceil(t0 / 60) * 60; t < t1; t += 60) {
      const k = an(c.kompressor, t), b = c.betrieb ? (roh(c.betrieb, t) || [])[1] : null;
      let be;
      if (!k) be = "aus";
      else if (an(c.abtauen, t)) be = "abtauen";
      else if (an(c.oel, t)) be = "oel";
      else if (b === "Warmwasser") be = "ww";
      else if (b === "Kühlen") be = "kuehlen";
      else if (t - (letzt(starts, t) || -1e12) < 900) be = "anlauf";
      else if (t - (letzt(enden, t) || -1e12) < 600) be = "nach_abtauen";
      else if (hzId && spanne(hzId, t - 600, t) > 4) be = "frequenz";
      else be = "ruhig";
      push("betrieb", be, t);
      let ve = null;
      if (k && be !== "abtauen" && be !== "oel") {
        const ev = eevId ? zahl(eevId, t) : null;
        ve = pendelt(t) ? "pendelt" : ev !== null && ev <= p64 + 2 ? "minimum" : "ruhig";
      }
      push("ventil", ve, t);
      push("extra", an(c.e1, t) ? "e1" : an(c.nacht, t) ? "nacht" : null, t);
    }
    this._zeilen = zeilen;
  }

  _phasen(id, an = "on") {  // [von, bis] solange Zustand = an
    const out = [], p = this._daten[id] || [];
    let von = null;
    for (const [t, s] of p) {
      if (s === an && von === null) von = Math.max(t, this._t0);
      else if (s !== an && von !== null) { out.push([von, t]); von = null; }
    }
    if (von !== null) out.push([von, this._t1]);
    return out;
  }

  _render() {
    const c = this._c, W = 1200, L = 78, R = 58, T = 112, B = 468, H = 508;
    if (!this._daten) {
      this._root().innerHTML = `<ha-card header="${c.title}"><div style="padding:16px;color:var(--secondary-text-color)">${this._fehler ? "Verlauf konnte nicht geladen werden: " + this._fehler : "Lade Verlauf …"}</div></ha-card>`;
      return;
    }
    const t0 = this._t0, t1 = this._t1, view = this._view || [t0, t1], x = avViewX(view, L, W, R);
    const num = (s) => { const v = parseFloat(s); return isNaN(v) ? null : v; };
    // Achsen: °C aus den Daten, rechts 0–100 %
    const temp = c.reihen.filter((r) => r.achse === "C" && !this._aus.has(r.entity));
    let lo = Infinity, hi = -Infinity;
    for (const r of temp) for (const [, s] of this._daten[r.entity] || []) { const v = num(s); if (v !== null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
    if (!isFinite(lo)) { lo = 0; hi = 60; }
    lo = Math.floor((lo - 2) / 10) * 10; hi = Math.ceil((hi + 2) / 10) * 10;
    const yC = (v) => B - ((v - lo) / (hi - lo)) * (B - T), yP = (p) => B - (Math.max(0, Math.min(100, p)) / 100) * (B - T);
    let svg = "";
    // Zustandszeilen oben: Betrieb, Bewertung, Ventil, Extras – lückenlos, antippen zoomt hinein
    const ZEILE = ["Betrieb", "Füllmenge", "Ventil", "Extras"], ZY = (z) => 6 + z * 24, ZH = 19;
    const band = (von, bis, farbe, text, zeile, hinterlegen) => {
      if (bis < view[0] || von > view[1]) return "";
      const a = Math.max(x(von), L), b = Math.min(Math.max(x(bis), a + 1.5), W - R);
      let s = (hinterlegen ? `<rect x="${a}" y="${T}" width="${b - a}" height="${B - T}" fill="${farbe}" opacity=".12"/>` : "") +
              `<rect x="${a}" y="${ZY(zeile)}" width="${b - a}" height="${ZH}" fill="${farbe}" opacity=".9" class="mk" data-von="${von}" data-bis="${bis}"/>`;
      if (b - a > 7 * text.length + 8) s += `<text x="${a + 4}" y="${ZY(zeile) + 14}" class="bt">${text}</text>`;
      return s;
    };
    ZEILE.forEach((n, z) => { svg += `<text x="${L - 6}" y="${ZY(z) + 14}" class="zl2" text-anchor="end">${n}</text>`; });
    const BETRIEB = { ruhig: ["#43a047", "ruhiger Lauf"], frequenz: ["#d6a77a", "Frequenzwechsel"], anlauf: ["#e2c26b", "Anlauf"], abtauen: ["#94a3b8", "Abtauen"],
                      nach_abtauen: ["#cbd5e1", "nach Abtauen"], oel: ["#a78bfa", "Ölrückführung"], ww: ["#f472b6", "Warmwasser"], kuehlen: ["#38bdf8", "Kühlen"], aus: ["#4b5563", "WP aus"] };
    const VENTIL = { ruhig: ["#43a047", "regelt ruhig"], minimum: ["#8d6e63", "Mindestöffnung"], pendelt: ["#26a69a", "pendelt"] };
    const EXTRA = { nacht: ["#5c6bc0", "Nachtmodus"], e1: ["#ef6c00", "Heizstab E1"] };
    const zl = this._zeilen || { betrieb: [], ventil: [], extra: [] };
    for (const s of zl.betrieb) svg += band(s.von, s.bis, BETRIEB[s.st][0], BETRIEB[s.st][1], 0, s.st === "abtauen");
    for (const s of zl.ventil) svg += band(s.von, s.bis, VENTIL[s.st][0], VENTIL[s.st][1], 2, false);
    for (const s of zl.extra) svg += band(s.von, s.bis, EXTRA[s.st][0], EXTRA[s.st][1], 3, false);
    for (const [t] of this._auf || []) if (t >= view[0] && t <= view[1]) svg += `<line x1="${x(t)}" x2="${x(t)}" y1="${ZY(2) - 2}" y2="${ZY(2) + ZH + 2}" stroke="#fff" stroke-width="1.5"/>`;
    const mom = c.momente && this._hass.states[c.momente] ? this._hass.states[c.momente].attributes.punkte || [] : [];
    const NAME = { passt: ["#43a047", "unauffällig"], eher_viel: AV_FUELL.eher_viel, viel: AV_FUELL.viel, eher_wenig: AV_FUELL.eher_wenig,
                   wenig: AV_FUELL.wenig, kurz: ["#9aa5b1", "zu wenig Daten"] };
    const anz = avFuellAnzeige(mom);
    const segs = [];
    mom.forEach((p, k2) => {
      if (p[0] < t0) return;
      const st = anz[k2].st, last = segs[segs.length - 1];
      if (last && last.st === st && p[0] - last.bis <= 400) last.bis = p[0] + 180;
      else segs.push({ st, von: p[0], bis: p[0] + 180 });
    });
    for (const s of segs) if (NAME[s.st]) svg += band(s.von, s.bis, NAME[s.st][0], NAME[s.st][1], 1, s.st !== "passt" && s.st !== "kurz");
    // Raster
    for (let v = lo; v <= hi; v += 10) svg += `<line x1="${L}" x2="${W - R}" y1="${yC(v)}" y2="${yC(v)}" class="gl"/><text x="${L - 6}" y="${yC(v) + 4}" class="ax" text-anchor="end">${v} °C</text>`;
    for (let p = 0; p <= 100; p += 25) svg += `<text x="${W - R + 6}" y="${yP(p) + 4}" class="ax">${p} %</text>`;
    svg += avTicks(view, x, T, B, "gl");
    // Linien als Treppe (HA speichert nur Änderungen: ein Wert gilt bis zum nächsten) – keine schrägen Linien über Pausen
    svg += `<defs><clipPath id="cpa"><rect x="${L}" y="0" width="${W - L - R}" height="${H}"/></clipPath></defs><g clip-path="url(#cpa)">`;
    const pxBreite = (view[1] - view[0]) / (W - L - R);  // Sekunden je Pixel
    for (const r of c.reihen) {
      if (this._aus.has(r.entity)) continue;
      const p = this._daten[r.entity] || [];
      let d = "", yAlt = null;
      for (let k = 0; k < p.length; k++) {
        const [t, s] = p[k], tn = k + 1 < p.length ? p[k + 1][0] : t1;
        if (tn < view[0] - pxBreite || t > view[1] + pxBreite) continue;
        const v = num(s);
        if (v === null) { yAlt = null; continue; }
        const y = (r.achse === "C" ? yC(v) : yP((v / r.max) * 100)).toFixed(1), xa = x(Math.max(t, view[0] - pxBreite)).toFixed(1);
        if (yAlt === null) d += `M${xa} ${y} `;
        else if (y !== yAlt) d += `L${xa} ${yAlt} L${xa} ${y} `;
        yAlt = y;
        if (k + 1 === p.length || tn > view[1]) d += `L${x(Math.min(tn, view[1] + pxBreite)).toFixed(1)} ${y} `;
      }
      if (d) svg += `<path d="${d}" stroke="${r.farbe}" stroke-width="${r.achse === "C" ? 2 : 1.4}" fill="none" ${r.achse === "C" ? "" : 'stroke-dasharray="5 3"'} stroke-linejoin="round"/>`;
    }
    svg += `</g>`;
    svg += `<line id="cur" x1="0" x2="0" y1="4" y2="${B}" class="cur" style="display:none"/>`;
    if (this._nurSvg) { const s = this._root().querySelector(".plot svg"); if (s) { s.innerHTML = svg; return; } }
    const hhmm = (t) => { const d = new Date(t * 1000); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    const dauer = (l, st) => l.filter((s) => s.st === st).reduce((a, s) => a + (s.bis - s.von), 0);
    const hstr = (sek) => (sek / 3600).toLocaleString("de-AT", { maximumFractionDigits: 1 }) + " h";
    const zsum = (l, M) => Object.keys(M).map((k) => [k, dauer(l, k)]).filter((e) => e[1] >= 60).sort((a, b) => b[1] - a[1]).map(([k, d]) => `${M[k][1]} ${hstr(d)}`).join(" · ");
    const summe = `<div class="auff"><div><b>Betrieb:</b> ${zsum(zl.betrieb, BETRIEB) || "–"}</div>` +
      `<div><b>Ventil:</b> ${zsum(zl.ventil, VENTIL) || "–"} · ${(this._auf || []).length}× aufgerissen</div>` +
      (zl.extra.length ? `<div><b>Extras:</b> ${zsum(zl.extra, EXTRA)}</div>` : "") + `</div>`;
    const auff = {};
    for (const s of segs) if (NAME[s.st] && s.st !== "passt" && s.st !== "kurz") (auff[s.st] = auff[s.st] || []).push(`<button class="spr" data-von="${s.von}" data-bis="${s.bis}">${hhmm(s.von)}–${hhmm(s.bis)}</button>`);
    const liste = Object.keys(auff).length ? `<div class="auff">${Object.entries(auff).map(([st, l]) => `<div><span style="color:${NAME[st][0]}">●</span> <b>${NAME[st][1]}</b> (${l.length}×, antippen zum Hinzoomen): ${l.join(" ")}</div>`).join("")}</div>`
      : `<div class="auff"><b>Füllmenge:</b> keine Auffälligkeiten</div>`;
    const pl = zl.ventil.filter((s) => s.st === "pendelt").map((s) => `<button class="spr" data-von="${s.von}" data-bis="${s.bis}">${hhmm(s.von)}–${hhmm(s.bis)}</button>`);
    const pendelListe = pl.length ? `<div class="auff"><span style="color:${VENTIL.pendelt[0]}">●</span> <b>Ventil pendelt</b> (antippen zum Hinzoomen): ${pl.join(" ")}</div>` : "";
    const chips = c.reihen.map((r) => `<button class="chip${this._aus.has(r.entity) ? " aus" : ""}" data-e="${r.entity}"><i style="background:${r.farbe}${r.achse === "C" ? "" : ";height:2px;border-top:2px dashed " + r.farbe + ";background:none"}"></i>${r.name}</button>`).join("");
    const zeit = [6, 12, 24].map((h) => `<button class="z${h === this._stunden ? " an" : ""}" data-h="${h}">${h} h</button>`).join("");
    this._root().innerHTML = `<ha-card header="${c.title}"><div class="wrap">
      <div class="kopf"><div class="zeit">${zeit}</div><div class="hint">Doppelklick ins Diagramm = 1 Stunde · Linien antippen zum Ein-/Ausblenden</div></div>
      <div class="plot"><svg viewBox="0 0 ${W} ${H}">${svg}</svg><div class="tip" style="display:none"></div></div>${AV_ZOOM_HTML}
      <div class="chips">${chips}</div>${liste}${pendelListe}
      ${summe}
      <div class="leg"><b>Betrieb:</b>${Object.values(BETRIEB).map(([f, n]) => `<span><i style="background:${f}"></i>${n}</span>`).join("")}</div>
      <div class="leg"><b>Füllmenge:</b>${Object.values(NAME).map(([f, n]) => `<span><i style="background:${f}"></i>${n}</span>`).join("")}<span>leer = nicht bewertet</span></div>
      <div class="leg"><b>Ventil:</b>${Object.values(VENTIL).map(([f, n]) => `<span><i style="background:${f}"></i>${n}</span>`).join("")}<span><i style="background:#fff;width:2px"></i>reißt auf</span>
        <b style="margin-left:10px">Extras:</b>${Object.values(EXTRA).map(([f, n]) => `<span><i style="background:${f}"></i>${n}</span>`).join("")}</div>
      <details><summary>So liest du die Grafik</summary><div class="in">
        <p><b>Durchgezogen, linke Achse (°C):</b> TH Kondensation, TL Verdampfung, Td Heißgas, Ts Sauggas, Ty flüssiges Kältemittel, TOut Vorlauf. <b>Gestrichelt, rechte Achse (% vom Maximum):</b> Pd Hochdruck (von 2,0 MPa), Ps Niederdruck (von 1,0 MPa), Kompressor-Hz (von 100 Hz), Ventil EEV (von 480 Schritten). Echte Werte zeigt der Finger bzw. die Maus.</p>
        <p><b>Abstände lesen:</b> Ts − TL = Überhitzung · TH − Ty = Unterkühlung · Td − TH = Heißgas-Überhitzung · TH − TOut = Abstand Kondensation zu Vorlauf. TH kommt aus Pd, TL aus Ps – darum laufen sie jeweils parallel.</p>
        <p><b>Zeilen oben (lückenlos, antippen zoomt hinein):</b> <b>Betrieb</b> = was die WP gerade tut (ruhiger Lauf, Frequenzwechsel = mehr als ± 4 Hz in 10 min, Anlauf = erste 15 min nach Start, Abtauen, 10 min danach, Ölrückführung, Warmwasser, aus). <b>Ventil</b> = regelt ruhig, steht auf der Mindestöffnung P64 oder pendelt (≥ 4× Aufreißen in 75 min); jeder weiße Strich ist ein Aufreißen um ≥ 30 Schritte. <b>Extras</b> = Nachtmodus wirksam, Heizstab E1 an. <b>Füllmenge</b> = passt sie? Median der letzten 30 Minuten ruhigen Betriebs, Unterkühlung und Überhitzung zusammen: zu viel = Unterkühlung hoch und Überhitzung nicht hoch, zu wenig = Unterkühlung niedrig und Überhitzung hoch; beide hoch = das Ventil, nicht die Füllmenge (siehe Zeile Ventil). Leer = nicht bewertet.</p>
      </div></details></div>
      <style>
        .wrap{padding:0 16px 14px}.plot{position:relative}svg{width:100%;display:block;font-family:inherit}
        .gl{stroke:var(--divider-color,rgba(127,127,127,.25));stroke-width:1}.cur{stroke:var(--primary-text-color);opacity:.6}
        .ax{font-size:12px;fill:var(--secondary-text-color)}.bt{font-size:11px;fill:var(--primary-text-color);font-weight:600}
        .kopf{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:8px;flex-wrap:wrap}
        .hint{font-size:12px;color:var(--secondary-text-color)}
        .zeit button,.chip{font:inherit;font-size:13px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color);
          border-radius:14px;padding:3px 10px;cursor:pointer;margin-right:4px}
        .zeit .an{background:var(--primary-color);color:var(--text-primary-color,#fff);border-color:var(--primary-color)}
        .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.chip{display:inline-flex;align-items:center;gap:6px}
        .chip i{display:inline-block;width:16px;height:4px;border-radius:2px}.chip.aus{opacity:.4;text-decoration:line-through}
        .leg{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12px;color:var(--secondary-text-color)}
        .leg span{display:inline-flex;align-items:center;gap:5px}.leg i{display:inline-block;width:14px;height:10px;border-radius:2px}
        .tip{position:absolute;top:30px;pointer-events:none;background:var(--card-background-color,#1c1c1c);border:1px solid var(--divider-color);
          border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.45;box-shadow:0 2px 8px rgba(0,0,0,.3);min-width:230px;z-index:2}
        .tip .r{display:flex;justify-content:space-between;gap:12px}
        details{margin-top:10px}summary{cursor:pointer;font-weight:500}.in{font-size:13px;color:var(--secondary-text-color)}
        .mk{cursor:pointer}.zl2{font-size:11px;fill:var(--secondary-text-color)}.leg b{color:var(--primary-text-color);font-weight:600}.auff{margin-top:10px;font-size:13px;line-height:1.6;color:var(--primary-text-color)}
        .spr{font:inherit;font-size:12px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color);
             border-radius:10px;padding:1px 7px;margin:2px 2px 0 0;cursor:pointer}
        ${AV_ZOOM_CSS}
      </style></ha-card>`;
    const root = this._root();
    root.querySelectorAll(".spr, .mk").forEach((b) => (b.onclick = () => avZoomAuf(this, +b.dataset.von, +b.dataset.bis)));
    avZoomBinden(root, this);
    root.querySelectorAll(".chip").forEach((b) => (b.onclick = () => { const e = b.dataset.e; this._aus.has(e) ? this._aus.delete(e) : this._aus.add(e); this._render(); }));
    root.querySelectorAll(".zeit button").forEach((b) => (b.onclick = () => { this._stunden = +b.dataset.h; this._view = null; this._geholt = 0; this._holen(); }));
    const svgEl = root.querySelector("svg"), tip = root.querySelector(".tip"), cur = root.querySelector("#cur");
    const zeigen = (ev) => {
      const r = svgEl.getBoundingClientRect(), cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
      if (cx < L || cx > W - R) { tip.style.display = cur.style.display = "none"; return; }
      const t = view[0] + ((cx - L) / (W - L - R)) * (view[1] - view[0]), d = new Date(t * 1000);
      cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.style.display = "";
      const z = (v, n) => { const f = num(v); return f === null ? "–" : f.toLocaleString("de-AT", { minimumFractionDigits: n, maximumFractionDigits: n }); };
      const seg = segs.find((s) => t >= s.von && t < s.bis), fz = (l) => (l || []).find((s) => t >= s.von && t < s.bis);
      const zb = fz(zl.betrieb), zv = fz(zl.ventil), ze = fz(zl.extra);
      const zz = (lab, M, s2, leer = "–") => `<div class="r"><span>${lab}</span><span>${s2 && M[s2.st] ? `<span style="color:${M[s2.st][0]}">●</span> ${M[s2.st][1]}` : leer}</span></div>`;
      tip.innerHTML = `<b>${d.toLocaleString("de-AT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</b>` +
        zz("Betrieb", BETRIEB, zb) + zz("Füllmenge", NAME, seg, "nicht bewertet") + zz("Ventil", VENTIL, zv) + (ze ? zz("Extras", EXTRA, ze) : "") +
        `<div style="border-top:1px solid var(--divider-color);margin:3px 0"></div>` +
        c.reihen.map((x2) => `<div class="r"><span><span style="color:${x2.farbe}">●</span> ${x2.name}</span><span>${z(this._wert(x2.entity, t), x2.dec ?? 1)} ${x2.unit}</span></div>`).join("");
      const px = (cx / W) * r.width;
      tip.style.left = (px > r.width / 2 ? px - 250 : px + 12) + "px";
      tip.style.display = "";
    };
    svgEl.addEventListener("mousemove", zeigen);
    svgEl.addEventListener("touchstart", zeigen, { passive: true });
    svgEl.addEventListener("mouseleave", () => { tip.style.display = cur.style.display = "none"; });
    avDoppelZoom(svgEl, this, W, L, R);
  }

  _spanne() {
    return [this._t0, this._t1];
  }

  _zeichnen() {
    this._nurSvg = true;
    try { this._render(); } finally { this._nurSvg = false; }
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-kk-analyse")) {
  customElements.define("avarma-kk-analyse", AvarmaKkAnalyseCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-kk-analyse", name: "Avarma Kältekreis-Analyse", description: "TH, TL, Td, Ts, Ty, Pd, Ps, Hz und EEV übereinander, markiert" });
}

// ---------------------------------------------------------------- Zwangsabtauung (Knopf mit Fortschritt)
// Liest button.wp_zwangsabtauung (Attribute phase, grund, frei_ab, start, abtau_start, typische_dauer_s).
// bereit → antippen (mit Sicherheitsabfrage) startet; danach bleibt der Knopf „gedrückt“ mit Fortschrittsbalken,
// bis die Abtauung zu Ende ist; gesperrt → Grund und „wieder ab …“.
class AvarmaAbtauKnopf extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = config;
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    const a = (s && s.attributes) || {};
    const key = JSON.stringify([s && s.state, a.phase, a.grund, a.frei_ab, a.abtau_start, this._fehler]);
    if (key !== this._key) { this._key = key; this._render(); }
    const laeuft = a.phase === "wartet" || a.phase === "laeuft";
    if (laeuft && !this._tick) this._tick = setInterval(() => this._render(), 1000);
    if (!laeuft && this._tick) { clearInterval(this._tick); this._tick = null; }
  }

  disconnectedCallback() {
    if (this._tick) { clearInterval(this._tick); this._tick = null; }
  }

  _render() {
    const s = this._hass && this._hass.states[this._c.entity];
    if (!s) { this._root().innerHTML = `<ha-card><div style="padding:16px">Zwangsabtauung nicht verfügbar</div></ha-card>`; return; }
    const a = s.attributes || {}, ph = a.phase || "bereit", jetzt = Date.now() / 1000, typ = a.typische_dauer_s || 300;
    let z1, z2, farbe, pct = null, klick = false, anim = false;
    if (ph === "bereit") { z1 = "Zwangs-Abtauung starten"; z2 = `Nur bei starker Vereisung. Taut ca. ${Math.round(typ / 60)} min ab und nimmt dabei Wärme aus dem Heizwasser.`; farbe = "#3fa9f5"; klick = true; }
    else if (ph === "gesperrt") { z1 = "Zwangs-Abtauung gesperrt"; z2 = (a.grund || "") + (a.frei_ab ? ` – wieder ab ${a.frei_ab}` : ""); farbe = "#8a96a3"; }
    else if (ph === "wartet") { z1 = "Zwangs-Abtauung gestartet"; z2 = "wartet, bis die Wärmepumpe mit dem Abtauen beginnt …"; farbe = "#3fa9f5"; anim = true; pct = 4; }
    else if (ph === "laeuft") {
      const t = jetzt - (a.abtau_start || jetzt), rest = Math.max(0, typ - t);
      pct = Math.min(97, 5 + (t / typ) * 92);
      z1 = "Zwangs-Abtauung läuft"; z2 = rest > 30 ? `noch etwa ${Math.ceil(rest / 60)} min` : "gleich fertig …"; farbe = "#3fa9f5";
    } else if (ph === "fertig") { z1 = "Abtauung beendet"; z2 = "der Verdampfer ist frei"; farbe = "#43a047"; pct = 100; }
    else { z1 = "Die WP hat nicht abgetaut"; z2 = "z. B. Lamelle zu warm oder Außen über P85 – die WP entscheidet selbst"; farbe = "#f5a623"; }
    if (this._fehler) z2 = this._fehler;
    this._root().innerHTML = `<ha-card class="${klick ? "an" : ""}" style="--f:${farbe}"><div class="hl"></div><div class="k">
        <div class="mitte"><ha-icon icon="mdi:snowflake-melt"></ha-icon><div class="z1">${z1}</div></div>
        <div class="z2">${z2}</div></div>
        ${pct !== null ? `<div class="pb"><div class="pf${anim ? " anim" : ""}" style="width:${pct}%;background:${farbe}"></div></div>` : ""}
      <style>
        ha-card{height:100%;box-sizing:border-box;overflow:hidden;cursor:${klick ? "pointer" : "default"};transition:transform .1s;position:relative;
                display:flex;flex-direction:column;container-type:inline-size}
        /* Hervorheben als eigene Schicht – funktioniert auch mit durchsichtigen Karten (Glass-Themes) */
        .hl{position:absolute;inset:0;background:var(--f);opacity:0;transition:opacity .15s;pointer-events:none}
        ha-card.an:hover .hl{opacity:.14}
        ha-card.an:active .hl{opacity:.22}
        ha-card.an:active{transform:scale(.99)}
        /* wie die EIN/AUS-Karte: Symbol groß in der Mitte, Text darunter; Hinweis klein rechts daneben */
        .k{flex:1;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:16px;padding:14px 20px;position:relative}
        .mitte{grid-column:2;display:flex;flex-direction:column;align-items:center;text-align:center}
        ha-icon{--mdc-icon-size:56px;color:var(--f)}
        .z1{font-size:clamp(17px,4.2cqw,21px);font-weight:500;color:var(--primary-text-color);margin-top:8px;line-height:1.25}
        .z2{grid-column:3;justify-self:end;align-self:center;max-width:200px;font-size:13px;line-height:1.45;color:var(--secondary-text-color);text-align:right}
        /* schmale Karte (nach Kartenbreite, nicht Bildschirm): Hinweis zentriert unter den Titel */
        @container (max-width:640px){.k{grid-template-columns:1fr;gap:6px}.mitte,.z2{grid-column:1}.z2{justify-self:center;text-align:center;max-width:340px}}
        .pb{position:relative;height:8px;margin:0 20px 14px;border-radius:4px;background:rgba(127,127,127,.2);overflow:hidden}
        .pf{height:100%;border-radius:4px;transition:width 1s linear}
        .pf.anim{width:30%!important;animation:lauf 1.4s ease-in-out infinite}
        @keyframes lauf{0%{margin-left:-30%}100%{margin-left:100%}}
      </style></ha-card>`;
    const card = this._root().querySelector("ha-card");
    card.onclick = async () => {
      if (!klick) return;
      if (!window.confirm(`Zwangs-Abtauung jetzt starten?\n\nDie Wärmepumpe taut etwa ${Math.round(typ / 60)} Minuten ab und holt sich dafür Wärme aus dem Heizwasser. Nur sinnvoll, wenn der Verdampfer sichtbar stark vereist ist.`)) return;
      this._fehler = null;
      try { await this._hass.callService("button", "press", { entity_id: this._c.entity }); }
      catch (e) { this._fehler = (e && e.message) || String(e); this._key = null; this._render(); }
    };
  }

  getCardSize() {
    return 2;
  }

  getGridOptions() {
    return { columns: 12, rows: 3 };
  }
}

if (!customElements.get("avarma-abtau-knopf")) {
  customElements.define("avarma-abtau-knopf", AvarmaAbtauKnopf);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-abtau-knopf", name: "Avarma Zwangsabtauung", description: "Knopf mit Sicherheitsabfrage und Fortschritt" });
}

// ---------------------------------------------------------------- Zeitprogramm (Schaltuhr)
// Liest sensor.wp_zeitprogramm (Attribute aktiv, eintraege, naechste, log, betriebsart, ein) und speichert jede Änderung
// sofort über die Aktion avarma.zeitprogramm_setzen. Schaltet nach der Uhr von Home Assistant.
class AvarmaZeitprogramm extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = config;
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    const a = (s && s.attributes) || {};
    const key = JSON.stringify([a.aktiv, a.eintraege, a.naechste, a.log, a.betriebsart, a.ein, a.warmwasser_moeglich, a.ww, a.warnungen, a.wartet, a.frost]);
    if (key === this._key || this._bearbeitet) return;  // während Eingabe nicht neu zeichnen
    this._key = key;
    this._ein = JSON.parse(JSON.stringify(a.eintraege || [])).map(({ text, ...e }) => e);
    this._a = a;
    this._render();
  }

  async _speichern(daten) {
    this._fehler = null;
    try { await this._hass.callService("avarma", "zeitprogramm_setzen", daten); }
    catch (e) { this._fehler = (e && e.message) || String(e); this._key = null; this._render(); }
  }

  _liste() {
    return this._speichern({ eintraege: this._ein });
  }

  _render() {
    const a = this._a || {}, ein = this._ein || [];
    const AKT = [["heizen", "Heizen"], ["heizen_ww", "Heizen + Warmwasser"], ["ww", "Warmwasser"], ["aus", "Wärmepumpe aus"], ["ein", "Wärmepumpe ein"]];
    const ww = a.ww || {}, z1 = (v) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("de-AT", { maximumFractionDigits: 1 }));
    const unten = ww.soll != null && ww.hysterese != null ? z1(ww.soll - ww.hysterese) : "Soll − Hysterese";
    const ERKL = {
      heizen: "Nur Heizen – der Warmwasserspeicher wird in dieser Zeit nicht nachgeladen.",
      heizen_ww: `Heizen, und der Speicher wird bei Bedarf geladen: unter ${unten} °C bis ${z1(ww.soll)} °C (P04, Hysterese P07).`,
      ww: `Nur Warmwasser – die Heizung ist aus. Speicher bei Bedarf unter ${unten} °C bis ${z1(ww.soll)} °C.`,
      aus: "Wärmepumpe aus (Nachtpause). Wird bei Frost (unter 0 °C außen) nicht ausgeführt.",
      ein: "Wärmepumpe wieder ein – sie arbeitet dann in der eingestellten Betriebsart weiter.",
    };
    const TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
    // Hinweise je Zeile: doppelt, widersprüchlich, „Ein“ ohne „Aus“ bzw. „Aus“ ohne „Ein“ (nur aktive Einträge)
    const REG = (x) => (x === "ein" || x === "aus" ? "onoff" : "modus");
    const tagGleich = (x, y) => (x.tage || []).some((t) => (y.tage || []).includes(t));
    const hinweis = (e, i) => {
      if (!e.aktiv) return "";
      const h = [];
      const vor = ein.findIndex((x, j) => j < i && x.aktiv && x.zeit === e.zeit && REG(x.aktion) === REG(e.aktion) && tagGleich(x, e));
      if (vor >= 0) h.push(ein[vor].aktion === e.aktion ? "Doppelt – dieselbe Schaltzeit gibt es schon weiter oben. Eine davon löschen."
        : "Widerspruch – zur selben Zeit steht weiter oben eine andere Betriebsart. Nur eine bleibt wirksam.");
      if (e.aktion === "ein" && !ein.some((x) => x.aktiv && x.aktion === "aus" && tagGleich(x, e)))
        h.push("Überflüssig – es gibt keine aktive „Wärmepumpe aus“-Zeit. Dieser Eintrag schaltet die WP sonst täglich wieder ein, auch wenn du sie absichtlich von Hand ausgeschaltet hast.");
      if (e.aktion === "aus" && !ein.some((x) => x.aktiv && x.aktion === "ein" && tagGleich(x, e)))
        h.push("Es fehlt eine „Wärmepumpe ein“-Zeit – die WP bliebe nach dem Ausschalten aus, bis sie jemand von Hand einschaltet.");
      return h.map((t) => `<div class="zhinw">⚠️ ${t}</div>`).join("");
    };
    const zeilen = ein.map((e, i) => `<div class="z${e.aktiv ? "" : " inaktiv"}" data-i="${i}">
        <ha-switch class="za" ${e.aktiv ? "checked" : ""} title="Schaltzeit ein/aus"></ha-switch>
        <input class="zt" type="time" value="${e.zeit}">
        <div class="tg">${TAGE.map((t, d) => `<button class="tag${e.tage.includes(d) ? " an" : ""}" data-d="${d}">${t}</button>`).join("")}</div>
        <select class="ak">${AKT.map(([k, n]) => { const ww = k.includes("ww") && a.warmwasser_moeglich === false;
          return `<option value="${k}"${k === e.aktion ? " selected" : ""}${ww && k !== e.aktion ? " disabled" : ""}>${n}${ww ? " – nicht möglich (P63 = 0)" : ""}</option>`; }).join("")}</select>
        <button class="del" title="Schaltzeit löschen"><ha-icon icon="mdi:delete-outline"></ha-icon></button>
        <div class="erkl">${ERKL[e.aktion] || ""}</div>${hinweis(e, i)}</div>`).join("");
    const log = (a.log || []).slice(0, 6).map((l) => `<div class="lg${l.ok ? "" : " f"}"><span>${l.zeit}</span>${l.text}</div>`).join("");
    this._root().innerHTML = `<ha-card><div class="w">
      <div class="kopf"><ha-icon icon="mdi:calendar-clock" class="${a.aktiv ? "on" : ""}"></ha-icon>
        <div class="kt"><div class="t1">Zeitprogramm ${a.aktiv ? "aktiv" : "aus"}</div>
          <div class="t2">${a.aktiv ? (a.naechste ? `Nächste Schaltung: <b>${a.naechste}</b>` : "Keine aktive Schaltzeit") : "Schaltzeiten werden nicht ausgeführt"}</div>
          <div class="t3">Jetzt: ${a.betriebsart || "–"} · Wärmepumpe ${a.ein === true ? "ein" : a.ein === false ? "aus" : "–"}</div></div>
        <ha-switch class="haupt" ${a.aktiv ? "checked" : ""}></ha-switch></div>
      ${this._fehler ? `<div class="err">${this._fehler}</div>` : ""}
      <div class="ue">Schaltzeiten</div>
      ${a.wartet ? `<div class="hinw">⏳ ${a.wartet}</div>` : ""}
      ${(a.warnungen || []).map((w) => `<div class="hinw rot">⚠️ ${w}</div>`).join("")}
      ${a.frost ? `<div class="hinw">❄️ Frost: „Wärmepumpe aus“ wird gerade nicht ausgeführt.</div>` : ""}
      ${a.warmwasser_moeglich === false ? `<div class="hinw">Warmwasser ist an dieser Wärmepumpe aus (P63 = 0) – Betriebsarten mit Warmwasser nimmt sie nicht an.</div>` : ""}
      ${zeilen || `<div class="leer">Noch keine Schaltzeit. Unten eine hinzufügen oder eine Vorlage wählen.</div>`}
      <div class="knoepfe"><button class="neu"><ha-icon icon="mdi:plus"></ha-icon>Schaltzeit hinzufügen</button>
        <span class="vl">Vorlagen:</span><button class="vor" data-v="ww">Warmwasser nur abends</button><button class="vor" data-v="nacht">Nachtpause</button></div>
      ${log ? `<div class="ue">Zuletzt</div>${log}` : ""}
      <details><summary>So funktioniert das Zeitprogramm</summary><div class="in">
        <p>Zu jeder Schaltzeit setzt die Integration die <b>Betriebsart</b> oder schaltet die <b>Wärmepumpe ein bzw. aus</b> – an den markierten Wochentagen. Bis zur nächsten Schaltzeit bleibt es so. Beispiel „Warmwasser nur abends“: 19:00 → Heizen + Warmwasser, 20:00 → Heizen.</p>
        <p>Geschaltet wird nach der Uhr von Home Assistant. Die Zeitsteuerung am Display der WP wird dafür nicht gebraucht und sollte aus sein. Beim Einschalten des Zeitprogramms und nach einem Neustart stellt die Integration gleich den Stand her, der laut Plan gerade gelten soll. Geschrieben wird nur, wenn sich etwas ändert; jede Schaltung steht im Logbuch.</p>
        <p><b>Warmwasser:</b> Wann der Speicher geladen wird, entscheidet weiter die Wärmepumpe (Soll P04, Hysterese P07). Das Zeitprogramm legt nur fest, <b>wann</b> sie es darf. Eine laufende Ladung oder Legionellenschaltung wird nicht abgebrochen – das Umschalten wartet, bis sie fertig ist (höchstens 60 Minuten). Fällt die Startzeit der Legionellenschaltung (P11) in eine Zeit ohne Warmwasser, erscheint oben ein Hinweis.</p>
        <p><b>Nachtpause:</b> Ist die WP aus, pausiert die eigene Regelung und lernt nichts; nach dem Einschalten lernt sie erst nach 2 Stunden Anlauf weiter. Bei Frost wird „aus“ nicht ausgeführt.</p>
      </div></details></div>
      <style>
        .w{padding:16px}
        .kopf{display:flex;align-items:center;gap:14px}
        .kopf ha-icon{--mdc-icon-size:40px;color:var(--disabled-text-color,#8a96a3)}.kopf ha-icon.on{color:var(--primary-color)}
        .kt{flex:1;min-width:0}.t1{font-size:20px;font-weight:500;color:var(--primary-text-color)}
        .t2{font-size:14px;color:var(--primary-text-color);margin-top:2px}.t3{font-size:12px;color:var(--secondary-text-color);margin-top:2px}
        .err{margin-top:10px;padding:8px 10px;border-radius:8px;background:rgba(229,72,77,.15);color:var(--primary-text-color);font-size:13px}
        .ue{margin:18px 0 6px;font-size:13px;font-weight:600;color:var(--secondary-text-color);text-transform:uppercase;letter-spacing:.04em}
        .z{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--divider-color,rgba(127,127,127,.2))}
        .z.inaktiv{opacity:.5}
        .zt{font:inherit;font-size:18px;padding:4px 6px;border-radius:8px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color)}
        .tg{display:flex;gap:3px}
        .tag{font:inherit;font-size:12px;width:32px;height:30px;border-radius:8px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--secondary-text-color);cursor:pointer;padding:0}
        .tag.an{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
        .ak{font:inherit;font-size:14px;padding:6px 8px;border-radius:8px;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:var(--card-background-color,transparent);color:var(--primary-text-color);flex:1;min-width:170px}
        .del{background:none;border:none;color:var(--secondary-text-color);cursor:pointer;padding:4px}
        .knoepfe{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
        .neu,.vor{font:inherit;font-size:13px;display:inline-flex;align-items:center;gap:4px;border-radius:16px;padding:6px 12px;cursor:pointer;
             border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color)}
        .neu{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
        .neu ha-icon{--mdc-icon-size:18px}.vl{font-size:12px;color:var(--secondary-text-color);margin-left:6px}
        .hinw{font-size:13px;color:var(--secondary-text-color);border-left:3px solid #f5c33b;padding:4px 8px;margin-bottom:6px;background:rgba(245,195,59,.08);border-radius:0 6px 6px 0}
        .hinw.rot{border-left-color:#e5484d;background:rgba(229,72,77,.1)}
        .zhinw{flex-basis:100%;font-size:12px;margin:2px 0 0 62px;padding:3px 8px;border-left:3px solid #f5c33b;background:rgba(245,195,59,.1);border-radius:0 6px 6px 0;color:var(--primary-text-color)}
        .erkl{flex-basis:100%;font-size:12px;color:var(--secondary-text-color);margin:-2px 0 0 62px}
        .leer{font-size:13px;color:var(--secondary-text-color);padding:6px 0}
        .lg{font-size:13px;color:var(--primary-text-color);padding:2px 0}.lg span{color:var(--secondary-text-color);margin-right:8px}.lg.f{color:#e5484d}
        details{margin-top:14px}summary{cursor:pointer;font-weight:500}.in{font-size:13px;color:var(--secondary-text-color)}
      </style></ha-card>`;
    const r = this._root();
    r.querySelector(".haupt").addEventListener("change", (ev) => this._speichern({ aktiv: ev.target.checked }));
    r.querySelectorAll(".z").forEach((z) => {
      const i = +z.dataset.i, e = this._ein[i];
      z.querySelector(".za").addEventListener("change", (ev) => { e.aktiv = ev.target.checked; this._liste(); });
      const zt = z.querySelector(".zt");
      zt.addEventListener("focus", () => (this._bearbeitet = true));
      zt.addEventListener("blur", () => { this._bearbeitet = false; });
      zt.addEventListener("change", () => { if (zt.value) { e.zeit = zt.value; this._liste(); } });
      z.querySelectorAll(".tag").forEach((b) => (b.onclick = () => {
        const d = +b.dataset.d;
        e.tage = e.tage.includes(d) ? e.tage.filter((x) => x !== d) : [...e.tage, d].sort();
        if (!e.tage.length) e.tage = [d];  // mindestens ein Tag
        this._liste();
      }));
      z.querySelector(".ak").addEventListener("change", (ev) => { e.aktion = ev.target.value; this._liste(); });
      z.querySelector(".del").onclick = () => { this._ein.splice(i, 1); this._liste(); };
    });
    const alle = [0, 1, 2, 3, 4, 5, 6];
    r.querySelector(".neu").onclick = () => { this._ein.push({ zeit: "07:00", tage: alle, aktion: "heizen", aktiv: true }); this._liste(); };
    r.querySelectorAll(".vor").forEach((b) => (b.onclick = () => {
      const v = b.dataset.v === "ww"
        ? [{ zeit: "19:00", tage: alle, aktion: "heizen_ww", aktiv: true }, { zeit: "20:00", tage: alle, aktion: "heizen", aktiv: true }]
        : [{ zeit: "22:00", tage: alle, aktion: "aus", aktiv: true }, { zeit: "05:00", tage: alle, aktion: "ein", aktiv: true }];
      this._ein.push(...v); this._liste();
    }));
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-zeitprogramm")) {
  customElements.define("avarma-zeitprogramm", AvarmaZeitprogramm);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-zeitprogramm", name: "Avarma Zeitprogramm", description: "Schaltuhr für Betriebsart und Ein/Aus" });
}

// ---------------------------------------------------------------- Warmwasser (Status + hydraulisches Schema)
// Liest sensor.wp_warmwasser. Schema: Wärmepumpe → Vorlauf → 3-Wege-Ventil G1 → Heizung oder Speicher (Heizschlange),
// gemeinsamer Rücklauf mit Pumpe C1. Der aktive Weg leuchtet und „fließt“, der Speicher färbt sich nach seiner Temperatur.
class AvarmaWarmwasser extends HTMLElement {
  _root() {
    return this.shadowRoot || this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._c = { zeitprogramm_pfad: "/waermepumpe/zeitprogramm", ...config };
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    const key = s ? JSON.stringify([s.state, s.attributes]) : "x";
    if (key === this._key) return;
    this._key = key;
    this._s = s;
    this._render(s);
  }

  // Vorschau mit Testwerten: nur Anzeige, an die WP wird nichts geschrieben
  _testwerte(a) {
    const v = this._vorschau, t = this._vt || 0;
    const lad = 25 + (t % 66) * 0.5; // Speicher erwärmt sich in der Vorschau von 25 auf 58 °C
    const basis = { ...a, soll: a.soll ?? 50, hysterese: a.hysterese ?? 5, laedt_ab: a.laedt_ab ?? 45, e1_an: false, pumpe: true, kompressor: true };
    const F = {
      heizen: { status: "warm", tdhw: 52, laedt: false, vorlauf: 38.5, ruecklauf: 33.0, betriebsart: "Heizen + Warmwasser" },
      laedt: { status: "laedt", tdhw: lad, laedt: true, vorlauf: lad + 6, ruecklauf: lad + 1, betriebsart: "Heizen + Warmwasser" },
      laedt_e1: { status: "laedt", tdhw: lad, laedt: true, e1_an: true, vorlauf: lad + 6, ruecklauf: lad + 1, betriebsart: "Heizen + Warmwasser" },
      legionellen: { status: "legionellen", tdhw: 55 + (t % 40) * 0.25, laedt: true, e1_an: true, vorlauf: 62, ruecklauf: 57, betriebsart: "Heizen + Warmwasser" },
      kalt: { status: "wartet", tdhw: 20, laedt: false, kompressor: false, pumpe: false, vorlauf: 25, ruecklauf: 24, betriebsart: "Heizen + Warmwasser" },
      wartet: { status: "wartet", tdhw: 41, laedt: false, kompressor: false, pumpe: false, vorlauf: 30, ruecklauf: 29, betriebsart: "Heizen + Warmwasser" },
      gesperrt: { status: "gesperrt", tdhw: 39, laedt: false, vorlauf: 37, ruecklauf: 32, betriebsart: "Heizen", frei_ab: "17:00" },
    }[v];
    return { ...basis, ...F };
  }

  _render(s) {
    if (!s) { this._root().innerHTML = `<ha-card><div style="padding:16px">Warmwasser nicht verfügbar</div></ha-card>`; return; }
    clearTimeout(this._vtimer);
    if (this._vorschau) {
      s = { ...s, attributes: this._testwerte(s.attributes || {}) };
      if (["laedt", "laedt_e1", "legionellen"].includes(this._vorschau)) {
        this._vtimer = setTimeout(() => { this._vt = (this._vt || 0) + 1; this._render(this._s); }, 500);
      }
    }
    const a = s.attributes || {}, st = a.status;
    const z = (v, d = 1) => (v === null || v === undefined ? "–" : Number(v).toLocaleString("de-AT", { minimumFractionDigits: d, maximumFractionDigits: d }));
    const KOPF = {
      laedt: ["mdi:fire", "#e5484d", "Speicher wird geladen"],
      warm: ["mdi:check-circle", "#43a047", "Speicher warm"],
      wartet: ["mdi:timer-sand", "#f5c33b", "Speicher kühl – wartet auf die Wärmepumpe"],
      legionellen: ["mdi:bacteria", "#c06bd6", "Legionellenschaltung läuft"],
      gesperrt: ["mdi:lock-clock", "#8a96a3", a.frei_ab ? `Warmwasser gesperrt – frei ab ${a.frei_ab}` : `Warmwasser gesperrt (Betriebsart ${a.betriebsart || "–"})`],
      wp_aus: ["mdi:power", "#8a96a3", "Wärmepumpe aus"],
      aus: ["mdi:water-off", "#8a96a3", "Kein Warmwasserspeicher (P63 = 0)"],
    }[st] || ["mdi:water-boiler", "#8a96a3", s.state];
    // Farbe nach Temperatur, bezogen auf Soll (P04) und Einschaltpunkt (Soll − P07):
    // ab dem Einschaltpunkt hellrot → am Soll dunkelrot; 5–10 K darunter hellblau → sehr kalt dunkelblau
    const soll = a.soll ?? 50, ein = a.laedt_ab ?? soll - 5;
    const STOPS = [
      [ein - 30, [20, 45, 120]],   // ganz kalt: dunkelblau
      [ein - 10, [70, 140, 225]],  // kalt: blau
      [ein - 5, [165, 210, 245]],  // knapp: hellblau
      [ein, [255, 150, 140]],      // Einschaltpunkt: hellrot
      [soll, [215, 40, 45]],       // Soll: rot
      [soll + 15, [130, 10, 20]],  // darüber (Legionellen): dunkelrot
    ];
    const farbe = (t) => {
      if (t === null || t === undefined) return "#8a96a3";
      if (t <= STOPS[0][0]) return `rgb(${STOPS[0][1]})`;
      for (let i = 1; i < STOPS.length; i++) {
        const [t1, c1] = STOPS[i], [t0, c0] = STOPS[i - 1];
        if (t <= t1) { const f = (t - t0) / (t1 - t0); return `rgb(${c0.map((x, k) => Math.round(x + (c1[k] - x) * f))})`; }
      }
      return `rgb(${STOPS[STOPS.length - 1][1]})`;
    };
    const tank = farbe(a.tdhw), tankUnten = farbe(a.tdhw === null || a.tdhw === undefined ? null : a.tdhw - 4);
    const zumSpeicher = !!a.laedt || st === "legionellen", zurHeizung = !zumSpeicher && !!a.kompressor;
    const VL = "#e5484d", RL = "#3fa9f5", AUS = "rgba(140,150,160,.45)";
    const rohr = (d, an, f) => `<path d="${d}" fill="none" stroke="${an ? f : AUS}" stroke-width="${an ? 8 : 6}" stroke-linecap="round" stroke-linejoin="round"/>` +
      (an ? `<path d="${d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5" stroke-dasharray="6 14" class="fluss" stroke-linecap="round"/>` : "");
    const svg = `
      <defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tank}"/><stop offset="1" stop-color="${tankUnten}"/></linearGradient>
        <clipPath id="tk"><rect x="452" y="172" width="136" height="196" rx="40"/></clipPath></defs>
      <!-- Vorlauf: WP → Ventil -->
      ${rohr("M190 130 H352", zumSpeicher || zurHeizung, VL)}
      <!-- Heizkreis: Ventil → Heizkörper → Rücklauf -->
      ${rohr("M368 130 H640", zurHeizung, VL)}
      ${rohr("M760 150 V405 H110 V310", zurHeizung, RL)}
      <!-- Speicher: Ventil → Heizschlange → Rücklauf -->
      ${rohr("M360 146 V220 H470", zumSpeicher, VL)}
      ${rohr("M470 330 H410 V405", zumSpeicher, RL)}
      ${zumSpeicher && !zurHeizung ? rohr("M410 405 H110 V310", true, RL) : ""}
      <!-- Wärmepumpe -->
      <rect x="30" y="80" width="160" height="230" rx="16" class="box"/>
      <text x="110" y="112" class="tt" text-anchor="middle">Wärmepumpe</text>
      <text x="110" y="160" class="kl" text-anchor="middle">Vorlauf</text><text x="110" y="184" class="gw" text-anchor="middle">${z(a.vorlauf)} °C</text>
      <text x="110" y="226" class="kl" text-anchor="middle">Rücklauf</text><text x="110" y="250" class="gw" text-anchor="middle">${z(a.ruecklauf)} °C</text>
      <text x="110" y="290" class="kl" text-anchor="middle">${a.kompressor ? "Kompressor läuft" : "Kompressor steht"}</text>
      <!-- Pumpe C1 -->
      <g transform="translate(250 405)"><circle r="17" class="pumpe${a.pumpe ? " an" : ""}"/><path d="M7 -9 L-10 0 L7 9 Z" class="pf${a.pumpe ? " an" : ""}"/></g>
      <text x="250" y="445" class="kl" text-anchor="middle">Pumpe C1</text>
      <text x="560" y="430" class="kl" text-anchor="middle">Rücklauf</text>
      <!-- 3-Wege-Ventil -->
      <g transform="translate(360 130)"><path d="M-18 -12 L0 0 L-18 12 Z M18 -12 L0 0 L18 12 Z M-12 18 L0 0 L12 18 Z" class="ventil"/>
        <circle r="5" class="vp"/></g>
      <text x="360" y="100" class="kl" text-anchor="middle">3-Wege-Ventil (G1)</text>
      <text x="370" y="246" class="kl">${zumSpeicher ? "→ Speicher" : zurHeizung ? "→ Heizung" : "–"}</text>
      <!-- Heizkörper -->
      <g transform="translate(640 92)">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${i * 20}" y="0" width="14" height="76" rx="5" class="hk${zurHeizung ? " an" : ""}"/>`).join("")}</g>
      <text x="700" y="198" class="tt" text-anchor="middle">Heizung</text>
      <!-- Speicher -->
      <rect x="450" y="170" width="140" height="200" rx="42" class="box"/>
      <rect x="452" y="172" width="136" height="196" rx="40" fill="url(#tg)" opacity=".85" clip-path="url(#tk)"/>
      <path d="M470 220 C560 230 560 250 470 255 C560 262 560 282 470 290 C560 298 560 318 470 330" fill="none" stroke="${zumSpeicher ? VL : "rgba(255,255,255,.55)"}" stroke-width="4"/>
      ${a.e1_an !== undefined ? `<rect x="586" y="336" width="18" height="24" rx="3" class="flansch"/>
        <path d="M604 348 H586 q -6 -11 -12 0 q -6 11 -12 0 q -6 -11 -12 0 q -6 11 -12 0 q -6 -11 -12 0 q -6 11 -12 0" fill="none" stroke-linecap="round" stroke-linejoin="round" class="e1${a.e1_an ? " an" : ""}"/>
        <text x="612" y="377" class="kl">Heizstab E1${a.e1_an ? " an" : ""}</text>` : ""}
      <text x="520" y="161" class="tt" text-anchor="middle">Speicher</text>
      <text x="520" y="208" class="gross" text-anchor="middle">${z(a.tdhw)} °C</text>
      ${st === "legionellen" ? `<circle cx="554" cy="275" r="30" class="legkreis"/><text x="554" y="292" class="legsym" text-anchor="middle">🦠</text>
        <text x="610" y="236" class="leggross">Legionellen</text><text x="610" y="262" class="leggross">Programm</text>` : ""}
      <text x="620" y="300" class="kl">Soll ${z(a.soll, 0)} °C</text>
      <text x="620" y="320" class="kl">lädt ab ${z(a.laedt_ab)} °C</text>`;
    const lg = a.legionellen || {};
    const legText = lg.modus === 2 || lg.modus === null || lg.modus === undefined ? "aus (P14 = 2)"
      : `alle ${z(lg.intervall_tage, 0)} Tage um ${String(lg.startstunde ?? "–").padStart(2, "0")}:00 auf ${z(lg.temperatur, 0)} °C für ${z(lg.dauer_min, 0)} min`;
    const plan = (a.fenster || []).length ? a.fenster.map((f) => `<li>${f}</li>`).join("") : "";
    this._root().innerHTML = `<ha-card><div class="w">
      <div class="kopf"><ha-icon icon="${KOPF[0]}" style="color:${KOPF[1]}"></ha-icon><div>
        <div class="t1">${KOPF[2]}</div>
        <div class="t2">Speicher ${z(a.tdhw)} °C · Soll ${z(a.soll, 0)} °C · lädt wieder unter ${z(a.laedt_ab)} °C</div></div></div>
      ${(a.warnungen || []).map((w) => `<div class="hinw rot">⚠️ ${w}</div>`).join("")}
      ${this._vorschau ? `<div class="hinw vor">👁 Vorschau mit Testwerten – die Wärmepumpe tut dabei nichts.</div>` : ""}
      <svg viewBox="0 72 800 383" class="schema">${svg}</svg>
      <div class="raster">
        <div class="feld"><div class="fk">Heute</div><div class="fw">${a.ladungen_heute ?? 0} ${a.ladungen_heute === 1 ? "Ladung" : "Ladungen"} · ${a.minuten_heute ?? 0} min</div>
          <div class="fu">${a.e1_minuten_heute ? `davon ${a.e1_minuten_heute} min mit Heizstab` : "ohne Heizstab"}${a.letzte_ladung ? ` · zuletzt ${a.letzte_ladung}` : ""}</div></div>
        <div class="feld"><div class="fk">Legionellenschaltung</div><div class="fw">${legText}</div>
          <div class="fu">${a.letzte_legionellen ? `zuletzt ${a.letzte_legionellen}` : "noch nicht beobachtet"}</div></div>
        <div class="feld"><div class="fk">Betriebsart jetzt</div><div class="fw">${a.betriebsart || "–"}</div>
          <div class="fu">${a.frei_ab ? `Warmwasser laut Zeitprogramm ab ${a.frei_ab}` : "Warmwasser erlaubt, wann die WP es braucht"}</div></div>
      </div>
      ${plan ? `<div class="ue">Zeitprogramm</div><ul class="plan">${plan}</ul>` : ""}
      ${this._c.zeitprogramm_pfad ? `<button class="zp"><ha-icon icon="mdi:calendar-clock"></ha-icon>${plan ? "Zeitprogramm bearbeiten" : "Warmwasser-Zeiten festlegen (Zeitprogramm)"} →</button>` : ""}
      <div class="vleiste"><span>Vorschau:</span>${[["", "Live"], ["heizen", "Heizen"], ["laedt", "Speicher lädt"], ["laedt_e1", "Lädt + Heizstab"], ["legionellen", "Legionellen"], ["wartet", "Wartet"], ["kalt", "Kalt"], ["gesperrt", "Gesperrt"]]
        .map(([k, n]) => `<button class="vk${(this._vorschau || "") === k ? " an" : ""}" data-v="${k}">${n}</button>`).join("")}</div>
      <details><summary>Wie die Wärmepumpe Warmwasser macht</summary><div class="in">
        <p>Fällt der Speicher unter <b>Soll − Hysterese</b> (P04 − P07), stellt die WP das <b>3-Wege-Ventil G1</b> auf den Speicher und heizt das Wasser über die Heizschlange bis zum <b>Soll P04</b>. Danach schaltet sie zurück auf die Heizung. Der Kompressor schafft höchstens P35 (Techniker); darüber hilft – falls vorhanden – der <b>Heizstab E1</b>, unter der Außentemperatur P23 auch schon früher.</p>
        <p><b>Legionellenschaltung:</b> alle P10 Tage zur Stunde P11 heizt sie den Speicher auf P13 und hält das P12 Minuten (P14: 0 automatisch, 1 manuell, 2 aus). Sie sollte in eine Zeit fallen, in der Warmwasser erlaubt ist – sonst warnt diese Seite.</p>
        <p><b>Zeitprogramm:</b> legt nur fest, <b>wann</b> Warmwasser erlaubt ist. Eine laufende Ladung oder Legionellenschaltung wird dabei nicht abgebrochen.</p>
      </div></details></div>
      <style>
        .w{padding:16px}
        .kopf{display:flex;align-items:center;gap:14px}.kopf ha-icon{--mdc-icon-size:44px}
        .t1{font-size:22px;font-weight:600;color:var(--primary-text-color);line-height:1.2}.t2{font-size:13px;color:var(--secondary-text-color);margin-top:3px}
        .hinw{margin-top:10px;font-size:13px;padding:6px 10px;border-radius:0 6px 6px 0;border-left:3px solid #e5484d;background:rgba(229,72,77,.1);color:var(--primary-text-color)}
        .schema{width:100%;max-width:820px;display:block;margin:12px auto 4px;font-family:inherit}
        .box{fill:rgba(127,127,127,.08);stroke:var(--divider-color,rgba(127,127,127,.5));stroke-width:2}
        .tt{font-size:17px;font-weight:600;fill:var(--primary-text-color)}.kl{font-size:14px;fill:var(--secondary-text-color)}
        .gw{font-size:20px;font-weight:600;fill:var(--primary-text-color)}.gross{font-size:30px;font-weight:700;fill:var(--primary-text-color)}
        .leg{font-size:14px;font-weight:600;fill:#c06bd6}
        .pumpe{fill:var(--card-background-color,#1c1c1c);stroke:${AUS};stroke-width:3}.pumpe.an{stroke:${RL}}
        .pf{fill:${AUS}}.pf.an{fill:${RL}}
        .ventil{fill:var(--card-background-color,#1c1c1c);stroke:var(--primary-text-color);stroke-width:2}.vp{fill:var(--primary-text-color)}
        .hk{fill:rgba(127,127,127,.15);stroke:${AUS};stroke-width:2}.hk.an{fill:rgba(229,72,77,.25);stroke:${VL}}
        .e1{stroke:${AUS};stroke-width:4}.e1.an{stroke:#ff9800;filter:drop-shadow(0 0 6px #ff9800)}
        .flansch{fill:var(--card-background-color,#1c1c1c);stroke:var(--divider-color,rgba(127,127,127,.6));stroke-width:2}
        .legkreis{fill:rgba(192,107,214,.25);stroke:#c06bd6;stroke-width:2}.legsym{font-size:42px}
        .leggross{font-size:21px;font-weight:700;fill:#c06bd6}
        .fluss{animation:fl 1.2s linear infinite}@keyframes fl{to{stroke-dashoffset:-20}}
        .raster{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-top:6px}
        .feld{border:1px solid var(--divider-color,rgba(127,127,127,.3));border-radius:12px;padding:10px 12px}
        .fk{font-size:12px;color:var(--secondary-text-color);text-transform:uppercase;letter-spacing:.04em}
        .fw{font-size:16px;font-weight:500;color:var(--primary-text-color);margin-top:2px}.fu{font-size:12px;color:var(--secondary-text-color);margin-top:2px}
        .ue{margin:14px 0 4px;font-size:12px;font-weight:600;color:var(--secondary-text-color);text-transform:uppercase;letter-spacing:.04em}
        .plan{margin:0;padding-left:18px;font-size:14px;color:var(--primary-text-color)}
        .zp{margin-top:12px;font:inherit;font-size:14px;display:inline-flex;align-items:center;gap:6px;border-radius:18px;padding:7px 14px;cursor:pointer;
            border:1px solid var(--primary-color);background:none;color:var(--primary-color)}.zp ha-icon{--mdc-icon-size:18px}
        details{margin-top:12px}summary{cursor:pointer;font-weight:500}.in{font-size:13px;color:var(--secondary-text-color)}
        .hinw.vor{border-left-color:var(--primary-color);background:rgba(3,169,244,.1)}
        .vleiste{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:14px;font-size:12px;color:var(--secondary-text-color)}
        .vk{font:inherit;font-size:12px;border-radius:14px;padding:4px 10px;cursor:pointer;border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color)}
        .vk.an{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
      </style></ha-card>`;
    this._root().querySelectorAll(".vk").forEach((b) => (b.onclick = () => {
      this._vorschau = b.dataset.v || null; this._vt = 0; this._render(this._s);
    }));
    const zp = this._root().querySelector(".zp");
    if (zp) zp.onclick = () => {
      history.pushState(null, "", this._c.zeitprogramm_pfad);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
    };
  }

  disconnectedCallback() {
    clearTimeout(this._vtimer);
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-warmwasser")) {
  customElements.define("avarma-warmwasser", AvarmaWarmwasser);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-warmwasser", name: "Avarma Warmwasser", description: "Speicher, Ventil und Legionellen mit hydraulischem Schema" });
}

// ---------------------------------------------------------------- Warmwasser-Verlauf (2 Tage bis 1 Jahr, scrollbar)
// Bis 7 Tage: genauer Verlauf (Speicher, Soll, Ventil auf Warmwasser, Legionellen). Ab 30 Tagen: Langzeitstatistik von HA
// (Speicher Mittel mit Min/Max-Band, Soll, Ladezeit je Tag als Balken) – die bleibt dauerhaft erhalten, auch über ein Jahr.
class AvarmaWwVerlauf extends HTMLElement {
  setConfig(config) {
    if (!config.speicher) throw new Error("speicher fehlt");
    this._c = { titel: "Speicher – Verlauf", ...config };
    this._tage = 2;
    this._view = null;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._geladen || Date.now() - this._geladen > 5 * 60000) this._holen();
  }

  _spanne() {
    return [this._t1 - this._tage * 86400, this._t1];
  }

  async _holen() {
    this._geladen = Date.now();
    const c = this._c, t1 = Math.floor(Date.now() / 1000), t0 = t1 - this._tage * 86400;
    const iso = (t) => new Date(t * 1000).toISOString();
    const d = { modus: this._tage <= 7 ? "genau" : "statistik", temp: [], soll: [], band: [], bars: [], zonen: [] };
    try {
      if (d.modus === "genau") {
        const ids = [c.speicher, c.soll, c.ventil, c.legionellen].filter(Boolean);
        const r = await this._hass.callWS({ type: "history/history_during_period", start_time: iso(t0), end_time: iso(t1), entity_ids: ids,
          minimal_response: true, no_attributes: true, significant_changes_only: false });
        const reihe = (id) => ((r && r[id]) || []).map((x) => [x.lu !== undefined ? x.lu : Date.parse(x.last_updated || x.last_changed) / 1000, x.s !== undefined ? x.s : x.state]);
        d.temp = reihe(c.speicher).map(([t, v]) => [t, parseFloat(v)]).filter((p) => isFinite(p[1]));
        d.soll = reihe(c.soll).map(([t, v]) => [t, parseFloat(v)]).filter((p) => isFinite(p[1]));
        for (const [id, art] of [[c.ventil, "ventil"], [c.legionellen, "leg"]]) {
          if (!id) continue;
          let an = null;
          for (const [t, v] of reihe(id)) {
            if (v === "on" && an === null) an = t;
            else if (v !== "on" && an !== null) { d.zonen.push([an, t, art]); an = null; }
          }
          if (an !== null) d.zonen.push([an, t1, art]);
        }
      } else {
        const per = this._tage <= 31 ? "hour" : "day";
        const ids = [c.speicher, c.soll].filter(Boolean);
        const r = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: iso(t0), end_time: iso(t1), statistic_ids: ids,
          period: per, types: ["mean", "min", "max"], units: {} });
        const ts = (x) => (typeof x.start === "number" ? x.start / 1000 : Date.parse(x.start) / 1000);
        const mitte = per === "hour" ? 1800 : 43200;
        for (const x of (r && r[c.speicher]) || []) {
          if (x.mean == null) continue;
          d.temp.push([ts(x) + mitte, x.mean]);
          d.band.push([ts(x) + mitte, x.min, x.max]);
        }
        for (const x of (r && r[c.soll]) || []) if (x.mean != null) d.soll.push([ts(x) + mitte, x.mean]);
        if (c.ladezeit) {
          const z = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: iso(t0), end_time: iso(t1),
            statistic_ids: [c.ladezeit, c.ladungen].filter(Boolean), period: "day", types: ["change"], units: {} });
          const n = {};
          for (const x of (z && z[c.ladungen]) || []) n[ts(x)] = x.change;
          for (const x of (z && z[c.ladezeit]) || []) if (x.change != null) d.bars.push([ts(x), ts(x) + 86400, Math.max(0, x.change), n[ts(x)]]);
        }
      }
    } catch (e) {
      d.fehler = String((e && e.message) || e);
    }
    this._t1 = t1;
    this._d = d;
    this._render();
  }

  _render() {
    if (!this._d) {
      this.innerHTML = `<ha-card><div style="padding:16px">${this._c.titel}: lade …</div></ha-card>`;
      return;
    }
    const B = [[2, "2 Tage"], [7, "7 Tage"], [30, "30 Tage"], [90, "3 Monate"], [365, "1 Jahr"]];
    const d = this._d;
    this.innerHTML = `<ha-card><div class="w">
      <div class="kopf"><div class="titel">${this._c.titel}</div>
        <div class="knoepfe">${B.map(([n, t]) => `<button data-t="${n}" class="${n === this._tage ? "an" : ""}">${t}</button>`).join("")}</div></div>
      <div class="leg"><span><i style="background:#f08c2e"></i>Speicher${d.modus === "statistik" ? " (Mittel, Band = min–max)" : ""}</span>
        <span><i class="strich"></i>Soll</span>
        ${d.modus === "genau" ? `<span><i style="background:rgba(229,72,77,.35)"></i>Ventil auf Warmwasser (lädt)</span><span><i style="background:rgba(192,107,214,.4)"></i>Legionellen</span>`
          : `<span><i style="background:rgba(63,169,245,.55)"></i>Ladezeit je Tag (min)</span>`}</div>
      <div class="dia"></div>
      ${AV_ZOOM_HTML}
      <div class="fuss">${d.fehler ? `Fehler beim Laden: ${d.fehler}` : d.modus === "genau" ? "Genauer Verlauf (HA speichert ihn ca. 10 Tage)." : "Aus der Langzeitstatistik von HA – bleibt dauerhaft erhalten."} Zoomleiste ziehen = verschieben, Griffe = Bereich, Doppelklick = hineinzoomen bzw. zurück.</div>
    </div><style>
      .w{padding:14px 16px}.kopf{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
      .titel{font-size:20px;font-weight:500;color:var(--primary-text-color)}
      .knoepfe{display:flex;flex-wrap:wrap;gap:4px}.knoepfe button{font:inherit;font-size:13px;border-radius:14px;padding:4px 10px;cursor:pointer;
        border:1px solid var(--divider-color,rgba(127,127,127,.4));background:none;color:var(--primary-text-color)}
      .knoepfe button.an{background:var(--primary-color);border-color:var(--primary-color);color:var(--text-primary-color,#fff)}
      .leg{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--secondary-text-color);margin:8px 0 2px}
      .leg i{display:inline-block;width:14px;height:10px;border-radius:3px;margin-right:5px;vertical-align:middle}
      .leg i.strich{height:0;border-top:2px dashed var(--primary-text-color);border-radius:0}
      .dia{position:relative}.dia svg{width:100%;display:block}
      .ax{font-size:11px;fill:var(--secondary-text-color)}.gl{stroke:rgba(127,127,127,.18)}
      .tip{position:absolute;pointer-events:none;background:var(--card-background-color,#222);border:1px solid var(--divider-color,#555);border-radius:8px;
        padding:6px 9px;font-size:12px;color:var(--primary-text-color);white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.3);display:none}
      .fuss{font-size:11px;color:var(--secondary-text-color);margin-top:4px}
      ${AV_ZOOM_CSS}
    </style></ha-card>`;
    this.querySelectorAll(".knoepfe button").forEach((b) => (b.onclick = () => {
      this._tage = +b.dataset.t; this._view = null; this._d = null; this._render(); this._holen();
    }));
    this._zeichnen();
    avZoomBinden(this, this);
  }

  _ticks(a, b) {  // Zeitstriche passend zur Spanne: Stunden, Tage, Wochen oder Monate
    const sp = b - a, out = [];
    const M = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    if (sp > 120 * 86400) {
      const x = new Date(a * 1000); x.setDate(1); x.setHours(0, 0, 0, 0);
      for (; x.getTime() / 1000 <= b; x.setMonth(x.getMonth() + 1)) if (x.getTime() / 1000 >= a) out.push([x.getTime() / 1000, M[x.getMonth()] + (x.getMonth() === 0 ? " " + x.getFullYear() : "")]);
      return out;
    }
    if (sp > 1.5 * 86400) {
      const schritt = sp > 40 * 86400 ? 7 : sp > 14 * 86400 ? 2 : 1;
      const x = new Date(a * 1000); x.setHours(0, 0, 0, 0);
      for (; x.getTime() / 1000 <= b; x.setDate(x.getDate() + 1)) {
        const t = x.getTime() / 1000;
        if (t >= a && (schritt === 1 || (schritt === 7 ? x.getDay() === 1 : x.getDate() % 2 === 1))) out.push([t, `${x.getDate()}.${x.getMonth() + 1}.`]);
      }
      return out;
    }
    const st = sp <= 4 * 3600 ? 1800 : sp <= 12 * 3600 ? 3600 : 3 * 3600;
    for (let t = Math.ceil(a / st) * st; t <= b; t += st) {
      const x = new Date(t * 1000);
      out.push([t, x.getHours() === 0 && x.getMinutes() === 0 ? `${x.getDate()}.${x.getMonth() + 1}.` : `${String(x.getHours()).padStart(2, "0")}:${String(x.getMinutes()).padStart(2, "0")}`]);
    }
    return out;
  }

  _zeichnen() {
    const box = this.querySelector(".dia");
    if (!box || !this._d) return;
    const d = this._d, W = 900, H = 300, L = 44, R = d.modus === "statistik" ? 44 : 14, T = 12, Bo = 26;
    const [t0, t1] = this._spanne(), view = this._view || [t0, t1], [a, b] = view;
    const x = avViewX(view, L, W, R);
    const sicht = (p) => p[0] >= a - 86400 && p[0] <= b + 86400;
    const temp = d.temp.filter(sicht), soll = d.soll.filter(sicht), band = d.band.filter(sicht);
    const werte = [...temp.map((p) => p[1]), ...soll.map((p) => p[1]), ...band.flatMap((p) => [p[1], p[2]])].filter((v) => v != null);
    let lo = werte.length ? Math.floor(Math.min(...werte) / 5) * 5 : 20, hi = werte.length ? Math.ceil(Math.max(...werte) / 5) * 5 : 60;
    if (hi - lo < 10) hi = lo + 10;
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bo);
    const linie = (P, stufe) => P.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${stufe && i ? y(P[i - 1][1]).toFixed(1) + " L" + x(p[0]).toFixed(1) + " " : ""}${y(p[1]).toFixed(1)}`).join(" ");
    let s = "";
    for (let v = lo; v <= hi; v += (hi - lo) > 40 ? 10 : 5) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}°</text>`;
    for (const [t, txt] of this._ticks(a, b)) s += `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - Bo}" class="gl"/><text x="${x(t)}" y="${H - Bo + 16}" class="ax" text-anchor="middle">${txt}</text>`;
    s += `<clipPath id="wwc"><rect x="${L}" y="0" width="${W - L - R}" height="${H}"/></clipPath><g clip-path="url(#wwc)">`;
    for (const [von, bis, art] of d.zonen) if (bis >= a && von <= b)
      s += `<rect x="${x(von)}" y="${T}" width="${Math.max(1, x(bis) - x(von))}" height="${H - T - Bo}" fill="${art === "leg" ? "rgba(192,107,214,.4)" : "rgba(229,72,77,.22)"}"/>`;
    if (d.bars.length) {
      const mx = Math.max(30, ...d.bars.map((p) => p[2]));
      const yb = (v) => H - Bo - (v / mx) * (H - T - Bo) * 0.45;
      for (const [von, bis, v] of d.bars) if (bis >= a && von <= b)
        s += `<rect x="${x(von) + 1}" y="${yb(v)}" width="${Math.max(1, x(bis) - x(von) - 2)}" height="${H - Bo - yb(v)}" fill="rgba(63,169,245,.55)" rx="2"/>`;
      s += `</g><text x="${W - R + 6}" y="${yb(mx) + 4}" class="ax">${Math.round(mx)} min</text><text x="${W - R + 6}" y="${H - Bo}" class="ax">0</text><g clip-path="url(#wwc)">`;
    }
    if (band.length > 1) s += `<path d="${band.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(p[2]).toFixed(1)}`).join(" ")} ${band.slice().reverse().map((p) => `L${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join(" ")} Z" fill="rgba(240,140,46,.18)"/>`;
    if (soll.length) s += `<path d="${linie(soll.concat([[b, soll[soll.length - 1][1]]]), true)}" fill="none" stroke="var(--primary-text-color)" stroke-width="1.5" stroke-dasharray="5 4" opacity=".7"/>`;
    if (temp.length) s += `<path d="${linie(d.modus === "genau" ? temp.concat([[Math.min(b, this._t1), temp[temp.length - 1][1]]]) : temp, d.modus === "genau")}" fill="none" stroke="#f08c2e" stroke-width="2.2"/>`;
    s += `</g><line class="cur" x1="0" x2="0" y1="${T}" y2="${H - Bo}" stroke="var(--primary-text-color)" stroke-width="1" opacity="0"/>`;
    if (!temp.length) s += `<text x="${W / 2}" y="${H / 2}" class="ax" text-anchor="middle">Keine Daten in diesem Zeitraum</text>`;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${s}</svg><div class="tip"></div>`;
    const svg = box.querySelector("svg"), tip = box.querySelector(".tip"), cur = svg.querySelector(".cur");
    const vorher = (P, t) => { let r = null; for (const p of P) { if (p[0] <= t) r = p; else break; } return r; };
    const nahe = (P, t) => P.reduce((m, p) => (!m || Math.abs(p[0] - t) < Math.abs(m[0] - t) ? p : m), null);
    svg.onpointermove = (ev) => {
      const r = svg.getBoundingClientRect(), cx = ((ev.clientX - r.left) / r.width) * W;
      if (cx < L || cx > W - R) { tip.style.display = "none"; cur.setAttribute("opacity", 0); return; }
      const t = a + ((cx - L) / (W - L - R)) * (b - a), dt = new Date(t * 1000);
      const z = (v) => (v == null ? "–" : Number(v).toLocaleString("de-AT", { maximumFractionDigits: 1 }));
      let h;
      if (d.modus === "genau") {
        const p = vorher(temp, t), q = vorher(soll, t), zo = d.zonen.filter((k) => k[0] <= t && t <= k[1]).map((k) => (k[2] === "leg" ? "Legionellen" : "lädt"));
        h = `<b>${dt.toLocaleString("de-AT", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</b><br>Speicher ${z(p && p[1])} °C · Soll ${z(q && q[1])} °C${zo.length ? "<br>" + zo.join(", ") : ""}`;
      } else {
        const p = nahe(temp, t), bd = nahe(band, t), q = nahe(soll, t), bar = d.bars.find((k) => k[0] <= t && t < k[1]);
        h = `<b>${new Date(p ? (p[0] - (this._tage <= 31 ? 1800 : 43200)) * 1000 : t * 1000).toLocaleString("de-AT", this._tage <= 31 ? { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" } : { weekday: "short", day: "numeric", month: "numeric", year: "numeric" })}</b>`
          + `<br>Speicher Ø ${z(p && p[1])} °C (${z(bd && bd[1])}–${z(bd && bd[2])})<br>Soll ${z(q && q[1])} °C`
          + (bar ? `<br>Ladezeit ${z(bar[2])} min${bar[3] != null ? ` · ${z(bar[3])} Ladungen` : ""} (Tag)` : "");
      }
      tip.innerHTML = h;
      tip.style.display = "block";
      const px = (cx / W) * r.width;
      tip.style.left = Math.min(px + 12, r.width - tip.offsetWidth - 4) + "px";
      tip.style.top = "8px";
      cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.setAttribute("opacity", 0.35);
    };
    svg.onpointerleave = () => { tip.style.display = "none"; cur.setAttribute("opacity", 0); };
    this._dblBinden(svg, W, L, R);
  }

  _dblBinden(svg, W, L, R) {  // Doppelklick: auf ein Fünftel der Spanne um die Stelle zoomen, nochmal = alles
    svg.ondblclick = (ev) => {
      ev.preventDefault();
      if (this._view) { this._view = null; this._render(); return; }
      const r = svg.getBoundingClientRect(), cx = ((ev.clientX - r.left) / r.width) * W;
      if (cx < L || cx > W - R) return;
      const [t0, t1] = this._spanne(), t = t0 + ((cx - L) / (W - L - R)) * (t1 - t0), hw = (t1 - t0) / 10;
      let von = t - hw, bis = t + hw;
      if (von < t0) { bis += t0 - von; von = t0; }
      if (bis > t1) { von -= bis - t1; bis = t1; }
      this._view = [von, bis];
      this._render();
    };
  }

  getCardSize() {
    return 7;
  }

  getGridOptions() {
    return { columns: "full" };
  }
}

if (!customElements.get("avarma-ww-verlauf")) {
  customElements.define("avarma-ww-verlauf", AvarmaWwVerlauf);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-ww-verlauf", name: "Avarma Warmwasser-Verlauf", description: "Speicher von 2 Tagen bis 1 Jahr, scrollbar" });
}

// ---------------------------------------------------------------- Aufklapp-Reiter
// Schlanker Kopf (Dreieck + kleiner Titel), klappt beim Antippen die enthaltenen
// Karten auf. Standard zu. Behält die echten, gestalteten Karten (Kacheln, Wetter,
// Graph) – anders als ein Markdown-<details>, das nur Text kann.
class AvarmaAufklapp extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config.cards)) throw new Error("cards fehlt");
    this._c = config;
    this._kids = null;
    this._bau();
  }

  async _bau() {
    const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : null;
    this.innerHTML = `<style>
      .ak{background:var(--ha-card-background,var(--card-background-color,#111));border-radius:12px;overflow:hidden;
          border:1px solid var(--divider-color,rgba(255,255,255,.08))}
      .kopf{display:flex;align-items:center;gap:9px;padding:9px 13px;cursor:pointer;user-select:none;
            font-size:13px;font-weight:500;color:var(--secondary-text-color,#9aa0a6)}
      .kopf:hover{background:rgba(255,255,255,.04)}
      .pf{width:0;height:0;border-left:6px solid currentColor;border-top:5px solid transparent;
          border-bottom:5px solid transparent;transition:transform .15s ease;flex:0 0 auto}
      .ak.offen .pf{transform:rotate(90deg)}
      .inhalt{display:none;padding:2px 10px 10px}
      .ak.offen .inhalt{display:block}
      .inhalt>*{display:block;margin-top:8px}
    </style>`;
    const box = document.createElement("div");
    box.className = "ak";
    const kopf = document.createElement("div");
    kopf.className = "kopf";
    const pf = document.createElement("span");
    pf.className = "pf";
    const tit = document.createElement("span");
    tit.textContent = this._c.titel || "";
    kopf.appendChild(pf);
    kopf.appendChild(tit);
    kopf.addEventListener("click", () => box.classList.toggle("offen"));
    const inhalt = document.createElement("div");
    inhalt.className = "inhalt";
    this._kids = this._c.cards.map((cc) => {
      let el;
      if (helpers) el = helpers.createCardElement(cc);
      else { el = document.createElement(cc.type.replace("custom:", "")); el.setConfig(cc); }
      inhalt.appendChild(el);
      return el;
    });
    box.appendChild(kopf);
    box.appendChild(inhalt);
    this.appendChild(box);
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    (this._kids || []).forEach((k) => { if (k) k.hass = hass; });
  }

  getCardSize() { return 2; }
  getGridOptions() { return { columns: "full" }; }
}

if (!customElements.get("avarma-aufklapp")) {
  customElements.define("avarma-aufklapp", AvarmaAufklapp);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-aufklapp", name: "Avarma Aufklapp", description: "Schlanker Reiter, der Karten aufklappt" });
}

// ---------------------------------------------------------------- Komfort-Halteknopf
// Wärmer/Kälter-Knopf. Kurz tippen = ein Schritt. Gedrückt halten = zählt die
// Ziel-Vorschau live hoch (beschleunigt); beim Loslassen wird der Wert in einem
// Rutsch über den Dienst avarma.komfort (schritte) übernommen. Liest Schrittweite,
// aktuellen Wert, Einheit und Grenzen aus sensor.wp_komfort_status.
class AvarmaKomfortKnopf extends HTMLElement {
  setConfig(config) {
    if (!config || !["waermer", "kaelter"].includes(config.richtung)) throw new Error("richtung muss waermer/kaelter sein");
    this._c = config;
    this._bau();
  }

  _bau() {
    const plus = this._c.richtung === "waermer";
    this.innerHTML = `<style>
      .kk{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
          height:100%;min-height:92px;border-radius:12px;cursor:pointer;user-select:none;-webkit-user-select:none;
          touch-action:none;background:var(--ha-card-background,var(--card-background-color,#111));
          border:1px solid var(--divider-color,rgba(255,255,255,.08));color:var(--primary-text-color,#fff);
          transition:background .1s,transform .05s}
      .kk:active{background:rgba(255,255,255,.07);transform:scale(.98)}
      .kk .sym{font-size:40px;line-height:1;font-weight:300}
      .kk .nam{font-size:14px;color:var(--secondary-text-color,#9aa0a6)}
      .kk .vor{position:absolute;top:6px;left:0;right:0;text-align:center;font-size:15px;font-weight:600;
               color:var(--primary-color,#5b9bd5);opacity:0;transition:opacity .1s}
      .kk.halt .vor{opacity:1}
    </style>
    <div class="kk"><div class="vor"></div><div class="sym">${plus ? "+" : "\u2212"}</div><div class="nam">${this._c.name || (plus ? "Wärmer" : "Kälter")}</div></div>`;
    this._el = this.querySelector(".kk");
    this.querySelector(".sym").style.color = plus ? "#e0786f" : "#5e9bd6";
    this._el.style.borderColor = plus ? "rgba(224,120,111,.35)" : "rgba(94,155,214,.35)";
    this._vor = this.querySelector(".vor");
    this._el.addEventListener("pointerdown", (e) => this._start(e));
    this._el.addEventListener("pointerup", (e) => this._stop(e));
    this._el.addEventListener("pointercancel", (e) => this._stop(e));
    this._el.addEventListener("pointerleave", (e) => this._stop(e));
    this._el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  _lese() {
    const s = this._hass && this._hass.states["sensor.wp_komfort_status"];
    const a = (s && s.attributes) || {};
    return {
      aktuell: typeof a.aktuell === "number" ? a.aktuell : null,
      schritt: typeof a.schritt === "number" && a.schritt > 0 ? a.schritt : 0.3,
      einheit: a.einheit || "\u00b0C",
      min: typeof a.min === "number" ? a.min : -99,
      max: typeof a.max === "number" ? a.max : 99,
    };
  }

  _maxSchritte(d) {
    if (d.aktuell === null) return 60;
    const platz = this._c.richtung === "waermer" ? (d.max - d.aktuell) : (d.aktuell - d.min);
    return Math.max(1, Math.min(60, Math.floor(platz / d.schritt + 1e-6)));
  }

  _zeige(d) {
    if (d.aktuell === null) { this._vor.textContent = this._schritte + "\u00d7"; return; }
    const sgn = this._c.richtung === "waermer" ? 1 : -1;
    let ziel = d.aktuell + sgn * d.schritt * this._schritte;
    ziel = Math.min(d.max, Math.max(d.min, ziel));
    this._vor.textContent = "\u2192 " + ziel.toFixed(1).replace(".", ",") + " " + d.einheit;
  }

  _start(e) {
    if (!this._hass || this._timer) return;
    try { this._el.setPointerCapture(e.pointerId); } catch (x) {}
    this._el.classList.add("halt");
    const d = this._lese();
    const grenze = this._maxSchritte(d);
    this._schritte = 1;
    this._tick = 0;
    this._zeige(d);
    this._timer = setInterval(() => {
      this._tick++;
      const inc = Math.min(2, 1 + Math.floor(this._tick / 10));
      this._schritte = Math.min(grenze, this._schritte + inc);
      this._zeige(this._lese());
    }, 600);
  }

  _stop(e) {
    if (!this._timer) return;
    clearInterval(this._timer);
    this._timer = null;
    this._el.classList.remove("halt");
    const n = Math.max(1, Math.min(60, this._schritte || 1));
    this._hass.callService("avarma", "komfort", { richtung: this._c.richtung, schritte: n });
  }

  set hass(hass) { this._hass = hass; }
  getCardSize() { return 2; }
}

if (!customElements.get("avarma-komfort-knopf")) {
  customElements.define("avarma-komfort-knopf", AvarmaKomfortKnopf);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-komfort-knopf", name: "Avarma Komfort-Knopf", description: "Wärmer/Kälter mit Halten zum Hochzählen" });
}

// ---------------------------------------------------------------- Außen-Graph mit Skala + 0-Linie
// Linienverlauf einer Temperatur (Default sensor.wp_aussentemperatur) mit Y-Achsen-
// Beschriftung (Min/Max und 0) und gestrichelter 0-Linie. Oben der aktuelle Wert groß.
class AvarmaAussenGraph extends HTMLElement {
  setConfig(config) {
    this._c = { entity: "sensor.wp_aussentemperatur", stunden: 24, name: "Draußen", einheit: "\u00b0C", ...config };
    this.innerHTML = `<style>
      .ag{position:relative;background:var(--ha-card-background,var(--card-background-color,#111));border-radius:12px;
          border:1px solid var(--divider-color,rgba(255,255,255,.08));padding:12px 12px 6px;overflow:hidden}
      .ag .kopf{display:flex;justify-content:space-between;align-items:baseline}
      .ag .nam{font-size:14px;color:var(--secondary-text-color,#9aa0a6)}
      .ag .wert{font-size:30px;font-weight:600;color:var(--primary-text-color,#fff);line-height:1.1}
      .ag .wert small{font-size:14px;font-weight:400;color:var(--secondary-text-color,#9aa0a6)}
      .ag canvas{display:block;width:100%;height:150px;margin-top:4px}
    </style>
    <div class="ag"><div class="kopf"><span class="nam">${this._c.name}</span></div>
      <div class="wert">–</div><canvas></canvas></div>`;
    this._wert = this.querySelector(".wert");
    this._cv = this.querySelector("canvas");
    this._daten = null; this._geholt = 0;
    this._ro = new ResizeObserver(() => this._zeichne());
    this._ro.observe(this._cv);
  }

  disconnectedCallback() { if (this._ro) this._ro.disconnect(); }

  async _holen() {
    this._geholt = Date.now();
    const ende = new Date(), start = new Date(ende.getTime() - this._c.stunden * 3600000);
    try {
      const res = await this._hass.callWS({ type: "history/history_during_period", start_time: start.toISOString(),
        end_time: ende.toISOString(), entity_ids: [this._c.entity], minimal_response: true, no_attributes: true, significant_changes_only: false });
      const roh = (res && res[this._c.entity]) || [];
      const pts = [];
      for (const x of roh) {
        const t = x.lu !== undefined ? x.lu : Date.parse(x.last_updated || x.last_changed) / 1000;
        const v = parseFloat(x.s !== undefined ? x.s : x.state);
        if (!isNaN(v)) pts.push([t, v]);
      }
      this._daten = pts;
      this._t0 = start.getTime() / 1000; this._t1 = ende.getTime() / 1000;
      this._zeichne();
    } catch (e) { /* still */ }
  }

  _zeichne() {
    const d = this._daten;
    const cv = this._cv;
    if (!cv || !d || d.length < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const padL = 34, padR = 8, padT = 8, padB = 16;
    let lo = Math.min(...d.map((p) => p[1])), hi = Math.max(...d.map((p) => p[1]));
    if (lo === hi) { lo -= 1; hi += 1; }
    const spanne = hi - lo; lo -= spanne * 0.12; hi += spanne * 0.12;
    const x = (t) => padL + (t - this._t0) / (this._t1 - this._t0) * (w - padL - padR);
    const y = (v) => padT + (hi - v) / (hi - lo) * (h - padT - padB);
    const css = getComputedStyle(this);
    const linie = css.getPropertyValue("--info-color") || "#8ab4c8";
    const grau = css.getPropertyValue("--secondary-text-color") || "#9aa0a6";
    // Y-Beschriftung: Max, Min und 0
    ctx.font = "10px system-ui, sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    const marken = [hi - spanne * 0.12, lo + spanne * 0.12];
    ctx.fillStyle = grau;
    for (const mv of marken) ctx.fillText(mv.toFixed(mv % 1 ? 1 : 0), padL - 5, y(mv));
    // 0-Linie gestrichelt
    if (lo < 0 && hi > 0) {
      ctx.save(); ctx.strokeStyle = grau; ctx.globalAlpha = 0.6; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, y(0)); ctx.lineTo(w - padR, y(0)); ctx.stroke(); ctx.restore();
      ctx.fillStyle = grau; ctx.fillText("0", padL - 5, y(0));
    }
    // Linie
    ctx.strokeStyle = linie.trim(); ctx.lineWidth = 2; ctx.lineJoin = "round";
    ctx.beginPath();
    d.forEach((p, i) => { const px = x(p[0]), py = y(p[1]); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
  }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states[this._c.entity];
    if (s && !isNaN(parseFloat(s.state)))
      this._wert.innerHTML = parseFloat(s.state).toFixed(1).replace(".", ",") + ' <small>' + this._c.einheit + "</small>";
    if (Date.now() - this._geholt > 300000) this._holen();
  }

  getCardSize() { return 4; }
  getGridOptions() { return { columns: "full" }; }
}

if (!customElements.get("avarma-aussen-graph")) {
  customElements.define("avarma-aussen-graph", AvarmaAussenGraph);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-aussen-graph", name: "Avarma Außen-Graph", description: "Temperaturverlauf mit Skala und 0-Linie" });
}

// ---------------------------------------------------------------- Außen-Verlauf mit Zeitraum-Wahl
// Umschaltbare Ansicht 24h/48h/7d/30d (Standard 24h). 24/48h als Detail-History,
// 7/30 Tage aus der Langzeitstatistik (überlebt die Recorder-Purge).
class AvarmaAussenVerlauf extends HTMLElement {
  setConfig(config) {
    this._c = { entity: "sensor.wp_aussentemperatur", name: "Drau\u00dfen", ...config };
    this._opt = [["24h", "24 h"], ["48h", "48 h"], ["7d", "7 Tage"], ["30d", "30 Tage"]];
    this._b = this._opt.some((o) => o[0] === config.start) ? config.start : "24h";
    this._bau();
  }

  _kindConf(b) {
    const e = this._c.entity, nm = this._c.name;
    if (b === "24h") return { type: "history-graph", hours_to_show: 24, entities: [{ entity: e, name: nm }] };
    if (b === "48h") return { type: "history-graph", hours_to_show: 48, entities: [{ entity: e, name: nm }] };
    if (b === "7d") return { type: "statistics-graph", days_to_show: 7, period: "hour", stat_types: ["mean", "min", "max"], chart_type: "line", entities: [{ entity: e, name: nm }] };
    return { type: "statistics-graph", days_to_show: 30, period: "day", stat_types: ["mean", "min", "max"], chart_type: "line", entities: [{ entity: e, name: nm }] };
  }

  async _bau() {
    this._helpers = await window.loadCardHelpers();
    this.innerHTML = `<style>
      .av{background:var(--ha-card-background,var(--card-background-color,#111));border-radius:12px;
          border:1px solid var(--divider-color,rgba(255,255,255,.08));padding:10px 10px 4px}
      .av .kopf{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;flex-wrap:wrap}
      .av .nam{font-size:14px;color:var(--secondary-text-color,#9aa0a6);padding-left:3px}
      .av .btns{display:flex;gap:4px}
      .av .btns button{font:inherit;font-size:12px;padding:3px 9px;border-radius:14px;cursor:pointer;
            border:1px solid var(--divider-color,rgba(255,255,255,.12));background:transparent;
            color:var(--secondary-text-color,#9aa0a6)}
      .av .btns button.an{background:var(--primary-color,#5b9bd5);border-color:var(--primary-color,#5b9bd5);color:#fff}
      .av .graf > *{--ha-card-border-width:0;background:transparent}
    </style>
    <div class="av"><div class="kopf"><span class="nam">${this._c.name}</span><div class="btns"></div></div><div class="graf"></div></div>`;
    this._btns = this.querySelector(".btns");
    this._graf = this.querySelector(".graf");
    this._btns.innerHTML = this._opt.map((o) => `<button data-b="${o[0]}">${o[1]}</button>`).join("");
    this._btns.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { this._b = b.dataset.b; this._render(); }));
    this._render();
  }

  _render() {
    this._btns.querySelectorAll("button").forEach((b) => b.classList.toggle("an", b.dataset.b === this._b));
    this._kind = this._helpers.createCardElement(this._kindConf(this._b));
    if (this._hass) this._kind.hass = this._hass;
    this._graf.replaceChildren(this._kind);
  }

  set hass(hass) { this._hass = hass; if (this._kind) this._kind.hass = hass; }
  getCardSize() { return 5; }
  getGridOptions() { return { columns: "full" }; }
}

if (!customElements.get("avarma-aussen-verlauf")) {
  customElements.define("avarma-aussen-verlauf", AvarmaAussenVerlauf);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-aussen-verlauf", name: "Avarma Au\u00dfen-Verlauf", description: "Temperaturverlauf mit 24h/48h/7d/30d" });
}

// ---------------------------------------------------------------- Ziel-Karte (zentriert, gerahmt)
// Zeigt das aktuelle Komfort-Ziel groß und zentriert, darunter den Hinweis zur
// Regelrichtung. Liest sensor.wp_komfort_status (aktuell/einheit/pfad/raum).
class AvarmaZiel extends HTMLElement {
  setConfig(config) {
    this._c = config || {};
    this.innerHTML = `<style>
      .z{text-align:center;background:var(--ha-card-background,var(--card-background-color,#111));
         border:2px solid rgba(255,255,255,.16);border-radius:14px;padding:14px 12px}
      .z .lab{font-size:15px;color:var(--secondary-text-color,#9aa0a6)}
      .z .val{font-size:38px;font-weight:700;color:var(--primary-text-color,#fff);line-height:1.15;margin-top:2px}
      .z .hint{font-size:13px;color:var(--secondary-text-color,#9aa0a6);margin-top:8px}
      .z .boost{display:none;margin-top:10px;font:inherit;font-size:13px;font-weight:500;padding:7px 14px;
           border-radius:16px;cursor:pointer;color:#e0786f;background:rgba(224,120,111,.12);
           border:1px solid rgba(224,120,111,.4)}
      .z .boost:active{background:rgba(224,120,111,.22)}
      .z .boost:disabled{opacity:.45;cursor:default}
      .z .bstat{display:none;font-size:12px;color:var(--secondary-text-color,#9aa0a6);margin-top:6px}
      .z .bdauer{display:none;align-items:center;justify-content:center;gap:8px;margin-top:8px;
           font-size:12px;color:var(--secondary-text-color,#9aa0a6)}
      .z .bdauer button{font:inherit;font-size:15px;line-height:1;width:26px;height:26px;border-radius:13px;cursor:pointer;
           color:var(--primary-text-color,#fff);background:rgba(255,255,255,.06);border:1px solid var(--divider-color,rgba(255,255,255,.14))}
      .z .bdauer button:active{background:rgba(255,255,255,.12)}
      .z .bdauer .dw{min-width:52px;color:var(--primary-text-color,#fff);font-weight:600}
    </style>
    <div class="z"><div class="lab">🎯 Ziel</div><div class="val">\u2013</div><div class="hint"></div><button class="boost">🔥 Heiz Boost senden</button><div class="bstat"></div><div class="bdauer"><span>Abbau über</span><button class="dm">\u2212</button><span class="dw">\u2013</span><button class="dp">+</button></div></div>`;
    this._val = this.querySelector(".val");
    this._hint = this.querySelector(".hint");
    this._boost = this.querySelector(".boost");
    this._bstat = this.querySelector(".bstat");
    this._bdauer = this.querySelector(".bdauer");
    this._dw = this.querySelector(".dw");
    this._dauerEnt = "number.wp_heiz_boost_abbau_dauer";
    this._sending = false; this._gesperrt = false;
    this._boost.addEventListener("click", () => {
      if (!this._hass || this._boost.disabled) return;
      this._hass.callService("avarma", "heiz_boost", {});
      this._sending = true; this._boost.textContent = "✓ Boost gesendet"; this._updBtn();
      setTimeout(() => { this._sending = false; this._boost.textContent = "🔥 Heiz Boost senden"; this._updBtn(); }, 4000);
    });
    this.querySelector(".dm").addEventListener("click", () => this._dauer(-1));
    this.querySelector(".dp").addEventListener("click", () => this._dauer(1));
  }

  _dauer(d) {
    if (!this._hass) return;
    const st = this._hass.states[this._dauerEnt];
    const cur = st ? parseFloat(st.state) : 4;
    const neu = Math.min(12, Math.max(1, (isNaN(cur) ? 4 : cur) + d));
    if (neu === cur) return;
    this._dw.textContent = neu + " h";
    this._hass.callService("number", "set_value", { entity_id: this._dauerEnt, value: neu });
  }

  _updBtn() { this._boost.disabled = this._gesperrt || this._sending; }

  set hass(hass) {
    this._hass = hass;
    const s = hass.states["sensor.wp_komfort_status"];
    const a = (s && s.attributes) || {};
    const z = a.aktuell, e = a.einheit || "\u00b0C";
    this._val.textContent = (z === null || z === undefined ? "–" : Number(z).toFixed(1).replace(".", ",")) + " " + e;
    let h = "";
    if (a.pfad === "regelung" && typeof a.raum === "number" && typeof z === "number") {
      const d = Math.round((a.raum - z) * 10) / 10;
      if (d <= -0.2) h = "🔼 Raum " + Math.abs(d).toFixed(1).replace(".", ",") + " K unter Ziel \u2013 wird \u00fcber die n\u00e4chsten ~30 Min w\u00e4rmer geregelt.";
      else if (d >= 0.2) h = "🔽 Raum " + d.toFixed(1).replace(".", ",") + " K \u00fcber Ziel \u2013 wird \u00fcber die n\u00e4chsten ~30 Min k\u00fchler geregelt.";
      else h = "\u2705 Raum ist am Ziel.";
    }
    this._hint.textContent = h;
    this._hint.style.display = h ? "block" : "none";
    const reg = a.pfad === "regelung";
    const moeglich = a.boost_moeglich !== undefined ? a.boost_moeglich : reg;
    this._boost.style.display = moeglich ? "inline-block" : "none";
    const genutzt = a.boost_genutzt || 0, frei = a.boost_frei_in || 0, wirkt = a.boost_wirkt || 0, rest = a.boost_rest_min || 0;
    this._gesperrt = genutzt >= 3;
    this._updBtn();
    let bs = "";
    if (moeglich) {
      const teile = [];
      if (wirkt > 0) {
        if (!reg && rest > 0) teile.push("🔥 Boost wirkt noch ~" + rest + " Min (+" + wirkt.toFixed(1).replace(".", ",") + " K)");
        else teile.push("🔥 Boost wirkt: Heizkurve +" + wirkt.toFixed(1).replace(".", ",") + " K extra");
      }
      if (this._gesperrt) teile.push("Pause \u2013 wieder in ~" + frei + " Min");
      else teile.push("noch " + (3 - genutzt) + "\u00d7 in 15 Min");
      bs = teile.join(" \u00b7 ");
    }
    this._bstat.textContent = bs;
    this._bstat.style.display = bs ? "block" : "none";
    const zeigeDauer = moeglich && !reg;
    this._bdauer.style.display = zeigeDauer ? "flex" : "none";
    if (zeigeDauer) {
      const st = hass.states[this._dauerEnt];
      const v = st ? parseFloat(st.state) : NaN;
      this._dw.textContent = isNaN(v) ? "4 h" : v + " h";
    }
  }

  getCardSize() { return 2; }
  getGridOptions() { return { columns: "full" }; }
}

if (!customElements.get("avarma-ziel")) {
  customElements.define("avarma-ziel", AvarmaZiel);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-ziel", name: "Avarma Ziel", description: "Komfort-Ziel zentriert und gerahmt" });
}

// ---------------------------------------------------------------- Adaptive Mittel-Kachel (Raum/Heizkurve/Vorlauf)
// Zeigt je nach aktiver Regelungsart die passende „Ist"-Größe: Raumtemperatur (eigene
// Regelung), Raum-WP-Fühler, Heizkurve (OTC) oder Vorlauf (feste Vorlauftemperatur).
class AvarmaRaum extends HTMLElement {
  setConfig(config) {
    this._c = config || {};
    this.innerHTML = `<style>
      .r{box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;height:100%;min-height:92px;
         background:var(--ha-card-background,var(--card-background-color,#111));border-radius:12px;
         border:1px solid var(--divider-color,rgba(255,255,255,.08));padding:12px 14px}
      .r .lab{font-size:14px;color:var(--secondary-text-color,#9aa0a6)}
      .r .val{font-size:30px;font-weight:600;color:var(--primary-text-color,#fff);line-height:1.15;margin-top:2px}
      .r .val small{font-size:14px;font-weight:400;color:var(--secondary-text-color,#9aa0a6)}
    </style>
    <div class="r"><div class="lab">Raum</div><div class="val">\u2013</div></div>`;
    this._lab = this.querySelector(".lab");
    this._val = this.querySelector(".val");
  }

  set hass(hass) {
    this._hass = hass;
    const a = ((hass.states["sensor.wp_komfort_status"] || {}).attributes) || {};
    let lab = "Raum", roh = null;
    if (a.pfad === "wp_raum") { lab = "Raum (WP)"; roh = a.raum_wp; }
    else if (a.pfad === "otc") { lab = "Heizkurve"; roh = this._st("sensor.wp_heizkurven_soll_otc"); }
    else if (a.pfad === "fest") { lab = "Vorlauf"; roh = this._st("sensor.wp_vorlauf_tout"); }
    else { lab = "Raum"; roh = this._st("sensor.wp_raumtemperatur_mittel"); }
    this._lab.textContent = lab;
    const v = (roh === null || roh === undefined || roh === "" || isNaN(parseFloat(roh))) ? null : parseFloat(roh);
    this._val.innerHTML = v === null ? "\u2013" : v.toFixed(1).replace(".", ",") + ' <small>\u00b0C</small>';
  }

  _st(eid) { const s = this._hass.states[eid]; return s ? s.state : null; }
  getCardSize() { return 2; }
}

if (!customElements.get("avarma-raum")) {
  customElements.define("avarma-raum", AvarmaRaum);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "avarma-raum", name: "Avarma Mittel-Kachel", description: "Raum/Heizkurve/Vorlauf je nach Regelungsart" });
}
