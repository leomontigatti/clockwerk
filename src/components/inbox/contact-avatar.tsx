import { Avatar, AvatarFallback } from "#/components/ui/avatar.tsx";

/** A contact's initials; WhatsApp's photos are not brought. */
export function ContactAvatar({ name }: { name: string | null }) {
  const initials = (name ?? "")
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase());
  return (
    <Avatar aria-hidden>
      <AvatarFallback className="text-xs">{initials.join("") || "#"}</AvatarFallback>
    </Avatar>
  );
}
