"use client";

import { useEffect, useRef, useState } from "react";

/** True once (or while) the element is on screen. */
export function useInView<T extends HTMLElement>(opts: { once?: boolean; threshold?: number } = {}) {
  const { once = true, threshold = 0.25 } = opts;
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setInView(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setInView(true); if (once) io.disconnect(); }
      else if (!once) setInView(false);
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [once, threshold]);
  return [ref, inView] as const;
}

/** Fades and lifts its children in when scrolled to. `zoom` settles an image from slightly enlarged. */
export function Reveal({ children, delay = 0, className = "", as: Tag = "div", variant = "up" }: { children: React.ReactNode; delay?: number; className?: string; as?: "div" | "span" | "p" | "li"; variant?: "up" | "zoom" | "fade" }) {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.15 });
  const hidden = `reveal-wait ${variant === "zoom" ? "scale-[1.12] opacity-0" : variant === "fade" ? "opacity-0" : "translate-y-10 opacity-0"}`;
  const shown = variant === "zoom" ? "scale-100 opacity-100" : "translate-y-0 opacity-100";
  const dur = variant === "zoom" ? "duration-[1600ms]" : "duration-[900ms]";
  const T = Tag as any;
  return (
    <T ref={ref} className={`transition-all ease-[cubic-bezier(.2,.8,.2,1)] ${dur} ${inView ? `${shown} is-in` : hidden} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </T>
  );
}

/** Animates 0 -> 1 over `ms` once `active` turns true. */
export function useProgress(active: boolean, ms = 1400, delay = 0) {
  const [p, setP] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let start = 0;
    const t0 = setTimeout(() => {
      const tick = (now: number) => {
        if (!start) start = now;
        const x = Math.min(1, (now - start) / ms);
        setP(1 - Math.pow(1 - x, 3));
        if (x < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => { clearTimeout(t0); cancelAnimationFrame(raf); };
  }, [active, ms, delay]);
  return p;
}

/** Smoothly tweens a number to its latest target. */
export function useTween(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const a = from.current;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const x = Math.min(1, (now - start) / ms);
      const val = a + (target - a) * (1 - Math.pow(1 - x, 3));
      setV(val);
      from.current = val;
      if (x < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Steps through `durations` (ms) forever while `active`; returns [step, cycle]. */
export function useSequence(durations: number[], active: boolean) {
  const [state, setState] = useState({ step: 0, cycle: 0 });
  const key = durations.join(","); // stable across renders even if the array is rebuilt
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => {
      setState((s) => (s.step + 1 >= durations.length ? { step: 0, cycle: s.cycle + 1 } : { step: s.step + 1, cycle: s.cycle }));
    }, durations[state.step]);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state, key]);
  return [state.step, state.cycle] as const;
}

/** Types `text` out once `active`, `cps` characters per second. */
export function useTyped(text: string, active: boolean, cps = 28) {
  const [n, setN] = useState(0);
  useEffect(() => { setN(0); }, [text]);
  useEffect(() => {
    if (!active || n >= text.length) return;
    const t = setTimeout(() => setN((x) => x + 1), 1000 / cps);
    return () => clearTimeout(t);
  }, [active, n, text, cps]);
  return text.slice(0, n);
}
