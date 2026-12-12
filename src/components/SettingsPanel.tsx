import { avatarStyle } from "../lib/avatar-style";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  Check,
  Copy,
  Download,
  HardDrive,
  Mic,
  Palette,
  Play,
  RotateCcw,
  Square,
  Upload,
  UserRound,
} from "lucide-react";
import { Modal } from "./Modal";
import { ProfileImage } from "./ProfileImage";
import { initialsFor, readableError, type Profile } from "../lib/workspace";
import { previewProfileImage, saveProfile } from "../lib/profile-media";
import { THEMES, type ThemeId } from "../lib/themes";
import { checkSharedMedia, isSharedMediaConfigured } from "../lib/shared-media";
import { DEFAULT_MEDIA_SETTINGS, routeAudio, updateMediaSettings, useMediaSettings, type MediaSettings } from "../lib/media-settings";
import { openMicrophone, type MicrophoneCapture } from "../lib/microphone";
import {
  removeCustomRingtone,
  saveCustomRingtone,
  startIncomingCallRingtone,
  stopIncomingCallRingtone,
  useCustomRingtone,
} from "../lib/ringtone";
import {
  previewNotificationSound,
  removeCustomNotificationSound,
  saveCustomNotificationSound,
  useCustomNotificationSound,
} from "../lib/notification-sound";

const tabs = [
  { id: "profile", label: "Il mio profilo", icon: UserRound },
  { id: "voice", label: "Voce e video", icon: Mic },
  { id: "appearance", label: "Aspetto", icon: Palette },
  { id: "storage", label: "Archiviazione", icon: HardDrive },
  { id: "updates", label: "Aggiornamenti", icon: Download },
] as const;

function ImagePicker({ label, hasImage, onChange, disabled }: {
  label: string;
  hasImage: boolean;
  onChange: (file: File | null, preview?: string) => void;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);
  const selectImage = (file?: File) => {
    if (!file) return;
    const attempt = ++generation.current;
    void previewProfileImage(file).then((url) => {
      if (attempt !== generation.current) { URL.revokeObjectURL(url); return; }
      setError("");
      onChange(file, url);
    }).catch((reason) => { if (attempt === generation.current) setError(readableError(reason)); });
  };
  return <div className="image-picker">
    <label>{label}
      <span className="image-upload">
        <Upload size={16} />{hasImage ? "Cambia immagine" : "Carica immagine"}
        <input type="file" aria-label={`Carica ${label.toLowerCase()}`} accept="image/png,image/jpeg,image/gif,image/webp"
          disabled={disabled} onChange={(event) => {
            selectImage(event.target.files?.[0]);
            event.target.value = "";
          }} />
      </span>
    </label>
    {hasImage && <button type="button" className="settings-secondary" aria-label={`Rimuovi ${label.toLowerCase()}`}
      disabled={disabled} onClick={() => { generation.current++; setError(""); onChange(null); }}>Rimuovi</button>}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
  </div>;
}

