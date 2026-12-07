# Municipality Project Management, Monitoring and Evaluation System

## 1. Purpose and status

This Software Requirements Specification (SRS) consolidates the requirements
provided in the project briefs and the user's latest decision. It is the working
baseline for implementation. Items marked **Assumption** are defaults used to
continue development; they are not represented as explicit user decisions.

The system manages municipal projects from proposal through planning, delivery,
monitoring, financial control, completion, handover, evaluation, and maintenance.

## 2. Confirmed decisions

- Each municipality uses an independent application installation and Supabase
  project. There is no shared municipal tenant database.
- Use the existing seven role names: Super Administrator, Municipality
  Administrator, Project Manager, Monitoring and Evaluation Officer, Finance
  Officer, Procurement Officer, and Auditor.
- Department Head, Site Inspector, Contractor, County Government, National
  Government, and public access are represented by permissions and scope within
  those roles, not by adding role names.
- Currency defaults to Kenya Shillings (KES); financial years are configurable.
- Routine project monitoring and site inspections are monthly.
- Report exports include PDF and Excel. Required reports include progress,
  financial, quarterly, annual, and delayed-project reports.
- Project review has two parallel review lanes: Department Head and Finance
  Officer. Final approval belongs to the Municipality Administrator.
- Payment requests must not be approved by their requester. Payment processing
  must not connect to banks or move money.

## 3. Scope

### In scope

- Authentication, user profiles, departments, permissions, and audit history.
- Project proposals, registration, controlled status transitions, and staged
  review and approval.
- Project planning, activities, milestones, progress, and monthly reports.
- Budgets, budget approvals, expenditure, commitments, payment records, and
  financial reports.
- Procurement plans, tenders, suppliers, contractors, contracts, and
  performance records.
- Monitoring plans, indicators, inspections, photos, risks, delays, and
  corrective actions.
- Completion verification, handover, evaluation, maintenance, and archiving.
- Role- and permission-filtered dashboards and notifications.
- A municipality-level public project dashboard with explicit publication
  controls.
- Secure document storage and PDF/Excel report exports.

### Out of scope for the first delivery

- Banking integrations or payment execution.
- Cross-municipality data aggregation into a shared national or county database.
- Citizen accounts, public project comments, and public submissions.
- Contractor tender bidding and e-procurement transactions until their legal
  and operational processes are confirmed; the system can record procurement,
  evaluations, awards, and supporting documents.

## 4. Deployment and data boundaries

Each municipality installation owns its users, projects, finances, contractors,
documents, and reports. Application access is authenticated through Supabase
Auth and enforced by PostgreSQL RLS. Private files stay in private Storage.

**Assumption:** County and National Government users who are granted access see
only the municipality installation to which they are assigned. A consolidated
cross-municipality dashboard requires a separate data-sharing service and is
not part of the single-installation release. The public dashboard is served by
each municipality installation and only shows records explicitly published by
an authorised user.

## 5. Users and permission model

The seven roles remain stable. Fine-grained permission grants may be assigned
to an existing user and scoped to a department, project, or public-data view.
RLS and server-side checks remain authoritative; hiding interface controls is
not security enforcement.

| Existing role | Baseline duties |
| --- | --- |
| Super Administrator | Installation configuration, account administration, permissions, backups, and system audit |
| Municipality Administrator | Municipality-wide oversight, final project decisions, budget approvals, and management reports |
| Project Manager | Assigned project proposals, plans, progress submissions, risks, and completion requests |
| Monitoring and Evaluation Officer | Monitoring plans, indicators, inspections, findings, and evaluation reports |
| Finance Officer | Budget preparation, financial review, commitments, expenditure, payment records, and financial reports |
| Procurement Officer | Procurement plans, tenders, contractors, suppliers, contracts, and performance records |
| Auditor | Read-only access to authorised records, approvals, and audit reports |

| Permission bundle (not a new role) | Scope and guardrails |
| --- | --- |
| Department Head review | Assigned department projects only; review, return, or reject with written comments |
| Site Inspector | Assigned inspection work and reports; no project approval or finance authority by default |
| Contractor update | Only contracts/projects explicitly linked to that contractor; progress and evidence submission only |
| County/National reporting | Read-only and installation-scoped; no edits or cross-installation aggregation |
| Public project access | Read-only published project fields only; no authentication required for the public page |

