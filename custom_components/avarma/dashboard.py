"""Stellt das Dashboard „Wärmepumpe“ bereit (YAML-Dashboard aus der Integration).

Das Dashboard wird mit jeder neuen Version der Integration automatisch aktualisiert.
Wer es selbst anpassen möchte, schaltet die Option aus und legt sich eine eigene Kopie an
(Inhalt: homeassistant/dashboards/waermepumpe.yaml im Repository).
"""

from __future__ import annotations

import inspect
import logging
import os
import re

from homeassistant.components import frontend, persistent_notification
from homeassistant.components.lovelace import dashboard as ll_dashboard
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.core import HomeAssistant, callback

_LOGGER = logging.getLogger(__name__)

URL_PATH = "waermepumpe"
TITLE = "Wärmepumpe"
ICON = "mdi:heat-pump"
FILE = os.path.join(os.path.dirname(__file__), "dashboard.yaml")
GEN_NAME = "avarma.dashboard.yaml"  # gefilterte Fassung (nur die gewählten Seiten) in <config>/.storage/


WETTER = "weather.avarma_wetter"  # Platzhalter im Dashboard für die Wetter-Entität aus den Optionen


AUSSEN_EIGEN, AUSSEN_WP = "sensor.wp_aussentemperatur_regelung", "sensor.wp_aussentemperatur"


def _aussen(node, eigen: bool):
    """Ohne eigenen Außenfühler (Optionen) zeigen die Statistik-Graphen den Fühler der WP statt einer leeren Linie."""
    if eigen:
        return node
    if isinstance(node, list):
        return [_aussen(n, eigen) for n in node]
    if not isinstance(node, dict):
        return node
    if node.get("type") == "statistics-graph" and isinstance(node.get("entities"), list):
        ents = []
        for e in node["entities"]:
            if (e.get("entity") if isinstance(e, dict) else e) == AUSSEN_EIGEN:
                e = {"entity": AUSSEN_WP, "name": "Außen (WP-Fühler)"}
            ents.append(e)
        return dict(node, entities=ents)
    return {k: _aussen(v, eigen) for k, v in node.items()}


def _aussen_start(node):
    """Option „Eigenen Außenfühler auf der Startseite“: auf „Arbeitsstatus“ (Display-Nachbau, Kachel, Verläufe) den
    eigenen Fühler statt des WP-Fühlers zeigen. Andere Seiten (z. B. Kältekreis: Luft am Verdampfer) bleiben beim WP-Fühler."""
    if isinstance(node, list):
        return [_aussen_start(n) for n in node]
    if isinstance(node, str):
        return AUSSEN_EIGEN if node == AUSSEN_WP else node
    if not isinstance(node, dict):
        return node
    return {k: _aussen_start(v) for k, v in node.items()}


def _ww(node, an: bool):
    """Seite und Kachel „Warmwasser“ (`avarma_wenn: ww`) nur bei WP mit Warmwasserspeicher (P63 = 1)."""
    if isinstance(node, list):
        return [x for x in (_ww(n, an) for n in node) if x is not None]
    if not isinstance(node, dict):
        return node
    if node.get("avarma_wenn") == "ww":
        if not an and "path" not in node:
            return None
        node = {k: v for k, v in node.items() if k != "avarma_wenn"}
        if not an:  # Seite bleibt per Adresse erreichbar (Vorschau), aber ohne Reiter
            node.update(subview=True, back_path="/waermepumpe/arbeitsstatus")
    return {k: _ww(v, an) for k, v in node.items()}


def _ohne_links(node, pfade: set[str]):
    """Knöpfe, die auf eine ausgeblendete Seite führen, entfernen; die Warmwasser-Karte verliert dann ihren
    Knopf zum Zeitprogramm."""
    if isinstance(node, list):
        return [x for x in (_ohne_links(n, pfade) for n in node) if x is not None]
    if not isinstance(node, dict):
        return node
    if (node.get("tap_action") or {}).get("navigation_path") in pfade:
        return None
    if node.get("type") == "custom:avarma-warmwasser" and "/waermepumpe/zeitprogramm" in pfade:
        node = dict(node, zeitprogramm_pfad="")
    return {k: _ohne_links(v, pfade) for k, v in node.items()}


