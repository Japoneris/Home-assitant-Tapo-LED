# Tapo L530 — Home Assistant Custom Integration

Local control and monitoring for the **TP-Link Tapo L530 Color Smart Bulb** in Home Assistant.

- Full color control (RGB + white/warm color temperature)
- 9 diagnostic sensors (usage, signal, firmware, …)
- Built-in scheduler (auto on/off)
- Optional custom Lovelace card

---

## Requirements

- Home Assistant 2023.x or later
- TP-Link Tapo account (email + password)
- L530 bulb on the **same local network** as Home Assistant
- A **static/reserved IP** for the bulb (recommended)

---

## Installation

### Option A — Manual

1. Copy the integration folder into your HA config directory:

   ```
   /config/custom_components/tapo_l530/
   ```

   Your file tree should look like:

   ```
   config/
   └── custom_components/
       └── tapo_l530/
           ├── __init__.py
           ├── manifest.json
           ├── const.py
           ├── config_flow.py
           ├── coordinator.py
           ├── light.py
           ├── sensor.py
           ├── services.yaml
           └── strings.json
   ```

2. Restart Home Assistant.

### Option B — HACS (custom repository)

**TODO**: The app is not yet registered !!!

1. In HACS → **Custom repositories**, add this repository URL and select **Integration**.
2. Install **Tapo L530 Color Bulb**.
3. Restart Home Assistant.

---

## Setup

1. Go to **Settings → Devices & Services → Add Integration**.
2. Search for **Tapo L530**.
3. Fill in the form:

   | Field | Description |
   |-------|-------------|
   | Tapo Username | Your TP-Link account email |
   | Tapo Password | Your TP-Link account password |
   | Bulb IP Address | Local IP of the L530 (e.g. `192.168.1.39`) |
   | Poll Interval | How often to refresh state in seconds (default: 30) |

4. Click **Submit**. HA will test the connection before saving.

---

## Entities

### Light — `light.<device_name>`

| Feature | Detail |
|---------|--------|
| On / Off | Toggle power |
| Brightness | 0–255 (mapped to 1–100% on device) |
| RGB color | Hue 0–360°, Saturation 0–100% |
| Color temperature | 2500 K (warm) – 6500 K (cool) |

The color mode switches automatically: **HS** when a color is selected, **COLOR_TEMP** when in white mode.

### Sensors — diagnostic

| Entity | Unit | Notes |
|--------|------|-------|
| Usage Today | min | Resets daily |
| Usage Last 7 Days | min | Rolling window |
| Usage Last 30 Days | min | Rolling window |
| Current Session On Time | min | Since last power-on |
| Signal Level | — | Qualitative Wi-Fi level |
| RSSI | dBm | Raw signal strength |
| Overheated | — | Boolean flag |
| Firmware Version | — | Device firmware string |
| Wi-Fi Network | — | SSID the bulb is connected to |

---

## Options

After setup, click **Configure** on the integration card to adjust:

- **Poll interval** (5–3600 s)
- **Schedule** — enable and set Turn ON / Turn OFF times (HH:MM, 24-hour)

---

## Service: `tapo_l530.set_schedule`

Programmatically enable or update the auto on/off schedule.

```yaml
service: tapo_l530.set_schedule
data:
  enabled: true
  on_time: "07:30"
  off_time: "23:00"
```

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `enabled` | boolean | yes | Enable or disable the schedule |
| `on_time` | string | no | Turn-on time, `HH:MM` 24-hour |
| `off_time` | string | no | Turn-off time, `HH:MM` 24-hour |

The schedule survives HA restarts. The bulb is polled every 60 seconds against the configured times.

---

## Custom Lovelace Card (optional)

A custom card (`www/tapo-l530-card.js`) provides a rich UI with color wheel, temperature strip, brightness slider, usage stats, and a schedule editor.

### Install the card

1. Copy `www/tapo-l530-card.js` to `/config/www/`.

2. Register it in HA:
   **Settings → Dashboards → Resources → Add**
   - URL: `/local/tapo-l530-card.js`
   - Type: **JavaScript module**

3. Add the card to any dashboard via the raw config editor:

   ```yaml
   type: custom:tapo-l530-card
   entity: light.tapo_l530       # adjust to your actual entity_id
   name_prefix: tapo_l530        # must match your sensor entity prefix
   ```

### Card layout

```
┌─────────────────────────────────────┐
│  💡 Tapo L530              [ON/OFF] │
│  [  Color  ] [  White  ]            │
│                                     │
│  Color tab:  HS color wheel         │
│              Brightness slider      │
│                                     │
│  White tab:  Warm ──●──── Cool      │
│              (2500 K – 6500 K)      │
│              Brightness slider      │
├─────────────────────────────────────┤
│  Stats                              │
│  Today · 7d · 30d · Session         │
│  RSSI · Wi-Fi SSID                  │
├─────────────────────────────────────┤
│  Schedule  [ON/OFF]                 │
│  Turn ON [07:00]  Turn OFF [23:00]  │
│  [ Apply Schedule ]                 │
└─────────────────────────────────────┘
```

- Dragging the color wheel or temperature strip debounces calls to avoid spamming the device.
- The active tab auto-switches to match the bulb's current color mode.
- The **Apply Schedule** button calls `tapo_l530.set_schedule`.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| "Cannot connect" during setup | Verify the IP and that the bulb is reachable from HA (`ping <ip>`) |
| Entity unavailable | Check HA logs for connection errors; confirm credentials are correct |
| Color/brightness not updating | Reduce the poll interval in Options |
| Schedule not firing | Confirm HA server time zone is correct |

---

## Credits

- Device communication via [tapo-py](https://github.com/mihai-dinculescu/tapo/tree/main/tapo-py)
