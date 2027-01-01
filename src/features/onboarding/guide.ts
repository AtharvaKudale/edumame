import type { Route } from "next";

import type { Role } from "@/config/roles";

type Step = { title: string; text: string; href: Route };

/** The first things a new person does. Each page must be in the menu of the role. */
export const FIRST_STEPS: Record<Role, readonly Step[]> = {
  administrator: [
    { title: "Institute settings", text: "Check the name, contacts and logo.", href: "/settings" },
    { title: "Courses and subjects", text: "Set up what you teach.", href: "/academics" },
    { title: "Users and roles", text: "Invite your staff.", href: "/users" },
    { title: "Requests to join", text: "Answer new people.", href: "/join-requests" },
  ],
  branch_manager: [
    { title: "Batches", text: "See the batches of your branch.", href: "/batches" },
    { title: "Attendance", text: "Follow the attendance of your branch.", href: "/attendance" },
    { title: "Leave", text: "Decide about student leave.", href: "/leave" },
  ],
  admission_staff: [
    { title: "Requests to join", text: "Answer new people.", href: "/join-requests" },
    { title: "Enquiries", text: "Record calls and visits.", href: "/enquiries" },
    { title: "Applications", text: "Prepare admissions.", href: "/applications" },
  ],
  receptionist: [
    { title: "Enquiries", text: "Record calls and visits.", href: "/enquiries" },
    { title: "Helpdesk", text: "Answer questions of families and staff.", href: "/helpdesk" },
    { title: "Students", text: "Look up a student.", href: "/students" },
  ],
  accountant: [
    { title: "Fee structures", text: "Check the fees of each course.", href: "/fee-structures" },
    { title: "Fees and receipts", text: "Record payments.", href: "/fees" },
    { title: "Payroll", text: "Prepare the payslips.", href: "/payroll" },
  ],
  teacher: [
    { title: "Timetable", text: "See when and whom you teach.", href: "/timetable" },
    { title: "Attendance", text: "Take attendance in your classes.", href: "/attendance" },
    { title: "Learning content", text: "Add lessons for your batches.", href: "/learning" },
    { title: "Assignments", text: "Give work and mark it.", href: "/assignments" },
  ],
  librarian: [
    { title: "Students", text: "Look up a student.", href: "/students" },
    { title: "Calendar", text: "See holidays and events.", href: "/calendar" },
  ],
  student: [
    { title: "Timetable", text: "See your classes of the week.", href: "/timetable" },
    { title: "Learning content", text: "Open your lessons and videos.", href: "/learning" },
    { title: "Assignments", text: "See what is due, and hand it in.", href: "/assignments" },
    { title: "Examinations", text: "See your next exams.", href: "/exams" },
  ],
  parent: [
    { title: "Attendance", text: "See if your child was in class.", href: "/attendance" },
    { title: "Fees and receipts", text: "See what is due and paid.", href: "/fees" },
    { title: "Results", text: "See marks and results.", href: "/results" },
    { title: "Leave", text: "Ask for leave for your child.", href: "/leave" },
  ],
};

/** The steps of all roles of a person, each page once. */
export function firstSteps(roles: readonly Role[]): Step[] {
  return [
    ...new Map(
      roles.flatMap((role) => FIRST_STEPS[role]).map((step) => [step.href, step]),
    ).values(),
  ];
}
