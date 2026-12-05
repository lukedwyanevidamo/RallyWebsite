function ImageIcon({ className = "" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M21 16l-5-5-8 9" />
    </svg>
  );
}

/**
 * Club logo or user profile picture.
 * kind="club"   -> rounded square with an image icon placeholder
 * kind="person" -> circle with initials placeholder
 * Pass `src` with a real image URL and it replaces the placeholder.
 * Pass `label` to override the initials (e.g. "✓").
 */
export function Avatar({
  src,
  name = "",
  kind = "person",
  size = 48,
  label,
  className = "",
}) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const shape = kind === "club" ? "rounded-xl" : "rounded-full";
  const style = { width: size, height: size };

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={style}
        className={`shrink-0 border-2 border-[#1F2437] object-cover ${shape} ${className}`}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={`${name} photo placeholder`}
      style={style}
      className={`grid shrink-0 place-items-center border-2 border-dashed border-[#34D974] bg-[#E1F9EB] text-[#0A8A66] ${shape} ${className}`}
    >
      {kind === "club" && label === undefined ? (
        <ImageIcon className="h-1/2 w-1/2" />
      ) : (
        <span className="text-sm font-bold">{label ?? initials}</span>
      )}
    </span>
  );
}

/** Image attached to a post. Shows a placeholder until `src` is provided. */
export function PostImage({ src, alt = "Post image", className = "" }) {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`aspect-[4/3] w-full rounded-xl object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`grid aspect-[4/3] w-full place-items-center rounded-xl border-2 border-dashed border-[#34D974] bg-[#E1F9EB] text-[#0A8A66] ${className}`}
    >
      <div className="flex flex-col items-center gap-2">
        <ImageIcon className="h-10 w-10" />
        <span className="text-xs font-semibold">Post image</span>
      </div>
    </div>
  );
}