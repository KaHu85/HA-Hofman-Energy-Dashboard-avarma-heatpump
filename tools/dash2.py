# Erzeugt das Dashboard für die Avarma-Integration.
#   python3 tools/dash2.py                      -> homeassistant/dashboards/waermepumpe.yaml
#   AVARMA_STORAGE=/config/.storage/ python3 tools/dash2.py  -> schreibt direkt lovelace.waermepumpe (Dashboard-URL "waermepumpe")
import json, shutil, time, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "custom_components", "avarma"))
from params import P
C = os.environ.get("AVARMA_STORAGE")
MAP = json.load(open(os.path.join(HERE, "entity_map.json")))  # Schlüssel -> Entity-ID der Integration
U = {"avarma_" + k: v for k, v in MAP.items()}
def E(k): return U["avarma_" + k]
FULL = {"columns": "full"}
def half(c): c = dict(c); c["grid_options"] = {"columns": 6}; return c
def full(c): c = dict(c); c["grid_options"] = FULL; return c

# ---------- Schema ----------
W, H = 1230, 670
def lbl(k, x, y, size=26, color="#ffffff", prefix=None, weight=700):
    el = {"type": "state-label", "entity": E(k), "style": {"left": f"{x/W*100:.2f}%", "top": f"{y/H*100:.2f}%", "color": color,
          "font-size": f"{size/W*100:.2f}cqw", "font-weight": str(weight), "white-space": "nowrap", "line-height": "1"}}
    if prefix: el["prefix"] = prefix
    return el
def wert(k, x, y, mitte=False):  # Zahl ohne Einheit, rechtsbündig (oder mittig) über dem Strich (Einheit steht im SVG darunter)
    e = lbl(k, x, y); e["type"] = "custom:avarma-wert"; e["style"]["transform"] = "translate(-50%,-50%)" if mitte else "translate(-100%,-50%)"; return e
els = [lbl("aussen",250,80), lbl("luefter",72,150), wert("niederdruck",552,98), wert("sauggas",552,163), wert("hochdruck",828,98),
       wert("heissgas",828,163), wert("lamelle",322,337), lbl("strom",650,292), lbl("freq_ist",650,342), wert("eev",778,336,True),
       lbl("vorlauf",1140,145), lbl("durchfluss",1140,258), lbl("ruecklauf",1140,355), wert("ty",950,453),
       lbl("kondensator_temp",1162,468,20), lbl("verdampfer_temp",1162,501,20), lbl("vl_soll",1162,534,20), lbl("pumpe",1162,567,20), lbl("tdhw",1162,600,20), lbl("ipm",1162,633,20)]
for i, (k, p) in enumerate([("modus_text","Modus: "),("fehler_text","Fehler: "),("waermeleistung","Wärmeleistung: "),("spreizung","Spreizung: ")]):
    e = lbl(k, 30, 545+i*30, 20, "#cfe3ff", p, 600); e["style"]["transform"] = "translate(0,-50%)"; els.append(e)
OUT_LABELS = [[("out_3","Heizpumpe"),("out_4","Zusatzpumpe"),("out_5","WW-Pumpe")],
              [("out_8","Ventil WW"),("out_9","Ventil 2"),("out_0","4-Wege-Ventil")],
              [("out_6","Heizstab 1"),("out_7","Heizstab 2"),("out_1","Öl-Heizung")]]
# Namen stehen fest im SVG (schema.svg), hier nur der Zustand: Ein = grün, Aus = rot
for col, items in enumerate(OUT_LABELS):
    for row, (k, p) in enumerate(items):
        for st, colr in (("on", "#4cd964"), ("off", "#ff5a4f")):
            e = lbl(k, 310 + col*175 + 155, 545 + row*30, 15, colr, None, 700); e["style"]["transform"] = "translate(-100%,-50%)"
            els.append({"type": "conditional", "conditions": [{"entity": E(k), "state": st}], "elements": [e]})

# --- drehende Symbole: Lüfter, Kompressor-Motor, Heizpumpe ---
def spin_icon(icon, x, y, size, on_conds, off_conds, dur):
    half = size / W * 100 / 2
    st = {"left": f"calc({x/W*100:.2f}% - {half:.2f}cqw)", "top": f"calc({y/H*100:.2f}% - {half:.2f}cqw)", "transform": "none",
          "--mdc-icon-size": f"{size/W*100:.2f}cqw", "width": f"{size/W*100:.2f}cqw", "height": f"{size/W*100:.2f}cqw",
          "color": "#e8eef5", "line-height": "0"}
    run = dict(st, animation=f"wpspin {dur}s linear infinite", color="#7cf03c")
    return [{"type": "conditional", "conditions": on_conds, "elements": [{"type": "icon", "icon": icon, "style": run, "tap_action": {"action": "none"}}]},
            {"type": "conditional", "conditions": off_conds, "elements": [{"type": "icon", "icon": icon, "style": st, "tap_action": {"action": "none"}}]}]
_fan, _komp, _pumpe = E("luefter"), E("kompressor_laeuft"), E("out_3")
els += spin_icon("mdi:fan", 70, 285, 80, [{"entity": _fan, "state_not": "0"}, {"entity": _fan, "state_not": "unavailable"}, {"entity": _fan, "state_not": "unknown"}],
                 [{"entity": _fan, "state": "0"}], 1.2)
els += spin_icon("mdi:cog", 650, 381, 30, [{"entity": _komp, "state": "on"}], [{"entity": _komp, "state": "off"}], 1.5)
els += spin_icon("mdi:pump", 1150, 300, 38, [{"entity": _pumpe, "state": "on"}], [{"entity": _pumpe, "state": "off"}], 2.0)
schema = {"type": "custom:avarma-schema-card", "image": "/avarma_static/schema.svg?v=18", "elements": els}

ein_btn = {"type": "button", "entity": E("switch_ein"), "name": "Wärmepumpe EIN / AUS", "show_state": True, "icon_height": "56px",
           "tap_action": {"action": "toggle", "confirmation": {"text": "Wärmepumpe wirklich ein- bzw. ausschalten?"}},
           "hold_action": {"action": "more-info"}}
bedienung = {"type": "entities", "title": "Bedienung", "show_header_toggle": False, "entities": [
    {"entity": E("switch_ein"), "name": "Wärmepumpe Ein/Aus", "type": "simple-entity",  # kein Kippschalter: nur mit Sicherheitsabfrage
     "tap_action": {"action": "toggle", "confirmation": {"text": "Wärmepumpe wirklich ein- bzw. ausschalten?"}},
     "hold_action": {"action": "more-info"}},
    {"entity": E("betriebsart"), "name": "Betriebsart"},
    {"entity": E("nachtmodus"), "name": "Nachtmodus"},
    {"entity": E("set_p002"), "name": "Vorlauf-Soll (P02)"},
    {"entity": E("set_p004"), "name": "Warmwasser-Soll (P04)"},
    {"type": "section", "label": "Zum Ändern: Benutzer-Freigabe einschalten bzw. Techniker-Code eingeben"},
    {"entity": "text.wp_code_eingeben", "name": "Code"},
    {"entity": "switch.wp_benutzer_freigabe", "name": "Benutzer-Freigabe (15 min)"},
    {"entity": "switch.wp_techniker_freigabe", "name": "Techniker-Freigabe (15 min)"},
    {"type": "section", "label": "Uhr der Wärmepumpe (wird täglich 03:17 gestellt)"},
    {"entity": E("uhr"), "name": "Uhr WP"},
    {"entity": E("uhr_stellen"), "name": "Uhr jetzt stellen"}]}
status = {"type": "entities", "title": "Status", "entities": [E(k) for k in ["ein","modus_text","betrieb_text","kompressor_laeuft","freq_soll","stoerung","fehler_text","stat_4","stat_8","stat_9","oelrueck","modbus_online","otc","ueberhitzung","unterkuehlung","temphub","raum_soll","netzspannung","dc_spannung","betriebsstd","starts_wp","abtau_anz","raum_t2"]]}
def nur_abtau(c, name=None):
    """Karte nur mit Option „Wärmeentzug beim Abtauen gegenrechnen“ (die Integration filtert beim Erzeugen);
    mit name: mit Option wird die Kachel durch die geteilte COP-Kachel (netto | brutto) mit diesem Namen ersetzt."""
    c = dict(c)
    if name:  # mit Option: geteilte Kachel „netto | brutto“ an derselben Stelle
        go = dict(c.get("grid_options") or {"columns": 4}); go["rows"] = 2
        c["avarma_abtau_ersatz"] = {"type": "custom:avarma-cop-card", "entity": c["entity"], "name": name, "grid_options": go}
    else: c["avarma_wenn"] = "abtau"
    return c
import re as _re
ENERGIE_KACHEL = _re.compile(r"^sensor\.wp_(warme|strom|erneuerbar|abtau_warme|heizstab_strom)_")  # kWh-Zähler: eigene Kachel (ab 1.000 kWh in MWh)
def tile(k, name, icon=None):
    ent = k if "." in k else E(k)
    if ENERGIE_KACHEL.match(ent) and "leistung" not in ent:
        t = {"type": "custom:avarma-kachel", "entity": ent, "name": name, "grid_options": {"columns": 4, "rows": 2}}
    else:
        t = {"type": "tile", "entity": ent, "name": name, "vertical": True, "grid_options": {"columns": 4}}
    if icon: t["icon"] = icon
    return t
takt_tiles = [tile("sensor.wp_kompressor_starts_heute","Starts heute","mdi:counter"), tile("avg_laufzeit","Ø pro Start"),
              tile("laufzeit_heute","Laufzeit heute"),
              tile("sensor.wp_kompressor_starts_woche","Woche","mdi:counter"), tile("sensor.wp_kompressor_starts_monat","Monat","mdi:counter"),
              tile("sensor.wp_kompressor_starts_jahr","Jahr","mdi:counter"),
              half(tile("starts_24h","letzte 24 h","mdi:counter")), half(tile("starts_wp","Gesamt","mdi:counter")),
              tile("sensor.wp_abtauungen_heute","Abtauungen heute","mdi:snowflake-melt"),
              tile("sensor.wp_abtauungen_24_h","Abtau. 24 h","mdi:snowflake-melt"), tile("abtau_anz","Abtau. gesamt","mdi:snowflake-melt"),
              {"type": "markdown", "grid_options": {"columns": 12}, "content":
               "<small>Abtauen ist kein Start: Die WP stoppt kurz, taut ein paar Minuten ab und heizt danach weiter. "
               "Im Verlauf „Kompressor läuft“ sieht das wie zwei zusätzliche Starts aus; die Start-Zähler kommen von der WP und zählen das nicht mit.</small>"}]
limits = {"type": "entities", "title": "Frequenzbegrenzung aktiv", "entities": [E(f"flimit_{i}") for i in range(5)]}
hist = {"type": "history-graph", "title": "Temperaturen 24 h", "hours_to_show": 24, "entities": [E(k) for k in ["vorlauf","ruecklauf","aussen","lamelle"]]}
hist2 = {"type": "history-graph", "title": "Kompressor 24 h", "hours_to_show": 24, "entities": [E(k) for k in ["kompressor_laeuft","stat_4","out_6","freq_ist","strom","leistung_el"]]}
hist3 = {"type": "history-graph", "title": "Drücke 24 h", "hours_to_show": 24, "entities": [E(k) for k in ["hochdruck","niederdruck"]]}
H2 = lambda t: {"type": "heading", "heading": t}

# Elektrische Leistung: U × I der WP, laufend am WP-Stromzähler abgeglichen (Faktor), dazu Herkunft jetzt
power_table = {"type": "markdown", "title": "Leistung jetzt", "grid_options": {"columns": 12}, "content":
  "{% set e = '" + E("leistung_el") + "' %}{% set p = states(e)|float(-1) %}{% set th = states('" + E("waermeleistung") + "')|float(0) %}"
  "{% set f = state_attr(e, 'faktor') %}{% set ab = state_attr(e, 'abgleich_mit') %}{% set cop = states('" + E("cop_aktuell") + "') %}"
  "| | |\n|:--|--:|\n"
  "| ⚡ Leistung elektrisch | **{{ p | round(0) | int if p >= 0 else '–' }} W** |\n"
  "{% if ab %}| Scheinleistung U × I | {{ state_attr(e, 'scheinleistung_va') or '–' }} VA |\n"
  "{% set uq = state_attr(e, 'spannung_quelle') %}| Spannung | {{ state_attr(e, 'spannung_v') or '–' }} V"
  "{{ ' (fest)' if uq == 'fest' else ' (eigener Sensor, WP: ' ~ state_attr(e, 'spannung_wp_v') ~ ' V)' if uq == 'sensor' else ' (WP)' }} |\n"
  "| Abgleich mit {{ ab }} | {{ ('%.3f' | format(f)) | replace('.', ',') if f else 'läuft noch' }} |\n"
  "{% else %}| Quelle | eigener Zähler |\n{% endif %}"
  "| 🔥 Leistung thermisch | {{ ('%.2f' | format(th)) | replace('.', ',') }} kW |\n"
  "| COP aktuell | {{ cop | replace('.', ',') if cop not in ['unknown', 'unavailable', 'None'] else '–' }} |\n"
  "{% if state_attr(e, 'jetzt_netz_w') is not none %}"
  "| ☀️ davon PV | {{ state_attr(e, 'jetzt_pv_w') }} W |\n"
  "{% if states('sensor.wp_strom_aus_akku_heute') not in ['unknown', 'unavailable'] %}| 🔋 davon Akku | {{ state_attr(e, 'jetzt_akku_w') }} W |\n{% endif %}"
  "| 🔌 davon Netz | {{ state_attr(e, 'jetzt_netz_w') }} W |\n{% endif %}"
  "\n<small>{% if not ab %}Elektrische Leistung vom eigenen Zähler ({{ state_attr(e, 'quelle') }}). "
  "{% elif ab == 'eigener Zähler' %}Die WP meldet Spannung und Strom; U × I ist die Scheinleistung. Der Faktor gleicht sie laufend mit "
  "deinem eigenen Stromzähler ab, damit Watt und kWh zusammenpassen. "
  "{% else %}Die WP meldet Spannung und Strom; U × I ist die Scheinleistung. Der Faktor gleicht sie laufend mit dem "
  "Stromzähler der WP ab, damit Watt und kWh zusammenpassen. {% endif %}"
  "Thermisch: {{ state_attr(e, 'quelle_waerme') or 'Durchfluss × Spreizung (WP)' }}. "
  "{% if state_attr(e, 'aufteilung') == 'Netz zuerst' %}Herkunft wie bei den kWh: Netz zuerst, dann Akku, Rest PV."
  "{% elif state_attr(e, 'aufteilung') %}Herkunft wie bei den kWh: anteilig – die WP bekommt Netz, Akku und PV im selben Verhältnis wie das ganze Haus."
  "{% endif %}</small>"}
