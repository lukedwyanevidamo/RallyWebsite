import { useRef, useState } from "react";
import { api } from "../services/api";

export default function ImagePicker({ value, onChange, label = "Add photo", shape = "square", size = 96 }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets you pick the same file again later
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return setError("Image must be 3 MB or smaller");
    setBusy(true);
    setError("");
    try {
      onChange(await api.uploadImage(file));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const round = shape === "circle" ? "rounded-full" : "rounded-2xl";

  return (
    <div className="inline-block">
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={pick} className="hidden" />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        style={{ width: size, height: size }}
        className={`relative flex items-center justify-center overflow-hidden border-2 border-dashed border-[#B9C4DC] bg-[#F0F6FE] text-center text-xs font-semibold text-[#5B6478] hover:border-[#3B3BDB] disabled:opacity-60 ${round}`}
      >
        {value ? (
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="px-2">{busy ? "Uploading..." : label}</span>
        )}
        {value && busy && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">Uploading...</span>
        )}
      </button>

      <div className="mt-1 flex items-center gap-3 text-xs font-semibold">
        <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="text-[#3B3BDB] hover:underline">
          {value ? "Change" : "Choose"}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")} disabled={busy} className="text-[#E0562B] hover:underline">
            Remove
          </button>
        )}
      </div>
      {error && <p className="mt-1 max-w-[16rem] text-xs font-semibold text-[#8A2F10]">{error}</p>}
    </div>
  );
}