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

const PORTAL_APPS: readonly PortalAppDescriptor[] = [
  {
    id: "proyector",
    title: "Proyector 3D Tinku",
    roleLabel: "Para los niños · Pantalla de Sala",
    subtitle: "Escenarios 3D interactivos con consignas en Andika, apoyos DUA en vivo y voz es-CL.",
    baseUrl: "https://proyector.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-proyector.pages.dev",
    accentVar: "var(--accent-river)",
    accentHex: "#1D6FA5",
    highlights: ["6 Biomas 3D", "3 Momentos de Clase", "Galería Viva"],
    supportsPreviewParam: true,
  },
  {
    id: "tinkutab",
    title: "TinkuTab",
    roleLabel: "Para el docente · Batuta Móvil",
    subtitle: "Control con una mano de pie en sala: voz Push-to-Talk, escáner ArUco 4×4 y campana amable.",
    baseUrl: "https://tab.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-tab.pages.dev",
    accentVar: "var(--brand-tinku)",
    accentHex: "#D95D39",
    highlights: ["Ergonomía Thumb-Zone", "Voz + Escáner ArUco", "Campana Amable"],
    supportsPreviewParam: true,
  },
  {
    id: "observatorio",
    title: "Observatorio UTP",
    roleLabel: "Para equipo UTP · Analítica",
    subtitle: "Índice de equidad entre mesas, uso de apoyos DUA y descarga CSV sin datos personales.",
    baseUrl: "https://utp.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-utp.pages.dev",
    accentVar: "var(--accent-forest)",
    accentHex: "#2A7B5C",
    highlights: ["Cero PII Escolar", "Equidad Mesa 1–6", "Exportación CSV"],
    supportsPreviewParam: false,
  },
  {
    id: "bitacora",
    title: "Bitácora Tinku",
    roleLabel: "Para las mesas · Ficha Imprimible",
    subtitle: "Personalizador Carta/A4 con pautas de escritura NT1–4.°B y marcadores ArUco 4×4 protegidos.",
    baseUrl: "https://bitacora.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-bitacora.pages.dev",
    accentVar: "var(--accent-lilac)",
    accentHex: "#8E5EC6",
    highlights: ["Pautas NT1 a 4.°B", "Consigna Editable", "Impresión Limpia"],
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
    const valid = getAreasForNivel(
      (initialParams.get("nivel") as NivelEducativo) || "2B"
    );
    if (param && valid.some((a) => a.id === param)) return param;
    return valid[0]!.id;
  });

  const [salaInput, setSalaInput] = useState<string>(
    () => sanitizeSala(initialParams.get("sala") ?? "AULA-2B") || "AULA-2B"
  );
  const salaCode = useMemo(() => sanitizeSala(salaInput) || `AULA-${nivel}`, [salaInput, nivel]);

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
    proyector: "live",
    tinkutab: "live",
    observatorio: "live",
    bitacora: "live",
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
    const p = new URLSearchParams({
      sala: salaCode,
      nivel,
      asignatura,
    });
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
      [id]: prev[id] === "live" ? "schematic" : "live",
    }));
  };

  return (
    <div className="portal-shell" data-udl={udlView}>
      {/* Cabecera acogedora con píldora técnica discreta y colapsable arriba a la derecha */}
      <header className="portal-header">
        <div className="header-brand">
          <div className="brand-eyebrow">MINEDUC CHILE · PREKÍNDER (NT1) A 4.° BÁSICO</div>
          <h1>TinkuAula · Aula Físico-Digital</h1>
          <p className="brand-lead">
            Los niños trabajan con lápiz, papel y fichas manipulativas <strong>ArUco 4×4</strong> en
            sus mesas; la pizarra 3D colectiva cobra vida sin pantallas individuales.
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
              title={soundMuted ? "Activar sonidos de marimba" : "Silenciar sonidos pedagógicos"}
              aria-label="Alternar sonido pedagógico"
            >
              {soundMuted ? "🔇" : "🔔"}
            </button>
          </div>

          {/* Píldora discreta colapsable de salud API + selector DNS */}
          <div className="tech-pill-wrap">
            <button
              type="button"
              className={`tech-pill health-${health.status}`}
              onClick={() => setTechDrawerOpen((o) => !o)}
              aria-expanded={techDrawerOpen}
            >
              <span className="health-dot" />
              <span className="tech-pill-text">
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
                  <span>Ruta de entornos:</span>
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
                  🔄 Comprobar conexión ahora
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Pre-configurador Interactivo de Clase + QR Móvil */}
      <section className="preconfig-panel" aria-label="Pre-configurador Interactivo de Clase">
        <div className="preconfig-fields">
          <div className="preconfig-head">
            <h2>Prepara tu clase en 10 segundos</h2>
            <code className="propagated-code">?{queryParams}</code>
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

          <div className="preconfig-row">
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

            <label className="input-group sala-group">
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
                  ✨ Generar ({`AULA-${nivel}`})
                </button>
              </div>
            </label>
          </div>
        </div>

        {/* Código QR local para el celular docente */}
        <div className="qr-card">
          <div
            className="qr-frame"
            aria-label={`Código QR para abrir TinkuTab en la sala ${salaCode}`}
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div className="qr-copy">
            <span className="qr-tag">CELULAR DOCENTE · TINKUTAB</span>
            <strong>Escanea y controla tu aula</strong>
            <p className="qr-hint">
              Abre <code>{salaCode}</code> ({nivel}) directamente en tu teléfono sin instalar apps.
            </p>
            <div className="qr-btns">
              <a
                href={tabMobileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="qr-open-btn"
              >
                Abrir TinkuTab ↗
              </a>
              <button
                type="button"
                className="qr-copy-btn"
                onClick={() => void handleCopyLink(tabMobileUrl, "TinkuTab móvil")}
              >
                📋 Copiar
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Grilla 2x2 de los 4 Entornos */}
      <main className="portal-grid" aria-label="Entornos del ecosistema TinkuAula">
        {PORTAL_APPS.map((app) => {
          const resolved = resolveAppBase(app);
          return (
            <PortalThumbCard
              key={app.id}
              app={app}
              resolvedBaseUrl={resolved.url}
              usingFallback={resolved.usingFallback}
              queryParams={queryParams}
              salaCode={salaCode}
              mode={cardModes[app.id]}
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

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          ✅ {toast}
        </div>
      )}
    </div>
  );
}