v_status = {"title": "Arbeitsstatus", "path": "arbeitsstatus", "icon": "mdi:heat-pump", "type": "sections", "max_columns": 3, "dense_section_placement": True, "sections": [
    {"type": "grid", "column_span": 2, "cards": [full(schema),
        full({"type": "statistics-graph", "title": "Energie pro Tag", "entities": [E("waerme_heute"), E("strom_heute")],
              "stat_types": ["change"], "period": "day", "days_to_show": 30, "chart_type": "bar"}),
        H2("Takte (Kompressor-Starts)")] + takt_tiles + [full(hist2), full(hist3), full(hist)]},
    {"type": "grid", "cards": [H2("Hauptbild"),
        # Farbbereiche wandern mit dem wirksamen Soll (OTC/P02/P03/P04): blau unter Einschaltpunkt (Soll − P06), gelb heizt auf,
        # grün Regelbereich Soll − 3 … + 1 K, rot über Soll
        {"type": "custom:avarma-tacho", "entity": E("vorlauf_soll_wirksam"), "modus": "ist", "name": "TOut",
         "ist_entity": E("vorlauf"), "grid_options": {"columns": 6, "rows": 4}},
        {"type": "custom:avarma-tacho", "entity": E("vorlauf_soll_wirksam"), "modus": "soll", "name": "Soll",
         "grid_options": {"columns": 6, "rows": 4}},
        tile("aussen", "Außen"), tile("sensor.wp_kompressor_starts_heute", "Starts heute", "mdi:counter"), tile("spreizung", "Spreizung VL–RL", "mdi:arrow-expand-vertical"),
        nur_abtau(tile("cop_heute", "COP heute"), "COP heute"), tile("modus_text", "Modus"), tile("kompressor_laeuft", "Kompressor"),
        tile("waerme_heute", "Wärme heute", "mdi:fire"), tile("strom_heute", "Strom heute", "mdi:flash"),
        tile("erneuerbar_heute", "Erneuerbar heute", "mdi:leaf"),
        tile("leistung_el", "Leistung elektrisch", "mdi:flash"), tile("waermeleistung", "Leistung thermisch", "mdi:fire"),
        tile("cop_aktuell", "COP aktuell"), power_table] + [
        full(ein_btn), full({"type": "custom:avarma-abtau-knopf", "entity": E("zwangsabtauung")}),
        full({"type": "button", "entity": E("zeitprogramm"), "name": "Zeitprogramm", "show_state": True, "icon": "mdi:calendar-clock",
              "icon_height": "44px", "tap_action": {"action": "navigate", "navigation_path": "/waermepumpe/zeitprogramm"},
              "hold_action": {"action": "navigate", "navigation_path": "/waermepumpe/zeitprogramm"}}),
        full({"type": "button", "entity": E("warmwasser"), "name": "Warmwasser", "show_state": True, "icon": "mdi:water-boiler",
              "icon_height": "44px", "avarma_wenn": "ww", "tap_action": {"action": "navigate", "navigation_path": "/waermepumpe/warmwasser"},
              "hold_action": {"action": "navigate", "navigation_path": "/waermepumpe/warmwasser"}}), full(bedienung), full(status), full(limits)]}]}

# Tabelle über die volle Kartenbreite (Markdown-Tabellen werden nur so breit wie ihr Inhalt); keine Leerzeilen im HTML
def zeile(zellen, fett=False):
    f = (lambda x: f"<b>{x}</b>") if fett else str
    return "<tr>" + "".join(f"<td{' align=\"right\"' if k else ''}>{f(x)}</td>" for k, x in enumerate(zellen)) + "</tr>"
def breit(kopf, zeilen): return "\n\n<table width=\"100%\">" + zeile(kopf, True) + zeilen + "</table>\n\n"

# ---------- Takte & Energie ----------
starts_bar = {"type": "statistics-graph", "title": "Kompressor-Starts pro Tag (30 Tage)", "entities": [E("starts_wp")],
              "stat_types": ["change"], "period": "day", "days_to_show": 30, "chart_type": "bar"}
abtau_bar = {"type": "statistics-graph", "title": "Abtauungen pro Tag (30 Tage)", "entities": [E("abtau_anz")],
             "stat_types": ["change"], "period": "day", "days_to_show": 30, "chart_type": "bar"}
abtau_w_bar = {"type": "statistics-graph", "title": "Wärmeentzug durch Abtauen pro Tag (30 Tage)", "entities": [E("abtau_waerme_heute")],
               "stat_types": ["change"], "period": "day", "days_to_show": 30, "chart_type": "bar"}
starts_week = {"type": "statistics-graph", "title": "Kompressor-Starts pro Woche", "entities": [E("starts_wp")],
               "stat_types": ["change"], "period": "week", "days_to_show": 180, "chart_type": "bar"}
log_k = {"type": "logbook", "title": "Aufzeichnung Start/Stopp (48 h)", "hours_to_show": 48, "target": {"entity_id": [E("kompressor_laeuft"), E("stat_4"), E("switch_ein")]}}
def q(k, name, icon=None):  # Viertel-Kachel (4 pro Reihe)
    t = tile(k, name, icon); t["grid_options"] = {"columns": 3, **({"rows": 2} if t["type"] != "tile" else {})}; return t
def sub(text): return {"type": "heading", "heading": text, "heading_style": "subtitle"}
def w(t, cols): t = dict(t); t["grid_options"] = {"columns": cols, **({"rows": 2} if t["type"] != "tile" else {})}; return t
# Jetzt: gleiche Reihenfolge wie darunter (Wärme, Strom … COP), COP rechtsbündig unter den anderen COP-Kacheln
# Nur mit eigenem Zähler sichtbar (leerer Text = Karte ausgeblendet): woher Monat und Jahr stammen
en_herkunft = full({"type": "markdown", "text_only": True, "show_empty": False, "content":
  "{% set ns = namespace(z=[]) %}{% for n, e in [('Wärme Monat', '" + E("waerme_monat_disp") + "'), ('Strom Monat', '" + E("strom_monat_disp") + "'), ('Wärme Jahr', '"
  + E("waerme_jahr_wp") + "'), ('Strom Jahr', '" + E("strom_jahr_wp") + "')] %}{% set h = state_attr(e, 'herkunft') %}"
  "{% if h and h != 'eigener Zähler' %}{% set ns.z = ns.z + [n ~ ': ' ~ h] %}{% endif %}{% endfor %}"
  "{% if ns.z %}<small>{{ ns.z | join('<br>') }}</small>{% endif %}"})
en_tiles = [sub("Jetzt"), w(q("waermeleistung","Wärmeleistung","mdi:fire"), 5), w(q("leistung_el","Stromaufnahme","mdi:flash"), 4),
            q("cop_aktuell","COP jetzt"),
            sub("Heute"), q("waerme_heute","Wärme","mdi:fire"), q("strom_heute","Strom","mdi:flash"),
            q("erneuerbar_heute","Erneuerbar","mdi:leaf"), nur_abtau(q("cop_heute","COP"), "COP"),
            sub("Woche"), q("sensor.wp_warme_woche","Wärme","mdi:fire"), q("sensor.wp_strom_woche","Strom","mdi:flash"),
            q("um_ren_week","Erneuerbar","mdi:leaf"), nur_abtau(q("cop_woche","COP"), "COP"),
            sub("Monat"), q("waerme_monat_disp","Wärme","mdi:fire"), q("strom_monat_disp","Strom","mdi:flash"),
            q("ren_monat_disp","Erneuerbar","mdi:leaf"), nur_abtau(q("cop_monat","COP"), "COP"),
            sub("Jahr"), q("waerme_jahr_wp","Wärme","mdi:fire"), q("strom_jahr_wp","Strom","mdi:flash"),
            q("ren_jahr_wp","Erneuerbar","mdi:leaf"), nur_abtau(q("jaz","JAZ"), "JAZ"),
            en_herkunft,
            nur_abtau(sub("Wärmeentzug durch Abtauen (in COP/JAZ abgezogen)")),
            nur_abtau(q("abtau_waerme_heute","Heute","mdi:snowflake-melt")), nur_abtau(q("abtau_waerme_woche","Woche","mdi:snowflake-melt")),
            nur_abtau(q("abtau_waerme_monat","Monat","mdi:snowflake-melt")), nur_abtau(q("abtau_waerme_jahr","Jahr","mdi:snowflake-melt")),
            sub("Heizstab E1/E2 (zählt die WP mit P116 = 1 und P118/P119 selbst in „Strom“ ein)"),
            q("heizstab_e1_laufzeit_heute","E1 heute","mdi:timer-outline"), q("heizstab_strom_heute","Heute","mdi:heating-coil"),
            q("heizstab_strom_monat","Monat","mdi:heating-coil"), q("heizstab_strom_jahr","Jahr","mdi:heating-coil")]
en_bar = {"type": "statistics-graph", "title": "Energie pro Tag (Display-Zähler)", "entities": [E("waerme_heute"), E("strom_heute")],
          "stat_types": ["change"], "period": "day", "days_to_show": 30, "chart_type": "bar"}
en_hours = {"type": "markdown", "title": "Heute je Stunde (wie Display)", "content":
  "{% set p = states('" + E("e_prod_h") + "').split(',') %}{% set v = states('" + E("e_verb_h") + "').split(',') %}"
  + breit(["Stunde", "Erzeugt (kWh)", "Verbraucht (kWh)"], "{% for i in range(24) %}{% set a = (p[i]|float(0))/10 %}{% set b = (v[i]|float(0))/10 %}{% if a > 0 or b > 0 %}"
          + zeile(["{{ '%02d' % i }} Uhr", "{{ a | string | replace('.', ',') }}", "{{ b | string | replace('.', ',') }}"]) + "{% endif %}{% endfor %}")}
v_takte = {"title": "Takte & Energie", "path": "takte", "icon": "mdi:counter", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "cards": [H2("Kompressor-Starts")] + takt_tiles + [full(starts_bar), full(abtau_bar)]},
    {"type": "grid", "cards": [H2("Energie (Zähler der Wärmepumpe)")] + en_tiles + [full(en_bar)]},
    {"type": "grid", "cards": [H2("Verlauf heute"), full(log_k), full(en_hours), full(starts_week), nur_abtau(full(abtau_w_bar))]}]}

# ---------- PV (optional, mit Netz-Sensor) und Einsparungen ----------
SAV = "sensor.wp_heizkosten_wp_jahr"
MON = "['Jänner','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']"
J_FMT = ("{% macro n(v, d=0) %}{{ '–' if v is none or v is undefined else ('%.*f' | format(d, v)) | replace('.', ',') }}{% endmacro %}"
         "{% set M = " + MON + " %}")
FUEL = [("oel", "Heizöl"), ("gas", "Gas"), ("pellets", "Pellets"), ("holz", "Stückholz")]
SRC_SER = [{"key": "pv", "name": "PV", "color": "#fbc02d"}, {"key": "akku", "name": "Akku", "color": "#26a69a"},
           {"key": "netz", "name": "Netz", "color": "#ef5350"}]
pv_source = {"type": "custom:avarma-source-card", "grid_options": FULL}
pv_days = {"type": "custom:avarma-bar-card", "entity": SAV, "title": "Je Tag (letzte 30 Tage)", "period": "tage", "field": "",
           "stacked": True, "decimals": 1, "unit": "kWh Strom der WP je Tag", "series": SRC_SER, "grid_options": FULL}
pv_month = {"type": "custom:avarma-bar-card", "entity": SAV, "title": "Je Monat", "period": "monate", "field": "",
            "stacked": True, "decimals": 0, "unit": "kWh Strom der WP je Monat", "series": SRC_SER, "grid_options": FULL,
            "note": "Monate vor der ersten Messung der Herkunft sind mit dem Jahresanteil geschätzt."}
PV_ON = [{"condition": "state", "entity": "sensor.wp_netzanteil_strom_heute", "state_not": "unavailable"}]
PV_OFF = [{"condition": "state", "entity": "sensor.wp_netzanteil_strom_heute", "state": "unavailable"}]
pv_hint = {"type": "markdown", "title": "PV-Anteil einrichten", "visibility": PV_OFF, "grid_options": FULL, "content":
    "Diese Seite zeigt, wie viel Strom der Wärmepumpe aus **PV**, **Akku** und **Netz** kommt. Dafür braucht die Integration "
    "die Netzleistung deines Hauses:\n\n**Einstellungen → Geräte & Dienste → Avarma → Konfigurieren**\n\n"
    "- **Netzleistung des Hauses**: Sensor in W, **+ = Bezug** aus dem Netz, − = Einspeisung (z. B. Smart Meter, Shelly 3EM, Wechselrichter)\n"
    "- **Akkuleistung** (optional): Sensor in W, **+ = Laden, − = Entladen**; zählt dein Sensor umgekehrt, den Schalter darunter einschalten\n\n"
    "Danach rechnet die Integration rückwirkend ab Jahresbeginn nach (soweit Home Assistant Statistiken hat). Details im README."}
for crd in (pv_source, pv_days, pv_month):
    crd["visibility"] = PV_ON
# breiter Bildschirm: Herkunft links, Diagramme rechts doppelt breit; am Handy alles untereinander
v_pv = {"title": "PV", "path": "pv", "icon": "mdi:solar-power-variant", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "cards": [pv_hint, pv_source]},
    {"type": "grid", "column_span": 2, "cards": [pv_days, pv_month]}]}

COL = {"wp": "#43a047", "oel": "#8d6e63", "gas": "#42a5f5", "pellets": "#ffb300", "holz": "#ef6c00"}
SER_ALL = [{"key": "wp", "name": "Wärmepumpe", "color": COL["wp"]}] + [{"key": k, "name": n, "color": COL[k]} for k, n in FUEL]
SER_KOST = SER_ALL[:1] + [{"key": "wp_ohne_pv", "name": "WP ohne PV", "color": "#a5d6a7"}] + SER_ALL[1:]  # nur mit PV sichtbar
def bars(title, field, unit, series, note=None, period="monate", **kw):
    c = {"type": "custom:avarma-bar-card", "entity": SAV, "title": title, "field": field, "unit": unit,
         "series": series, "period": period, "grid_options": FULL, **kw}
    if note: c["note"] = note
    return c
# Jahresübersicht: eine Zeile je Heizung, Einheit in jeder Zelle
sav_year = {"type": "markdown", "title": "Jahresübersicht", "grid_options": FULL, "content":
    J_FMT + "{% set ja = state_attr('" + SAV + "', 'jahre') or {} %}"
    "{% for y in ja.keys() | sort | reverse %}{% set r = ja[y] %}\n### {{ y }}\n"
    "Wärme von der WP: **{{ n(r.waerme) }} kWh** · Strom der WP: **{{ n(r.strom) }} kWh** (davon Netz {{ n(r.netz) }} kWh)\n\n"
    "| Heizung | Heizkosten | Ersparnis durch die WP | CO₂ gespart |\n|:--|--:|--:|--:|\n"
    "{% if r.kosten.wp_ohne_pv is defined and r.kosten.wp_ohne_pv is not none %}"
    "| **Wärmepumpe (mit PV)** | **{{ n(r.kosten.wp) }} €** | – | – |\n"
    "| Wärmepumpe ohne PV | {{ n(r.kosten.wp_ohne_pv) }} € | PV spart **{{ n(r.ersparnis.pv) }} €** | – |\n"
    "{% else %}| **Wärmepumpe** | **{{ n(r.kosten.wp) }} €** | – | – |\n{% endif %}"
    + "".join("| " + nm + " | {{ n(r.kosten." + k + ") }} € | **{{ n(r.ersparnis." + k + ") }} €** | {{ n(r.co2." + k + ") }} kg |\n" for k, nm in FUEL) +
    "{% endfor %}\n<small>Heizkosten = was dieselbe Wärme mit dieser Heizung gekostet hätte (inkl. Grundgebühr und Wartung). "
    "Ersparnis = Heizkosten der Heizung minus Heizkosten der WP. – = kein Preis eingetragen.</small>"}
sav_charts = [
    bars("Heizkosten je Monat", "kosten", "Euro je Monat", SER_KOST, hide_empty=True,
         note="So viel hätte die Wärme des Monats mit der jeweiligen Heizung gekostet (inkl. Grundgebühr und Wartung). Mit PV: „WP ohne PV“ = aller WP-Strom zum Netzpreis."),
    bars("Ersparnis durch die Wärmepumpe je Monat", "ersparnis", "Euro je Monat", SER_ALL[1:],
         "Heizkosten der jeweiligen Heizung minus Heizkosten der WP. Unter der Nulllinie = die WP war teurer."),
    bars("CO₂ gespart je Monat", "co2", "kg CO₂ je Monat", SER_ALL[1:],
         "CO₂ der jeweiligen Heizung für dieselbe Wärme minus CO₂ des Netzstroms der WP (Klimabilanz)."),
    bars("Ersparnis je Jahr", "ersparnis", "Euro je Jahr", SER_ALL[1:], period="jahre"),
]
# WP über die volle Breite, darunter die vier Alternativen nebeneinander (breiter Abschnitt = 24 Spalten)
def vis(t, v): t = dict(t); t["visibility"] = v; return t
sav_kpi = [vis(dict(tile(SAV, "Heizkosten Wärmepumpe", "mdi:heat-pump"), grid_options=FULL), PV_OFF)] + [
    vis(dict(tile(e, n, i), grid_options={"columns": 8}), PV_ON) for e, n, i in (
        (SAV, "Heizkosten WP (mit PV)", "mdi:heat-pump"),
        ("sensor.wp_heizkosten_wp_ohne_pv_jahr", "WP ohne PV", "mdi:transmission-tower"),
        ("sensor.wp_ersparnis_jahr_pv", "Ersparnis durch PV", "mdi:solar-power"))] + [
    dict(tile(f"sensor.wp_ersparnis_jahr_{k}", f"Ersparnis zu {n}", "mdi:piggy-bank-outline"), grid_options={"columns": 6})
    for k, n in FUEL]
