"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Kirish sahifasining 3D sahnasi: Al-Xorazmiy davri usturlobi — jez halqa (mater),
 * darajalar shkalasi, oʻyma plastinka, yulduz koʻrsatkichli "rete" va alidada.
 *
 * - Three.js va GSAP faqat shu komponent ochilganda yuklanadi (asosiy bundle'ga kirmaydi).
 * - Kirishda bitta xoreografiya: halqa oʻrnashadi (lead), rete aylanib joyiga tushadi
 *   (support), yulduzlar faqat paydo boʻladi (dekoratsiya).
 * - Koʻrinmay qolganda (boshqa tab / ekran tashqarisi) chizish toʻxtaydi.
 * - prefers-reduced-motion: harakatsiz, bitta kadr chiziladi.
 * - WebGL boʻlmasa hech narsa chizilmaydi — orqadagi girih naqshi qoladi.
 */
export function AstrolabeScene({ className }: { className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const [THREE, { RoomEnvironment }, { gsap }] = await Promise.all([
        import("three"),
        import("three/addons/environments/RoomEnvironment.js"),
        import("gsap"),
      ]);
      if (disposed) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        return; // WebGL yoʻq — girih foni qoladi
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.88;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.display = "block";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
      camera.position.set(0, 0, 10);

      const key = new THREE.DirectionalLight(0xffe2b0, 1.6);
      key.position.set(-3, 4, 6);
      scene.add(key);

      // --- Materiallar -------------------------------------------------
      const brass = new THREE.MeshStandardMaterial({ color: 0xb98a3a, metalness: 0.88, roughness: 0.42 });
      const brassDark = new THREE.MeshStandardMaterial({ color: 0x7d5a1e, metalness: 0.85, roughness: 0.5 });
      const plateMat = new THREE.MeshStandardMaterial({ color: 0x0d2350, metalness: 0.5, roughness: 0.62 });
      const engrave = new THREE.LineBasicMaterial({ color: 0x45c7c0, transparent: true, opacity: 0.55 });

      const disposables: { dispose: () => void }[] = [brass, brassDark, plateMat, engrave, envTex, pmrem];
      const track = <T extends { dispose: () => void }>(g: T) => (disposables.push(g), g);

      const astro = new THREE.Group();
      scene.add(astro);

      // Mater: tashqi halqa va osma halqa (kursi)
      const mater = new THREE.Mesh(track(new THREE.TorusGeometry(2.25, 0.13, 32, 200)), brass);
      astro.add(mater);
      const kursi = new THREE.Mesh(track(new THREE.TorusGeometry(0.28, 0.06, 16, 64)), brass);
      kursi.position.set(0, 2.62, 0);
      astro.add(kursi);
      const kursiBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.24, 0.24, 24)), brass);
      kursiBase.position.set(0, 2.36, 0);
      astro.add(kursiBase);

      // Darajalar shkalasi (360 / 5 = 72 belgi, har 30° uzunroq)
      const tickGeo = track(new THREE.BoxGeometry(0.018, 1, 0.03));
      const ticks = new THREE.InstancedMesh(tickGeo, brassDark, 72);
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const len = i % 6 === 0 ? 0.22 : 0.11;
        const r = 2.1 - len / 2;
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2);
        m4.compose(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.03), q, new THREE.Vector3(1, len, 1));
        ticks.setMatrixAt(i, m4);
      }
      astro.add(ticks);

      // Plastinka va oʻyma chiziqlar (tropiklar + almukantaratlar)
      const plate = new THREE.Mesh(track(new THREE.CircleGeometry(2.14, 128)), plateMat);
      plate.position.z = -0.04;
      astro.add(plate);
      const circle = (r: number, cx = 0, cy = 0, seg = 128) => {
        const pts: InstanceType<typeof THREE.Vector3>[] = [];
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0));
        }
        return pts;
      };
      const engraveGroup = new THREE.Group();
      engraveGroup.position.z = -0.02;
      for (const r of [0.72, 1.18, 1.72]) {
        engraveGroup.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(circle(r))), engrave));
      }
      // almukantaratlar: ufqqa qarab siljigan aylanalar, plastinka ichida kesiladi
      for (let k = 0; k < 7; k++) {
        const r = 0.35 + k * 0.24;
        const cy = 0.62 - k * 0.11;
        const pts = circle(r, 0, cy, 160).filter((p) => p.length() < 2.1);
        if (pts.length > 2) engraveGroup.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), engrave));
      }
      for (const a of [0, Math.PI / 2]) {
        const pts = [new THREE.Vector3(Math.cos(a) * -2.1, Math.sin(a) * -2.1, 0), new THREE.Vector3(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0)];
        engraveGroup.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(pts)), engrave));
      }
      astro.add(engraveGroup);

      // Rete: ekliptika halqasi + yulduz koʻrsatkichlari
      const rete = new THREE.Group();
      rete.position.z = 0.08;
      const ecl = new THREE.Mesh(track(new THREE.TorusGeometry(1.22, 0.045, 12, 160)), brass);
      ecl.position.y = 0.5;
      rete.add(ecl);
      const reteRim = new THREE.Mesh(track(new THREE.TorusGeometry(1.95, 0.05, 12, 200)), brass);
      rete.add(reteRim);
      const pointerGeo = track(new THREE.ConeGeometry(0.06, 0.34, 12));
      const armMat = brass;
      const stars = [
        [0.4, 1.0], [1.2, 1.55], [2.1, 0.8], [2.9, 1.35], [3.6, 0.6], [4.4, 1.5], [5.2, 0.95], [5.8, 1.7],
      ];
      for (const [ang, rad] of stars) {
        const tip = new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
        const rimPt = new THREE.Vector3(Math.cos(ang + 0.35) * 1.95, Math.sin(ang + 0.35) * 1.95, 0);
        const mid = tip.clone().add(rimPt).multiplyScalar(0.5).multiplyScalar(1.12);
        const curve = new THREE.QuadraticBezierCurve3(rimPt, mid, tip);
        rete.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 24, 0.026, 8, false)), armMat));
        const cone = new THREE.Mesh(pointerGeo, brass);
        cone.position.copy(tip);
        const dir = tip.clone().sub(curve.getPoint(0.85)).normalize();
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        rete.add(cone);
      }
      astro.add(rete);

      // Alidada (koʻrish chizgʻichi) va markaziy pin
      const alidade = new THREE.Group();
      alidade.position.z = 0.16;
      const bar = new THREE.Mesh(track(new THREE.BoxGeometry(4.3, 0.12, 0.04)), brass);
      alidade.add(bar);
      for (const x of [-1.75, 1.75]) {
        const vane = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.12, 0.34)), brassDark);
        vane.position.set(x, 0, 0.16);
        alidade.add(vane);
      }
      astro.add(alidade);
      const pin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 20)), brass);
      pin.rotation.x = Math.PI / 2;
      pin.position.z = 0.15;
      astro.add(pin);

      // Yulduzli osmon
      const starCount = 520;
      const pos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 22;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 16;
        pos[i * 3 + 2] = -4 - Math.random() * 8;
      }
      const starGeo = track(new THREE.BufferGeometry());
      starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const starMat = track(
        new THREE.PointsMaterial({ color: 0xcfe9ff, size: 0.035, sizeAttenuation: true, transparent: true, opacity: 0 }),
      );
      scene.add(new THREE.Points(starGeo, starMat));

      // Joylashuv: panelning yuqori-oʻng qismida, biroz qiyshaygan
      const base = { rx: -0.32, ry: 0.42 };
      astro.rotation.set(base.rx, base.ry, 0);

      // --- Oʻlcham ------------------------------------------------------
      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = `${w}px`;
        renderer.domElement.style.height = `${h}px`;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        // tor panelda usturlob kichrayadi va yuqoriga chiqadi (matnga joy qoladi)
        // tor yoki past panelda usturlob kichrayadi va yuqori-oʻngga chiqadi (matnga joy qoladi)
        const s = Math.min(1, (w / h) * 1.1, h / 900);
        astro.scale.setScalar(s * 0.6);
        astro.position.set(w / h > 0.9 ? 1.45 + (1 - s) * 1.2 : 0.55, 1.05 + (1 - s) * 1.1, 0);
        render();
      };
      const render = () => renderer.render(scene, camera);
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // --- Sichqoncha bilan yengil qiyalik --------------------------------
      const target = { x: 0, y: 0 };
      const onPointer = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        target.x = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
        target.y = ((e.clientY - r.top) / r.height - 0.5) * 0.25;
      };

      // --- Animatsiya halqasi -------------------------------------------
      let raf = 0;
      let visible = true;
      const timer = new THREE.Timer();
      const tick = () => {
        raf = 0;
        if (!visible || document.hidden) return;
        timer.update();
        const dt = Math.min(timer.getDelta(), 0.05);
        rete.rotation.z += dt * 0.06;
        alidade.rotation.z -= dt * 0.025;
        astro.rotation.x += (base.rx + target.y - astro.rotation.x) * 0.04;
        astro.rotation.y += (base.ry + target.x - astro.rotation.y) * 0.04;
        render();
        raf = requestAnimationFrame(tick);
      };
      const start = () => {
        if (!raf && !reduced) {
          timer.update();
          raf = requestAnimationFrame(tick);
        }
      };
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) start();
      });
      io.observe(host);
      const onVis = () => !document.hidden && start();
      document.addEventListener("visibilitychange", onVis);

      resize();
      setReady(true);

      let tl: ReturnType<typeof gsap.timeline> | null = null;
      if (reduced) {
        starMat.opacity = 0.75;
        alidade.rotation.z = -0.5;
        render();
      } else {
        window.addEventListener("pointermove", onPointer, { passive: true });
        // Lead: halqa oʻrnashadi; Support: rete va alidada aylanib keladi; Dekoratsiya: yulduzlar
        tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.from(astro.rotation, { z: -0.9, duration: 1.6 }, 0)
          .from(astro.scale, { x: 0.5, y: 0.5, z: 0.5, duration: 1.6 }, 0)
          .from(rete.rotation, { z: -2.4, duration: 2.1 }, 0.12)
          .fromTo(alidade.rotation, { z: 1.4 }, { z: -0.5, duration: 2.2 }, 0.2)
          .to(starMat, { opacity: 0.75, duration: 1.4, ease: "power2.out" }, 0.3);
        start();
      }

      cleanup = () => {
        tl?.kill();
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("pointermove", onPointer);
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh || o instanceof THREE.Line || o instanceof THREE.Points) o.geometry?.dispose();
        });
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={cn("transition-opacity duration-700 ease-out", ready ? "opacity-100" : "opacity-0", className)}
    />
  );
}