**Assumption:** Special permission grants are least-privilege and can be scoped
to a department or project. A user may retain an existing role and receive one
or more such grants without creating a new role name.

## 6. Functional requirements

### FR-01 Identity and access

- Users sign in, sign out, and reset passwords through Supabase Auth.
- Administrators manage profiles, departments, role assignments, and scoped
  permission grants.
- Inactive users cannot use protected application routes or mutate records.
- Every protected database table has RLS policies matching its access model.
- Important writes record actor, timestamp, entity, and material before/after
  values where applicable.

### FR-02 Project proposals and registration

- Project Managers create drafts containing reference, name, category,
  department, location/GPS, need, objectives, outcomes, cost estimate, proposed
  dates, manager, funding source, beneficiaries, milestones, and evidence.
- Categories are configurable by an authorised administrator.
- Drafts can be edited by their authorised manager. Submission creates a
  review round and locks review-relevant fields until returned.
- Resubmission after correction creates a new review round; previous reviews
  remain immutable history.

### FR-03 Parallel project review and final approval

- Submission creates a Department Head review and a Finance review at the same
  time.
- Either reviewer may approve, return, or reject their own lane with comments.
- Final approval is available only after both lanes approve.
- Municipality Administrator may approve, return, or reject at final review.
- Returns include written comments, restore edit access to the Project Manager,
  and preserve the prior review round.
- Rejections include written reasons and remain in the historical record.
- Status cannot be advanced by a direct client update that bypasses the review
  functions.

### FR-04 Project status lifecycle

Required status vocabulary:

`Draft → Submitted → Under Department Review / Under Financial Review → Pending
Final Approval → Approved → Planned → Ongoing → Delayed / Suspended → Completed
→ Under Evaluation → Closed`

Returned for Corrections and Rejected are review outcomes with controlled
resubmission/reopening paths. The two review lanes are parallel records; the
project's single status is an aggregate display state, while lane-specific state
is held in review records.

**Assumption:** When both lanes are pending, the display status is `Submitted`;
when only one lane remains, the status names that lane. This avoids implying a
sequential review order while retaining the requested status terms.

### FR-05 Planning, delivery, and progress

- Approved projects can be planned with activities, work breakdown codes,
  milestones, schedules, resources, and assigned officers.
- Managers submit monthly progress, planned/actual completion, work completed,
  challenges, next steps, and evidence.
- Each progress submission retains the original, reviewer comments, review
  decision, approval time, and responsible officers.
- Department Head reviews departmental submissions; Municipality Administrator
  approves submitted progress updates.
- Overdue milestones and schedule variance are visible to authorised users.

### FR-06 Monitoring and evaluation

- M&E staff maintain monitoring plans, KPIs, baselines, targets, actual results,
  inspection schedules, checklists, findings, photos, GPS, risks, and
  recommendations.
- Site Inspectors submit assigned inspection reports; Department Head reviews
  and Municipality Administrator gives final inspection approval.
- Evaluation records include outcomes, impact, quality, lessons learned, and
  beneficiary feedback where collected.

### FR-07 Finance

- Finance staff prepare project budgets and allocate by financial year and
  funding source; a project may have multiple funding sources.
- Municipality Administrator approves or rejects budget submissions.
- Record expenditure, commitments, invoices, receipts, vouchers, payment
  requests, and historical decisions.
- Available budget is calculated as approved allocation less recorded
  expenditure and outstanding commitments.
- Reject a payment request that exceeds available approved funds.
- The requester cannot be the final approver.

**Unresolved workflow handled conservatively:** Detailed payment approval
levels are not specified. Until configured, the system records payment requests
and requires an authorised Finance Officer and a different Municipality
Administrator approver; it does not mark a payment as paid automatically.

### FR-08 Procurement and contractors

- Maintain supplier and contractor profiles, eligibility evidence, procurement
  plans, tender records, evaluations, award, contracts, amendments, disputes,
  performance, and termination history.
