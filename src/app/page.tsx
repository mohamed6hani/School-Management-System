import Link from "next/link";
import { RoleLadder } from "@/components/hierarchy";
import { getActor } from "@/lib/session";
import { ThemeToggle } from "@/components/theme-toggle";

const FEATURES = [
  {
    title: "Students see their own record",
    body: "Weighted grades per assessment, running average and GPA, the class timetable with rooms, and the syllabus status of every class they take.",
  },
  {
    title: "Teachers run their sections",
    body: "A gradebook scoped to the classes they actually teach, plus syllabus upload with versioning and a review trail.",
  },
  {
    title: "Parents see their own child",
    body: "One login for the whole household: every linked child's grades, timetable and teachers — read-only, and scoped by the link the registrar made, not by a role name.",
  },
  {
    title: "Leadership sees the institution",
    body: "Enrolment, staffing and curriculum status across departments — with grade override reserved for the principal and director, and always audited.",
  },
];

export default async function LandingPage() {
  const actor = await getActor();

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-20">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-indigo-600 text-sm font-bold text-white">
            SM
          </span>
          <span className="text-lg font-semibold tracking-tight">School Management System</span>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link href={actor ? "/dashboard" : "/login"} className="btn-primary">
            {actor ? "Go to dashboard" : "Sign in"}
          </Link>
        </div>
      </header>

      <section className="mt-16 sm:mt-24">
        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
          School management, first look
        </p>
        <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          One record for every student, one gradebook for every teacher.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          Grades, courses, classes and the syllabus workflow — with a role model
          that decides who sees what, from the director down to the student.
        </p>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.title} className="card p-5">
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{f.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-20">
        <h2 className="text-2xl font-semibold tracking-tight">The hierarchy</h2>
        <p className="mt-2 max-w-2xl text-zinc-600 dark:text-zinc-400">
          Seven tiers. Rank decides who can act on whom; a separate capability
          set decides what each tier may do at all. Seniority alone never grants
          a teaching power — which is why an administrator cannot enter a grade,
          and a parent reads a record they can never edit.
        </p>
        <div className="mt-8">
          <RoleLadder highlight={actor?.role} />
        </div>
      </section>

      <footer className="mt-20 border-t border-zinc-200 pt-8 text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        School Management System · prototype · Next.js, Prisma, better-auth
      </footer>
    </div>
  );
}
