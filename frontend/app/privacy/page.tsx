import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Privacy Policy | Lumina ESL",
  description:
    "How Lumina ESL handles personal data for schools, teachers, students, parents, and website visitors.",
};

const sections = [
  ["who-this-applies-to", "Who this policy applies to"],
  ["our-two-roles", "Our two roles"],
  ["data-we-process", "Data we process"],
  ["where-data-comes-from", "Where the data comes from"],
  ["cookies", "Cookies and local storage"],
  ["children", "Children, students, and guardian data"],
  ["legal-bases", "Why we process data and our legal bases"],
  ["sharing", "Who we share data with"],
  ["transfers", "International transfers"],
  ["security", "How we protect data"],
  ["retention", "How long we keep data"],
  ["rights", "Your rights"],
  ["choices", "Your choices"],
  ["third-parties", "Third-party services and links"],
  ["automated-decisions", "Automated decisions and profiling"],
  ["dnt", "Do Not Track and Global Privacy Control"],
  ["changes", "Changes to this policy"],
  ["contact", "How to contact us"],
] as const;

function Section({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-slate-200 pt-8">
      <h2 className="flex items-baseline gap-3 text-xl font-semibold tracking-tight text-slate-900">
        <span className="text-sm font-bold text-indigo-600">{number}</span>
        <span>{title}</span>
      </h2>
      <div className="mt-4 space-y-4 text-[15px] leading-7 text-slate-700">
        {children}
      </div>
    </section>
  );
}

