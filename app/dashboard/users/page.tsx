"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  LoaderCircle,
  Lock,
  MailCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { isAdminAccount, type UserRole } from "@/lib/auth/roles";

type DirectoryUser = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  isPrimaryAdmin: boolean;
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
  const [currentUserId, setCurrentUserId] = useState("");
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Admin email OTP verification modal state
  const [pendingTarget, setPendingTarget] = useState<{
    user: DirectoryUser;
    newRole: UserRole;
  } | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSubmitting, setOtpSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [modalInfo, setModalInfo] = useState("");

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
        const u = session.user;
        const uname =
          typeof u.user_metadata?.username === "string"
            ? u.user_metadata.username
            : "";
        setCurrentEmail(u.email || "");
        setCurrentUserId(u.id);
        setViewerIsAdmin(
          isAdminAccount({
            username: uname,
            email: u.email,
            appMetadata: u.app_metadata as Record<string, unknown> | undefined,
          })
        );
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

  function openRoleModal(user: DirectoryUser, newRole: UserRole) {
    setPendingTarget({ user, newRole });
    setOtpSent(false);
    setOtpCode("");
    setModalError("");
    setModalInfo("");
  }

  function closeRoleModal() {
    if (otpSending || otpSubmitting) return;
    setPendingTarget(null);
    setOtpSent(false);
    setOtpCode("");
    setModalError("");
    setModalInfo("");
  }

  async function handleRequestOtp() {
    if (!accessToken) return;
    setOtpSending(true);
    setModalError("");
    setModalInfo("");
    try {
      const res = await fetch("/api/users/role", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ action: "request_otp" }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal mengirim kode verifikasi email.");
      }
      setOtpSent(true);
      setModalInfo(
        json.message ||
          `Kode verifikasi telah dikirim ke email Admin (${currentEmail}).`
      );
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Gagal mengirim kode verifikasi."
      );
    } finally {
      setOtpSending(false);
    }
  }

  async function handleConfirmRole(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingTarget || !accessToken) return;
    setOtpSubmitting(true);
    setModalError("");
    try {
      const res = await fetch("/api/users/role", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          action: "confirm_role",
          targetUserId: pendingTarget.user.id,
          newRole: pendingTarget.newRole,
          otpCode: otpCode.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Verifikasi gagal.");
      }
      setSuccessMsg(
        json.message ||
          `Role ${pendingTarget.user.name} berhasil diubah menjadi ${pendingTarget.newRole}.`
      );
      setPendingTarget(null);
      setOtpSent(false);
      setOtpCode("");
      await fetchUsers(accessToken);
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Gagal mengubah role akun."
      );
    } finally {
      setOtpSubmitting(false);
    }
  }

  const colCount = viewerIsAdmin ? 7 : 6;

  return (
    <DashboardShell
      title="Daftar Pengguna & Operator"
      subtitle={
        viewerIsAdmin
          ? "Akun terdaftar dari Supabase Authentication — Admin dapat mengubah hak akses dengan verifikasi email Admin."
          : "Akun terdaftar langsung dari Supabase Authentication (hak akses dikelola oleh Administrator)."
      }
      actions={
        <button
          type="button"
          className="m-btn m-btn-primary"
          disabled={loading || !accessToken}
          onClick={() => {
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
          <span className="m-badge neutral">
            {viewerIsAdmin ? "Mode Admin · Verifikasi Email Aktif" : "Supabase Live"}
          </span>
        </div>

        {error && (
          <div className="login-error" role="alert" style={{ margin: "0 18px 14px" }}>
            {error}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            style={{
              margin: "0 18px 14px",
              padding: "10px 14px",
              borderRadius: 10,
              background: "rgba(16, 185, 129, 0.14)",
              border: "1px solid rgba(16, 185, 129, 0.35)",
              color: "#34d399",
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={15} /> {successMsg}
            </span>
            <button
              type="button"
              onClick={() => setSuccessMsg("")}
              style={{
                background: "transparent",
                border: "none",
                color: "inherit",
                cursor: "pointer",
                padding: 2,
              }}
              aria-label="Tutup notifikasi"
            >
              <X size={14} />
            </button>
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
                {viewerIsAdmin && <th>AKSI ADMIN</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={colCount} style={{ textAlign: "center", padding: "28px 12px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <LoaderCircle size={16} className="spin" /> Memuat daftar akun Supabase…
                    </span>
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isSelf =
                    u.id === currentUserId ||
                    (currentEmail &&
                      u.email.toLowerCase() === currentEmail.toLowerCase());
                  return (
                    <tr key={u.id}>
                      <td>
                        <div className="staff-name">
                          <span>{u.name.slice(0, 1).toUpperCase()}</span>
                          <b>{u.name}</b>
                          {isSelf && <small>Anda</small>}
                        </div>
                      </td>
                      <td>{u.username ? `@${u.username}` : "—"}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`role-pill ${u.role.toLowerCase()}`}>
                          {u.role === "Admin" ? (
                            <ShieldCheck size={12} />
                          ) : (
                            <UserRound size={12} />
                          )}{" "}
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`status-pill ${u.verified ? "active" : "inactive"}`}
                        >
                          <i /> {u.verified ? "Terverifikasi" : "Menunggu Email"}
                        </span>
                      </td>
                      <td>{formatDateShort(u.createdAt)}</td>
                      {viewerIsAdmin && (
                        <td>
                          {u.isPrimaryAdmin ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                fontSize: 12,
                                color: "#94a3b8",
                              }}
                            >
                              <Lock size={12} /> Admin Utama
                            </span>
                          ) : isSelf ? (
                            <span style={{ fontSize: 12, color: "#94a3b8" }}>
                              Akun Aktif
                            </span>
                          ) : u.role === "Staf" ? (
                            <button
                              type="button"
                              className="m-btn m-btn-primary"
                              style={{ padding: "5px 10px", fontSize: 12 }}
                              onClick={() => openRoleModal(u, "Admin")}
                            >
                              <ShieldCheck size={13} /> Jadikan Admin
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="m-btn"
                              style={{
                                padding: "5px 10px",
                                fontSize: 12,
                                border: "1px solid rgba(148,163,184,0.3)",
                              }}
                              onClick={() => openRoleModal(u, "Staf")}
                            >
                              Ubah ke Staf
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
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

      {pendingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="role-otp-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(3, 9, 20, 0.74)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={closeRoleModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#0d1729",
              border: "1px solid rgba(56, 189, 248, 0.28)",
              borderRadius: 16,
              padding: 22,
              color: "#f1f5f9",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <MailCheck size={18} color="#38bdf8" />
                <h3 id="role-otp-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Verifikasi Email Admin
                </h3>
              </div>
              <button
                type="button"
                onClick={closeRoleModal}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  cursor: "pointer",
                  padding: 4,
                }}
                aria-label="Tutup modal"
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ margin: "0 0 14px", fontSize: 13, color: "#cbd5e1", lineHeight: 1.5 }}>
              Anda akan mengubah hak akses{" "}
              <strong style={{ color: "#fff" }}>{pendingTarget.user.name}</strong> (
              {pendingTarget.user.email}) menjadi{" "}
              <strong style={{ color: "#38bdf8" }}>{pendingTarget.newRole}</strong>.
              Demi keamanan, verifikasi dulu melalui kode OTP yang dikirim ke email Admin Anda (
              <strong style={{ color: "#fff" }}>{currentEmail}</strong>).
            </p>

            {modalError && (
              <div
                role="alert"
                style={{
                  marginBottom: 12,
                  padding: "9px 12px",
                  borderRadius: 10,
                  background: "rgba(239, 68, 68, 0.14)",
                  border: "1px solid rgba(239, 68, 68, 0.35)",
                  color: "#fca5a5",
                  fontSize: 12.5,
                }}
              >
                {modalError}
              </div>
            )}

            {modalInfo && (
              <div
                style={{
                  marginBottom: 12,
                  padding: "9px 12px",
                  borderRadius: 10,
                  background: "rgba(56, 189, 248, 0.12)",
                  border: "1px solid rgba(56, 189, 248, 0.35)",
                  color: "#7dd3fc",
                  fontSize: 12.5,
                }}
              >
                {modalInfo}
              </div>
            )}

            {!otpSent ? (
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
                <button
                  type="button"
                  className="m-btn"
                  onClick={closeRoleModal}
                  disabled={otpSending}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="m-btn m-btn-primary"
                  onClick={() => void handleRequestOtp()}
                  disabled={otpSending}
                >
                  {otpSending ? (
                    <>
                      <LoaderCircle size={14} className="spin" /> Mengirim…
                    </>
                  ) : (
                    <>
                      <MailCheck size={14} /> Kirim Kode ke Email Admin
                    </>
                  )}
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleConfirmRole(e)}>
                <label
                  htmlFor="admin-otp-input"
                  style={{ display: "block", fontSize: 12, color: "#94a3b8", marginBottom: 6 }}
                >
                  Kode Verifikasi Email (6–8 digit dari kotak masuk Anda)
                </label>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "9px 12px",
                      borderRadius: 10,
                      background: "rgba(15, 23, 42, 0.9)",
                      border: "1px solid rgba(148, 163, 184, 0.3)",
                    }}
                  >
                    <KeyRound size={15} color="#38bdf8" />
                    <input
                      id="admin-otp-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                      placeholder="Contoh: 123456"
                      required
                      style={{
                        width: "100%",
                        background: "transparent",
                        border: "none",
                        outline: "none",
                        color: "#f8fafc",
                        fontSize: 15,
                        letterSpacing: "0.18em",
                        fontWeight: 700,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="m-btn"
                    disabled={otpSending || otpSubmitting}
                    onClick={() => void handleRequestOtp()}
                    style={{ fontSize: 12, padding: "9px 10px" }}
                  >
                    Kirim Ulang
                  </button>
                </div>

                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                  <button
                    type="button"
                    className="m-btn"
                    onClick={closeRoleModal}
                    disabled={otpSubmitting}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="m-btn m-btn-primary"
                    disabled={otpSubmitting || otpCode.length < 6}
                  >
                    {otpSubmitting ? (
                      <>
                        <LoaderCircle size={14} className="spin" /> Memverifikasi…
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={14} /> Verifikasi & Simpan Role
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
