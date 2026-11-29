/**
 * The first-admin bootstrap creates the account that can invite everyone else,
 * so it must only run against a database that has no admin yet. Pure so it can
 * be unit tested without a database.
 */
export function assertBootstrapAllowed(adminCount: number): void {
  if (adminCount > 0) {
    throw new Error(
      "Refusing to bootstrap: an admin account already exists. Sign in as that admin and create users from the admin UI.",
    );
  }
}
