import { notFound, redirect } from "next/navigation";
import { trucks } from "../../../../frontend/src/features/student/truck-profiles";

export default async function StudentEventOrderRoute({ params }: { params: Promise<{ event_id: string }> }) {
  const { event_id } = await params;
  const truck = trucks.find(item => item.eventId === event_id);
  if (!truck) notFound();
  redirect(`/student/trucks/${truck.slug}#menu`);
}
