# Phone Control

Phone Control is a Windows desktop MVP for controlling an Android phone from a PC over USB. It uses Electron, React, TypeScript, Vite, ADB, and scrcpy.

The phone screen opens in an external scrcpy window. Use that window to click, drag, scroll, and type on the Android device from the PC. The Electron app manages setup, USB device detection, launch/stop controls, input-mode settings, Android shortcut buttons, and diagnostic logs.

## Requirements

- Windows 10 or newer
- Node.js 20 or newer
- Android Platform Tools with `adb.exe`
- scrcpy for Windows with `scrcpy.exe`
- Android device with Developer Options and USB debugging enabled

`adb` and `scrcpy` do not need to be on `PATH`. Select both executable paths in the app during setup.

## Development

```powershell
npm install
npm run dev
```

## Verification

```powershell
npm run lint
npm run test:run
npm run build
npm run dist:win
```

Windows installer artifacts are written to `release/`.

## USB Connection Flow

1. Enable Developer Options and USB debugging on the Android device.
2. Connect the phone to the PC with a USB cable.
3. Accept the USB debugging authorization prompt on the phone.
4. In Phone Control, open USB Connection and run detect.
5. The app selects the first authorized USB device and opens the Control screen.
6. Start the control window for the selected USB serial.
7. Use the external scrcpy window for live mouse and keyboard control.

Phone Control does not provide in-app wireless ADB pairing or wireless connect commands.

## Xiaomi / Redmi Input Fix

If the phone screen mirrors but mouse clicks, typing, or Android navigation commands do not work, Android may be blocking injected input events. This is common on Xiaomi/Redmi devices.

On the phone, enable:

```text
Developer options > USB debugging (Security Settings)
```

Then reboot the phone, reconnect the USB cable, and restart the control window. Phone Control defaults to scrcpy UHID keyboard input and SDK mouse input for precise scroll/click behavior. If a phone blocks SDK mouse input, switch Mouse input to UHID and restart the control window.

## Bundled Binaries Later

This MVP stores user-selected executable paths. Future packaged builds can add vetted Windows binaries under:

- `resources/binaries/adb/`
- `resources/binaries/scrcpy/`

The app should only prefer bundled binaries after checking they exist and can run.

## Security Notes

- Electron uses `contextIsolation: true` and `nodeIntegration: false`.
- Renderer code receives a typed preload API only.
- IPC inputs are validated before commands run.
- Commands use `child_process.spawn` with argument arrays.
- The app does not run shell-interpolated ADB or scrcpy commands.
- Control commands only accept USB-connected device serials.

## Current MVP Limitations

- The phone display and direct mouse/keyboard interaction happen in an external scrcpy window, not embedded inside Electron.
- Installers are unsigned.
- No custom Android companion app is included.
- Diagnostic logs are local and intentionally lightweight.
