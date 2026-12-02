"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { removeMembersAction, setMemberPermissionAction } from "@/lib/team/actions";
import Toggle from "./Toggle";

const GROUPS_PER_PAGE = 2;

function PersonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-8 text-white" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="12" cy="8.5" r="3.6" />
      <path d="M4.8 19.5c0-3 3.2-5 7.2-5s7.2 2 7.2 5c0 .6-.4 1-1 1H5.8c-.6 0-1-.4-1-1Z" />
    </svg>
  );
}

function Panel({ title, children }) {
  return (
    <section className="rounded-lg bg-[#f1f1f1] p-4 sm:p-5">
      <h2 className="text-xs font-semibold text-brand">{title}</h2>
      <div className="mt-5 rounded-md bg-white p-4 sm:p-5">{children}</div>
    </section>
  );
}

// Admin "Team Information": profile + permission switches (2 groups per page), Remove User.
export default function TeamMemberView({ member, groups, canEdit, canRemove, grantable, editNote }) {
  const router = useRouter();
  const [perms, setPerms] = useState(member.permissions);
  const [busy, setBusy] = useState(null); // permission being saved
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState(null);
  const [pending, startTransition] = useTransition();
  const pages = Math.ceil(groups.length / GROUPS_PER_PAGE);
  const shown = groups.slice((page - 1) * GROUPS_PER_PAGE, page * GROUPS_PER_PAGE);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!confirm) return;
    const onKey = (e) => e.key === "Escape" && setConfirm(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirm]);

  // Switches save straight away; the switch flips first and goes back if saving fails.
  const toggle = (key) => {
    const on = !perms.includes(key);
    const before = perms;
    setPerms(on ? [...perms, key] : perms.filter((p) => p !== key));
    setBusy(key);
    startTransition(async () => {
      const res = await setMemberPermissionAction(member.id, key, on);
      setBusy(null);
      if (res.error) {
        setPerms(before);
        return setToast({ error: true, text: res.error });
      }
      setPerms(res.permissions);
      setToast({ text: on ? "Permission turned on." : "Permission turned off." });
      router.refresh();
    });
  };

  const remove = () =>
    startTransition(async () => {
      const res = await removeMembersAction([member.id]);
      if (res.error) {
        setConfirm(false);
        return setToast({ error: true, text: res.error });
      }
      router.push("/admin/team");
    });

  const pbtn = "grid h-6 min-w-6 place-items-center rounded-sm px-1.5 text-[11px] transition";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-6 lg:px-9">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link href="/admin/team" className="font-medium text-neutral-700 hover:text-ink hover:underline">
            Team Management
          </Link>
          <svg viewBox="0 0 24 24" className="size-3.5 text-neutral-500" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="m9 6 6 6-6 6" />
          </svg>
          <span aria-current="page" className="font-medium text-brand">
            Team Information
          </span>
        </nav>
        {canRemove && (
          <button type="button" onClick={() => setConfirm(true)} className="h-10 rounded-md border border-neutral-300 bg-white px-3.5 text-xs text-neutral-600 transition hover:border-red-500 hover:text-red-600">
            Remove User
          </button>
        )}
      </div>

      <div className="space-y-6 px-4 pt-8 pb-14 sm:px-6 lg:px-9">
        <Panel title="Profile Information">
          <div className="flex items-center gap-4">
            <span className="relative grid size-15 shrink-0 place-items-center overflow-hidden rounded-md bg-brand">
              {member.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- private, admin-only image route
                <img src={member.avatarUrl} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <PersonIcon />
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {member.name}
                {member.isMe && <span className="ml-2 rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] font-normal text-neutral-700">You</span>}
              </p>
              <p className="mt-1 text-xs text-neutral-500">{member.role}</p>
            </div>
          </div>
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 text-xs sm:grid-cols-[1.3fr_1fr_1fr_auto]">
            <div className="min-w-0">
              <dt className="font-semibold text-ink">Email Address</dt>
              <dd className="mt-3 truncate text-neutral-500" title={member.email}>
                {member.email}
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Date Added</dt>
              <dd className="mt-3 text-neutral-500">{member.added}</dd>
            </div>
            <div>
              <dt className="font-semibold text-ink">Status</dt>
              <dd className={`mt-3 font-medium ${member.status === "active" ? "text-green-600" : "text-red-600"}`}>{member.status === "active" ? "Active" : "Inactive"}</dd>
            </div>
            <div className="sm:text-right">
              <dt className="font-semibold text-ink">Last Log in</dt>
              <dd className="mt-3 text-neutral-500">
                <span className="font-semibold text-neutral-600">{member.lastLogin.day}</span> {member.lastLogin.time}
              </dd>
            </div>
          </dl>
        </Panel>

        <section className="rounded-lg bg-[#f1f1f1] p-4 sm:p-5">
          <h2 className="text-xs font-semibold text-brand">Permissions</h2>
          {editNote && <p className="mt-3 text-xs text-neutral-600">{editNote}</p>}
          <div className="mt-5 space-y-9 rounded-md bg-white p-4 sm:p-5 sm:pb-10">
            {shown.map((g) => (
              <div key={g.key}>
                <h3 className="text-sm font-semibold text-black">{g.title}</h3>
                <ul className="mt-5 space-y-1 rounded-md bg-[#f1f1f1] px-4 py-3 sm:px-5">
                  {g.items.map((item) => {
                    const on = perms.includes(item.key);
                    const notMine = grantable && !grantable.includes(item.key);
                    return (
                      <li key={item.key} className="flex items-center justify-between gap-4 py-1.5">
                        <span className="text-xs text-neutral-600">{item.label}</span>
                        <Toggle
                          on={on}
                          label={item.label}
                          disabled={!canEdit || busy === item.key || (notMine && !on)}
                          onChange={() => toggle(item.key)}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {pages > 1 && (
            <nav aria-label="Permission pages" className="mt-5 flex justify-end gap-1.5">
              {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  aria-current={p === page ? "page" : undefined}
                  className={`${pbtn} ${p === page ? "bg-brand font-semibold text-white" : "border border-neutral-400 text-neutral-600 hover:border-ink"}`}
                >
                  {p}
                </button>
              ))}
            </nav>
          )}
        </section>
      </div>

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-800/55 p-4 backdrop-blur-[2px]">
          <div role="alertdialog" aria-modal="true" aria-labelledby="rm-title" className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-2xl">
            <h2 id="rm-title" className="text-lg font-semibold">
              Remove {member.name} from the team?
            </h2>
            <p className="mt-3 text-sm text-neutral-600">They lose admin access straight away. Their account stays, so they can still shop.</p>
            <div className="mt-6 flex justify-center gap-3">
              <button type="button" onClick={() => setConfirm(false)} className="h-10 rounded-md border border-neutral-300 px-5 text-sm hover:border-ink">
                Cancel
              </button>
              <button type="button" onClick={remove} disabled={pending} className="h-10 rounded-md bg-red-600 px-5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
                {pending ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <p role="status" className={`fixed right-4 bottom-4 z-50 max-w-xs rounded-lg px-4 py-3 text-sm text-white shadow-xl ${toast.error ? "bg-red-600" : "bg-ink"}`}>
          {toast.text}
        </p>
      )}
    </>
  );
}
