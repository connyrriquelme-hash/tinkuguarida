import { useEffect, useRef } from "react";
import * as THREE from "three";
import { MESAS_AULA, MESA_DESIGN, type SessionState } from "@tinkuaula/shared-schemas";

export type CameraPreset = "panoramica" | "pedestales" | "calma";

interface TinkuStage3DProps {
  state: SessionState;
  cameraPreset: CameraPreset;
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

export function TinkuStage3D({ state, cameraPreset }: TinkuStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SessionState>(state);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const animTargetsRef = useRef<{
    breathingSphere?: THREE.Mesh;
    balanceBeam?: THREE.Group;
    particles?: THREE.Points;
    orbitObjects: THREE.Object3D[];
  }>({ orbitObjects: [] });

  stateRef.current = state;
  presetRef.current = cameraPreset;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F4EFE4");
    scene.fog = new THREE.FogExp2("#F4EFE4", 0.02);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120
    );
    camera.position.set(0, 6.6, 13.8);
    camera.lookAt(0, 1.4, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight("#FFFDF8", "#CBD5E1", 1.15);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight("#FFF7ED", 1.35);
    dirLight.position.set(8, 15, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    scene.add(dirLight);

    const warmRim = new THREE.PointLight("#F59E0B", 0.65, 32);
    warmRim.position.set(-8, 6, -5);
    scene.add(warmRim);

    const baseGeo = new THREE.CylinderGeometry(7.3, 7.9, 0.55, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: "#E5DEC9",
      roughness: 0.78,
      metalness: 0.08,
    });
    const basePlatform = new THREE.Mesh(baseGeo, baseMat);
    basePlatform.position.y = -0.28;
    basePlatform.receiveShadow = true;
    scene.add(basePlatform);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const pCount = 120;
    const pPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 18;
      pPositions[i * 3 + 1] = Math.random() * 8 + 0.6;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: "#D95D39",
      size: 0.14,
      transparent: true,
      opacity: 0.45,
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
    const targetCamPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;
      const preset = presetRef.current;

      const isCalm = preset === "calma" || s.paused || reducedMotion;
      const motionFactor = isCalm ? 0.06 : s.udlMode === "lectura_facil" ? 0.35 : 1;

      if (preset === "pedestales") {
        targetCamPos.set(0, 4.1, 9.6);
        targetLook.set(0, 1.0, 1.8);
      } else if (preset === "calma") {
        targetCamPos.set(0, 8.2, 15.2);
        targetLook.set(0, 1.5, 0);
      } else {
        targetCamPos.set(0, 6.6, 13.8);
        targetLook.set(0, 1.4, 0);
      }
      camera.position.lerp(targetCamPos, 0.05);
      camera.lookAt(targetLook);

      dynamicGroup.rotation.y += 0.002 * motionFactor;
      particles.visible = preset !== "calma";
      particles.rotation.y = t * 0.025 * motionFactor;

      const breath = animTargetsRef.current.breathingSphere;
      if (breath) {
        const pulse = 1 + Math.sin(t * 0.8) * (isCalm ? 0.14 : 0.3);
        breath.scale.setScalar(pulse);
      }

      const beam = animTargetsRef.current.balanceBeam;
      if (beam) {
        const tilt = Math.sin(t * 0.8) * 0.04 + ((s.collectiveScore % 20) - 10) * 0.015;
        beam.rotation.z = THREE.MathUtils.lerp(
          beam.rotation.z,
          Math.max(-0.24, Math.min(0.24, tilt)),
          0.08
        );
      }

      animTargetsRef.current.orbitObjects.forEach((obj, idx) => {
        obj.position.y += Math.sin(t * 1.4 + idx) * 0.003 * motionFactor;
        obj.rotation.y += 0.01 * motionFactor;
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
      ? "#FFF9DB"
      : state.sceneType === "bioma_ecosistema"
        ? "#EAF4EC"
        : state.sceneType === "laboratorio_numerico"
          ? "#EBF2FA"
          : state.sceneType === "teatro_cuentos"
            ? "#F4EEF9"
            : state.sceneType === "mapa_chile_pueblos"
              ? "#F6EFE4"
              : state.sceneType === "taller_arte_musica"
                ? "#FBF0EC"
                : "#EAF5F2";

    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isHighContrast ? 0.008 : 0.018);

    const activeCount = Math.max(1, state.recentContributions.length);
    const inkOrColor = (hex: string) => (isHighContrast ? "#090D16" : hex);

    // 6 pedestales codificados con paleta Okabe-Ito (Mesa 1 a Mesa 6)
    MESAS_AULA.forEach((mesaId, idx) => {
      const angle = (idx / 6) * Math.PI * 2 + Math.PI / 6;
      const radius = 5.4;
      const tState = state.tables[mesaId];
      const design = MESA_DESIGN[mesaId];
      const active = tState.contributionsCount > 0;
      const podHeight = 0.45 + Math.min(1.6, tState.contributionsCount * 0.28);

      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.68, podHeight, 20),
        new THREE.MeshStandardMaterial({
          color: active ? design.colorHex : isHighContrast ? "#CBD5E1" : "#D6CEB8",
          roughness: 0.45,
        })
      );
      pod.position.set(Math.cos(angle) * radius, podHeight / 2, Math.sin(angle) * radius);
      pod.castShadow = true;
      group.add(pod);

      if (active) {
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36, 0),
          new THREE.MeshStandardMaterial({
            color: design.colorHex,
            emissive: design.colorHex,
            emissiveIntensity: 0.28,
          })
        );
        orb.position.set(Math.cos(angle) * radius, podHeight + 0.65, Math.sin(angle) * radius);
        group.add(orb);
        animTargetsRef.current.orbitObjects.push(orb);
      }
    });

    if (state.sceneType === "bioma_ecosistema") {
      for (let i = -2; i <= 2; i++) {
        const peakH = 2.6 + (2 - Math.abs(i)) * 0.85;
        const peak = new THREE.Mesh(
          new THREE.ConeGeometry(1.5, peakH, 6),
          new THREE.MeshStandardMaterial({ color: inkOrColor("#94A3B8"), roughness: 0.85 })
        );
        peak.position.set(i * 1.6, peakH / 2, -3.5);
        group.add(peak);
      }
      const river = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.1, 9.5),
        new THREE.MeshStandardMaterial({ color: "#1D6FA5", roughness: 0.25 })
      );
      river.position.set(0, 0.05, 0.5);
      group.add(river);

      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.85 + state.sceneProgress * 0.004, 24, 24),
        new THREE.MeshStandardMaterial({ color: "#E69F00", emissive: "#C97A16", emissiveIntensity: 0.4 })
      );
      sun.position.set(3.5, 4.8, -2.5);
      group.add(sun);
      animTargetsRef.current.orbitObjects.push(sun);

      const treeCount = Math.min(12, 3 + activeCount);
      for (let i = 0; i < treeCount; i++) {
        const a = (i / treeCount) * Math.PI * 2 + 0.3;
        const r = 1.9 + (i % 3) * 0.85;
        const treeGroup = new THREE.Group();
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.17, 1.45, 8),
          new THREE.MeshStandardMaterial({ color: "#8B5A2B" })
        );
        trunk.position.y = 0.72;
        treeGroup.add(trunk);

        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 1.35, 8),
          new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? "#2A7B5C" : "#009E73", roughness: 0.6 })
        );
        crown.position.y = 1.72;
        treeGroup.add(crown);

        treeGroup.scale.setScalar(0.68 + (state.sceneProgress / 100) * 0.6);
        treeGroup.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        group.add(treeGroup);
      }
    } else if (state.sceneType === "laboratorio_numerico") {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.46, 3.2, 16),
        new THREE.MeshStandardMaterial({ color: "#64748B" })
      );
      pillar.position.y = 1.6;
      group.add(pillar);

      const beamGroup = new THREE.Group();
      beamGroup.position.y = 3.1;
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.25, 0.36),
        new THREE.MeshStandardMaterial({ color: "#1D6FA5" })
      );
      beamGroup.add(beam);

      for (const side of [-2.7, 2.7]) {
        const plate = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 0.9, 0.16, 20),
          new THREE.MeshStandardMaterial({ color: "#E69F00" })
        );
        plate.position.set(side, -0.75, 0);
        beamGroup.add(plate);
      }
      group.add(beamGroup);
      animTargetsRef.current.balanceBeam = beamGroup;

      const blocks = Math.min(18, Math.max(2, Math.ceil(state.collectiveScore / 5) + activeCount));
      for (let i = 0; i < blocks; i++) {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const cube = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.62, 0.62),
          new THREE.MeshStandardMaterial({
            color: ["#1D6FA5", "#D95D39", "#2A7B5C", "#8E5EC6"][i % 4],
            roughness: 0.35,
          })
        );
        cube.position.set((col - 2.5) * 0.9, 0.35 + row * 0.72, 2.3);
        group.add(cube);
      }
    } else if (state.sceneType === "teatro_cuentos") {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(3.4, 0.28, 16, 48, Math.PI),
        new THREE.MeshStandardMaterial({ color: "#8E5EC6" })
      );
      arch.position.set(0, 0.5, -1.6);
      group.add(arch);

      const bookLeft = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.18, 1.5),
        new THREE.MeshStandardMaterial({ color: "#FFFDF8" })
      );
      bookLeft.position.set(-1.02, 0.32, 0.8);
      bookLeft.rotation.z = 0.14;
      group.add(bookLeft);

      const bookRight = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.18, 1.5),
        new THREE.MeshStandardMaterial({ color: "#FFFDF8" })
      );
      bookRight.position.set(1.02, 0.32, 0.8);
      bookRight.rotation.z = -0.14;
      group.add(bookRight);

      for (let i = 0; i < Math.min(8, activeCount + 2); i++) {
        const star = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42, 0),
          new THREE.MeshStandardMaterial({
            color: ["#D95D39", "#E69F00", "#1D6FA5", "#8E5EC6"][i % 4],
          })
        );
        const angle = (i / Math.max(1, activeCount + 2)) * Math.PI * 2;
        star.position.set(Math.cos(angle) * 2.4, 1.8 + (i % 3) * 0.5, Math.sin(angle) * 1.8);
        group.add(star);
        animTargetsRef.current.orbitObjects.push(star);
      }
    } else if (state.sceneType === "mapa_chile_pueblos") {
      const zones = [
        { z: -3.2, color: "#D97706", h: 1.1 },
        { z: -1.6, color: "#E69F00", h: 0.9 },
        { z: 0, color: "#2A7B5C", h: 0.85 },
        { z: 1.6, color: "#009E73", h: 1.0 },
        { z: 3.2, color: "#1D6FA5", h: 0.75 },
      ];
      zones.forEach((zone) => {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, zone.h, 1.45),
          new THREE.MeshStandardMaterial({ color: zone.color, roughness: 0.65 })
        );
        block.position.set(0, zone.h / 2, zone.z);
        group.add(block);
      });
    } else if (state.sceneType === "taller_arte_musica") {
      const centerKnot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(1.3, 0.34, 96, 16),
        new THREE.MeshStandardMaterial({ color: "#D95D39", roughness: 0.3 })
      );
      centerKnot.position.y = 2.4;
      group.add(centerKnot);
      animTargetsRef.current.orbitObjects.push(centerKnot);

      for (let i = 0; i < Math.min(6, 2 + Math.ceil(activeCount / 2)); i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(2.0 + i * 0.6, 0.08, 12, 48),
          new THREE.MeshStandardMaterial({
            color: ["#1D6FA5", "#E69F00", "#8E5EC6", "#2A7B5C"][i % 4],
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.4 + i * 0.32;
        group.add(ring);
        animTargetsRef.current.orbitObjects.push(ring);
      }
    } else {
      const breathSphere = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.55, 2),
        new THREE.MeshStandardMaterial({ color: "#56B4E9", roughness: 0.3 })
      );
      breathSphere.position.y = 2.5;
      group.add(breathSphere);
      animTargetsRef.current.breathingSphere = breathSphere;
    }

    if (state.celebrationTick > 0 || state.sceneProgress >= 100) {
      const celebrationRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.4, 0.16, 16, 64, Math.PI),
        new THREE.MeshStandardMaterial({ color: "#E69F00", emissive: "#C97A16", emissiveIntensity: 0.4 })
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
