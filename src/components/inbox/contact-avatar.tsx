import { UserIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "#/components/ui/avatar.tsx";

/** A contact's initials, or a figure for one with no name; grimstroke brings no photos. */
export function ContactAvatar({ name }: { name: string | null }) {
  const initials = (name ?? "")
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase());
  return (
    <Avatar aria-hidden>
      <AvatarFallback className="text-xs">
        {initials.length > 0 ? initials.join("") : <UserIcon className="size-4" />}
      </AvatarFallback>
    </Avatar>
  );
}
