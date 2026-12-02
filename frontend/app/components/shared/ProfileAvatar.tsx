"use client";

import { useRef, useState, type ChangeEvent } from "react";
import Icon from "../Icon";
import Spinner from "./Spinner";
import { useAvatarSrc } from "../../lib/hooks/useAvatarSrc";
import { removeMyAvatar, updateMyAvatar } from "../../lib/school/services";
import { initials } from "../../lib/student";

type ProfileAvatarProps = {
  /** Omitted while the school snapshot is still loading; hides the controls. */
  userId?: string | null;
  name: string;
  avatarUrl?: string | null;
  onNotice: (message: string) => void;
};

/**
 * Hero avatar with upload, replace, and remove controls. Without a picture it
 * renders the initials avatar the app used before uploads existed.
 */
export default function ProfileAvatar({ userId, name, avatarUrl, onNotice }: ProfileAvatarProps) {
  const src = useAvatarSrc(avatarUrl);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !userId || busy) return;

    setBusy(true);
    try {
      const result = await updateMyAvatar(userId, file);
      onNotice(result.ok ? "Profile picture updated." : result.error);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!userId || busy) return;

    setBusy(true);
    try {
      const result = await removeMyAvatar(userId);
      onNotice(result.ok ? "Profile picture removed." : result.error);
    } finally {
      setBusy(false);
    }
  }

  return <div className="student-profile-avatar">
    {src
      ? <img className="avatar hero-avatar avatar-image" src={src} alt={`${name} profile picture`} />
      : <div className="avatar hero-avatar">{initials(name)}</div>}
    {userId && <>
      <button
        type="button"
        className="avatar-upload-button"
        aria-label={src ? "Change profile photo" : "Upload profile photo"}
        title={src ? "Change profile photo" : "Upload profile photo"}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        aria-busy={busy || undefined}
      >
        {busy ? <Spinner size={12} /> : <Icon name="camera" size={14} />}
      </button>
      {src && <button
        type="button"
        className="avatar-remove-button"
        aria-label="Remove profile photo"
        title="Remove profile photo"
        onClick={() => void remove()}
        disabled={busy}
      >
        <Icon name="x" size={12} />
      </button>}
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(event) => void pick(event)}
        style={{ display: "none" }}
      />
    </>}
  </div>;
}
