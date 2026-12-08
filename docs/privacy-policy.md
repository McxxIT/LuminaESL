<!--
  BEFORE PUBLISHING, replace every [BRACKETED] placeholder and have the result
  reviewed by a qualified lawyer for the jurisdictions you operate in.

  Required fields:
    [LEGAL ENTITY]            registered company name
    [REGISTERED ADDRESS]      registered address
    [PRIVACY EMAIL]           e.g. privacy@example.com
    [DPO NAME / EMAIL]        or delete the DPO sentence if none is required
    [EU REPRESENTATIVE]       GDPR Article 27 representative, if required
    [UK REPRESENTATIVE]       UK GDPR Article 27 representative, if required
    [DOMAIN]                  public web address
    [EFFECTIVE DATE]          date the policy takes effect
    [LAST UPDATED]            date of this revision
    [RETENTION PERIODS]       confirm log, backup, and deletion windows

  This document is published in the app at /privacy by
  frontend/app/privacy/page.tsx. Update both when the text changes.
-->

# Privacy Policy

**Lumina ESL** · [DOMAIN]

**Effective date:** [EFFECTIVE DATE]
**Last updated:** [LAST UPDATED]

Lumina ESL is a school management platform for ESL (English as a second
language) schools. It helps a school manage people, courses, lesson plans,
scheduling, 1:1 lessons, assignments, credits, materials, and communication.

This policy explains how personal data is handled when a school uses Lumina.
It is written for school administrators, teachers, students, parents and
guardians, and visitors to our website.

> **The short version.** When you use Lumina through a school, that school
> decides why and how your data is used. The school is the **data controller**
> and Lumina is its **data processor**. For our own website, sales, support, and
> security, Lumina is the controller. We do not sell personal data, we do not
> use student data for advertising, and we do not show ads to students.

---

## 1. Who this policy applies to

This policy applies to personal data processed through:

- the Lumina web application and any school-branded version of it;
- our public website and any contact, demo, or sales form on it;
- support, onboarding, and account administration; and
- the integrations a school chooses to enable, such as Google Calendar and
  video-conferencing links.

It does not apply to a school's own website, systems, or policies. Each school
is responsible for its own privacy notice to its students, families, and staff.

## 2. Our two roles