# Heizwärmebedarf aus Tageswärme der WP und Außentemperatur
HWB = "sensor.wp_heizwaermebedarf_jahr"
sav_hwb = {"type": "markdown", "title": "Heizwärmebedarf (von der WP gedeckter Teil)", "grid_options": FULL, "content":
    J_FMT + "{% set h = states.sensor.wp_heizwaermebedarf_jahr.attributes if states.sensor.wp_heizwaermebedarf_jahr else {} %}"
    "{% if (h.tage or 0) < 7 %}Noch zu wenig Heiztage (unter 15 °C): {{ h.tage or 0 }} von mindestens 7. Die Werte erscheinen, sobald genug Daten da sind.\n"
    "{% else %}| Kennwert | Wert |\n|:--|--:|\n"
    "| **Heizlast** bei {{ n(h.nat, 1) }} °C Norm-Außentemperatur | **{{ n(h.heizlast_kw, 1) }} kW** |\n"
    "| **Heizwärmebedarf** pro Jahr (hochgerechnet) | **{{ n(h.jahr_kwh) }} kWh** |\n"
    "{% if h.kwh_m2 is not none %}| je m² Wohnfläche ({{ n(h.flaeche) }} m²) | **{{ n(h.kwh_m2) }} kWh/m²·Jahr** |\n{% endif %}"
    "| Heizgrenze (berechnet) | {{ n(h.heizgrenze, 1) }} °C |\n"
    "| Wärme je Heizgradtag | {{ n(h.kwh_je_kd, 1) }} kWh/Kd |\n"
    "| Datenbasis | {{ h.tage }} Heiztage, {{ n(h.q_gemessen) }} kWh, {{ n(h.hgt_gemessen) }} Kd |\n"
    "| Güte der Geraden (R²) | {{ n(h.r2, 2) }} |\n{% endif %}"
    "\n<small>Nur die Wärme laut Zähler der WP – heizen auch Ofen, Solar o. Ä. mit, ist der echte Bedarf des Hauses höher. "
    "<b>Heizlast</b>: Gerade aus Tageswärme und mittlerer Außentemperatur der Heiztage, abgelesen bei der Norm-Außentemperatur. "
    "<b>Jahresbedarf</b>: gemessene Wärme ÷ gemessene Heizgradtage (20/12) × Heizgradtage eines normalen Jahres am Standort. "
    "Werte rechts unter „Haus“ anpassen. Außentemperatur vom Fühler der WP (kann in der Sonne zu hoch sein). "
    "Je mehr kalte Tage, desto genauer; R² nahe 1 = Punkte liegen gut auf der Geraden.</small>"}
def prices(title, keys):
    return {"type": "entities", "title": title, "state_color": False, "grid_options": FULL,
            "entities": [f"number.wp_preis_{k}" for k in keys]}
sav_hint = {"type": "markdown", "title": "So wird gerechnet", "grid_options": FULL, "content":
    "<small>Grundlage ist die <b>Wärme</b>, die die WP laut eigenem Zähler geliefert hat, je Monat.<br>"
    "<b>WP</b>: Netzstrom × (Arbeitspreis + Netzkosten) + Strom aus PV/Akku × Einspeisevergütung (entgangener Ertrag) + Grundgebühr/12 + Wartung/12.<br>"
    "<b>Alternativen</b>: Brennstoff = Wärme ÷ Nutzungsgrad (Öl 92 %, Gas 95 %, Pellets 90 %, Holz 75 %); "
    "Heizwerte: Öl 10 kWh/l, Pellets 4,9 kWh/kg, Stückholz 1.900 kWh/Raummeter (Hartholz), Gas lt. Umrechnung von der Rechnung. "
    "Dazu Grundgebühr (Gas) und Wartung inkl. Rauchfangkehrer je 1/12 pro Monat.<br>"
    "<b>Gas und Pellets</b>: Es genügt einer der beiden Preise (€/kWh oder €/m³ bzw. €/kg oder €/t), der andere wird umgerechnet.<br>"
    "<b>CO₂</b>: Klimabilanz Öl 0,310 · Gas 0,247 · Pellets 0,036 · Holz 0,020 kg je kWh Brennstoff, WP nur der Netzstrom mit 0,227 kg/kWh.<br>"
    "Gerechnet wird immer mit den aktuell eingetragenen Preisen, auch für vergangene Monate. Monate vor der ersten Messung der Herkunft (*) gelten als Netzstrom. "
    "Ohne Netz-Sensor in den Optionen (siehe Seite PV) zählt der gesamte WP-Strom als Netzstrom, die Einspeisevergütung spielt dann keine Rolle.</small>"}
v_spar = {"title": "Einsparungen", "path": "einsparungen", "icon": "mdi:piggy-bank", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "column_span": 2, "cards": [H2("Laufendes Jahr")] + sav_kpi + [sav_year, sav_hwb] + sav_charts},
    {"type": "grid", "cards": [H2("Preise und Fixkosten"),
        prices("Strom (Wärmepumpe)", ["strom_preis", "strom_netz", "strom_grund", "strom_einspeis", "wp_wartung"]),
        prices("Heizöl", ["oel_l", "oel_wartung"]),
        prices("Gas", ["gas_kwh", "gas_m3", "gas_hs", "gas_grund", "gas_wartung"]),
        prices("Pellets", ["pellet_kg", "pellet_t", "pellet_wartung"]),
        prices("Stückholz", ["holz_rm", "holz_wartung"]),
        {"type": "entities", "title": "Haus (für HWB)", "state_color": False, "grid_options": FULL,
         "entities": ["number.wp_haus_flaeche", "number.wp_haus_nat", "number.wp_haus_hgt"]}, sav_hint]}]}

# ---------- Fehler ----------
fehler_info = {"type": "markdown", "content":
  "## Aktive Fehler\n{% set l = state_attr('" + E("fehler_text") + "','details') or [] %}"
  "{% set hi = state_attr('" + E("fehler_text") + "','hinweise') or {} %}"
  "{% if l %}{% for f in l %}- **{{ f }}**{% if hi[f] is defined %} – {{ hi[f] }}{% endif %}\n{% endfor %}{% else %}✅ Keine aktive Störung.{% endif %}\n\n"
  "## Fehlerspeicher der Wärmepumpe\n{% set h = state_attr('" + E("fehlerspeicher") + "','liste') or [] %}"
  "{% set hh = state_attr('" + E("fehlerspeicher") + "','hinweise') or {} %}"
  "{% if h %}{% for f in h %}{{ loop.index }}. **{{ f }}**{% if hh[f] is defined %} – {{ hh[f] }}{% endif %}\n{% endfor %}{% else %}leer{% endif %}"}
from const import ERR, ERR_INFO
E20_CODES = [("1", "IPM-Störung", "Strom oder Temperatur des IPM-Moduls zu hoch."),
    ("4", "Warnung: Frequenzabsenkung durch IPM-Temperatur", "Treiberfehler."),
    ("5", "Verdichterantriebsstörung (außer IPM)", "Phasenausfall, Schrittverlust oder Antriebs-Hardware beschädigt."),
    ("16", "DC-Bus-Unterspannung", "DC-Bus-Spannung ≤ Abschaltwert."),
    ("32", "DC-Bus-Überspannung", "DC-Bus-Spannung ≥ Abschaltwert."),
    ("257", "Kommunikation mit der Hauptplatine gestört", "Treiber erhält 200 s lang keine Daten."),
    ("258", "Phasenausfall", "Stromwandler beschädigt oder falsch eingesetzt; bei Leerlauf über 40 Hz Fehlerkennung möglich."),
    ("260", "AC-Eingangsstrom: Überstromabschaltung", "Last steigt zu schnell, Verdichter überlastet, Druckdifferenz Hoch-/Niederdruck zu groß."),
    ("261", "Warnung: Frequenzabsenkung durch AC-Eingangsstrom", "Treiberfehler."),
    ("264", "AC-Eingangsspannung zu hoch oder zu niedrig", ""),
    ("288", "IPM-Übertemperaturabschaltung", "Schlechte Wärmeabfuhr, Lüfter langsam oder steht, Umgebungstemperatur steigt zu schnell."),
    ("290", "Warnung: Frequenzabsenkung durch Verdichterstrom", "Treiberfehler."),
    ("291", "Überstrom beim Beschleunigen", "Treiberfehler."), ("292", "Überstrom beim Verlangsamen", "Treiberfehler."),
    ("293", "Überstrom bei konstanter Drehzahl", "Treiberfehler."), ("294", "Überspannung beim Beschleunigen", "Treiberfehler."),
    ("295", "Überspannung beim Verlangsamen", "Treiberfehler."), ("296", "Überspannung bei konstanter Drehzahl", "Treiberfehler."),
    ("297", "Schrittverlust (Verdichter läuft ungleichmäßig)", "Treiberfehler."),
    ("298", "IPM-Modul: Hardwareschutz ausgelöst", "IPM-Modulschutz."),
    ("299", "Stromerfassung fehlerhaft", "Stromerfassungsmodul gestört."),
    ("320", "Verdichterüberstrom", "Zeitweise Überlast (z. B. Flüssigkeitsschlag), Programm passt nicht zum Verdichter, U/V/W vertauscht (läuft rückwärts) oder Verschleiß."),
    ("384", "PFC-Störung (Leistungsfaktorkorrektur)", "PFC-Bauteil defekt, Strom-/Spannungseinbruch im Netz, Überlastschutz oder Steuerungsfehler.")]
fehler_tab = {"type": "markdown", "content":
  "## Fehlercodes (Betriebsanleitung V06)\n<details><summary>Alle Codes E01–E99 anzeigen</summary>\n\n| Code | Bedeutung | Bemerkung |\n|---|---|---|\n"
  + "".join(f"| E{k:02d} | {v} | {ERR_INFO.get(k, '')} |\n" for k, v in sorted(ERR.items())) +
  "\nNicht aufgeführte Codes sind in der Anleitung reserviert.\n</details>\n\n"
  "<details><summary>Treiberfehler E20-x (Unternummer am Display)</summary>\n\n| Code | Bedeutung | Bemerkung |\n|---|---|---|\n"
  + "".join(f"| E20-{c} | {n} | {b} |\n" for c, n, b in E20_CODES) +
  "\nDie Integration liest den Treiberstatus als Bitregister und zeigt ihn als „E20 Treiber: …“. "
  "Wie die Bits den Unternummern entsprechen, ist noch nicht bestätigt – im Zweifel gilt die Anzeige am Display.\n</details>"}
quit_btn = {"type": "button", "entity": E("fehler_reset"), "name": "Fehler quittieren", "icon": "mdi:alert-remove", "icon_height": "48px",
            "show_state": False, "tap_action": {"action": "perform-action", "perform_action": "button.press", "target": {"entity_id": E("fehler_reset")}, "confirmation": {"text": "Fehler an der Wärmepumpe quittieren?"}}}
log_f = {"type": "logbook", "title": "Fehlerprotokoll Home Assistant (30 Tage)", "hours_to_show": 720, "target": {"entity_id": [E("fehler_text"), E("stoerung")]}}
v_fehler = {"title": "Fehler", "path": "fehler", "icon": "mdi:alert", "type": "sections", "max_columns": 2, "sections": [
    {"type": "grid", "cards": [full(fehler_info), full(quit_btn), full({"type": "entities", "entities": [E("stoerung"), E("fehler_text"), E("stat_3")]})]},
    {"type": "grid", "cards": [full(log_f), full(fehler_tab)]}]}

# ---------- Parameter ----------
ORDER = ["Heizen & Heizkurve", "Warmwasser & Legionellen", "Nachtmodus", "Pumpen & Durchfluss", "E-Heizung & 2. Wärmeerzeuger",
         "Estrichtrocknung", "System & Funktionen", "Kompressor", "Abtauung", "Lüfter", "Expansionsventil / EVI / Überhitzung", "Schutzfunktionen", "Sonstige"]
freigabe = {"type": "entities", "title": "Freigabe", "show_header_toggle": False, "entities": [
    {"entity": "text.wp_code_eingeben", "name": "Code eingeben"},
    {"entity": "switch.wp_benutzer_freigabe", "name": "Benutzer-Freigabe (Schalter oder Code 99)"},
    {"entity": "switch.wp_techniker_freigabe", "name": "Techniker-Freigabe"}],
    "footer": None}
freigabe.pop("footer")
def _werk(p):
    """Werkseinstellung 9 kW als Rückfall, bis die Karte die Werte des gewählten Modells aus den Attributen liest."""
    from params import WERK
    if p[0] not in WERK: return "–"
    return "aus" if WERK[p[0]] is None else f"{WERK[p[0]]:g}".replace(".", ",")
