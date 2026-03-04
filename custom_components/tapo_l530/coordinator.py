"""DataUpdateCoordinator for Tapo L530."""
from __future__ import annotations

import asyncio
import logging
from datetime import timedelta, time as dt_time
from typing import Any

from tapo import ApiClient

from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import (
    CONF_IP_ADDRESS,
    CONF_PASSWORD,
    CONF_USERNAME,
    CONF_SCAN_INTERVAL,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
)

_LOGGER = logging.getLogger(__name__)


class TapoL530Coordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Coordinator that polls the Tapo L530 device."""

    def __init__(self, hass: HomeAssistant, entry) -> None:
        self.entry = entry
        self._username: str = entry.data[CONF_USERNAME]
        self._password: str = entry.data[CONF_PASSWORD]
        self._ip_address: str = entry.data[CONF_IP_ADDRESS]
        self._device = None
        self._client = None

        # Schedule state (stored in memory; persisted via options)
        options = entry.options or {}
        self.schedule_enabled: bool = options.get("schedule_enabled", False)
        self.schedule_on_time: dt_time | None = self._parse_time(
            options.get("schedule_on_time")
        )
        self.schedule_off_time: dt_time | None = self._parse_time(
            options.get("schedule_off_time")
        )
        self._schedule_task: asyncio.Task | None = None
        self._consecutive_errors: int = 0

        scan_interval = entry.data.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL)

        super().__init__(
            hass,
            _LOGGER,
            name=DOMAIN,
            update_interval=timedelta(seconds=scan_interval),
        )

    @staticmethod
    def _parse_time(value: str | None) -> dt_time | None:
        if not value:
            return None
        try:
            h, m = value.split(":")
            return dt_time(int(h), int(m))
        except Exception:
            return None

    async def _connect(self):
        """Create a fresh authenticated connection."""
        self._client = ApiClient(self._username, self._password)
        self._device = await self._client.l530(self._ip_address)
        return self._device

    async def _get_device(self):
        if self._device is None:
            await self._connect()
        return self._device

    async def _execute(self, coro_fn):
        """Run coro_fn(device) with one automatic reconnect on session/network errors."""
        for attempt in range(2):
            try:
                device = await self._get_device()
                return await coro_fn(device)
            except Exception:
                self._device = None
                if attempt >= 1:
                    raise

    # How many consecutive poll failures before entities go "unavailable"
    _MAX_ERRORS = 3

    async def _async_update_data(self) -> dict[str, Any]:
        try:
            async def fetch(device):
                device_info = await device.get_device_info()
                device_usage = await device.get_device_usage()
                return {"device_info": device_info, "device_usage": device_usage}

            result = await self._execute(fetch)
            self._consecutive_errors = 0
            return result
        except Exception as err:
            self._consecutive_errors += 1
            if self._consecutive_errors <= self._MAX_ERRORS and self.data is not None:
                _LOGGER.warning(
                    "Tapo L530 unreachable (attempt %d/%d), keeping last state: %s",
                    self._consecutive_errors,
                    self._MAX_ERRORS,
                    err,
                )
                return self.data
            raise UpdateFailed(f"Error communicating with Tapo L530: {err}") from err

    # ------------------------------------------------------------------ #
    # Light control helpers                                                #
    # ------------------------------------------------------------------ #

    async def async_turn_on(self) -> None:
        await self._execute(lambda d: d.on())

    async def async_turn_off(self) -> None:
        await self._execute(lambda d: d.off())

    async def async_set(self, brightness=None, hue=None, saturation=None, color_temp=None) -> None:
        """Set multiple properties in one request."""
        async def op(device):
            builder = device.set()
            if brightness is not None:
                builder = builder.brightness(brightness)
            if hue is not None and saturation is not None:
                builder = builder.hue_saturation(hue, saturation)
            elif color_temp is not None:
                builder = builder.color_temperature(color_temp)
            await builder.send(device)

        await self._execute(op)

    # ------------------------------------------------------------------ #
    # Schedule                                                              #
    # ------------------------------------------------------------------ #

    async def async_set_schedule(
        self,
        enabled: bool,
        on_time: dt_time | None = None,
        off_time: dt_time | None = None,
    ) -> None:
        self.schedule_enabled = enabled
        self.schedule_on_time = on_time
        self.schedule_off_time = off_time

        if self._schedule_task and not self._schedule_task.done():
            self._schedule_task.cancel()
            self._schedule_task = None

        if enabled:
            self._schedule_task = self.hass.async_create_task(
                self._schedule_loop()
            )

        # Persist to options
        new_options = dict(self.entry.options or {})
        new_options["schedule_enabled"] = enabled
        new_options["schedule_on_time"] = (
            f"{on_time.hour:02d}:{on_time.minute:02d}" if on_time else None
        )
        new_options["schedule_off_time"] = (
            f"{off_time.hour:02d}:{off_time.minute:02d}" if off_time else None
        )
        self.hass.config_entries.async_update_entry(self.entry, options=new_options)

    async def _schedule_loop(self) -> None:
        """Background task that turns the bulb on/off based on schedule."""
        import datetime

        while True:
            now = datetime.datetime.now().time().replace(second=0, microsecond=0)

            if (
                self.schedule_on_time
                and now.hour == self.schedule_on_time.hour
                and now.minute == self.schedule_on_time.minute
            ):
                _LOGGER.debug("Schedule: turning ON")
                try:
                    await self.async_turn_on()
                    await self.async_refresh()
                except Exception as err:
                    _LOGGER.error("Schedule ON error: %s", err)

            if (
                self.schedule_off_time
                and now.hour == self.schedule_off_time.hour
                and now.minute == self.schedule_off_time.minute
            ):
                _LOGGER.debug("Schedule: turning OFF")
                try:
                    await self.async_turn_off()
                    await self.async_refresh()
                except Exception as err:
                    _LOGGER.error("Schedule OFF error: %s", err)

            # Sleep until next minute
            await asyncio.sleep(60)
