import { notFound } from "next/navigation";

/* Every /admin link that is not a page. It has its own group, outside (console), so AdminGuard
 * does not send a student who typed one away in silence: not-found.tsx beside this decides who
 * gets the staff room's note and who gets the corridor. */
export default function MissingStaffPage(): never {
  notFound();
}