def _md_hoehe(text):  # grobe Höhe einer Markdown-Karte in px (ca. 50 Zeichen je Zeile, 36 px je Zeile)
    return 40 + sum(36 * max(1, -(-len(z) // 50)) for z in text.split("\n"))
def param_view(level, title, path, note):
    # Drei Spalten, die Gruppen werden der jeweils kürzesten Spalte angehängt. Jede Gruppe ein eigener Abschnitt
    # würde HA zeilenweise anordnen – neben einer langen Gruppe blieben dann große Lücken.
    spalten = [[full({"type": "markdown", "content": note}), full(freigabe),
                full({"type": "button", "name": "← zurück", "icon": "mdi:arrow-left", "tap_action": {"action": "navigate", "navigation_path": "/waermepumpe/parameter"}})], [], []]
    hoehe = [_md_hoehe(note) + 390 + 190, 0, 0]
    for g in ORDER:
        rows = [p for p in P if p[6] == g and p[5] == level and ("avarma_set_p%03d" % p[0]) in U]
        if not rows: continue
        ents = [{"entity": U["avarma_set_p%03d" % p[0]], "name": f"P{p[0]:02d} · {p[7]}", "werk": _werk(p)} for p in rows]
        md = "\n".join(f"**P{p[0]:02d} {p[7]}** – {p[8]}" for p in rows if p[8])
        cards = [full({"type": "custom:avarma-param-card", "title": g, "werk_title": "Werk (9 kW)", "entities": ents})]
        h = 110 + 115 * len(rows)
        if md: cards.append(full({"type": "markdown", "content": md})); h += _md_hoehe(md)
        i = hoehe.index(min(hoehe))
        spalten[i] += cards; hoehe[i] += h + 16
    secs = [{"type": "grid", "cards": c} for c in spalten if c]
    return {"title": title, "path": path, "subview": True, "back_path": "/waermepumpe/parameter", "type": "sections", "max_columns": 3, "sections": secs}
v_user = param_view("U", "Benutzer-Parameter", "benutzer",
    "### Benutzer-Parameter (Code 99)\nEntspricht den **blauen** Feldern am Display. Zum Ändern zuerst die Benutzer-Freigabe einschalten (oder Code 99 eingeben) – sie gilt 15 Minuten. "
    "Jede Änderung wird direkt in die Wärmepumpe geschrieben und im Logbuch vermerkt.")
v_tech = param_view("T", "Techniker-Parameter", "techniker",
    "### Techniker-Parameter\nEntspricht den **weißen** Feldern am Display.\n\n⚠️ **ACHTUNG – GEFÄHRLICH:** Diese Parameter steuern Kältekreis, Verdichter, Schutz- und Abtaufunktionen. Falsche Werte können die Wärmepumpe in Dauerstörung bringen, den Verdichter beschädigen oder Schutzfunktionen aushebeln. **Nur ändern, wenn du genau weißt, was der Parameter bewirkt** – im Zweifel Hersteller oder Fachbetrieb fragen. Werksreset (P87), RS485-Adresse (P108) und Kompressormodell (P39) sind bewusst gesperrt.")
def navbtn(name, icon, path):
    return full({"type": "button", "name": name, "icon": icon, "icon_height": "64px", "tap_action": {"action": "navigate", "navigation_path": path}})
nacht = {"type": "entities", "title": "Nachtmodus", "entities": [
    {"entity": E("betriebsart"), "name": "Betriebsart"},
    {"entity": E("nachtmodus"), "name": "Nachtmodus"},
    {"entity": E("set_p015"), "name": "Start (Uhr)"}, {"entity": E("set_p016"), "name": "Ende (Uhr)"}]}
v_param = {"title": "Parameter", "path": "parameter", "icon": "mdi:tune", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "cards": [navbtn("Benutzer-Parameter", "mdi:account", "/waermepumpe/benutzer")]},
    {"type": "grid", "cards": [navbtn("Techniker-Parameter", "mdi:account-hard-hat", "/waermepumpe/techniker")]},
    {"type": "grid", "cards": [full(nacht), full(freigabe)]}]}

def _amp(v, rules):
    # rules: Liste (grenze_bis, ampel, text) aufsteigend; letzte Regel ohne Grenze
    return rules
KK_TXT = """## So hängt alles zusammen

Der Kältekreis „pumpt“ Wärme von der Außenluft ins Heizwasser – auf zwei Temperaturniveaus:

```
Außenluft  ──(Verdampfer, Lüfter)──▶  TL  Verdampfungstemperatur  (niedriger Druck Ps)
                                        │  Verdichter hebt die Temperatur an
Heizwasser ◀──(Plattenwärmetauscher)──  TH  Kondensationstemperatur (hoher Druck Pd)
```

**TL – Verdampfungstemperatur.** Bei dieser Temperatur verdampft das Kältemittel im Außenregister. Sie liegt **einige Grad unter der Außenluft** – nur so kann die Luft Wärme abgeben. Berechnet aus dem Niederdruck **Ps**.

**TH – Kondensationstemperatur.** Bei dieser Temperatur wird das Kältemittel im Plattenwärmetauscher wieder flüssig und gibt dabei die Wärme ans Heizwasser ab. Sie liegt **etwas über dem Vorlauf (TOut)**. Berechnet aus dem Hochdruck **Pd**.

**Überhitzung (Ts − TL).** Um so viel ist das Sauggas wärmer als der Siedepunkt, bevor es in den Verdichter geht. Das Expansionsventil (EEV) regelt auf den **Sollwert der WP** (P92–P94 je nach Außentemperatur, P96 ab 25 °C, P95 beim Kühlen). Hofman stellt ihn **je Modell** verschieden ein – z. B. 9 kW 2–2,5 K, viele 3-phasige Modelle nur **0,5 K**. Die Ampel bewertet deshalb die Abweichung vom eingestellten Soll, nicht einen festen Bereich.
- **deutlich unter Soll:** Gefahr, dass flüssiges Kältemittel in den Verdichter gelangt („Nasslaufen“) – schädlich für den Verdichter.
- **deutlich über Soll (> 6 K darüber):** Verdampfer wird schlecht genutzt, Heißgas wird sehr heiß. Hinweise auf zu wenig Kältemittel (Leck!) oder ein zu weit geschlossenes EEV.

**Unterkühlung (TH − Ty).** Um so viel ist das flüssige Kältemittel nach dem Wärmetauscher kälter als der Kondensationspunkt.
- **sehr klein (< 1 K):** eher zu wenig Kältemittel – zusammen mit hoher Überhitzung ein typisches Zeichen für einen Kältemittelverlust.
- **sehr groß (> 10 K):** eher zu viel Kältemittel oder Probleme im Wärmetauscher. Zwischen 1 und 10 K ist normal.

**Heißgas-Überhitzung (Td − TH).** Um so viel ist das Heißgas nach dem Verdichter wärmer als der Kondensationspunkt. Mit R290 typisch etwa 6–30 K.
- **sehr klein (< 6 K):** der Verdichter saugt fast nasses Gas an – zusammen mit hoher Unterkühlung ein Zeichen für **zu viel** Kältemittel.
- **sehr groß (> 35 K):** zu wenig Kältemittel oder EEV zu weit zu.

**Temperaturhub (TH − TL).** So viel „Höhe“ muss der Verdichter überwinden. **Je kleiner, desto effizienter** (höherer COP). Er hängt vor allem davon ab, wie weit Vorlauf und Außenluft auseinander liegen – bewertet wird deshalb, ob er höchstens 15 K über TOut − Außen liegt (die beiden Abstände Luft → Verdampfung und Kondensation → Vorlauf zusammen). Ein niedriger Vorlauf (Fußbodenheizung, flache Heizkurve) hält den Hub klein.

**Abstand Außen → TL.** Wird der Abstand immer größer (> 12 K), ist der Verdampfer vereist oder der Lüfter fördert zu wenig Luft → Abtauung fällig.

**Abstand TH → Vorlauf.** Wird er groß (> 8 K), kommt die Wärme schlecht ins Wasser: zu wenig Durchfluss (Filter, Ventile, Luft im System) oder verschmutzter Plattenwärmetauscher.

**Spreizung TOut − TIn.** Die Pumpe regelt laut P58 auf etwa 5 K. Viel größere Spreizung = zu wenig Durchfluss.

### Typische Muster
| Beobachtung | mögliche Ursache |
|---|---|
| Überhitzung hoch **und** Unterkühlung niedrig | Kältemittelmangel / Leck → Fachbetrieb |
| Unterkühlung hoch, Heißgas-Überhitzung niedrig, Überhitzung unter Soll | eher **zu viel** Kältemittel (Überfüllung) |
| Überhitzung sehr niedrig, Td niedrig | EEV zu weit offen, Gefahr Nasslaufen |
| Außen − TL wächst stetig | Verdampfer vereist, Lüfter |
| TH − TOut groß, Spreizung groß | zu wenig Wasserdurchfluss |
| Hub sehr groß | Vorlauf zu hoch → Heizkurve senken spart Strom |

### Namen
Die Kürzel stammen vom **Display der Wärmepumpe** und aus dem Modbus-Protokoll von Hofman (Ts, Td, Tc, Ty, TH, TL, Ps, Pd, TIn, TOut) – so kannst du die Werte direkt mit dem Display vergleichen. In HA heißen die Sensoren beschreibend, deshalb steht unser Name jeweils in Klammern:

| Display | bei uns | | Display | bei uns |
|---|---|---|---|---|
| Ps | Niederdruck | | Pd | Hochdruck |
| Ts | Sauggas | | Td | Heißgas |
| TL | Verdampfungstemperatur | | TH | Kondensationstemperatur |
| Tc | Verdampfer (Lamelle) | | Ty | Kältemittel flüssig |
| TIn | Rücklauf | | TOut | Vorlauf |

### Kältemittel-Füllmenge (Hinweis)
Die EEV regelt die Überhitzung auf ihren Sollwert – die Überhitzung allein verrät die Füllmenge deshalb kaum. Aussagekräftiger ist das **Zusammenspiel**:

| zu viel Kältemittel | zu wenig Kältemittel |
|---|---|
| Unterkühlung hoch (> 10 K) – Flüssigkeit staut sich im Wärmetauscher | Unterkühlung sehr klein (< 2 K) |
| Heißgas-Überhitzung klein (< 6 K) | Heißgas-Überhitzung groß (> 35 K) |
| Überhitzung bleibt unter Soll | Überhitzung deutlich über Soll |
| Kondensation weit über Vorlauf (> 6 K) bei normaler Spreizung | EEV meist fast ganz offen (> 420 von 480 Schritten) |
| EEV meist am Anschlag zu (Mindestöffnung **P64**, z. B. 90), Überhitzung trotzdem nicht über Soll – das Ventil kann nicht weiter drosseln | |

**Das Ventil selbst** wird mit beobachtet: Steht es eine Stunde lang praktisch still (Spanne ≤ 3 Schritte), obwohl die Überhitzung deutlich vom Soll abweicht, regelt es vermutlich nicht. Ist die Regelart **P32** nicht 3 (Sauggas-Überhitzung), sagen die Überhitzungs-Kriterien wenig – beides steht dann als Hinweis in der Karte. Kurz am Anschlag zu sein ist normal (z. B. bei wenig Last), erst „meist“ (über die Hälfte der Zeit) zählt.

Die **Einschätzung** kommt aus **Unterkühlung und Überhitzung zusammen** (Median der letzten 2 Stunden stabilen Betriebs, Kompressor ≥ 15 min an, nicht abtauen, ruhige Frequenz): Unterkühlung hoch und Überhitzung nicht hoch → *Tendenz* bzw. *Verdacht: zu viel*; Unterkühlung niedrig und Überhitzung hoch → *zu wenig*; **beide hoch** → das Ventil drosselt, keine Aussage zur Füllmenge. Die Zeichen in der Tabelle dienen zum Nachvollziehen. **Nur ein Hinweis aus den Fühlerwerten, keine Messung** – ein defekter oder falsch messender Fühler verfälscht ihn.

> ⚠️ Diese Ampel ist eine Orientierungshilfe, keine Diagnose. Arbeiten am Kältekreis (R290!) nur durch einen zertifizierten Fachbetrieb.
"""
KK_AMPEL = {"type": "custom:avarma-ampel-card", "title": "Kältekreis-Ampel", "running": E("kompressor_laeuft"), "zeit": E("kk_richtbereich"), "grid_options": FULL,
    "note": "Richtwerte sind Erfahrungswerte für Luft/Wasser-Wärmepumpen mit R290, keine Herstellerangaben. Kurz nach dem Start, beim Abtauen "
            "und während der Ölrückführung sind Ausreißer normal – entscheidend ist der stabile Betrieb über einige Minuten. "
            "Der Balken zeigt, wo der Wert im Richtbereich liegt. Darunter: wie lange der Wert heute im ruhigen Betrieb "
            "(Kompressor ≥ 15 min an, 10 min nach Abtauen) im Bereich lag – bewertet am gleitenden 5-Minuten-Mittel, normales Pendeln des Ventils zählt nicht –, "
            "wie oft er hinausging (ab 1 min) und wie lange höchstens. Der Temperaturhub hängt vom Vorlauf ab: gut, solange er höchstens 15 K über TOut − Außen liegt.",
    "rows": [
        {"key": "ueberhitzung", "wort_unter": "unter Soll", "wort_ueber": "über Soll", "name": "Überhitzung", "formel": "Ts (Sauggas) − TL (Verdampfung)", "a": E("sauggas"), "b": E("verdampfer_temp"), "unit": "K",
         "soll": {"entity": E("ueberhitzung_soll"), "lo": -1, "hi": 3, "r_lo": -2, "r_hi": 6}},
        {"key": "unterkuehlung", "name": "Unterkühlung", "formel": "TH (Kondensation) − Ty (Kältemittel flüssig)", "a": E("kondensator_temp"), "b": E("ty"), "unit": "K",
         "zone": [0, 2, 10, 13], "text": "2 … 10 K"},
        {"key": "heissgas", "name": "Heißgas-Überhitzung", "formel": "Td (Heißgas) − TH (Kondensation)", "a": E("heissgas"), "b": E("kondensator_temp"), "unit": "K",
         "zone": [4, 6, 35, 45], "text": "6 … 35 K"},
        {"key": "eev", "wort_unter": "am Anschlag", "wort_ueber": "fast ganz offen", "name": "Expansionsventil", "formel": "EEV-Schritte · Anschlag zu = P64", "a": E("eev"), "unit": "Schritte", "dec": 0,
         "zone": [-1e9, {"entity": E("p064"), "add": 3}, 420, 1e9], "skala": [0, 480], "text": "über P64, unter 420"},
        {"key": "temphub", "name": "Temperaturhub", "formel": "TH (Kondensation) − TL (Verdampfung)", "a": E("kondensator_temp"), "b": E("verdampfer_temp"), "unit": "K",
         "zone": [-1e9, -1e9, {"entity": E("vorlauf"), "minus": E("aussen"), "add": 15}, {"entity": E("vorlauf"), "minus": E("aussen"), "add": 20}],
         "skala": [10, 75], "text": "≤ (TOut − Außen) + 15 K"},
        {"key": "luft_verdampfung", "name": "Luft → Verdampfung", "formel": "Außen − TL (Verdampfung)", "a": E("aussen"), "b": E("verdampfer_temp"), "unit": "K",
         "zone": [1, 3, 10, 14], "text": "3 … 10 K"},
        {"key": "kondensation_vorlauf", "name": "Kondensation → Vorlauf", "formel": "TH (Kondensation) − TOut (Vorlauf)", "a": E("kondensator_temp"), "b": E("vorlauf"), "unit": "K",
         "zone": [-1, 0, 6, 10], "text": "0 … 6 K"},
        {"key": "vorlauf", "wort_unter": "unter Soll", "wort_ueber": "über Soll", "name": "Vorlauf zum Soll",
         "formel": "TOut − Soll (Heizkurve bzw. P02)", "a": E("vorlauf"), "b": E("vorlauf_soll_wirksam"), "unit": "K",
         "zone": [-8, -3, 1, 3], "text": "Soll − 3 … + 1 K"},
        {"key": "spreizung", "name": "Spreizung Heizwasser", "formel": "TOut (Vorlauf) − TIn (Rücklauf)", "a": E("vorlauf"), "b": E("ruecklauf"), "unit": "K",
         "zone": [1, 3, 7, 10], "text": "3 … 7 K"},
    ]}
FU = E("kaeltemittel_fuellung")
kk_hist = {"type": "history-graph", "title": "Kennwerte 24 h (nur bei laufendem Kompressor)", "hours_to_show": 24,
           "entities": [E("ueberhitzung"), E("unterkuehlung"), E("temphub")]}
kk_temps = {"type": "history-graph", "title": "TH / TL / Außen / Vorlauf 24 h", "hours_to_show": 24,
            "entities": [E("kondensator_temp"), E("verdampfer_temp"), E("aussen"), E("vorlauf")]}
kk_tiles = [tile("kondensator_temp","TH Kondensation","mdi:thermometer-high"), tile("verdampfer_temp","TL Verdampfung","mdi:thermometer-low"),
            tile("kompressor_laeuft","Kompressor"), tile("ueberhitzung","Überhitzung"), tile("unterkuehlung","Unterkühlung"),
            tile("heissgas_ueberhitzung","Heißgas-Überh."), tile("eev","EEV", "mdi:valve"), tile("temphub","Temperaturhub"),
            tile("kaeltemittel_fuellung","Füllmenge", "mdi:gauge")]
def _kl(k, name): return {"entity": E(k), "name": name}
KB = E("kk_richtbereich")
KK_TAGE = {"type": "markdown", "title": "Zeit im Richtbereich je Tag (ruhiger Betrieb)", "grid_options": FULL, "content":
    "{% set a = states['" + KB + "'].attributes if states['" + KB + "'] is defined else {} %}"
    "{% set ks = [('ueberhitzung','Überhitzung'),('unterkuehlung','Unterkühlung'),('heissgas','Heißgas'),('eev','EEV'),"
    "('temphub','Hub'),('luft_verdampfung','Luft→TL'),('kondensation_vorlauf','TH→TOut'),('spreizung','Spreizung'),('vorlauf','Vorlauf')] %}"
    "{% macro tabelle(tage) %}"
    "| Tag | {% for k, n in ks %}{{ n }} | {% endfor %}\n|:--|{% for k in ks %}--:|{% endfor %}\n"
    "{% for t in tage %}| {{ 'heute' if t.tag == 'heute' else t.tag[8:10] ~ '.' ~ t.tag[5:7] ~ '.' }} | "
    "{% for k, n in ks %}{% set w = t.werte.get(k) %}"
    "{% if w and w.im_prozent is not none %}{{ '🟢' if w.im_prozent >= 90 else ('🟡' if w.im_prozent >= 70 else '🔴') }} {{ w.im_prozent }} %{% else %}–{% endif %} | "
    "{% endfor %}\n{% endfor %}{% endmacro %}"
    "{% set verlauf = a.verlauf or [] %}"
    "{{ tabelle([{'tag': 'heute', 'werte': a.heute or {}}] + verlauf[:13]) }}"
    "{% if verlauf | length > 13 %}\n<details><summary><b>Ältere Tage ({{ verlauf | length - 13 }} weitere, bis 30 Tage zurück)</b></summary>\n\n"
    "{{ tabelle(verlauf[13:]) }}\n</details>\n{% endif %}"
    "\n🟢 ≥ 90 % · 🟡 ≥ 70 % · 🔴 darunter — Anteil der Zeit im Richtbereich der Ampel.\n\n"
    "<details><summary><b>So liest du die Tabelle</b></summary>\n\n"
    "Jede Zeile ist ein Tag, jede Spalte ein Kennwert der Ampel. Die Zahl sagt, wie viel Prozent der Zeit der Wert an diesem Tag im **Richtbereich** lag.\n\n"
    "**Gezählt** wird nur im ruhigen Betrieb: Kompressor seit mindestens 15 Minuten an, seit 10 Minuten nicht abgetaut, keine Ölrückführung. "
    "Bewertet wird das **gleitende 5-Minuten-Mittel** – das normale Pendeln des Ventils um sein Soll zählt so nicht als Abweichung.\n\n"
    "**Worauf achten:** Einzelne gelbe Tage sind normal (z. B. an sehr milden oder sehr kalten Tagen). Auffällig ist, wenn ein Kennwert **über mehrere Tage** gelb oder rot bleibt "
    "oder **langsam schlechter** wird – das passiert z. B. bei einem schleichenden Kältemittelverlust oder einem verschmutzten Filter.\n"
    "</details>\n"
    "<details><summary><b>Was die Spalten bedeuten</b></summary>\n\n"
    "| Spalte | Richtbereich | daneben heißt meist |\n|:--|:--|:--|\n"
    "| **Überhitzung** | Soll −1 … +3 K | darunter: Ventil zu weit offen / zu viel Kältemittel · darüber: zu wenig Kältemittel, oft auch bei sehr wenig Leistung |\n"
    "| **Unterkühlung** | 2 … 10 K | darüber: eher zu viel Kältemittel · darunter: eher zu wenig |\n"
    "| **Heißgas** (Td − TH) | 6 … 35 K | darunter: Gas kommt fast nass zum Verdichter · darüber: Verdichter läuft heiß |\n"
    "| **EEV** | über P64, unter 420 Schritten | am Anschlag zu bzw. fast ganz offen – das Ventil hat keinen Spielraum mehr |\n"
    "| **Hub** (TH − TL) | bis (TOut − Außen) + 15 K | darüber: Wärme kommt schlecht von der Luft ins Kältemittel oder vom Kältemittel ins Wasser |\n"
    "| **Luft → TL** | 3 … 10 K | darüber: Verdampfer vereist oder Lüfter fördert zu wenig |\n"
    "| **TH → TOut** | 0 … 6 K | darüber: zu wenig Durchfluss oder verschmutzter Plattenwärmetauscher |\n"
    "| **Spreizung** | 3 … 7 K | darüber: zu wenig Durchfluss (Filter, Ventile, Luft) |\n"
    "| **Vorlauf** (TOut − Soll) | Soll − 3 … + 1 K | darunter: die WP erreicht das Soll nicht (Heizkurve zu hoch für die Leistung, viel Abtauen) · "
    "darüber: sie schießt über und taktet eher. Soll = Heizkurve (OTC) bzw. P02; Warmwasser zählt nicht |\n\n"
    "Die Details (Minuten darunter/darüber, wie oft, längste Abweichung) stehen in den Attributen von „Überhitzung im Richtbereich heute“. "
    "Die Richtbereiche sind Erfahrungswerte für R290-Wärmepumpen, keine Herstellerangaben.\n"
    "</details>"}
kk_genau = [
    KK_TAGE,
    {"type": "history-graph", "title": "Überhitzung und Unterkühlung – genaue Aufzeichnung 48 h (jeder Messwert, nur bei laufendem Kompressor)",
     "hours_to_show": 48, "grid_options": FULL,
     "entities": [_kl("ueberhitzung", "Überhitzung Ist (Ts − TL)"), _kl("ueberhitzung_soll", "Überhitzung Soll (P92–P96)"),
                  _kl("unterkuehlung", "Unterkühlung (TH − Ty)"), _kl("heissgas_ueberhitzung", "Heißgas-Überhitzung (Td − TH)")]},
    {"type": "statistics-graph", "title": "Überhitzung – Tageswerte 30 Tage (min / Mittel / max)", "entities": [_kl("ueberhitzung", "Überhitzung (Ts − TL)")],
     "stat_types": ["min", "mean", "max"], "period": "day", "days_to_show": 30, "chart_type": "line", "grid_options": {"columns": 18}},
    {"type": "statistics-graph", "title": "Unterkühlung – Tageswerte 30 Tage (min / Mittel / max)", "entities": [_kl("unterkuehlung", "Unterkühlung (TH − Ty)")],
     "stat_types": ["min", "mean", "max"], "period": "day", "days_to_show": 30, "chart_type": "line", "grid_options": {"columns": 18}},
    {"type": "statistics-graph", "title": "Überhitzung und Unterkühlung 7 Tage (Stundenmittel)",
     "entities": [_kl("ueberhitzung", "Überhitzung"), _kl("unterkuehlung", "Unterkühlung"), _kl("heissgas_ueberhitzung", "Heißgas-Überhitzung")],
     "stat_types": ["mean"], "period": "hour", "days_to_show": 7, "chart_type": "line", "grid_options": FULL},
    {"type": "history-graph", "title": "Füllmengen-Vermutung 30 Tage", "hours_to_show": 720, "grid_options": FULL,
     "entities": [_kl("kaeltemittel_fuellung", "Füllmenge (Hinweis)")]},
]
def _details(txt):
    """Erklärtext in aufklappbare Abschnitte (je ###-Überschrift) teilen."""
    teile = txt.split("\n### ")
    kopf = teile[0].replace("## So hängt alles zusammen\n", "")
    out = "## Erklärung\n<details><summary>So hängt alles zusammen</summary>\n\n" + kopf + "\n</details>\n"
    for t in teile[1:]:
        titel, _, rest = t.partition("\n")
        out += f"<details><summary>{titel}</summary>\n\n{rest}\n</details>\n"
    return out
# Rohwerte übereinander (gleiche Zeitachse, je Einheit ein Diagramm): woher ein Sprung kommt (z. B. Pd → TH → mehrere Kennwerte)
# Alle Rohwerte in EINEM Diagramm (°C links, Pd/Ps/Hz/EEV in % rechts), darüber Abtauen, Anlauf und die Einordnung markiert
def _rh(k, name, farbe, achse="C", unit="°C", mx=None, dec=1):
    r = {"entity": E(k), "name": name, "farbe": farbe, "achse": achse, "unit": unit, "dec": dec}
    if mx: r["max"] = mx
    return r
kk_roh = {"type": "custom:avarma-kk-analyse", "title": "Kältekreis-Analyse – alle Werte übereinander", "grid_options": FULL,
          "kompressor": E("kompressor_laeuft"), "abtauen": E("stat_4"), "momente": E("kaeltemittel_verlauf"),
          "oel": E("oelrueck"), "betrieb": E("betrieb_text"), "nacht": E("nachtmodus_wirksam"), "e1": E("out_6"),
          "reihen": [_rh("kondensator_temp", "TH Kondensation", "#e5484d"), _rh("ty", "Ty flüssig", "#ff9e7a"),
                     _rh("heissgas", "Td Heißgas", "#f5a623"), _rh("vorlauf", "TOut Vorlauf", "#c06bd6"),
                     _rh("sauggas", "Ts Sauggas", "#3fa9f5"), _rh("verdampfer_temp", "TL Verdampfung", "#2f6fd6"),
                     _rh("hochdruck", "Pd Hochdruck", "#e5484d", "P", "MPa", 2.0, 2), _rh("niederdruck", "Ps Niederdruck", "#2f6fd6", "P", "MPa", 1.0, 2),
                     _rh("freq_ist", "Kompressor", "#9aa0a6", "P", "Hz", 100, 0), _rh("eev", "Ventil EEV", "#43a047", "P", "Schritte", 480, 0)]}
kk_hist["grid_options"] = {"columns": 18}; kk_temps["grid_options"] = {"columns": 18}  # Abschnitt über 3 Spalten = 36 Rasterspalten
v_kk = {"title": "Kältekreis", "path": "kaeltekreis", "icon": "mdi:snowflake-thermometer", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "column_span": 3, "cards": [full({"type": "markdown", "content": _details(KK_TXT)})]},
    {"type": "grid", "column_span": 3, "cards": [H2("Live-Werte")] + kk_tiles},  # 9 Kacheln à 4 von 36 Spalten = eine Reihe
    {"type": "grid", "column_span": 3, "cards": [{"type": "custom:avarma-reihe", "breiten": "5fr 6fr", "grid_options": FULL,
        "cards": [{"type": "custom:avarma-fuell-card", "entity": FU}, {k: v for k, v in KK_AMPEL.items() if k != "grid_options"}]}]},
    {"type": "grid", "column_span": 3, "cards": [{"type": "custom:avarma-fuell-verlauf", "entity": E("kaeltemittel_verlauf"), "grid_options": FULL,
        "kompressor": E("kompressor_laeuft"), "abtauen": E("stat_4"), "oel": E("oelrueck"), "hz": E("freq_ist")}]},
    {"type": "grid", "column_span": 3, "cards": [H2("Verlauf 24 h"), kk_hist, kk_temps, kk_roh]},
    {"type": "grid", "column_span": 3, "cards": [H2("Genaue Aufzeichnung Überhitzung / Unterkühlung")] + kk_genau}]}
