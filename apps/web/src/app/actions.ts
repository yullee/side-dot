"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createDocument } from "@side-dot/db";

import { requireSession } from "@/auth/session";
import { createInitialState } from "@/features/editor/seed";

export async function createNewDocument() {
  const session = await requireSession();
  const id = await createDocument(createInitialState(), {
    ownerId: session.userId,
    organizationId: session.organizationId,
  });

  // TODO: Notify document changes on create and title change
  revalidatePath("/");
  redirect(`/docs/${id}`);
}
