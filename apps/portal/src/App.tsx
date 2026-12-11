import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  getAreasForNivel,
  NIVELES_EDUCATIVOS,
  playTinkuSound,
  type AreaCurricularId,
  type NivelEducativo,
  type UdlMode,
} from "@tinkuaula/shared-schemas";
import {
  PortalThumbCard,
  type PortalAppDescriptor,
  type PortalAppId,
  type PreviewMode,
} from "./components/PortalThumbCard";

const API_URL = (
  (import.meta.env.VITE_API_URL as string | undefined) ?? "https://api.tinkuguarida.app"
).replace(/\/+$/, "");

type DomainPreference = "auto" | "custom" | "pages";
type CycleStep = 1 | 2 | 3;

const REVERSE_PHYGITAL_CYCLE: readonly {
  step: CycleStep;
  title: string;
  desc: string;
  icon: string;
  targets: readonly PortalAppId[];
}[] = [
  {
    step: 1,
    title: "1. Imprime en Bitácora",
    desc: "Cada mesa trabaja con papel, lápiz y fichas ArUco 4×4",
    icon: "📄",
    targets: ["bitacora"],
  },
  {
    step: 2,
    title: "2. Media con TinkuTab",
    desc: "El docente escanea fichas y dirige con voz desde su móvil",
    icon: "📱",
    targets: ["tinkutab"],
  },
  {
    step: 3,
    title: "3. Proyecta y Analiza",
    desc: "El bioma 3D cobra vida y UTP revisa equidad sin PII",
    icon: "🏔️",
    targets: ["proyector", "observatorio"],
  },
];

const PORTAL_APPS: readonly PortalAppDescriptor[] = [
  {
    id: "proyector",
    title: "Proyector 3D Tinku",
    roleLabel: "Para los niños · Pantalla de Sala",
    subtitle: "Escenario natural chileno en hemiciclo 3D, cartelera en Andika y galería Polaroid.",
    baseUrl: "https://proyector.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-proyector.pages.dev",
    accentHex: "#1D6FA5",
    cycleStep: 3,
    highlights: ["100vw Escenario 3D", "3 Estaciones de Clase", "Tarjetas Polaroid"],
    supportsPreviewParam: true,
  },
  {
    id: "tinkutab",
    title: "TinkuTab",
    roleLabel: "Para el docente · Batuta Móvil",
    subtitle: "Batuta táctil de bolsillo 100dvh sin scroll: voz 84px, escáner ArUco y campana amable.",
    baseUrl: "https://tab.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-tab.pages.dev",
    accentHex: "#D95D39",
    cycleStep: 2,
    highlights: ["3 Pestañas sin Scroll", "Botón Voz 84px", "Campana y Turnos"],
    supportsPreviewParam: true,
  },
  {
    id: "observatorio",
    title: "Observatorio UTP",
    roleLabel: "Para equipo UTP · Analítica",
    subtitle: "Cuaderno de evidencia pedagógica con síntesis automática, equidad y Acta UTP imprimible.",
    baseUrl: "https://utp.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-utp.pages.dev",
    accentHex: "#2A7B5C",
    cycleStep: 3,
    highlights: ["Síntesis Automática", "Imprimir Acta UTP", "CSV Cero PII"],
    supportsPreviewParam: false,
  },
  {
    id: "bitacora",
    title: "Bitácora Tinku",
    roleLabel: "Para las mesas · Ficha Imprimible",
    subtitle: "Taller editorial con mesa de corte, plantillas NT1–4.°B y Set Completo de 6 Mesas.",
    baseUrl: "https://bitacora.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-bitacora.pages.dev",
    accentHex: "#8E5EC6",
    cycleStep: 1,
    highlights: ["Set 6 Mesas en Lote", "Pautas NT1–4.°B", "ArUco 4mm Protegido"],
    supportsPreviewParam: false,
  },
];

interface HealthState {
  status: "checking" | "online" | "offline";
  latencyMs: number | null;
  privacyMode?: string;
}

