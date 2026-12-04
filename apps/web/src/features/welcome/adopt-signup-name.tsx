"use client";

import { useEffect } from "react";

import { adoptSignupNameAction } from "./signup-name-actions";

/**
 * Copies the sign-up name onto the profile once the welcome is on screen
 * (page loaders item 5): an explicit write after the page has rendered,
 * never a write during the render. Idempotent on the API, so a second
 * mount (Strict Mode, a reload) changes nothing.
 */
export function AdoptSignupName() {
  useEffect(() => {
    void adoptSignupNameAction().catch(() => undefined);
  }, []);
  return null;
}
