"""Einrichtung über die Oberfläche."""

from __future__ import annotations

import time
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_HOST, CONF_PORT
from homeassistant.core import callback
from homeassistant.data_entry_flow import section
from homeassistant.helpers import selector

from .const import (
    CONF_BATTERY_INVERT,
    CONF_MODELL,
    CONF_OUTDOOR_SENSOR,
    CONF_AUSSEN_ANZEIGE,
    CONF_PAGES,
    CONF_PAGES_KNOWN,
    CONF_REIHENFOLGE,
    PAGES_V1,
    REIHENFOLGE,
    reihenfolge_voll,
    CONF_ROOM_SENSORS,
    CONF_WEATHER,
    PAGES,
    CONF_BATTERY_SENSOR,
    CONF_GRID_SENSOR,
    CONF_PREIS_SENSOR,
    CONF_PROGNOSE_HEUTE,
    CONF_PROGNOSE_MORGEN,
    CONF_SOC_SENSOR,
    CONF_PV_SENSOR,
    CONF_CLOCK_SYNC, CONF_DASHBOARD, CONF_NOTIFY, CONF_PROTOCOL, CONF_SCAN_INTERVAL, CONF_SLAVE, CONF_TECH_CODE, CONF_TECH_SWITCH,
    DEFAULT_PORT, DEFAULT_SCAN, DEFAULT_SLAVE, DOMAIN,
    CONF_STROM_AMPERE, CONF_STROM_LEISTUNG, CONF_STROM_QUELLE, CONF_STROM_ZAEHLER, CONF_VERGLEICH, CONF_ABTAU,
    CONF_START, START_FELDER, CONF_WAERME_LEISTUNG, CONF_WAERME_QUELLE, CONF_WAERME_ZAEHLER, QUELLE_EXT, QUELLE_WP,
    CONF_SPANNUNG_QUELLE, CONF_SPANNUNG_SENSOR, CONF_SPANNUNG_WERT, SPANNUNG_FEST, SPANNUNG_SENSOR, SPANNUNG_STANDARD,
    SPANNUNG_WP,
)
from .coordinator import zu_selten
from .params import MODELLE, MODELL_STANDARD
from .modbus import PROTO_RTU_OVER_TCP, PROTO_TCP, AvarmaModbus, ModbusError

PROTO_SEL = selector.SelectSelector(selector.SelectSelectorConfig(
    options=[PROTO_RTU_OVER_TCP, PROTO_TCP], translation_key="protocol", mode=selector.SelectSelectorMode.LIST))

QUELLE_SEL = selector.SelectSelector(selector.SelectSelectorConfig(
    options=[QUELLE_WP, QUELLE_EXT], translation_key="quelle", mode=selector.SelectSelectorMode.LIST))
SPANNUNG_SEL = selector.SelectSelector(selector.SelectSelectorConfig(
    options=[SPANNUNG_WP, SPANNUNG_SENSOR, SPANNUNG_FEST], translation_key="spannung", mode=selector.SelectSelectorMode.LIST))


async def _test(host: str, port: int, slave: int, proto: str) -> str | None:
    client = AvarmaModbus(host, port, slave, proto)
    try:
        vals = await client.read_holding(4354, 1)
        return None if vals else "cannot_connect"
    except ModbusError:
        return "cannot_connect"
    finally:
        await client.close()


class AvarmaConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            await self.async_set_unique_id(f"{user_input[CONF_HOST]}:{user_input[CONF_PORT]}:{user_input[CONF_SLAVE]}")
            self._abort_if_unique_id_configured()
            err = await _test(user_input[CONF_HOST], user_input[CONF_PORT], user_input[CONF_SLAVE], user_input[CONF_PROTOCOL])
            if err:
                errors["base"] = err
            else:
                return self.async_create_entry(title=f"Avarma Wärmepumpe ({user_input[CONF_HOST]})", data=user_input)
        schema = vol.Schema({
            vol.Required(CONF_HOST): str,
            vol.Required(CONF_PORT, default=DEFAULT_PORT): vol.All(vol.Coerce(int), vol.Range(1, 65535)),
            vol.Required(CONF_SLAVE, default=DEFAULT_SLAVE): vol.All(vol.Coerce(int), vol.Range(1, 247)),
            vol.Required(CONF_PROTOCOL, default=PROTO_RTU_OVER_TCP): PROTO_SEL,
        })
        return self.async_show_form(step_id="user", data_schema=self.add_suggested_values_to_schema(schema, user_input or {}),
                                    errors=errors)

    async def async_step_reconfigure(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """IP, Port, Slave-ID und Protokoll nachträglich ändern – Optionen und Zähler bleiben erhalten."""
        entry = self._get_reconfigure_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            uid = f"{user_input[CONF_HOST]}:{user_input[CONF_PORT]}:{user_input[CONF_SLAVE]}"
            if uid != entry.unique_id:
                await self.async_set_unique_id(uid)
                self._abort_if_unique_id_configured()
            err = await _test(user_input[CONF_HOST], user_input[CONF_PORT], user_input[CONF_SLAVE], user_input[CONF_PROTOCOL])
            if err:
                errors["base"] = err
            else:
                return self.async_update_reload_and_abort(
                    entry, unique_id=uid, title=f"Avarma Wärmepumpe ({user_input[CONF_HOST]})",
                    data={**entry.data, **user_input})
        d = {**entry.data, **(user_input or {})}
        schema = vol.Schema({
            vol.Required(CONF_HOST, default=d.get(CONF_HOST, "")): str,
            vol.Required(CONF_PORT, default=d.get(CONF_PORT, DEFAULT_PORT)): vol.All(vol.Coerce(int), vol.Range(1, 65535)),
            vol.Required(CONF_SLAVE, default=d.get(CONF_SLAVE, DEFAULT_SLAVE)): vol.All(vol.Coerce(int), vol.Range(1, 247)),
            vol.Required(CONF_PROTOCOL, default=d.get(CONF_PROTOCOL, PROTO_RTU_OVER_TCP)): PROTO_SEL,
        })
        return self.async_show_form(step_id="reconfigure", data_schema=schema, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return AvarmaOptionsFlow()


def _liste(v):
    """Bisher als eine Entität gespeichert → Liste für Felder mit Mehrfachauswahl."""
    return [v] if isinstance(v, str) else v


LEISTUNG_N = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="power", multiple=True))


class AvarmaOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        platz = {"fuehler": ""}
        if user_input is not None:
            selten = [(e, h) for e in user_input.get(CONF_ROOM_SENSORS) or [] if (h := zu_selten(self.hass, e))]
            uz = _uz_an(self.hass, self.config_entry)
            zaehler = user_input.pop(SEC_ZAEHLER, {}) or {}
            if uz and not (user_input.get(CONF_TECH_CODE) or "").strip():
                errors[CONF_TECH_CODE] = "uz_code_noetig"
            elif any(zaehler.get(q) == QUELLE_EXT and not zaehler.get(z)
                     for q, z in ((CONF_STROM_QUELLE, CONF_STROM_ZAEHLER), (CONF_WAERME_QUELLE, CONF_WAERME_ZAEHLER))):
                errors["base"] = "zaehler_noetig"
            elif zaehler.get(CONF_SPANNUNG_QUELLE) == SPANNUNG_SENSOR and not zaehler.get(CONF_SPANNUNG_SENSOR):
                errors["base"] = "spannung_noetig"
            elif any(zaehler.get(f"start_{f}") is not None and zaehler.get(f"{f.split('_')[0]}_quelle") != QUELLE_EXT
                     for f in START_FELDER):
                errors["base"] = "start_ohne_zaehler"
            elif any((m := zaehler.get(f"start_{k}_monat")) is not None and (j := zaehler.get(f"start_{k}_jahr")) is not None
                     and m > j for k in ("strom", "waerme")):
                errors["base"] = "start_monat_jahr"
            elif selten:
                errors["base"] = "fuehler_selten"
                platz["fuehler"] = ", ".join(
                    f"{st.name if (st := self.hass.states.get(e)) else e} ({h} h)" for e, h in selten)
            else:
                start = dict(self.config_entry.options.get(CONF_START) or {})
                for f in START_FELDER:  # gelten einmal ab jetzt, das Formular zeigt sie danach wieder leer
                    if (w := zaehler.pop(f"start_{f}", None)) is not None:
                        start[f] = [w, round(time.time())]
                if start:
                    zaehler[CONF_START] = start
                return self.async_create_entry(data={**user_input, **zaehler, CONF_PAGES_KNOWN: list(PAGES)})
            user_input = {**user_input, **zaehler}
        o = {**self.config_entry.options, **(user_input or {})}
        known = o.get(CONF_PAGES_KNOWN) or PAGES_V1
        pages = [p for p in PAGES if p in o.get(CONF_PAGES, list(PAGES)) or p not in known]  # neue Seiten angehakt
        schema = vol.Schema({
            vol.Required(CONF_MODELL, default=o.get(CONF_MODELL, MODELL_STANDARD)): selector.SelectSelector(
                selector.SelectSelectorConfig(options=MODELLE, mode=selector.SelectSelectorMode.DROPDOWN)),
            vol.Optional(CONF_TECH_CODE, description={"suggested_value": o.get(CONF_TECH_CODE, "")}):
                selector.TextSelector(selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)),
            vol.Required(CONF_TECH_SWITCH, default=o.get(CONF_TECH_SWITCH, False)): bool,
            vol.Optional(CONF_NOTIFY, description={"suggested_value": o.get(CONF_NOTIFY, "")}): str,
            vol.Required(CONF_CLOCK_SYNC, default=o.get(CONF_CLOCK_SYNC, True)): bool,
            vol.Required(CONF_DASHBOARD, default=o.get(CONF_DASHBOARD, True)): bool,
            vol.Required(CONF_PAGES, default=pages): selector.SelectSelector(
                selector.SelectSelectorConfig(options=[{"value": k, "label": v} for k, v in PAGES.items()],
                                              multiple=True, mode=selector.SelectSelectorMode.LIST)),
            vol.Optional(CONF_REIHENFOLGE, default=reihenfolge_voll(o.get(CONF_REIHENFOLGE))): selector.SelectSelector(
                selector.SelectSelectorConfig(options=[{"value": k, "label": v} for k, v in REIHENFOLGE.items()],
                                              multiple=True, mode=selector.SelectSelectorMode.DROPDOWN)),
            vol.Required(CONF_SCAN_INTERVAL, default=o.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN)):
                vol.All(vol.Coerce(int), vol.Range(5, 120)),
            vol.Optional(CONF_GRID_SENSOR, description={"suggested_value": _liste(o.get(CONF_GRID_SENSOR))}): LEISTUNG_N,
            vol.Optional(CONF_BATTERY_SENSOR, description={"suggested_value": _liste(o.get(CONF_BATTERY_SENSOR))}): LEISTUNG_N,
            vol.Required(CONF_BATTERY_INVERT, default=o.get(CONF_BATTERY_INVERT, False)): bool,
            vol.Optional(CONF_PV_SENSOR, description={"suggested_value": _liste(o.get(CONF_PV_SENSOR))}): LEISTUNG_N,
            vol.Optional(CONF_SOC_SENSOR, description={"suggested_value": o.get(CONF_SOC_SENSOR)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="battery")),
            vol.Optional(CONF_PROGNOSE_HEUTE, description={"suggested_value": o.get(CONF_PROGNOSE_HEUTE)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="energy", multiple=True)),
            vol.Optional(CONF_PROGNOSE_MORGEN, description={"suggested_value": o.get(CONF_PROGNOSE_MORGEN)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="energy", multiple=True)),
            vol.Optional(CONF_PREIS_SENSOR, description={"suggested_value": o.get(CONF_PREIS_SENSOR)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor")),
            vol.Optional(CONF_OUTDOOR_SENSOR, description={"suggested_value": o.get(CONF_OUTDOOR_SENSOR)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="temperature")),
            vol.Required(CONF_AUSSEN_ANZEIGE, default=o.get(CONF_AUSSEN_ANZEIGE, False)): bool,
            vol.Optional(CONF_ROOM_SENSORS, description={"suggested_value": o.get(CONF_ROOM_SENSORS)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="temperature", multiple=True)),
            vol.Optional(CONF_WEATHER, description={"suggested_value": o.get(CONF_WEATHER) if CONF_WEATHER in o
                                                    else _wetter_vorschlag(self.hass)}):
                selector.EntitySelector(selector.EntitySelectorConfig(domain="weather")),
            vol.Required(SEC_ZAEHLER): section(_zaehler_schema(o), {"collapsed": not (
                o.get(CONF_STROM_QUELLE) == QUELLE_EXT or o.get(CONF_WAERME_QUELLE) == QUELLE_EXT
        or o.get(CONF_SPANNUNG_QUELLE, SPANNUNG_WP) != SPANNUNG_WP or o.get(CONF_ABTAU) or errors)}),
        })
        return self.async_show_form(step_id="init", data_schema=schema, errors=errors, description_placeholders=platz)


