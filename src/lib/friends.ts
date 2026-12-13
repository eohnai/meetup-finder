// The friends list rules: 2 to 6 friends, a fixed colour and number each, and
// when Find may run. Pure: no DOM.

export const MIN_FRIENDS = 2;
export const MAX_FRIENDS = 6;

/**
 * One colour per friend slot. Bright and light so they read well on night
 * blue, and away from the line colours where possible: the line colours are
 * dark and saturated, these are pastel.
 */
export const FRIEND_COLORS = ['#FF5FA2', '#5CC8FF', '#5CFF8F', '#C59BFF', '#FFE45C', '#FF8C7A'] as const;

export interface Friend {
  /** 1 to 6. Fixes the friend's colour and default name while they are in the list. */
  slot: number;
  /** What the user typed. May be empty. */
  name: string;
  /** Picked starting station id, or null while none is picked. */
  stationId: string | null;
}

/** The friend's colour. It depends only on their slot, so it never changes. */
export function friendColor(friend: Pick<Friend, 'slot'>): string {
  return FRIEND_COLORS[(friend.slot - 1) % FRIEND_COLORS.length];
}

/** The typed name, or "Friend 3" for slot 3 when the name is empty. */
export function displayName(friend: Pick<Friend, 'slot' | 'name'>): string {
  return friend.name.trim() || `Friend ${friend.slot}`;
}

/**
 * Add an empty friend in the lowest free slot, at the end of the list.
 * Returns the same list when it is already full.
 */
export function addFriend(friends: readonly Friend[]): Friend[] {
  if (friends.length >= MAX_FRIENDS) return [...friends];
  const used = new Set(friends.map((f) => f.slot));
  let slot = 1;
  while (used.has(slot)) slot++;
  return [...friends, { slot, name: '', stationId: null }];
}

/** Remove the friend in this slot. The others keep their slots and colours. */
export function removeFriend(friends: readonly Friend[], slot: number): Friend[] {
  return friends.filter((f) => f.slot !== slot);
}

/** Why Add friend is disabled, or null when a friend can be added. */
export function addBlocker(friends: readonly Friend[]): string | null {
  return friends.length >= MAX_FRIENDS ? `Up to ${MAX_FRIENDS} friends for now.` : null;
}

/** Why Find is disabled, or null when at least 2 friends have a station. */
export function findBlocker(friends: readonly Friend[]): string | null {
  if (friends.length < MIN_FRIENDS) return `Add at least ${MIN_FRIENDS} friends to find a station.`;
  const picked = friends.filter((f) => f.stationId).length;
  if (picked >= MIN_FRIENDS) return null;
  if (picked === 0) return `Pick a starting station for at least ${MIN_FRIENDS} friends.`;
  return 'Pick a starting station for 1 more friend.';
}
