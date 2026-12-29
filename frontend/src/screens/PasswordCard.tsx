/* The password card, fetched when it opens: sign-in, the account sheet and the first-login gate
 * can all show it and almost never do. `wait` stands in its place while it is on its way; the
 * gate passes its spinner, so nothing behind the forced step is ever drawn.
 *
 * If it cannot be fetched, a card I could have closed says so and closes. The forced step has no
 * way round it, so there the failure is thrown, and the crash page's Reload is the way on. */
import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { toast } from "@/components/craft/Toast.tsx";

type CardProps = ComponentProps<typeof import("./ChangePasswordModal").ChangePasswordModal>;

export function PasswordCard({ wait = null, ...props }: CardProps & { wait?: ReactNode }) {
  const [Card, setCard] = useState<ComponentType<CardProps> | null>(null);
  const [failed, setFailed] = useState<unknown>(null);
  const close = useRef(props.onClose);
  close.current = props.onClose;
  useEffect(() => {
    let live = true;
    import("./ChangePasswordModal").then((m) => { if (live) setCard(() => m.ChangePasswordModal); }, (e: unknown) => {
      if (!live) return;
      if (!close.current) { setFailed(e ?? new Error("the password card did not load")); return; }
      toast("That did not open. Check your connection and try again.", { tone: "danger" });
      close.current();
    });
    return () => { live = false; };
  }, []);
  if (failed) throw failed;
  return Card ? <Card {...props} /> : wait;
}