SEC_ZAEHLER = "zaehler"  # aufklappbarer Abschnitt „Eigene Zähler“ (Werte werden flach in den Optionen gespeichert)


def _zaehler_schema(o: dict) -> vol.Schema:
    """Womit gerechnet wird: Werte der WP oder eigene Zähler (Strom: Shelly EM, Modbus/SML; Wärmemengenzähler)."""
    energie = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="energy"))
    leistung = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="power"))
    # Strom: mehrere wählbar (z. B. die drei Phasen eines Shelly 3EM), werden addiert
    energie_n = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="energy", multiple=True))
    leistung_n = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="power", multiple=True))
    ampere = selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="current", multiple=True))

    kwh = selector.NumberSelector(selector.NumberSelectorConfig(
        min=0, max=200000, step="any", unit_of_measurement="kWh", mode=selector.NumberSelectorMode.BOX))

    def opt(key, sel):
        v = o.get(key)
        if getattr(sel, "config", {}).get("multiple") and isinstance(v, str):
            v = [v]  # bisher eine Entität gespeichert
        return {vol.Optional(key, description={"suggested_value": v}): sel}

    return vol.Schema({
        vol.Required(CONF_STROM_QUELLE, default=o.get(CONF_STROM_QUELLE, QUELLE_WP)): QUELLE_SEL,
        **opt(CONF_STROM_ZAEHLER, energie_n), **opt(CONF_STROM_LEISTUNG, leistung_n), **opt(CONF_STROM_AMPERE, ampere),
        **opt("start_strom_monat", kwh), **opt("start_strom_jahr", kwh),
        vol.Required(CONF_WAERME_QUELLE, default=o.get(CONF_WAERME_QUELLE, QUELLE_WP)): QUELLE_SEL,
        **opt(CONF_WAERME_ZAEHLER, energie), **opt(CONF_WAERME_LEISTUNG, leistung),
        **opt("start_waerme_monat", kwh), **opt("start_waerme_jahr", kwh),
        vol.Required(CONF_SPANNUNG_QUELLE, default=o.get(CONF_SPANNUNG_QUELLE, SPANNUNG_WP)): SPANNUNG_SEL,
        **opt(CONF_SPANNUNG_SENSOR, selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor", device_class="voltage", multiple=True))),
        vol.Required(CONF_SPANNUNG_WERT, default=o.get(CONF_SPANNUNG_WERT, SPANNUNG_STANDARD)): selector.NumberSelector(
            selector.NumberSelectorConfig(min=100, max=450, step=1, unit_of_measurement="V", mode=selector.NumberSelectorMode.BOX)),
        vol.Required(CONF_VERGLEICH, default=o.get(CONF_VERGLEICH, False)): bool,
        vol.Required(CONF_ABTAU, default=o.get(CONF_ABTAU, False)): bool,
    })


def _wetter_vorschlag(hass) -> str | None:
    """Vorschlag für die Wetter-Entität: Open-Meteo (für AT/DE am genauesten), sonst Met.no, sonst die erste vorhandene."""
    from homeassistant.helpers import entity_registry as er

    ents = [e for e in er.async_get(hass).entities.values() if e.domain == "weather" and not e.disabled_by]
    for platform in ("open_meteo", "met"):
        for e in ents:
            if e.platform == platform:
                return e.entity_id
    return ents[0].entity_id if ents else None


def _uz_an(hass, entry) -> bool:
    """Übergangszeit eingeschaltet oder noch nicht auf Normalwerte zurück?"""
    coord = hass.data.get(DOMAIN, {}).get(entry.entry_id)
    if coord is None:
        return False
    uz = coord.uz
    return bool(uz.get("on") or uz.get("aktiv") or not uz.get("fertig", True))
