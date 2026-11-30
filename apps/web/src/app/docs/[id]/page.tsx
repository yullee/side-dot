import { notFound } from "next/navigation";

import { getDocument } from "@side-dot/db";
import { UUID } from "@side-dot/shared";

import { requireSession } from "@/auth/session";
import { createToken } from "@/auth/sync";
import { AppPage } from "@/components/AppPage/AppPage";
import { DocumentMeta } from "@/features/document/DocumentMeta";
import Editor from "@/features/editor/Editor";
import { PresenceAvatars } from "@/features/presence/PresenceAvatars";
import { PresenceProvider } from "@/features/presence/PresenceProvider";
import { getTimezone } from "@/lib/timezone/getTimezone";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  if (!UUID.test(id)) notFound();

  const document = await getDocument(id, session.organizationId);
  if (!document) notFound();

  const timezone = await getTimezone();
  const token = await createToken({
    userId: session.userId,
    organizationId: session.organizationId,
    documentId: document.id,
  });

  return (
    <PresenceProvider>
      <AppPage
        header={{
          title: document.title,
          parent: { label: "Documents", href: "/docs" },
          end: <PresenceAvatars />,
        }}
      >
        <Editor
          documentId={document.id}
          token={token}
          user={{
            id: session.userId,
            name: session.name,
            avatarUrl: session.avatarUrl,
          }}
          meta={<DocumentMeta document={document} timezone={timezone} />}
        />
      </AppPage>
    </PresenceProvider>
  );
}
