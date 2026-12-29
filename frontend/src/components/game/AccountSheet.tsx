"use client";
/* The account menu, opened from the HUD profile button: the student's Eyecon and name, Edit
 * Eyecon (the Studio), the Game sounds switch (on by default; my call in the Full arcade
 * amendment), Replay the tour, Change password and Log out. The SNEC lockup sits here, under the menu, as it
 * did under the old rail's account sheet. */
import { useState, useSyncExternalStore } from "react";
import { SIGN_OUT_FAILED, useAuth, useSignOut } from "@/screens/AuthContext";
import { useAvatar } from "@/hooks/useAvatar";
import { Eyecon } from "@/aurora/avatar/Eyecon";
import { ChangePasswordModal } from "@/screens/ChangePasswordModal";
import { displayName } from "@/aurora/lib/displayName";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { cue } from "@/lib/feedback.ts";
import { isSoundOn, setSoundOn, subscribeSound } from "@/lib/sound.ts";
import { useTour } from "@/components/tour/TourProvider.tsx";
import { GameKey } from "./GameKey.tsx";

const TRACK: Record<string, string> = {
  OA: "Ophthalmic Assistant",
  OT: "Ophthalmic Technician",
  PSA: "Patient Service Associate",
};

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { signOut, signingOut, signOutFailed } = useSignOut();
  const { data: avatar } = useAvatar();
  const { replay } = useTour();
  const soundOn = useSyncExternalStore(subscribeSound, isSoundOn, () => true);
  const [changingPassword, setChangingPassword] = useState(false);
  const staff = user?.role === "trainer" || user?.role === "admin";

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Your profile" variant="sheet">
        <div className="gm-menu" data-testid="account-menu">
          <div className="gm-menu__me">
            <span className="gm-menu__portrait"><Eyecon config={avatar?.config} size={82} /></span>
            <div>
              <p className="gm-menu__name">{displayName(user?.fullName)}</p>
              <p className="gm-menu__sub">
                {staff ? (user?.role === "admin" ? "Admin" : "Trainer") : TRACK[user?.studentRole ?? ""] ?? "Student"}
              </p>
            </div>
          </div>
          <GameKey block href="/studio" data-testid="menu-eyecon" onClick={onClose}>Edit Eyecon</GameKey>
          <div className="gm-menu__row">
            <span id="gm-sound-label">Game sounds<small>Taps, rewards and vibration</small></span>
            <button
              type="button"
              role="switch"
              className="gm-switch"
              aria-checked={soundOn}
              aria-labelledby="gm-sound-label"
              data-testid="menu-sound"
              onClick={() => {
                setSoundOn(!soundOn);
                if (!soundOn) cue("correct"); // hear what was just switched on
              }}
            />
          </div>
          <GameKey
            block
            tone="cream"
            data-testid="menu-tour"
            onClick={() => {
              onClose();
              replay();
            }}
          >
            Replay the tour
          </GameKey>
          <GameKey
            block
            tone="cream"
            data-testid="menu-password"
            onClick={() => {
              onClose();
              setChangingPassword(true);
            }}
          >
            Change password
          </GameKey>
          <GameKey
            block
            tone="danger"
            data-testid="menu-logout"
            busy={signingOut}
            onClick={() => void signOut()}
          >
            {signingOut ? "Logging out…" : "Log out"}
          </GameKey>
          {signOutFailed ? <p className="gm-menu__warn" role="alert">{SIGN_OUT_FAILED}</p> : null}
          <p className="gm-menu__snec">
            <img src="/brand/snec-logo.jpg" alt="Singapore National Eye Centre" width={120} height={36} />
            <span>A Singapore National Eye Centre initiative</span>
          </p>
        </div>
      </Sheet>
      {changingPassword ? (
        <ChangePasswordModal onClose={() => setChangingPassword(false)} onSuccess={() => setChangingPassword(false)} />
      ) : null}
    </>
  );
}
