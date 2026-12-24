# Tauben workspace instructions

## Project
- Build a production-oriented pigeon-loft operations app with Next.js App Router, TypeScript strict mode, PostgreSQL, Prisma, Auth.js, Zod, and Vitest.
- Keep domain rules in testable server-side domain modules, not only in React components.
- Use server-side RBAC for every protected mutation and query; frontend visibility is not authorization.
- Preserve historical records. Deactivate users, shift types, templates, and pigeons instead of deleting records needed by history.

## Domain priorities
- The primary workflows are today's and the next 14 days of shifts, staffing gaps, open tasks, carry-over tasks, active care cases, and handovers.
- Concrete task occurrences must be snapshots of templates and must survive later template changes.
- A carry-over task remains one logical task, stays overdue after three shifts, and is only resolved or consciously closed by an authorized user.
- Concurrent task completion must be protected by a database transaction and conditional status update.
- Medical information is user-entered only; do not generate treatment or dosage recommendations.

## Engineering
- Prefer small, explicit modules and existing project conventions over broad abstractions.
- Validate external input with Zod at server boundaries.
- Add focused Vitest coverage for shift generation, staffing status, task instantiation, care-task generation, carry-over rules, and authorization.
- Keep UI mobile-first, accessible, calm, and operationally scannable.
- Run `npm run lint`, `npm run test`, and `npm run build` before considering a change complete.