function RingtoneSettings() {
  const customRingtone = useCustomRingtone();
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      await saveCustomRingtone(file);
      setNotice(`Suoneria salvata: ${file.name}`);
      if (isPlaying) {
        stopRef.current?.();
        stopRef.current = startIncomingCallRingtone({
          durationMs: 20000,
          onEnd: () => {
            setIsPlaying(false);
            stopRef.current = null;
          },
        });
      }
    } catch (err) {
      setError(readableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError("");
    setNotice("");
    if (isPlaying) {
      stopRef.current?.();
      stopRef.current = null;
      setIsPlaying(false);
    }
    try {
      await removeCustomRingtone();
      setNotice("Ripristinata suoneria predefinita");
    } catch (err) {
      setError(readableError(err));
    }
  };

  const togglePreview = () => {
    if (isPlaying) {
      stopRef.current?.();
      stopRef.current = null;
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      setError("");
      stopRef.current = startIncomingCallRingtone({
        durationMs: 20000,
        onEnd: () => {
          setIsPlaying(false);
          stopRef.current = null;
        },
      });
    }
  };

  return (
    <div className="ringtone-card">
      <div className="ringtone-card-header">
        <Bell size={18} className="ringtone-icon" />
        <div className="ringtone-card-title">
          <strong>Suoneria chiamate in arrivo</strong>
          <span className="settings-hint">
            {customRingtone ? (
              <>
                File MP3: <strong>{customRingtone.name}</strong>{" "}
                ({(customRingtone.size / (1024 * 1024)).toFixed(2)} MB)
              </>
            ) : (
              "Predefinita · Pacchetto suoni Hush"
            )}
          </span>
        </div>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/*"
        style={{ display: "none" }}
        disabled={saving}
        onChange={(e) => void handleFileChange(e)}
      />

      <div className="ringtone-actions">
        <button
          type="button"
          className="settings-secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={saving}
        >
          <Upload size={14} />
          {saving ? "Salvataggio…" : customRingtone ? "Cambia file MP3…" : "Carica file MP3…"}
        </button>

        <button
          type="button"
          className={`settings-secondary ${isPlaying ? "active" : ""}`}
          onClick={togglePreview}
        >
          {isPlaying ? (
            <>
              <Square size={14} /> Ferma prova
            </>
          ) : (
            <>
              <Play size={14} /> Prova suoneria
            </>
          )}
        </button>

        {customRingtone ? (
          <button
            type="button"
            className="settings-secondary"
            onClick={() => void handleReset()}
            disabled={saving}
          >
            <RotateCcw size={14} /> Ripristina predefinita
          </button>
        ) : null}
      </div>

      {notice ? (
        <p className="settings-notice" role="status">
          <Check size={13} /> {notice}
        </p>
      ) : null}
      {error ? (
        <div className="auth-error" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}

function NotificationSoundSettings() {
  const customSound = useCustomNotificationSound();
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    setSaving(true);
    try {
      await saveCustomNotificationSound(file);
      setNotice(`Suono salvato: ${file.name}`);
      if (isPlaying) {
        stopRef.current?.();
      }
      setIsPlaying(true);
      stopRef.current = previewNotificationSound();
      setTimeout(() => setIsPlaying(false), 2500);
    } catch (err) {
      setError(readableError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError("");
    setNotice("");
    if (isPlaying) {
      stopRef.current?.();
      stopRef.current = null;
      setIsPlaying(false);
    }
    try {
      await removeCustomNotificationSound();
      setNotice("Ripristinato suono predefinito");
    } catch (err) {
      setError(readableError(err));
    }
  };

  const togglePreview = () => {
    if (isPlaying) {
      stopRef.current?.();
      stopRef.current = null;
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      setError("");
      stopRef.current = previewNotificationSound();
      setTimeout(() => setIsPlaying(false), 2500);
    }
  };

  return (
    <div className="ringtone-card">
      <div className="ringtone-card-header">
        <Bell size={18} className="ringtone-icon" />
        <div className="ringtone-card-title">
          <strong>Suono notifica nuovi messaggi</strong>
          <span className="settings-hint">
            {customSound ? (
              <>
                File MP3: <strong>{customSound.name}</strong>{" "}
                ({(customSound.size / (1024 * 1024)).toFixed(2)} MB)
              </>
            ) : (
              "Predefinito · Pacchetto suoni Hush"
            )}
          </span>
        </div>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/*"
        style={{ display: "none" }}
        disabled={saving}
        onChange={(e) => void handleFileChange(e)}
      />

      <div className="ringtone-actions">
        <button
          type="button"
          className="settings-secondary"
          onClick={() => fileInputRef.current?.click()}
          disabled={saving}
        >
          <Upload size={14} />
          {saving ? "Salvataggio…" : customSound ? "Cambia file MP3…" : "Carica file MP3…"}
        </button>

        <button
          type="button"
          className={`settings-secondary ${isPlaying ? "active" : ""}`}
          onClick={togglePreview}
        >
          {isPlaying ? (
            <>
              <Square size={14} /> Ferma prova
            </>
          ) : (
            <>
              <Play size={14} /> Prova suono
            </>
          )}
        </button>

        {customSound ? (
          <button
            type="button"
            className="settings-secondary"
            onClick={() => void handleReset()}
            disabled={saving}
          >
            <RotateCcw size={14} /> Ripristina predefinito
          </button>
        ) : null}
      </div>

      {notice ? (
        <p className="settings-notice" role="status">
          <Check size={13} /> {notice}
        </p>
      ) : null}
      {error ? (
        <div className="auth-error" role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
}

function VoiceSettings({ inCall }: { inCall: boolean }) {
  const settings = useMediaSettings();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [error, setError] = useState("");
  const [testing, setTesting] = useState(false);
  const [monitoring, setMonitoring] = useState(false);
  const [ready, setReady] = useState(false);
  const meter = useRef<HTMLMeterElement>(null);
  const playback = useRef<HTMLAudioElement>(null);
  const refreshDevices = async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    setDevices(list);
  };
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) { setError("Dispositivi multimediali non disponibili in questo browser."); return; }
    let active = true;
    const refresh = () => { void media.enumerateDevices().then((list) => { if (active) setDevices(list); }).catch(() => { if (active) setError("Impossibile leggere i dispositivi audio."); }); };
    refresh(); media.addEventListener("devicechange", refresh);
    return () => { active = false; media.removeEventListener("devicechange", refresh); };
  }, []);
  useEffect(() => {
    if (!testing) return;
    let active = true;
    let capture: MicrophoneCapture | undefined;
    let context: AudioContext | undefined;
    let frame = 0;
    const element = playback.current;
    setReady(false);
    void openMicrophone(settings).then(async (opened) => {
      capture = opened;
      if (!active) { opened.close(); return; }
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(opened.stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        if (meter.current) meter.current.value = Math.min(100, rms * 300);
        frame = requestAnimationFrame(tick);
      };
      tick();
      if (element) { element.srcObject = opened.stream; await routeAudio(element, settings); }
      if (active) { setReady(true); await refreshDevices(); }
    }).catch((reason) => {
      capture?.close();
      if (active) { setError(`Test non riuscito: ${readableError(reason)}`); setTesting(false); }
    });
    return () => {
      active = false; cancelAnimationFrame(frame); capture?.close();
      void context?.close().catch(() => undefined);
      if (element) { element.pause(); element.srcObject = null; }
    };
  }, [testing, settings]);

  const change = (patch: Partial<MediaSettings>) => {
    try { updateMediaSettings(patch); setError(""); } catch { setError("Impossibile salvare le preferenze su questo dispositivo."); }
  };
  const selectDevice = (label: string, kind: MediaDeviceKind, key: "inputId" | "outputId" | "cameraId") => {
    const choices = devices.filter((device) => device.kind === kind && device.deviceId !== "default");
    return <label>{label}<select value={settings[key]} disabled={key === "outputId" && !("setSinkId" in HTMLMediaElement.prototype)} onChange={(event) => change({ [key]: event.target.value })}>
      <option value="">Predefinito di sistema</option>
      {settings[key] && !choices.some((device) => device.deviceId === settings[key]) ? <option value={settings[key]}>Dispositivo non disponibile — scegline un altro</option> : null}
      {choices.map((device, index) => <option key={device.deviceId || index} value={device.deviceId}>{device.label || `${label} ${index + 1}`}</option>)}
    </select></label>;
  };
  return <div className="modal-form settings-form">
    <h3>La tua voce, più chiara</h3><p className="settings-hint">Le preferenze audio si applicano anche durante la chiamata. La videocamera selezionata sarà usata alla prossima attivazione.</p>
    {selectDevice("Microfono", "audioinput", "inputId")}
    {selectDevice("Cuffie o altoparlanti delle chiamate", "audiooutput", "outputId")}
    {selectDevice("Videocamera", "videoinput", "cameraId")}
    <label>Risoluzione videocamera<select value={settings.videoQuality} onChange={(event) => change({ videoQuality: event.target.value as MediaSettings["videoQuality"] })}>
      <option value="1080p">1080p Full HD (Consigliata)</option>
      <option value="720p">720p HD</option>
      <option value="1440p">1440p 2K Ultra HD</option>
    </select></label>
    <label>Fluidità condivisione schermo<select value={settings.screenFps} onChange={(event) => change({ screenFps: Number(event.target.value) as 30 | 60 })}>
      <option value={60}>60 FPS · Massima fluidità (Consigliata)</option>
      <option value={30}>30 FPS · Minore consumo banda</option>
    </select></label>
    <p className="settings-hint">Avvia il test per autorizzare il microfono e vedere i nomi dei dispositivi.</p>
    <label>Volume microfono · {settings.inputVolume}%<input type="range" min="0" max="200" step="5" value={settings.inputVolume} onChange={(event) => change({ inputVolume: Number(event.target.value) })} /></label>
    <label>Volume chiamate · {settings.outputVolume}%<input type="range" min="0" max="100" value={settings.outputVolume} onChange={(event) => change({ outputVolume: Number(event.target.value) })} /></label>
    <label>Qualità e bitrate audio<select value={settings.audioQuality} onChange={(event) => change({ audioQuality: event.target.value as MediaSettings["audioQuality"] })}>
      <option value="high">Alta fedeltà · 128 kbps (Consigliata)</option>
      <option value="ultra">Studio Ultra HD · 256 kbps</option>
      <option value="standard">Standard · 64 kbps</option>
    </select></label>
    <label>Riduzione del rumore<select value={settings.noise} onChange={(event) => change({ noise: event.target.value as MediaSettings["noise"] })}>
      <option value="rnnoise">Avanzata · RNNoise</option><option value="standard">Standard</option><option value="off">Disattivata</option>
    </select></label>
    <p className="settings-hint">RNNoise è gratuito e filtra il rumore sul tuo dispositivo. Nessun audio viene inviato a servizi di elaborazione.</p>
    <label className="settings-toggle"><input type="checkbox" checked={settings.echoCancellation} onChange={(event) => change({ echoCancellation: event.target.checked })} />Cancellazione dell’eco</label>
    <label className="settings-toggle"><input type="checkbox" checked={settings.autoGainControl} onChange={(event) => change({ autoGainControl: event.target.checked })} />Regolazione automatica del microfono</label>
    <div className="microphone-test"><strong>Prova il microfono</strong>
      <p className="settings-hint">{inCall ? "Esci dalla chiamata per provare il microfono senza trasmettere agli altri." : "Parla per controllare il livello. Usa le cuffie se attivi il riascolto."}</p>
      <meter ref={meter} min="0" max="100" value="0" aria-label="Livello del microfono" />
      <button type="button" className="settings-secondary" disabled={inCall} onClick={() => { setError(""); setTesting(!testing); }}>{testing ? "Interrompi test" : "Avvia test"}</button>
      {testing ? <><span role="status">{ready ? "Microfono pronto" : "Preparazione microfono…"}</span><label className="settings-toggle"><input type="checkbox" checked={monitoring} onChange={(event) => setMonitoring(event.target.checked)} />Riascolta nelle cuffie</label></> : null}
      <audio ref={playback} autoPlay muted={!monitoring} />
    </div>
    <RingtoneSettings />
    <NotificationSoundSettings />
    {error ? <div className="auth-error" role="alert">{error}</div> : null}
    <button type="button" className="settings-secondary" onClick={() => change(DEFAULT_MEDIA_SETTINGS)}>Ripristina impostazioni audio</button>
  </div>;
}

function UpdateSettings({ inCall }: { inCall: boolean }) {
  const [status, setStatus] = useState<HushUpdateStatus | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const desktop = window.hushWindow;
    if (!desktop) return;
    let active = true;
    const unsubscribe = desktop.onUpdateStatus((next) => { if (active) setStatus(next); });
    void desktop.getUpdateStatus().then((next) => { if (active) setStatus(next); }).catch(() => { if (active) setError("Impossibile leggere gli aggiornamenti."); });
    return () => { active = false; unsubscribe(); };
  }, []);
  const labels = {
    disabled: "Aggiornamenti automatici non attivi in questa build", idle: "Pronto per la verifica", checking: "Ricerca aggiornamenti…",
    available: "Nuova versione disponibile", current: "Hush è aggiornato", downloading: "Download in corso…",
    downloaded: "Aggiornamento pronto da installare", installing: "Installazione in corso…", error: "Aggiornamento non riuscito",
  };
  if (Capacitor.isNativePlatform()) return <div className="modal-form settings-form"><h3>Aggiornamenti Android</h3><p className="settings-hint">Scarica l’ultimo APK e installalo sopra Hush per conservare account e dati. Android ti chiederà di confermare l’installazione.</p><a className="modal-primary" href="https://github.com/DexiAkaStompa/hush/releases/latest" target="_blank" rel="noopener noreferrer">Scarica l’ultima versione</a></div>;
  return <div className="modal-form settings-form"><h3>Sempre all’ultima versione</h3>
    <p className="settings-hint">{status?.target === "rust" ? "L’app scarica Hush Rust in background. All’apertura verranno trasferiti accesso, chat e impostazioni." : "Hush cerca nuove versioni all’avvio e periodicamente, poi le scarica in background da GitHub."}</p>
    <div className="update-card" role="status"><Download size={28} /><strong>{status ? labels[status.status] : window.hushWindow ? "Caricamento…" : "Disponibile nell’app desktop"}</strong>
      {status ? <span>Versione installata: {status.currentVersion}{status.version ? ` · Nuova versione: ${status.version}` : ""}</span> : null}
      {status?.status === "downloading" ? <><progress max="100" value={status.percent ?? 0} /><span>{Math.round(status.percent ?? 0)}%</span></> : null}
      {status?.message ? <p>{status.message}</p> : null}
    </div>
    <button type="button" className="modal-primary" disabled={!status || ["disabled", "checking", "downloading", "available", "downloaded", "installing"].includes(status.status)} onClick={() => {
      setError(""); void window.hushWindow?.checkForUpdates().then(setStatus).catch((reason) => setError(readableError(reason)));
    }}>Cerca aggiornamenti</button>
    {status?.status === "downloaded" ? <button type="button" className="settings-secondary" disabled={inCall} onClick={() => { void window.hushWindow?.installUpdate().catch((reason) => setError(readableError(reason))); }}>{status.target === "rust" ? "Installa e apri Hush Rust" : "Riavvia e installa"}</button> : null}
    {inCall && status?.status === "downloaded" ? <p className="settings-hint">Termina la chiamata prima di riavviare.</p> : null}
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
  </div>;
}

function StorageSettings() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [legacy, setLegacy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void checkSharedMedia().then((configured) => { if (active) setReady(configured); })
      .catch(() => { if (active) { setReady(false); setError("L’archiviazione condivisa non è raggiungibile. Riprova tra poco."); } });
    void window.hushWindow?.isGDriveConfigured?.().then((configured) => { if (active) setLegacy(configured); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <div className="settings-form">
    <h3>I tuoi allegati, al sicuro</h3>
    <p className="settings-hint">Le immagini vengono cifrate sul dispositivo prima del caricamento. Solo chi ha la chiave della conversazione può leggerle.</p>
    <div className="update-card storage-status" role="status">
      <HardDrive size={28} />
      <strong>{ready === null ? "Verifica archiviazione…" : ready ? "Archiviazione condivisa attiva" : isSharedMediaConfigured ? "Archiviazione condivisa da configurare" : legacy ? "Archiviazione locale collegata" : "Archiviazione standard attiva"}</strong>
      <p className="settings-hint">{ready ? "Tutti i membri usano lo spazio Google Drive condiviso di Hush, anche dal browser. Il collegamento è gestito centralmente." : isSharedMediaConfigured ? "Il collegamento centrale richiede l’attivazione da parte dell’amministratore." : legacy ? "Questa postazione usa ancora il collegamento precedente. L’amministratore può attivare l’archiviazione condivisa per tutti." : "Puoi inviare immagini in chat. L’amministratore può attivare lo spazio condiviso per tutti i membri."}</p>
    </div>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
  </div>;
}

export function SettingsPanel({ profile, theme, onThemeChange, onSaved, onClose, inCall }: {
  profile: Profile; theme: ThemeId; onThemeChange: (theme: ThemeId) => void;
  onSaved: (profile: Profile) => void; onClose: () => void; inCall: boolean;
}) {
  const [tab, setTab] = useState<typeof tabs[number]["id"]>("profile");
  const [name, setName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [color, setColor] = useState(profile.avatar_color);
  const [avatar, setAvatar] = useState<File | null | undefined>();
  const [banner, setBanner] = useState<File | null | undefined>();
  const [avatarPreview, setAvatarPreview] = useState<string>();
  const [bannerPreview, setBannerPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);
  useEffect(() => () => { if (bannerPreview) URL.revokeObjectURL(bannerPreview); }, [bannerPreview]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const next = await saveProfile(profile, { display_name: name, avatar_color: color, bio }, { avatar, banner });
      onSaved(next); setAvatar(undefined); setBanner(undefined); setAvatarPreview(undefined); setBannerPreview(undefined); setMessage("Profilo salvato");
    } catch (reason) { setError(readableError(reason)); } finally { setBusy(false); }
  };
  return <Modal title="Impostazioni" className="settings-modal" onClose={() => { if (!busy) onClose(); }}>
    <div className="settings-layout"><nav className="settings-nav" aria-label="Sezioni impostazioni">
      {tabs.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}><Icon size={17} />{label}</button>)}
    </nav><div className="settings-content">
      {tab === "profile" ? <form className="modal-form settings-form" onSubmit={(event) => { void save(event); }}>
        <div className="profile-preview"><div className="profile-banner" style={{ backgroundColor: color }}><ProfileImage path={banner === null ? null : profile.banner_path} preview={bannerPreview} alt="Banner profilo" /></div>
          <div className="profile-preview-copy"><span className="avatar profile-avatar" style={avatarStyle(color)}>{initialsFor(name)}<ProfileImage path={avatar === null ? null : profile.avatar_path} preview={avatarPreview} alt="" /></span><strong>{name || "Il tuo nome"}</strong><small>@{profile.username}</small><p>{bio || "Un piccolo spazio per raccontarti."}</p></div>
        </div>
        <p className="settings-hint">PNG, JPG, GIF o WebP fino a 8 MB e 4096 × 4096 px. Le immagini sono visibili agli utenti di Hush.</p>
        <ImagePicker label="Immagine profilo" hasImage={!!(avatarPreview || (avatar !== null && profile.avatar_path))} disabled={busy} onChange={(file, url) => { setAvatar(file); setAvatarPreview(url); setMessage(""); }} />
        <ImagePicker label="Banner" hasImage={!!(bannerPreview || (banner !== null && profile.banner_path))} disabled={busy} onChange={(file, url) => { setBanner(file); setBannerPreview(url); setMessage(""); }} />
        <label>Nome visualizzato<input required maxLength={64} value={name} disabled={busy} onChange={(event) => { setName(event.target.value); setMessage(""); }} /></label>
        <label>Colore profilo<input type="color" value={color} disabled={busy} onChange={(event) => { setColor(event.target.value); setMessage(""); }} /></label>
        <label>Su di me · {bio.length}/190<textarea maxLength={190} rows={3} value={bio} disabled={busy} onChange={(event) => { setBio(event.target.value); setMessage(""); }} /></label>
        {error ? <div className="auth-error" role="alert">{error}</div> : null}{message ? <p role="status">{message}</p> : null}
        <button className="modal-primary" disabled={busy || !name.trim()}>{busy ? "Salvataggio…" : "Salva profilo"}</button>
      </form> : null}
      {tab === "voice" ? <VoiceSettings inCall={inCall} /> : null}
      {tab === "appearance" ? <div className="settings-form appearance-settings">
        <div><h3>Aspetto di Hush</h3><p className="settings-hint">Scegli un tema. Colori e disposizione si applicano subito e la scelta resta salvata su questo dispositivo.</p></div>
        <div className="theme-grid" role="group" aria-label="Tema dell’app">
          {THEMES.map((option) => <button type="button" className={`theme-option ${theme === option.id ? "selected" : ""}`} key={option.id} aria-pressed={theme === option.id} onClick={() => onThemeChange(option.id)}>
            <span className="theme-preview" data-theme-preview={option.id} aria-hidden="true">
              <span className="theme-preview-rail"><i /><i /><i /></span>
              <span className="theme-preview-sidebar"><i /><i /><i /></span>
              <span className="theme-preview-chat"><span /><i /><i /><span /></span>
              {(option.id === "linea" || option.id === "abissi" || option.id === "liquid-glass") && <span className="theme-preview-people"><i /><i /><i /></span>}
            </span>
            <span className="theme-option-copy"><strong>{option.name}</strong><small>{option.description}</small></span>
            <span className="theme-selected-mark" aria-hidden="true">{theme === option.id ? <Check size={14} strokeWidth={2.5} /> : null}</span>
          </button>)}
        </div>
      </div> : null}
      {tab === "storage" ? <StorageSettings /> : null}
      {tab === "updates" ? <UpdateSettings inCall={inCall} /> : null}
    </div></div>
  </Modal>;
}
