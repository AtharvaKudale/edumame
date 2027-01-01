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
  HouseIcon,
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
  href: Route;
  /** One plain sentence: what the page is for. Shown on the page, in the search and in Help. */
  about: string;
};

export type NavGroup = { title: string; items: readonly NavItem[] };

const NAVIGATION: readonly NavGroup[] = [
  {
    title: "Messages and help",
    items: [
      {
        title: "Home",
        icon: HouseIcon,
        anyOf: [],
        href: "/dashboard",
        about: "What needs you today.",
      },
      {
        title: "Announcements",
        icon: MegaphoneIcon,
        anyOf: ["announcements.read"],
        href: "/announcements",
        about: "News from the institute.",
      },
      {
        title: "Notifications",
        icon: BellIcon,
        anyOf: ["notifications.read"],
        href: "/notifications",
        about: "Messages that EduMame sent to you.",
      },
      {
        title: "Helpdesk",
        icon: LifeBuoyIcon,
        anyOf: ["helpdesk.use"],
        href: "/helpdesk",
        about: "Ask the office for help and follow the answer.",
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
        href: "/join-requests",
        about: "New people who asked to join. Nobody gets access before you approve.",
      },
      {
        title: "Enquiries",
        icon: PhoneCallIcon,
        anyOf: ["enquiries.read"],
        href: "/enquiries",
        about: "People who asked about the institute. Note every call, and when to call again.",
      },
      {
        title: "Applications",
        icon: ClipboardListIcon,
        anyOf: ["applications.read"],
        href: "/applications",
        about: "Admission forms. Review them, then turn an approved one into a student.",
      },
    ],
  },
  {
    title: "Classes and students",
    items: [
      {
        title: "Courses and subjects",
        icon: LibraryIcon,
        anyOf: ["academics.manage"],
        href: "/academics",
        about: "Years, courses and subjects. Everything else builds on them.",
      },
      {
        title: "Batches",
        icon: LayersIcon,
        anyOf: ["batches.read"],
        href: "/batches",
        about: "Groups of students who learn together, with their teachers.",
      },
      {
        title: "Students",
        icon: GraduationCapIcon,
        anyOf: ["students.read"],
        href: "/students",
        about: "Every student, with contacts, batches, documents and fees.",
      },
      {
        title: "Timetable",
        icon: CalendarRangeIcon,
        anyOf: ["timetable.read"],
        href: "/timetable",
        about: "The classes of each week.",
      },
      {
        title: "Calendar",
        icon: CalendarDaysIcon,
        anyOf: ["calendar.read"],
        href: "/calendar",
        about: "Holidays, exams and events.",
      },
      {
        title: "Attendance",
        icon: ClipboardCheckIcon,
        anyOf: ["attendance.read"],
        href: "/attendance",
        about: "Who was in class.",
      },
      {
        title: "Leave",
        icon: CalendarOffIcon,
        anyOf: ["leave.read"],
        href: "/leave",
        about: "Requests for days off from class.",
      },
      {
        title: "ID cards",
        icon: IdCardIcon,
        anyOf: ["student_cards.read"],
        href: "/id-cards",
        about: "Student cards with a QR code.",
      },
      {
        title: "Certificates",
        icon: AwardIcon,
        anyOf: ["certificates.read"],
        href: "/certificates",
        about: "Certificates that the institute issued.",
      },
    ],
  },
  {
    title: "Learning and exams",
    items: [
      {
        title: "Lessons",
        icon: BookOpenIcon,
        anyOf: ["content.read"],
        href: "/learning",
        about: "Lessons, videos and files, sorted by subject.",
      },
      {
        title: "Live classes",
        icon: VideoIcon,
        anyOf: ["live_classes.read"],
        href: "/live-classes",
        about: "Classes over video, and their recordings.",
      },
      {
        title: "Doubts",
        icon: MessagesSquareIcon,
        anyOf: ["discussions.read"],
        href: "/discussions",
        about: "Questions to the teacher and the class, with the answers.",
      },
      {
        title: "Mentoring",
        icon: HeartHandshakeIcon,
        anyOf: ["mentoring.read"],
        href: "/mentoring",
        about: "The mentor of each student, and their notes.",
      },
      {
        title: "Assignments",
        icon: FileTextIcon,
        anyOf: ["assignments.read"],
        href: "/assignments",
        about: "Work to hand in, with due dates and marks.",
      },
      {
        title: "Exams",
        icon: FileQuestionIcon,
        anyOf: ["exams.read"],
        href: "/exams",
        about: "Coming, open and finished exams.",
      },
      {
        title: "Question bank",
        icon: LibraryIcon,
        anyOf: ["questions.manage"],
        href: "/question-banks",
        about: "Questions to build exams from. Students never see them here.",
      },
      {
        title: "Results",
        icon: TrophyIcon,
        anyOf: ["results.read"],
        href: "/results",
        about: "Marks of published exams.",
      },
      {
        title: "Leaderboard and badges",
        icon: MedalIcon,
        anyOf: ["leaderboards.read"],
        href: "/leaderboard",
        about: "Points and badges of each month.",
      },
      {
        title: "Study planner",
        icon: ListTodoIcon,
        anyOf: ["planner.read"],
        href: "/planner",
        about: "A plan for studying each week.",
      },
      {
        title: "Current affairs",
        icon: NewspaperIcon,
        anyOf: ["current_affairs.read"],
        href: "/current-affairs",
        about: "Short news for exam preparation.",
      },
    ],
  },
  {
    title: "Money",
    items: [
      {
        title: "Fee structures",
        icon: WalletIcon,
        anyOf: ["fee_structures.read"],
        href: "/fee-structures",
        about: "What a course costs, and when each part is due. Invoices are made from it.",
      },
      {
        title: "Fees and receipts",
        icon: ReceiptIcon,
        anyOf: ["invoices.read"],
        href: "/fees",
        about: "Invoices, payments, receipts and what is still due.",
      },
      {
        title: "Bank and cash check",
        icon: LandmarkIcon,
        anyOf: ["payments.reconcile"],
        href: "/reconciliation",
        about: "Check that payments reached the bank, and that the cash box is right.",
      },
      {
        title: "Payroll",
        icon: BanknoteIcon,
        anyOf: ["payroll.manage"],
        href: "/payroll",
        about: "Prepare, approve and record the pay of staff.",
      },
      {
        title: "My payslips",
        icon: ReceiptTextIcon,
        anyOf: ["payslips.read"],
        href: "/payslips",
        about: "Your approved payslips.",
      },
    ],
  },
  {
    title: "Office",
    items: [
      {
        title: "Reports",
        icon: ChartColumnIcon,
        anyOf: ["reports.admissions", "reports.attendance", "reports.finance", "reports.academics"],
        href: "/reports",
        about: "Charts and tables to print or download.",
      },
      {
        title: "Staff",
        icon: UsersIcon,
        anyOf: ["staff.read"],
        href: "/staff",
        about: "Everyone who works here.",
      },
      {
        title: "Staff attendance",
        icon: UserCheckIcon,
        anyOf: ["staff_attendance.manage"],
        href: "/staff-attendance",
        about: "Who of the staff was at work.",
      },
      {
        title: "Staff leave",
        icon: PlaneIcon,
        anyOf: ["staff_leave.request"],
        href: "/staff-leave",
        about: "Ask for your own days off, and see your attendance.",
      },
      {
        title: "Recruitment",
        icon: BriefcaseIcon,
        anyOf: ["recruitment.manage"],
        href: "/recruitment",
        about: "Job openings and the people who applied.",
      },
      {
        title: "Users and roles",
        icon: UserCogIcon,
        anyOf: ["users.read"],
        href: "/users",
        about: "Who can sign in, and what each person may do.",
      },
      {
        title: "Branches and departments",
        icon: NetworkIcon,
        anyOf: ["institute.manage"],
        href: "/branches",
        about: "Places and departments of the institute.",
      },
      {
        title: "Institute settings",
        icon: Building2Icon,
        anyOf: ["institute.manage"],
        href: "/settings",
        about: "Name, logo, contacts and rules of the institute.",
      },
      {
        title: "Audit log",
        icon: ScrollTextIcon,
        anyOf: ["audit.read"],
        href: "/audit-log",
        about: "Who changed what, newest first.",
      },
    ],
  },
];

