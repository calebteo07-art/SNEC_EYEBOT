import React, { createContext, useContext, useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import { sgtToday } from "@/components/checkin/line";
import { PICK_KEY, TOUR_KEY } from "@/components/tour/tour.ts";
import { sendWaitingRewards } from "@/lib/rewards";
import { accountChanged, askAgainIn, askSession, askTimeout, endSession, newDayMayShow } from "@/lib/session";

interface User {
  fullName: string;
  email: string;
  role: "student" | "admin" | "trainer";
  studentId: string;
  studentRole: "OA" | "OT" | "PSA" | "";
  mustChangePassword: boolean;
}

/** What GET /api/auth/me answers with. */
interface Me {
  full_name: string;
  email: string;
  student_id: string;
  role: User["role"];
  student_role: User["studentRole"];
  must_change: boolean;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isCheckInDone: boolean;
  login: (userData: User) => void;
  /** Resolves true once the server has ended the session. False means the cookie still works, so
   *  nobody has been signed out and nothing here was cleared. */
  logout: () => Promise<boolean>;
  setCheckInDone: (done: boolean) => void;
  setStudentRole: (role: "OA" | "OT" | "PSA") => void;
  setMustChangePassword: (v: boolean) => void;
  loading: boolean;
  /** The session check has failed twice and nobody knows yet whether the cookie still works. */
  checkFailed: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/* The daily check-in is gated once per Singapore calendar day, the day the server's streak engine
   counts in, not per session: a student completes it once and it never re-shows that day, across
   reloads, new tabs or re-logins. The stored value is the date it was last completed; it's "done"
   only while that equals today. The server (`checkin_done_today`) is the ultimate source of truth
   and short-circuits the check-in screen if another device already did it. */
const CHECKIN_DATE_KEY = "eyebot_checkin_date";
function readCheckInDone(): boolean {
  return typeof window !== "undefined" && localStorage.getItem(CHECKIN_DATE_KEY) === sgtToday(Date.now());
}

function writeSessionIdentity(u: User) {
  sessionStorage.setItem("eyebot_user", JSON.stringify({
    fullName: u.fullName,
    email: u.email,
    studentId: u.studentId,
    role: u.role,
  }));
  sessionStorage.setItem("eyebot_student_id", u.studentId);
  sessionStorage.setItem("eyebot_student_role", u.studentRole ?? "");
  sessionStorage.setItem("eyebot_must_change", u.mustChangePassword ? "true" : "false");
}

/** Mark today's check-in as passed on this device. Exported for the one screen that has lost this
 *  context: a crashed check-in, whose SKIP TODAY must still let the student into the app. */
export function markCheckInDone(): void {
  localStorage.setItem(CHECKIN_DATE_KEY, sgtToday(Date.now()));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  /* Initializers must survive server prerendering — storage only exists in the browser. */
  const [user, setUser] = useState<User | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const c = localStorage.getItem("eyebot_user_v1");
      return c ? JSON.parse(c) : null;
    } catch { return null; }
  });
  /* Once-per-day check-in gate (see CHECKIN_DATE_KEY above). */
  const [isCheckInDone, setIsCheckInDone] = useState(readCheckInDone);
  const [loading, setLoading] = useState(
    () => typeof window === "undefined" || !localStorage.getItem("eyebot_user_v1")
  );
  const [checkFailed, setCheckFailed] = useState(false);
  /* Counts logins and logouts. A session check still in flight when one happens is about the
     account before it, so its answer is dropped. */
  const turn = useRef(0);
  const queryClient = useQueryClient();

  /* Drop every per-user cache + device onboarding flag. Called on logout and on an account
     SWITCH. The ["avatar"], progress, etc. queries are persisted to IndexedDB, so without this
     a new account on a shared browser rehydrates the PREVIOUS student's cache — including their
     customized=true flag — which silently skips the mandatory Eyecon Studio gate AND the
     first-run tour (both key off server truth read through that cache). Clearing forces a fresh
     per-account fetch, and resetting TOUR_KEY makes the tour first-run for the new account. */
  const resetUserScopedState = () => {
    queryClient.clear();
    try {
      localStorage.removeItem(TOUR_KEY); // first-run tour is per-account, not per-device
      localStorage.removeItem(PICK_KEY); // and so is what they picked at the end of it
      // So is today's check-in: the server says whether the next account has done theirs.
      localStorage.removeItem(CHECKIN_DATE_KEY);
    } catch { /* storage unavailable — non-fatal */ }
  };

  const restore = (me: Me, knownId: string | null) => {
    // The cookie belongs to someone other than the identity saved here: their cache goes first.
    if (knownId && knownId !== me.student_id) resetUserScopedState();
    const restoredUser: User = {
      fullName: me.full_name,
      email: me.email,
      studentId: me.student_id,
      role: me.role,
      studentRole: me.student_role,
      mustChangePassword: me.must_change,
    };
    // Repopulate sessionStorage if it was cleared (e.g. browser was closed)
    if (!sessionStorage.getItem("eyebot_user")) writeSessionIdentity(restoredUser);
    setUser(restoredUser);
    localStorage.setItem("eyebot_user_v1", JSON.stringify(restoredUser));
    setIsCheckInDone(readCheckInDone());
    setCheckFailed(false);
    setLoading(false);
  };

  /* This device forgets the account: the saved consult, the identity and the cache. Only for a
     session the server has said is over. */
  const forget = () => {
    sessionStorage.clear();
    localStorage.removeItem("eyebot_user_v1");
    resetUserScopedState();
    /* The in-memory identity too, or the app draws a signed-in shell whose every call 401s. */
    setUser(null);
    setIsCheckInDone(false);
    setCheckFailed(false);
    setLoading(false);
  };

  /* Ask the server who is signed in, once per page load. A 401 or 403 ends the session here. Any
     other failure says nothing about it, so a signed-in student keeps everything and the question is
     asked again until it is answered: after a growing wait, when the network returns, and when they
     come back to the app. With nobody signed in, two failures show the sign-in screen. */
  useEffect(() => {
    const mine = turn.current;
    let done = false;
    let busy = false;
    let failures = 0;
    let timer: number | undefined;

    const ask = async () => {
      if (done || busy) return;
      busy = true;
      window.clearTimeout(timer);
      const reply = await askSession<Me>(askTimeout(failures));
      busy = false;
      if (done) return;
      if (turn.current !== mine) { stop(); return; }
      if (reply.kind === "in") {
        stop();
        restore(reply.me, user?.studentId ?? null);
      } else if (reply.kind === "out") {
        stop();
        forget();
      } else {
        failures += 1;
        if (failures >= 2) {
          setCheckFailed(true);
          setLoading(false);
          if (!user) { stop(); return; }
        }
        timer = window.setTimeout(ask, askAgainIn(failures));
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible" && failures > 0) void ask(); };
    const stop = () => {
      done = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", ask);
      document.removeEventListener("visibilitychange", onVisible);
    };
    window.addEventListener("online", ask);
    document.addEventListener("visibilitychange", onVisible);
    void ask();
    return stop;
    // Once per page load.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* A new Singapore day offers its check-in to an app that was left open, instead of waiting for a
     reload while the streak runs out. */
  const pathname = usePathname();
  const touchedAt = useRef(0);
  const readDay = useRef((why: "back" | "page" | "tick") => {
    if (newDayMayShow(why, leaveGuard.armed, Date.now() - touchedAt.current)) setIsCheckInDone(readCheckInDone());
  });
  useEffect(() => { readDay.current("page"); }, [pathname]);
  useEffect(() => {
    const touched = () => { touchedAt.current = Date.now(); };
    const back = () => { if (document.visibilityState === "visible") readDay.current("back"); };
    // A ticking check, not one timer set for midnight: a laptop that slept through it wakes with
    // that timer still hours away.
    const tick = window.setInterval(() => {
      if (document.visibilityState === "visible") readDay.current("tick");
    }, 30_000);
    touched();
    window.addEventListener("pointerdown", touched);
    window.addEventListener("keydown", touched);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("pointerdown", touched);
      window.removeEventListener("keydown", touched);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  const mine = user?.studentId;
  useEffect(() => {
    if (!mine) return;
    // A tab drawn for somebody who has gone starts again, as whoever is signed in now.
    const other = (e: StorageEvent) => {
      if (e.key === "eyebot_user_v1" && accountChanged(mine, e.newValue)) window.location.reload();
    };
    // Rewards that waited for this student go out now, and when the network comes back.
    sendWaitingRewards();
    window.addEventListener("storage", other);
    window.addEventListener("online", sendWaitingRewards);
    return () => {
      window.removeEventListener("storage", other);
      window.removeEventListener("online", sendWaitingRewards);
    };
  }, [mine]);

  const login = (userData: User) => {
    turn.current += 1;
    // Account switch on a shared browser: purge the prior student's cached data + onboarding
    // flags first, so the new account reads its true (server) customized flag instead of the
    // leaked customized=true that would skip the mandatory Studio gate and the first-run tour.
    let prevId: string | null = null;
    try { prevId = (JSON.parse(localStorage.getItem("eyebot_user_v1") || "null") || {}).studentId ?? null; }
    catch { /* ignore malformed cache */ }
    if (prevId && prevId !== userData.studentId) resetUserScopedState();
    setUser(userData);
    localStorage.setItem("eyebot_user_v1", JSON.stringify(userData));
    // Check-in is per-day, not per-login: re-logging in the same day keeps it done;
    // a new day (or first-ever login) still requires it.
    setIsCheckInDone(readCheckInDone());
    writeSessionIdentity(userData);
    setCheckFailed(false);
    setLoading(false);
  };

  const setMustChangePassword = (v: boolean) => {
    sessionStorage.setItem("eyebot_must_change", v ? "true" : "false");
    setUser((prev) => prev ? { ...prev, mustChangePassword: v } : prev);
  };

  const setStudentRole = (role: "OA" | "OT" | "PSA") => {
    sessionStorage.setItem("eyebot_student_role", role);
    setUser((prev) => prev ? { ...prev, studentRole: role } : prev);
  };

  const logout = async (): Promise<boolean> => {
    if (!(await endSession())) return false;
    turn.current += 1;
    forget();
    return true;
  };

  const setCheckInDone = (done: boolean) => {
    setIsCheckInDone(done);
    if (done) {
      markCheckInDone();
    } else {
      localStorage.removeItem(CHECKIN_DATE_KEY);
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isCheckInDone,
      login,
      logout,
      setCheckInDone,
      setStudentRole,
      setMustChangePassword,
      loading,
      checkFailed,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/** Sign out for a button: it waits for the server, and says so when the server never answered,
 *  because until then the next person at this computer is signed in as you. */
export const SIGN_OUT_FAILED =
  "You’re still signed in. EyeBot couldn’t sign you out, so check your connection and try again before you leave this device.";

export function useSignOut() {
  const { logout } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const signOut = async () => {
    if (state === "busy") return;
    setState("busy");
    if (await logout()) router.push("/");
    else setState("failed");
  };
  return { signingOut: state === "busy", signOutFailed: state === "failed", signOut };
}