- Contractor permissions are limited to linked projects/contracts and allow
  submission of progress information and evidence only.
- Procurement decisions remain auditable and do not execute external tenders or
  payments.

### FR-09 Risk, delay, and corrective action

- Record risk type, likelihood, impact, severity, owner, mitigation, and status.
- Record delays, causes, schedule/cost impact, revised date, recovery actions,
  owner, resolution, and closure.
- Surface overdue work and critical risks to assigned officers and management.

### FR-10 Completion, handover, and maintenance

- Managers request completion; completion requires milestone verification,
  final inspection, specification/quality check, expenditure reconciliation,
  outstanding payment/defect review, and authorised approval.
- Approved projects may be handed over to a responsible department with asset,
  certificate, operating, and maintenance information.
- Closed projects retain records and may have post-completion evaluation and
  maintenance schedules.

### FR-11 Dashboards and reporting

- Dashboards vary by existing role and scoped permissions.
- Project and financial metrics derive from database queries/views, not hardcoded
  sample values.
- Reports filter by project, department, category, year, status, and period.
- Export reports as PDF and Excel with municipality identity, title, period,
  summaries, tables, and sign-off fields as appropriate.
- Public pages include only explicitly published records and a limited field
  set; confidential finance, personal data, internal comments, and attachments
  remain private by default.

## 7. Non-functional requirements

- Responsive and accessible layouts for desktop, tablet, and mobile.
- Validate input at the client and database boundary.
- Protect sessions with the recommended Supabase SSR pattern.
- No service-role key in browser code or `NEXT_PUBLIC_*` variables.
- Private storage with signed/authorised access; upload type and size limits.
- Use UUID identifiers, foreign keys, indexes, checks, and append-only histories
  for approvals and status changes.
- Provide useful empty, loading, and failure states; avoid silent failed writes.
- Keep report calculations traceable to source records.
- Backups and recovery use Supabase project operations and documented restore
  procedures; the application does not claim to perform database backups.

## 8. Acceptance criteria

1. A Project Manager can save a draft, submit it, and see two concurrent review
   lanes.
2. A Department Head permission grant cannot review another department's
   projects.
3. A Finance Officer can review the funding/budget lane without approving the
   departmental lane.
4. Final approval is impossible until both lane reviews are approved.
5. Rejection/return requires comments and never deletes the previous round.
6. Direct status changes that bypass workflow permissions fail in PostgreSQL.
7. A Contractor permission grant cannot read or edit unrelated projects,
   financial records, or another contractor's submissions.
8. Payment requests cannot exceed available budget or be finally approved by
   their requester.
9. Public access sees only explicitly published project information.
10. Role/RLS tests cover allowed and denied access for every permission bundle.
11. Reports reconcile with database totals and export to PDF and Excel.

## 9. Delivery phases

1. Requirements/design baseline, permission grants, parallel project review,
   status governance, notifications, and project review UI.
2. Department/category administration, user/permission administration,
   proposals, and project detail/history.
3. Planning, progress submissions, milestones, and manager/department review.
4. Budget, commitments, expenditure, payment-request controls, procurement,
   contractor scoped access, and financial reports.
5. Monitoring plans, inspections, M&E, risks, delays, and corrective actions.
6. Completion, handover, evaluation, maintenance, PDF/Excel reports, and
   municipality-level public dashboard.
7. Role/permission, RLS, workflow, calculation, file, responsive, and
   user-acceptance verification; deployment and backup guidance.

## 10. Explicit assumptions and deferred decisions

- County/National Government access is read-only and limited to one municipal
  installation. Cross-municipality aggregation needs a future integration.
- Public dashboard records are opt-in, with sensitive fields private by
  default.
- Department Head and Site Inspector are scoped permission bundles, not new
  role names.
- Contractor access is a scoped permission bundle and requires explicit
  contractor-to-user/project linkage.
- Payment request approval uses Finance preparation and a separate Municipality
  Administrator final approver until a more specific policy is supplied.
- Procurement operates as a record-management module; external e-tendering is
  deferred.
- Defaults above keep delivery moving and must remain configurable where the
  schema supports it.
