"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * Daraja oshganda: jezdan quyilgan sakkiz qirrali girih yulduzi aylanib keladi va
 * daraja raqami yulduz oʻrnashgan paytda yangisiga oʻtadi.
 *
 * Xoreografiya (bitta voqea — bitta harakat):
 *   Fon        — dekoratsiya, 0 ms, 200 ms, faqat shaffoflik
 *   Yulduz     — lead, 0 ms, 1100 ms, kichik+aylangan holatdan oʻrnashadi (expo.out)
 *   Raqam      — support, 450 ms, eski→yangi daraja hisoblanadi, yulduz oʻrnashishi bilan tugaydi
 *   Unvon/tugma — dekoratsiya, 650 ms, faqat paydo boʻladi; tugma darhol bosiladigan
 * Chiqish — hammasi birga, 180 ms. Reduced motion: harakatsiz, faqat paydo boʻlish.
 *
 * Esc ishlatilmaydi: arena toʻliq ekranda, Esc u yerda qoidabuzarlik hisoblanadi.
 */
export function LevelUpOverlay({
  from,
  to,
  title,
  rank,
  continueLabel,
  onClose,
}: {
  from: number;
  to: number;
  title: string;
  rank: string;
  continueLabel: string;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const root = rootRef.current;
    const host = canvasHost.current;
    if (!root || !host) return;
    let disposed = false;
    let cleanup = () => {};
    btnRef.current?.focus({ preventScroll: true });

    (async () => {
      const [THREE, { RoomEnvironment }, { gsap }] = await Promise.all([
        import("three"),
        import("three/addons/environments/RoomEnvironment.js"),
        import("gsap"),
      ]);
      if (disposed) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // --- Matn xoreografiyasi (WebGL boʻlmasa ham ishlaydi) ----------------
      const counter = { v: from };
      const num = numRef.current;
      const tl = gsap.timeline();
      if (reduced) {
        if (num) num.textContent = String(to);
        tl.from(root, { opacity: 0, duration: 0.2 });
      } else {
        tl.from(root, { opacity: 0, duration: 0.2, ease: "power1.out" }, 0)
          .to(
            counter,
            {
              v: to,
              duration: 0.55,
              ease: "power2.out",
              onUpdate: () => {
                if (num) num.textContent = String(Math.round(counter.v));
              },
            },
            0.45,
          )
          .from(num, { y: 10, opacity: 0.2, duration: 0.55, ease: "expo.out" }, 0.45)
          .from(textRef.current, { opacity: 0, duration: 0.4, ease: "power1.out" }, 0.65);
      }

      // --- 3D yulduz -----------------------------------------------------
      let renderer: InstanceType<typeof THREE.WebGLRenderer> | null = null;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        renderer = null;
      }
      let raf = 0;
      const disposables: { dispose: () => void }[] = [];
      if (renderer) {
        const r = renderer;
        r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.0;
        r.domElement.setAttribute("aria-hidden", "true");
        r.domElement.style.display = "block";
        host.appendChild(r.domElement);
        const size = host.clientWidth;
        r.setSize(size, size, false);
        r.domElement.style.width = `${size}px`;
        r.domElement.style.height = `${size}px`;

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(r);
        const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = env;
        disposables.push(pmrem, env);
        const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
        camera.position.set(0, 0, 7.4);
        const key = new THREE.DirectionalLight(0xfff1d0, 2.2);
        key.position.set(2, 3, 5);
        scene.add(key);

        // Sakkiz qirrali yulduz (16 uchli kontur) + ichida yulduz shaklidagi teshik
        const starShape = (R: number, rIn: number) => {
          const s = new THREE.Shape();
          for (let i = 0; i < 16; i++) {
            const rad = i % 2 === 0 ? R : rIn;
            const a = (i / 16) * Math.PI * 2 + Math.PI / 2;
            const x = Math.cos(a) * rad;
            const y = Math.sin(a) * rad;
            if (i === 0) s.moveTo(x, y);
            else s.lineTo(x, y);
          }
          s.closePath();
          return s;
        };
        const k = Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8);
        const outer = starShape(1.6, 1.6 * k);
        const hole = starShape(0.62, 0.62 * k);
        outer.holes.push(new THREE.Path(hole.getPoints()));
        const geo = new THREE.ExtrudeGeometry(outer, {
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.08,
          bevelSize: 0.06,
          bevelSegments: 4,
        });
        geo.center();
        const brass = new THREE.MeshStandardMaterial({ color: 0xc8962e, metalness: 0.95, roughness: 0.28 });
        const inner = new THREE.MeshStandardMaterial({ color: 0x1fa7a1, metalness: 0.2, roughness: 0.35 });
        const innerGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.18, 8);
        disposables.push(geo, brass, inner, innerGeo);
        const star = new THREE.Group();
        star.add(new THREE.Mesh(geo, brass));
        const gem = new THREE.Mesh(innerGeo, inner); // markazda firuza sakkizburchak
        gem.rotation.x = Math.PI / 2;
        gem.rotation.y = Math.PI / 8;
        star.add(gem);
        scene.add(star);

        const timer = new THREE.Timer();
        let swayFrom: number | null = null;
        const tick = () => {
          timer.update();
          // Oʻrnashgandan keyin yengil tebranish (toʻliq aylanish yulduzni qirrasi bilan koʻrsatib qoʻyadi)
          if (swayFrom !== null) star.rotation.y = Math.sin((timer.getElapsed() - swayFrom) * 0.9) * 0.35;
          r.render(scene, camera);
          raf = requestAnimationFrame(tick);
        };
        if (reduced) {
          star.rotation.set(0.15, -0.35, 0);
          r.render(scene, camera);
        } else {
          star.rotation.set(0.15, 0, 0);
          tl.fromTo(star.scale, { x: 0.25, y: 0.25, z: 0.25 }, { x: 1, y: 1, z: 1, duration: 1.1, ease: "expo.out" }, 0).fromTo(
            star.rotation,
            { y: Math.PI * 3, z: -0.6 },
            { y: 0, z: 0, duration: 1.1, ease: "expo.out", onComplete: () => void (swayFrom = timer.getElapsed()) },
            0,
          );
          raf = requestAnimationFrame(tick);
        }
      }

      // Oʻz-oʻzidan yopilish
      const auto = window.setTimeout(() => close(), 6500);

      cleanup = () => {
        window.clearTimeout(auto);
        tl.kill();
        cancelAnimationFrame(raf);
        disposables.forEach((d) => d.dispose());
        renderer?.dispose();
        renderer?.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
    // Faqat ochilganda bir marta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function close() {
    if (closingRef.current) return;
    closingRef.current = true;
    const root = rootRef.current;
    if (root) {
      const { gsap } = await import("gsap");
      await gsap.to(root, { opacity: 0, duration: 0.18, ease: "power1.in" });
    }
    onCloseRef.current();
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-up-title"
      onClick={close}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[color-mix(in_oklab,var(--lajvard-deep)_93%,transparent)] p-6 backdrop-blur-[2px]"
    >
      <div className="dark flex flex-col items-center text-center text-foreground" onClick={(e) => e.stopPropagation()}>
        <div ref={canvasHost} className="relative size-[min(68vw,300px)]">
          <div aria-hidden className="girih absolute inset-0 rounded-full text-zar-bright/20 [--girih-size:56px]" />
        </div>
        <p id="level-up-title" className="mt-2 text-sm text-[#c6d2ec]">
          {title}
        </p>
        <p className="font-display text-[4.5rem] leading-none font-semibold text-zar-bright tabular-nums">
          <span ref={numRef}>{from}</span>
        </p>
        <div ref={textRef} className="mt-3 flex flex-col items-center gap-5">
          <p className="font-display text-xl text-white">{rank}</p>
          <Button ref={btnRef} onClick={close} className="min-w-40">
            {continueLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
