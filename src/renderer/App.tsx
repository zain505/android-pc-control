import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Cog,
  FileText,
  Home,
  Layers,
  MonitorSmartphone,
  Play,
  Power,
  RefreshCcw,
  RotateCw,
  Save,
  Settings,
  Smartphone,
  Square,
  Sun,
  Usb,
  Volume1,
  Volume2,
  XCircle
} from 'lucide-react';
import type {
  AndroidDevice,
  AndroidNavAction,
  AppSettings,
  DiagnosticLogEntry,
  Result,
  ScrcpyInputMode,
  ScrcpyOptions,
  ScrcpyStatus,
  ToolAvailability,
  ToolStatus
} from '../shared/types';

type Screen = 'welcome' | 'usb' | 'devices' | 'control' | 'settings' | 'logs';
type NoticeKind = 'success' | 'error' | 'info';

interface Notice {
  kind: NoticeKind;
  text: string;
}

const api = window.phoneControl;

const EMPTY_TOOL_STATUS: ToolStatus = {
  adb: { configured: false, available: false },
  scrcpy: { configured: false, available: false }
};

const DEFAULT_SETTINGS: AppSettings = {
  adbPath: '',
  scrcpyPath: '',
  rememberedDevices: [],
  defaultScrcpyOptions: {
    maxSize: 1080,
    bitRateMbps: 8,
    maxFps: 60,
    videoBufferMs: 50,
    rotation: undefined,
    keyboardMode: 'uhid',
    mouseMode: 'sdk',
    fullscreen: false,
    stayAwake: true
  }
};

