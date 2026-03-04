"""Constants for the Tapo L530 integration."""

DOMAIN = "tapo_l530"

CONF_IP_ADDRESS = "ip_address"
CONF_USERNAME = "username"
CONF_PASSWORD = "password"
CONF_SCAN_INTERVAL = "scan_interval"

DEFAULT_SCAN_INTERVAL = 30  # seconds

# Schedule config keys
CONF_SCHEDULE_ON_TIME = "schedule_on_time"
CONF_SCHEDULE_OFF_TIME = "schedule_off_time"
CONF_SCHEDULE_ENABLED = "schedule_enabled"

# Data keys stored in coordinator
DATA_DEVICE_INFO = "device_info"
DATA_DEVICE_USAGE = "device_usage"
