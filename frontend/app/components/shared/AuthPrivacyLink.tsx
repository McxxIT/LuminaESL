import Link from "next/link";

/** Public privacy-policy link for screens shown before a user signs in. */
export default function AuthPrivacyLink() {
  return (
    <p className="auth-note">
      <Link
        href="/privacy"
        target="_blank"
        rel="noopener noreferrer"
        className="auth-link"
      >
        Privacy Policy
      </Link>
    </p>
  );
}
