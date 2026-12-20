"""Uhrzeiten für „Günstiger Strom“."""

from __future__ import annotations

from datetime import time as Uhrzeit

from homeassistant.components.time import TimeEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import AvarmaEntity
from .guenstig import ZEITEN


class GuenstigTime(AvarmaEntity, TimeEntity):
    _attr_icon = "mdi:clock-outline"

    def __init__(self, c, field: str, name: str) -> None:
        super().__init__(c, f"gs_{field}", name)
        self.field = field
        self.pin(f"time.wp_gs_{field}")

    @property
    def available(self) -> bool:
        return True

    @property
    def native_value(self) -> Uhrzeit:
        h, m = self.coordinator.gs[self.field].split(":")
        return Uhrzeit(int(h), int(m))

    async def async_set_value(self, value: Uhrzeit) -> None:
        await self.coordinator.async_gs_set(self.field, value.strftime("%H:%M"))


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    c = hass.data[DOMAIN][entry.entry_id]
    add([GuenstigTime(c, k, name) for k, (name, _d) in ZEITEN.items()])
