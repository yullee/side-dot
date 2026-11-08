"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { insertDocument } from "@side-dot/db";

import { requireSession } from "@/auth/session";
import { createInitialState } from "@/features/editor/seed";

export async function createDocumentAction() {
  const session = await requireSession();
  const id = await insertDocument(createInitialState(), {
    ownerId: session.userId,
    organizationId: session.organizationId,
  });

  // TODO: Notify document changes on create and title change
  revalidatePath("/docs");
  redirect(`/docs/${id}`);
}