Privacy law distinguishes between a **controller** (the organisation that
decides why and how data is used) and a **processor** (an organisation that
handles data on the controller's behalf).

| Data | Who decides | Lumina's role |
| --- | --- | --- |
| Student, guardian, teacher, and school-staff records created in a school's workspace | The school | Processor |
| Lesson, scheduling, attendance, assignment, credit, and material records | The school | Processor |
| Files uploaded to a school's workspace | The school | Processor |
| Google Calendar connection made by a school or teacher | The school | Processor |
| Our website visitors, sales leads, and support contacts | Lumina | Controller |
| Our own security, billing, and service-usage logs | Lumina | Controller |

**If you are a student, parent, guardian, or teacher**, the school that invited
you is the controller. Please contact the school first for requests about your
data. We help schools respond to those requests.

**If you are a school**, we process personal data only on your documented
instructions and the terms of our agreement with you. You are responsible for
providing your own notice to your students, families, and staff, for having a
lawful basis, and for obtaining any consent or authorisation that applies.

## 3. Data we process

The exact data depends on which parts of Lumina a school uses and what the
school enters. The table below describes the categories.

| Category | Examples | Why it is used |
| --- | --- | --- |
| Account and identity | Name, email address, role (admin, manager, teacher, student), account status, avatar colour, profile picture | Create and secure the account; show who is who in the workspace |
| Authentication and security | Password hash (never the password itself), refresh-token and invitation-token hashes, token expiry and revocation times, session metadata | Sign in, keep sessions secure, send invitations, revoke access |
| Student profile | Current and target level, learning goal, timezone, preferences | Match the student to a course and teacher; show the right schedule and content |
| Guardian details | Guardian name, email, phone number, relationship to the student | School communication and emergency contact, where the school chooses to store it |
| Teacher profile | Headline, specialisations, languages, bio, hire date, weekly goal, personal meeting link, connected Google account email | Teacher directory, scheduling, and classroom links |
| Scheduling and attendance | Lesson date, start and end time, status, attendance, cancellations and reasons, slot openings, bookings, absence notes | Run the timetable; apply cancellation and refund rules |
| Lesson records | Lesson title and focus, notes, homework, feedback, scores, corrections, attached lesson plan, meeting-room code and link | Deliver the lesson; give the student and school a record of progress |
| Assignments | Title, type, description, instructions, due date, student response, teacher feedback, grade | Set, submit, and review homework |
| Ratings and feedback | Star rating, comment, author display name, whether it came from a student or parent | Show teaching quality and performance summaries |
| Credits and billing references | Credit balance, credit entries (purchase, booking, refund, adjustment), amounts, descriptions, related lesson | Track lesson credits and refunds. Lumina does not process card payments in the app |
| Uploads and materials | Files a school uploads (PDF, Word, PowerPoint, images), file name, type, size, uploader, upload time | Share curriculum materials, lesson attachments, and evidence |
| Support and bug reports | Bug title, description, expected result, attachments, status history, submitter role | Fix problems and improve the service |
| Notification preferences | Which email or in-app notifications a person wants, read and muted notification state | Respect communication choices |
| Usage and technical data | IP address, browser and device information, request timestamps, error and security logs, rate-limit counters | Keep the service available, prevent abuse, diagnose failures, meet legal duties |
| Google integration | Google account email, OAuth refresh token (encrypted at rest), connected/disconnected time, calendar event details for lessons | Create calendar events and video-meeting links when a school enables this |

We do not intentionally collect special-category data. A school may choose to
enter information that is sensitive, for example an absence note that mentions
health. When that happens, the school is responsible for having a lawful basis
and appropriate safeguards; we process it only to provide the service.

We do not store full payment-card numbers. Credit balances and amounts are
billing references. Any actual payment is arranged between the school and its
own payment provider.

## 4. Where the data comes from

- **From you**, when you sign in, update your profile or settings, upload a
  file, book a lesson, submit an assignment, or send feedback.
- **From your school**, when an administrator or manager creates or invites an
  account, enrols a student, assigns a teacher, or records lesson and billing
  information.
- **Automatically**, when your browser or device connects to the service, for
  example IP address, browser type, timestamps, and security logs.
- **From integrations**, when a school or teacher connects Google Calendar, or
  when a lesson is held through a video-conferencing provider.

## 5. Cookies and local storage

Lumina uses a small number of essential cookies and browser storage. We do not
use advertising cookies, cross-site tracking pixels, or third-party analytics
on the school workspace.

| Name / storage | Type | Purpose | Duration |
| --- | --- | --- | --- |
| Refresh token cookie | Essential, `httpOnly`, `SameSite=Lax`, `Secure` in production | Keeps you signed in and lets the session refresh | Until expiry or sign-out |
| Demo/local storage keys (for example `lumina-school:v1`, `lumina-school:api-cache`, `lumina-account`) | Browser local storage | Remember the workspace state in demo mode, or cache data when the app is in API mode | Until cleared in the browser |
| Notification state | Stored server-side per user, or in local storage in demo mode | Remember which notifications you have read or muted | Until changed or the account is deleted |

When you open a video-conferencing link (for example ClassIn, Zoom, or Google
Meet), you leave Lumina and that provider's own cookie and privacy rules apply.

## 6. Children, students, and guardian data

Lumina is a school tool and accounts are created by invitation. Students may be
minors. We handle student data as a processor on the school's instructions.

- **Schools decide.** The school is responsible for obtaining any parental or
  guardian consent required by law, for deciding what student data to collect,
  and for providing an appropriate notice to students and families.
- **No advertising.** We do not use student data for advertising, we do not
  build advertising profiles, and we do not show ads in the student workspace.
- **Guardian contact data.** If a school stores guardian names, emails, or phone
  numbers, it does so to communicate with the family. We use that information
  only to provide the service.
- **Parents and guardians.** You can usually exercise rights through the school
  that holds the account. If you contact us directly, we will refer the request
  to the school and assist it as needed.
- **No self-service sign-up for children.** Public self-registration is disabled;
  a school administrator or manager must invite each account.

Where a school in the United States relies on the school-consent mechanism for
children's data, the school is responsible for giving any required notices and
obtaining any required consents.

## 7. Why we process data and our legal bases

### For school data

The school determines the legal basis. Depending on the school's circumstances,
it may rely on:

- **performance of a contract** with the student, family, or staff member;
- **legitimate interests** in running and improving education;
- **legal obligation**, for example education, tax, or record-keeping duties; or
- **consent**, where the school chooses to rely on it, for example for optional
  communications or certain children's data.

### For our own data

When Lumina acts as controller, we rely on:

- **performance of a contract**, to provide the service to a school or to
  respond to a request you make;
- **legitimate interests**, to secure the service, prevent abuse, diagnose
  problems, improve features, and communicate with school administrators;
- **legal obligation**, for example accounting, tax, and lawful requests; and
- **consent**, where we ask for it, for example for optional marketing email.

We do not use automated decision-making that produces legal or similarly
significant effects about you. Teacher performance scores and similar summaries
are decision-support information for the school; a person makes the resulting
decisions.

## 8. Who we share data with

We do not sell personal data. We do not share student data with advertisers. We
share data only:

- **with the school** that owns the workspace, and with the people the school
  authorises;
- **with service providers** that help us run Lumina, under contracts that limit
  them to processing on our instructions (see Annex A);
- **with integration providers** a school enables, such as Google Calendar or a
  video-conferencing provider;
- **when required by law**, or to protect rights, safety, and security;
- **in a business transfer**, such as a merger or acquisition, subject to
  applicable law and continued protection; and
- **with your consent** or at your direction.

Within a school workspace, access is role-based. An administrator sees the whole
school; a manager sees only their own team; a teacher sees their own students
and lessons; a student sees their own records. A school can change these
assignments.

## 9. International transfers

Lumina and its service providers may process data in countries other than the
country where the school is located, including the United States. Where law
requires, we use appropriate safeguards such as the European Commission's
Standard Contractual Clauses, the UK International Data Transfer Addendum, and
supplementary technical and organisational measures. Contact us for more
information about the safeguards used for a specific transfer.

## 10. How we protect data

We use technical and organisational measures designed to protect personal data,
including:

- encryption in transit with TLS, which is required in production;
- password hashing with scrypt; passwords are never stored in readable form;
- encryption of stored Google OAuth refresh tokens with AES-256-GCM;
- role-based access control and manager scoping, so staff see only the people
  they are responsible for;
- authenticated routes for private files, with signed or authorised download
  links where object storage is used;
- rate limiting on authentication and general API traffic, secure HTTP headers,
  and short-lived access tokens with revocable refresh tokens;
- logging and monitoring for security and reliability; and
- backups and recovery procedures appropriate to the hosting environment.

No system is perfectly secure. If a security incident affects personal data, we
will notify the affected school without undue delay and help it meet its own
breach-notification duties.

## 11. How long we keep data

We keep personal data only as long as needed for the purposes described in this
policy, or as the school instructs.

| Data | Typical retention |
| --- | --- |
| Active account and profile | While the account is active, then archived or deleted according to the school's instructions |
| Invitation and password-setup links | 72 hours, or until used |
| Refresh tokens | Until expiry, revocation, sign-out, or a security event; expired and revoked tokens are pruned |
| Lesson, attendance, assignment, and credit records | For the period the school sets, which may be several years for education and accounting records |
| Uploaded files and materials | Until deleted by the school or the account is closed, subject to backup rotation |
| Support and bug reports | For as long as needed to resolve the issue and maintain a record, then deleted or anonymised |
| Security and technical logs | [RETENTION PERIODS] |
| Backups | [RETENTION PERIODS] |

When a school ends its agreement, we return or delete its data within the period
set out in the agreement, unless law requires us to keep it. Aggregated or
de-identified information that can no longer identify a person may be kept.

## 12. Your rights

Depending on where you live, you may have some or all of the following rights:

- **Access** — ask whether we process your data and get a copy.
- **Rectification** — correct inaccurate or incomplete data.
- **Erasure** — ask us to delete data, subject to legal and contractual limits.
- **Restriction** — ask us to limit how data is used.
- **Portability** — receive certain data in a structured, machine-readable form.
- **Objection** — object to processing based on legitimate interests.
- **Withdraw consent** — withdraw consent at any time, without affecting prior
  lawful processing.
- **Complain** — complain to a data-protection authority.

**Students, parents, guardians, and school staff:** the school is the controller
for your workspace data. Please send requests to the school first. We will help
the school fulfil them. If you contact us directly, we will forward the request
to the school and explain what we can do.

**School administrators and website visitors:** contact us using the details in
section 18. We may need to verify your identity before acting on a request. We
will respond within the time required by applicable law.

If you are in the EU or UK, you also have the right to lodge a complaint with
your local supervisory authority. In the UK, this is the Information
Commissioner's Office (ICO).

### California and other US state privacy rights

If you are a California resident, you may have the right to know what personal
information we collect, use, and disclose; to delete or correct it; to opt out
of the sale or sharing of personal information; to limit the use of sensitive
personal information; and not to be discriminated against for exercising these
rights. We do not sell personal information as that term is defined by
applicable law, and we do not share it for cross-context behavioural advertising.
Other US states provide similar rights. To exercise a right, contact us or, for
workspace data, contact your school. An authorised agent may submit a request on
your behalf with proof of authority.

## 13. Your choices

- **Notifications.** You can change email and in-app notification preferences in
  Settings. Some service messages, such as invitations, password resets, and
  security notices, are necessary and cannot be turned off.
- **Marketing.** If we send marketing email to a school contact, you can opt out
  using the unsubscribe link or by contacting us.
- **Cookies.** The workspace uses essential cookies only. You can block cookies
  in your browser, but sign-in may stop working.
- **Profile data.** You can update much of your own profile in the app. For
  changes you cannot make, contact your school administrator.

## 14. Third-party services and links

Lumina lets a school store meeting links and, where enabled, connect Google
Calendar to create events and video-meeting links for lessons. When you use
those features, the relevant provider processes data under its own privacy
policy:

- **Google Calendar / Google Meet** — Google's privacy policy applies to your
  Google account and calendar events.
- **ClassIn, Zoom, or other meeting providers** — the provider's terms apply when
  you join a class.
- **Object storage and email providers** — used to store files and deliver
  invitations and notifications.

Lumina is not responsible for the privacy practices of third-party sites or
services that it does not control.

## 15. Automated decisions and profiling

We do not make automated decisions that produce legal or similarly significant
effects about you. We may calculate summaries, such as attendance, credit
balances, or teacher performance indicators, to help a school run its lessons.
These summaries support human decisions and do not by themselves determine
access, discipline, or grades.

## 16. Do Not Track and Global Privacy Control

Browsers can send a "Do Not Track" signal. Because the workspace does not track
you across other websites, it does not change its behaviour in response to that
signal. Where required by law, we honour a valid Global Privacy Control signal
for our own website.

## 17. Changes to this policy

We may update this policy to reflect changes in the service, the law, or our
practices. We will post the new version on this page and change the "Last
updated" date. If a change materially affects how personal data is used, we will
provide additional notice, for example by email to school administrators or in
the app, before the change takes effect. For school data, the school remains
responsible for informing its own students and staff where required.

## 18. How to contact us

For questions about this policy, or to exercise a right that relates to Lumina's
own data:

- **Controller:** [LEGAL ENTITY]
- **Address:** [REGISTERED ADDRESS]
- **Privacy email:** [PRIVACY EMAIL]
- **Data Protection Officer:** [DPO NAME / EMAIL]
- **EU representative:** [EU REPRESENTATIVE]
- **UK representative:** [UK REPRESENTATIVE]

For data held in a school's workspace, please contact the school first. If you
are not sure who to contact, write to us and we will help you find the right
school contact.

---

## Annex A — Service providers and sub-processors

The providers below may process personal data on our behalf. The list can change
as the service evolves; we will update this annex and notify schools of material
changes as required by our agreement.

| Provider / category | Purpose | Location |
| --- | --- | --- |
| [HOSTING PROVIDER] | Hosting and running the web application and API | [LOCATION] |
| [DATABASE PROVIDER] | Managed PostgreSQL database | [LOCATION] |
| [STORAGE PROVIDER] (for example Supabase Storage) | Store avatars, lesson materials, and attachments | [LOCATION] |
| [EMAIL PROVIDER] (SMTP) | Deliver invitations, password-setup links, and notifications | [LOCATION] |
| Google LLC (Google Calendar API) | Create lesson events and Google Meet links when a school enables it | United States |
| ClassIn, Zoom, Google Meet, or another meeting provider | Host a lesson when the school or teacher adds a meeting link | Varies |
| [ERROR MONITORING / LOGGING PROVIDER] | Availability, error diagnosis, and security monitoring | [LOCATION] |
| Payment provider | Not integrated. The school handles its own payments and card data | Not applicable |

Lumina does not use advertising networks, data brokers, or third-party
behavioural-analytics services in the school workspace by default.
