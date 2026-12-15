/**
 * The signed-in account, kept apart from the Supabase client so plain logic
 * (like starting a new design) can stamp who made something without loading it.
 */
let current: string | null = null;

export const currentUserId = (): string | null => current;
export const setCurrentUserId = (id: string | null) => {
  current = id;
};
