# Product requirements

**Product:** EduMame. **Phase:** 1, web application. **Source:** the
[product specification](EduManage_Features_Workflows_and_TechStack.pdf) of 27 December 2026 and the owner's master
brief. The specification uses the earlier name EduManage.

## Purpose

EduMame runs an education institute from the first enquiry to published results. It replaces separate tools for
admissions, academics, fees, learning and examinations with one set of connected records. It starts with one institute
and keeps institutes isolated, so that more can be added later.

## Users

| Role            | Main job                                                             |
| --------------- | -------------------------------------------------------------------- |
| Administrator   | Set up the institute, manage people and oversee every module         |
| Admission staff | Turn enquiries into enrolled students                                |
| Accountant      | Bill students, record payments and report collections                |
| Teacher         | Teach assigned batches: attendance, content, assignments and exams   |
| Student         | Follow the timetable, learn, submit work, take exams and see results |
| Parent          | Follow linked children: attendance, dues, receipts and results       |

[ROLE_PERMISSION_MATRIX.md](ROLE_PERMISSION_MATRIX.md) defines exactly what each role may do.

## Scope

The 55 features and their acceptance criteria are in [FEATURE_MATRIX.md](FEATURE_MATRIX.md).

### Workflows

1. **Admission:** enquiry, follow-up, counselling, application review, approval, student profile, enrollment, batch, fee
   assignment, portal access.
2. **Academic:** year, course, subject, batch, teacher allocation, timetable, attendance, portal visibility, reports.
3. **Fee:** structure, invoice, installments, payment, balance, receipt, notification, collection report.
4. **Learning:** module, lesson, resources, assignment, submission, evaluation, feedback, progress.
5. **Examination:** question bank, exam, schedule, publication, eligibility, attempt, submission, evaluation, result,
   report.

### Rules that span modules

- Converting an application creates every record or none, and never a second student.
- Money is exact to two decimals. Balances always equal the recorded transactions.
- The server decides exam eligibility and time. Correct answers stay hidden until a student may see them.
- Results, timetables, content and announcements are invisible to their audience until published.
- Sensitive changes keep who, when, the old value and, where asked, the reason.

### Out of scope without separate approval

Advanced AI analytics, AI proctoring, biometric checks, video DRM, live streaming and live classes, online payment
gateways, automated refunds and reconciliation, full accounting and tax, SaaS billing, commercial multi-institute
onboarding, and native mobile apps.

## Quality requirements

| Area          | Requirement                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Security      | Every tenant table has RLS with allow and deny tests                                           |
| Accessibility | WCAG 2.2 AA: keyboard use, labels, contrast and visible focus                                  |
| Responsive    | Every page works from 360 px wide, without sideways page scrolling                             |
| Performance   | List pages load at most 100 rows. Target: 95% of page loads under 2.5 s on a normal connection |
| Data          | Dashboards show real, authorized records or an empty state, never sample figures               |
| Browsers      | Current and previous versions of Chrome, Edge, Firefox and Safari                              |

The performance and browser targets are proposals. They are measured in Milestone 10.

## Points the specification leaves open

The specification says its detailed workflows are proposed and need confirmation. The ones that change the build are
Q1 to Q10 in [DECISIONS.md](DECISIONS.md), each with a default.
