import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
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
    subtitle: "Pantalla de aula / Biomas 3D + HUD UDL en vivo y síntesis de voz es-CL",
    badge: "PIZARRA VIRTUAL COLECTIVA",
    baseUrl: "https://proyector.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-proyector.pages.dev",
    accentHex: "#38bdf8",
    highlights: ["6 Escenas Three.js", "4 Modos UDL/DUA", "Voz es-CL"],
    supportsPreviewParam: true,
  },
  {
    id: "tinkutab",
    title: "TinkuTab",
    subtitle: "Batuta docente móvil y M5Stack TAB5 / Voz Push-to-Talk + Escáner ArUco 4×4",
    badge: "CONTROLADOR DOCENTE PWA",
    baseUrl: "https://tab.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-tab.pages.dev",
    accentHex: "#f59e0b",
    highlights: ["1280×720 TAB5 / Móvil", "ArUco Offline", "Push-to-Talk"],
    supportsPreviewParam: true,
  },
  {
    id: "observatorio",
    title: "Observatorio UTP",
    subtitle: "Analítica multimodal de enactment, tiempos UDL y equidad por mesa sin PII + CSV",
    badge: "INVESTIGACIÓN Y GESTIÓN UTP",
    baseUrl: "https://utp.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-utp.pages.dev",
    accentHex: "#10b981",
    highlights: ["Ética Cero PII", "Equidad mesa_1–mesa_6", "Exportación CSV"],
    supportsPreviewParam: false,
  },
  {
    id: "bitacora",
    title: "Bitácora Tinku",
    subtitle: "Generador imprimible Carta/A4 de hojas híbridas y fichas manipulativas ArUco 4×4",
    badge: "MATERIAL FÍSICO TANGIBLE",
    baseUrl: "https://bitacora.tinkuguarida.app",
    pagesFallbackUrl: "https://tinkuguarida-bitacora.pages.dev",
    accentHex: "#a855f7",
    highlights: ["Carta Chile / A4", "DICT_4X4_50 Vectorial", "PDF Imprimible"],
    supportsPreviewParam: false,
  },
];

const QUICK_ROOM_PRESETS = ["AULA-01", "NT2-BOSQUE", "2B-MAT", "4B-CHILE"] as const;

interface HealthState {
  status: "checking" | "online" | "offline";
  latencyMs: number | null;
  environment?: string;
  privacyMode?: string;
}

function sanitizeSala(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
  return cleaned;
}