diag = {"type": "entities", "title": "Rohwerte / noch nicht zugeordnet", "entities": [E(k) for k in
        ["status_roh","ausgaenge","eingaenge","modus_roh","ein_aus","modus_wahl","fehler0","fehler1","fehler2","fehler3","fehler_drv0","fehler_drv1","fehler_drv2","freqlimit","abtau_gesperrt","abtau_erzw","evi_ein","evi_aus","wasserdruck","komp_lauf","komp_steht","wp_energie","wp_leistung","wp_cop_live","wp_cop_eer","evi_diff","evi_eev","diff_hk","luefter2","t6","verdampfer_temp","kondensator_temp","soll_ww_calc","otc","pumpe_pwm","pumpe_c2","phasenstrom","sw_pcb","sw_hmi","uhr_datum","uhr_zeit"] + [f"hist{i}" for i in range(8)] + ["out_%d" % b for b in (0,1,3,4,5,6,7,8,9)] + ["stat_%d" % b for b in (3,4,8,9,10,11)]]}
schreib = {"type": "markdown", "title": "Schreibvorgänge in die Wärmepumpe", "content":
    "{% set sw = states['sensor.wp_schreibvorgange_heute'] %}{% if sw and sw.attributes.gesamt is defined %}{% set a = sw.attributes %}"
    "**Heute:** {{ sw.state }} · **gesamt:** {{ a.gesamt }} seit {{ a.seit }}\n\n"
    "{% macro liste(d) %}{% for k, v in (d or {}).items() %}{{ k }} {{ v }}{{ ' · ' if not loop.last }}{% else %}–{% endfor %}{% endmacro %}"
    "| Tag | Anzahl | Parameter | Herkunft |\n|:--|--:|:--|:--|\n"
    "| heute | {{ sw.state }} | {{ liste(a.je_parameter) }} | {{ liste(a.herkunft) }} |\n"
    "{% for d in a.verlauf or [] %}| {{ d.datum }} | {{ d.n }} | {{ liste(d.p) }} | {{ liste(d.wer) }} |\n{% endfor %}"
    "\n<small>Jeder Wert, den Home Assistant in die WP schreibt (Regelung, Übergangszeit, Änderungen auf den Parameterseiten, Uhr stellen). "
    "Die WP speichert Parameter dauerhaft, vermutlich in einem EEPROM/Flash mit typisch 100.000–1.000.000 Schreibzyklen je Speicherzelle. "
    "Bei 20 Schreibvorgängen am Tag sind das ~7.000 im Jahr – auch im ungünstigen Fall reicht das viele Jahre. Werte, die sich nicht ändern, werden nicht geschrieben.</small>"
    "{% else %}Noch keine Daten.{% endif %}"}
v_diag = {"title": "Diagnose", "path": "diagnose", "icon": "mdi:stethoscope", "type": "masonry", "cards": [schreib, diag]}

# ---------- Eigene Regelung (optional): Heizkurve P09 sanft verschieben ----------
RG = "sensor.wp_regelung_verschiebung"
# Seite zeigen, sobald Raumfühler liefern oder die Regelung eingeschaltet ist (fällt der Fühler kurz aus, bleibt alles sichtbar)
RG_ON = [{"condition": "or", "conditions": [
    {"condition": "state", "entity": "sensor.wp_raumtemperatur_mittel", "state_not": ["unavailable", "unknown"]},
    {"condition": "state", "entity": "switch.wp_eigene_regelung", "state": "on"}]}]
RG_OFF = [{"condition": "state", "entity": "sensor.wp_raumtemperatur_mittel", "state": ["unavailable", "unknown"]},
          {"condition": "state", "entity": "switch.wp_eigene_regelung", "state_not": "on"}]
rg_hint = {"type": "markdown", "title": "Eigene Regelung einrichten", "visibility": RG_OFF, "grid_options": FULL, "content":
    "Die eigene Regelung verschiebt die **Heizkurve der WP** (P09) sanft nach deiner **Raumtemperatur**. Dafür in "
    "**Einstellungen → Geräte & Dienste → Avarma → Konfigurieren** einen oder mehrere **Raumfühler** wählen, "
    "optional einen **eigenen Außenfühler** und eine **Wetter-Entität**. Danach hier einschalten. Details im README."}
rg_ctrl = {"type": "entities", "title": "Eigene Regelung", "visibility": RG_ON, "grid_options": FULL, "state_color": True,
           "entities": ["switch.wp_eigene_regelung", "number.wp_regelung_raum_soll", "number.wp_regelung_max_verschiebung", "sensor.wp_raumtemperatur_mittel",
                        "sensor.wp_aussentemperatur_regelung", "sensor.wp_aussentemperatur", "sensor.wp_prognose_minimum_24h",
                        "sensor.wp_p09_heizkurve_verschiebung", "sensor.wp_p08_heizkurve_max_vorlauf",
                        {"entity": "switch.wp_heizkurve_lernen_p08", "name": "Heizkurve lernen (P08, einmal am Tag)"},
                        {"entity": "switch.wp_nachtabsenkung_ausgleichen", "name": "Nachtabsenkung ausgleichen (Nachtmodus: +2 K)"},
                        {"entity": "binary_sensor.wp_nachtmodus_wirksam", "name": "Nachtmodus wirksam"}]}
def _fein_name(k):
    import importlib.util, pathlib
    spec = importlib.util.spec_from_file_location("rg", pathlib.Path(__file__).parent.parent / "custom_components/avarma/regelung.py")
    R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
    name, unit, mn, mx, _st, hk, fbh = R.FEIN[k]
    z = lambda v: f"{v:g}".replace(".", ",")
    return {"entity": f"number.wp_rg_{k}", "name": f"{name} (HK {z(hk)} / FBH {z(fbh)}, {z(mn)}–{z(mx)} {unit})"}
