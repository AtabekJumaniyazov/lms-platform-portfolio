"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type MapSet = {
  id: string;
  title: string;
  solved: number;
  total: number;
  /** locked — darslik/test hali oʻtilmagan; open — masalalar ochiq; done — hammasi yechilgan */
  state: "locked" | "open" | "done";
};

type Label = { id: string; x: number; y: number; visible: boolean };

/**
 * Arena xaritasi: mavzular Ichan qalʼa minoralari kabi yoʻl boʻylab turadi.
 * Minora tanasi yechilgan masalalar ulushiga qarab pastdan yuqoriga firuza/lajvard
 * koshin bilan qoplanadi; hammasi yechilsa tepasi jez bilan yonadi. Navbatdagi mavzu
 * poyida jez halqa sekin nafas oladi.
 *
 * Kanvas faqat bezak (aria-hidden): har minoraning yorligʻi — oddiy havola, shuning
 * uchun klaviatura, ekran oʻquvchi va WebGL yoʻq brauzerlarda ham ishlaydi.
 */
export function ArenaMap({
  sets,
  labels: text,
}: {
  sets: MapSet[];
  labels: { progress: string; locked: string; map: string };
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [labels, setLabels] = useState<Label[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const hoverRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const centered = useRef(false);
  useEffect(() => {
    hoverRef.current = hover;
  }, [hover]);

  // Maʼlumot oʻzgarmasa sahna qayta qurilmaydi
  const key = sets
    .map((s) => `${s.id}:${s.solved}:${s.total}:${s.state}`)
    .join("|");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};
    const list = sets;

    (async () => {
      const [THREE, { RoomEnvironment }, { gsap }] = await Promise.all([
        import("three"),
        import("three/addons/environments/RoomEnvironment.js"),
        import("gsap"),
      ]);
      if (disposed) return;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const dark = document.documentElement.classList.contains("dark");

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "low-power",
        });
      } catch {
        setFailed(true);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = dark ? 0.85 : 1.0;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.setAttribute("aria-hidden", "true");
      renderer.domElement.style.display = "block";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = dark ? 0.35 : 0.6;

      const sun = new THREE.DirectionalLight(
        dark ? 0x9fb6ff : 0xfff0d6,
        dark ? 1.2 : 2.2,
      );
      sun.position.set(-6, 10, 6);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -14;
      sun.shadow.camera.right = 14;
      sun.shadow.camera.top = 8;
      sun.shadow.camera.bottom = -8;
      sun.shadow.bias = -0.0008;
      scene.add(sun);
      scene.add(
        new THREE.HemisphereLight(
          dark ? 0x3a5aa8 : 0xdfe8ff,
          dark ? 0x0c1226 : 0xc9b28a,
          dark ? 0.6 : 0.8,
        ),
      );

      const disposables: { dispose: () => void }[] = [envTex, pmrem];
      const track = <T extends { dispose: () => void }>(o: T) => (
        disposables.push(o),
        o
      );
      const mat = (color: number, rough = 0.8, metal = 0) =>
        track(
          new THREE.MeshStandardMaterial({
            color,
            roughness: rough,
            metalness: metal,
          }),
        );

      const brick = mat(dark ? 0x6d5c45 : 0xc8aa7c, 0.95);
      const brickDim = mat(dark ? 0x3a3f56 : 0xb9b4a8, 0.95);
      const firuza = mat(0x1fa7a1, 0.35, 0.1);
      const lajvard = mat(0x1c4c9c, 0.35, 0.1);
      const ganch = mat(0xf1f3ef, 0.6);
      const brass = mat(0xc8962e, 0.35, 0.9);
      const ground = mat(dark ? 0x141d3a : 0xe3d6bc, 1);
      const pathMat = mat(dark ? 0x26324f : 0xd2bf98, 0.95);

      // Yer
      const groundMesh = new THREE.Mesh(
        track(new THREE.CircleGeometry(40, 64)),
        ground,
      );
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.receiveShadow = true;
      scene.add(groundMesh);

      // Joylashuv: yoʻl chapdan oʻngga ilonsimon
      const gap = 2.6;
      const pts = list.map(
        (_, i) =>
          new THREE.Vector3(
            i * gap - ((list.length - 1) * gap) / 2,
            0,
            i % 2 ? -0.9 : 0.9,
          ),
      );

      // Yoʻl toshlari
      const stoneGeo = track(new THREE.BoxGeometry(0.42, 0.05, 0.42));
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const steps = 6;
        for (let k = 1; k < steps; k++) {
          const t = k / steps;
          const p = a.clone().lerp(b, t);
          const stone = new THREE.Mesh(stoneGeo, pathMat);
          stone.position.set(p.x, 0.025, p.z);
          stone.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
          stone.receiveShadow = true;
          scene.add(stone);
        }
      }

      const BANDS = 9;
      const shaftH = 2.4;
      const bandH = shaftH / BANDS;
      const towers: InstanceType<typeof THREE.Group>[] = [];
      const hitMeshes: InstanceType<typeof THREE.Mesh>[] = [];
      const tops: InstanceType<typeof THREE.Vector3>[] = [];
      let nextRing: InstanceType<typeof THREE.Mesh> | null = null;
      const nextIndex = list.findIndex((s) => s.state === "open");

      list.forEach((s, i) => {
        const g = new THREE.Group();
        g.position.copy(pts[i]);
        g.userData.id = s.id;
        const locked = s.state === "locked";
        const ratio = s.total ? s.solved / s.total : 0;
        const filled = s.state === "done" ? BANDS : Math.round(ratio * BANDS);

        // Poydevor
        const base = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.62, 0.68, 0.28, 8)),
          locked ? brickDim : brick,
        );
        base.position.y = 0.14;
        g.add(base);

        // Tana: pastdan yuqoriga qarab torayadigan halqalar
        for (let b = 0; b < BANDS; b++) {
          const r0 = 0.5 - (b / BANDS) * 0.14;
          const r1 = 0.5 - ((b + 1) / BANDS) * 0.14;
          const glazed = b < filled;
          const m = locked
            ? brickDim
            : glazed
              ? b % 3 === 1
                ? lajvard
                : firuza
              : brick;
          const band = new THREE.Mesh(
            track(new THREE.CylinderGeometry(r1, r0, bandH * 0.96, 24)),
            m,
          );
          band.position.y = 0.28 + bandH * b + bandH / 2;
          g.add(band);
          if (glazed && b % 3 === 2) {
            const rim = new THREE.Mesh(
              track(new THREE.TorusGeometry(r1 + 0.01, 0.025, 8, 32)),
              ganch,
            );
            rim.rotation.x = Math.PI / 2;
            rim.position.y = 0.28 + bandH * (b + 1);
            g.add(rim);
          }
        }
        const topY = 0.28 + shaftH;
        // Fonus va gumbaz
        const lantern = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.4, 0.36, 0.28, 16)),
          s.state === "done" ? brass : locked ? brickDim : brick,
        );
        lantern.position.y = topY + 0.14;
        g.add(lantern);
        const dome = new THREE.Mesh(
          track(
            new THREE.SphereGeometry(
              0.3,
              24,
              12,
              0,
              Math.PI * 2,
              0,
              Math.PI / 2,
            ),
          ),
          s.state === "done" ? brass : locked ? brickDim : firuza,
        );
        dome.position.y = topY + 0.28;
        g.add(dome);

        g.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });

        // Bosish uchun koʻrinmas silindr (butun minorani qamraydi)
        const hit = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.75, 0.75, topY + 0.6, 8)),
          track(new THREE.MeshBasicMaterial({ visible: false })),
        );
        hit.position.y = (topY + 0.6) / 2;
        hit.userData.id = s.id;
        g.add(hit);
        hitMeshes.push(hit);

        if (i === nextIndex) {
          nextRing = new THREE.Mesh(
            track(new THREE.RingGeometry(0.8, 0.95, 48)),
            track(
              new THREE.MeshBasicMaterial({
                color: 0xe3b45b,
                transparent: true,
                opacity: 0.85,
              }),
            ),
          );
          nextRing.rotation.x = -Math.PI / 2;
          nextRing.position.y = 0.02;
          g.add(nextRing);
        }
        scene.add(g);
        towers.push(g);
        tops.push(new THREE.Vector3(pts[i].x, topY + 0.75, pts[i].z));
      });

      // Kamera: yoʻlni toʻliq sigʻdiradi
      const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 200);
      const look = new THREE.Vector3(0, 1.75, 0);
      const spanX = Math.max(1, (list.length - 1) * gap) + 3.2;
      let baseCam = new THREE.Vector3();

      const project = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        const next: Label[] = tops.map((p, i) => {
          const v = p.clone().project(camera);
          return {
            id: list[i].id,
            x: ((v.x + 1) / 2) * w,
            y: ((1 - v.y) / 2) * h,
            visible: v.z < 1,
          };
        });
        setLabels(next);
      };

      const render = () => renderer.render(scene, camera);
      const resize = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = `${w}px`;
        renderer.domElement.style.height = `${h}px`;
        camera.aspect = w / h;
        // gorizontal koʻrish maydoniga qarab masofa
        const hfov =
          2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect,
          );
        const dist = Math.max(13, spanX / 2 / Math.tan(hfov / 2) + 3.5);
        baseCam = new THREE.Vector3(0, dist * 0.36, dist * 0.93);
        camera.position.copy(baseCam);
        camera.lookAt(look);
        camera.updateProjectionMatrix();
        render();
        project();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // Sichqoncha: yengil parallaks + minorani aniqlash
      const ray = new THREE.Raycaster();
      const ndc = new THREE.Vector2();
      const parallax = { x: 0, y: 0 };
      const pick = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        ndc.set(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          -((e.clientY - r.top) / r.height) * 2 + 1,
        );
        ray.setFromCamera(ndc, camera);
        const hit = ray.intersectObjects(hitMeshes, false)[0];
        return (hit?.object.userData.id as string | undefined) ?? null;
      };
      const onMove = (e: PointerEvent) => {
        const r = host.getBoundingClientRect();
        parallax.x = ((e.clientX - r.left) / r.width - 0.5) * 1.2;
        parallax.y = ((e.clientY - r.top) / r.height - 0.5) * 0.6;
        const id = pick(e);
        if (id !== hoverRef.current) setHover(id);
        host.style.cursor = id ? "pointer" : "";
        start();
      };
      const onLeave = () => {
        parallax.x = 0;
        parallax.y = 0;
        setHover(null);
        host.style.cursor = "";
      };
      const onClick = (e: PointerEvent) => {
        const id = pick(e);
        if (id) router.push(`/student/arena/${id}`);
      };
      host.addEventListener("pointermove", onMove);
      host.addEventListener("pointerleave", onLeave);
      host.addEventListener("click", onClick as unknown as EventListener);

      // Halqa: faqat navbatdagi mavzu boʻlsa va harakat ruxsat etilsa uzluksiz chiziladi
      let raf = 0;
      let visible = true;
      const timer = new THREE.Timer();
      let settled = false;
      const tick = () => {
        raf = 0;
        if (!visible || document.hidden) return;
        timer.update();
        const t = timer.getElapsed();
        if (nextRing) {
          const k = 1 + Math.sin(t * 2.2) * 0.06;
          nextRing.scale.set(k, k, k);
          (
            nextRing.material as InstanceType<typeof THREE.MeshBasicMaterial>
          ).opacity = 0.55 + Math.sin(t * 2.2) * 0.3;
        }
        const target = baseCam
          .clone()
          .add(new THREE.Vector3(parallax.x, -parallax.y, 0));
        const before = camera.position.clone();
        camera.position.lerp(target, 0.06);
        camera.lookAt(look);
        const moving = before.distanceToSquared(camera.position) > 1e-6;
        render();
        if (moving) project();
        if (nextRing || moving || !settled) raf = requestAnimationFrame(tick);
      };
      const start = () => {
        if (!raf && !reduced) raf = requestAnimationFrame(tick);
      };
      const io = new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        if (visible) start();
      });
      io.observe(host);
      const onVis = () => !document.hidden && start();
      document.addEventListener("visibilitychange", onVis);

      resize();

      let tl: ReturnType<typeof gsap.timeline> | null = null;
      if (reduced) {
        settled = true;
        render();
      } else {
        // Minoralar yoʻl tartibida (oʻrganish ketma-ketligi) yerdan koʻtariladi; oraliqlar qisqarib boradi
        tl = gsap.timeline({ onComplete: () => void (settled = true) });
        towers.forEach((g, i) => {
          tl!.from(
            g.scale,
            { y: 0.001, duration: 0.55, ease: "expo.out" },
            Math.min(i * 0.07 - i * i * 0.002, 0.5),
          );
        });
        start();
      }

      cleanup = () => {
        tl?.kill();
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        host.removeEventListener("click", onClick as unknown as EventListener);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
    // key — sets mazmunining barqaror izi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, router]);

  // Tor ekranda xarita aylantiriladi: birinchi marta navbatdagi mavzu markazga keladi
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || centered.current || labels.length === 0) return;
    centered.current = true;
    if (el.scrollWidth <= el.clientWidth) return;
    const next =
      sets.find((s) => s.state === "open") ??
      sets.find((s) => s.state !== "done");
    const l = labels.find((x) => x.id === next?.id);
    if (l) el.scrollLeft = Math.max(0, l.x - el.clientWidth / 2);
  }, [labels, sets]);

  if (failed) return null;

  return (
    <div
      ref={scrollRef}
      className="overflow-x-auto overscroll-x-contain rounded-lg border bg-gradient-to-b from-accent/70 to-zar-soft/40"
    >
      <div
        className="relative h-[320px] sm:h-[360px]"
        style={{ minWidth: sets.length * 132 }}
      >
        <div
          aria-hidden
          className="girih absolute inset-x-0 top-0 h-28 text-primary/10 [--girih-size:64px]"
        />
        <div ref={hostRef} className="absolute inset-0" />
        <ol aria-label={text.map} className="pointer-events-none absolute inset-0">
          {labels.map((l) => {
            const s = sets.find((x) => x.id === l.id);
            if (!s || !l.visible) return null;
            const active = hover === s.id;
            return (
              <li
                key={s.id}
                className="absolute -translate-x-1/2 -translate-y-full"
                style={{ left: l.x, top: l.y }}
              >
                <Link
                  href={`/student/arena/${s.id}`}
                  onMouseEnter={() => setHover(s.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(s.id)}
                  onBlur={() => setHover(null)}
                  className={cn(
                    "pointer-events-auto block rounded-md border bg-card/95 px-2.5 py-1.5 text-center whitespace-nowrap shadow-sm transition-[transform,box-shadow,border-color] duration-200 ease-out outline-none",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    active && "-translate-y-0.5 border-primary shadow-md",
                    s.state === "locked" && "text-muted-foreground",
                  )}
                >
                  <span className="block max-w-[9rem] truncate text-xs font-semibold sm:max-w-[11rem] sm:text-sm">
                    {s.title}
                  </span>
                  <span className="block text-[11px] text-muted-foreground tabular-nums">
                    {s.state === "locked"
                      ? text.locked
                      : text.progress
                          .replace("{solved}", String(s.solved))
                          .replace("{total}", String(s.total))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
