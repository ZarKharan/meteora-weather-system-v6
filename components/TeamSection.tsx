"use client";

import { GraduationCap, Users } from "lucide-react";

export interface TeamMember {
  nickname: string;
  fullName: string;
  photo: string;
  role: string;
  objectPosition?: string;
}

export const GROUP_5_MEMBERS: ReadonlyArray<TeamMember> = [
  {
    nickname: "Nadzar",
    fullName: "Nadzar Rahman Khalid",
    photo: "/images/team/nadzar.png",
    role: "Anggota Tim · Kelompok 5",
    objectPosition: "center 88%",
  },
  {
    nickname: "Rafi",
    fullName: "Rafi Suryaputra Susanto",
    photo: "/images/team/rafi.jpeg",
    role: "Anggota Tim · Kelompok 5",
    objectPosition: "center 20%",
  },
  {
    nickname: "Tito",
    fullName: "Ferdinandus Brian Tito",
    photo: "/images/team/tito.png",
    role: "Anggota Tim · Kelompok 5",
    objectPosition: "center 20%",
  },
  {
    nickname: "Junjun",
    fullName: "Dimas Juana Riski",
    photo: "/images/team/junjun.png",
    role: "Anggota Tim · Kelompok 5",
    objectPosition: "center 20%",
  },
];

export default function TeamSection({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`v3-team-wrap ${compact ? "is-compact" : ""}`}>
      <div className="v3-team-banner">
        <div className="v3-team-banner-icon">
          <GraduationCap size={22} />
        </div>
        <div>
          <span className="wf-kicker">OUR TEAM — GROUP 5</span>
          <h2>METEORA AIoT Weather Station</h2>
          <p>
            Kelompok 5 · Electrical Engineering · Telkom University Purwokerto
          </p>
        </div>
        <span className="m-badge neutral">
          <Users size={13} /> 4 Anggota
        </span>
      </div>

      <div className="v3-team-grid">
        {GROUP_5_MEMBERS.map((member) => (
          <article className="v3-member-card" key={member.nickname}>
            <div className="v3-member-photo-wrap">
              <img
                src={member.photo}
                alt={`Foto ${member.fullName}`}
                loading="lazy"
                style={{ objectPosition: member.objectPosition || "center top" }}
              />
            </div>
            <div className="v3-member-info">
              <span className="v3-member-nick">{member.nickname}</span>
              <h3>{member.fullName}</h3>
              <p>{member.role}</p>
              <small>Electrical Engineering · Telkom University Purwokerto</small>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
