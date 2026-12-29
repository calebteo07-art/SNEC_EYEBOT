"use client";
/* The 404, fetched only by a page that is one. app/not-found.tsx belongs to every route: Next
 * sends it with each of them, so a stylesheet imported there is fetched by sign-in too. Drawn
 * this way the server still writes the whole page, and puts the stylesheet's <link> in the HTML
 * only when it does. */
import dynamic from "next/dynamic";

export const Lost = dynamic(() => import("./LostPage.tsx").then((m) => m.LostScreen));
