"""Tapo L530 light platform."""
from __future__ import annotations

import logging
from typing import Any

from homeassistant.components.light import (
    ATTR_BRIGHTNESS,
    ATTR_COLOR_TEMP_KELVIN,
    ATTR_HS_COLOR,
    ColorMode,
    LightEntity,
    LightEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import TapoL530Coordinator

_LOGGER = logging.getLogger(__name__)

# L530 supports 2500K–6500K color temperature
MIN_COLOR_TEMP_KELVIN = 2500
MAX_COLOR_TEMP_KELVIN = 6500


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    coordinator: TapoL530Coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([TapoL530Light(coordinator, entry)])


class TapoL530Light(CoordinatorEntity[TapoL530Coordinator], LightEntity):
    """Representation of the Tapo L530 color bulb."""

    _attr_has_entity_name = True
    _attr_name = None  # use device name as entity name
    _attr_supported_color_modes = {ColorMode.HS, ColorMode.COLOR_TEMP}
    _attr_color_mode = ColorMode.HS
    _attr_min_color_temp_kelvin = MIN_COLOR_TEMP_KELVIN
    _attr_max_color_temp_kelvin = MAX_COLOR_TEMP_KELVIN

    def __init__(self, coordinator: TapoL530Coordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_light"

    @property
    def device_info(self) -> DeviceInfo:
        info = self.coordinator.data.get("device_info") if self.coordinator.data else None
        return DeviceInfo(
            identifiers={(DOMAIN, self._entry.entry_id)},
            name=info.nickname if info else "Tapo L530",
            manufacturer="TP-Link",
            model=info.model if info else "L530",
            sw_version=info.fw_ver if info else None,
            hw_version=info.hw_ver if info else None,
        )

    @property
    def _info(self):
        return self.coordinator.data.get("device_info") if self.coordinator.data else None

    @property
    def is_on(self) -> bool | None:
        info = self._info
        return info.device_on if info else None

    @property
    def brightness(self) -> int | None:
        info = self._info
        if info is None:
            return None
        # HA brightness: 0-255; tapo brightness: 1-100
        return round(info.brightness * 255 / 100)

    @property
    def hs_color(self) -> tuple[float, float] | None:
        info = self._info
        if info is None or info.hue is None or info.saturation is None:
            return None
        return (float(info.hue), float(info.saturation))

    @property
    def color_temp_kelvin(self) -> int | None:
        info = self._info
        if info is None or not info.color_temp:
            return None
        return info.color_temp

    @property
    def color_mode(self) -> ColorMode:
        info = self._info
        if info and info.color_temp and info.color_temp > 0:
            return ColorMode.COLOR_TEMP
        return ColorMode.HS

    async def async_turn_on(self, **kwargs: Any) -> None:
        brightness_pct = None
        hue = None
        saturation = None
        color_temp = None

        if ATTR_BRIGHTNESS in kwargs:
            brightness_pct = max(1, round(kwargs[ATTR_BRIGHTNESS] * 100 / 255))

        if ATTR_HS_COLOR in kwargs:
            hue, saturation = kwargs[ATTR_HS_COLOR]
            hue = round(hue)
            saturation = round(saturation)

        if ATTR_COLOR_TEMP_KELVIN in kwargs:
            color_temp = kwargs[ATTR_COLOR_TEMP_KELVIN]

        needs_on = not self.is_on

        async def op(device):
            if needs_on:
                await device.on()
            if hue is not None and saturation is not None:
                builder = device.set().hue_saturation(hue, saturation)
                if brightness_pct is not None:
                    builder = builder.brightness(brightness_pct)
                await builder.send(device)
            elif color_temp is not None:
                builder = device.set().color_temperature(color_temp)
                if brightness_pct is not None:
                    builder = builder.brightness(brightness_pct)
                await builder.send(device)
            elif brightness_pct is not None:
                await device.set().brightness(brightness_pct).send(device)
            elif needs_on:
                pass  # on() already called above

        await self.coordinator._execute(op)
        await self.coordinator.async_refresh()

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.coordinator.async_turn_off()
        await self.coordinator.async_refresh()
