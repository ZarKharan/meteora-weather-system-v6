"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";

type DirectoryUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "Admin" | "Staf";
  verified: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
};

function formatDateShort(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UsersPage() {
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [currentEmail, setCurrentEmail] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const fetchUsers = useCallback(async (token: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/users", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const json = (await res.json()) as {
        users?: DirectoryUser[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memuat daftar pengguna.");
      }
      setUsers(json.users ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat daftar pengguna dari Supabase."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    createBrowserSupabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!alive) return;
        const session = data.session;
        if (!session?.user || !session.access_token) {
          window.location.replace("/login");
          return;
        }
        setCurrentEmail(session.user.email || "");
        setAccessToken(session.access_token);
        void fetchUsers(session.access_token);
      })
      .catch(() => {
        if (alive) window.location.replace("/login");
      });

    return () => {
      alive = false;
    };
  }, [fetchUsers]);

  const filtered = useMemo(
    () =>
      users.filter((u) =>
        `${u.name} ${u.username} ${u.email} ${u.role}`
          .toLowerCase()
          .includes(query.toLowerCase())
      ),
    [users, query]
  );

  async function toggleRole(user: DirectoryUser) {
    if (!accessToken || updatingId) return;
    const nextRole: "Admin" | "Staf" = user.role === "Admin" ? "Staf" : "Admin";
    setUpdatingId(user.id);
    setNotice("");
    setError("");
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ userId: user.id, role: nextRole }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Gagal memperbarui role.");
      }
      setUsers((prev) =>
        prev.map((x) => (x.id === user.id ? { ...x, role: nextRole } : x))
      );
      setNotice(`Role ${user.name} diperbarui menjadi ${nextRole}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui role pengguna."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <DashboardShell
      title="Kelola Pengguna & Operator"
      subtitle="Daftar akun terdaftar langsung dari Supabase Authentication (sinkron di semua perangkat)."
      actions={
        <button
          type="button"
          className="m-btn m-btn-primary"
          disabled={loading || !accessToken}
          onClick={() => {
            setNotice("");
            if (accessToken) void fetchUsers(accessToken);
          }}
        >
          <RefreshCw size={14} className={loading ? "spin" : ""} /> Muat Ulang
        </button>
      }
    >
      <div className="user-stats">
        <article>
          <span className="stat-icon neutral">
            <UserRound size={18} />
          </span>
          <div>
            <strong>{users.length}</strong>
            <small>Total Akun Terdaftar</small>
          </div>
        </article>
        <article>
          <span className="stat-icon blue">
            <ShieldCheck size={18} />
          </span>
          <div>
            <strong>{users.filter((u) => u.role === "Admin").length}</strong>
            <small>Administrator</small>
          </div>
        </article>
        <article>
          <span className="stat-icon green">
            <Users size={18} />
          </span>
          <div>
            <strong>{users.filter((u) => u.role === "Staf").length}</strong>
            <small>Staf / Operator</small>
          </div>
        </article>
      </div>

      <section className="users-table-card">
        <div className="users-toolbar">
          <div className="users-search">
            <Search size={15} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, username, atau email…"
            />
          </div>
          <span className="m-badge neutral">Supabase Live</span>
        </div>

        {notice && <div className="users-notice">{notice}</div>}
        {error && (
          <div className="login-error" role="alert" style={{ margin: "0 18px 14px" }}>
            {error}
          </div>
        )}

        <div className="users-table-scroll">
          <table className="users-table">
            <thead>
              <tr>
                <th>NAMA</th>
                <th>USERNAME</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>STATUS</th>
                <th>TERDAFTAR</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "28px 12px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <LoaderCircle size={16} className="spin" /> Memuat daftar akun Supabase…
                    </span>
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="staff-name">
                        <span>{u.name.slice(0, 1).toUpperCase()}</span>
                        <b>{u.name}</b>
                        {currentEmail &&
                          u.email.toLowerCase() === currentEmail.toLowerCase() && (
                            <small>Anda</small>
                          )}
                      </div>
                    </td>
                    <td>{u.username ? `@${u.username}` : "—"}</td>
                    <td>{u.email}</td>
                    <td>
                      <button
                        type="button"
                        className={`role-pill ${u.role.toLowerCase()}`}
                        style={{ border: "none", cursor: "pointer" }}
                        disabled={updatingId === u.id}
                        title="Klik untuk ubah role Admin / Staf"
                        onClick={() => void toggleRole(u)}
                      >
                        {u.role === "Admin" ? (
                          <ShieldCheck size={12} />
                        ) : (
                          <UserRound size={12} />
                        )}{" "}
                        {updatingId === u.id ? "Menyimpan…" : u.role}
                      </button>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${u.verified ? "active" : "inactive"}`}
                      >
                        <i /> {u.verified ? "Terverifikasi" : "Menunggu Email"}
                      </span>
                    </td>
                    <td>{formatDateShort(u.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {!loading && filtered.length === 0 && (
            <div className="empty-users">
              Tidak ada pengguna yang cocok dengan pencarian.
            </div>
          )}
        </div>

        <footer className="users-table-footer">
          <span>
            Menampilkan {filtered.length ? 1 : 0}–{filtered.length} dari{" "}
            {users.length} akun
          </span>
          <span>Sinkron langsung dengan Supabase Authentication</span>
        </footer>
      </section>
    </DashboardShell>
  );
}
