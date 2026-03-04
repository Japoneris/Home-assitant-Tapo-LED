"""Tapo L530 sensor platform."""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Callable

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfTime, SIGNAL_STRENGTH_DECIBELS_MILLIWATT
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity import DeviceInfo, EntityCategory
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import TapoL530Coordinator

_LOGGER = logging.getLogger(__name__)


@dataclass
class TapoSensorDescription(SensorEntityDescription):
    """Extends SensorEntityDescription with a value_fn."""
    value_fn: Callable[[dict[str, Any]], Any] | None = None


def _usage_today(data: dict) -> int | None:
    usage = data.get("device_usage")
    if usage is None:
        return None
    try:
        return usage.time_usage.today
    except Exception:
        return None


def _usage_past7(data: dict) -> int | None:
    usage = data.get("device_usage")
    if usage is None:
        return None
    try:
        return usage.time_usage.past7
    except Exception:
        return None


def _usage_past30(data: dict) -> int | None:
    usage = data.get("device_usage")
    if usage is None:
        return None
    try:
        return usage.time_usage.past30
    except Exception:
        return None


def _on_time(data: dict) -> int | None:
    info = data.get("device_info")
    if info is None:
        return None
    try:
        secs = info.on_time
        return round(secs / 60) if secs is not None else None
    except Exception:
        return None


def _signal_level(data: dict) -> int | None:
    info = data.get("device_info")
    return info.signal_level if info else None


def _rssi(data: dict) -> int | None:
    info = data.get("device_info")
    return info.rssi if info else None


def _overheated(data: dict) -> str | None:
    info = data.get("device_info")
    if info is None:
        return None
    return "Yes" if info.overheated else "No"


def _firmware_version(data: dict) -> str | None:
    info = data.get("device_info")
    return info.fw_ver if info else None


def _ssid(data: dict) -> str | None:
    info = data.get("device_info")
    return info.ssid if info else None


SENSOR_DESCRIPTIONS: tuple[TapoSensorDescription, ...] = (
    TapoSensorDescription(
        key="usage_today",
        name="Usage Today",
        icon="mdi:clock-outline",
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.TOTAL_INCREASING,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_usage_today,
    ),
    TapoSensorDescription(
        key="usage_past7",
        name="Usage Last 7 Days",
        icon="mdi:clock-outline",
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_usage_past7,
    ),
    TapoSensorDescription(
        key="usage_past30",
        name="Usage Last 30 Days",
        icon="mdi:clock-outline",
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_usage_past30,
    ),
    TapoSensorDescription(
        key="on_time",
        name="Current Session On Time",
        icon="mdi:timer-outline",
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_on_time,
    ),
    TapoSensorDescription(
        key="signal_level",
        name="Signal Level",
        icon="mdi:wifi",
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_signal_level,
    ),
    TapoSensorDescription(
        key="rssi",
        name="RSSI",
        icon="mdi:wifi-strength-2",
        device_class=SensorDeviceClass.SIGNAL_STRENGTH,
        native_unit_of_measurement=SIGNAL_STRENGTH_DECIBELS_MILLIWATT,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_rssi,
    ),
    TapoSensorDescription(
        key="overheated",
        name="Overheated",
        icon="mdi:thermometer-alert",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_overheated,
    ),
    TapoSensorDescription(
        key="firmware_version",
        name="Firmware Version",
        icon="mdi:information-outline",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_firmware_version,
    ),
    TapoSensorDescription(
        key="ssid",
        name="Wi-Fi Network",
        icon="mdi:wifi-settings",
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=_ssid,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    coordinator: TapoL530Coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        TapoL530Sensor(coordinator, entry, desc) for desc in SENSOR_DESCRIPTIONS
    )


class TapoL530Sensor(CoordinatorEntity[TapoL530Coordinator], SensorEntity):
    """A sensor for the Tapo L530."""

    _attr_has_entity_name = True

    def __init__(
        self,
        coordinator: TapoL530Coordinator,
        entry: ConfigEntry,
        description: TapoSensorDescription,
    ) -> None:
        super().__init__(coordinator)
        self.entity_description = description
        self._attr_unique_id = f"{entry.entry_id}_{description.key}"
        self._entry = entry

    @property
    def device_info(self) -> DeviceInfo:
        info = self.coordinator.data.get("device_info") if self.coordinator.data else None
        return DeviceInfo(
            identifiers={(DOMAIN, self._entry.entry_id)},
            name=info.nickname if info else "Tapo L530",
            manufacturer="TP-Link",
            model=info.model if info else "L530",
            sw_version=info.fw_ver if info else None,
        )

    @property
    def native_value(self) -> Any:
        if self.coordinator.data is None:
            return None
        return self.entity_description.value_fn(self.coordinator.data)
