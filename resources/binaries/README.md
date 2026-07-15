# Bundled Binary Placeholder

This MVP asks users to select their local `adb.exe` and `scrcpy.exe` paths.

Future packaged builds can place vetted Windows binaries under:

- `resources/binaries/adb/`
- `resources/binaries/scrcpy/`

When bundled binaries are added, update the settings bootstrap logic to prefer
the bundled paths only after validating the files exist and are executable.
