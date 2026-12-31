"use client";

import { useEffect } from "react";

import { recordVisitAction } from "../actions";

/** Note ton passage, une fois la page affichée : rien à voir, rien à attendre. */
export function VisitTracker() {
  useEffect(() => {
    void recordVisitAction();
  }, []);
  return null;
}
