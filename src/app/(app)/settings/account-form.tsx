"use client";

import { useActionState, useState } from "react";
import { changePasswordAction, updateProfileAction } from "./account-actions";

export function AccountForms({ name, email, phone }: { name: string; email: string; phone: string }) {
  const [profile, saveProfile, savingProfile] = useActionState(updateProfileAction, undefined);
  const [pw, savePw, savingPw] = useActionState(changePasswordAction, undefined);
  const [newEmail, setNewEmail] = useState(email);
  const emailChanged = newEmail.trim().toLowerCase() !== email;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={saveProfile} className="space-y-3">
        <p className="text-sm font-medium">Your details</p>
        <label className="block">
          <span className="label">Name</span>
          <input name="name" defaultValue={name} required autoComplete="name" className="input" />
        </label>
        <label className="block">
          <span className="label">Email (used to sign in)</span>
          <input name="email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required autoComplete="email" className="input" />
        </label>
        <label className="block">
          <span className="label">Mobile / WhatsApp</span>
          <input name="phone" type="tel" defaultValue={phone} autoComplete="tel" placeholder="050 123 4567" className="input" />
        </label>
        {emailChanged && (
          <label className="block">
            <span className="label">Current password (needed to change email)</span>
            <input name="currentPassword" type="password" required autoComplete="current-password" className="input" />
          </label>
        )}
        {profile?.error && <p className="text-sm text-coral-dark">{profile.error}</p>}
        {profile?.ok && <p className="text-sm text-brand-dark">{profile.ok}</p>}
        <button disabled={savingProfile} className="btn-primary">{savingProfile ? "Saving…" : "Save details"}</button>
      </form>

      <form action={savePw} className="space-y-3">
        <p className="text-sm font-medium">Change password</p>
        <label className="block">
          <span className="label">Current password</span>
          <input name="currentPassword" type="password" required autoComplete="current-password" className="input" />
        </label>
        <label className="block">
          <span className="label">New password</span>
          <input name="newPassword" type="password" required minLength={8} autoComplete="new-password" className="input" />
        </label>
        <label className="block">
          <span className="label">Repeat new password</span>
          <input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className="input" />
        </label>
        {pw?.error && <p className="text-sm text-coral-dark">{pw.error}</p>}
        {pw?.ok && <p className="text-sm text-brand-dark">{pw.ok}</p>}
        <button disabled={savingPw} className="btn-secondary">{savingPw ? "Changing…" : "Change password"}</button>
      </form>
    </div>
  );
}