rg_fein = {"type": "entities", "title": "Feineinstellung (jedes Haus reagiert anders)", "visibility": RG_ON, "grid_options": FULL, "entities": [
    {"entity": "select.wp_regelung_profil", "name": "Gebäude / Heizsystem"},
    {"type": "section", "label": "Zu kalt"}, *[_fein_name(k) for k in ("kalt_ab", "kalt_faktor", "kalt_max", "kalt_abstand")],
    {"type": "section", "label": "Kleine Abweichung"}, *[_fein_name(k) for k in ("totband", "langsam_schritt", "langsam_abstand")],
    {"type": "section", "label": "Zu warm"}, *[_fein_name(k) for k in ("warm_dauer", "warm_faktor", "warm_max", "warm_abstand")],
    {"type": "section", "label": "Wetterprognose"}, *[_fein_name(k) for k in ("vorschau", "prog_gewicht")],
    {"type": "section", "label": "Wärmste Stunden"}, {"entity": "switch.wp_warmste_stunden_nutzen", "name": "Wärmste Stunden nutzen (Schalter)"},
    *[_fein_name(k) for k in ("tag_staerke", "tag_max")],
    {"type": "attribute", "entity": RG, "attribute": "wetter", "name": "Wetter-Entität (Optionen)"},
    {"type": "section", "label": "Profil wählen setzt alle Werte auf dessen Startwerte, eine Änderung von Hand schaltet auf „Benutzerdefiniert“"}]}
rg_info = {"type": "markdown", "title": "Was die Regelung gerade macht", "visibility": RG_ON, "grid_options": FULL, "content":
    J_FMT + "{% set a = states." + RG + ".attributes if states." + RG + " else {} %}"
    "**Status:** {{ a.status or '–' }}\n\n"
    "| Baustein | Verschiebung |\n|:--|--:|\n"
    "| Grundwert (P09 beim Einschalten{% if a.grundwert_start is not none %}, mitgewandert von {{ n(a.grundwert_start, 1) }} K{% endif %}) | {{ n(a.grundwert, 1) }} K |\n"
    "| Raum-Nachführung (Mittel 3 h {{ n(a.raum_3h, 1) }} °C, 1 h {{ n(a.raum_1h, 1) }} °C, Soll {{ n(a.raum_soll, 1) }} °C) | {{ '%+.1f' | format(a.raum or 0) | replace('.', ',') }} K |\n"
    "| Sonnenkorrektur (WP {{ n(a.aussen_wp, 1) }} °C, eigener Fühler {{ n(a.aussen_extern, 1) }} °C) | {{ '%+.1f' | format(a.sonne or 0) | replace('.', ',') }} K |\n"
    "| Prognose (jetzt {{ n(a.prognose_jetzt, 1) }} °C, nächste {{ n((a.fein or {}).vorschau, 0) }} h Ø {{ n(a.prognose_mittel, 1) }} °C) | {{ '%+.1f' | format(a.prognose or 0) | replace('.', ',') }} K |\n"
    "| Vorladen vor Frost (Prognose-Minimum {{ n(a.prognose_min, 1) }} °C) | {{ '%+.1f' | format(a.vorladen or 0) | replace('.', ',') }} K |\n"
    "{% if a.tag_on %}| Wärmste Stunden (Prognose jetzt {{ n(a.tag_jetzt, 1) }} °C, Mittel 24 h {{ n(a.tag_mittel, 1) }} °C) | {{ '%+.1f' | format(a.tag or 0) | replace('.', ',') }} K |\n{% endif %}"
    "{% if a.strom_on %}| Günstiger Strom (jetzt {{ a.strom_stufe }}) | {{ '%+.1f' | format(a.strom or 0) | replace('.', ',') }} K |\n{% endif %}"
    "| **Ziel P09** (jetzt in der WP: {{ n(a.p09, 1) }} K) | **{{ n(a.ziel, 1) }} K** |\n"
    "\n**Heizkurve P08:** {{ n(a.p08, 1) }} °C · Lernen {{ 'an' if a.kurve_lernen else 'aus' }} · {{ a.kurve_punkte or 0 }} Stunden gesammelt"
    "{% if a.kurve %} · letzte Auswertung {{ a.kurve.zeit }}: {{ a.kurve.text }}{% endif %}\n"
    "{% set sw = states['sensor.wp_schreibvorgange_heute'] %}{% if sw and sw.attributes.gesamt is defined %}"
    "\n**Schreibvorgänge in die WP:** heute {{ sw.state }}{% for k, v in (sw.attributes.je_parameter or {}).items() %}{{ ' (' if loop.first else ' · ' }}{{ k }} {{ v }}{{ ')' if loop.last }}{% endfor %}"
    " · gesamt {{ sw.attributes.gesamt }} seit {{ sw.attributes.seit }}\n{% endif %}"
    "\n<details><summary>So rechnet die Regelung</summary><small>Die eingebaute Heizkurve der WP bleibt aktiv, die Regelung verschiebt sie nur (höchstens ± {{ n(a.max, 1) }} K um den Grundwert, einstellbar 2–10 K). "
    "{% set f = a.fein or {} %}Raum (Profil unter „Feineinstellung“): mehr als {{ n(f.kalt_ab, 1) }} K zu kalt (Mittel 1 h) → alle {{ n(f.kalt_abstand, 0) }} min je K {{ n(f.kalt_faktor, 1) }} K hoch "
    "(höchstens {{ n(f.kalt_max, 1) }} K), sonst mehr als {{ n(f.totband, 1) }} K zu kalt (Mittel 3 h) → alle {{ n(f.langsam_abstand, 0) }} min +{{ n(f.langsam_schritt, 1) }} K; "
    "seit {{ n(f.warm_dauer, 0) }} min durchgehend mehr als {{ n(f.totband, 1) }} K zu warm → alle {{ n(f.warm_abstand, 0) }} min je K {{ n(f.warm_faktor, 1) }} K zurück (höchstens {{ n(f.warm_max, 1) }} K). "
    "Prognose: wird es in den nächsten {{ n(f.vorschau, 0) }} h laut Wetter ({{ a.wetter or 'keine Wetter-Entität' }}) kälter, hebt sie die Kurve vorab an, wird es wärmer, senkt sie "
    "(Gewichtung {{ n(f.prog_gewicht, 0) }} %, höchstens ± 3 K; 0 % = aus). "
    "Der Raum-Baustein lernt nur so weit, wie er unter der Grenze noch wirkt (kein Aufschaukeln); andere Raumfühler gewählt → beginnt neu bei 0 K. "
    "Sonne: gleicht aus, wenn der WP-Fühler in der Sonne wärmer misst als dein Fühler (Steigung der Heizkurve {{ n(a.steigung, 2) }} K/K). "
    "Vorladen: bei angesagtem Frost unter 3 °C tagsüber bis +2 K. Geschrieben wird erst ab 0,5 K Änderung und höchstens alle 30 min; "
    "<b>gegen Takten</b>: Sonnenkorrektur über 60 min gemittelt, je Schritt höchstens +2 K / −1 K, Absenken bei laufendem Kompressor erst, "
    "wenn der Vorlauf unter dem neuen Soll liegt (sonst stoppt die WP), und nach 3 Kompressorstarts in 2 h werden 2 h lang keine Änderungen gemacht; "
    "jede Änderung steht im Logbuch. Ausschalten stellt den Grundwert wieder her. Fällt Home Assistant aus, heizt die WP mit ihrer Kurve weiter.<br><br>"
    "<b>Heizkurve P08:</b> Ändert sich P08 (von Hand, am Display oder durch das Lernen), rechnet die Regelung aus, wie stark sich das Soll bei der jetzigen "
    "Außentemperatur ändert, und gleicht die Raum-Nachführung um genau so viel aus. So korrigieren Kurve und Regelung nicht doppelt. P08 ändert also vor allem, "
    "wie stark die Kurve bei <i>anderen</i> Außentemperaturen ansteigt; für wärmer/kühler insgesamt ist das Raum-Soll da. "
    "<b>Lernen</b> (Schalter): einmal am Tag ab 14 Uhr schaut die Regelung auf die letzten 3 Tage. Zieht sie umso mehr ab, je kälter es ist, ist die Kurve zu steil "
    "→ P08 runter; gibt sie umso mehr dazu, je kälter es ist → P08 rauf. Gestellt wird gedämpft (höchstens 1 °C am Tag, Bereich 40–55 °C) und nur, "
    "wenn mindestens 24 Stunden mit 3 K Temperaturspanne und ein klarer Zusammenhang da sind. Fällt HA aus, behält die WP die zuletzt gelernte Kurve.<br><br>"
    "<b>Wärmste Stunden</b> (Schalter unter „Feineinstellung“): Ist es laut Prognose jetzt wärmer als im Mittel der nächsten 24 h, hebt die Regelung die Kurve an, "
    "ist es kälter, senkt sie ab – die WP heizt so mehr, wenn die Luft warm ist (je K wärmer ~2–3 % besserer COP). Verschiebung = Stärke × (jetzt − Mittel) × Steigung, "
    "höchstens ± „höchstens“. Angehoben wird nur bis Raum = Soll + 0,5 K, abgesenkt nur bis Soll − 0,5 K. Solange er an ist, sind Totband und „deutlich zu kalt“ der "
    "Raum-Nachführung um 0,3 K weiter (sie soll die gewollte Schwankung nicht wegregeln), und Stunden mit mehr als ± 1 K zählen nicht für das Heizkurven-Lernen.</small></details>"}
rg_tag = {"type": "markdown", "title": "Wärmste Stunden – Auswertung je Tag", "visibility": RG_ON, "grid_options": FULL, "content":
    J_FMT + "{% set a = states." + RG + ".attributes if states." + RG + " else {} %}"
    "{% set h = a.tag_hist or [] %}{% if h %}"
    "| Tag | Wärmste Std. | Außen Ø | Außen je kWh | Vorteil | Starts | Laufzeit | Wärme | Strom | COP |\n|:--|:-:|--:|--:|--:|--:|--:|--:|--:|--:|\n"
    "{% for d in h %}| {{ d.datum }} | {{ 'an' if d.an else 'aus' }} | {{ n(d.aussen, 1) }} °C | {{ n(d.aussen_w, 1) }} °C | "
    "{{ '–' if d.aussen_w is none or d.aussen_w is undefined else ('%+.1f' | format(d.aussen_w - d.aussen) | replace('.', ',')) }} K | {{ n(d.starts) }} | {{ n(d.laufzeit, 1) }} h | "
    "{{ n(d.waerme, 1) }} kWh | {{ n(d.strom, 1) }} kWh | {{ n(d.cop, 2) }} |\n{% endfor %}"
    "\n<small>„Außen je kWh“ = mittlere Außentemperatur, gewichtet mit der in jeder Minute erzeugten Wärme. „Vorteil“ = so viel wärmer war es draußen, während die Wärme erzeugt wurde, als im Tagesmittel. Je größer, desto mehr Wärme kam aus den warmen Stunden (je K etwa 2–3 % besserer COP). „Starts“ laut Zähler der WP – steigen sie mit dem Schalter an, kostet das Absenken in den kalten Stunden zusätzliche Starts. "
    "Wird immer aufgezeichnet, auch wenn der Schalter aus ist – so gibt es Vergleichstage. Wärme und Strom laut Zähler der WP.</small>"
    "{% else %}Die erste Zeile erscheint nach Mitternacht (Auswertung je abgeschlossenem Tag).{% endif %}"}
# Verlauf inkl. der in den Optionen gewählten Raum- und Außenfühler (Liste kommt als Attribut, siehe avarma-history-card)
rg_hist = {"type": "custom:avarma-history-card", "title": "Verlauf 48 h", "hours_to_show": 48, "visibility": RG_ON, "grid_options": FULL,
           "source": "sensor.wp_raumtemperatur_mittel", "attributes": ["fuehler", "aussen_fuehler"],
           "entities": ["sensor.wp_raumtemperatur_mittel", "number.wp_regelung_raum_soll", "sensor.wp_p09_heizkurve_verschiebung",
                        "sensor.wp_aussentemperatur"]}
rg_wetter = {"type": "weather-forecast", "entity": "weather.avarma_wetter", "forecast_type": "hourly", "show_current": True,
             "show_forecast": True, "visibility": RG_ON, "grid_options": FULL}  # Platzhalter → Wetter-Entität aus den Optionen
rg_kurve = {"type": "custom:avarma-forecast-card", "entity": "weather.avarma_wetter", "title": "Temperaturprognose (nächste 24 h)", "hours": 24,
            "regelung": RG, "visibility": RG_ON, "grid_options": FULL}
rg_kein_wetter = {"type": "markdown", "title": "Wetterprognose einrichten", "avarma_ohne_wetter": True, "visibility": RG_ON,
                  "grid_options": FULL, "content":
    "Ohne Wetter-Entität fehlen der **Prognose-Baustein**, das **Vorladen vor Frost** und die Vorhersage hier auf der Seite. "
    "Die Regelung läuft trotzdem.\n\n"
    "1. Wetter mit Stundenprognose hinzufügen (ohne Konto, ohne API-Schlüssel): **Einstellungen → Geräte & Dienste → Integration hinzufügen → "
    "„Open-Meteo“** (für Österreich/Deutschland empfohlen, rechnet mit dem DWD-Modell ICON-D2). Met.no („Forecast Home“) richtet "
    "Home Assistant meist schon bei der Ersteinrichtung ein und geht auch.\n"
    "2. **Einstellungen → Geräte & Dienste → Avarma → Konfigurieren → „Wetter mit Stundenprognose“** wählen (ist vorgeschlagen) und speichern.\n\n"
    "<small>Bei Met.no die richtige Höhe unter **Einstellungen → System → Allgemein** eintragen – mit 0 m wird die Temperatur zu warm vorhergesagt.</small>"}
RF = E("raumfuehler_aus")
rg_rf = {"type": "markdown", "grid_options": FULL, "visibility": [{"condition": "state", "entity": RF, "state": "on"}], "content":
    "{% set aus = state_attr('" + RF + "', 'ausgefallen') or [] %}{% set ok = state_attr('" + RF + "', 'liefern') or [] %}"
    "<ha-alert alert-type=\"error\" title=\"Raumfühler zählt nicht mit\">"
    "{% for a in aus %}<b>{{ a.name }}</b> {{ a.grund }} ({{ 'letzte Meldung' if a.ungeeignet | default(false) else 'seit' }} {{ a.seit }})<br>{% endfor %}"
    "{% if ok | length == 0 %}Kein Raumfühler liefert mehr: Die Raum-Nachführung ist eingefroren, P09 bleibt beim Gelernten. "
    "Sonne, Prognose und Vorladen arbeiten weiter.{% else %}Gerechnet wird mit den übrigen Raumfühlern.{% endif %}"
    "{% if aus | rejectattr('ungeeignet', 'defined') | list %} Batterie, Funkverbindung oder die Integration des Fühlers prüfen.{% endif %}</ha-alert>"}
# Live-Werte der gewählten Raumfühler; now() lässt die Karte jede Minute neu rechnen
RM = "sensor.wp_raumtemperatur_mittel"
rg_rfwerte = {"type": "markdown", "title": "Raumfühler live", "grid_options": FULL, "content":
    "{% set n = now() %}{% set l = state_attr('" + RM + "', 'fuehler') or [] %}{% set ok = state_attr('" + RF + "', 'liefern') or [] %}"
    "{% if l %}| Fühler | Temperatur | Letzte Meldung | Status |\n|:--|--:|:--|:--|\n"
    "{% for e in l %}{% set s = states[e] %}| {{ state_attr(e, 'friendly_name') or e }} | "
    "{% if is_number(states(e)) %}**{{ states(e) | float | round(1) | string | replace('.', ',') }} °C**{% else %}–{% endif %} | "
    "{% if s %}{% set t = as_local(s.last_reported) %}{{ t.strftime('%H:%M' if t.date() == n.date() else '%d.%m. %H:%M') }}{% else %}–{% endif %} | "
    "{{ '🟢 zählt mit' if e in ok else '🔴 zählt nicht mit' }} |\n{% endfor %}"
    "{% set m = states('" + RM + "') %}\n**Mittelwert: {{ (m | float | round(1) | string | replace('.', ',') ~ ' °C') if is_number(m) else '–' }}**"
    "{% else %}Keine Raumfühler gewählt (Einstellungen → Geräte & Dienste → Avarma → Konfigurieren).{% endif %}"}
