import type { Route } from "next";

import type { Role } from "@/config/roles";

type Step = { text: string; href: Route };
export type Workflow = { title: string; steps: readonly Step[] };

/**
 * How the work of each role goes, step by step, in the order of the system. Help shows it.
 * Each page must be in the menu of the role, which a test checks.
 */
export const WORKFLOWS: Record<Role, readonly Workflow[]> = {
  administrator: [
    {
      title: "Set up the institute, once",
      steps: [
        { text: "Enter the name, logo and rules", href: "/settings" },
        { text: "Add the year, courses and subjects", href: "/academics" },
        { text: "Create batches and choose their teachers", href: "/batches" },
        { text: "Invite the staff", href: "/users" },
        { text: "Publish the timetable", href: "/timetable" },
      ],
    },
    {
      title: "Bring in a new student",
      steps: [
        { text: "Record the enquiry and the calls", href: "/enquiries" },
        {
          text: "Review and approve the application, then admit the student",
          href: "/applications",
        },
        { text: "Invite the student and the parents from the student's page", href: "/students" },
      ],
    },
    {
      title: "Keep an eye on things",
      steps: [
        { text: "See who was absent", href: "/attendance" },
        { text: "See which fees are overdue, and decide about discounts", href: "/fees" },
        { text: "Print or download a report", href: "/reports" },
      ],
    },
  ],
  branch_manager: [
    {
      title: "Your day",
      steps: [
        { text: "See who was absent in your branch", href: "/attendance" },
        { text: "Decide about requests for leave", href: "/leave" },
        { text: "See which fees are due", href: "/fees" },
      ],
    },
  ],
  admission_staff: [
    {
      title: "From the first call to the classroom",
      steps: [
        { text: "Record the enquiry", href: "/enquiries" },
        { text: "Call on the day you noted, and write down what was said", href: "/enquiries" },
        { text: "Start the application and check the details", href: "/applications" },
        { text: "After the approval, admit the student", href: "/applications" },
        { text: "Add documents and invite the family", href: "/students" },
      ],
    },
    {
      title: "Someone asks to join on the website",
      steps: [{ text: "Check the request, then approve or reject it", href: "/join-requests" }],
    },
  ],
  receptionist: [
    {
      title: "Someone calls or visits",
      steps: [
        { text: "Look up the student, or", href: "/students" },
        { text: "Record a new enquiry", href: "/enquiries" },
      ],
    },
    {
      title: "Someone needs help",
      steps: [{ text: "Answer the ticket and close it when it is solved", href: "/helpdesk" }],
    },
  ],
  accountant: [
    {
      title: "From the price to the receipt",
      steps: [
        { text: "Write down what a course costs and when it is due", href: "/fee-structures" },
        { text: "Open it and issue the invoices for a batch", href: "/fee-structures" },
        { text: "Record each payment. The receipt is ready to print", href: "/fees" },
        { text: "Compare the payments with the bank", href: "/reconciliation" },
      ],
    },
    {
      title: "Pay the staff",
      steps: [{ text: "Prepare the payslips of the month", href: "/payroll" }],
    },
  ],
  teacher: [
    {
      title: "A day of teaching",
      steps: [
        { text: "See your classes", href: "/timetable" },
        { text: "Take attendance in each class", href: "/attendance" },
        { text: "Add a lesson or a file", href: "/learning" },
        { text: "Give work, and mark what was handed in", href: "/assignments" },
      ],
    },
    {
      title: "An exam from start to end",
      steps: [
        { text: "Write the questions", href: "/question-banks" },
        { text: "Create the exam, add the questions and publish it", href: "/exams" },
        { text: "Mark the written answers and publish the results", href: "/exams" },
      ],
    },
  ],
  librarian: [
    {
      title: "Your day",
      steps: [
        { text: "Look up a student", href: "/students" },
        { text: "See holidays and events", href: "/calendar" },
      ],
    },
  ],
  student: [
    {
      title: "Your week",
      steps: [
        { text: "See your classes", href: "/timetable" },
        { text: "Open the lessons and videos", href: "/learning" },
        { text: "Hand in your work before it is due", href: "/assignments" },
        { text: "Ask when something is not clear", href: "/discussions" },
      ],
    },
    {
      title: "An exam",
      steps: [
        { text: "Open the exam when it starts, answer, and hand in", href: "/exams" },
        { text: "See your marks when they are published", href: "/results" },
      ],
    },
  ],
  parent: [
    {
      title: "Follow your child",
      steps: [
        { text: "See if your child was in class", href: "/attendance" },
        { text: "See the work that is due", href: "/assignments" },
        { text: "See the marks", href: "/results" },
      ],
    },
    {
      title: "Deal with the office",
      steps: [
        { text: "See what is due, and open receipts", href: "/fees" },
        { text: "Ask for a day off for your child", href: "/leave" },
        { text: "Ask the office a question", href: "/helpdesk" },
      ],
    },
  ],
};
