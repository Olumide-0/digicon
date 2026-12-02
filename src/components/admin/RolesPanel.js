"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PERMISSION_GROUPS } from "@/lib/team/permissions";
import { deleteRolesAction, saveRoleAction } from "@/lib/team/actions";
import Toggle from "./Toggle";
import useFloatingMenu from "./useFloatingMenu";

const DESCRIPTION_MAX = 120;
const GROUPS_PER_STEP = 2;
const outline = "h-10 rounded-md border border-neutral-300 bg-white px-4 text-[13px] text-neutral-600 transition hover:border-ink hover:text-ink disabled:opacity-50";
const primary = "h-10 rounded-md bg-brand px-4 text-[13px] font-medium text-white transition hover:bg-brand-hover disabled:opacity-60";
const field = (err) =>
  `w-full rounded-md border bg-white px-4 text-sm text-ink placeholder:text-xs placeholder:text-neutral-400 outline-none transition focus:ring-2 ${
    err ? "border-red-500 focus:ring-red-200" : "border-neutral-200 focus:border-brand focus:ring-brand/20"
  }`;

// ── Add / Edit Role (design: Step 1 Role, Step 2 Permissions over two pages) ──
// role: existing role to edit/view, or null for a new one. readOnly: built-in roles.
// grantable: permissions the viewer may hand out (null = all).
export function RoleModal({ role, readOnly = false, grantable = null, onClose, onSaved }) {
  const [step, setStep] = useState(1);
  const [permPage, setPermPage] = useState(1);
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [perms, setPerms] = useState(role?.permissions ?? []);
  const [errors, setErrors] = useState({});
  const [pending, start] = useTransition();
  const nameRef = useRef(null);
  const permPages = Math.ceil(PERMISSION_GROUPS.length / GROUPS_PER_STEP);
  const groups = PERMISSION_GROUPS.slice((permPage - 1) * GROUPS_PER_STEP, permPage * GROUPS_PER_STEP);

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

  const checkStep1 = () => {
    if (!name.trim()) {
      setErrors({ name: "Enter a role name" });
      setStep(1);
      setTimeout(() => nameRef.current?.focus(), 0);
      return false;
    }
    return true;
  };
  const goPermissions = () => {
    if (!checkStep1()) return;
    setErrors({});
    setStep(2);
    setPermPage(1);
  };
  const save = () => {
    if (!checkStep1()) return;
    start(async () => {
      const res = await saveRoleAction({ id: role?.id, name, description, permissions: perms });
      if (res.errors || res.error) {
        const e = res.errors ?? { form: res.error };
        setErrors(e);
        if (e.name || e.description) setStep(1);
        return;
      }
      onSaved(res.message);
    });
  };

  const title = readOnly ? role.name : role ? "Edit Role" : "Add New Role";
  const tab = (n, label) => (
    <button
      type="button"
      role="tab"
      aria-selected={step === n}
      onClick={() => (n === 2 ? goPermissions() : setStep(1))}
      className={`h-7 rounded-md px-4 text-[11px] transition ${step === n ? "bg-black text-white" : "bg-neutral-200 text-neutral-600 hover:bg-neutral-300"}`}
    >
      {label}
    </button>
  );

  let footer;
  if (readOnly) {
    footer = (
      <div className="flex w-full justify-end">
        <button type="button" onClick={onClose} className={primary}>
          Close
        </button>
      </div>
    );
  } else if (step === 1) {
    footer = (
      <div className="flex w-full justify-between gap-3">
        <button type="button" onClick={save} disabled={pending} className={outline}>
          Save Role
        </button>
        <button type="button" onClick={goPermissions} className={primary}>
          Next Step
        </button>
      </div>
    );
  } else if (permPage < permPages) {
    footer = (
      <div className="flex w-full flex-wrap justify-between gap-3">
        <button type="button" onClick={() => (permPage > 1 ? setPermPage(permPage - 1) : setStep(1))} className={outline}>
          {permPage > 1 ? "Previous permissions" : "Previous step"}
        </button>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setPermPage(permPage + 1)} className={primary}>
            Proceed with the next permission information
          </button>
          <button type="button" onClick={save} disabled={pending} className={outline}>
            Save
          </button>
        </div>
      </div>
    );
  } else {
    footer = (
      <div className="flex w-full justify-between gap-3">
        <button type="button" onClick={() => setPermPage(permPage - 1)} className={outline}>
          Previous permissions
        </button>
        <button type="button" onClick={save} disabled={pending} className={primary}>
          {pending ? "Saving…" : "Save Role"}
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 backdrop-blur-[2px] sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="role-modal-title" className="flex h-full w-full flex-col overflow-y-auto bg-white px-5 pt-8 pb-6 text-left text-ink sm:h-auto sm:max-h-full sm:min-h-[44rem] sm:max-w-[40rem] sm:rounded-sm sm:px-8 sm:pt-9 sm:pb-8">
        <div className="flex items-start justify-between gap-6">
          <h2 id="role-modal-title" className="text-lg font-semibold text-black">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 p-1 text-black transition hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>

        <p className="mt-7 text-sm font-semibold text-neutral-700">
          Step {step} :<span className="ml-2 text-xs">{step === 1 ? "Adding Role Informations" : "Setting Permissions"}</span>
        </p>
        <div role="tablist" aria-label="Steps" className="mt-4 flex w-fit gap-1 rounded-lg border border-neutral-300 p-1">
          {tab(1, "Role")}
          {tab(2, "Permissions")}
        </div>

        <div className="mt-8 flex-1">
          {readOnly && <p className="mb-6 rounded-md bg-neutral-100 px-4 py-3 text-xs text-neutral-600">Built-in role: it can&apos;t be edited or deleted.</p>}

          {step === 1 ? (
            <div className="space-y-8">
              <div>
                <label htmlFor="role-name" className="mb-3 block text-sm font-medium text-black">
                  Role Name *
                </label>
                <input
                  ref={nameRef}
                  id="role-name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrors((p) => ({ ...p, name: undefined }));
                  }}
                  disabled={readOnly}
                  maxLength={40}
                  placeholder="Input Role Name"
                  className={`${field(errors.name)} h-12 disabled:bg-neutral-50`}
                  autoFocus={!readOnly}
                />
                {errors.name && <p className="mt-2 text-xs text-red-600">{errors.name}</p>}
              </div>
              <div>
                <label htmlFor="role-desc" className="mb-3 block text-sm font-medium text-black">
                  Description
                </label>
                <textarea
                  id="role-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, DESCRIPTION_MAX))}
                  disabled={readOnly}
                  rows={3}
                  className={`${field(errors.description)} min-h-20 resize-none py-3 disabled:bg-neutral-50`}
                />
                <p className="mt-2 text-right text-[11px] text-neutral-500">
                  {description.length}/{DESCRIPTION_MAX}
                </p>
                {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description}</p>}
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {groups.map((g) => (
                <div key={g.key}>
                  <h3 className="text-xs font-semibold text-black">{g.title}</h3>
                  <ul className="mt-4 space-y-1 rounded-lg bg-[#f1f1f1] px-5 py-3">
                    {g.items.map((item) => {
                      const on = perms.includes(item.key);
                      const locked = readOnly || (grantable && !grantable.includes(item.key) && !on);
                      return (
                        <li key={item.key} className="flex items-center justify-between gap-4 py-2">
                          <span className="text-xs text-neutral-600">{item.label}</span>
                          <Toggle on={on} label={item.label} disabled={locked} onChange={() => setPerms(on ? perms.filter((p) => p !== item.key) : [...perms, item.key])} />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <p className="text-right text-[11px] text-neutral-500">
                Permissions page {permPage} of {permPages} · {perms.length} on
              </p>
            </div>
          )}
          {errors.form && (
            <p role="alert" className="mt-6 text-sm text-red-600">
              {errors.form}
            </p>
          )}
        </div>

        <div className="mt-10">{footer}</div>
      </div>
    </div>
  );
}

// ── All Roles table ──────────────────────────────────────────────────────────
function useOutside(open, close) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !ref.current?.contains(e.target) && close();
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function Checkbox({ checked, onChange, label, indeterminate = false, disabled }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={label}
      className="size-4 cursor-pointer appearance-none rounded-[3px] border border-current bg-transparent align-middle transition checked:border-brand checked:bg-brand checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22><path d=%22M4 8.5l2.5 2.5L12 5.5%22 fill=%22none%22 stroke=%22white%22 stroke-width=%222%22/></svg>')] indeterminate:border-brand indeterminate:bg-brand disabled:cursor-not-allowed disabled:opacity-30"
    />
  );
}

function RoleMenu({ role, may, onPick }) {
  const { open, setOpen, toggle, ref, style } = useFloatingMenu();
  const item = "block w-full px-4 py-2 text-left text-xs transition hover:bg-neutral-100";
  const items = [
    ["open", "View role"],
    !role.builtIn && may.edit && ["edit", "Edit role"],
    ["members", `See who has this role (${role.members})`],
    !role.builtIn && may.edit && ["delete", "Delete role", true],
  ].filter(Boolean);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={`Actions for ${role.name}`} aria-expanded={open} aria-haspopup="menu" className="grid size-7 place-items-center rounded hover:bg-neutral-100">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" style={style} className="fixed z-50 w-52 rounded-md border border-neutral-200 bg-white py-1.5 shadow-xl">
          {items.map(([key, label, danger]) => (
            <button
              key={key}
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onPick(key, role);
              }}
              className={`${item} ${danger ? "text-red-600" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RoleFilter({ filters, buildHref }) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const options = [
    ["", "All roles"],
    ["assigned", "Assigned"],
    ["unassigned", "Unassigned"],
    ["custom", "Custom"],
    ["built-in", "Built-in"],
  ];
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" className="inline-flex h-10 items-center gap-3 rounded-md bg-black px-4 text-xs font-medium text-white transition hover:bg-ink">
        Filter by{filters.kind && <span className="grid size-4.5 place-items-center rounded-full bg-brand text-[10px]">1</span>}
        <svg viewBox="0 0 24 24" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div role="dialog" aria-label="Filter roles" className="absolute top-full left-0 z-20 mt-2 w-60 rounded-lg border border-neutral-200 bg-white p-4 shadow-xl">
          <p className="mb-2 text-xs font-semibold text-ink">Show</p>
          <div className="flex flex-wrap gap-1.5">
            {options.map(([value, label]) => {
              const on = (filters.kind ?? "") === value;
              return (
                <Link
                  key={value || "all"}
                  href={buildHref({ kind: value, page: "" })}
                  onClick={() => setOpen(false)}
                  aria-current={on ? "true" : undefined}
                  className={`rounded-full border px-2.5 py-1 text-[11px] transition ${on ? "border-brand bg-brand text-white" : "border-neutral-300 text-neutral-700 hover:border-ink"}`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// rows: this page of roles. may: { edit, isSuper, permissions }.
export default function RolesTable({ rows, total, page, pages, from, filters, buildHref, may, onToast }) {
  const router = useRouter();
  const [selected, setSelected] = useState([]);
  const [modal, setModal] = useState(null); // { role, readOnly } | { confirm: ids }
  const [pending, start] = useTransition();

  const selectable = may.edit ? rows.filter((r) => !r.builtIn).map((r) => r.id) : [];
  const picked = selected.filter((id) => selectable.includes(id));
  const allOn = selectable.length > 0 && picked.length === selectable.length;

  const onPick = (key, role) => {
    if (key === "edit") setModal({ role });
    else if (key === "view") setModal({ role, readOnly: true });
    else if (key === "members") router.push(`/admin/team?role=${role.id}`);
    else if (key === "open") router.push(`/admin/team/roles/${role.id}`);
    else if (key === "delete") setModal({ confirm: [role.id], names: [role.name] });
  };
  const doDelete = () =>
    start(async () => {
      const res = await deleteRolesAction(modal.confirm);
      onToast(res.error ? { error: true, text: res.error } : { text: res.message });
      setModal(null);
      if (!res.error) setSelected([]);
      router.refresh();
    });

  const btn = "grid h-6 min-w-6 place-items-center rounded-sm px-1.5 text-[11px] transition";
  return (
    <>
      <div className="mt-10 flex flex-col gap-3 sm:mt-14 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <RoleFilter filters={filters} buildHref={buildHref} />
          {picked.length > 0 && (
            <button
              type="button"
              onClick={() => setModal({ confirm: picked, names: rows.filter((r) => picked.includes(r.id)).map((r) => r.name) })}
              className="inline-flex h-9 items-center rounded-md border border-neutral-300 bg-white px-3 text-xs text-red-600 transition hover:border-red-500"
            >
              Delete {picked.length} selected
            </button>
          )}
        </div>
        <form action="/admin/team" role="search" className="flex w-full items-center gap-2 sm:w-auto">
          <input type="hidden" name="view" value="roles" />
          {filters.kind && <input type="hidden" name="kind" value={filters.kind} />}
          <label htmlFor="role-search" className="sr-only">
            Search roles
          </label>
          <input
            id="role-search"
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder="Search by Role name"
            className="h-10 min-w-0 flex-1 rounded-md bg-neutral-200/80 px-4 text-xs text-ink placeholder:text-neutral-500 outline-none focus:ring-2 focus:ring-brand/30 sm:w-80 sm:flex-none lg:w-[19.5rem]"
          />
          <button type="submit" aria-label="Search" className="grid h-10 w-14 shrink-0 place-items-center rounded-full bg-brand text-white transition hover:bg-brand-hover">
            <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
          </button>
        </form>
      </div>
      {(filters.q || filters.kind) && (
        <p className="mt-4 text-xs text-neutral-600">
          {total} {total === 1 ? "role" : "roles"} ·{" "}
          <Link href="/admin/team?view=roles" className="font-medium text-brand hover:underline">
            Clear search &amp; filters
          </Link>
        </p>
      )}

      <div className="mt-8 overflow-hidden border border-neutral-200 bg-white sm:mt-10">
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[48rem] table-fixed text-left text-xs">
            <colgroup>
              <col className="w-16" />
              <col className="w-[19%]" />
              <col className="w-[36%]" />
              <col className="w-[18%]" />
              <col className="w-[15%]" />
              <col className="w-12" />
            </colgroup>
            <thead className="bg-[#606169] text-white">
              <tr>
                <th scope="col" className="py-5 pl-5">
                  <Checkbox checked={allOn} indeterminate={picked.length > 0 && !allOn} disabled={!selectable.length} onChange={() => setSelected(allOn ? [] : selectable)} label="Select all custom roles on this page" />
                </th>
                {["Role Name", "Description", "Created by", "Date Created"].map((h) => (
                  <th key={h} scope="col" className="py-5 pr-3 font-normal">
                    {h}
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 text-center text-sm text-neutral-500">
                    No roles match. Try another search or clear the filter.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const on = picked.includes(r.id);
                  return (
                    <tr key={r.id} className={`border-b border-neutral-200 text-neutral-800 ${on ? "bg-brand/5" : ""}`}>
                      <td className="py-6 pl-5 text-neutral-700">{selectable.includes(r.id) ? <Checkbox checked={on} onChange={() => setSelected(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])} label={`Select ${r.name}`} /> : null}</td>
                      <td className="py-6 pr-3">
                        <Link href={`/admin/team/roles/${r.id}`} className="text-left hover:text-brand hover:underline">
                          {r.name}
                        </Link>
                        {!r.active && <span className="ml-2 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-600">Inactive</span>}
                        <span className="mt-1 block text-[10px] text-neutral-500">
                          {r.members} {r.members === 1 ? "member" : "members"}
                          {r.invites > 0 && ` · ${r.invites} invited`}
                        </span>
                      </td>
                      <td className="py-6 pr-6 leading-relaxed">
                        <span className="line-clamp-3" title={r.description}>
                          {r.description || <span className="text-neutral-400">No description</span>}
                        </span>
                      </td>
                      <td className="truncate py-6 pr-3">{r.createdBy}</td>
                      <td className="py-6 pr-3">{r.created}</td>
                      <td className="py-6 pr-3">
                        <RoleMenu role={r} may={may} onPick={onPick} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-4 flex flex-col items-center justify-between gap-3 text-xs text-neutral-600 sm:flex-row">
        <p>{total ? `Showing ${from}–${from + rows.length - 1} of ${total}` : ""}</p>
        {pages > 1 && (
          <nav aria-label="Role pages" className="flex items-center gap-1.5">
            {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
              <Link key={p} href={buildHref({ page: p > 1 ? String(p) : "" })} aria-current={p === page ? "page" : undefined} className={`${btn} ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-300 hover:border-ink"}`}>
                {p}
              </Link>
            ))}
            {page < pages ? (
              <Link href={buildHref({ page: String(page + 1) })} className={`${btn} bg-brand px-2.5 font-semibold text-white`}>
                Next
              </Link>
            ) : (
              <span aria-disabled="true" className={`${btn} bg-brand px-2.5 font-semibold text-white opacity-40`}>
                Next
              </span>
            )}
          </nav>
        )}
      </div>

      {modal?.role && (
        <RoleModal
          role={modal.role}
          readOnly={modal.readOnly}
          grantable={may.isSuper ? null : may.permissions}
          onClose={() => setModal(null)}
          onSaved={(message) => {
            setModal(null);
            onToast({ text: message });
            router.refresh();
          }}
        />
      )}
      {modal?.confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 p-4 backdrop-blur-[2px]">
          <div role="alertdialog" aria-modal="true" aria-labelledby="del-role-title" className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-2xl">
            <h2 id="del-role-title" className="text-lg font-semibold">
              Delete {modal.names.length === 1 ? `“${modal.names[0]}”` : `${modal.names.length} roles`}?
            </h2>
            <p className="mt-3 text-sm text-neutral-600">Pending invitations for {modal.names.length === 1 ? "this role" : "these roles"} are cancelled too. This can&apos;t be undone.</p>
            <div className="mt-6 flex justify-center gap-3">
              <button type="button" onClick={() => setModal(null)} className="h-10 rounded-md border border-neutral-300 px-5 text-sm hover:border-ink">
                Cancel
              </button>
              <button type="button" onClick={doDelete} disabled={pending} className="h-10 rounded-md bg-red-600 px-5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
                {pending ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
