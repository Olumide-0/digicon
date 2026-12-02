"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PERMISSION_GROUPS } from "@/lib/team/permissions";
import { deleteRolesAction, removeFromRoleAction, saveRoleAction, setRoleActiveAction } from "@/lib/team/actions";
import { RoleModal } from "./RolesPanel";
import Toggle from "./Toggle";
import useFloatingMenu from "./useFloatingMenu";

const PAGE_SIZE = 8;
const headerBtn = "h-10 rounded-md border border-neutral-300 bg-white px-4 text-xs text-neutral-600 transition hover:border-ink hover:text-ink disabled:opacity-50";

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

// ⋮ on an assigned user (design: grey pop-over with "View Profile" and "Remove from Role").
function UserMenu({ user, canRemove, onRemove }) {
  const { open, setOpen, toggle, ref, style } = useFloatingMenu();
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={`Actions for ${user.name}`} aria-expanded={open} aria-haspopup="menu" className="grid size-7 place-items-center rounded hover:bg-neutral-100">
        <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div role="menu" style={style} className="fixed z-50 w-40 rounded-lg bg-neutral-200 p-2 shadow-xl">
          <Link role="menuitem" href={`/admin/team/${user.id}`} className="block rounded-md bg-white px-3 py-2 text-center text-[11px] font-medium text-ink shadow-sm hover:bg-neutral-50">
            View Profile
          </Link>
          {canRemove && !user.isMe && (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onRemove(user);
              }}
              className="mt-1 block w-full rounded-md px-3 py-2 text-center text-[11px] text-neutral-600 hover:bg-white hover:text-red-600"
            >
              Remove from Role
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Small confirm pop-up in the style of the "Remove from Role" design.
function Confirm({ title, children, action = "Yes I'm sure", onCancel, onConfirm, pending }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 p-4 backdrop-blur-[2px]">
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="w-full max-w-md rounded-xl bg-white p-6 text-left shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id="confirm-title" className="text-lg font-semibold text-red-600">
            {title}
          </h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="-mt-1 p-1 text-black hover:text-brand">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M5 5l14 14M19 5 5 19" />
            </svg>
          </button>
        </div>
        <p className="mt-5 text-sm leading-relaxed font-medium text-ink">{children}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="h-10 rounded-md border border-neutral-300 px-4 text-sm text-neutral-600 hover:border-ink">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} disabled={pending} className="h-10 rounded-md bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
            {pending ? "Working…" : action}
          </button>
        </div>
      </div>
    </div>
  );
}

