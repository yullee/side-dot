"use client";

import { Avatar, Tooltip } from "@essenti/ui";

import { describePerson } from "./presence";
import styles from "./PresenceAvatars.module.css";
import { usePresence } from "./PresenceProvider";

const MAX_VISIBLE = 3;

export function PresenceAvatars() {
  const people = usePresence();
  if (people.length === 0) return null;

  const visible = people.slice(0, MAX_VISIBLE);
  const hidden = people.length - visible.length;

  return (
    <div
      role="group"
      aria-label={`${people.length} people in this spec`}
      className={styles.root}
    >
      {visible.map((person, index) => (
        <Tooltip
          key={person.user.id}
          content={describePerson(person)}
          side="bottom"
          align="end"
          className={styles.item}
          style={{ zIndex: visible.length - index }}
        >
          <span className={styles.avatar}>
            <Avatar
              name={person.user.name}
              src={person.user.avatarUrl}
              size="sm"
            />
          </span>
        </Tooltip>
      ))}
      {hidden > 0 && <span className={styles.count}>+{hidden}</span>}
    </div>
  );
}