function generateRoomCode(): string {
  const prefixes = ["AULA", "NT1", "NT2", "1B", "2B", "3B", "4B"];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)]!;
  const num = String(Math.floor(10 + Math.random() * 89));
  return `${prefix}-${num}`;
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
  const [salaInput, setSalaInput] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return sanitizeSala(params.get("sala") ?? "AULA-01") || "AULA-01";
  });
  const salaCode = useMemo(() => sanitizeSala(salaInput) || "AULA-01", [salaInput]);

  const [domainPref, setDomainPref] = useState<DomainPreference>("auto");
  const [customReachable, setCustomReachable] = useState<Record<PortalAppId, boolean>>({
    proyector: true,
    tinkutab: true,
    observatorio: true,
    bitacora: true,
  });

  const [globalMode, setGlobalMode] = useState<PreviewMode>("live");
  const [cardModes, setCardModes] = useState<Record<PortalAppId, PreviewMode>>({
    proyector: "live",
    tinkutab: "live",
    observatorio: "live",
    bitacora: "live",
  });

  const [health, setHealth] = useState<HealthState>({ status: "checking", latencyMs: null });
  const [qrSvg, setQrSvg] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const resolveAppBase = useCallback(
    (app: PortalAppDescriptor): { url: string; usingFallback: boolean } => {
      if (domainPref === "pages") {
        return { url: app.pagesFallbackUrl, usingFallback: true };
      }
      if (domainPref === "custom") {
        return { url: app.baseUrl, usingFallback: false };
      }
      if (!customReachable[app.id]) {
        return { url: app.pagesFallbackUrl, usingFallback: true };
      }
      return { url: app.baseUrl, usingFallback: false };
    },
    [domainPref, customReachable]
  );

  const tabApp = PORTAL_APPS[1]!;
  const tabResolved = useMemo(() => resolveAppBase(tabApp), [resolveAppBase, tabApp]);
  const tabMobileUrl = useMemo(
    () => `${tabResolved.url}?sala=${encodeURIComponent(salaCode)}`,
    [tabResolved.url, salaCode]
  );

  // Verificar disponibilidad DNS/HTTP de los 4 subdominios *.tinkuguarida.app (con respaldo automático a *.pages.dev)
  const checkCustomSubdomains = useCallback(async () => {
    const entries = await Promise.all(
      PORTAL_APPS.map(async (app) => {
        const ok = await probeEndpointReachable(app.baseUrl);
        return [app.id, ok] as const;
      })
    );
    setCustomReachable({
      proyector: entries.find(([id]) => id === "proyector")?.[1] ?? true,
      tinkutab: entries.find(([id]) => id === "tinkutab")?.[1] ?? true,
      observatorio: entries.find(([id]) => id === "observatorio")?.[1] ?? true,
      bitacora: entries.find(([id]) => id === "bitacora")?.[1] ?? true,
    });
  }, []);

  useEffect(() => {
    void checkCustomSubdomains();
  }, [checkCustomSubdomains]);

  // Consultar estado en vivo del Worker Orquestador
  const checkOrchestratorHealth = useCallback(async () => {
    const started = performance.now();
    try {
      const res = await fetch(`${API_URL}/api/health`, { cache: "no-store" });
      const latencyMs = Math.round(performance.now() - started);
      if (!res.ok) {
        setHealth({ status: "offline", latencyMs });
        return;
      }
      const data = (await res.json()) as {
        status?: string;
        environment?: string;
        privacyMode?: string;
      };
      setHealth({
        status: data.status === "ok" ? "online" : "offline",
        latencyMs,
        environment: data.environment,
        privacyMode: data.privacyMode,
      });
    } catch {
      setHealth({ status: "offline", latencyMs: null });
    }
  }, []);

  useEffect(() => {
    void checkOrchestratorHealth();
    const timer = window.setInterval(() => {
      void checkOrchestratorHealth();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [checkOrchestratorHealth]);

  // Generar código QR SVG localmente (100% offline, sin APIs externas)
  useEffect(() => {
    let active = true;
    void QRCode.toString(tabMobileUrl, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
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

  const applyGlobalMode = (nextMode: PreviewMode) => {
    setGlobalMode(nextMode);
    setCardModes({
      proyector: nextMode,
      tinkutab: nextMode,
      observatorio: nextMode,
      bitacora: nextMode,
    });
  };

  const toggleSingleCardMode = (id: PortalAppId) => {
    setCardModes((prev) => ({
      ...prev,
      [id]: prev[id] === "live" ? "schematic" : "live",
    }));
  };

  const handleCopyTabUrl = async () => {
    try {
      await navigator.clipboard.writeText(tabMobileUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="portal-shell">
      {/* Cabecera Institucional */}
      <header className="portal-header">
        <div className="header-brand">
          <div className="eyebrow">TINKUGUARIDA.APP · CURRÍCULUM MINEDUC CHILE (NT1 A 4.° BÁSICO)</div>
          <h1>TinkuAula · Ecosistema Físico-Digital Inverso</h1>
          <p>
            Portal de ingreso unificado para aulas sin pantallas individuales: fichas físicas{" "}
            <strong>ArUco 4×4</strong> en mesa acopladas a entornos 3D colectivos con accesibilidad{" "}
            <strong>UDL/DUA</strong> en vivo y privacidad escolar (<strong>Cero PII</strong>).
          </p>
        </div>

        <div className="health-panel">
          <div className={`health-pill health-${health.status}`}>
            <span className="health-dot" />
            <div>
              <strong>
                {health.status === "online"
                  ? "Orquestador Edge Online"
                  : health.status === "checking"
                    ? "Verificando Orquestador..."
                    : "Orquestador sin respuesta"}
              </strong>
              <small>
                {API_URL.replace(/^https?:\/\//, "")}
                {health.latencyMs !== null ? ` · ${health.latencyMs} ms` : ""}
                {health.privacyMode ? ` · ${health.privacyMode}` : ""}
              </small>
            </div>
          </div>
          <button
            type="button"
            className="refresh-health-btn"
            onClick={() => {
              void checkOrchestratorHealth();
              void checkCustomSubdomains();
            }}
            title="Volver a consultar /api/health y disponibilidad DNS"
          >
            🔄 Verificar
          </button>
        </div>
      </header>

      {/* Barra de Ingreso Rápido a Sala + QR Móvil Local para TinkuTab */}
      <section className="quick-entry-bar" aria-label="Ingreso Rápido a Sala">
        <div className="quick-entry-controls">
          <div className="quick-title-row">
            <h2>Ingreso Rápido a Sala</h2>
            <span className="param-badge">?sala={salaCode}</span>
          </div>
          <p className="quick-desc">
            Escribe o genera un código de aula. Todos los entornos y el código QR móvil se enlazan
            automáticamente a esta sesión.
          </p>

          <div className="sala-input-row">
            <input
              type="text"
              value={salaInput}
              onChange={(e) => setSalaInput(e.target.value)}
              placeholder="Ej. AULA-01"
              aria-label="Código de sala"
            />
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setSalaInput(generateRoomCode())}
            >
              🎲 Generar código
            </button>
          </div>

          <div className="preset-row">
            {QUICK_ROOM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={salaCode === preset ? "preset-chip active" : "preset-chip"}
                onClick={() => setSalaInput(preset)}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="preview-mode-switch" role="group" aria-label="Modo de vista previa y ruta de red">
            <span className="switch-label">Tarjetas:</span>
            <button
              type="button"
              className={globalMode === "live" ? "switch-btn active" : "switch-btn"}
              onClick={() => applyGlobalMode("live")}
            >
              🖥️ Miniatura en vivo
            </button>
            <button
              type="button"
              className={globalMode === "schematic" ? "switch-btn active" : "switch-btn"}
              onClick={() => applyGlobalMode("schematic")}
            >
              ⚡ Esquema interactivo
            </button>

            <span className="switch-label switch-sep">Ruta DNS:</span>
            <button
              type="button"
              className={domainPref === "auto" ? "switch-btn active" : "switch-btn"}
              onClick={() => setDomainPref("auto")}
              title="Usa *.tinkuguarida.app y respalda automáticamente en *.pages.dev si un subdominio no resuelve"
            >
              🛡️ Auto
            </button>
            <button
              type="button"
              className={domainPref === "custom" ? "switch-btn active" : "switch-btn"}
              onClick={() => setDomainPref("custom")}
            >
              *.tinkuguarida.app
            </button>
            <button
              type="button"
              className={domainPref === "pages" ? "switch-btn active" : "switch-btn"}
              onClick={() => setDomainPref("pages")}
            >
              *.pages.dev
            </button>
          </div>
        </div>

        {/* QR SVG local para abrir TinkuTab en celular */}
        <div className="qr-dock">
          <div
            className="qr-box"
            aria-label={`Código QR para abrir TinkuTab en la sala ${salaCode}`}
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div className="qr-info">
            <span className="qr-eyebrow">
              ESCANEAR CON CELULAR DOCENTE{tabResolved.usingFallback ? " · RESPALDO PAGES" : ""}
            </span>
            <strong>Abrir TinkuTab en {salaCode}</strong>
            <code className="qr-url">{tabMobileUrl}</code>
            <div className="qr-actions">
              <a
                href={tabMobileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mini-link-btn"
              >
                Abrir TinkuTab ↗
              </a>
              <button type="button" className="mini-copy-btn" onClick={() => void handleCopyTabUrl()}>
                {copied ? "✅ Copiado" : "📋 Copiar enlace"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Grilla 2x2 de los 4 Entornos TinkuAula */}
      <main className="portal-grid" aria-label="Entornos del ecosistema TinkuAula">
        {PORTAL_APPS.map((app) => {
          const resolved = resolveAppBase(app);
          return (
            <PortalThumbCard
              key={app.id}
              app={app}
              resolvedBaseUrl={resolved.url}
              usingFallback={resolved.usingFallback}
              salaCode={salaCode}
              mode={cardModes[app.id]}
              onToggleMode={() => toggleSingleCardMode(app.id)}
            />
          );
        })}
      </main>

      <footer className="portal-footer">
        <span>
          TinkuAula · Orquestación Físico-Digital Inversa (NT1–4.° Básico MINEDUC) · Cero biometría ·
          Cero PII
        </span>
        <span>Dominio activo: tinkuguarida.app · API Edge: api.tinkuguarida.app</span>
      </footer>
    </div>
  );
}