v_regel = {"title": "Regelung", "path": "regelung", "icon": "mdi:tune-variant", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "column_span": 2, "cards": [rg_rf, rg_rfwerte, rg_info, rg_hist, rg_kein_wetter, rg_wetter, rg_kurve, rg_tag]},
    {"type": "grid", "cards": [rg_hint, rg_ctrl, rg_fein]}]}

# ---------- Übergangszeit (optional, Technikerzugang): P60/P45/P114 bei milder Außentemperatur ----------
UZ = "sensor.wp_ubergangszeit_status"
UZ_HW = "switch.wp_uz_hinweis_bestatigt"
uz_warn = {"type": "markdown", "grid_options": FULL, "visibility": [{"condition": "state", "entity": UZ_HW, "state_not": "on"}], "content":
    "<ha-alert alert-type=\"error\" title=\"Achtung – auf eigene Gefahr!\">Diese Regelung schreibt mit dem <b>Technikerzugang</b> "
    "selbstständig Techniker-Parameter in die Wärmepumpe (P60 Lüfter max. Drehzahl, P45 Kompressor max. Frequenz, "
    "P114 Frequenzreduktion bei VL-Soll). Falsche Werte können zu Störungen, Vereisung, zu wenig Leistung oder Schäden führen. "
    "Benutzung auf eigene Gefahr – im Zweifel Hersteller oder Fachbetrieb fragen.</ha-alert>\n\n"
    "**Außenfühler:** wählbar. Der WP-Fühler misst bei Sonne oft deutlich zu warm (bis +19 K gemessen) – „Kleinerer Wert von beiden“ ist am vorsichtigsten.\n\n"
    "**Wozu:** In der Übergangszeit (mild draußen) braucht das Haus wenig Wärme. Die WP läuft dann mit voller Leistung an, "
    "erreicht das Soll schnell und schaltet ab – sie **taktet**. Mit weniger Lüfter, niedrigerer Höchstfrequenz und mehr "
    "Frequenzreduktion moduliert sie weiter herunter und läuft länger durch.\n\n"
    "**Voraussetzung:** Hinweis unten bestätigen und Techniker-Code in **Einstellungen → Geräte & Dienste → Avarma → Konfigurieren** hinterlegt – "
    "sonst lässt sich die Übergangszeit nicht einschalten. Ausschalten geht immer und "
    "stellt sofort die Normalwerte wieder her."}
uz_ok = {"type": "button", "name": "Ich habe den Hinweis gelesen und bestätige: Benutzung auf eigene Gefahr", "icon": "mdi:check-bold",
         "show_state": False, "grid_options": FULL, "visibility": [{"condition": "state", "entity": UZ_HW, "state_not": "on"}],
         "tap_action": {"action": "perform-action", "perform_action": "switch.turn_on", "target": {"entity_id": UZ_HW}}}
uz_wieder = {"type": "heading", "heading": "Warnhinweis bestätigt – wieder anzeigen", "heading_style": "subtitle", "icon": "mdi:alert-outline",
             "grid_options": FULL, "visibility": [{"condition": "state", "entity": UZ_HW, "state": "on"}],
             "tap_action": {"action": "perform-action", "perform_action": "switch.turn_off", "target": {"entity_id": UZ_HW},
                            "confirmation": {"text": "Warnhinweis wieder einblenden?"}}}
uz_ctrl = {"type": "entities", "title": "Übergangszeit", "grid_options": FULL, "state_color": True, "entities": [
    {"entity": "switch.wp_ubergangszeit", "name": "Übergangszeit-Regelung"},
    {"entity": UZ, "name": "Status"},
    {"entity": "sensor.wp_aussentemperatur", "name": "Außentemperatur WP"},
    {"entity": "sensor.wp_kompressor_starts_heute", "name": "Kompressor-Starts heute"}]}
uz_temp = {"type": "entities", "title": "Wann gilt die Übergangszeit?", "grid_options": FULL, "entities": [
    {"entity": "select.wp_uz_aussenfuehler", "name": "Außenfühler"},
    {"entity": "number.wp_uz_ab", "name": "Ab Außentemperatur (Grundwert 13 °C, 5–20 °C)"},
    {"entity": "number.wp_uz_hyst", "name": "Hysterese (Grundwert 2 K, 0,5–4 K)"}]}
uz_werte = {"type": "entities", "title": "Werte in der Übergangszeit", "grid_options": FULL, "entities": [
    {"entity": "number.wp_uz_p60", "name": "P60 Lüfter max. (Grundwert 400, 400–1500 U/min)"},
    {"entity": "number.wp_uz_p45", "name": "P45 Kompressor max. (Grundwert 50 Hz, höchstens Werkswert)"},
    {"entity": "number.wp_uz_p114", "name": "P114 Frequenzreduktion (Grundwert 15, 0–60 %)"}]}
uz_normal = {"type": "entities", "title": "Normalwerte (darunter / wenn aus)", "grid_options": FULL, "entities": [
    {"entity": "number.wp_uz_normal_p60", "name": "P60 Lüfter max. (400–1500 U/min)"},
    {"entity": "number.wp_uz_normal_p45", "name": "P45 Kompressor max."},
    {"entity": "number.wp_uz_normal_p114", "name": "P114 Frequenzreduktion (0–60 %)"}]}
uz_stufen = {"type": "entities", "title": "Kompressor-Stufen (P45 nach Außentemperatur)", "grid_options": FULL, "state_color": True, "entities": [
    {"entity": "switch.wp_uz_kompressor_stufen", "name": "Kompressor-Stufen nutzen"},
    {"type": "section", "label": "Stufe 1 (Grundwert ab 5 °C, 52 Hz)"},
    {"entity": "number.wp_uz_s1_ab", "name": "ab Außentemperatur"}, {"entity": "number.wp_uz_s1_hz", "name": "P45 Kompressor max."},
    {"type": "section", "label": "Stufe 2 (Grundwert ab 0 °C, 56 Hz)"},
    {"entity": "number.wp_uz_s2_ab", "name": "ab Außentemperatur"}, {"entity": "number.wp_uz_s2_hz", "name": "P45 Kompressor max."},
    {"type": "section", "label": "Stufe 3 (Grundwert ab −5 °C, 60 Hz)"},
    {"entity": "number.wp_uz_s3_ab", "name": "ab Außentemperatur"}, {"entity": "number.wp_uz_s3_hz", "name": "P45 Kompressor max."},
    {"type": "section", "label": "Stufe 4 (Grundwert ab −10 °C, 72 Hz)"},
    {"entity": "number.wp_uz_s4_ab", "name": "ab Außentemperatur"}, {"entity": "number.wp_uz_s4_hz", "name": "P45 Kompressor max."},
    {"type": "section", "label": "Darunter (höchstens Werkswert P45 des Modells, 9 kW: 85 Hz)"},
    {"entity": "number.wp_uz_kalt_hz", "name": "P45 Kompressor max."},
    {"type": "attribute", "entity": "sensor.wp_ubergangszeit_status", "attribute": "stufe_name", "name": "Jetzt"}]}
uz_info = {"type": "markdown", "title": "Was die Übergangszeit gerade macht", "grid_options": FULL, "content":
    J_FMT + "{% set a = states." + UZ + ".attributes if states." + UZ + " else {} %}"
    "{% set i = a.ist or {} %}{% set u = a.uebergang or {} %}{% set o = a.normal or {} %}"
    "**Status:** {{ states('" + UZ + "') }}\n\n"
    "**Außentemperatur** (Mittel 30 min, {{ a.aussen_quelle or '–' }}): **{{ n(a.aussen_mittel, 1) }} °C** "
    "<small>(jetzt: eigener Fühler {{ n(a.aussen_eigen, 1) }} °C, WP-Fühler {{ n(a.aussen_wp, 1) }} °C)</small> · "
    "Übergangszeit ab **{{ n(a.ab, 1) }} °C**, zurück zu den Normalwerten unter **{{ n(a.zurueck_unter, 1) }} °C**\n\n"
    + breit(["Parameter", "Jetzt", "Übergang", "Normal"], "".join(zeile([f"{name}"] + ["{{ n(%s.%s) }}" % (q, p) for q in ("i", "u", "o")]) for p, name in (
        ("p60", "P60 Lüfter maximal (U/min)"), ("p45", "P45 Kompressor maximal (Hz)"), ("p114", "P114 Frequenzreduktion (%)")))) +
    "{% if a.stufen_on %}\n**Kompressor-Stufen** (P45 unter der Übergangszeit): jetzt **{{ a.stufe_name }}** · "
    "{% for x in a.stufen or [] %}Stufe {{ x.nr }} ab {{ n(x.ab, 1) }} °C → {{ n(x.hz) }} Hz{{ ' · ' if not loop.last }}{% endfor %} · darunter {{ n(a.kalt_hz) }} Hz\n{% endif %}"
    "\n<details><summary>So arbeitet die Übergangszeit</summary><small>Ab der eingestellten Außentemperatur (Mittel 30 min) werden die Werte der Übergangszeit geschrieben, unter "
    "„ab − Hysterese“ wieder die Normalwerte. Umgeschaltet wird höchstens einmal pro Stunde (kein Hin und Her). "
    "Jeder Wert wird nach dem Schreiben zurückgelesen; nimmt die WP ihn nicht an, steht das im Verlauf und es wird erst nach 1 h erneut versucht. "
    "Normalwerte: solange die Übergangszeit nicht gilt, wird übernommen, was in der WP steht (z. B. am Display geändert). "
    "Während der Übergangszeit setzt die Regelung ihre Werte – Änderungen bitte hier machen.<br><br>"
    "<b>Kompressor-Stufen:</b> Unterhalb der Übergangszeit stellen sie P45 (Höchstfrequenz) nach Außentemperatur: Es gilt die wärmste Stufe, deren Grenze erreicht ist, "
    "unter der kältesten der Wert „Darunter“ (höchstens der Werkswert P45 des gewählten Modells, bei 9 kW 85 Hz – volle Leistung bei Frost). Der Normalwert gilt nur, wenn die Stufen aus sind. "
    "In eine kältere Stufe (mehr Leistung) geht es sofort, sobald es 1 K unter der Grenze ist; in eine wärmere höchstens einmal pro Stunde. "
    "Zweck: mild kleinere Frequenzspitzen nach dem Abtauen, besserer COP, leiser; bei Frost die volle Leistung. "
    "Wird es im Raum zu kalt, die Hz der Stufe erhöhen oder die Grenze senken.</small></details>"}
uz_verlauf = {"type": "custom:avarma-list-card", "title": "Verlauf der Änderungen", "entity": UZ, "attribute": "verlauf",
              "rows": 10, "fill_row": True, "empty": "Noch keine Änderungen.", "grid_options": FULL}
uz_log = {"type": "logbook", "title": "Logbuch (30 Tage)", "hours_to_show": 720, "grid_options": {"columns": "full", "rows": 6}, "target": {"entity_id": [UZ, "switch.wp_ubergangszeit"]}}
def uz_graph(title, ents):
    return {"type": "history-graph", "title": title, "hours_to_show": 168, "grid_options": FULL, "entities": ents}
uz_graphen = [  # je zwei nebeneinander (gleiche Höhe), auf dem Handy untereinander
    (uz_graph("Außentemperatur (7 Tage)", [{"entity": "sensor.wp_aussentemperatur", "name": "WP-Fühler"},
                                           {"entity": "sensor.wp_aussentemperatur_regelung", "name": "Regelung"}]),
     uz_graph("Kompressor-Starts heute (7 Tage)", [{"entity": "sensor.wp_kompressor_starts_heute", "name": "Starts"}])),
    (uz_graph("Lüfter: P60 max. und Drehzahl", [{"entity": "sensor.wp_lufter_hochstdrehzahl", "name": "P60 max."},
                                                {"entity": "sensor.wp_lufter_drehzahl", "name": "Drehzahl"}]),
     uz_graph("Kompressor: P45 max. und Frequenz", [{"entity": "sensor.wp_p45_kompressor_max_frequenz", "name": "P45 max."},
                                                    {"entity": "sensor.wp_kompressor_frequenz", "name": "Frequenz"}])),
    (uz_graph("P114 Frequenzreduktion", [{"entity": "sensor.wp_p114_frequenzreduktion_bei_vl_soll", "name": "P114"}]),
     uz_graph("Vorlauf und Heizkurven-Soll", [{"entity": "sensor.wp_vorlauf_tout", "name": "Vorlauf"},
                                              {"entity": "sensor.wp_heizkurven_soll_otc", "name": "Soll (Heizkurve)"}])),
]
# Drei Graphen füllen die Mitte neben den langen Einstellungen rechts (feste Höhe: 4 Rasterzeilen), drei stehen darunter
uz_mitte = [{**g, "grid_options": {"columns": "full", "rows": 4}} for g in (uz_graphen[0][0], uz_graphen[1][1], uz_graphen[0][1])]
# Drei Spalten: Schalter | wann | Werte; Verlauf (so hoch wie die Reihe) | was gerade passiert | Normalwerte;
# Graphen je drei nebeneinander; Logbuch unten über die ganze Breite. Auf dem Handy alles untereinander.
def sec(*cards): return {"type": "grid", "cards": list(cards)}
v_uz = {"title": "Übergangszeit", "path": "uebergang", "icon": "mdi:weather-partly-cloudy", "type": "sections", "max_columns": 3,
        "dense_section_placement": False, "sections": [
    {"type": "grid", "column_span": 3, "cards": [uz_warn, uz_ok, uz_wieder]},
    sec(uz_ctrl), sec(uz_temp), sec(uz_werte),
    sec(uz_verlauf), sec(uz_info, *uz_mitte), sec(uz_normal, uz_stufen),
    *[sec(g) for g in (uz_graphen[2][1], uz_graphen[1][0], uz_graphen[2][0])],
    {"type": "grid", "column_span": 3, "cards": [uz_log]}]}

# ---------- Hauptseite ganz unten: Wärmeleistung und Temperaturen 7 Tage (privat, statt der früheren Seite „Leistung“) ----------
AUS_EIGEN = "sensor.wp_aussentemperatur_regelung"  # eigener Außenfühler aus den Optionen
def L(k, name): return {"entity": k if "." in k else E(k), "name": name}
def le_stat(title, ents):
    return {"type": "statistics-graph", "title": title, "entities": ents, "stat_types": ["mean"], "period": "hour",
            "days_to_show": 7, "chart_type": "line", "grid_options": FULL}
v_status["sections"].append({"type": "grid", "column_span": 3, "cards": [
    le_stat("Wärmeleistung 7 Tage (Stundenmittel)", [L("waermeleistung", "Wärmeleistung"), L("leistung_el", "Leistung elektrisch")]),
    le_stat("Außen und TOut 7 Tage (Stundenmittel)", [L(AUS_EIGEN, "Außen (eigener Fühler)"), L("vorlauf", "TOut (Vorlauf)"), L("otc", "OTC (Soll)")])]})