def _ordnen(views: list, reihenfolge: list[str] | None) -> list:
    """Reiter in der gewählten Reihenfolge; Arbeitsstatus bleibt vorn, nicht genannte Seiten behalten ihren
    Platz hinter ihrem Vorgänger aus der Standard-Reihenfolge, Unterseiten bleiben, wo sie sind."""
    from .const import reihenfolge_voll

    order = reihenfolge_voll(reihenfolge)  # ohne eigene Wahl: Standard-Reihenfolge
    rang = {k: i for i, k in enumerate(order)}
    slots = [i for i, v in enumerate(views) if v.get("path") in rang]
    beweglich = sorted((views[i] for i in slots), key=lambda v: rang[v["path"]])
    out = list(views)
    for i, v in zip(slots, beweglich):
        out[i] = v
    return out


def _abtau(node, an: bool):
    """Karten mit `avarma_wenn: abtau` nur mit Option „Wärmeentzug beim Abtauen gegenrechnen“; `avarma_abtau_ersatz`
    ersetzt eine Karte dann (geteilte COP-Kachel netto | brutto), `avarma_name_abtau` benennt sie um.
    Die Markierungen selbst kommen nie ins Dashboard."""
    if isinstance(node, list):
        return [x for x in (_abtau(n, an) for n in node) if x is not None]
    if not isinstance(node, dict):
        return node
    if node.get("avarma_wenn") == "abtau" and not an:
        return None
    if an and isinstance(node.get("avarma_abtau_ersatz"), dict):  # z. B. geteilte COP-Kachel netto | brutto
        return dict(node["avarma_abtau_ersatz"])
    out = {k: _abtau(v, an) for k, v in node.items() if k not in ("avarma_wenn", "avarma_name_abtau", "avarma_abtau_ersatz")}
    if an and node.get("avarma_name_abtau"):
        out["name"] = node["avarma_name_abtau"]
    return out


def _wetter(node, ent: str | None):
    """Platzhalter durch die gewählte Wetter-Entität ersetzen; ohne Wetter-Entität die Karte weglassen."""
    if isinstance(node, list):
        return [x for x in (_wetter(n, ent) for n in node) if x is not None]
    if isinstance(node, dict):
        if "avarma_ohne_wetter" in node:
            if ent:
                return None
            node = {k: v for k, v in node.items() if k != "avarma_ohne_wetter"}
        if "avarma_nur_wetter" in node:
            if not ent:
                return None
            node = {k: v for k, v in node.items() if k != "avarma_nur_wetter"}
        if node.get("entity") == WETTER:
            if not ent:
                return None
            node = dict(node, entity=ent)
        return {k: _wetter(v, ent) for k, v in node.items()}
    if isinstance(node, str) and WETTER in node:
        return node.replace(WETTER, ent) if ent else node.replace(WETTER, "weather.none")
    return node


GRAPHEN = ("statistics-graph", "history-graph")
TEXTE = {  # Überschriften/Hinweise, wenn mit eigenen Zählern gerechnet wird
    "Energie (Zähler der Wärmepumpe)": "Energie",
    "Energie pro Tag (Display-Zähler)": "Energie pro Tag",
    "Wärme und Strom laut Zähler der WP.": "Wärme und Strom laut den gewählten Zählern (Optionen → Eigene Zähler).",
    "Nur die Wärme laut Zähler der WP": "Nur die Wärme laut dem gewählten Zähler",
}


