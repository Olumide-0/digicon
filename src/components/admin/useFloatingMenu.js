"use client";

import { useEffect, useRef, useState } from "react";

// ⋮ row menus inside tables: the menu floats above the page (fixed position) so the table's
// scroll box can't cut it off, and opens upwards when there isn't room below.
// Closes on outside click, Esc, scroll or resize.
// Usage: const { open, setOpen, toggle, ref, style } = useFloatingMenu();
//        <div ref={ref}>…<button onClick={toggle}/> {open && <div role="menu" className="fixed z-50 …" style={style}>…}</div>
export default function useFloatingMenu(menuHeight = 220) {
  const [open, setOpenState] = useState(false);
  const [style, setStyle] = useState(undefined);
  const ref = useRef(null);

  const setOpen = (value) => {
    if (value && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const right = window.innerWidth - r.right;
      setStyle(window.innerHeight - r.bottom < menuHeight && r.top > menuHeight ? { bottom: window.innerHeight - r.top + 4, right } : { top: r.bottom + 4, right });
    }
    setOpenState(value);
  };
  const toggle = () => setOpen(!open);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpenState(false);
    const onDown = (e) => !ref.current?.contains(e.target) && close();
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return { open, setOpen, toggle, ref, style };
}
