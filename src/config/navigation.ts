import {
  AwardIcon,
  BanknoteIcon,
  BellIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarDaysIcon,
  CalendarOffIcon,
  CalendarRangeIcon,
  ChartColumnIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  FileQuestionIcon,
  FileTextIcon,
  GraduationCapIcon,
  HeartHandshakeIcon,
  IdCardIcon,
  LandmarkIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  LifeBuoyIcon,
  ListTodoIcon,
  MedalIcon,
  MegaphoneIcon,
  MessagesSquareIcon,
  NetworkIcon,
  NewspaperIcon,
  PhoneCallIcon,
  PlaneIcon,
  ReceiptIcon,
  ReceiptTextIcon,
  ScrollTextIcon,
  TrophyIcon,
  UserCheckIcon,
  UserCogIcon,
  UserPlusIcon,
  UsersIcon,
  VideoIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";

import type { Role } from "@/config/roles";
import { can, type Permission } from "@/lib/permissions";

export type NavItem = {
  title: string;
  icon: LucideIcon;
  /** The item shows when the user holds any one of these. Empty means everyone. */
  anyOf: readonly Permission[];
  /** Milestone that delivers the page. */
  milestone: number;
  /** Set when the page exists. Until then the item shows as planned. */
  href?: Route;
};

export type NavGroup = { title: string; items: readonly NavItem[] };

const NAVIGATION: readonly NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        title: "Dashboard",
        icon: LayoutDashboardIcon,
        anyOf: [],
        milestone: 2,
        href: "/dashboard",
      },
      {
        title: "Announcements",
        icon: MegaphoneIcon,
        anyOf: ["announcements.read"],
        milestone: 9,
        href: "/announcements",
      },
      {
        title: "Notifications",
        icon: BellIcon,
        anyOf: ["notifications.read"],
        milestone: 9,
        href: "/notifications",
      },
      {
        title: "Helpdesk",
        icon: LifeBuoyIcon,
        anyOf: ["helpdesk.use"],
        milestone: 13,
        href: "/helpdesk",
      },
    ],
  },
  {
    title: "Admissions",
    items: [
      {
        title: "Requests to join",
        icon: UserPlusIcon,
        anyOf: ["join_requests.manage"],
        milestone: 14,
        href: "/join-requests",
      },
      {
        title: "Enquiries",
        icon: PhoneCallIcon,
        anyOf: ["enquiries.read"],
        milestone: 4,
        href: "/enquiries",
      },
      {
        title: "Applications",
        icon: ClipboardListIcon,
        anyOf: ["applications.read"],
        milestone: 4,
        href: "/applications",
      },
    ],
  },
  {
    title: "Academics",
    items: [
      {
        title: "Courses and subjects",
        icon: LibraryIcon,
        anyOf: ["academics.manage"],
        milestone: 3,
        href: "/academics",
      },
      {
        title: "Batches",
        icon: LayersIcon,
        anyOf: ["batches.read"],
        milestone: 3,
        href: "/batches",
      },
      {
        title: "Students",
        icon: GraduationCapIcon,
        anyOf: ["students.read"],
        milestone: 4,
        href: "/students",
      },
      {
        title: "Timetable",
        icon: CalendarRangeIcon,
        anyOf: ["timetable.read"],
        milestone: 5,
        href: "/timetable",
      },
      {
        title: "Calendar",
        icon: CalendarDaysIcon,
        anyOf: ["calendar.read"],
        milestone: 5,
        href: "/calendar",
      },
      {
        title: "Attendance",
        icon: ClipboardCheckIcon,
        anyOf: ["attendance.read"],
        milestone: 5,
        href: "/attendance",
      },
      {
        title: "Leave",
        icon: CalendarOffIcon,
        anyOf: ["leave.read"],
        milestone: 12,
        href: "/leave",
      },
      {
        title: "ID cards",
        icon: IdCardIcon,
        anyOf: ["student_cards.read"],
        milestone: 12,
        href: "/id-cards",
      },
      {
        title: "Certificates",
        icon: AwardIcon,
        anyOf: ["certificates.read"],
        milestone: 12,
        href: "/certificates",
      },
    ],
  },
  {
    title: "Learning",
    items: [
      {
        title: "Learning content",
        icon: BookOpenIcon,
        anyOf: ["content.read"],
        milestone: 7,
        href: "/learning",
      },
      {
        title: "Live classes",
        icon: VideoIcon,
        anyOf: ["live_classes.read"],
        milestone: 13,
        href: "/live-classes",
      },
      {
        title: "Doubts and discussions",
        icon: MessagesSquareIcon,
        anyOf: ["discussions.read"],
        milestone: 13,
        href: "/discussions",
      },
      {
        title: "Mentoring",
        icon: HeartHandshakeIcon,
        anyOf: ["mentoring.read"],
        milestone: 13,
        href: "/mentoring",
      },
      {
        title: "Assignments",
        icon: FileTextIcon,
        anyOf: ["assignments.read"],
        milestone: 7,
        href: "/assignments",
      },
      {
        title: "Examinations",
        icon: FileQuestionIcon,
        anyOf: ["exams.read"],
        milestone: 8,
        href: "/exams",
      },
      {
        title: "Question bank",
        icon: LibraryIcon,
        anyOf: ["questions.manage"],
        milestone: 8,
        href: "/question-banks",
      },
      {
        title: "Results",
        icon: TrophyIcon,
        anyOf: ["results.read"],
        milestone: 8,
        href: "/results",
      },
      {
        title: "Leaderboard and badges",
        icon: MedalIcon,
        anyOf: ["leaderboards.read"],
        milestone: 13,
        href: "/leaderboard",
      },
      {
        title: "Study planner",
        icon: ListTodoIcon,
        anyOf: ["planner.read"],
        milestone: 13,
        href: "/planner",
      },
      {
        title: "Current affairs",
        icon: NewspaperIcon,
        anyOf: ["current_affairs.read"],
        milestone: 13,
        href: "/current-affairs",
      },
    ],
  },
  {
    title: "Finance",
    items: [
      {
        title: "Fee structures",
        icon: WalletIcon,
        anyOf: ["fee_structures.read"],
        milestone: 6,
        href: "/fee-structures",
      },
      {
        title: "Fees and receipts",
        icon: ReceiptIcon,
        anyOf: ["invoices.read"],
        milestone: 6,
        href: "/fees",
      },
      {
        title: "Reconciliation",
        icon: LandmarkIcon,
        anyOf: ["payments.reconcile"],
        milestone: 11,
        href: "/reconciliation",
      },
      {
        title: "Payroll",
        icon: BanknoteIcon,
        anyOf: ["payroll.manage"],
        milestone: 12,
        href: "/payroll",
      },
      {
        title: "My payslips",
        icon: ReceiptTextIcon,
        anyOf: ["payslips.read"],
        milestone: 12,
        href: "/payslips",
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        title: "Reports",
        icon: ChartColumnIcon,
        anyOf: ["reports.admissions", "reports.attendance", "reports.finance", "reports.academics"],
        milestone: 10,
        href: "/reports",
      },
      { title: "Staff", icon: UsersIcon, anyOf: ["staff.read"], milestone: 2, href: "/staff" },
      {
        title: "Staff attendance",
        icon: UserCheckIcon,
        anyOf: ["staff_attendance.manage"],
        milestone: 12,
        href: "/staff-attendance",
      },
      {
        title: "Staff leave",
        icon: PlaneIcon,
        anyOf: ["staff_leave.request"],
        milestone: 12,
        href: "/staff-leave",
      },
      {
        title: "Recruitment",
        icon: BriefcaseIcon,
        anyOf: ["recruitment.manage"],
        milestone: 12,
        href: "/recruitment",
      },
      {
        title: "Users and roles",
        icon: UserCogIcon,
        anyOf: ["users.read"],
        milestone: 2,
        href: "/users",
      },
      {
        title: "Branches and departments",
        icon: NetworkIcon,
        anyOf: ["institute.manage"],
        milestone: 11,
        href: "/branches",
      },
      {
        title: "Institute settings",
        icon: Building2Icon,
        anyOf: ["institute.manage"],
        milestone: 2,
        href: "/settings",
      },
      {
        title: "Audit log",
        icon: ScrollTextIcon,
        anyOf: ["audit.read"],
        milestone: 2,
        href: "/audit-log",
      },
    ],
  },
];

export function getNavigation(roles: readonly Role[]): NavGroup[] {
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter(
      ({ anyOf }) => anyOf.length === 0 || anyOf.some((permission) => can(roles, permission)),
    ),
  })).filter((group) => group.items.length > 0);
}