function Table({
  head,
  rows,
}: {
  head: ReactNode[];
  rows: ReactNode[][];
}) {
  return (
    <div className="my-5 overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            {head.map((cell, index) => (
              <th key={index} className="px-4 py-3 align-top">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="align-top odd:bg-white even:bg-slate-50/50">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-3 text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Callout({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-r-lg border-l-4 border-indigo-500 bg-indigo-50/60 px-5 py-4 text-[15px] leading-7 text-slate-700">
      {children}
    </div>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <main className="h-dvh overflow-y-auto bg-[#f8faff] text-[#0b1c30]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 no-underline">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-base font-bold text-white">
              L
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Lumina <span className="font-medium text-slate-500">ESL</span>
            </span>
          </Link>
          <Link
            href="/"
            className="text-sm font-semibold text-indigo-600 no-underline hover:text-indigo-800"
          >
            Back to app
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">
          Legal · Privacy
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Effective date: <strong className="text-slate-700">[EFFECTIVE DATE]</strong>
          <span className="mx-2 text-slate-300">·</span>
          Last updated: <strong className="text-slate-700">[LAST UPDATED]</strong>
        </p>

        <p className="mt-6 text-[15px] leading-7 text-slate-700">
          Lumina ESL is a school management platform for ESL schools. It helps a
          school manage people, courses, lesson plans, scheduling, 1:1 lessons,
          assignments, credits, materials, and communication.
        </p>
        <p className="mt-4 text-[15px] leading-7 text-slate-700">
          This policy explains how personal data is handled when a school uses
          Lumina. It is written for school administrators, teachers, students,
          parents and guardians, and visitors to our website.
        </p>

        <div className="mt-6">
          <Callout>
            <strong className="font-semibold text-slate-900">
              The short version.
            </strong>{" "}
            When you use Lumina through a school, that school decides why and how
            your data is used. The school is the{" "}
            <strong className="font-semibold">data controller</strong> and Lumina
            is its <strong className="font-semibold">data processor</strong>. For
            our own website, sales, support, and security, Lumina is the
            controller. We do not sell personal data, we do not use student data
            for advertising, and we do not show ads to students.
          </Callout>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              For schools
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              You are the controller for the student, guardian, teacher, and
              lesson data in your workspace. You decide what to collect and why.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              For students, parents, and teachers
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              The school that invited you is the controller. Contact the school
              first for requests about your data; we help it respond.
            </p>
          </div>
        </div>

        <nav aria-label="Contents" className="mt-10 rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            On this page
          </p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {sections.map(([id, title], index) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="text-slate-600 no-underline hover:text-indigo-600"
                >
                  {index + 1}. {title}
                </a>
              </li>
            ))}
            <li>
              <a
                href="#annex-a"
                className="text-slate-600 no-underline hover:text-indigo-600"
              >
                Annex A — Service providers
              </a>
            </li>
          </ol>
        </nav>

        <article className="mt-10 space-y-10">
          <Section id="who-this-applies-to" number="1" title="Who this policy applies to">
            <p>This policy applies to personal data processed through:</p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>the Lumina web application and any school-branded version of it;</li>
              <li>our public website and any contact, demo, or sales form on it;</li>
              <li>support, onboarding, and account administration; and</li>
              <li>
                the integrations a school chooses to enable, such as Google
                Calendar and video-conferencing links.
              </li>
            </ul>
            <p>
              It does not apply to a school&apos;s own website, systems, or
              policies. Each school is responsible for its own privacy notice to
              its students, families, and staff.
            </p>
          </Section>

          <Section id="our-two-roles" number="2" title="Our two roles">
            <p>
              Privacy law distinguishes between a{" "}
              <strong className="font-semibold">controller</strong> (the
              organisation that decides why and how data is used) and a{" "}
              <strong className="font-semibold">processor</strong> (an
              organisation that handles data on the controller&apos;s behalf).
            </p>
            <Table
              head={["Data", "Who decides", "Lumina's role"]}
              rows={[
                [
                  "Student, guardian, teacher, and school-staff records created in a school's workspace",
                  "The school",
                  "Processor",
                ],
                [
                  "Lesson, scheduling, attendance, assignment, credit, and material records",
                  "The school",
                  "Processor",
                ],
                ["Files uploaded to a school's workspace", "The school", "Processor"],
                [
                  "Google Calendar connection made by a school or teacher",
                  "The school",
                  "Processor",
                ],
                [
                  "Our website visitors, sales leads, and support contacts",
                  "Lumina",
                  "Controller",
                ],
                [
                  "Our own security, billing, and service-usage logs",
                  "Lumina",
                  "Controller",
                ],
              ]}
            />
            <p>
              <strong className="font-semibold">
                If you are a student, parent, guardian, or teacher
              </strong>
              , the school that invited you is the controller. Please contact the
              school first for requests about your data. We help schools respond
              to those requests.
            </p>
            <p>
              <strong className="font-semibold">If you are a school</strong>, we
              process personal data only on your documented instructions and the
              terms of our agreement with you. You are responsible for providing
              your own notice to your students, families, and staff, for having a
              lawful basis, and for obtaining any consent or authorisation that
              applies.
            </p>
          </Section>

          <Section id="data-we-process" number="3" title="Data we process">
            <p>
              The exact data depends on which parts of Lumina a school uses and
              what the school enters. The table below describes the categories.
            </p>
            <Table
              head={["Category", "Examples", "Why it is used"]}
              rows={[
                [
                  "Account and identity",
                  "Name, email address, role (admin, manager, teacher, student), account status, avatar colour, profile picture",
                  "Create and secure the account; show who is who in the workspace",
                ],
                [
                  "Authentication and security",
                  "Password hash (never the password itself), refresh-token and invitation-token hashes, token expiry and revocation times, session metadata",
                  "Sign in, keep sessions secure, send invitations, revoke access",
                ],
                [
                  "Student profile",
                  "Current and target level, learning goal, timezone, preferences",
                  "Match the student to a course and teacher; show the right schedule and content",
                ],
                [
                  "Guardian details",
                  "Guardian name, email, phone number, relationship to the student",
                  "School communication and emergency contact, where the school chooses to store it",
                ],
                [
                  "Teacher profile",
                  "Headline, specialisations, languages, bio, hire date, weekly goal, personal meeting link, connected Google account email",
                  "Teacher directory, scheduling, and classroom links",
                ],
                [
                  "Scheduling and attendance",
                  "Lesson date, start and end time, status, attendance, cancellations and reasons, slot openings, bookings, absence notes",
                  "Run the timetable; apply cancellation and refund rules",
                ],
                [
                  "Lesson records",
                  "Lesson title and focus, notes, homework, feedback, scores, corrections, attached lesson plan, meeting-room code and link",
                  "Deliver the lesson; give the student and school a record of progress",
                ],
                [
                  "Assignments",
                  "Title, type, description, instructions, due date, student response, teacher feedback, grade",
                  "Set, submit, and review homework",
                ],
                [
                  "Ratings and feedback",
                  "Star rating, comment, author display name, whether it came from a student or parent",
                  "Show teaching quality and performance summaries",
                ],
                [
                  "Credits and billing references",
                  "Credit balance, credit entries (purchase, booking, refund, adjustment), amounts, descriptions, related lesson",
                  "Track lesson credits and refunds. Lumina does not process card payments in the app",
                ],
                [
                  "Uploads and materials",
                  "Files a school uploads (PDF, Word, PowerPoint, images), file name, type, size, uploader, upload time",
                  "Share curriculum materials, lesson attachments, and evidence",
                ],
                [
                  "Support and bug reports",
                  "Bug title, description, expected result, attachments, status history, submitter role",
                  "Fix problems and improve the service",
                ],
                [
                  "Notification preferences",
                  "Which email or in-app notifications a person wants, read and muted notification state",
                  "Respect communication choices",
                ],
                [
                  "Usage and technical data",
                  "IP address, browser and device information, request timestamps, error and security logs, rate-limit counters",
                  "Keep the service available, prevent abuse, diagnose failures, meet legal duties",
                ],
                [
                  "Google integration",
                  "Google account email, OAuth refresh token (encrypted at rest), connected/disconnected time, calendar event details for lessons",
                  "Create calendar events and video-meeting links when a school enables this",
                ],
              ]}
            />
            <p>
              We do not intentionally collect special-category data. A school may
              choose to enter information that is sensitive, for example an
              absence note that mentions health. When that happens, the school is
              responsible for having a lawful basis and appropriate safeguards; we
              process it only to provide the service.
            </p>
            <p>
              We do not store full payment-card numbers. Credit balances and
              amounts are billing references. Any actual payment is arranged
              between the school and its own payment provider.
            </p>
          </Section>

          <Section id="where-data-comes-from" number="4" title="Where the data comes from">
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">From you</strong>, when you sign
                in, update your profile or settings, upload a file, book a lesson,
                submit an assignment, or send feedback.
              </li>
              <li>
                <strong className="font-semibold">From your school</strong>, when
                an administrator or manager creates or invites an account, enrols
                a student, assigns a teacher, or records lesson and billing
                information.
              </li>
              <li>
                <strong className="font-semibold">Automatically</strong>, when
                your browser or device connects to the service, for example IP
                address, browser type, timestamps, and security logs.
              </li>
              <li>
                <strong className="font-semibold">From integrations</strong>, when
                a school or teacher connects Google Calendar, or when a lesson is
                held through a video-conferencing provider.
              </li>
            </ul>
          </Section>

          <Section id="cookies" number="5" title="Cookies and local storage">
            <p>
              Lumina uses a small number of essential cookies and browser storage.
              We do not use advertising cookies, cross-site tracking pixels, or
              third-party analytics on the school workspace.
            </p>
            <Table
              head={["Name / storage", "Type", "Purpose", "Duration"]}
              rows={[
                [
                  "Refresh token cookie",
                  "Essential, httpOnly, SameSite=Lax, Secure in production",
                  "Keeps you signed in and lets the session refresh",
                  "Until expiry or sign-out",
                ],
                [
                  "Demo/local storage keys (for example lumina-school:v1, lumina-school:api-cache, lumina-account)",
                  "Browser local storage",
                  "Remember the workspace state in demo mode, or cache data when the app is in API mode",
                  "Until cleared in the browser",
                ],
                [
                  "Notification state",
                  "Stored server-side per user, or in local storage in demo mode",
                  "Remember which notifications you have read or muted",
                  "Until changed or the account is deleted",
                ],
              ]}
            />
            <p>
              When you open a video-conferencing link (for example ClassIn, Zoom,
              or Google Meet), you leave Lumina and that provider&apos;s own cookie
              and privacy rules apply.
            </p>
          </Section>

          <Section id="children" number="6" title="Children, students, and guardian data">
            <p>
              Lumina is a school tool and accounts are created by invitation.
              Students may be minors. We handle student data as a processor on the
              school&apos;s instructions.
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">Schools decide.</strong> The
                school is responsible for obtaining any parental or guardian
                consent required by law, for deciding what student data to
                collect, and for providing an appropriate notice to students and
                families.
              </li>
              <li>
                <strong className="font-semibold">No advertising.</strong> We do
                not use student data for advertising, we do not build advertising
                profiles, and we do not show ads in the student workspace.
              </li>
              <li>
                <strong className="font-semibold">Guardian contact data.</strong>{" "}
                If a school stores guardian names, emails, or phone numbers, it
                does so to communicate with the family. We use that information
                only to provide the service.
              </li>
              <li>
                <strong className="font-semibold">Parents and guardians.</strong>{" "}
                You can usually exercise rights through the school that holds the
                account. If you contact us directly, we will refer the request to
                the school and assist it as needed.
              </li>
              <li>
                <strong className="font-semibold">
                  No self-service sign-up for children.
                </strong>{" "}
                Public self-registration is disabled; a school administrator or
                manager must invite each account.
              </li>
            </ul>
            <p>
              Where a school in the United States relies on the school-consent
              mechanism for children&apos;s data, the school is responsible for
              giving any required notices and obtaining any required consents.
            </p>
          </Section>

          <Section id="legal-bases" number="7" title="Why we process data and our legal bases">
            <h3 className="pt-2 text-base font-semibold text-slate-900">
              For school data
            </h3>
            <p>
              The school determines the legal basis. Depending on the school&apos;s
              circumstances, it may rely on:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">performance of a contract</strong>{" "}
                with the student, family, or staff member;
              </li>
              <li>
                <strong className="font-semibold">legitimate interests</strong> in
                running and improving education;
              </li>
              <li>
                <strong className="font-semibold">legal obligation</strong>, for
                example education, tax, or record-keeping duties; or
              </li>
              <li>
                <strong className="font-semibold">consent</strong>, where the
                school chooses to rely on it, for example for optional
                communications or certain children&apos;s data.
              </li>
            </ul>
            <h3 className="pt-2 text-base font-semibold text-slate-900">
              For our own data
            </h3>
            <p>When Lumina acts as controller, we rely on:</p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">performance of a contract</strong>
                , to provide the service to a school or to respond to a request
                you make;
              </li>
              <li>
                <strong className="font-semibold">legitimate interests</strong>, to
                secure the service, prevent abuse, diagnose problems, improve
                features, and communicate with school administrators;
              </li>
              <li>
                <strong className="font-semibold">legal obligation</strong>, for
                example accounting, tax, and lawful requests; and
              </li>
              <li>
                <strong className="font-semibold">consent</strong>, where we ask
                for it, for example for optional marketing email.
              </li>
            </ul>
            <p>
              We do not use automated decision-making that produces legal or
              similarly significant effects about you. Teacher performance scores
              and similar summaries are decision-support information for the
              school; a person makes the resulting decisions.
            </p>
          </Section>

          <Section id="sharing" number="8" title="Who we share data with">
            <p>
              We do not sell personal data. We do not share student data with
              advertisers. We share data only:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">with the school</strong> that
                owns the workspace, and with the people the school authorises;
              </li>
              <li>
                <strong className="font-semibold">with service providers</strong>{" "}
                that help us run Lumina, under contracts that limit them to
                processing on our instructions (see Annex A);
              </li>
              <li>
                <strong className="font-semibold">with integration providers</strong>{" "}
                a school enables, such as Google Calendar or a video-conferencing
                provider;
              </li>
              <li>
                <strong className="font-semibold">when required by law</strong>, or
                to protect rights, safety, and security;
              </li>
              <li>
                <strong className="font-semibold">in a business transfer</strong>,
                such as a merger or acquisition, subject to applicable law and
                continued protection; and
              </li>
              <li>
                <strong className="font-semibold">with your consent</strong> or at
                your direction.
              </li>
            </ul>
            <p>
              Within a school workspace, access is role-based. An administrator
              sees the whole school; a manager sees only their own team; a teacher
              sees their own students and lessons; a student sees their own
              records. A school can change these assignments.
            </p>
          </Section>

          <Section id="transfers" number="9" title="International transfers">
            <p>
              Lumina and its service providers may process data in countries other
              than the country where the school is located, including the United
              States. Where law requires, we use appropriate safeguards such as
              the European Commission&apos;s Standard Contractual Clauses, the UK
              International Data Transfer Addendum, and supplementary technical
              and organisational measures. Contact us for more information about
              the safeguards used for a specific transfer.
            </p>
          </Section>

          <Section id="security" number="10" title="How we protect data">
            <p>
              We use technical and organisational measures designed to protect
              personal data, including:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>encryption in transit with TLS, which is required in production;</li>
              <li>
                password hashing with scrypt; passwords are never stored in
                readable form;
              </li>
              <li>
                encryption of stored Google OAuth refresh tokens with AES-256-GCM;
              </li>
              <li>
                role-based access control and manager scoping, so staff see only
                the people they are responsible for;
              </li>
              <li>
                authenticated routes for private files, with signed or authorised
                download links where object storage is used;
              </li>
              <li>
                rate limiting on authentication and general API traffic, secure
                HTTP headers, and short-lived access tokens with revocable refresh
                tokens;
              </li>
              <li>logging and monitoring for security and reliability; and</li>
              <li>
                backups and recovery procedures appropriate to the hosting
                environment.
              </li>
            </ul>
            <p>
              No system is perfectly secure. If a security incident affects
              personal data, we will notify the affected school without undue
              delay and help it meet its own breach-notification duties.
            </p>
          </Section>

          <Section id="retention" number="11" title="How long we keep data">
            <p>
              We keep personal data only as long as needed for the purposes
              described in this policy, or as the school instructs.
            </p>
            <Table
              head={["Data", "Typical retention"]}
              rows={[
                [
                  "Active account and profile",
                  "While the account is active, then archived or deleted according to the school's instructions",
                ],
                ["Invitation and password-setup links", "72 hours, or until used"],
                [
                  "Refresh tokens",
                  "Until expiry, revocation, sign-out, or a security event; expired and revoked tokens are pruned",
                ],
                [
                  "Lesson, attendance, assignment, and credit records",
                  "For the period the school sets, which may be several years for education and accounting records",
                ],
                [
                  "Uploaded files and materials",
                  "Until deleted by the school or the account is closed, subject to backup rotation",
                ],
                [
                  "Support and bug reports",
                  "For as long as needed to resolve the issue and maintain a record, then deleted or anonymised",
                ],
                ["Security and technical logs", "[RETENTION PERIODS]"],
                ["Backups", "[RETENTION PERIODS]"],
              ]}
            />
            <p>
              When a school ends its agreement, we return or delete its data within
              the period set out in the agreement, unless law requires us to keep
              it. Aggregated or de-identified information that can no longer
              identify a person may be kept.
            </p>
          </Section>

          <Section id="rights" number="12" title="Your rights">
            <p>
              Depending on where you live, you may have some or all of the
              following rights:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">Access</strong> — ask whether we
                process your data and get a copy.
              </li>
              <li>
                <strong className="font-semibold">Rectification</strong> — correct
                inaccurate or incomplete data.
              </li>
              <li>
                <strong className="font-semibold">Erasure</strong> — ask us to
                delete data, subject to legal and contractual limits.
              </li>
              <li>
                <strong className="font-semibold">Restriction</strong> — ask us to
                limit how data is used.
              </li>
              <li>
                <strong className="font-semibold">Portability</strong> — receive
                certain data in a structured, machine-readable form.
              </li>
              <li>
                <strong className="font-semibold">Objection</strong> — object to
                processing based on legitimate interests.
              </li>
              <li>
                <strong className="font-semibold">Withdraw consent</strong> —
                withdraw consent at any time, without affecting prior lawful
                processing.
              </li>
              <li>
                <strong className="font-semibold">Complain</strong> — complain to a
                data-protection authority.
              </li>
            </ul>
            <p>
              <strong className="font-semibold">
                Students, parents, guardians, and school staff:
              </strong>{" "}
              the school is the controller for your workspace data. Please send
              requests to the school first. We will help the school fulfil them. If
              you contact us directly, we will forward the request to the school
              and explain what we can do.
            </p>
            <p>
              <strong className="font-semibold">
                School administrators and website visitors:
              </strong>{" "}
              contact us using the details in section 18. We may need to verify
              your identity before acting on a request. We will respond within the
              time required by applicable law.
            </p>
            <p>
              If you are in the EU or UK, you also have the right to lodge a
              complaint with your local supervisory authority. In the UK, this is
              the Information Commissioner&apos;s Office (ICO).
            </p>

            <h3 className="pt-2 text-base font-semibold text-slate-900">
              California and other US state privacy rights
            </h3>
            <p>
              If you are a California resident, you may have the right to know
              what personal information we collect, use, and disclose; to delete
              or correct it; to opt out of the sale or sharing of personal
              information; to limit the use of sensitive personal information; and
              not to be discriminated against for exercising these rights. We do
              not sell personal information as that term is defined by applicable
              law, and we do not share it for cross-context behavioural
              advertising. Other US states provide similar rights. To exercise a
              right, contact us or, for workspace data, contact your school. An
              authorised agent may submit a request on your behalf with proof of
              authority.
            </p>
          </Section>

          <Section id="choices" number="13" title="Your choices">
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">Notifications.</strong> You can
                change email and in-app notification preferences in Settings. Some
                service messages, such as invitations, password resets, and
                security notices, are necessary and cannot be turned off.
              </li>
              <li>
                <strong className="font-semibold">Marketing.</strong> If we send
                marketing email to a school contact, you can opt out using the
                unsubscribe link or by contacting us.
              </li>
              <li>
                <strong className="font-semibold">Cookies.</strong> The workspace
                uses essential cookies only. You can block cookies in your
                browser, but sign-in may stop working.
              </li>
              <li>
                <strong className="font-semibold">Profile data.</strong> You can
                update much of your own profile in the app. For changes you cannot
                make, contact your school administrator.
              </li>
            </ul>
          </Section>

          <Section id="third-parties" number="14" title="Third-party services and links">
            <p>
              Lumina lets a school store meeting links and, where enabled, connect
              Google Calendar to create events and video-meeting links for
              lessons. When you use those features, the relevant provider
              processes data under its own privacy policy:
            </p>
            <ul className="list-disc space-y-1.5 pl-6">
              <li>
                <strong className="font-semibold">
                  Google Calendar / Google Meet
                </strong>{" "}
                — Google&apos;s privacy policy applies to your Google account and
                calendar events.
              </li>
              <li>
                <strong className="font-semibold">
                  ClassIn, Zoom, or other meeting providers
                </strong>{" "}
                — the provider&apos;s terms apply when you join a class.
              </li>
              <li>
                <strong className="font-semibold">
                  Object storage and email providers
                </strong>{" "}
                — used to store files and deliver invitations and notifications.
              </li>
            </ul>
            <p>
              Lumina is not responsible for the privacy practices of third-party
              sites or services that it does not control.
            </p>
          </Section>

          <Section id="automated-decisions" number="15" title="Automated decisions and profiling">
            <p>
              We do not make automated decisions that produce legal or similarly
              significant effects about you. We may calculate summaries, such as
              attendance, credit balances, or teacher performance indicators, to
              help a school run its lessons. These summaries support human
              decisions and do not by themselves determine access, discipline, or
              grades.
            </p>
          </Section>

          <Section id="dnt" number="16" title="Do Not Track and Global Privacy Control">
            <p>
              Browsers can send a &quot;Do Not Track&quot; signal. Because the
              workspace does not track you across other websites, it does not
              change its behaviour in response to that signal. Where required by
              law, we honour a valid Global Privacy Control signal for our own
              website.
            </p>
          </Section>

          <Section id="changes" number="17" title="Changes to this policy">
            <p>
              We may update this policy to reflect changes in the service, the law,
              or our practices. We will post the new version on this page and
              change the &quot;Last updated&quot; date. If a change materially
              affects how personal data is used, we will provide additional notice,
              for example by email to school administrators or in the app, before
              the change takes effect. For school data, the school remains
              responsible for informing its own students and staff where required.
            </p>
          </Section>

          <Section id="contact" number="18" title="How to contact us">
            <p>
              For questions about this policy, or to exercise a right that relates
              to Lumina&apos;s own data:
            </p>
            <ul className="list-none space-y-1.5 rounded-lg border border-slate-200 bg-white p-5">
              <li>
                <strong className="font-semibold">Controller:</strong> [LEGAL
                ENTITY]
              </li>
              <li>
                <strong className="font-semibold">Address:</strong> [REGISTERED
                ADDRESS]
              </li>
              <li>
                <strong className="font-semibold">Privacy email:</strong> [PRIVACY
                EMAIL]
              </li>
              <li>
                <strong className="font-semibold">Data Protection Officer:</strong>{" "}
                [DPO NAME / EMAIL]
              </li>
              <li>
                <strong className="font-semibold">EU representative:</strong> [EU
                REPRESENTATIVE]
              </li>
              <li>
                <strong className="font-semibold">UK representative:</strong> [UK
                REPRESENTATIVE]
              </li>
            </ul>
            <p>
              For data held in a school&apos;s workspace, please contact the school
              first. If you are not sure who to contact, write to us and we will
              help you find the right school contact.
            </p>
          </Section>

          <section id="annex-a" className="scroll-mt-24 border-t border-slate-200 pt-8">
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Annex A — Service providers and sub-processors
            </h2>
            <div className="mt-4 space-y-4 text-[15px] leading-7 text-slate-700">
              <p>
                The providers below may process personal data on our behalf. The
                list can change as the service evolves; we will update this annex
                and notify schools of material changes as required by our
                agreement.
              </p>
              <Table
                head={["Provider / category", "Purpose", "Location"]}
                rows={[
                  [
                    "[HOSTING PROVIDER]",
                    "Hosting and running the web application and API",
                    "[LOCATION]",
                  ],
                  ["[DATABASE PROVIDER]", "Managed PostgreSQL database", "[LOCATION]"],
                  [
                    "[STORAGE PROVIDER] (for example Supabase Storage)",
                    "Store avatars, lesson materials, and attachments",
                    "[LOCATION]",
                  ],
                  [
                    "[EMAIL PROVIDER] (SMTP)",
                    "Deliver invitations, password-setup links, and notifications",
                    "[LOCATION]",
                  ],
                  [
                    "Google LLC (Google Calendar API)",
                    "Create lesson events and Google Meet links when a school enables it",
                    "United States",
                  ],
                  [
                    "ClassIn, Zoom, Google Meet, or another meeting provider",
                    "Host a lesson when the school or teacher adds a meeting link",
                    "Varies",
                  ],
                  [
                    "[ERROR MONITORING / LOGGING PROVIDER]",
                    "Availability, error diagnosis, and security monitoring",
                    "[LOCATION]",
                  ],
                  [
                    "Payment provider",
                    "Not integrated. The school handles its own payments and card data",
                    "Not applicable",
                  ],
                ]}
              />
              <p>
                Lumina does not use advertising networks, data brokers, or
                third-party behavioural-analytics services in the school workspace
                by default.
              </p>
            </div>
          </section>
        </article>

        <footer className="mt-12 border-t border-slate-200 pt-6 text-sm text-slate-500">
          <p>
            This policy is published at <strong className="text-slate-700">/privacy</strong>.
            The editable source is <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">docs/privacy-policy.md</code>.
          </p>
          <p className="mt-2">
            <Link href="/" className="font-semibold text-indigo-600 no-underline hover:text-indigo-800">
              Back to Lumina ESL
            </Link>
          </p>
        </footer>
      </div>
    </main>
  );
}
