import AppShell from "./app-shell";
import { redirect } from "next/navigation";
import { initials } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (process.env.PREVIEW_MODE === "1" || !process.env.DATABASE_URL) {
    return <AppShell />;
  }

  const [
    { getServerSession },
    { authOptions },
    { prisma },
    { getWorkspaceData },
    { ensureShiftHorizon },
  ] = await Promise.all([
    import("next-auth"),
    import("@/lib/auth"),
    import("@/lib/db"),
    import("@/lib/queries"),
    import("@/lib/shift-generation"),
  ]);
  const session = await getServerSession(authOptions);
  if (!session?.user.id) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true, active: true },
  });
  if (!user?.active) redirect("/login?disabled=1");

  await ensureShiftHorizon(user.id);
  const initialData = await getWorkspaceData(user.role === "ADMIN", user.id);
  return (
    <AppShell
      initialData={initialData}
      serverMode
      currentUser={{ ...user, initials: initials(user.name) }}
    />
  );
}
