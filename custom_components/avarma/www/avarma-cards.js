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
