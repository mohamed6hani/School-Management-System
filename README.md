# School Management System

A web app where a school keeps its grades, classes, timetables and syllabi in one place, and each person sees only what their role allows.

- **Students** see their grades, courses and timetable.
- **Parents** see the records of their own children, and nobody else's.
- **Teachers** enter grades for their own classes and submit syllabi.
- **Professors, the principal and the director** review syllabi.
- **The principal and the director** can also correct a grade.
- **Administrators** see the school's people, courses and structure.

**Status:** working prototype with made-up demo data. It is not ready for a real school yet. See [Not built yet](#not-built-yet).

## Built with

| Part | Choice |
|---|---|
| App | Next.js 15, React 19, TypeScript |
| Database | SQLite through Prisma 6 |
| Sign-in | better-auth, with email and password |
| Styling | Tailwind CSS 4, with light and dark themes |

## Run it

You need Node.js 22.13 or later and [pnpm](https://pnpm.io/installation).

```bash
pnpm install
cp .env.example .env
```

Open `.env` and set two values:

- `BETTER_AUTH_SECRET`: a random string. This command makes one:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `SEED_PASSWORD`: any password of at least 8 characters. Every demo account will use it.

Then create the database and start the app:

```bash
pnpm exec prisma generate
pnpm db:push
pnpm db:seed
pnpm dev
```

Open http://localhost:3400 and sign in with a demo account and your `SEED_PASSWORD`.

### Demo accounts

The demo school is called CORE Academy. All the people in it are fictional.

| Email | Role |
|---|---|
| `director@core.academy` | Director |
| `principal@core.academy` | Principal |
| `admin@core.academy` | Administrator |
| `prof.selim@core.academy` | Professor |
| `k.fathy@core.academy` | Teacher |
| `parent.khaled@core.academy` | Parent of two children |
| `student1@core.academy` | Student |

## Who can do what

The app keeps two things separate:

- **Rank** decides who is senior to whom.
- **Permissions** decide what a role can actually do.

Being senior never gives someone a permission by itself. An administrator outranks a teacher but still cannot change a grade.

| Role | Rank | Example |
|---|---|---|
| Director | 100 | Sees the whole school, and can correct a grade |
| Principal | 80 | Reviews syllabi, and can correct a grade |
| Administrator | 60 | Sees people and courses, but cannot touch grades |
| Professor | 45 | Reviews syllabi, and sees all grades |
| Teacher | 30 | Grades their own classes only |
| Parent | 15 | Reads their own children's records only |
| Student | 10 | Reads their own record only |

The rules live in `src/lib/rbac.ts`. The `/hierarchy` page in the app shows the full list of permissions for each role.

## Design choices

- **The server checks every change.** Hiding a button is not treated as security. Each action checks the user's permissions again before it saves.
- **Parents are linked to specific children.** If a parent opens another student's address, they get "not found", so the app does not reveal that the record exists.
- **Ungraded work does not count as zero.** Averages use only the work that has been graded.
- **Grade corrections and syllabus decisions are logged.** The change and its log entry are saved together, so one cannot exist without the other.
- **Nobody can sign themselves up.** The school issues the accounts, and a user cannot set their own role.
- **One school per database.** Running several schools from one database is blocked on purpose.

## Tests

```bash
pnpm test
pnpm typecheck
pnpm theme:check
```

The tests cover roles and permissions, grade averages, sign-in, keeping schools separate, database upgrades and security headers.

## Project layout

| Path | Contents |
|---|---|
| `src/lib/rbac.ts` | Roles, ranks and permissions |
| `src/lib/queries.ts` | What each role can read, including the parent rules |
| `src/lib/grades.ts` | Averages, letter grades and GPA |
| `src/app/(app)/` | Pages for signed-in users |
| `prisma/schema.prisma` | Database structure |
| `prisma/seed.ts` | Demo data |
| `scripts/` | Database setup scripts and their tests |

## Not built yet

1. Screens for adding people, courses and classes. For now these come from the demo data.
2. File storage. A syllabus upload saves the file name only, and students cannot open a syllabus yet.
3. Attendance, timetable clash detection and report card export.
4. Email, including password reset.
5. Arabic and right-to-left layout.
6. Hosting on a server database such as PostgreSQL.