function sanitizeSala(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

function generateClassRoomCode(nivel: NivelEducativo): string {
  const num = String(Math.floor(10 + Math.random() * 89));
  return `AULA-${nivel}-${num}`;
}

async function probeEndpointReachable(url: string, timeoutMs = 3500): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "HEAD",
      mode: "cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);

  const [nivel, setNivel] = useState<NivelEducativo>(() => {
    const param = initialParams.get("nivel") as NivelEducativo | null;
    return NIVELES_EDUCATIVOS.some((n) => n.id === param) ? (param as NivelEducativo) : "2B";
  });

  const areasForNivel = useMemo(() => getAreasForNivel(nivel), [nivel]);
  const [asignatura, setAsignatura] = useState<AreaCurricularId>(() => {
    const param = initialParams.get("asignatura") as AreaCurricularId | null;
    const valid = getAreasForNivel((initialParams.get("nivel") as NivelEducativo) || "2B");
    if (param && valid.some((a) => a.id === param)) return param;
    return valid[0]!.id;
  });

  const [salaInput, setSalaInput] = useState<string>(
    () => sanitizeSala(initialParams.get("sala") ?? "AULA-2B") || "AULA-2B"
  );
  const salaCode = useMemo(() => sanitizeSala(salaInput) || `AULA-${nivel}`, [salaInput, nivel]);

  const [activeCycleStep, setActiveCycleStep] = useState<CycleStep | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);

  const [udlView, setUdlView] = useState<UdlMode>("estandar");
  const [soundMuted, setSoundMuted] = useState(false);
  const [techDrawerOpen, setTechDrawerOpen] = useState(false);
  const [domainPref, setDomainPref] = useState<DomainPreference>("auto");
  const [customReachable, setCustomReachable] = useState<Record<PortalAppId, boolean>>({
    proyector: true,
    tinkutab: true,
    observatorio: true,
    bitacora: true,
  });

  const [cardModes, setCardModes] = useState<Record<PortalAppId, PreviewMode>>({
    proyector: "illustration",
    tinkutab: "illustration",
    observatorio: "illustration",
    bitacora: "illustration",
  });

  const [health, setHealth] = useState<HealthState>({ status: "checking", latencyMs: null });
  const [qrSvg, setQrSvg] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const handleNivelChange = (nextNivel: NivelEducativo) => {
    setNivel(nextNivel);
    const nextAreas = getAreasForNivel(nextNivel);
    setAsignatura(nextAreas[0]!.id);
    if (/^AULA-(NT1|NT2|1B|2B|3B|4B)(-\d+)?$/i.test(salaInput)) {
      setSalaInput(`AULA-${nextNivel}`);
    }
    playTinkuSound("phase_change", soundMuted);
  };

  const queryParams = useMemo(() => {
    const p = new URLSearchParams({ sala: salaCode, nivel, asignatura });
    return p.toString();
  }, [salaCode, nivel, asignatura]);

  const resolveAppBase = useCallback(
    (app: PortalAppDescriptor): { url: string; usingFallback: boolean } => {
      if (domainPref === "pages") return { url: app.pagesFallbackUrl, usingFallback: true };
      if (domainPref === "custom") return { url: app.baseUrl, usingFallback: false };
      if (!customReachable[app.id]) return { url: app.pagesFallbackUrl, usingFallback: true };
      return { url: app.baseUrl, usingFallback: false };
    },
    [domainPref, customReachable]
  );

  const tabApp = PORTAL_APPS[1]!;
  const tabResolved = useMemo(() => resolveAppBase(tabApp), [resolveAppBase, tabApp]);
  const tabMobileUrl = useMemo(
    () => `${tabResolved.url}?${queryParams}`,
    [tabResolved.url, queryParams]
  );

  const checkCustomSubdomains = useCallback(async () => {
    const entries = await Promise.all(
      PORTAL_APPS.map(async (app) => [app.id, await probeEndpointReachable(app.baseUrl)] as const)
    );
    setCustomReachable({
      proyector: entries.find(([id]) => id === "proyector")?.[1] ?? true,
      tinkutab: entries.find(([id]) => id === "tinkutab")?.[1] ?? true,
      observatorio: entries.find(([id]) => id === "observatorio")?.[1] ?? true,
      bitacora: entries.find(([id]) => id === "bitacora")?.[1] ?? true,
    });
  }, []);

  const checkOrchestratorHealth = useCallback(async () => {
    const started = performance.now();
    try {
      const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
      const latencyMs = Math.round(performance.now() - started);
      if (!res.ok) {
        setHealth({ status: "offline", latencyMs });
        return;
      }
      const data = (await res.json()) as { status?: string; privacyMode?: string };
      setHealth({
        status: data.status === "ok" ? "online" : "offline",
        latencyMs,
        privacyMode: data.privacyMode,
      });
    } catch {
      setHealth({ status: "offline", latencyMs: null });
    }
  }, []);

  useEffect(() => {
    void checkOrchestratorHealth();
    void checkCustomSubdomains();
    const timer = window.setInterval(() => void checkOrchestratorHealth(), 30_000);
    return () => window.clearInterval(timer);
  }, [checkOrchestratorHealth, checkCustomSubdomains]);

  useEffect(() => {
    let active = true;
    void QRCode.toString(tabMobileUrl, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#1E293B", light: "#FFFFFF" },
    })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg("");
      });
    return () => {
      active = false;
    };
  }, [tabMobileUrl]);

  const handleCopyLink = useCallback(
    async (url: string, label: string) => {
      try {
        await navigator.clipboard.writeText(url);
        playTinkuSound("aruco_scan", soundMuted);
        showToast(`Enlace de ${label} copiado al portapapeles`);
      } catch {
        showToast(`Enlace listo: ${url}`);
      }
    },
    [soundMuted, showToast]
  );

  const toggleSingleCardMode = (id: PortalAppId) => {
    setCardModes((prev) => ({
      ...prev,
      [id]: prev[id] === "live" ? "illustration" : "live",
    }));
  };

  return (
    <div className="portal-shell" data-udl={udlView}>
      {/* Cabecera Mesa de Trabajo Docente */}
      <header className="portal-header">
        <div className="header-brand">
          <div className="brand-eyebrow">MESA DE TRABAJO DOCENTE · MINEDUC NT1 A 4.° BÁSICO</div>
          <h1>TinkuAula · Aula Físico-Digital</h1>
          <p className="brand-lead">
            Diseñado para el ritmo real de la sala chilena: material tangible en las mesas, batuta
            móvil docente y proyección 3D colectiva con <strong>Cero PII</strong>.
          </p>
        </div>

        <div className="header-utilities">
          <div className="udl-mini-toggle" role="group" aria-label="Accesibilidad del portal">
            <button
              type="button"
              className={udlView === "estandar" ? "util-btn active" : "util-btn"}
              onClick={() => setUdlView("estandar")}
            >
              Estándar
            </button>
            <button
              type="button"
              className={udlView === "lectura_facil" ? "util-btn active" : "util-btn"}
              onClick={() => setUdlView("lectura_facil")}
            >
              Lectura Fácil
            </button>
            <button
              type="button"
              className={udlView === "alto_contraste" ? "util-btn active" : "util-btn"}
              onClick={() => setUdlView("alto_contraste")}
            >
              Alto Contraste
            </button>
            <button
              type="button"
              className="util-btn"
              onClick={() => setSoundMuted((m) => !m)}
              title="Silenciar o activar sonidos pedagógicos"
            >
              {soundMuted ? "🔇" : "🔔"}
            </button>
          </div>

          <div className="tech-pill-wrap">
            <button
              type="button"
              className={`tech-pill health-${health.status}`}
              onClick={() => setTechDrawerOpen((o) => !o)}
              aria-expanded={techDrawerOpen}
            >
              <span className="health-dot" />
              <span>
                {health.status === "online"
                  ? `Edge OK${health.latencyMs !== null ? ` · ${health.latencyMs} ms` : ""}`
                  : health.status === "checking"
                    ? "Conectando..."
                    : "Sin conexión Edge"}
              </span>
              <span className="tech-caret">{techDrawerOpen ? "▲" : "▼"}</span>
            </button>

            {techDrawerOpen && (
              <div className="tech-popover" role="region" aria-label="Diagnóstico técnico y ruta DNS">
                <div className="tech-row">
                  <span>API Orquestador:</span>
                  <code>{API_URL.replace(/^https?:\/\//, "")}</code>
                </div>
                <div className="tech-row">
                  <span>Privacidad:</span>
                  <code>{health.privacyMode ?? "strict-zero-pii"}</code>
                </div>
                <div className="tech-dns-group">
                  <span>Ruta DNS de entornos:</span>
                  <div className="dns-btns">
                    <button
                      type="button"
                      className={domainPref === "auto" ? "dns-btn active" : "dns-btn"}
                      onClick={() => setDomainPref("auto")}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      className={domainPref === "custom" ? "dns-btn active" : "dns-btn"}
                      onClick={() => setDomainPref("custom")}
                    >
                      *.tinkuguarida.app
                    </button>
                    <button
                      type="button"
                      className={domainPref === "pages" ? "dns-btn active" : "dns-btn"}
                      onClick={() => setDomainPref("pages")}
                    >
                      *.pages.dev
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="recheck-btn"
                  onClick={() => {
                    void checkOrchestratorHealth();
                    void checkCustomSubdomains();
                    showToast("Estado de red y DNS actualizado");
                  }}
                >
                  🔄 Comprobar ahora
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Diagrama Interactivo Horizontal de 3 Pasos del Ciclo Físico-Digital Inverso */}
      <section className="cycle-strip" aria-label="Ciclo Físico-Digital Inverso en 3 pasos">
        {REVERSE_PHYGITAL_CYCLE.map((item, idx) => {
          const isSelected = activeCycleStep === item.step;
          return (
            <div key={item.step} className="cycle-step-wrap">
              <button
                type="button"
                className={`cycle-step-btn ${isSelected ? "active" : ""}`}
                onMouseEnter={() => setActiveCycleStep(item.step)}
                onMouseLeave={() => setActiveCycleStep(null)}
                onFocus={() => setActiveCycleStep(item.step)}
                onClick={() => setActiveCycleStep((curr) => (curr === item.step ? null : item.step))}
              >
                <span className="cycle-icon">{item.icon}</span>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.desc}</small>
                </div>
              </button>
              {idx < REVERSE_PHYGITAL_CYCLE.length - 1 && (
                <span className="cycle-arrow" aria-hidden="true">
                  →
                </span>
              )}
            </div>
          );
        })}
      </section>

      {/* Ticket de Aula con Muescas Laterales Troqueladas + Talón QR Ampliable */}
      <section className="classroom-ticket" aria-label="Ticket de Aula">
        <div className="ticket-main">
          <div className="ticket-top">
            <span className="ticket-stamp">🎟️ TICKET DE AULA</span>
            <code className="ticket-query">?{queryParams}</code>
          </div>

          <div className="nivel-pills-row" role="group" aria-label="Seleccionar nivel escolar">
            {NIVELES_EDUCATIVOS.map((n) => (
              <button
                key={n.id}
                type="button"
                className={nivel === n.id ? "nivel-btn active" : "nivel-btn"}
                onClick={() => handleNivelChange(n.id)}
              >
                <span>{n.etiquetaCorta}</span>
                <small>{n.edadAproximada}</small>
              </button>
            ))}
          </div>

          <div className="ticket-inputs-row">
            <label className="input-group">
              <span>{nivel === "NT1" || nivel === "NT2" ? "Núcleo BCEP" : "Asignatura MINEDUC"}</span>
              <select
                value={asignatura}
                onChange={(e) => setAsignatura(e.target.value as AreaCurricularId)}
              >
                {areasForNivel.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icono} {a.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="input-group">
              <span>Código de Sala</span>
              <div className="sala-inline">
                <input
                  type="text"
                  value={salaInput}
                  onChange={(e) => setSalaInput(e.target.value)}
                  placeholder={`AULA-${nivel}`}
                  className="mono-code"
                />
                <button
                  type="button"
                  className="gen-btn"
                  onClick={() => {
                    setSalaInput(generateClassRoomCode(nivel));
                    playTinkuSound("turn_change", soundMuted);
                  }}
                >
                  🎲 Aleatorio
                </button>
              </div>
            </label>
          </div>
        </div>

        <div className="ticket-perforation" aria-hidden="true" />

        {/* Talón del Ticket con QR local + botón ampliar para pizarra */}
        <div className="ticket-stub">
          <button
            type="button"
            className="qr-frame-btn"
            onClick={() => setQrModalOpen(true)}
            title="Ampliar código QR en pantalla grande"
            aria-label="Ampliar código QR para escanear desde pizarra"
          >
            <div className="qr-svg-box" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <span className="qr-zoom-hint">🔍 Ampliar QR</span>
          </button>

          <div className="stub-copy">
            <span className="qr-tag">BATUTA MÓVIL · TINKUTAB</span>
            <strong>Sala {salaCode}</strong>
            <div className="stub-actions">
              <button
                type="button"
                className="qr-copy-btn"
                onClick={() => void handleCopyLink(tabMobileUrl, "Ticket de Sala (TinkuTab)")}
              >
                📋 Copiar enlace
              </button>
              <a
                href={tabMobileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qr-open-btn"
              >
                Abrir ↗
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Grilla 2x2 de Tarjetas con Ilustración Vectorial Original / Vista Previa */}
      <main className="portal-grid" aria-label="Entornos del ecosistema TinkuAula">
        {PORTAL_APPS.map((app) => {
          const resolved = resolveAppBase(app);
          const highlighted =
            activeCycleStep !== null &&
            REVERSE_PHYGITAL_CYCLE.some(
              (c) => c.step === activeCycleStep && c.targets.includes(app.id)
            );
          return (
            <PortalThumbCard
              key={app.id}
              app={app}
              resolvedBaseUrl={resolved.url}
              usingFallback={resolved.usingFallback}
              queryParams={queryParams}
              salaCode={salaCode}
              mode={cardModes[app.id]}
              highlighted={highlighted}
              onToggleMode={() => toggleSingleCardMode(app.id)}
              onCopyLink={(url, title) => void handleCopyLink(url, title)}
            />
          );
        })}
      </main>

      <footer className="portal-footer">
        <span>TinkuAula · Orquestación Físico-Digital Inversa · Privacidad Escolar (Cero PII)</span>
        <span className="mono-code">tinkuguarida.app</span>
      </footer>

      {/* Modal QR Ampliado para Pizarra de Sala */}
      {qrModalOpen && (
        <div
          className="qr-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Código QR ampliado de TinkuTab"
          onClick={() => setQrModalOpen(false)}
        >
          <div className="qr-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="qr-modal-head">
              <div>
                <span className="qr-tag">ESCANEA CON TU TELÉFONO DOCENTE</span>
                <h2>TinkuTab · Sala {salaCode} ({nivel})</h2>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setQrModalOpen(false)}
              >
                ✕ Cerrar
              </button>
            </div>
            <div className="qr-modal-svg" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <code className="qr-modal-url">{tabMobileUrl}</code>
            <div className="qr-modal-actions">
              <button
                type="button"
                className="qr-copy-btn"
                onClick={() => void handleCopyLink(tabMobileUrl, "TinkuTab móvil")}
              >
                📋 Copiar enlace
              </button>
              <a
                href={tabMobileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qr-open-btn"
              >
                Abrir TinkuTab aquí ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          ✅ {toast}
        </div>
      )}
    </div>
  );
}
