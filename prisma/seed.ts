/**
 * Demo seed. The demo school is called CORE Academy.
 *
 * Passwords come from SEED_PASSWORD in .env — there is no baked-in default, so
 * a seeded database can never ship with a password that is public in the repo.
 * Accounts are written with better-auth's own hasher so they log in normally
 * even though self-signup is disabled in src/lib/auth.ts.
 */
import { PrismaClient } from "../src/generated/prisma/index.js";
import { hashPassword } from "better-auth/crypto";
import { DEPLOYMENT_SCHOOL_ID } from "../src/lib/deployment.js";

const prisma = new PrismaClient();

const SEED_PASSWORD = process.env.SEED_PASSWORD;
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
  console.error(
    "\n  SEED_PASSWORD is missing or shorter than 8 characters.\n" +
      "  Set it in .env before seeding, e.g. SEED_PASSWORD=\"choose-something-long\"\n",
  );
  process.exit(1);
}
const PASSWORD: string = SEED_PASSWORD;

/** Deterministic RNG so re-seeding produces the same demo numbers. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const rand = rng(20260720);
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);

async function createUser(data: {
  email: string;
  name: string;
  role: string;
  title?: string;
  bio?: string;
  departmentId?: string;
}) {
  const user = await prisma.user.create({
    data: {
      email: data.email,
      schoolId: DEPLOYMENT_SCHOOL_ID,
      name: data.name,
      role: data.role,
      title: data.title,
      bio: data.bio,
      departmentId: data.departmentId,
      emailVerified: true,
    },
  });
  await prisma.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: await hashPassword(PASSWORD),
    },
  });
  return user;
}

async function main() {
  console.log("Clearing existing data…");
  await prisma.$transaction([
    prisma.grade.deleteMany(),
    prisma.assessment.deleteMany(),
    prisma.guardian.deleteMany(),
    prisma.enrollment.deleteMany(),
    prisma.syllabus.deleteMany(),
    prisma.classSection.deleteMany(),
    prisma.course.deleteMany(),
    prisma.term.deleteMany(),
    prisma.announcement.deleteMany(),
    prisma.auditEvent.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    // Departments point to their head and users to their department, so break
    // that loop before deleting either.
    prisma.department.updateMany({ data: { headId: null } }),
    prisma.user.deleteMany(),
    prisma.department.deleteMany(),
    prisma.school.deleteMany(),
  ]);

  await prisma.school.create({
    data: {
      id: DEPLOYMENT_SCHOOL_ID,
      name: process.env.CORE_SCHOOL_NAME?.trim() || "CORE Academy",
    },
  });

  console.log("Departments…");
  const dept = {
    MATH: await prisma.department.create({
      data: { schoolId: DEPLOYMENT_SCHOOL_ID, code: "MATH", name: "Mathematics" },
    }),
    SCI: await prisma.department.create({
      data: { schoolId: DEPLOYMENT_SCHOOL_ID, code: "SCI", name: "Natural Sciences" },
    }),
    CS: await prisma.department.create({
      data: { schoolId: DEPLOYMENT_SCHOOL_ID, code: "CS", name: "Computer Science" },
    }),
    LANG: await prisma.department.create({
      data: { schoolId: DEPLOYMENT_SCHOOL_ID, code: "LANG", name: "Languages" },
    }),
    HUM: await prisma.department.create({
      data: { schoolId: DEPLOYMENT_SCHOOL_ID, code: "HUM", name: "Humanities" },
    }),
  };

  console.log("Staff…");
  const director = await createUser({
    email: "director@core.academy",
    name: "Dr. Nadia Farouk",
    role: "DIRECTOR",
    title: "Institution Director",
    bio: "Oversees the CORE Academy network across Cairo and Alexandria.",
  });
  const principal = await createUser({
    email: "principal@core.academy",
    name: "Hossam El-Din Mahmoud",
    role: "PRINCIPAL",
    title: "Principal, Cairo Campus",
    bio: "Twenty years in secondary education; final sign-off on curriculum.",
  });
  const admin = await createUser({
    email: "admin@core.academy",
    name: "Rania Adel",
    role: "ADMIN",
    title: "Registrar",
    bio: "Owns the timetable, enrolment and student records.",
  });
  const profMath = await createUser({
    email: "prof.selim@core.academy",
    name: "Dr. Amr Selim",
    role: "PROFESSOR",
    title: "Head of Mathematics",
    departmentId: dept.MATH.id,
    bio: "Sets the mathematics curriculum standard and moderates grading.",
  });
  const profSci = await createUser({
    email: "prof.mansour@core.academy",
    name: "Dr. Laila Mansour",
    role: "PROFESSOR",
    title: "Head of Natural Sciences",
    departmentId: dept.SCI.id,
    bio: "Reviews every science syllabus before it reaches students.",
  });

  const teachers = {
    karim: await createUser({
      email: "k.fathy@core.academy",
      name: "Karim Fathy",
      role: "TEACHER",
      title: "Mathematics Teacher",
      departmentId: dept.MATH.id,
    }),
    mona: await createUser({
      email: "m.sabry@core.academy",
      name: "Mona Sabry",
      role: "TEACHER",
      title: "English Teacher",
      departmentId: dept.LANG.id,
    }),
    tarek: await createUser({
      email: "t.nour@core.academy",
      name: "Tarek Nour",
      role: "TEACHER",
      title: "Physics Teacher",
      departmentId: dept.SCI.id,
    }),
    yasmin: await createUser({
      email: "y.adel@core.academy",
      name: "Yasmin Adel",
      role: "TEACHER",
      title: "Computer Science Teacher",
      departmentId: dept.CS.id,
    }),
  };

  await prisma.department.update({ where: { id: dept.MATH.id }, data: { headId: profMath.id } });
  await prisma.department.update({ where: { id: dept.SCI.id }, data: { headId: profSci.id } });

  console.log("Students…");
  const studentNames = [
    "Omar Khaled",
    "Farida Hassan",
    "Youssef Ibrahim",
    "Nour El-Sayed",
    "Malak Gamal",
    "Ziad Mostafa",
    "Habiba Tarek",
    "Adam Sherif",
    "Salma Ashraf",
    "Marwan Fouad",
    // Omar's sister — appended last so the existing student N ↔ email numbering
    // is undisturbed. She exists to make the two-children-one-parent case real.
    "Hana Khaled",
  ];
  const students = [];
  for (const [i, name] of studentNames.entries()) {
    students.push(
      await createUser({
        email: `student${i + 1}@core.academy`,
        name,
        role: "STUDENT",
        title: `Grade 11 · Section ${i % 2 === 0 ? "A" : "B"}`,
      }),
    );
  }
  const studentByName = new Map(students.map((s) => [s.name, s]));

  console.log("Parents & guardian links…");
  // Deliberately covers all four shapes the UI has to survive: two parents on
  // one child, one parent across two children, a single-child household, and a
  // non-parent legal guardian.
  const parentSpecs: Array<{
    email: string;
    name: string;
    title: string;
    relation: string;
    children: Array<{ name: string; isPrimary?: boolean }>;
  }> = [
    {
      email: "parent.khaled@core.academy",
      name: "Khaled Abdel-Rahman",
      title: "Parent · Grade 11",
      relation: "FATHER",
      children: [
        { name: "Omar Khaled", isPrimary: true },
        { name: "Hana Khaled", isPrimary: true },
      ],
    },
    {
      email: "parent.mervat@core.academy",
      name: "Mervat Sami",
      title: "Parent · Grade 11",
      relation: "MOTHER",
      children: [{ name: "Omar Khaled" }, { name: "Hana Khaled" }],
    },
    {
      email: "parent.hassan@core.academy",
      name: "Hassan Ibrahim",
      title: "Parent · Grade 11",
      relation: "FATHER",
      children: [{ name: "Farida Hassan", isPrimary: true }],
    },
    {
      email: "parent.dalia@core.academy",
      name: "Dalia Ezzat",
      title: "Legal guardian",
      relation: "GUARDIAN",
      children: [{ name: "Nour El-Sayed", isPrimary: true }],
    },
  ];

  for (const spec of parentSpecs) {
    const parent = await createUser({
      email: spec.email,
      name: spec.name,
      role: "PARENT",
      title: spec.title,
    });
    for (const child of spec.children) {
      await prisma.guardian.create({
        data: {
          schoolId: DEPLOYMENT_SCHOOL_ID,
          parentId: parent.id,
          studentId: studentByName.get(child.name)!.id,
          relation: spec.relation,
          isPrimary: child.isPrimary ?? false,
        },
      });
    }
  }

  console.log("Terms & courses…");
  const term = await prisma.term.create({
    data: {
      schoolId: DEPLOYMENT_SCHOOL_ID,
      name: "Term 3 · 2025/2026",
      startsOn: new Date("2026-05-03"),
      endsOn: new Date("2026-08-27"),
      isActive: true,
    },
  });
  await prisma.term.create({
    data: {
      schoolId: DEPLOYMENT_SCHOOL_ID,
      name: "Term 1 · 2026/2027",
      startsOn: new Date("2026-09-13"),
      endsOn: new Date("2027-01-14"),
      isActive: false,
    },
  });

  const courseSpecs = [
    { code: "MATH-201", title: "Algebra II", credits: 4, dept: dept.MATH.id,
      description: "Polynomial, rational and exponential functions with an emphasis on proof technique." },
    { code: "MATH-210", title: "Introduction to Calculus", credits: 4, dept: dept.MATH.id,
      description: "Limits, derivatives and the fundamental theorem, taught through applied modelling." },
    { code: "PHY-105", title: "Classical Mechanics", credits: 3, dept: dept.SCI.id,
      description: "Kinematics, Newtonian dynamics, energy and momentum with weekly laboratory work." },
    { code: "CS-140", title: "Programming Foundations", credits: 3, dept: dept.CS.id,
      description: "Problem decomposition, data structures and version control using Python." },
    { code: "ENG-120", title: "Academic Writing", credits: 2, dept: dept.LANG.id,
      description: "Argument construction, source evaluation and the research essay." },
    { code: "HUM-101", title: "Modern Egyptian History", credits: 2, dept: dept.HUM.id,
      description: "From the 1919 revolution to the present, read through primary sources." },
  ];

  const sectionSpecs = [
    { course: "MATH-201", code: "MATH-201-A", teacher: teachers.karim.id, room: "B-204", schedule: "Sun, Tue · 08:30–10:00" },
    { course: "MATH-210", code: "MATH-210-A", teacher: profMath.id, room: "B-210", schedule: "Mon, Wed · 10:15–11:45" },
    { course: "PHY-105", code: "PHY-105-A", teacher: teachers.tarek.id, room: "Lab 3", schedule: "Sun, Thu · 12:00–13:30" },
    { course: "CS-140", code: "CS-140-A", teacher: teachers.yasmin.id, room: "Lab 1", schedule: "Tue, Thu · 10:15–11:45" },
    { course: "ENG-120", code: "ENG-120-A", teacher: teachers.mona.id, room: "A-112", schedule: "Mon, Wed · 08:30–09:30" },
    { course: "HUM-101", code: "HUM-101-A", teacher: teachers.mona.id, room: "A-118", schedule: "Thu · 14:00–15:30" },
  ];

  const courses: Record<string, { id: string }> = {};
  for (const c of courseSpecs) {
    courses[c.code] = await prisma.course.create({
      data: {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        code: c.code,
        title: c.title,
        credits: c.credits,
        description: c.description,
        departmentId: c.dept,
        stage: "SECONDARY",
      },
    });
  }

  const sections: Array<{ id: string; code: string; teacherId: string }> = [];
  for (const s of sectionSpecs) {
    const created = await prisma.classSection.create({
      data: {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        code: s.code,
        courseId: courses[s.course].id,
        termId: term.id,
        teacherId: s.teacher,
        room: s.room,
        schedule: s.schedule,
        capacity: 28,
      },
    });
    sections.push({ id: created.id, code: created.code, teacherId: s.teacher });
  }

  console.log("Syllabi (mixed workflow states)…");
  const syllabusStates: Array<{
    code: string;
    status: string;
    reviewer?: string;
    note?: string;
  }> = [
    { code: "MATH-201-A", status: "APPROVED", reviewer: profMath.id, note: "Pacing looks right. Approved for Term 3." },
    { code: "MATH-210-A", status: "APPROVED", reviewer: principal.id, note: "Approved." },
    { code: "PHY-105-A", status: "SUBMITTED" },
    { code: "CS-140-A", status: "SUBMITTED" },
    { code: "ENG-120-A", status: "REJECTED", reviewer: principal.id, note: "Assessment weights add up to 120%. Please rebalance and resubmit." },
    { code: "HUM-101-A", status: "DRAFT" },
  ];

  for (const spec of syllabusStates) {
    const section = sections.find((s) => s.code === spec.code)!;
    const submitted = spec.status !== "DRAFT";
    const reviewed = spec.status === "APPROVED" || spec.status === "REJECTED";
    await prisma.syllabus.create({
      data: {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        sectionId: section.id,
        title: `${spec.code} — Course Outline`,
        version: reviewed ? 2 : 1,
        status: spec.status,
        content:
          "Week 1–3 foundations and diagnostic assessment.\n" +
          "Week 4–8 core unit with two graded checkpoints.\n" +
          "Week 9–12 synthesis project and revision.\n" +
          "Assessment: quizzes 20%, assignments 20%, midterm 25%, final 35%.",
        fileName: `${spec.code.toLowerCase()}-outline-v${reviewed ? 2 : 1}.pdf`,
        authorId: section.teacherId,
        reviewerId: spec.reviewer,
        reviewNote: spec.note,
        submittedAt: submitted ? new Date("2026-05-06") : null,
        reviewedAt: reviewed ? new Date("2026-05-09") : null,
      },
    });
  }

  console.log("Enrolments, assessments & grades…");
  const assessmentPlan = [
    { title: "Diagnostic Quiz", kind: "QUIZ", maxScore: 20, weight: 0.1, dueOn: "2026-05-14" },
    { title: "Unit Assignment", kind: "ASSIGNMENT", maxScore: 50, weight: 0.2, dueOn: "2026-06-04" },
    { title: "Midterm Examination", kind: "MIDTERM", maxScore: 100, weight: 0.25, dueOn: "2026-06-25" },
    { title: "Applied Project", kind: "PROJECT", maxScore: 60, weight: 0.15, dueOn: "2026-07-16" },
    { title: "Final Examination", kind: "FINAL", maxScore: 100, weight: 0.3, dueOn: "2026-08-20" },
  ];

  for (const section of sections) {
    // Each student takes 4 of the 6 sections, offset so cohorts differ.
    const roster = students.filter(
      (_, i) => (i + sections.indexOf(section)) % 6 < 4,
    );

    for (const student of roster) {
      await prisma.enrollment.create({
        data: {
          schoolId: DEPLOYMENT_SCHOOL_ID,
          studentId: student.id,
          sectionId: section.id,
          status: "ACTIVE",
        },
      });
    }

    for (const [idx, plan] of assessmentPlan.entries()) {
      const assessment = await prisma.assessment.create({
        data: {
          schoolId: DEPLOYMENT_SCHOOL_ID,
          sectionId: section.id,
          title: plan.title,
          kind: plan.kind,
          maxScore: plan.maxScore,
          weight: plan.weight,
          dueOn: new Date(plan.dueOn),
        },
      });

      // Anything due after "today" (2026-07-20) stays ungraded, which is what
      // makes the weighted-average renormalisation visible in the UI.
      const isPast = new Date(plan.dueOn) < new Date("2026-07-20");
      if (!isPast) continue;

      for (const student of roster) {
        // Give each student a stable ability band so transcripts look coherent.
        // Spread roughly 72%–98% so the demo shows a realistic spread of A–C
        // rather than a cohort that is uniformly failing.
        const ability = 0.72 + (((students.indexOf(student) * 7) + 3) % 10) / 34;
        const noise = between(-0.08, 0.08);
        const ratio = Math.max(0.35, Math.min(1, ability + noise - idx * 0.005));
        await prisma.grade.create({
          data: {
            schoolId: DEPLOYMENT_SCHOOL_ID,
            assessmentId: assessment.id,
            studentId: student.id,
            score: Math.round(plan.maxScore * ratio * 2) / 2,
            gradedById: section.teacherId,
            gradedAt: new Date(plan.dueOn),
            feedback:
              ratio > 0.85
                ? "Strong work — clear reasoning throughout."
                : ratio > 0.7
                  ? "Solid. Watch your working on the longer questions."
                  : "Please come to office hours; we should review the fundamentals.",
          },
        });
      }
    }
  }

  console.log("Announcements…");
  await prisma.announcement.createMany({
    data: [
      {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        title: "Term 3 final examination timetable published",
        body: "The full examination timetable for Term 3 is now available. Finals run 17–27 August. Check your class pages for room allocations.",
        audience: "ALL",
        authorId: admin.id,
      },
      {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        title: "Syllabus submissions close Thursday",
        body: "All Term 3 syllabi must be submitted for review before Thursday. Two sections are still outstanding.",
        audience: "STAFF",
        authorId: principal.id,
      },
      {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        title: "Parent–teacher meetings: Thursday 13 August",
        body: "Slots run 16:00–19:00 in the main hall. Each subject teacher will have twenty minutes per family; the timetable for your child's teachers is on their record page.",
        audience: "GUARDIANS",
        authorId: principal.id,
      },
      {
        schoolId: DEPLOYMENT_SCHOOL_ID,
        title: "New science laboratory opens in September",
        body: "The Alexandria campus laboratory refit completes over the summer break and will be in use from Term 1.",
        audience: "ALL",
        authorId: director.id,
      },
    ],
  });

  const counts = {
    users: await prisma.user.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
    sections: await prisma.classSection.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
    enrollments: await prisma.enrollment.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
    guardianLinks: await prisma.guardian.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
    grades: await prisma.grade.count({ where: { schoolId: DEPLOYMENT_SCHOOL_ID } }),
  };
  console.log("\nSeed complete:", counts);
  console.log("\nSign in with any of these (password = your SEED_PASSWORD):");
  console.log("  director@core.academy      Director");
  console.log("  principal@core.academy     Principal");
  console.log("  admin@core.academy         Administrator");
  console.log("  prof.selim@core.academy    Professor");
  console.log("  k.fathy@core.academy       Teacher");
  console.log("  parent.khaled@core.academy Parent (two children)");
  console.log("  parent.hassan@core.academy Parent (one child)");
  console.log("  student1@core.academy      Student (Omar Khaled)\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
