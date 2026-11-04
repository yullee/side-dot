"use server";

import { redirect } from "next/navigation";
import { createDocument } from "@side-dot/db";
import { createInitialState } from "@/editor/seed";

export async function createNewDocument() {
  const id = await createDocument(createInitialState());
  redirect(`/docs/${id}`);
}
