/**
 * Mirrors `SCHOOL_SCHEMA_VERSION` in `frontend/app/lib/school/types.ts`.
 * Shared by the bootstrap response and the local-import payload guard so a
 * schema bump cannot leave one of them on the previous version.
 */
export const SCHOOL_SCHEMA_VERSION = 4;
