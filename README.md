# PrintFarmButton
NOTE: This is a fork of Spencer's original PrintFarmButton project.
If you are looking to deloy to your farm visit his project directly: https://github.com/spuder/PrintFarmButton 

![PrintFarmButton](images/button_blue.png)

### Main Differences: ###
**1)** Warming / Heat Soak function for materials other than PLA/TPU.<br />
In the PrintFarmButton GUI you can now set a heat soak time, default is 15 minutes.<br />
**2)** GUI Hanging/Freezeing with 5+ Printers.  <br />
This was a buffer overload issue due to the response size being larger than 8kb, fixed.<br />
**3)** Friendly URLs — open the button as `<printer>-pfb.local` instead of only the MAC hostname.<br />
It was requiring a spreadsheet to keep track, this now simplifies managing your button as the name is bound to your printer's name.<br />
**4)** Web UI login — password-protected GUI with a known device default password.<br />
The deafault user/pass structure is explained below, how to know your password and then update it in the GUI.<br />
**5)** Wifi Diagnostics added to GUI<br />
Signal strength in both an indicator ▂▄▆█ and dBm displayed, along with WiFi Channel and Band.<br />
**6)** Post-print cool-down for heat-soaked jobs.<br />
When a print that heat-soaked finishes, the button holds a cool-down state (purple/white pulse) before showing purple. Set the max time and an optional bed/chamber temperature threshold in the GUI.

### Printago States:  
🟦 - Idle  
🟦 ⬜ - Downloading / Starting (blue/white pulse)  
🟧 - Warming / heat soak (tap to skip)  
🟪 ⬜ - Cool-down (purple/white pulse) — heat-soaked print finished, waiting to cool  
🟪 - Finished / Waiting for bed clear  
🟩 - Printing  
🟥 - Error

### Heat soak (machine start G-code)

![Heat-Soak](images/heat_soak.png)

Add this to your **printer machine start G-code** (Bambu Studio / Orca → Printer settings → Machine start G-code), after the bed reaches temperature.

Use `M400 U1` (wait for Resume), **not** `M400 S900` (timed dwell). Only a Resume pause can be skipped from the farm button.

There is **no timed wait in G-code** — the printer pauses until Resume. Soak duration is set on the button web UI (**Heat soak (minutes)**, default 15). Tap to skip early. Printago may show `0300-8013` (“paused by the user”); that is expected, not a fault.

PLA and TPU skip the pause; all other filaments (PETG, ABS, ASA, PC, etc.) heat-soak.

**Find**
```gcode
M190 S[bed_temperature_initial_layer_single] ; wait for bed temp
```
**Add Below**
```gcode
;===== Jaeitee PrintFarmButton Bed Heat Soak =====
; M400 U1 = wait for Resume (button tap, Printago, or printer UI).
; PrintFarmButton shows orange, auto-resumes after Heat soak (minutes), or skip early with a tap.
; M106 P3 S0 = chamber/exhaust fan off for non-PLA/TPU (keeps heat in during soak; resets after resume).
{if filament_type[initial_extruder]!="PLA" && filament_type[initial_extruder]!="TPU"}
M140 S[bed_temperature_initial_layer_single] ; hold bed at initial-layer temp
M106 P3 S0 ; chamber fan off during soak
M400 U1 ; heat soak — resume to continue
M106 P3 S0 ; chamber fan off after resume (stock filament start may raise it again later)
{endif}
;===== Jaeitee PrintFarmButton Bed Heat Soak =====
```

**How it works with the button**

1. Non-PLA/TPU job starts → bed heats → printer pauses on `M400 U1`
2. Button shows 🟧 orange (warming); chamber fan is forced off (`M106 P3 S0`) for the soak
3. **Tap** the button to skip the soak and continue the print, **or** wait for **Heat soak (minutes)** and the button auto-sends Resume
4. Print continues → chamber fan is set to 0 again on resume → button shows 🟩 green

If the chamber fan still jumps to 100% later in the start sequence, check **Filament → Advanced → Filament start G-code** (e.g. Generic PETG sets `M106 P3 S255` when bed > 80°C) — that can override the soak block.

### Cool-down (after print)

When a print that **heat-soaked** finishes, the button enters a **cool-down** state instead of going straight to purple. The LED pulses at the same cadence as the finished-purple state, but alternates **purple → white → purple → white**. This is a local, advisory state only — you can still tap the button to mark the bed clear at any time.

Configure it in the web UI (Printago group):

- **Cool-down (minutes)** — maximum wait before the button shows purple (default 60).
- **Cool-down temp (°C)** — temperature threshold for ending cool-down early (default 45).
- **Cool-down: wait for bed temp** — end cool-down once the bed is at/below the threshold.
- **Cool-down: wait for chamber temp** — end cool-down once the chamber is at/below the threshold.

Cool-down ends when **either** the max time elapses **or** the selected temperature gate is satisfied (whichever comes first):

- If only **bed** is checked → wait for bed temp.
- If only **chamber** is checked → wait for chamber temp.
- If **both** are checked → both must be at/below the threshold.
- If the printer does not report a chamber temperature, the chamber selection is ignored.

Temperatures come from Printago's live MQTT telemetry (no extra polling). Only jobs that heat-soaked (non-PLA/TPU) trigger cool-down; PLA/TPU prints go straight to purple.

### Friendly URLs

Each button still has its stable ESPHome hostname:

`http://printfarmbutton-<mac>.local`

Once a Printago printer is selected, it also advertises a second mDNS name from that printer’s name, for example:

`http://printer1-pfb.local`

The slug is lowercased and sanitized; `-pfb` is appended. Both addresses point at the same device. Use the MAC hostname for flashing/OTA if the printer name changes or no printer is selected yet.

### Default Password and Login

The web UI and REST API require HTTP Basic auth.

- **Username:** `admin`
- **Default password:** `pfb-<last6hex>` — the same last 6 characters of the MAC as in `printfarmbutton-<mac>.local`  
  Example: hostname `printfarmbutton-7cb994.local` → password `pfb-7cb994`

Change the password in the **Security** group on the web UI. Use **Reveal Web UI Password** if you need to see the current value. Clearing the password field falls back to the device default. Web-UI OTA needs these credentials; native ESPHome OTA does not.

**Flashing Firmware**
Open the flash.html file in your browser and follow the onscreen options/instructions.
