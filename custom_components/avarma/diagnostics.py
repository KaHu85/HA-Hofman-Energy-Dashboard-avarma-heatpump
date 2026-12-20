"""Diagnose-Download: alle Register, Parameter und 48 h Verlauf des Kältekreises – ohne Adressen, Codes und Namen."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from .const import (
    CONF_BATTERY_SENSOR, CONF_GRID_SENSOR, CONF_OUTDOOR_SENSOR, CONF_PV_SENSOR, CONF_ROOM_SENSORS, CONF_STROM_QUELLE,
    CONF_WAERME_QUELLE, CONF_WEATHER, DOMAIN,
)
from .modbus import ModbusError
from .params import P, addr

_LOGGER = logging.getLogger(__name__)

STUNDEN = 48
VERLAUF = [  # Schlüssel der Entitäten (unique_id ohne Eintrag)
    "aussen", "vorlauf", "ruecklauf", "lamelle", "heissgas", "sauggas", "ty", "verdampfer_temp", "kondensator_temp",
    "hochdruck", "niederdruck", "ueberhitzung", "unterkuehlung", "heissgas_ueberhitzung", "eev", "evi_eev", "freq_ist", "freq_soll",
    "freqlimit", "luefter", "durchfluss", "pumpe", "strom", "netzspannung", "otc", "tdhw", "ausgaenge", "eingaenge", "status_roh",
    "modus_roh", "abtau_anz", "starts_wp",
]
EXTRA = [(6656, 19), (8341, 1), (8342, 1)]  # werden sonst nicht abgefragt (nur lesen)


def _raster(zustaende: list, start: float, n: int) -> str:
    """Ein Wert je Minute (letzter bekannter) als Text mit Kommas – als Liste würde die Datei riesig."""
    out, i, v = [], 0, ""
    for k in range(n):
        t = start + k * 60
        while i < len(zustaende) and zustaende[i].last_updated_timestamp <= t:
            s = zustaende[i].state
            v = "" if s in ("unknown", "unavailable") else s
            i += 1
        out.append(v)
    return ",".join(out)


def _verlauf(hass: HomeAssistant, ids: dict[str, str]) -> dict[str, Any]:
    from homeassistant.components.recorder import history

    ende = dt_util.utcnow()
    start = ende - timedelta(hours=STUNDEN)
    st = history.get_significant_states(hass, start, ende, list(ids.values()), include_start_time_state=True,
                                        significant_changes_only=False, no_attributes=True)
    return {"beginn": dt_util.as_local(start).isoformat(timespec="seconds"), "abstand_s": 60,
            "werte": {k: _raster(st.get(e, []), start.timestamp(), STUNDEN * 60) for k, e in ids.items()}}


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: ConfigEntry) -> dict[str, Any]:
    c, o = hass.data[DOMAIN][entry.entry_id], entry.options
    regs, fehlt = dict(c.regs), []
    for start, n in EXTRA:
        try:
            for i, v in enumerate(await c.client.read_holding(start, n)):
                regs[start + i] = v
        except ModbusError:
            fehlt.append(f"{start}+{n}")
    reg = er.async_get(hass)
    ids = {k: e for k in VERLAUF if (e := reg.async_get_entity_id("sensor", DOMAIN, f"{entry.entry_id}_{k}"))}
    try:
        from homeassistant.components.recorder import get_instance

        verlauf = await get_instance(hass).async_add_executor_job(_verlauf, hass, ids)
    except Exception as err:  # noqa: BLE001
        _LOGGER.debug("Verlauf für die Diagnose nicht lesbar", exc_info=True)
        verlauf = {"fehler": type(err).__name__}

    def wert(a, f):
        v = c.s(a)
        return None if v is None else round(v * f, 3)

    regel = {k: c.rg_info.get(k) for k in (
        "raum_mittel", "raum_3h", "raum_1h", "raum_soll", "aussen_wp", "steigung", "grundwert", "nacht", "nacht_dauerhaft",
        "nacht_vl_defizit", "raum", "sonne", "vorladen", "prognose", "tag", "strom", "ziel", "p09", "p08", "max", "profil", "fein",
        "kurve", "kurve_punkte")}
    fuell = c.fuellung()
    gs = {k: v for k, v in c.gs.items() if k not in ("preis_guenstig", "preis_teuer", "log", "kwh")}
    return {
        "erstellt": dt_util.now().isoformat(timespec="seconds"),
        "software": {"platine_4353": c.u(4353), "platine_4615": c.u(4615), "display_4616": c.u(4616), "display_4110": c.u(4110),
                     "modell_4352": c.u(4352)},
        "einstellungen": {"modell": c.modell, "gewaehlt": {k: bool(o.get(k)) for k in (
            CONF_GRID_SENSOR, CONF_BATTERY_SENSOR, CONF_PV_SENSOR, CONF_OUTDOOR_SENSOR, CONF_ROOM_SENSORS, CONF_WEATHER)},
            "strom_quelle": o.get(CONF_STROM_QUELLE, "wp"), "waerme_quelle": o.get(CONF_WAERME_QUELLE, "wp")},
        "register": {str(a): regs[a] for a in sorted(regs)}, "register_nicht_lesbar": fehlt,
        "parameter": {f"P{p:02d}": {"name": name, "register": addr(p), "roh": c.u(addr(p)), "wert": wert(addr(p), sc), "werk": c.werk(p)}
                      for p, sc, _u, _mn, _mx, _l, _g, name, _d in P},
        "fehler": {"aktiv": c.fault_list(), "speicher": c.fault_history()},
        "kaeltekreis": {"fuellung": fuell[0], "fuellung_details": fuell[1], "richtbereich": c.kk_bereich(),
                        "momentaufnahmen": [",".join(str(x) for x in b) for b in c.acc.get("kk_buf") or []]},
        "regelung": {"an": bool(c.rg.get("on")), **regel}, "guenstiger_strom": gs,
        "uebergangszeit": {k: c.uz.get(k) for k in ("on", "aktiv", "stufen_on", "stufe", "normal")},
        "tage": c.rg.get("tag_hist", []), "schreibvorgaenge": c.schreib_info(), "verlauf": verlauf,
    }
