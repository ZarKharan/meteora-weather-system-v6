"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { createBrowserSupabase } from "@/lib/supabase/client";

type Staff = {
  id: number;
  name: string;
  email: string;
  role: "Admin" | "Staf";
  organization: string;
  active: boolean;
};

export default function UsersPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [currentEmail, setCurrentEmail] = useState("");
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"Admin" | "Staf">("Staf");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    createBrowserSupabase()
      .auth.getUser()
      .then(({ data }) => {
        if (!alive) return;
        if (!data.user) {
          window.location.replace("/login");
          return;
        }
        const userEmail = data.user.email || "";
        const userName = String(
          data.user.user_metadata?.full_name ||
            data.user.user_metadata?.username ||
            userEmail.split("@")[0] ||
            "Operator"
        );
        setCurrentEmail(userEmail);

        try {
          const raw = localStorage.getItem("meteora-staff-directory");
          if (raw) {
            setStaff(JSON.parse(raw) as Staff[]);
          } else {
            const initial: Staff[] = [
              {
                id: 1,
                name: userName,
                email: userEmail,
                role: "Admin",
                organization: "Tim METEORA",
                active: true,
              },
            ];
            setStaff(initial);
            localStorage.setItem(
              "meteora-staff-directory",
              JSON.stringify(initial)
            );
          }
        } catch {
          // ignore localStorage errors
        }
      })
      .catch(() => {
        if (alive) window.location.replace("/login");
      });

    return () => {
      alive = false;
    };
  }, []);

  function save(rows: Staff[]) {
    setStaff(rows);
    localStorage.setItem("meteora-staff-directory", JSON.stringify(rows));
  }

  const filtered = useMemo(
    () =>
      staff.filter((s) =>
        `${s.name} ${s.email} ${s.organization}`
          .toLowerCase()
          .includes(query.toLowerCase())
      ),
    [staff, query]
  );

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (staff.some((s) => s.email.toLowerCase() === email.toLowerCase())) {
      setNotice("Email sudah ada di daftar operator.");
      return;
    }
    save([
      ...staff,
      {
        id: Date.now(),
        name: name.trim(),
        email: email.trim().toLowerCase(),
        role,
        organization: role === "Admin" ? "Tim METEORA" : "Operator Lapangan",
        active: true,
      },
    ]);
    setName("");
    setEmail("");
    setRole("Staf");
    setShowForm(false);
    setNotice("Catatan operator ditambahkan pada daftar lokal browser.");
  }

  return (
    <DashboardShell
      title="Kelola Pengguna & Operator"
      subtitle="Daftar operator stasiun METEORA (akun autentikasi dikelola melalui Supabase Auth)."
      actions={
        <button
          type="button"
          className="m-btn m-btn-primary"
          onClick={() => {
            setShowForm(true);
            setNotice("");
          }}
        >
          <UserPlus size={14} /> Tambah Operator
        </button>
      }
    >
      <div className="user-stats">
        <article>
          <span className="stat-icon neutral">
            <UserRound size={18} />
          </span>
          <div>
            <strong>{staff.length}</strong>
            <small>Total Personel</small>
          </div>
        </article>
        <article>
          <span className="stat-icon blue">
            <ShieldCheck size={18} />
          </span>
          <div>
            <strong>{staff.filter((s) => s.role === "Admin").length}</strong>
            <small>Administrator</small>
          </div>
        </article>
        <article>
          <span className="stat-icon green">
            <Users size={18} />
          </span>
          <div>
            <strong>{staff.filter((s) => s.role === "Staf").length}</strong>
            <small>Staf Lapangan</small>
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
              placeholder="Cari nama atau email…"
            />
          </div>
          <span className="m-badge neutral">Daftar Operator Lokal</span>
        </div>

        {notice && <div className="users-notice">{notice}</div>}

        <div className="users-table-scroll">
          <table className="users-table">
            <thead>
              <tr>
                <th>NAMA</th>
                <th>EMAIL</th>
                <th>ROLE</th>
                <th>ORGANISASI</th>
                <th>STATUS</th>
                <th>AKSI</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="staff-name">
                      <span>{s.name.slice(0, 1).toUpperCase()}</span>
                      <b>{s.name}</b>
                      {currentEmail &&
                        s.email.toLowerCase() === currentEmail.toLowerCase() && (
                          <small>Anda</small>
                        )}
                    </div>
                  </td>
                  <td>{s.email}</td>
                  <td>
                    <span className={`role-pill ${s.role.toLowerCase()}`}>
                      {s.role === "Admin" ? (
                        <ShieldCheck size={12} />
                      ) : (
                        <UserRound size={12} />
                      )}{" "}
                      {s.role}
                    </span>
                  </td>
                  <td>{s.organization}</td>
                  <td>
                    <button
                      type="button"
                      className={`status-pill ${s.active ? "active" : "inactive"}`}
                      onClick={() =>
                        save(
                          staff.map((x) =>
                            x.id === s.id ? { ...x, active: !x.active } : x
                          )
                        )
                      }
                    >
                      <i /> {s.active ? "Aktif" : "Nonaktif"}
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon-action danger"
                      aria-label={`Hapus ${s.name}`}
                      onClick={() => {
                        if (confirm(`Hapus ${s.name} dari daftar lokal?`)) {
                          save(staff.filter((x) => x.id !== s.id));
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="empty-users">
              Tidak ada operator yang cocok dengan pencarian.
            </div>
          )}
        </div>

        <footer className="users-table-footer">
          <span>
            Menampilkan {filtered.length ? 1 : 0}–{filtered.length} dari{" "}
            {filtered.length} personel
          </span>
          <span>Catatan direktori tersimpan di browser ini</span>
        </footer>
      </section>

      <div className="m-alert m-alert-info" style={{ marginTop: 14 }}>
        Catatan: Autentikasi login dikelola oleh Supabase Auth. Daftar di atas
        berfungsi sebagai catatan direktori operator lokal dan tidak mengubah
        hak akses akun di Supabase.
      </div>

      {showForm && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowForm(false);
          }}
        >
          <form className="staff-modal" onSubmit={add}>
            <div className="modal-heading">
              <div>
                <span className="stat-icon green">
                  <UserPlus size={18} />
                </span>
                <h2>Tambah Operator</h2>
                <p>Tambahkan profil ke daftar operator METEORA.</p>
              </div>
              <button
                type="button"
                className="icon-action"
                onClick={() => setShowForm(false)}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              Nama operator
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="contoh: operator_lapangan"
                required
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                required
              />
            </label>
            <label>
              Role
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "Admin" | "Staf")}
              >
                <option value="Staf">Staf Lapangan</option>
                <option value="Admin">Administrator</option>
              </select>
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="m-btn m-btn-secondary"
                onClick={() => setShowForm(false)}
              >
                Batal
              </button>
              <button type="submit" className="m-btn m-btn-primary">
                <Check size={15} /> Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardShell>
  );
}
