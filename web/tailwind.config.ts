import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cobalt: {
          50: "#EDF2FF",
          100: "#D9E4FF",
          200: "#B3C8FF",
          300: "#7FA2FF",
          500: "#2D63FF",
          600: "#0A4BF0",
          700: "#073CC4",
          800: "#06309B",
          900: "#051E66",
        },
        // Hi-vis safety yellow: the trucker's accent
        hivis: { DEFAULT: "#EFE33A", soft: "#F6EE8A", deep: "#D9CC1F" },
        ink: { DEFAULT: "#0B0D17", soft: "#4A4F63", faint: "#8A8FA3", night: "#101218" },
        // Dark-first marketing palette (vkit-like): near-black base, two lifts, deep navy band
        night: { DEFAULT: "#0F1115", 2: "#15171C", 3: "#1C1F26" },
        navy: "#0D2670",
        line: "#E6E4DC",
        paper: "#FFFFFF",
        cream: "#FAF9F5",
        mist: "#F3F2EC",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "var(--font-gurmukhi)", "var(--font-devanagari)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-gurmukhi)", "var(--font-devanagari)", "Arial Black", "sans-serif"],
      },
      letterSpacing: { tightest: "-0.055em" },
      boxShadow: {
        card: "0 1px 2px rgba(11,13,23,0.04), 0 6px 20px rgba(11,13,23,0.06)",
        lift: "0 14px 40px rgba(10,75,240,0.30)",
        float: "0 20px 50px rgba(0,0,0,0.35)",
      },
      keyframes: {
        rise: { "0%": { opacity: "0", transform: "translateY(16px) scale(.98)" }, "100%": { opacity: "1", transform: "none" } },
        marquee: { "0%": { transform: "translateX(0)" }, "100%": { transform: "translateX(-50%)" } },
        draw: { "0%": { transform: "scaleX(0)" }, "100%": { transform: "scaleX(1)" } },
        scan: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(190px)" } },
      },
      animation: {
        rise: "rise .7s cubic-bezier(.2,.8,.2,1) both",
        marquee: "marquee 40s linear infinite",
        draw: "draw .8s .5s cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};
export default config;