/** The pages that a role uses on most days, the most used first. */
const DAILY: Record<Role, readonly Route[]> = {
  administrator: [
    "/students",
    "/enquiries",
    "/attendance",
    "/fees",
    "/exams",
    "/reports",
    "/users",
  ],
  branch_manager: ["/batches", "/students", "/attendance", "/leave", "/fees"],
  admission_staff: ["/enquiries", "/applications", "/join-requests", "/students"],
  receptionist: ["/enquiries", "/helpdesk", "/students", "/calendar"],
  accountant: ["/fees", "/fee-structures", "/reconciliation", "/payroll", "/reports"],
  teacher: ["/attendance", "/timetable", "/learning", "/assignments", "/exams", "/live-classes"],
  librarian: ["/students", "/calendar", "/announcements"],
  student: ["/timetable", "/learning", "/assignments", "/exams", "/live-classes", "/results"],
  parent: ["/attendance", "/fees", "/results", "/assignments", "/leave"],
};

/** Words that fit a family better than the words of the office. */
const FAMILY_TITLES: Partial<Record<Role, Record<string, string>>> = {
  student: { "/students": "My record", "/batches": "My batch" },
  parent: { "/students": "My children", "/batches": "Batches of my children" },
};

/** Every page that the roles may open, in groups. */
export function getNavigation(roles: readonly Role[]): NavGroup[] {
  const own = roles.length === 1 ? FAMILY_TITLES[roles[0]!] : undefined;
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items
      .filter(
        ({ anyOf }) => anyOf.length === 0 || anyOf.some((permission) => can(roles, permission)),
      )
      .map((item) => (own?.[item.href] ? { ...item, title: own[item.href]! } : item)),
  })).filter((group) => group.items.length > 0);
}

/** The short menu of daily pages, and the other pages in their groups. */
export function getMenu(roles: readonly Role[]): { daily: NavItem[]; more: NavGroup[] } {
  const groups = getNavigation(roles);
  const items = groups.flatMap((group) => group.items);
  const hrefs = new Set<string>(["/dashboard", ...roles.flatMap((role) => DAILY[role])]);
  return {
    daily: [...hrefs].flatMap((href) => items.filter((item) => item.href === href)),
    more: groups
      .map((group) => ({ ...group, items: group.items.filter(({ href }) => !hrefs.has(href)) }))
      .filter((group) => group.items.length > 0),
  };
}

export const isInside = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/** Pages that need the whole attention. They show no menu. */
export const isFocusPage = (pathname: string) => pathname.startsWith("/exams/attempt/");

/** The name of a page for these roles, as in their menu. */
export const pageTitle = (roles: readonly Role[], href: string) =>
  getNavigation(roles)
    .flatMap((group) => group.items)
    .find((item) => item.href === href)?.title ?? "";

export const aboutPage = (pathname: string) =>
  NAVIGATION.flatMap((group) => group.items).find((item) => item.href === pathname)?.about;
