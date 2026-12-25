import { useEffect, useRef, useState } from "react";
import { Braces, Download, FileSpreadsheet, FileText, Table } from "lucide-react";
import { EXPORT_FORMATS } from "../lib/exporters";

const ICONS = { md: FileText, xlsx: FileSpreadsheet, csv: Table, json: Braces };
const MENU_WIDTH = 190;
const MENU_HEIGHT = 4 * 34 + 12;

/**
 * A download button that opens a small menu of export formats.
 * The menu uses fixed positioning so it isn't clipped by cards with overflow-hidden.
 */
export default function ExportMenu({ onExport, label, title = "Export", className = "icon-btn" }) {
  const [pos, setPos] = useState(null);
  const [busy, setBusy] = useState(false);
  const btn = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    if (!pos) return;
    const close = (e) => {
      if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) setPos(null);
    };
    const onKey = (e) => e.key === "Escape" && setPos(null);
    const onScroll = () => setPos(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [pos]);

  const toggle = () => {
    if (pos) return setPos(null);
    const r = btn.current.getBoundingClientRect();
    const below = r.bottom + MENU_HEIGHT + 8 < window.innerHeight;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - MENU_WIDTH - 8);
    setPos({ left, top: below ? r.bottom + 4 : r.top - MENU_HEIGHT - 4 });
  };

  const choose = async (id) => {
    setPos(null);
    setBusy(true);
    try {
      await onExport(id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button ref={btn} className={className} onClick={toggle} title={title} aria-haspopup="menu" aria-expanded={!!pos} disabled={busy}>
        <Download className={label ? "size-3.5" : "size-4"} />
        {label}
      </button>
      {pos && (
        <div
          ref={menu}
          role="menu"
          style={{ left: pos.left, top: pos.top, width: MENU_WIDTH }}
          className="animate-fade-in fixed z-50 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg shadow-zinc-900/10 dark:border-zinc-700 dark:bg-zinc-900"
        >
          {EXPORT_FORMATS.map((f) => {
            const Icon = ICONS[f.id];
            return (
              <button
                key={f.id}
                role="menuitem"
                onClick={() => choose(f.id)}
                className="flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Icon className="size-4 text-zinc-400" />
                <span className="flex-1">{f.label}</span>
                <span className="text-[11px] text-zinc-400">.{f.ext}</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
