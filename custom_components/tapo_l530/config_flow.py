"""Config flow for Tapo L530 integration."""
from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol

from tapo import ApiClient

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.data_entry_flow import FlowResult

from .const import (
    CONF_IP_ADDRESS,
    CONF_PASSWORD,
    CONF_SCAN_INTERVAL,
    CONF_USERNAME,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
)

_LOGGER = logging.getLogger(__name__)

STEP_USER_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_USERNAME): str,
        vol.Required(CONF_PASSWORD): str,
        vol.Required(CONF_IP_ADDRESS): str,
        vol.Optional(CONF_SCAN_INTERVAL, default=DEFAULT_SCAN_INTERVAL): vol.All(
            int, vol.Range(min=5, max=3600)
        ),
    }
)

OPTIONS_SCHEMA = vol.Schema(
    {
        vol.Optional(CONF_SCAN_INTERVAL, default=DEFAULT_SCAN_INTERVAL): vol.All(
            int, vol.Range(min=5, max=3600)
        ),
        vol.Optional("schedule_enabled", default=False): bool,
        vol.Optional("schedule_on_time", default=""): str,
        vol.Optional("schedule_off_time", default=""): str,
    }
)


class TapoL530ConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Tapo L530."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            try:
                client = ApiClient(user_input[CONF_USERNAME], user_input[CONF_PASSWORD])
                device = await client.l530(user_input[CONF_IP_ADDRESS])
                info = await device.get_device_info()
                title = info.nickname or f"Tapo L530 ({user_input[CONF_IP_ADDRESS]})"
            except Exception as err:
                _LOGGER.error("Cannot connect to Tapo L530: %s", err)
                errors["base"] = "cannot_connect"
            else:
                await self.async_set_unique_id(
                    user_input[CONF_IP_ADDRESS].replace(".", "_")
                )
                self._abort_if_unique_id_configured()
                return self.async_create_entry(title=title, data=user_input)

        return self.async_show_form(
            step_id="user", data_schema=STEP_USER_SCHEMA, errors=errors
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return TapoL530OptionsFlow()


class TapoL530OptionsFlow(config_entries.OptionsFlow):
    """Handle options for Tapo L530 (schedule + scan interval)."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> FlowResult:
        errors: dict[str, str] = {}

        if user_input is not None:
            on_time = user_input.get("schedule_on_time", "").strip()
            off_time = user_input.get("schedule_off_time", "").strip()

            # Validate HH:MM format
            for label, val in [("on", on_time), ("off", off_time)]:
                if val:
                    parts = val.split(":")
                    if (
                        len(parts) != 2
                        or not parts[0].isdigit()
                        or not parts[1].isdigit()
                        or not (0 <= int(parts[0]) <= 23)
                        or not (0 <= int(parts[1]) <= 59)
                    ):
                        errors[f"schedule_{label}_time"] = "invalid_time_format"

            if not errors:
                return self.async_create_entry(title="", data=user_input)

        options = self.config_entry.options or {}
        schema = vol.Schema(
            {
                vol.Optional(
                    CONF_SCAN_INTERVAL,
                    default=options.get(CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL),
                ): vol.All(int, vol.Range(min=5, max=3600)),
                vol.Optional(
                    "schedule_enabled",
                    default=options.get("schedule_enabled", False),
                ): bool,
                vol.Optional(
                    "schedule_on_time",
                    default=options.get("schedule_on_time", ""),
                ): str,
                vol.Optional(
                    "schedule_off_time",
                    default=options.get("schedule_off_time", ""),
                ): str,
            }
        )

        return self.async_show_form(
            step_id="init", data_schema=schema, errors=errors
        )
