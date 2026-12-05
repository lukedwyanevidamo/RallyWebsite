import { useState } from "react";

const PALETTE = [
  "bg-[#3B3BDB]",
  "bg-[#0A8A66]",
  "bg-[#E0562B]",
  "bg-[#8B4FD9]",
  "bg-[#1F7AE0]",
  "bg-[#C2410C]",
];

function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function colorFor(name = "") {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return PALETTE[h % PALETTE.length];
}

// A circular profile picture, or initials when there is no photo
export function Face({ name, src, size = 40, ring = false }) {
  const [broken, setBroken] = useState(false);
  const showImage = src && !broken;

  return (
    <span
      title={name}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38) }}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white ${
        showImage ? "bg-[#E3ECF8]" : colorFor(name)
      } ${ring ? "ring-2 ring-white" : ""}`}
    >
      {showImage ? (
        <img src={src} alt={name} onError={() => setBroken(true)} className="h-full w-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}

// Overlapping row of faces with a "+N" bubble
export function FaceStack({ people, max = 5, size = 36 }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;

  return (
    <div className="flex items-center">
      {shown.map((p, i) => (
        <span key={p.user_id ?? p.id ?? i} className={i === 0 ? "" : "-ml-3"}>
          <Face name={p.name} src={p.avatar_url} size={size} ring />
        </span>
      ))}
      {extra > 0 && (
        <span
          style={{ width: size, height: size, fontSize: Math.max(10, size * 0.33) }}
          className="-ml-3 inline-flex items-center justify-center rounded-full bg-[#1F2437] font-bold text-white ring-2 ring-white"
        >
          +{extra}
        </span>
      )}
    </div>
  );
}