_p63 = next(p for p in P if p[0] == 63)
v_zeit = {"title": "Zeitprogramm", "path": "zeitprogramm", "icon": "mdi:calendar-clock", "type": "sections", "max_columns": 3, "sections": [
    # links 2/3 Schaltzeiten, rechts 1/3 Bedienung: Warmwasserfunktion P63 (schaltet Warmwasser-Aktionen und den Reiter „Warmwasser“ frei)
    {"type": "grid", "column_span": 2, "cards": [{"type": "custom:avarma-zeitprogramm", "entity": E("zeitprogramm"), "grid_options": FULL}]},
    {"type": "grid", "cards": [full(freigabe),
        full({"type": "custom:avarma-param-card", "title": "Warmwasser", "werk_title": "Werk (9 kW)",
              "entities": [{"entity": U["avarma_set_p063"], "name": "P63 · Warmwasserfunktion", "werk": _werk(_p63)}]}),
        full({"type": "markdown", "content": "**P63 Warmwasserfunktion** – 0 = kein Warmwasserspeicher, 1 = Warmwasserbereitung aktiv. "
              "Nur auf 1 stellen, wenn ein Speicher mit Fühler und 3-Wege-Ventil angeschlossen ist. Mit 1 sind im Zeitprogramm die "
              "Warmwasser-Aktionen wählbar, und der Reiter **Warmwasser** erscheint (nach spätestens einer Minute neu laden)."})]}]}
_ww_p = [4, 7, 23, 10, 11, 12, 13, 14]
_ww_rows = [next(p for p in P if p[0] == n) for n in _ww_p]
_ww_ents = [{"entity": U["avarma_set_p%03d" % p[0]], "name": f"P{p[0]:02d} · {p[7]}", "werk": _werk(p)} for p in _ww_rows if ("avarma_set_p%03d" % p[0]) in U]
v_ww = {"title": "Warmwasser", "path": "warmwasser", "icon": "mdi:water-boiler", "type": "sections", "max_columns": 3, "avarma_wenn": "ww", "sections": [
    # links 2/3: Schema und Verlauf, rechts 1/3: Bedienung (Freigabe, Einstellungen, Erklärungen)
    {"type": "grid", "column_span": 2, "cards": [{"type": "custom:avarma-warmwasser", "entity": E("warmwasser"), "grid_options": FULL},
        full({"type": "custom:avarma-ww-verlauf", "titel": "Speicher – Verlauf", "speicher": E("tdhw"), "soll": E("ww_soll"), "ventil": E("out_8"),
              "legionellen": E("stat_8"), "ladezeit": E("ww_ladezeit_heute"), "ladungen": E("ww_ladungen_heute")})]},
    {"type": "grid", "cards": [full(freigabe),
        full({"type": "custom:avarma-param-card", "title": "Warmwasser-Einstellungen", "werk_title": "Werk (9 kW)", "entities": _ww_ents}),
        full({"type": "markdown", "content": "\n".join(f"**P{p[0]:02d} {p[7]}** – {p[8]}" for p in _ww_rows if p[8])})]}]}

# ---------- Günstiger Strom (optional): feste Zeiten, Preissensor oder PV-Überschuss ----------
GS = "sensor.wp_gs_status"
def gs_s(k, name): return {"entity": f"switch.wp_gs_{k}", "name": name}
def gs_n(k, name): return {"entity": f"number.wp_gs_{k}", "name": name}
def gs_t(k, name): return {"entity": f"time.wp_gs_{k}", "name": name}
def gs_karte(titel, ents, wenn=None):
    c = {"type": "entities", "title": titel, "show_header_toggle": False, "state_color": True, "grid_options": FULL, "entities": ents}
    if wenn: c["visibility"] = [{"condition": "state", "entity": f"switch.wp_gs_{wenn}", "state": "on"}]
    return c
gs_info = {"type": "markdown", "title": "Was „Günstiger Strom“ gerade macht", "grid_options": FULL, "content":
    J_FMT + "{% set a = states." + GS + ".attributes if states." + GS + " else {} %}{% set st = states('" + GS + "') %}"
    "## {{ {'PV-Überschuss': '☀️ Ich heize mit deinem PV-Überschuss', 'Akku': '🔋 Ich heize mit deinem Akku-Strom', "
    "'günstiger Netzstrom': '🟢 Ich heize mit günstigem Netzstrom', 'sparen': '🔴 Kein günstiger Strom, ich heize sparsam', 'normal': '⚪ Ich heize ganz normal'}.get(st, '⏸️ ausgeschaltet') }}\n"
    "{% if st != 'aus' %}{{ a.grund }}{% if a.seit %} · seit {{ a.seit }}{% endif %}\n{% endif %}\n"
    "{% for h in a.hinweise or [] %}<ha-alert alert-type=\"warning\">{{ h }}</ha-alert>\n{% endfor %}\n"
    "| | jetzt |\n|:--|--:|\n"
    "| Raum (Mittel 1 h) / Soll | {{ n(a.raum, 1) }} / {{ n(a.raum_soll, 1) }} °C |\n"
    "| Raum darf gehen bis | {{ n((a.raum_soll or 0) + a.plus, 1) if a.plus | default(0) else n(a.untergrenze, 1) if st == 'sparen' else n(a.raum_soll, 1) }} °C |\n"
    "| Verschiebung der Heizkurve | {{ '%+.1f' | format(a.verschiebung | default(0, true)) | replace('.', ',') }} K |\n"
    "| P09 in der WP / Ziel der Regelung | {{ n(a.p09, 1) }} / {{ n(a.ziel_p09, 1) }} K |\n"
    "| Nachtmodus | {{ 'ausgesetzt, kommt danach wieder' if a.nacht_ausgesetzt | default(false) else 'nicht verändert' }} |\n"
    "| Warmwasser-Soll | {{ n(a.ww_soll, 0) }} °C{% if a.ww_basis is not none and a.ww_basis is defined %} (danach wieder {{ n(a.ww_basis, 0) }} °C){% endif %} |\n"
    "{% if a.ueberschuss_w is not none and a.ueberschuss_w is defined %}| PV-Überschuss (ohne WP gerechnet) | {{ n(a.ueberschuss_w, 0) }} W |\n{% endif %}"
    "{% if a.soc is not none and a.soc is defined %}| Akku | {{ n(a.soc, 0) }} % |\n{% endif %}"
    "{% if a.prognose_morgen is not none and a.prognose_morgen is defined %}| PV-Prognose heute noch / morgen | {{ n(a.prognose_rest, 1) }} / {{ n(a.prognose_morgen, 1) }} kWh |\n{% endif %}"
    "{% if a.preis is not none and a.preis is defined %}| Strompreis | {{ n(a.preis, 3) }} |\n{% endif %}"
    "{% if a.sg_an | default(false) %}| SG-Ready | eingeschaltet (P201), hat Vorrang |\n{% endif %}"}
gs_erkl = {"type": "markdown", "title": "So funktioniert es", "grid_options": FULL, "content":
    "<ha-alert alert-type=\"info\">Neue Funktion in der Testphase. Bitte die ersten Tage Raumtemperatur und Kompressorstarts im Blick behalten.</ha-alert>\n\n"
    "**Die vier Stufen**, es gilt die erste, die zutrifft:\n"
    "1. ☀️ **PV-Überschuss:** Es bleibt Sonnenstrom übrig (gerechnet, als liefe die WP nicht).\n"
    "2. 🔋 **Akku:** Der Ladestand ist hoch genug und laut Prognose kommt bald genug Sonne, um ihn wieder zu füllen. Bezieht das Haus trotzdem Netzstrom, "
    "pausiert die Stufe 2 h.\n"
    "3. 🟢 **Günstiger Netzstrom:** feste Zeiten oder Preissensor. Kommt bald Sonne, wird weniger oder gar nicht überheizt, damit Platz für den eigenen Strom bleibt.\n"
    "4. 🔴 **Nichts davon:** Der Raum darf etwas abkühlen, aber nie unter die Untergrenze. Ist sie erreicht, wird normal geheizt, egal was der Strom kostet.\n\n"
    "Treffen mehrere Quellen gleichzeitig zu, gilt der größte Wert für „Raum wärmer“. Ohne nötige Messwerte wird normal geheizt.\n\n"
    "**Heizung:** Die Heizkurve wird um „Raum wärmer“ bzw. „Raum kühler“ × „Vorlauf je K Raum“ verschoben. "
    "Geschrieben wird höchstens alle 30 min und nur in kleinen Schritten. Beim Absenken wartet die Regelung bis zu 60 min, bis der Vorlauf "
    "unter dem neuen Soll liegt, damit der Kompressor möglichst weiterläuft. Innerhalb der erlaubten Schwankung lernt die Raum-Nachführung nicht dagegen.\n\n"
    "**Sonniger Tag ab:** So viel kWh muss die Prognose melden, damit Akku und Überschuss zu erwarten sind. Faustregel: Tagesverbrauch des Hauses plus das, was in den Akku passt. "
    "Vormittags zählt der Rest von heute, später der nächste Tag.\n\n"
    "**Nachtmodus aussetzen:** Der Nachtmodus der WP (P17) drosselt den Kompressor. Mit dem Schalter wird er in den Stufen 1 bis 3 ausgeschaltet "
    "und danach wieder eingeschaltet. Die WP ist in dieser Zeit lauter.\n\n"
    "**Warmwasser:** Das Soll (P04) wird angehoben und danach auf den alten Wert zurückgestellt, höchstens bis P35 (darüber würde nur der Heizstab heizen). "
    "Änderst du es inzwischen von Hand, bleibt dein Wert.\n\n"
    "<small>Fällt Home Assistant in der günstigen Zeit aus, bleiben Nachtmodus aus und Warmwasser-Soll oben, bis es wieder läuft. "
    "Vor dem Entfernen der Integration die Funktion ausschalten, dann wird alles zurückgestellt.</small>"}
gs_tage = {"type": "markdown", "title": "Stromverbrauch der WP je Stufe", "grid_options": FULL, "content":
    J_FMT + "{% set t = state_attr('" + GS + "', 'tage') or [] %}{% if t %}"
    + breit(["Tag", "PV", "Akku", "Netz", "Normal", "Sparen", "Günstig"], "{% for d in t %}" + zeile(
        ["{{ d.tag }}"] + ["{{ n(d.%s, 1) }}" % k for k in ("pv", "akku", "netz", "normal", "teuer")] + ["{{ n(d.anteil, 0) }} %"]) + "{% endfor %}") +
    "<small>Strom der WP in kWh, während die Stufe galt. „Netz“ = günstiger Netzstrom, „Günstig“ = Anteil von PV, Akku und günstigem Netzstrom. "
    "Woher der Strom wirklich kam, steht auf der Seite „PV“.</small>"
    "{% else %}Wird gezählt, sobald die Funktion eingeschaltet ist.{% endif %}"}
gs_verl = {"type": "custom:avarma-list-card", "title": "Verlauf", "entity": GS, "attribute": "verlauf", "rows": 8,
           "empty": "Noch keine Änderungen.", "grid_options": FULL}
v_gs = {"title": "Günstiger Strom", "path": "guenstig", "icon": "mdi:cash-clock", "type": "sections", "max_columns": 3, "sections": [
    {"type": "grid", "column_span": 2, "cards": [gs_info, gs_tage, gs_verl, gs_erkl]},
    {"type": "grid", "cards": [
        gs_karte("Günstiger Strom", [gs_s("on", "Günstiger Strom nutzen"),
            {"type": "section", "label": "Was soll passieren?"},
            gs_s("heizen", "Heizung verschieben"), gs_s("ww", "Warmwasser-Soll anheben"), gs_s("nacht_aus", "Nachtmodus aussetzen")]),
        gs_karte("1 · ☀️ PV-Überschuss", [gs_s("pv", "PV-Überschuss nutzen"), gs_n("raum_pv", "Raum wärmer um"), gs_n("pv_w", "Ab Überschuss"),
            gs_n("pv_min", "Mittelwert über"), gs_s("akku", "Akku-Ladung zählt als Überschuss")]),
        gs_karte("2 · 🔋 Akku", [gs_s("akku_an", "Akku-Strom nutzen"), gs_n("raum_akku", "Raum wärmer um"), gs_n("akku_soc", "Ab Ladestand"),
            gs_s("akku_ww", "Auch Warmwasser anheben")]),
        gs_karte("3 · 🟢 Günstiger Netzstrom", [gs_s("zeit", "Feste Zeiten (z. B. Nachttarif)"), gs_s("preis", "Preissensor (Tibber, aWATTar …)"),
            gs_n("raum_plus", "Raum wärmer um"), gs_n("raum_sonne", "… wenn bald Sonne kommt")]),
        gs_karte("Feste Zeiten", [gs_t("von1", "Günstig von"), gs_t("bis1", "bis"), gs_t("von2", "Zweites Fenster von"), gs_t("bis2", "bis (gleich = aus)")], "zeit"),
        gs_karte("Preissensor", [gs_n("preis_guenstig", "Günstig bis"), gs_n("preis_teuer", "Teuer ab"),
            {"type": "section", "label": "Gleiche Einheit wie der Sensor (€ oder ct). Sensor wählen: Avarma → Konfigurieren"}], "preis"),
        gs_karte("4 · 🔴 Nichts davon: sparsam heizen", [gs_s("sparen", "Raum abkühlen lassen"), gs_n("raum_minus", "Höchstens kühler um"), gs_n("raum_min", "Aber nie kühler als")]),
        gs_karte("PV-Prognose", [gs_s("prognose", "Prognose beachten"), gs_n("sonne_kwh", "Sonniger Tag ab")]),
        gs_karte("Heizung", [gs_n("kurve_k", "Vorlauf je K Raum"), gs_n("rampe_hoch", "Anheben höchstens je 30 min"), gs_n("rampe_runter", "Absenken höchstens je 30 min")], "heizen"),
        gs_karte("Warmwasser", [gs_n("ww_soll", "Warmwasser-Soll bei günstigem Strom")], "ww"),
        gs_karte("Umschalten", [gs_n("dauer", "Mindestdauer je Stufe (PV, Akku, Preis)")])]}]}
cfg = {"views": [v_status, v_takte, v_regel, v_uz, v_gs, v_pv, v_spar, v_zeit, v_ww, v_kk, v_param, v_user, v_tech, v_diag, v_fehler]}
if C:
    ts = time.strftime("%Y%m%d_%H%M%S")
    if os.path.exists(C + "lovelace.waermepumpe"): shutil.copy(C + "lovelace.waermepumpe", C + "lovelace.waermepumpe.bak_" + ts)
    json.dump({"version": 1, "minor_version": 1, "key": "lovelace.waermepumpe", "data": {"config": cfg}}, open(C + "lovelace.waermepumpe", "w"), ensure_ascii=False, indent=1)
else:
    import yaml
    class D(yaml.SafeDumper):
        def ignore_aliases(self, data): return True
    D.add_representer(str, lambda d, v: d.represent_scalar('tag:yaml.org,2002:str', v, style='|' if '\n' in v else None))
    txt = yaml.dump(cfg, Dumper=D, allow_unicode=True, sort_keys=False, width=4000)
    open(os.path.join(HERE, "..", "custom_components", "avarma", "dashboard.yaml"), "w").write(
        "# Wird von tools/dash2.py erzeugt und von der Integration als Dashboard /waermepumpe bereitgestellt.\n" + txt)
    def ohne_abtau(n):  # wie dashboard._abtau(…, False) der Integration
        if isinstance(n, list): return [x for x in (ohne_abtau(v) for v in n) if x is not None]
        if not isinstance(n, dict): return n
        if n.get("avarma_wenn") == "abtau": return None
        return {k: ohne_abtau(v) for k, v in n.items() if k not in ("avarma_wenn", "avarma_name_abtau", "avarma_abtau_ersatz")}
    cfg = ohne_abtau(cfg)
    out = os.path.join(HERE, "..", "homeassistant", "dashboards", "waermepumpe.yaml")
    open(out, "w").write("# Dashboard „Wärmepumpe“ – in HA: Einstellungen → Dashboards → Neu → (leer) → ⋮ → Raw-Konfigurationseditor → Inhalt ersetzen\n"
                         + yaml.dump(cfg, Dumper=D, allow_unicode=True, sort_keys=False, width=4000))
print("ok")
