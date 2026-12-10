import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { SessionState } from "@tinkuaula/shared-schemas";

interface TinkuStage3DProps {
  state: SessionState;
}

function disposeGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0]!;
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}

export function TinkuStage3D({ state }: TinkuStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SessionState>(state);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const animTargetsRef = useRef<{
    breathingSphere?: THREE.Mesh;
    balanceBeam?: THREE.Group;
    particles?: THREE.Points;
    orbitObjects: THREE.Object3D[];
  }>({ orbitObjects: [] });

  stateRef.current = state;

  // Inicializar WebGLRenderer + Cámara + Luces
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f172a");
    scene.fog = new THREE.FogExp2("#0f172a", 0.028);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120
    );
    camera.position.set(0, 6.4, 13.5);
    camera.lookAt(0, 1.3, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight("#e0f2fe", "#1e293b", 0.9);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight("#fff7ed", 1.45);
    dirLight.position.set(8, 14, 9);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const rimLight = new THREE.PointLight("#38bdf8", 0.9, 30);
    rimLight.position.set(-8, 6, -6);
    scene.add(rimLight);

    // Plataforma circular base del aula (plano virtual colectivo)
    const baseGeo = new THREE.CylinderGeometry(7.2, 7.8, 0.55, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: "#1e293b",
      roughness: 0.72,
      metalness: 0.15,
    });
    const basePlatform = new THREE.Mesh(baseGeo, baseMat);
    basePlatform.position.y = -0.28;
    basePlatform.receiveShadow = true;
    scene.add(basePlatform);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    // Partículas ambientales
    const pCount = 160;
    const pPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 18;
      pPositions[i * 3 + 1] = Math.random() * 9 + 0.5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: "#bae6fd",
      size: 0.13,
      transparent: true,
      opacity: 0.75,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    animTargetsRef.current.particles = particles;

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;

      const motionFactor = s.paused ? 0.08 : s.udlMode === "lectura_facil" ? 0.4 : 1;

      // Rotación suave de la plataforma colectiva
      dynamicGroup.rotation.y += 0.0022 * motionFactor;

      // Partículas ambientales
      particles.rotation.y = t * 0.03 * motionFactor;
      particles.position.y = Math.sin(t * 0.6) * 0.25 * motionFactor;

      // Esfera de respiración guiada (ciclo 4s inhalar / 4s exhalar)
      const breath = animTargetsRef.current.breathingSphere;
      if (breath) {
        const pulse = 1 + Math.sin(t * 0.85) * 0.34;
        breath.scale.setScalar(pulse);
      }

      // Balanza numérica
      const beam = animTargetsRef.current.balanceBeam;
      if (beam) {
        const tilt = Math.sin(t * 0.9) * 0.05 + ((s.collectiveScore % 20) - 10) * 0.018;
        beam.rotation.z = THREE.MathUtils.lerp(beam.rotation.z, Math.max(-0.26, Math.min(0.26, tilt)), 0.08);
      }

      // Objetos orbitales / flotantes
      animTargetsRef.current.orbitObjects.forEach((obj, idx) => {
        obj.position.y += Math.sin(t * 1.6 + idx) * 0.004 * motionFactor;
        obj.rotation.y += 0.012 * motionFactor;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      disposeGroup(dynamicGroup);
      baseGeo.dispose();
      baseMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Reconstruir escenario 3D según sceneType, udlMode y aportes físicos de las mesas
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const scene = sceneRef.current;
    if (!group || !scene) return;

    disposeGroup(group);
    animTargetsRef.current.breathingSphere = undefined;
    animTargetsRef.current.balanceBeam = undefined;
    animTargetsRef.current.orbitObjects = [];

    const isHighContrast = state.udlMode === "alto_contraste";
    const bgHex = isHighContrast
      ? "#000000"
      : state.sceneType === "bioma_ecosistema"
        ? "#0c2231"
        : state.sceneType === "laboratorio_numerico"
          ? "#111834"
          : state.sceneType === "teatro_cuentos"
            ? "#1f1538"
            : state.sceneType === "mapa_chile_pueblos"
              ? "#1b1d2e"
              : state.sceneType === "taller_arte_musica"
                ? "#1c132d"
                : "#0e222a";

    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isHighContrast ? 0.01 : 0.026);

    const contributions = state.recentContributions;
    const activeCount = Math.max(1, contributions.length);

    const accentColor = (hex: string) => (isHighContrast ? "#FFE600" : hex);

    // 6 pedestales anónimos alrededor (mesa_1 .. mesa_6)
    const tableKeys = ["mesa_1", "mesa_2", "mesa_3", "mesa_4", "mesa_5", "mesa_6"] as const;
    tableKeys.forEach((mesaId, idx) => {
      const angle = (idx / 6) * Math.PI * 2;
      const radius = 5.4;
      const tState = state.tables[mesaId];
      const active = tState.contributionsCount > 0;
      const podHeight = 0.35 + Math.min(1.6, tState.contributionsCount * 0.25);

      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.65, podHeight, 16),
        new THREE.MeshStandardMaterial({
          color: active ? accentColor("#38bdf8") : isHighContrast ? "#333333" : "#334155",
          emissive: active ? accentColor("#0284c7") : "#000000",
          emissiveIntensity: active ? 0.45 : 0,
          roughness: 0.45,
        })
      );
      pod.position.set(Math.cos(angle) * radius, podHeight / 2, Math.sin(angle) * radius);
      pod.castShadow = true;
      group.add(pod);

      if (active) {
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({
            color: accentColor("#fde047"),
            emissive: accentColor("#f59e0b"),
            emissiveIntensity: 0.6,
          })
        );
        orb.position.set(Math.cos(angle) * radius, podHeight + 0.65, Math.sin(angle) * radius);
        group.add(orb);
        animTargetsRef.current.orbitObjects.push(orb);
      }
    });

    if (state.sceneType === "bioma_ecosistema") {
      // Cordillera de los Andes al fondo
      for (let i = -2; i <= 2; i++) {
        const peakH = 2.6 + (2 - Math.abs(i)) * 0.9;
        const peak = new THREE.Mesh(
          new THREE.ConeGeometry(1.5, peakH, 6),
          new THREE.MeshStandardMaterial({
            color: isHighContrast ? "#FFFFFF" : "#64748b",
            roughness: 0.85,
          })
        );
        peak.position.set(i * 1.6, peakH / 2, -3.5);
        group.add(peak);
      }
      // Río azul
      const river = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.08, 9.5),
        new THREE.MeshStandardMaterial({
          color: accentColor("#0ea5e9"),
          emissive: accentColor("#0369a1"),
          emissiveIntensity: 0.35,
          roughness: 0.2,
        })
      );
      river.position.set(0, 0.04, 0.5);
      group.add(river);

      // Sol dinámico
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.85 + state.sceneProgress * 0.004, 24, 24),
        new THREE.MeshStandardMaterial({
          color: "#fde047",
          emissive: "#f59e0b",
          emissiveIntensity: 0.85,
        })
      );
      sun.position.set(3.4, 4.8, -2.5);
      group.add(sun);
      animTargetsRef.current.orbitObjects.push(sun);

      // Araucarias que brotan según progreso y fichas físicas
      const treeCount = Math.min(12, 3 + activeCount);
      for (let i = 0; i < treeCount; i++) {
        const a = (i / treeCount) * Math.PI * 2 + 0.3;
        const r = 1.9 + (i % 3) * 0.85;
        const treeGroup = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.16, 1.5, 8),
          new THREE.MeshStandardMaterial({ color: isHighContrast ? "#FFFFFF" : "#78350f" })
        );
        trunk.position.y = 0.75;
        treeGroup.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 1.35, 8),
          new THREE.MeshStandardMaterial({
            color: isHighContrast ? "#FFE600" : i % 2 === 0 ? "#16a34a" : "#22c55e",
            roughness: 0.6,
          })
        );
        crown.position.y = 1.75;
        treeGroup.add(crown);

        const scale = 0.65 + (state.sceneProgress / 100) * 0.65;
        treeGroup.scale.setScalar(scale);
        treeGroup.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        group.add(treeGroup);
      }
    } else if (state.sceneType === "laboratorio_numerico") {
      // Balanza COPISI central
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.45, 3.2, 16),
        new THREE.MeshStandardMaterial({ color: isHighContrast ? "#FFFFFF" : "#94a3b8" })
      );
      pillar.position.y = 1.6;
      group.add(pillar);

      const beamGroup = new THREE.Group();
      beamGroup.position.y = 3.1;
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.24, 0.36),
        new THREE.MeshStandardMaterial({ color: accentColor("#38bdf8") })
      );
      beamGroup.add(beam);

      for (const side of [-2.7, 2.7]) {
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 0.9, 0.16, 20),
          new THREE.MeshStandardMaterial({ color: accentColor("#fbbf24") })
        );
        plate.position.set(side, -0.75, 0);
        beamGroup.add(plate);
      }
      group.add(beamGroup);
      animTargetsRef.current.balanceBeam = beamGroup;

      // Bloques multibase proporcionales al puntaje colectivo
      const blocks = Math.min(18, Math.max(2, Math.ceil(state.collectiveScore / 5) + activeCount));
      for (let i = 0; i < blocks; i++) {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.62, 0.62),
          new THREE.MeshStandardMaterial({
            color: isHighContrast
              ? "#FFE600"
              : ["#3b82f6", "#6366f1", "#8b5cf6", "#0ea5e9"][i % 4],
            roughness: 0.35,
          })
        );
        cube.position.set((col - 2.5) * 0.9, 0.35 + row * 0.72, 2.3);
        group.add(cube);
      }
    } else if (state.sceneType === "teatro_cuentos") {
      // Arco escénico + libro mágico + estrellas narrativas
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(3.4, 0.28, 16, 48, Math.PI),
        new THREE.MeshStandardMaterial({
          color: accentColor("#a855f7"),
          emissive: accentColor("#7c3aed"),
          emissiveIntensity: 0.4,
        })
      );
      arch.position.set(0, 0.5, -1.6);
      group.add(arch);

      const bookLeft = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.18, 1.5),
        new THREE.MeshStandardMaterial({ color: isHighContrast ? "#FFFFFF" : "#fef3c7" })
      );
      bookLeft.position.set(-1.02, 0.32, 0.8);
      bookLeft.rotation.z = 0.14;
      group.add(bookLeft);

      const bookRight = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.18, 1.5),
        new THREE.MeshStandardMaterial({ color: isHighContrast ? "#FFFFFF" : "#fef3c7" })
      );
      bookRight.position.set(1.02, 0.32, 0.8);
      bookRight.rotation.z = -0.14;
      group.add(bookRight);

      // Tótems narrativos según aportes físicos
      for (let i = 0; i < Math.min(8, activeCount + 2); i++) {
        const star = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42, 0),
          new THREE.MeshStandardMaterial({
            color: isHighContrast ? "#FFE600" : ["#f59e0b", "#ec4899", "#38bdf8", "#a855f7"][i % 4],
            emissive: isHighContrast ? "#FFE600" : "#4c1d95",
            emissiveIntensity: 0.35,
          })
        );
        const angle = (i / Math.max(1, activeCount + 2)) * Math.PI * 2;
        star.position.set(Math.cos(angle) * 2.4, 1.8 + (i % 3) * 0.55, Math.sin(angle) * 1.8);
        group.add(star);
        animTargetsRef.current.orbitObjects.push(star);
      }
    } else if (state.sceneType === "mapa_chile_pueblos") {
      // Franja en relieve de Chile (Norte a Sur) + Cordillera + Océano
      const zones = [
        { z: -3.2, color: "#d97706", h: 1.1 },
        { z: -1.6, color: "#f59e0b", h: 0.9 },
        { z: 0, color: "#16a34a", h: 0.8 },
        { z: 1.6, color: "#15803d", h: 1.0 },
        { z: 3.2, color: "#0284c7", h: 0.7 },
      ];
      zones.forEach((zone, i) => {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, zone.h, 1.45),
          new THREE.MeshStandardMaterial({
            color: isHighContrast ? (i % 2 === 0 ? "#FFE600" : "#FFFFFF") : zone.color,
            roughness: 0.65,
          })
        );
        block.position.set(0, zone.h / 2, zone.z);
        group.add(block);

        // Cima andina al Este
        const andes = new THREE.Mesh(
          new THREE.ConeGeometry(0.65, zone.h + 1.1, 5),
          new THREE.MeshStandardMaterial({ color: isHighContrast ? "#FFFFFF" : "#cbd5e1" })
        );
        andes.position.set(1.5, (zone.h + 1.1) / 2, zone.z);
        group.add(andes);
      });

      // Balizas comunitarias activadas por mesas
      contributions.slice(0, 8).forEach((_, idx) => {
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 2.2, 12),
          new THREE.MeshStandardMaterial({
            color: accentColor("#fde047"),
            emissive: accentColor("#f59e0b"),
            emissiveIntensity: 0.75,
          })
        );
        beacon.position.set(-0.4 + (idx % 3) * 0.45, 1.9, -2.8 + idx * 0.8);
        group.add(beacon);
        animTargetsRef.current.orbitObjects.push(beacon);
      });
    } else if (state.sceneType === "taller_arte_musica") {
      // Escultura cinética + anillos de onda sonora
      const centerKnot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(1.35, 0.34, 96, 16),
        new THREE.MeshStandardMaterial({
          color: accentColor("#ec4899"),
          emissive: accentColor("#8b5cf6"),
          emissiveIntensity: 0.35,
          metalness: 0.3,
          roughness: 0.25,
        })
      );
      centerKnot.position.y = 2.4;
      group.add(centerKnot);
      animTargetsRef.current.orbitObjects.push(centerKnot);

      const ringCount = Math.min(6, 2 + Math.ceil(activeCount / 2));
      for (let i = 0; i < ringCount; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.0 + i * 0.62, 0.08, 12, 48),
          new THREE.MeshStandardMaterial({
            color: isHighContrast ? "#FFE600" : ["#38bdf8", "#f59e0b", "#ec4899", "#22c55e"][i % 4],
            emissive: isHighContrast ? "#FFE600" : "#1e1b4b",
            emissiveIntensity: 0.45,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.4 + i * 0.32;
        group.add(ring);
        animTargetsRef.current.orbitObjects.push(ring);
      }
    } else {
      // cuerpo_movimiento: Esfera de respiración guiada + aura emocional
      const breathSphere = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.6, 2),
        new THREE.MeshStandardMaterial({
          color: accentColor("#38bdf8"),
          emissive: accentColor("#0284c7"),
          emissiveIntensity: 0.55,
          wireframe: false,
          roughness: 0.25,
        })
      );
      breathSphere.position.y = 2.5;
      group.add(breathSphere);
      animTargetsRef.current.breathingSphere = breathSphere;

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(2.6, 0.1, 16, 64),
        new THREE.MeshStandardMaterial({
          color: accentColor("#fbbf24"),
          emissive: accentColor("#f59e0b"),
          emissiveIntensity: 0.6,
        })
      );
      halo.position.y = 2.5;
      halo.rotation.x = Math.PI / 2.6;
      group.add(halo);
      animTargetsRef.current.orbitObjects.push(halo);
    }

    // Arcoíris / Corona de celebración colectiva al llegar al 100% o celebrar
    if (state.celebrationTick > 0 || state.sceneProgress >= 100) {
      const celebrationRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.4, 0.16, 16, 64, Math.PI),
        new THREE.MeshStandardMaterial({
          color: isHighContrast ? "#FFE600" : "#fde047",
          emissive: isHighContrast ? "#FFE600" : "#f59e0b",
          emissiveIntensity: 0.85,
        })
      );
      celebrationRing.position.set(0, 0.8, 0);
      group.add(celebrationRing);
    }
  }, [
    state.sceneType,
    state.udlMode,
    state.sceneProgress,
    state.collectiveScore,
    state.celebrationTick,
    state.recentContributions.length,
    state.tables,
  ]);

  return <div ref={containerRef} className="tinku-stage-3d" aria-label="Escenario 3D Colectivo TinkuAula" />;
}
