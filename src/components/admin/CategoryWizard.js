"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { slugify } from "@/data/categories";
import { saveCategoryAction } from "@/lib/catalog/categoryActions";

const STEPS = [
  { tab: "Add Main - Category", title: "Adding Main-category" },
  { tab: "Add Sub-category", title: "Adding Sub-category" },
  { tab: "Add Sub-subcategory", title: "Adding Sub-subcategory" },
];
const NAME_MAX = 60;
const input =
  "h-12 w-full rounded-md border border-neutral-200 bg-white px-4 text-sm text-ink placeholder:text-neutral-400 outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20";
const outline = "h-10 rounded-md border border-neutral-300 bg-white px-4 text-[13px] text-neutral-600 transition hover:border-ink hover:text-ink disabled:opacity-50";
const primary = "h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover disabled:opacity-60";

let seq = 0;
const key = () => `k${++seq}`;
const clean = (s) => s.replace(/\s+/g, " ").trim();

function Label({ htmlFor, children }) {
  return (
    <label htmlFor={htmlFor} className="mb-3 block text-sm font-medium text-black">
      {children}
    </label>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

// Text box with a green "Add to list" button inside, and removable chips underneath.
function ListInput({ id, value, onChange, onAdd, items, onRemove, placeholder, disabled = false }) {
  return (
    <>
      <div className={`flex h-12 items-center gap-2 rounded-md border border-neutral-200 pr-2 pl-4 transition focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 ${disabled ? "bg-neutral-50" : "bg-white"}`}>
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAdd();
            }
          }}
          maxLength={NAME_MAX}
          placeholder={placeholder}
          disabled={disabled}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-neutral-400 outline-none disabled:cursor-not-allowed"
        />
        <button type="button" onClick={onAdd} className={`h-8 shrink-0 rounded-md px-3 text-xs font-medium text-white transition ${disabled ? "bg-green-600/50" : "bg-green-600 hover:bg-green-700"}`}>
          Add to list
        </button>
      </div>
      {items.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Added">
          {items.map((it, i) => (
            <li key={it.key} className="flex items-center gap-2 rounded bg-neutral-400 py-1.5 pr-2 pl-3 text-xs text-white">
              {it.name}
              <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${it.name}`} className="grid size-4 place-items-center rounded-sm hover:bg-white/20">
                <XIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Draft from a category in the tree (or empty for a new one).
const draftFrom = (cat) =>
  cat
    ? {
        id: cat.id,
        name: cat.name,
        subs: cat.children.map((s) => ({ id: s.id, key: s.id, name: s.name, subs: s.children.map((x) => ({ id: x.id, key: x.id, name: x.name })) })),
      }
    : { id: null, name: "", subs: [] };

// "Create New Category" / "Edit Category": 1) category name, 2) sub-categories, 3) sub-subcategories.
// Every save stores the whole category; "…and Proceed" keeps going.
// tree: category tree. categoryId: edit that category. onClose(message?) shows a toast.
export default function CategoryWizard({ tree, categoryId = null, onClose, initialStep = 1 }) {
  const editing = Boolean(categoryId);
  const [draft, setDraft] = useState(() => draftFrom(tree.find((c) => c.id === categoryId)));
  const [step, setStep] = useState(initialStep);
  const [subInput, setSubInput] = useState("");
  const [subSubInput, setSubSubInput] = useState("");
  const [selected, setSelected] = useState(0); // which sub-category step 3 edits
  const [error, setError] = useState(null);
  const [pending, start] = useTransition();
  const nameRef = useRef(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  useEffect(() => {
    if (step === 1) nameRef.current?.focus();
  }, [step]);

  const goTo = (n) => {
    setStep(n);
    setError(null);
  };

  // Adding to the lists (also used to pick up text typed but not yet added).
  const addSub = (d = draft, text = subInput) => {
    const name = clean(text);
    if (!name) return d;
    if (d.subs.some((s) => slugify(s.name) === slugify(name))) {
      setError(`“${name}” is already in the list.`);
      return null;
    }
    setSubInput("");
    setError(null);
    return { ...d, subs: [...d.subs, { key: key(), name, subs: [] }] };
  };
  const addSubSub = (d = draft, text = subSubInput) => {
    const name = clean(text);
    const sub = d.subs[selected];
    if (!name || !sub) return d;
    if (sub.subs.some((x) => slugify(x.name) === slugify(name))) {
      setError(`“${name}” is already under ${sub.name}.`);
      return null;
    }
    setSubSubInput("");
    setError(null);
    return { ...d, subs: d.subs.map((s, i) => (i === selected ? { ...s, subs: [...s.subs, { key: key(), name, subs: [] }] } : s)) };
  };

  // Save everything; then close (with a message) or move on.
  const save = ({ next, requireSubs = false, requireSubSubs = false }) => {
    let d = draft;
    if (!clean(d.name)) {
      goTo(1);
      return setError("Enter a category name.");
    }
    if (step === 2) d = addSub(d);
    if (step === 3) d = addSubSub(d);
    if (!d) return;
    if (requireSubs && !d.subs.length) return setError("Add at least one sub-category.");
    if (requireSubSubs && !d.subs.some((s) => s.subs.length)) return setError("Add at least one sub-subcategory.");
    setDraft(d);
    start(async () => {
      const res = await saveCategoryAction(d.id, { name: d.name, subs: d.subs.map((s) => ({ id: s.id, name: s.name, subs: s.subs.map((x) => ({ id: x.id, name: x.name })) })) });
      if (res.error) return setError(res.error);
      // Keep the ids the server gave new entries, so further saves update them.
      setDraft(draftFrom(res.tree.find((c) => c.id === res.id)));
      if (next) goTo(next);
      else onClose(editing ? "Category updated." : `“${clean(d.name)}” category created.`);
    });
  };

  const nameBox = (
    <div>
      <p className="mb-3 text-sm font-medium text-black">Category Name</p>
      <div className="flex h-12 items-center rounded-md border border-neutral-700 px-4 text-sm font-medium text-ink">{draft.name || "—"}</div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 backdrop-blur-[2px] sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="wizard-title" className="flex h-full w-full flex-col overflow-y-auto bg-white px-5 pt-8 pb-6 text-left text-ink sm:h-auto sm:max-h-full sm:min-h-[38rem] sm:max-w-[40rem] sm:rounded-sm sm:px-8 sm:pt-10 sm:pb-8">
        <div className="flex items-start justify-between gap-6">
          <h2 id="wizard-title" className="text-lg font-semibold text-black">
            {editing ? "Edit Category" : "Create New Category"}
          </h2>
          <button type="button" onClick={() => onClose()} aria-label="Close" className="-mt-1 p-1 text-black transition hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>

        <p className="mt-7 text-sm font-semibold text-neutral-700">
          Step {step} :<span className="ml-2 text-xs">{STEPS[step - 1].title}</span>
        </p>
        <div role="tablist" aria-label="Steps" className="mt-4 flex w-fit max-w-full flex-wrap gap-1 rounded-lg border border-neutral-300 p-1">
          {STEPS.map((s, i) => (
            <button
              key={s.tab}
              type="button"
              role="tab"
              aria-selected={step === i + 1}
              onClick={() => (i === 0 || clean(draft.name) ? goTo(i + 1) : setError("Enter a category name first."))}
              className={`h-7 rounded-md px-3 text-[11px] transition sm:px-4 ${step === i + 1 ? "bg-black text-white" : "bg-neutral-200 text-neutral-600 hover:bg-neutral-300"}`}
            >
              {s.tab}
            </button>
          ))}
        </div>

        <div className="mt-8 flex-1 space-y-7">
          {step === 1 && (
            <div>
              <Label htmlFor="cat-main">Category Name*</Label>
              <input
                ref={nameRef}
                id="cat-main"
                value={draft.name}
                onChange={(e) => {
                  setDraft({ ...draft, name: e.target.value });
                  setError(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save({ next: 2 }))}
                maxLength={NAME_MAX}
                placeholder="e.g. Phones and Gadgets"
                className={input}
              />
            </div>
          )}

          {step === 2 && (
            <>
              {nameBox}
              <div>
                <Label htmlFor="cat-sub">Sub-categories *</Label>
                <ListInput
                  id="cat-sub"
                  value={subInput}
                  onChange={(v) => {
                    setSubInput(v);
                    setError(null);
                  }}
                  onAdd={() => {
                    const d = addSub();
                    if (d) setDraft(d);
                  }}
                  items={draft.subs}
                  onRemove={(i) => {
                    setDraft({ ...draft, subs: draft.subs.filter((_, j) => j !== i) });
                    setSelected(0);
                  }}
                  placeholder="Input Sub-Category name to add to list"
                />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              {nameBox}
              <div>
                <p className="mb-3 text-sm font-medium text-black">Sub-Categories</p>
                {draft.subs.length ? (
                  <div role="radiogroup" aria-label="Sub-category to add to" className="flex flex-wrap gap-2 rounded-md border border-neutral-200 p-3">
                    {draft.subs.map((s, i) => (
                      <button
                        key={s.key}
                        type="button"
                        role="radio"
                        aria-checked={i === selected}
                        onClick={() => {
                          setSelected(i);
                          setSubSubInput("");
                          setError(null);
                        }}
                        className={`rounded px-3 py-1.5 text-xs transition ${i === selected ? "bg-black text-white" : "bg-neutral-300 text-ink hover:bg-neutral-400"}`}
                      >
                        {s.name}
                        {s.subs.length > 0 && <span className="ml-1 opacity-70">({s.subs.length})</span>}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-md border border-dashed border-neutral-300 px-4 py-3 text-xs text-neutral-500">
                    No sub-categories yet.{" "}
                    <button type="button" onClick={() => goTo(2)} className="font-medium text-brand hover:underline">
                      Add some first
                    </button>
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="cat-subsub">Sub-subcategories*</Label>
                <ListInput
                  id="cat-subsub"
                  value={subSubInput}
                  disabled={!draft.subs[selected]}
                  onChange={(v) => {
                    setSubSubInput(v);
                    setError(null);
                  }}
                  onAdd={() => {
                    if (!draft.subs[selected]) return setError("Add a sub-category first (step 2), then add sub-subcategories under it.");
                    const d = addSubSub();
                    if (d) setDraft(d);
                  }}
                  items={draft.subs[selected]?.subs ?? []}
                  onRemove={(i) => setDraft({ ...draft, subs: draft.subs.map((s, j) => (j === selected ? { ...s, subs: s.subs.filter((_, k) => k !== i) } : s)) })}
                  placeholder={draft.subs[selected] ? "Input Sub-subcategory name to add to list" : "Add a sub-category first"}
                />
                {draft.subs[selected] && <p className="mt-2 text-xs text-neutral-500">Adding to “{draft.subs[selected].name}”. Pick another sub-category above to add under it.</p>}
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
          {step > 1 ? (
            <button type="button" onClick={() => goTo(step - 1)} className={`${outline} w-18`}>
              Back
            </button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap justify-end gap-3">
            {step === 1 && (
              <>
                <button type="button" disabled={pending} onClick={() => save({})} className={outline}>
                  Save Category Only
                </button>
                <button type="button" disabled={pending} onClick={() => save({ next: 2 })} className={primary}>
                  {pending ? "Saving…" : "Save and Proceed to Next Step"}
                </button>
              </>
            )}
            {step === 2 && (
              <>
                <button type="button" disabled={pending} onClick={() => save({ requireSubs: true })} className={outline}>
                  Save Sub-Category Only
                </button>
                <button type="button" disabled={pending} onClick={() => save({ next: 3, requireSubs: true })} className={primary}>
                  {pending ? "Saving…" : "Save and Proceed to Next Step"}
                </button>
              </>
            )}
            {step === 3 && (
              <button type="button" disabled={pending} onClick={() => save({})} className={primary}>
                {pending ? "Saving…" : editing ? "Save Category Information" : "Save New Category Information"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Button that opens the wizard in place, then shows a toast and refreshes the page.
export function CreateCategoryButton({ tree, className, children }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {children}
      </button>
      {open && (
        <CategoryWizard
          tree={tree}
          onClose={(message) => {
            setOpen(false);
            if (message) setToast(message);
            router.refresh();
          }}
        />
      )}
      {toast && (
        <p role="status" className="fixed right-4 bottom-4 z-50 max-w-xs rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-xl">
          {toast}
        </p>
      )}
    </>
  );
}
