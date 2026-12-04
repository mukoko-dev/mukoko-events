import { notFound, redirect } from "next/navigation";
import { getEventByIdOrSlug } from "@/lib/mongo/events";
import { canManageEventAction } from "@/app/actions/host-registrations";
import { parseEditFocus } from "@/lib/event-checklist";
import { EditEventForm } from "./edit-event-form";

interface EditEventPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const dynamic = "force-dynamic";

export default async function EditEventPage({
  params,
  searchParams,
}: EditEventPageProps) {
  const { id } = await params;
  // `?focus=cover|description|…` opens that editor straight away (the
  // manage page's "Make it better" checklist links here).
  const focus = parseEditFocus((await searchParams).focus);
  // Host-only page, so keep every circle id: a private circle the host
  // linked must still show as selected in the circle picker.
  const event = await getEventByIdOrSlug(id, { keepAllCircleIds: true });
  if (!event) notFound();

  // Host-gated the same way the manage page is (canManageEventAction) — a
  // signed-in non-host who lands here is sent back to the public event page
  // rather than seeing a bare 404.
  const canManage = await canManageEventAction(event.id);
  if (!canManage) redirect(`/events/${event.id}`);

  return <EditEventForm event={event} focus={focus} />;
}
