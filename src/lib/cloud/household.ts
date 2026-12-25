/** Households: pure helpers shared by the sync code and the screens. */

export interface HouseholdMember {
  userId: string;
  email: string;
  role: "owner" | "member";
}

export interface Household {
  id: string;
  name: string;
  ownerId: string;
  members: HouseholdMember[];
  /** Emails invited but not joined yet (owner only sees these). */
  invites: string[];
}

/** An invite sent to the signed-in person. */
export interface HouseholdInvite {
  householdId: string;
  householdName: string;
  fromEmail: string;
}

/** "neelam.karadia92@…" -> "Neelam". A friendly first name from an email address. */
export function nameFromEmail(email: string): string {
  const local = (email.split("@")[0] ?? "").split(/[._+-]/)[0].replace(/\d+$/, "");
  if (!local) return email;
  return local.charAt(0).toUpperCase() + local.slice(1).toLowerCase();
}

/** Who made a design: its own stamp, else whoever saved the room it's in. */
export function designOwner(design: { createdBy?: string }, roomOwner: string | undefined): string | undefined {
  return design.createdBy ?? roomOwner;
}

/**
 * Whose design it is: the people it was given to, else whoever made it. A
 * starter room is the room as it is, so it's nobody's until someone says.
 */
export function designOwners(design: { createdBy?: string; owners?: string[]; isBase?: boolean }, roomOwner: string | undefined): string[] {
  if (design.owners) return design.owners;
  const maker = design.isBase ? undefined : designOwner(design, roomOwner);
  return maker ? [maker] : [];
}

/**
 * Whether to show something under the "Mine" filter. Anything with no known
 * owner was made on this device and not saved yet, so it's yours.
 */
export function isMine(owner: string | undefined, me: string | null): boolean {
  return !owner || !me || owner === me;
}
