import { useEffect, useRef, useState } from "react";
import { Check, Cloud, Cpu, Eye, EyeOff, Keyboard, Monitor, Moon, Plus, Sun, Trash2, Wand2, X, Zap } from "lucide-react";
import { DEFAULT_BACKEND_URL, LANGUAGES, STYLES } from "../lib/constants";
import { downloadOnDeviceModel, onDeviceStatus } from "../lib/ai";
import { clearHistory } from "../lib/storage";
import { Logo } from "./Header";

// Web Store installs have an update_url in their manifest; unpacked (developer) installs do not.
const IS_DEV_BUILD = !("update_url" in chrome.runtime.getManifest());

function Section({ title, description, children }) {
  return (
    <section className="card p-3.5">
      <h2 className="text-[13px] font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{description}</p>}
      <div className="mt-3 space-y-2.5">{children}</div>
    </section>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-zinc-400">{hint}</span>}
    </label>
  );
}

function SecretInput({ value, onChange, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? "text" : "password"}
        className="input pr-9 font-mono text-xs"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.trim())}
        autoComplete="off"
        spellCheck={false}
      />
      <button type="button" className="absolute top-1/2 right-2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600" onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

const ENGINES = [
  { id: "auto", Icon: Zap, title: "Auto", text: "On-device when it's ready and the content fits, cloud otherwise.", badge: "Recommended" },
  { id: "cloud", Icon: Cloud, title: "Cloud", text: "Most capable. Free models through the Briefly server or your own keys." },
  { id: "ondevice", Icon: Cpu, title: "On-device only", text: "Private and offline, using Chrome's built-in Gemini Nano. Shorter content only." },
];

const ON_DEVICE_TEXT = {
  unsupported: "Not supported in this version of Chrome (needs Chrome 138+ on desktop).",
  unavailable: "Not available on this device (needs 22 GB free disk space and a GPU with 4 GB+ VRAM or 16 GB RAM).",
  downloadable: "Supported. The model (a few GB) needs to be downloaded once.",
  downloading: "Downloading the model…",
  available: "Ready to use.",
};

function OnDeviceStatus({ status, setStatus }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const controller = useRef(null);

  // Stop listening for progress if Settings is closed mid-download.
  useEffect(() => () => controller.current?.abort(), []);

  const download = async () => {
    setError("");
    setNote("");
    setProgress(0);
    const ctrl = new AbortController();
    controller.current = ctrl;
    try {
      await downloadOnDeviceModel((p) => setProgress(p), ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) {
        setNote("Download cancelled. Chrome may still finish it in the background; Briefly will pick it up automatically if it does.");
      } else {
        setError(String(e?.message || e));
      }
    }
    if (controller.current === ctrl) controller.current = null;
    setProgress(null);
    setStatus(await onDeviceStatus());
  };

  const cancel = () => controller.current?.abort();

  return (
    <div className="rounded-xl bg-zinc-50 p-2.5 text-xs dark:bg-zinc-800/60">
      <div className="flex items-center gap-2">
        <Cpu className="size-3.5 text-zinc-400" />
        <span className="font-medium">On-device AI:</span>
        <span className={status === "available" ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-500"}>
          {status === "available" ? "Ready" : status}
        </span>
      </div>
      <p className="mt-1 text-zinc-500">{ON_DEVICE_TEXT[status]}</p>
      {progress !== null ? (
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between text-zinc-500">
            <span>{progress >= 1 ? "Preparing the model…" : `Downloading… ${Math.round(progress * 100)}%`}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
            <div className="h-full rounded-full bg-brand-500 transition-[width] duration-300" style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }} />
          </div>
          <button className="btn-ghost" onClick={cancel}>
            <X className="size-3.5" /> Cancel download
          </button>
        </div>
      ) : (
        (status === "downloadable" || status === "downloading") && (
          <button className="btn-ghost mt-2" onClick={download}>
            {status === "downloading" ? "Resume download" : "Download on-device model"}
          </button>
        )
      )}
      {note && <p className="mt-1.5 text-zinc-500">{note}</p>}
      {error && <p className="mt-1 text-red-500">{error}</p>}
    </div>
  );
}

function PresetEditor({ presets, onChange }) {
  const [label, setLabel] = useState("");
  const [instruction, setInstruction] = useState("");

  const add = () => {
    if (!label.trim() || !instruction.trim()) return;
    onChange([...presets, { id: `custom-${Date.now()}`, label: label.trim().slice(0, 24), instruction: instruction.trim().slice(0, 1500) }]);
    setLabel("");
    setInstruction("");
  };

  return (
    <>
      {presets.map((p) => (
        <div key={p.id} className="flex items-start gap-2 rounded-xl border border-zinc-200 p-2.5 dark:border-zinc-700">
          <Wand2 className="mt-0.5 size-3.5 shrink-0 text-brand-500" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">{p.label}</p>
            <p className="mt-0.5 line-clamp-2 text-[11px] text-zinc-500">{p.instruction}</p>
          </div>
          <button className="icon-btn size-6" onClick={() => onChange(presets.filter((x) => x.id !== p.id))} title="Delete preset">
            <Trash2 className="size-3.5" />
          </button>
        </div>
      ))}
      <div className="space-y-2 rounded-xl border border-dashed border-zinc-300 p-2.5 dark:border-zinc-700">
        <input className="input" placeholder="Preset name, e.g. Study notes" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={24} />
        <textarea
          className="input min-h-[70px] resize-y"
          placeholder="Instructions, e.g. Turn this into study notes with definitions and 3 quiz questions at the end."
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
        <button className="btn-ghost" onClick={add} disabled={!label.trim() || !instruction.trim()}>
          <Plus className="size-3.5" /> Add preset
        </button>
      </div>
    </>
  );
}