export function App(): JSX.Element {
  const [activeScreen, setActiveScreen] = useState<Screen>('welcome');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [toolStatus, setToolStatus] = useState<ToolStatus>(EMPTY_TOOL_STATUS);
  const [devices, setDevices] = useState<AndroidDevice[]>([]);
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>([]);
  const [scrcpyStatus, setScrcpyStatus] = useState<ScrcpyStatus>({ running: false });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [deviceLoading, setDeviceLoading] = useState(false);
  const [controlSerial, setControlSerial] = useState('');

  const loadSettings = useCallback(async () => {
    setSettings(await api.settings.get());
  }, []);

  const refreshTools = useCallback(async () => {
    setToolStatus(await api.tools.status());
  }, []);

  const refreshDevices = useCallback(async () => {
    setDeviceLoading(true);
    const result = await api.devices.list();
    setDeviceLoading(false);

    if (result.ok) {
      setDevices(result.data);
      setSettings(await api.settings.get());
      setNotice({ kind: 'success', text: `Found ${usbDevices(result.data).length} USB device(s).` });
      return;
    }

    setNotice({ kind: 'error', text: mergeError(result) });
  }, []);

  useEffect(() => {
    void loadSettings();
    void refreshTools();
    void api.control.getScrcpyStatus().then(setScrcpyStatus);
    void api.logs.list().then(setLogs);

    const offLog = api.logs.onEntry((entry) => {
      setLogs((current) => [entry, ...current].slice(0, 500));
    });
    const offStatus = api.logs.onScrcpyStatus(setScrcpyStatus);
    return () => {
      offLog();
      offStatus();
    };
  }, [loadSettings, refreshTools]);

  const visibleDevices = useMemo(() => usbDevices(devices), [devices]);
  const usableDevices = useMemo(() => visibleDevices.filter((device) => device.state === 'device'), [visibleDevices]);
  const visibleRememberedDevices = useMemo(
    () => settings.rememberedDevices.filter((device) => device.connectionType === 'usb'),
    [settings.rememberedDevices]
  );

  const connectUsbDevice = useCallback(async (): Promise<void> => {
    setDeviceLoading(true);
    const result = await api.devices.list();
    setDeviceLoading(false);

    if (!result.ok) {
      setNotice({ kind: 'error', text: mergeError(result) });
      return;
    }

    setDevices(result.data);
    setSettings(await api.settings.get());

    const detectedUsbDevices = usbDevices(result.data);
    const authorizedUsbDevices = detectedUsbDevices.filter((device) => device.state === 'device');
    if (authorizedUsbDevices.length > 0) {
      const selectedDevice = authorizedUsbDevices[0];
      setControlSerial(selectedDevice.serial);
      setActiveScreen('control');
      setNotice({ kind: 'success', text: `Selected ${selectedDevice.name}.` });
      return;
    }

    if (detectedUsbDevices.some((device) => device.state === 'unauthorized')) {
      setNotice({
        kind: 'error',
        text: 'USB device is unauthorized. Unlock the phone and allow USB debugging, then try again.'
      });
      return;
    }

    setNotice({ kind: 'error', text: 'No USB device detected.' });
  }, []);

  const handleSettingsResult = async (result: Result<AppSettings>): Promise<void> => {
    if (!result.ok) {
      setNotice({ kind: 'error', text: mergeError(result) });
      return;
    }

    setSettings(result.data);
    await refreshTools();
    setNotice({ kind: 'success', text: 'Settings saved.' });
  };

  const navItems: Array<{ id: Screen; label: string; icon: JSX.Element }> = [
    { id: 'welcome', label: 'Setup', icon: <Home size={18} /> },
    { id: 'usb', label: 'USB', icon: <Usb size={18} /> },
    { id: 'devices', label: 'Devices', icon: <Smartphone size={18} /> },
    { id: 'control', label: 'Control', icon: <MonitorSmartphone size={18} /> },
    { id: 'settings', label: 'Settings', icon: <Cog size={18} /> },
    { id: 'logs', label: 'Logs', icon: <FileText size={18} /> }
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <MonitorSmartphone size={22} />
          </div>
          <div>
            <h1>Phone Control</h1>
            <p>Windows MVP</p>
          </div>
        </div>

        <nav className="nav-list" aria-label="Application screens">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-button ${activeScreen === item.id ? 'active' : ''}`}
              onClick={() => setActiveScreen(item.id)}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
              <ChevronRight size={16} />
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <ToolPill label="ADB" tool={toolStatus.adb} />
          <ToolPill label="scrcpy" tool={toolStatus.scrcpy} />
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Local USB</p>
            <h2>{screenTitle(activeScreen)}</h2>
          </div>
          <div className="topbar-actions">
            <StatusBadge status={scrcpyStatus.running ? 'running' : 'idle'} />
            <button className="icon-button" onClick={refreshTools} title="Refresh tool status" type="button">
              <RefreshCcw size={18} />
            </button>
          </div>
        </header>

        {notice ? <NoticeBanner notice={notice} onDismiss={() => setNotice(null)} /> : null}

        {activeScreen === 'welcome' ? (
          <WelcomeScreen
            settings={settings}
            toolStatus={toolStatus}
            onSelectAdb={() => handleSettingsResultFromPromise(api.settings.selectAdbPath(), handleSettingsResult)}
            onSelectScrcpy={() =>
              handleSettingsResultFromPromise(api.settings.selectScrcpyPath(), handleSettingsResult)
            }
            onOpenUsb={() => setActiveScreen('usb')}
            onOpenDevices={() => setActiveScreen('devices')}
          />
        ) : null}

        {activeScreen === 'usb' ? (
          <UsbConnectionScreen loading={deviceLoading} onConnectUsb={connectUsbDevice} />
        ) : null}

        {activeScreen === 'devices' ? (
          <ConnectedDevicesScreen
            devices={visibleDevices}
            rememberedDevices={visibleRememberedDevices}
            loading={deviceLoading}
            onRefresh={refreshDevices}
            onControl={(serial) => {
              setControlSerial(serial);
              setActiveScreen('control');
              setNotice({ kind: 'info', text: `Selected ${serial}.` });
            }}
          />
        ) : null}

        {activeScreen === 'control' ? (
          <ControlPanelScreen
            devices={usableDevices}
            selectedSerial={controlSerial}
            onSelectedSerialChange={setControlSerial}
            defaultOptions={settings.defaultScrcpyOptions}
            status={scrcpyStatus}
            logs={logs}
            onStart={api.control.startScrcpy}
            onStop={api.control.stopScrcpy}
            onNavigate={api.control.sendNavigation}
            setNotice={setNotice}
          />
        ) : null}

        {activeScreen === 'settings' ? (
          <SettingsScreen
            settings={settings}
            toolStatus={toolStatus}
            onSave={async (update) => handleSettingsResult(await api.settings.update(update))}
            onSelectAdb={() => handleSettingsResultFromPromise(api.settings.selectAdbPath(), handleSettingsResult)}
            onSelectScrcpy={() =>
              handleSettingsResultFromPromise(api.settings.selectScrcpyPath(), handleSettingsResult)
            }
          />
        ) : null}

        {activeScreen === 'logs' ? (
          <LogsPanel
            logs={logs}
            onClear={async () => {
              await api.logs.clear();
              setLogs([]);
            }}
          />
        ) : null}
      </main>
    </div>
  );
}

function WelcomeScreen({
  settings,
  toolStatus,
  onSelectAdb,
  onSelectScrcpy,
  onOpenUsb,
  onOpenDevices
}: {
  settings: AppSettings;
  toolStatus: ToolStatus;
  onSelectAdb: () => void;
  onSelectScrcpy: () => void;
  onOpenUsb: () => void;
  onOpenDevices: () => void;
}): JSX.Element {
  return (
    <section className="screen-grid two-column">
      <div className="panel setup-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Setup</p>
            <h3>Local tools</h3>
          </div>
          <Settings size={22} />
        </div>
        <ToolRow label="ADB" tool={toolStatus.adb} path={settings.adbPath} onSelect={onSelectAdb} />
        <ToolRow label="scrcpy" tool={toolStatus.scrcpy} path={settings.scrcpyPath} onSelect={onSelectScrcpy} />
      </div>

      <div className="panel action-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Start</p>
            <h3>Device workflow</h3>
          </div>
          <Activity size={22} />
        </div>
        <div className="quick-actions">
          <button className="primary-button" onClick={onOpenUsb} type="button">
            <Usb size={18} />
            Connect USB device
          </button>
          <button className="secondary-button" onClick={onOpenDevices} type="button">
            <Usb size={18} />
            View USB devices
          </button>
        </div>
      </div>
    </section>
  );
}

function UsbConnectionScreen({
  loading,
  onConnectUsb
}: {
  loading: boolean;
  onConnectUsb: () => Promise<void>;
}): JSX.Element {
  return (
    <section className="panel form-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">USB debugging</p>
          <h3>USB connection</h3>
        </div>
        <Usb size={22} />
      </div>

      <div className="usb-connection-layout">
        <div className="usb-connection-icon">
          <Usb size={44} />
        </div>
        <div className="usb-connection-details">
          <div>
            <p className="eyebrow">ADB devices -l</p>
            <h4>Detect USB device</h4>
          </div>
          <div className="usb-status">
            <strong>Ready</strong>
            <span>Authorize USB debugging on the phone, then detect the device.</span>
          </div>
          <button className="primary-button" disabled={loading} onClick={onConnectUsb} type="button">
            <RefreshCcw size={18} />
            {loading ? 'Detecting...' : 'Detect and select'}
          </button>
        </div>
      </div>
    </section>
  );
}

function ConnectedDevicesScreen({
  devices,
  rememberedDevices,
  loading,
  onRefresh,
  onControl
}: {
  devices: AndroidDevice[];
  rememberedDevices: AppSettings['rememberedDevices'];
  loading: boolean;
  onRefresh: () => void;
  onControl: (serial: string) => void;
}): JSX.Element {
  return (
    <section className="screen-stack">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">ADB devices -l</p>
            <h3>Connected USB devices</h3>
          </div>
          <button className="secondary-button" onClick={onRefresh} type="button">
            <RefreshCcw size={18} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="device-list">
          {devices.length === 0 ? <EmptyState text="No USB devices detected yet." /> : null}
          {devices.map((device) => (
            <DeviceRow key={device.serial} device={device} onControl={onControl} />
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Local memory</p>
            <h3>Previously connected</h3>
          </div>
          <Smartphone size={22} />
        </div>
        <div className="remembered-grid">
          {rememberedDevices.length === 0 ? <EmptyState text="No remembered devices." /> : null}
          {rememberedDevices.map((device) => (
            <div className="remembered-item" key={device.serial}>
              <strong>{device.name}</strong>
              <span>{device.serial}</span>
              <small>{new Date(device.lastSeenAt).toLocaleString()}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ControlPanelScreen({
  devices,
  selectedSerial,
  onSelectedSerialChange,
  defaultOptions,
  status,
  logs,
  onStart,
  onStop,
  onNavigate,
  setNotice
}: {
  devices: AndroidDevice[];
  selectedSerial: string;
  onSelectedSerialChange: (serial: string) => void;
  defaultOptions: AppSettings['defaultScrcpyOptions'];
  status: ScrcpyStatus;
  logs: DiagnosticLogEntry[];
  onStart: (options: ScrcpyOptions) => Promise<Result<ScrcpyStatus>>;
  onStop: () => Promise<Result<ScrcpyStatus>>;
  onNavigate: (serial: string, action: AndroidNavAction) => Promise<Result<string>>;
  setNotice: (notice: Notice) => void;
}): JSX.Element {
  const [options, setOptions] = useState<AppSettings['defaultScrcpyOptions']>(defaultOptions);
  const [controlBusy, setControlBusy] = useState<'start' | 'restart' | 'stop' | null>(null);
  const serial = selectedSerial;

  useEffect(() => {
    if (!serial && devices[0]) {
      onSelectedSerialChange(devices[0].serial);
    }
  }, [devices, onSelectedSerialChange, serial]);

  useEffect(() => {
    if (!serial && status.running && status.serial && !isWifiSerial(status.serial)) {
      onSelectedSerialChange(status.serial);
    }
  }, [onSelectedSerialChange, serial, status.running, status.serial]);

  useEffect(() => {
    setOptions(defaultOptions);
  }, [defaultOptions]);

  const selectedDevice = devices.find((device) => device.serial === serial);
  const activeSessionSerial =
    status.serial && !isWifiSerial(status.serial) && !devices.some((device) => device.serial === status.serial)
      ? status.serial
      : undefined;
  const sessionMatchesSelection = Boolean(status.running && status.serial === serial);
  const runningKeyboardMode = status.options?.keyboardMode ?? 'uhid';
  const runningMouseMode = status.options?.mouseMode ?? 'sdk';
  const selectedKeyboardMode = options.keyboardMode ?? 'uhid';
  const selectedMouseMode = options.mouseMode ?? 'sdk';
  const runningVideoBufferMs = status.options?.videoBufferMs ?? 0;
  const selectedVideoBufferMs = options.videoBufferMs ?? 0;
  const inputModesChanged =
    sessionMatchesSelection &&
    (runningKeyboardMode !== selectedKeyboardMode || runningMouseMode !== selectedMouseMode);
  const videoBufferChanged = sessionMatchesSelection && runningVideoBufferMs !== selectedVideoBufferMs;
  const restartNeeded = inputModesChanged || videoBufferChanged;
  const restartNoticeText = [
    inputModesChanged
      ? `Input is ${formatInputMode(runningKeyboardMode, 'uhid')} keyboard / ${formatInputMode(
          runningMouseMode,
          'sdk'
        )} mouse.`
      : null,
    videoBufferChanged ? `Video buffer is ${formatVideoBuffer(runningVideoBufferMs)}.` : null
  ]
    .filter(Boolean)
    .join(' ');
  const inputPermissionWarning = useMemo(
    () => logs.find((entry) => isInputPermissionWarning(entry, serial || status.serial)),
    [logs, serial, status.serial]
  );

  const launch = async (message: string): Promise<boolean> => {
    if (!selectedDevice) {
      setNotice({ kind: 'error', text: 'Select a connected device first.' });
      return false;
    }

    const result = await onStart({
      serial: selectedDevice.serial,
      ...options,
      fullscreen: options.fullscreen,
      stayAwake: options.stayAwake
    });
    setNotice(result.ok ? { kind: 'success', text: message } : { kind: 'error', text: mergeError(result) });
    return result.ok;
  };

  const start = async (): Promise<void> => {
    setControlBusy('start');
    await launch('Control window started.');
    setControlBusy(null);
  };

  const restart = async (): Promise<void> => {
    if (!selectedDevice) {
      setNotice({ kind: 'error', text: 'Select a connected device first.' });
      return;
    }

    setControlBusy('restart');
    const stopResult = await onStop();
    if (!stopResult.ok) {
      setNotice({ kind: 'error', text: mergeError(stopResult) });
      setControlBusy(null);
      return;
    }

    await launch('Control window restarted with current options.');
    setControlBusy(null);
  };

  const stop = async (): Promise<void> => {
    setControlBusy('stop');
    const result = await onStop();
    setControlBusy(null);
    setNotice(
      result.ok
        ? { kind: 'success', text: result.message ?? 'scrcpy stopped.' }
        : { kind: 'error', text: mergeError(result) }
    );
  };

  const navigate = async (action: AndroidNavAction): Promise<void> => {
    if (!selectedDevice) {
      setNotice({ kind: 'error', text: 'Select a connected device first.' });
      return;
    }

    const result = await onNavigate(selectedDevice.serial, action);
    if (!result.ok) {
      setNotice({ kind: 'error', text: mergeError(result) });
    }
  };

  return (
    <section className="screen-grid control-grid">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Control window</p>
            <h3>Session</h3>
          </div>
          <StatusBadge status={status.running ? 'running' : 'idle'} />
        </div>

        <label className="full-width-label">
          Device
          <select value={serial} onChange={(event) => onSelectedSerialChange(event.target.value)}>
            <option value="">Select device</option>
            {devices.map((device) => (
              <option key={device.serial} value={device.serial}>
                {device.name} - {device.serial}
              </option>
            ))}
            {activeSessionSerial ? <option value={activeSessionSerial}>Active session - {activeSessionSerial}</option> : null}
          </select>
        </label>

        {selectedDevice ? <DeviceSummary device={selectedDevice} /> : <EmptyState text="Refresh devices first." />}
        {status.running ? <SessionSummary status={status} /> : null}
        {restartNeeded ? (
          <InlineAlert
            title="Restart needed"
            text={`${restartNoticeText} Restart to apply current options.`}
          />
        ) : null}
        {inputPermissionWarning ? <InputPermissionWarning /> : null}

        <div className="button-row">
          {restartNeeded ? (
            <button
              className="primary-button"
              disabled={!selectedDevice || controlBusy !== null}
              onClick={restart}
              type="button"
            >
              <RefreshCcw size={18} />
              {controlBusy === 'restart' ? 'Restarting...' : 'Restart with current options'}
            </button>
          ) : (
            <button
              className="primary-button"
              disabled={status.running || !selectedDevice || controlBusy !== null}
              onClick={start}
              type="button"
            >
              <Play size={18} />
              {controlBusy === 'start' ? 'Starting...' : 'Start control window'}
            </button>
          )}
          <button className="danger-button" disabled={!status.running || controlBusy !== null} onClick={stop} type="button">
            <Square size={18} />
            {controlBusy === 'stop' ? 'Stopping...' : 'Stop'}
          </button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">scrcpy</p>
            <h3>Options</h3>
          </div>
          <RotateCw size={22} />
        </div>
        <ScrcpyOptionsForm options={options} setOptions={setOptions} />
      </div>

      <div className="panel nav-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Android</p>
            <h3>Navigation</h3>
          </div>
          <Power size={22} />
        </div>
        <div className="nav-controls">
          <button disabled={!selectedDevice} title="Back" onClick={() => navigate('back')} type="button">
            <ArrowLeft size={17} />
            Back
          </button>
          <button disabled={!selectedDevice} title="Home" onClick={() => navigate('home')} type="button">
            <Home size={17} />
            Home
          </button>
          <button disabled={!selectedDevice} title="Recent apps" onClick={() => navigate('recents')} type="button">
            <Layers size={17} />
            Recents
          </button>
          <button disabled={!selectedDevice} title="Power" onClick={() => navigate('power')} type="button">
            <Power size={17} />
            Power
          </button>
          <button disabled={!selectedDevice} title="Wake" onClick={() => navigate('wake')} type="button">
            <Sun size={17} />
            Wake
          </button>
          <button disabled={!selectedDevice} title="Volume up" onClick={() => navigate('volumeUp')} type="button">
            <Volume2 size={17} />
            Vol +
          </button>
          <button disabled={!selectedDevice} title="Volume down" onClick={() => navigate('volumeDown')} type="button">
            <Volume1 size={17} />
            Vol -
          </button>
        </div>
      </div>
    </section>
  );
}

function SettingsScreen({
  settings,
  toolStatus,
  onSave,
  onSelectAdb,
  onSelectScrcpy
}: {
  settings: AppSettings;
  toolStatus: ToolStatus;
  onSave: (update: Partial<Pick<AppSettings, 'adbPath' | 'scrcpyPath' | 'defaultScrcpyOptions'>>) => Promise<void>;
  onSelectAdb: () => void;
  onSelectScrcpy: () => void;
}): JSX.Element {
  const [adbPath, setAdbPath] = useState(settings.adbPath);
  const [scrcpyPath, setScrcpyPath] = useState(settings.scrcpyPath);
  const [options, setOptions] = useState(settings.defaultScrcpyOptions);

  useEffect(() => {
    setAdbPath(settings.adbPath);
    setScrcpyPath(settings.scrcpyPath);
    setOptions(settings.defaultScrcpyOptions);
  }, [settings]);

  return (
    <section className="screen-stack">
      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Executables</p>
            <h3>Local paths</h3>
          </div>
          <Settings size={22} />
        </div>
        <div className="settings-path-grid">
          <label>
            adb.exe
            <input value={adbPath} onChange={(event) => setAdbPath(event.target.value)} spellCheck={false} />
          </label>
          <button className="secondary-button" onClick={onSelectAdb} type="button">
            Browse
          </button>
          <label>
            scrcpy.exe
            <input value={scrcpyPath} onChange={(event) => setScrcpyPath(event.target.value)} spellCheck={false} />
          </label>
          <button className="secondary-button" onClick={onSelectScrcpy} type="button">
            Browse
          </button>
        </div>
        <div className="tool-grid">
          <ToolPill label="ADB" tool={toolStatus.adb} />
          <ToolPill label="scrcpy" tool={toolStatus.scrcpy} />
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Defaults</p>
            <h3>scrcpy options</h3>
          </div>
          <Save size={22} />
        </div>
        <ScrcpyOptionsForm options={options} setOptions={setOptions} />
        <div className="button-row">
          <button
            className="primary-button"
            onClick={() => onSave({ adbPath, scrcpyPath, defaultScrcpyOptions: options })}
            type="button"
          >
            <Save size={18} />
            Save settings
          </button>
        </div>
      </div>
    </section>
  );
}

function LogsPanel({
  logs,
  onClear
}: {
  logs: DiagnosticLogEntry[];
  onClear: () => Promise<void>;
}): JSX.Element {
  return (
    <section className="panel logs-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Diagnostics</p>
          <h3>Recent events</h3>
        </div>
        <button className="secondary-button" onClick={onClear} type="button">
          Clear
        </button>
      </div>
      <div className="logs-table" role="table">
        {logs.length === 0 ? <EmptyState text="No diagnostic logs yet." /> : null}
        {logs.map((entry) => (
          <div className={`log-row ${entry.level}`} key={entry.id} role="row">
            <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
            <strong>{entry.scope}</strong>
            <p>{entry.message}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function ScrcpyOptionsForm({
  options,
  setOptions
}: {
  options: AppSettings['defaultScrcpyOptions'];
  setOptions: (options: AppSettings['defaultScrcpyOptions']) => void;
}): JSX.Element {
  return (
    <div className="form-grid compact">
      <label>
        Resolution cap
        <input
          inputMode="numeric"
          value={options.maxSize ?? ''}
          onChange={(event) => setOptions({ ...options, maxSize: optionalNumber(event.target.value) })}
        />
      </label>
      <label>
        Bitrate Mbps
        <input
          inputMode="numeric"
          value={options.bitRateMbps ?? ''}
          onChange={(event) => setOptions({ ...options, bitRateMbps: optionalNumber(event.target.value) })}
        />
      </label>
      <label>
        FPS cap
        <input
          inputMode="numeric"
          value={options.maxFps ?? ''}
          onChange={(event) => setOptions({ ...options, maxFps: optionalNumber(event.target.value) })}
        />
      </label>
      <label>
        Video buffer ms
        <input
          inputMode="numeric"
          min={0}
          max={1000}
          value={options.videoBufferMs ?? ''}
          onChange={(event) => setOptions({ ...options, videoBufferMs: optionalNumber(event.target.value) })}
        />
      </label>
      <label>
        Rotation
        <select
          value={options.rotation ?? 'auto'}
          onChange={(event) =>
            setOptions({
              ...options,
              rotation: event.target.value === 'auto' ? undefined : (Number(event.target.value) as 0 | 1 | 2 | 3)
            })
          }
        >
          <option value="auto">Auto</option>
          <option value={0}>0 deg</option>
          <option value={1}>90 deg</option>
          <option value={2}>180 deg</option>
          <option value={3}>270 deg</option>
        </select>
      </label>
      <label>
        Keyboard input
        <select
          value={options.keyboardMode ?? 'uhid'}
          onChange={(event) => setOptions({ ...options, keyboardMode: event.target.value as ScrcpyInputMode })}
        >
          <option value="sdk">SDK</option>
          <option value="uhid">UHID</option>
        </select>
      </label>
      <label>
        Mouse input
        <select
          value={options.mouseMode ?? 'sdk'}
          onChange={(event) => setOptions({ ...options, mouseMode: event.target.value as ScrcpyInputMode })}
        >
          <option value="sdk">SDK</option>
          <option value="uhid">UHID</option>
        </select>
        <span className="field-hint">SDK keeps scroll and clicks precise. UHID is a compatibility fallback.</span>
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={options.fullscreen}
          onChange={(event) => setOptions({ ...options, fullscreen: event.target.checked })}
        />
        Fullscreen
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={options.stayAwake}
          onChange={(event) => setOptions({ ...options, stayAwake: event.target.checked })}
        />
        Stay awake
      </label>
    </div>
  );
}

function DeviceRow({
  device,
  onControl
}: {
  device: AndroidDevice;
  onControl: (serial: string) => void;
}): JSX.Element {
  return (
    <div className="device-row">
      <div className="device-icon">
        <Usb size={20} />
      </div>
      <div className="device-main">
        <strong>{device.name}</strong>
        <span>{device.serial}</span>
      </div>
      <StateTag state={device.state} />
      <button
        className="secondary-button"
        disabled={device.state !== 'device'}
        onClick={() => onControl(device.serial)}
        type="button"
      >
        Control
      </button>
    </div>
  );
}

function DeviceSummary({ device }: { device: AndroidDevice }): JSX.Element {
  return (
    <div className="device-summary">
      <div>
        <span>Name</span>
        <strong>{device.name}</strong>
      </div>
      <div>
        <span>Serial</span>
        <strong>{device.serial}</strong>
      </div>
      <div>
        <span>Connection</span>
        <strong>{device.connectionType.toUpperCase()}</strong>
      </div>
    </div>
  );
}

function SessionSummary({ status }: { status: ScrcpyStatus }): JSX.Element {
  return (
    <div className="session-summary">
      <div>
        <span>Active device</span>
        <strong>{status.serial ?? 'Unknown'}</strong>
      </div>
      <div>
        <span>PID</span>
        <strong>{status.pid ?? 'Unknown'}</strong>
      </div>
      <div>
        <span>Started</span>
        <strong>{formatDateTime(status.startedAt)}</strong>
      </div>
      <div>
        <span>Video buffer</span>
        <strong>{formatVideoBuffer(status.options?.videoBufferMs)}</strong>
      </div>
      <div>
        <span>Keyboard</span>
        <strong>{formatInputMode(status.options?.keyboardMode, 'uhid')}</strong>
      </div>
      <div>
        <span>Mouse</span>
        <strong>{formatInputMode(status.options?.mouseMode, 'sdk')}</strong>
      </div>
    </div>
  );
}

function ToolRow({
  label,
  tool,
  path,
  onSelect
}: {
  label: string;
  tool: ToolAvailability;
  path: string;
  onSelect: () => void;
}): JSX.Element {
  return (
    <div className="tool-row">
      <div>
        <strong>{label}</strong>
        <span>{path || 'Not selected'}</span>
      </div>
      <ToolPill label={label} tool={tool} />
      <button className="secondary-button" onClick={onSelect} type="button">
        Browse
      </button>
    </div>
  );
}

function ToolPill({ label, tool }: { label: string; tool: ToolAvailability }): JSX.Element {
  return (
    <div className={`tool-pill ${tool.available ? 'ok' : 'missing'}`} title={tool.error ?? tool.version ?? label}>
      {tool.available ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
      <span>{label}</span>
    </div>
  );
}

function StatusBadge({ status }: { status: 'running' | 'idle' }): JSX.Element {
  return <span className={`status-badge ${status}`}>{status === 'running' ? 'Running' : 'Idle'}</span>;
}

function StateTag({ state }: { state: AndroidDevice['state'] }): JSX.Element {
  return <span className={`state-tag ${state}`}>{state}</span>;
}

function NoticeBanner({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }): JSX.Element {
  return (
    <div className={`notice ${notice.kind}`}>
      <span>{notice.text}</span>
      <button onClick={onDismiss} type="button">
        Dismiss
      </button>
    </div>
  );
}

function InlineAlert({ title, text }: { title: string; text: string }): JSX.Element {
  return (
    <div className="inline-alert" role="status">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}

function InputPermissionWarning(): JSX.Element {
  return (
    <div className="permission-warning" role="alert">
      <strong>Phone is blocking PC input</strong>
      <span>
        On the Redmi phone, enable Developer Options &gt; USB debugging (Security Settings), reboot the phone,
        reconnect the USB cable, then restart control.
      </span>
    </div>
  );
}

function EmptyState({ text }: { text: string }): JSX.Element {
  return <div className="empty-state">{text}</div>;
}

function optionalNumber(value: string): number | undefined {
  if (!value.trim()) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function formatDateTime(value?: string): string {
  return value ? new Date(value).toLocaleString() : 'Unknown';
}

function formatInputMode(value: ScrcpyInputMode | undefined, fallback: ScrcpyInputMode): string {
  return (value ?? fallback).toUpperCase();
}

function formatVideoBuffer(value?: number): string {
  const bufferMs = value ?? 0;
  return bufferMs > 0 ? `${bufferMs} ms` : 'Off';
}

function mergeError(result: Result<unknown>): string {
  return result.ok ? result.message ?? 'Done.' : [result.error, result.details].filter(Boolean).join(' ');
}

function usbDevices(devices: AndroidDevice[]): AndroidDevice[] {
  return devices.filter((device) => device.connectionType === 'usb');
}

function isWifiSerial(serial: string): boolean {
  return /^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(serial);
}

function isInputPermissionWarning(entry: DiagnosticLogEntry, serial?: string): boolean {
  const message = entry.message.toLowerCase();
  const matchesSerial = !serial || entry.details?.serial === serial;
  return (
    matchesSerial &&
    entry.scope === 'scrcpy' &&
    (message.includes('inject_events') ||
      message.includes('injecting input events') ||
      message.includes('usb debugging (security settings)'))
  );
}

function screenTitle(screen: Screen): string {
  const titles: Record<Screen, string> = {
    welcome: 'Setup',
    usb: 'USB Connection',
    devices: 'USB Devices',
    control: 'Phone Control Panel',
    settings: 'Settings',
    logs: 'Diagnostic Logs'
  };
  return titles[screen];
}

function handleSettingsResultFromPromise(
  promise: Promise<Result<AppSettings>>,
  handler: (result: Result<AppSettings>) => Promise<void>
): void {
  void promise.then(handler);
}
