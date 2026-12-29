"use client";
/* The short code a crash shows. The console carries the same code beside the full error. */
import { useEffect } from "react";
import { errorCode } from "./lostModel.ts";

export function useCrashCode(error: unknown): string {
  const code = errorCode(error);
  useEffect(() => { console.error(`[EyeBot ${code}]`, error); }, [code, error]);
  return code;
}
