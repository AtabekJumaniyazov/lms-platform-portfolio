import { avatarEmoji, colorClass, frameClass } from "@/lib/arena/game";
import { cn } from "@/lib/utils";

const SIZES = { sm: "size-8 text-base", md: "size-11 text-2xl", lg: "size-20 text-5xl" } as const;

export function ArenaAvatar({
  avatar,
  frame,
  size = "md",
  className,
}: {
  avatar: string;
  frame: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span className={cn("arena-avatar shrink-0", SIZES[size], frameClass(frame), className)} aria-hidden>
      {avatarEmoji(avatar)}
    </span>
  );
}

export function PlayerName({ name, color, className }: { name: string; color: string; className?: string }) {
  return <span className={cn("font-semibold", colorClass(color), className)}>{name}</span>;
}