def mess_regeln(strom: bool, waerme: bool, ampere: str | None, vergleich: bool) -> dict | None:
    """Ersetzungen fürs Dashboard bei eigenen Zählern (None = nichts zu tun)."""
    if not strom and not waerme:
        return None
    tausch = {"sensor.wp_kompressor_strom": ampere} if strom and ampere else {}
    vgl: dict[str, str] = {}
    if vergleich and strom:
        vgl.update({"sensor.wp_strom_heute": "sensor.wp_strom_heute_wp",
                    "sensor.wp_leistung_elektrisch": "sensor.wp_leistung_elektrisch_wp"})
        if ampere:
            vgl[ampere] = "sensor.wp_kompressor_strom"
    if vergleich and waerme:
        vgl.update({"sensor.wp_warme_heute": "sensor.wp_warme_heute_wp",
                    "sensor.wp_thermische_leistung": "sensor.wp_thermische_leistung_wp"})
    return {"tausch": tausch, "vgl": vgl}


# Live-Sensoren, die es nur bis 15.18 bzw. erst ab 15.25 gibt (sensor.NUR_BIS_1518 / NUR_AB_1525)
IDS_BIS_1518 = {"sensor.wp_evi_eintritt", "sensor.wp_evi_austritt"}
IDS_AB_1525 = {"sensor.wp_wasserdruck", "sensor.wp_kompressor_lauft_seit", "sensor.wp_kompressor_steht_seit",
               "sensor.wp_stromverbrauch_laut_wp", "sensor.wp_leistungsaufnahme_laut_wp", "sensor.wp_cop_aktuell_laut_wp",
               "sensor.wp_cop_eer_laut_wp"}


def _alte_software(node, alt: int = 1, _weg: set | None = None):
    """Dashboard an die WP-Software anpassen: Namen und Erklärungen abweichender Parameter tauschen, Parameter und
    Sensoren weglassen, die es bei dieser Version nicht gibt (bzw. die dort nur angezeigt werden)."""
    from .params import SW_1525, WERK_1525, ersatz, fehlt, nur_anzeige

    P_ALT, FEHLT_ALT = ersatz(alt), set(fehlt(alt)) | nur_anzeige(alt)
    weg = _weg if _weg is not None else (IDS_BIS_1518 if alt == SW_1525 else IDS_AB_1525)

    def nr(t: str) -> int | None:
        m = re.match(r"(?:\*\*|number\.wp_set_)[Pp](\d+)[ _]", t)
        return int(m[1]) if m else None

    def raus(n) -> bool:
        e = n.get("entity") if isinstance(n, dict) else n if isinstance(n, str) else None
        return isinstance(e, str) and (nr(e) in FEHLT_ALT or e in weg)

    if isinstance(node, list):
        return [_alte_software(n, alt, weg) for n in node if not raus(n)]
    if isinstance(node, dict):
        node = {k: _alte_software(v, alt, weg) for k, v in node.items()}
        if (p := nr(str(node.get("entity")))) in P_ALT and "name" in node:
            node["name"] = f"P{p:02d} · {P_ALT[p][7]}"
            if "werk" in node:
                w = WERK_1525.get(p) if alt == SW_1525 else None
                node["werk"] = "–" if w is None else f"{w:g}".replace(".", ",")
        return node
    if isinstance(node, str) and "**P" in node:
        return "\n".join(f"**P{p:02d} {P_ALT[p][7]}** – {P_ALT[p][8]}" if (p := nr(z)) in P_ALT else z
                         for z in node.split("\n") if nr(z) not in FEHLT_ALT)
    return node


def _ent(e):
    return e if isinstance(e, str) else e.get("entity") if isinstance(e, dict) else None


def _mess(node, r: dict):
    """Eigene Zähler: Entitäten tauschen, in Graphen die WP-Werte dazustellen, Texte anpassen."""
    if isinstance(node, list):
        return [_mess(n, r) for n in node]
    if isinstance(node, str):
        for a, b in TEXTE.items():
            node = node.replace(a, b)
        return node
    if not isinstance(node, dict):
        return node
    t = r["tausch"]
    node = {k: _mess(v, r) for k, v in node.items()}
    if node.get("entity") in t:
        node["entity"] = t[node["entity"]]
    if isinstance(node.get("entities"), list):
        ents = []
        for e in node["entities"]:
            if isinstance(e, str) and e in t:
                e = t[e]
            elif isinstance(e, dict) and e.get("entity") in t:
                e = dict(e, entity=t[e["entity"]])
            ents.append(e)
            if node.get("type") in GRAPHEN and _ent(e) in r["vgl"]:
                ents.append(r["vgl"][_ent(e)])
        node["entities"] = ents
    return node


