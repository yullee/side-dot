"use server";

import { redirect } from "next/navigation";
import { createDocument } from "@side-dot/db";
import { requireSession } from "@/auth/session";
import { createInitialState } from "@/editor/seed";

export async function createNewDocument() {
  const session = await requireSession();
  const id = await createDocument(createInitialState(), {
    ownerId: session.userId,
    organizationId: session.organizationId,
  });
  redirect(`/docs/${id}`);
}
