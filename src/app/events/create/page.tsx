"use client";

import dynamic from "next/dynamic";
import { AuthGuard } from "@/components/auth/auth-guard";
import { Skeleton } from "@/components/ui/skeleton";

const CreateEventForm = dynamic(() => import("./create-event-form"), {
  ssr: false,
  loading: () => (
    <div className="max-w-150 mx-auto px-4 pb-24 space-y-4">
      <Skeleton className="h-5 w-72" />
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-5 w-32 mt-2" />
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-12 rounded-xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-xl" />
    </div>
  ),
});

/**
 * Create an event. Signed-in only, and nothing else first: no separate
 * name/profile/entity step. A host without a name on their account is asked
 * for it inline on the same screen (see create-event-form.tsx).
 */
export default function CreateEventPage() {
  return (
    <AuthGuard>
      <CreateEventForm />
    </AuthGuard>
  );
}
