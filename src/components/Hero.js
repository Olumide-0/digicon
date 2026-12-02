"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRightIcon } from "./icons";

// Home-page slider. Add, remove or reorder slides here; dots and arrows update automatically.
// Images should have a transparent background (they sit on the dark hero).
const slides = [
  {
    eyebrow: "Discover the Latest Tech Deals",
    title: "20%  Fresh Deals on Every Gadget This week",
    subtitle: "Your premier destination for the latest gadgets, computers and tech accessories.",
    cta: { label: "Get 20% Off", href: "/deals" },
    image: { src: "/images/hero/iphones.png", alt: "iPhone 16 lineup in five colours", width: 2224, height: 1160 },
  },
  {
    eyebrow: "New from Google",
    title: "Pixel 9. Smart Camera,\nSmarter Phone",
    subtitle: "A brilliant camera, all-day battery and seven years of updates.",
    cta: { label: "Shop Pixel 9", href: "/products/pixel-9" },
    image: { src: "/images/series/pixel-9.png", alt: "Google Pixel 9 in Obsidian, front, back and side", width: 1116, height: 1000 },
  },
  {
    eyebrow: "Samsung Galaxy",
    title: "Galaxy S24. Big Power,\nCompact Size",
    subtitle: "Pro-grade cameras and Galaxy AI in a compact, light design.",
    cta: { label: "Shop Galaxy S24", href: "/products/galaxy-s24" },
    image: { src: "/images/series/galaxy-s24.png", alt: "Samsung Galaxy S24 in Cobalt Violet", width: 1000, height: 1000 },
  },
  {
    eyebrow: "Apple iPad Pro",
    title: "iPad Pro with M4.\nUnbelievably Thin, Seriously Fast",
    subtitle: "The thinnest Apple product ever, with an Ultra Retina XDR display.",
    cta: { label: "Shop iPad Pro", href: "/products/ipad-pro-13-m4" },
    image: { src: "/images/series/ipad-pro.png", alt: "Two iPad Pro models with M4 chip", width: 1000, height: 777 },
  },
];

const AUTOPLAY_MS = 6000;
const SWIPE_PX = 50;

export default function Hero() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef(null);
  const count = slides.length;
  const go = (i) => setActive((i + count) % count);

  // Autoplay: restarts after every change, stops while hovered/focused, when the tab is hidden,
  // or when the visitor prefers reduced motion.
  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (!document.hidden) setActive((i) => (i + 1) % count);
    }, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [active, paused, count]);

  const onTouchStart = (e) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) go(active + (dx < 0 ? 1 : -1));
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured gadgets"
      className="relative touch-pan-y overflow-hidden overscroll-x-contain bg-ink text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(active - 1);
        if (e.key === "ArrowRight") go(active + 1);
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div
        className="flex transition-transform duration-700 ease-[cubic-bezier(.22,.61,.36,1)] motion-reduce:transition-none"
        style={{ transform: `translateX(-${active * 100}%)` }}
      >
        {slides.map((slide, i) => (
          <div
            key={slide.image.src}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            inert={i !== active}
            className="w-full shrink-0"
          >
            <div className="mx-auto flex max-w-7xl flex-col items-center px-4 pt-14 text-center sm:px-8 sm:pt-20">
              <p className="text-base font-semibold sm:text-lg">{slide.eyebrow}</p>

              {i === 0 ? (
                <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight whitespace-pre-wrap sm:text-4xl lg:text-[2.5rem]">{slide.title}</h1>
              ) : (
                <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight whitespace-pre-line sm:text-4xl lg:text-[2.5rem]">{slide.title}</h2>
              )}

              <p className="mt-4 text-sm font-medium text-white/90 sm:text-base">{slide.subtitle}</p>

              <Link
                href={slide.cta.href}
                className="mt-8 inline-flex items-center gap-4 rounded-xl bg-brand px-7 py-3.5 text-sm font-bold text-white transition hover:bg-brand-hover hover:shadow-lg hover:shadow-brand/20 sm:text-base"
              >
                {slide.cta.label}
                <ChevronRightIcon className="size-5" />
              </Link>

              {/* Same box for every slide so the hero never changes height. */}
              <div className="relative mt-12 aspect-[2224/1160] w-full max-w-md sm:mt-16 sm:max-w-xl">
                <Image
                  src={slide.image.src}
                  alt={slide.image.alt}
                  width={slide.image.width}
                  height={slide.image.height}
                  sizes="(min-width: 640px) 576px, 100vw"
                  preload={i === 0}
                  className={`absolute inset-0 size-full object-contain ${i === 0 ? "" : "origin-bottom scale-115 object-bottom pb-9 sm:pb-10"}`}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <div className="absolute inset-x-0 bottom-6 flex justify-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === active}
                className="grid h-5 cursor-pointer place-items-center"
              >
                <span className={`block h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-white" : "w-2.5 bg-white/40 hover:bg-white/70"}`} />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