// Admin "<Role> Role Information": Assigned Users + Permissions, Edit / Deactivate / Delete.
export default function RoleDetailView({ role, users, may }) {
  const router = useRouter();
  const [tab, setTab] = useState("users");
  const [page, setPage] = useState(1);
  const [perms, setPerms] = useState(role.permissions);
  const [busy, setBusy] = useState(null);
  const [modal, setModal] = useState(null); // { type: "edit" | "remove" | "deactivate" | "delete", user? }
  const [toast, setToast] = useState(null);
  const [pending, start] = useTransition();

  const pages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));
  const shown = users.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const report = (res) => setToast(res.error ? { error: true, text: res.error } : { text: res.message });

  // Permission switches save straight away (custom roles, with "team.edit").
  const toggle = (key) => {
    const on = !perms.includes(key);
    const before = perms;
    const next = on ? [...perms, key] : perms.filter((p) => p !== key);
    setPerms(next);
    setBusy(key);
    start(async () => {
      const res = await saveRoleAction({ id: role.id, name: role.name, description: role.description, permissions: next });
      setBusy(null);
      if (res.error || res.errors) {
        setPerms(before);
        return setToast({ error: true, text: res.error ?? Object.values(res.errors)[0] });
      }
      setToast({ text: on ? "Permission turned on for everyone with this role." : "Permission turned off for everyone with this role." });
      router.refresh();
    });
  };

  const confirmRun = (fn, after) =>
    start(async () => {
      const res = await fn();
      report(res);
      setModal(null);
      if (!res.error) after?.();
      router.refresh();
    });

  const pbtn = "grid h-6 min-w-6 place-items-center rounded-sm px-1.5 text-[11px] transition";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-6 lg:px-9">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-xs">
          <Link href="/admin/team?view=roles" className="shrink-0 font-medium text-neutral-700 hover:text-ink hover:underline">
            All Roles
          </Link>
          <svg viewBox="0 0 24 24" className="size-3.5 shrink-0 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span aria-current="page" className="truncate font-medium text-brand">
            {role.name} Role Information
          </span>
        </nav>
        {may.edit && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setModal({ type: "edit" })} className={headerBtn}>
              Edit Role
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => (role.active ? setModal({ type: "deactivate" }) : confirmRun(() => setRoleActiveAction(role.id, true)))}
              className={headerBtn}
            >
              {role.active ? "Deactivate Role" : "Activate Role"}
            </button>
            <button type="button" onClick={() => setModal({ type: "delete" })} className={headerBtn}>
              Delete Role
            </button>
          </div>
        )}
      </div>

      <div className="px-4 pt-8 pb-14 sm:px-6 lg:px-9">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-black">{role.name} Role</h1>
          {role.builtIn && <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-medium text-amber-800">Built in</span>}
          {!role.active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-medium text-red-600">Inactive — people with this role see only the Dashboard</span>}
        </div>
        <div className="mt-4 flex flex-col gap-2 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-8">
          <p className="max-w-xl text-neutral-500">{role.description || "No description"}</p>
          <p className="flex shrink-0 flex-wrap gap-x-8 gap-y-1">
            <span>
              <span className="font-semibold text-ink">Created by:</span> <span className="text-neutral-500">{role.createdBy}</span>
            </span>
            <span>
              <span className="font-semibold text-ink">Last Modified:</span> <span className="text-neutral-500">{role.modified}</span>
            </span>
          </p>
        </div>

        <div role="tablist" aria-label="Role details" className="mt-10 flex w-fit gap-1 rounded-lg border border-neutral-300 p-1">
          {[
            ["users", `Assigned Users (${users.length})`],
            ["perms", "Permissions"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`h-8 rounded-md px-5 text-xs transition ${tab === key ? "bg-black text-white" : "bg-neutral-200 text-neutral-600 hover:bg-neutral-300"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "users" ? (
          <>
            <div className="mt-6 overflow-hidden border border-neutral-200 bg-white">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[40rem] table-fixed text-left text-xs">
                  <colgroup>
                    <col className="w-[28%]" />
                    <col className="w-[34%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                    <col className="w-12" />
                  </colgroup>
                  <thead className="bg-[#606169] text-white">
                    <tr>
                      {["Full Name", "Email Address", "Status", "Date Added"].map((h, i) => (
                        <th key={h} scope="col" className={`py-5 pr-3 font-normal ${i === 0 ? "pl-5" : ""}`}>
                          {h}
                        </th>
                      ))}
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-14 text-center text-sm text-neutral-500">
                          Nobody has this role yet. Give it to someone from the Team page (Invite, or ⋮ → Change role).
                        </td>
                      </tr>
                    ) : (
                      shown.map((u) => (
                        <tr key={u.id} className="border-b border-neutral-200 text-neutral-800">
                          <td className="truncate py-5 pr-3 pl-5" title={u.name}>
                            {u.name}
                            {u.isMe && <span className="ml-1.5 rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] text-neutral-700">You</span>}
                          </td>
                          <td className="truncate py-5 pr-3" title={u.email}>
                            {u.email}
                          </td>
                          <td className={`py-5 pr-3 font-medium ${u.status === "active" ? "text-green-600" : "text-red-600"}`}>{u.status === "active" ? "Active" : "Inactive"}</td>
                          <td className="py-5 pr-3">{u.added}</td>
                          <td className="py-5 pr-3">
                            <UserMenu user={u} canRemove={may.removeUsers} onRemove={(user) => setModal({ type: "remove", user })} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            {pages > 1 && (
              <nav aria-label="User pages" className="mt-4 flex justify-end gap-1.5">
                {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                  <button key={p} type="button" onClick={() => setPage(p)} aria-current={p === page ? "page" : undefined} className={`${pbtn} ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-300 hover:border-ink"}`}>
                    {p}
                  </button>
                ))}
                <button type="button" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages} className={`${pbtn} bg-brand px-2.5 font-semibold text-white disabled:opacity-40`}>
                  Next
                </button>
              </nav>
            )}
          </>
        ) : (
          <div className="mt-8 space-y-9">
            {!may.edit && (
              <p className="text-xs text-neutral-500">{role.builtIn ? "Built-in role: its permissions can't be changed." : "You can view these permissions but not change them."}</p>
            )}
            {PERMISSION_GROUPS.map((g) => (
              <div key={g.key}>
                <h2 className="text-xs font-semibold text-black">{g.title}</h2>
                <ul className="mt-4 space-y-1 rounded-lg bg-[#f1f1f1] px-5 py-3">
                  {g.items.map((item) => {
                    const on = perms.includes(item.key);
                    const notMine = !may.isSuper && !may.permissions.includes(item.key) && !on;
                    return (
                      <li key={item.key} className="flex items-center justify-between gap-4 py-2">
                        <span className="text-xs text-neutral-600">{item.label}</span>
                        <Toggle on={on} label={item.label} disabled={!may.edit || busy === item.key || notMine} onChange={() => toggle(item.key)} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {modal?.type === "edit" && (
        <RoleModal
          role={{ ...role, permissions: perms }}
          grantable={may.isSuper ? null : may.permissions}
          onClose={() => setModal(null)}
          onSaved={(message) => {
            setModal(null);
            setToast({ text: message });
            router.refresh();
          }}
        />
      )}
      {modal?.type === "remove" && (
        <Confirm title="Remove from Role" pending={pending} onCancel={() => setModal(null)} onConfirm={() => confirmRun(() => removeFromRoleAction(modal.user.id, role.id))}>
          Are you sure you want to remove <span className="text-red-600">{modal.user.name}</span> from this role? They&apos;ll only see the Dashboard until you give them another role.
        </Confirm>
      )}
      {modal?.type === "deactivate" && (
        <Confirm title="Deactivate Role" pending={pending} onCancel={() => setModal(null)} onConfirm={() => confirmRun(() => setRoleActiveAction(role.id, false))}>
          Deactivate <span className="text-red-600">{role.name}</span>? The {users.length} {users.length === 1 ? "person" : "people"} with it will only see the Dashboard until you activate it again.
        </Confirm>
      )}
      {modal?.type === "delete" &&
        (users.length ? (
          <Confirm title="Delete Role" action="Go to Team" onCancel={() => setModal(null)} onConfirm={() => router.push(`/admin/team?role=${role.id}`)}>
            {users.length} {users.length === 1 ? "person still has" : "people still have"} <span className="text-red-600">{role.name}</span>. Give them another role (or remove them from this one) before deleting it.
          </Confirm>
        ) : (
          <Confirm
            title="Delete Role"
            pending={pending}
            onCancel={() => setModal(null)}
            onConfirm={() =>
              start(async () => {
                const res = await deleteRolesAction([role.id]);
                if (res.error) {
                  report(res);
                  return setModal(null);
                }
                router.push("/admin/team?view=roles");
              })
            }
          >
            Are you sure you want to delete the <span className="text-red-600">{role.name}</span> role? Pending invitations for it are cancelled too. This action cannot be undone.
          </Confirm>
        ))}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