export default function SettingsView({ settings, onChange, onDevice, setOnDevice }) {
  const set = (patch) => onChange({ ...settings, ...patch });
  const [cleared, setCleared] = useState(false);
  const [commands, setCommands] = useState([]);

  useEffect(() => {
    chrome.commands.getAll().then(setCommands);
  }, []);

  return (
    <div className="space-y-3 p-3 pb-8">
      <Section title="AI engine" description="Everything is free. Pick where the AI runs.">
        <div className="space-y-1.5">
          {ENGINES.map((e) => (
            <button
              key={e.id}
              onClick={() => set({ engine: e.id })}
              className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                settings.engine === e.id
                  ? "border-brand-500 bg-brand-50/60 dark:border-brand-400 dark:bg-brand-500/10"
                  : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600"
              }`}
            >
              <e.Icon className={`mt-0.5 size-4 shrink-0 ${settings.engine === e.id ? "text-brand-600 dark:text-brand-300" : "text-zinc-400"}`} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold">
                  {e.title}
                  {e.badge && <span className="rounded bg-brand-100 px-1 py-px text-[10px] font-medium text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">{e.badge}</span>}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{e.text}</p>
              </div>
              {settings.engine === e.id && <Check className="size-4 shrink-0 text-brand-600 dark:text-brand-300" />}
            </button>
          ))}
        </div>
        <OnDeviceStatus status={onDevice} setStatus={setOnDevice} />
      </Section>

      <Section
        title="Your own API keys (optional)"
        description="Free keys give you your own rate limits. They stay on this device and are only sent to that provider."
      >
        <Field label="Gemini API key" hint={<a className="text-brand-600 hover:underline dark:text-brand-300" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get a free key at Google AI Studio →</a>}>
          <SecretInput value={settings.geminiKey} onChange={(v) => set({ geminiKey: v })} placeholder="AIza…" />
        </Field>
        <Field label="Groq API key" hint={<a className="text-brand-600 hover:underline dark:text-brand-300" href="https://console.groq.com/keys" target="_blank" rel="noreferrer">Get a free key at Groq Console →</a>}>
          <SecretInput value={settings.groqKey} onChange={(v) => set({ groqKey: v })} placeholder="gsk_…" />
        </Field>
      </Section>

      <Section title="Defaults">
        <Field label="Summary style">
          <select className="input" value={settings.defaultStyle} onChange={(e) => set({ defaultStyle: e.target.value })}>
            {STYLES.filter((s) => !s.only).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
            {settings.customPresets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Output language">
          <select className="input" value={settings.language} onChange={(e) => set({ language: e.target.value })}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
      </Section>

      <Section title="Custom presets" description="Your own summary styles. They appear next to the built-in ones.">
        <PresetEditor presets={settings.customPresets} onChange={(customPresets) => set({ customPresets })} />
      </Section>

      <Section title="Appearance">
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/80">
          {[
            ["system", Monitor, "System"],
            ["light", Sun, "Light"],
            ["dark", Moon, "Dark"],
          ].map(([id, Icon, label]) => (
            <button
              key={id}
              onClick={() => set({ theme: id })}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                settings.theme === id ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Keyboard shortcuts">
        {commands
          .filter((c) => c.description)
          .map((c) => (
            <div key={c.name} className="flex items-center justify-between text-xs">
              <span className="text-zinc-600 dark:text-zinc-300">{c.description}</span>
              <kbd className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] dark:border-zinc-700 dark:bg-zinc-800">
                {c.shortcut || "Not set"}
              </kbd>
            </div>
          ))}
        <button className="btn-ghost" onClick={() => chrome.tabs.create({ url: "chrome://extensions/shortcuts" })}>
          <Keyboard className="size-3.5" /> Change shortcuts
        </button>
        <p className="text-[11px] text-zinc-400">Tip: select text on any page, right-click, and choose “Summarize with Briefly”.</p>
      </Section>

      <Section title="Data">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">Summaries are saved only on this device.</p>
        <button
          className="btn-ghost"
          onClick={async () => {
            await clearHistory();
            setCleared(true);
          }}
        >
          <Trash2 className="size-3.5" /> {cleared ? "History cleared" : "Clear all history"}
        </button>
      </Section>

      {IS_DEV_BUILD && (
        <Section title="Developer">
          <Field label="Briefly server URL" hint="Only visible when loaded unpacked. Leave empty to use the hosted backend.">
            <input className="input font-mono text-xs" value={settings.backendUrl} placeholder={DEFAULT_BACKEND_URL} onChange={(e) => set({ backendUrl: e.target.value.trim() })} />
          </Field>
        </Section>
      )}

      <p className="flex items-center justify-center gap-1 pt-1 text-[11px] text-zinc-400">
        <Logo className="size-3.5" /> Briefly v{chrome.runtime.getManifest().version} · Free & open source
      </p>
    </div>
  );
}
