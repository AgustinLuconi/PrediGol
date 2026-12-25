import { useState } from "react";
import { Team } from "../types";
import { initials } from "../utils/format";

/** Escudo real si la API lo trae; si no, uno neutro con las iniciales. */
export default function TeamBadge({ team, size = 32 }: { team: Team; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (team.logo && !failed) {
    return (
      <img
        src={team.logo}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className="shrink-0" aria-hidden>
      <path className="fill-fondo stroke-suave" strokeWidth="1.5" d="M4 3h24v14c0 7-6 10.500-12 13C10 27.500 4 24 4 17z" />
      <text x="16" y="18.500" textAnchor="middle" className="fill-tinta" fontSize="11" fontWeight="700">
        {initials(team.name)}
      </text>
    </svg>
  );
}
