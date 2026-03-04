"""Tapo L530 Color Bulb integration."""
from __future__ import annotations

import logging
from datetime import time as dt_time

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN
from .coordinator import TapoL530Coordinator

_LOGGER = logging.getLogger(__name__)

PLATFORMS = ["light", "sensor"]

# Service schemas
SERVICE_SET_SCHEDULE = "set_schedule"
SERVICE_SET_SCHEDULE_SCHEMA = vol.Schema(
    {
        vol.Required("enabled"): cv.boolean,
        vol.Optional("on_time"): cv.string,   # "HH:MM"
        vol.Optional("off_time"): cv.string,  # "HH:MM"
    }
)


def _parse_time(value: str | None) -> dt_time | None:
    if not value:
        return None
    try:
        h, m = value.strip().split(":")
        return dt_time(int(h), int(m))
    except Exception:
        _LOGGER.error("Invalid time format '%s', expected HH:MM", value)
        return None


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Tapo L530 from a config entry."""
    coordinator = TapoL530Coordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    # Restore schedule if it was enabled
    if coordinator.schedule_enabled:
        await coordinator.async_set_schedule(
            enabled=True,
            on_time=coordinator.schedule_on_time,
            off_time=coordinator.schedule_off_time,
        )

    # Register integration-level service
    async def handle_set_schedule(call: ServiceCall) -> None:
        enabled = call.data["enabled"]
        on_time = _parse_time(call.data.get("on_time"))
        off_time = _parse_time(call.data.get("off_time"))
        await coordinator.async_set_schedule(
            enabled=enabled, on_time=on_time, off_time=off_time
        )

    hass.services.async_register(
        DOMAIN,
        SERVICE_SET_SCHEDULE,
        handle_set_schedule,
        schema=SERVICE_SET_SCHEDULE_SCHEMA,
    )

    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    return True


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload when options change."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        coordinator: TapoL530Coordinator = hass.data[DOMAIN].pop(entry.entry_id)
        if coordinator._schedule_task and not coordinator._schedule_task.done():
            coordinator._schedule_task.cancel()
        hass.services.async_remove(DOMAIN, SERVICE_SET_SCHEDULE)

    return unload_ok