OHNE_NAMEN = ("markdown", "logbook", "weather-forecast", "heading", "map")  # Karten ohne Namen je Entität


def _namen(node, namen: dict[str, str]):
    """In den Karten den Namen ohne Gerät („WP“) davor eintragen, wo keiner angegeben ist.

    Seit Home Assistant 2026.10 setzt HA den Gerätenamen immer vor den Entitätsnamen.
    """
    if isinstance(node, list):
        return [_namen(n, namen) for n in node]
    if not isinstance(node, dict):
        return node
    node = dict(node)
    for k in ("views", "sections", "cards", "card"):
        if k in node:
            node[k] = _namen(node[k], namen)
    typ = node.get("type", "")
    if not typ or typ.startswith("custom:") or typ in OHNE_NAMEN:
        return node
    if node.get("entity") in namen and "name" not in node:
        node["name"] = namen[node["entity"]]
    if isinstance(node.get("entities"), list):
        ents = []
        for e in node["entities"]:
            if isinstance(e, str) and e in namen:
                e = {"entity": e, "name": namen[e]}
            elif isinstance(e, dict) and "type" not in e and "name" not in e and e.get("entity") in namen:
                e = dict(e, name=namen[e["entity"]])
            ents.append(e)
        node["entities"] = ents
    return node


@callback
def kurznamen(hass: HomeAssistant, entry_id: str) -> dict[str, str]:
    """Entity-ID → Name ohne Gerät davor (eigener Name aus HA hat Vorrang)."""
    from homeassistant.helpers import entity_registry as er

    return {e.entity_id: e.name or e.original_name
            for e in er.async_entries_for_config_entry(er.async_get(hass), entry_id) if e.name or e.original_name}


def write_filtered(hass: HomeAssistant, pages: list[str] | None, known: list[str] | None = None,
                   wetter: str | None = None, namen: dict[str, str] | None = None, mess: dict | None = None,
                   aussen_eigen: bool = True, abtau: bool = False, aussen_start: bool = False,
                   ww: bool = True, reihenfolge: list[str] | None = None, alt: int = 0) -> str:
    """Mitgeliefertes Dashboard ohne abgewählte Seiten nach .storage schreiben (blockierend, im Executor aufrufen).

    Abgewählt ist nur, was es beim Speichern der Optionen schon gab (`known`); neue Seiten erscheinen zunächst.
    """
    import yaml

    from .const import PAGES, PAGES_V1

    with open(FILE, encoding="utf-8") as fh:
        cfg = yaml.safe_load(fh)
    weg = set() if pages is None else (set(known or PAGES_V1) & set(PAGES)) - set(pages)
    views = _wetter([v for v in cfg.get("views", []) if v.get("path") not in weg], wetter)
    views = _ordnen(_ohne_links(views, {f"/waermepumpe/{p}" for p in weg}), reihenfolge)
    views = _aussen(views, aussen_eigen)
    if aussen_eigen and aussen_start:
        views = [_aussen_start(v) if v.get("path") == "arbeitsstatus" else v for v in views]
    views = _abtau(_ww(views, ww), abtau)  # _ww zuerst: _abtau entfernt alle avarma_wenn-Markierungen
    if mess:
        views = _mess(views, mess)
    views = _alte_software(views, int(alt or 0))  # auch bei 15.18: Parameter/Sensoren anderer Versionen ausblenden
    cfg["views"] = _namen(views, namen or {})
    path = hass.config.path(".storage", GEN_NAME)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("# Automatisch erzeugt von der Avarma-Integration (Optionen → Seiten im Dashboard). Nicht bearbeiten.\n")
        yaml.safe_dump(cfg, fh, allow_unicode=True, sort_keys=False, width=4000)
    return path


