import { Suspense } from "react";

import { DeskView } from "@/components/admin/desk";
import { Skeleton } from "@/components/admin/skeleton";
import { getDeskQueue } from "@/lib/submissions";

export const instant = false;

export const metadata = { title: "Grading desk" };

export default function AdminDeskPage() {
  return (
    <Suspense fallback={<Skeleton stats={3} blocks={2} />}>
      <Desk />
    </Suspense>
  );
}

async function Desk() {
  const queue = await getDeskQueue();
  return <DeskView submissions={queue.submissions} calls={queue.calls} />;
}
