export const AVATAR_TONES = 8;

/** A stable tint (0…AVATAR_TONES-1) for an initials avatar, derived from the member id. */
export function avatarTone(userId: string): number {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  return hash % AVATAR_TONES;
}