def _ours(hass: HomeAssistant, dash) -> bool:
    return getattr(dash, "path", None) in (FILE, hass.config.path(".storage", GEN_NAME))


@callback
def async_register_dashboard(hass: HomeAssistant, filename: str = FILE) -> bool:
    ll = hass.data.get(LOVELACE_DATA)
    if ll is None:
        _LOGGER.warning("Lovelace ist nicht geladen – Dashboard wird nicht angelegt")
        return False
    existing = ll.dashboards.get(URL_PATH)
    panels = hass.data.get(frontend.DATA_PANELS, {})
    ours = isinstance(existing, ll_dashboard.LovelaceYAML) and _ours(hass, existing)
    if (existing is not None or URL_PATH in panels) and not ours:
        persistent_notification.async_create(
            hass,
            f"Es gibt bereits ein Dashboard mit der Adresse /{URL_PATH}. Die Integration legt ihr Dashboard deshalb "
            "nicht an. Lösche das vorhandene Dashboard (Einstellungen → Dashboards) und lade die Integration neu – "
            "oder schalte in den Optionen der Integration „Dashboard bereitstellen“ aus.",
            "Avarma: Dashboard nicht angelegt", "avarma_dashboard")
        return False
    conf = {"mode": "yaml", "filename": filename, "title": TITLE, "icon": ICON,
            "show_in_sidebar": True, "require_admin": False}
    kwargs = {"frontend_url_path": URL_PATH, "require_admin": False, "show_in_sidebar": True,
              "sidebar_title": TITLE, "sidebar_icon": ICON, "config": {"mode": "yaml"}, "update": URL_PATH in panels}
    params = inspect.signature(frontend.async_register_built_in_panel).parameters
    kwargs = {k: v for k, v in kwargs.items() if k in params}  # ältere HA-Versionen kennen nicht alle Parameter
    ll.dashboards[URL_PATH] = ll_dashboard.LovelaceYAML(hass, URL_PATH, conf)
    try:
        frontend.async_register_built_in_panel(hass, "lovelace", **kwargs)
    except Exception:  # noqa: BLE001
        ll.dashboards.pop(URL_PATH, None)
        _LOGGER.exception("Dashboard konnte nicht registriert werden")
        return False
    persistent_notification.async_dismiss(hass, "avarma_dashboard")
    return True


@callback
def async_remove_dashboard(hass: HomeAssistant) -> None:
    ll = hass.data.get(LOVELACE_DATA)
    if ll is None:
        return
    existing = ll.dashboards.get(URL_PATH)
    if isinstance(existing, ll_dashboard.LovelaceYAML) and _ours(hass, existing):
        ll.dashboards.pop(URL_PATH, None)
        frontend.async_remove_panel(hass, URL_PATH)


async def async_ensure_resource(hass: HomeAssistant, version: str, static_url: str) -> bool:
    """Display-Karte als Lovelace-Ressource eintragen (lädt in allen Browsern zuverlässig).

    Ein frühes Laden über extra_module_url schlug in Firefox und Safari fehl. Ressourcen werden – wie bei
    HACS-Karten – erst nach dem Frontend geladen.
    """
    ll = hass.data.get(LOVELACE_DATA)
    res = getattr(ll, "resources", None)
    if res is None or not hasattr(res, "async_create_item"):
        return False  # YAML-Ressourcen: kann nicht automatisch eingetragen werden
    base = f"{static_url}/avarma-cards.js"
    url = f"{base}?v={version}"
    try:
        await res.async_get_info()  # stellt sicher, dass die Ressourcen geladen sind
        found = [i for i in res.async_items() if str(i.get("url", "")).split("?")[0] == base]
        for extra in found[1:]:
            await res.async_delete_item(extra["id"])
        if found:
            if found[0].get("url") != url:
                await res.async_update_item(found[0]["id"], {"res_type": "module", "url": url})
        else:
            await res.async_create_item({"res_type": "module", "url": url})
    except Exception:  # noqa: BLE001
        _LOGGER.exception("Lovelace-Ressource für die Display-Karte konnte nicht eingetragen werden")
        return False
    return True
