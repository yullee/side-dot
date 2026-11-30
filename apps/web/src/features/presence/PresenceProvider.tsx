"use client";

import { createContext, use, useState, type ReactNode } from "react";

import type { Person } from "./presence";

const PresenceContext = createContext<Person[]>([]);
const SetPresenceContext = createContext<(people: Person[]) => void>(() => {});

type Props = { children: ReactNode };

export function PresenceProvider({ children }: Props) {
  const [people, setPeople] = useState<Person[]>([]);

  return (
    <SetPresenceContext value={setPeople}>
      <PresenceContext value={people}>{children}</PresenceContext>
    </SetPresenceContext>
  );
}

export function usePresence() {
  return use(PresenceContext);
}

export function useSetPresence() {
  return use(SetPresenceContext);
}
