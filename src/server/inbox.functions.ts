import { createServerFn } from "@tanstack/react-start";
import * as z from "zod";

import type {
  ConversationInput,
  ConversationListInput,
  MarkReadInput,
  VisibilityInput,
} from "#/organization/conversations.ts";
import type { ReplyInput } from "#/organization/outbox.ts";
import { storeUpload } from "#/server/media-store.ts";
import { withOrganization } from "#/server/with-organization.ts";

// The inbox's calls. The object reads each input itself: what a browser sends is checked there.

export const getConversations = createServerFn({ method: "GET" })
  .validator((input: ConversationListInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.conversations(caller, data)),
  );

export const getConversation = createServerFn({ method: "GET" })
  .validator((input: ConversationInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.conversation(caller, data)),
  );

export const changeVisibility = createServerFn({ method: "POST" })
  .validator((input: VisibilityInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.setVisibility(caller, data)),
  );

export const sendReply = createServerFn({ method: "POST" })
  .validator((input: ReplyInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.reply(caller, data)),
  );

export const markMessagesRead = createServerFn({ method: "POST" })
  .validator((input: MarkReadInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.markRead(caller, data)),
  );

/** Stores the form's `file`, for a reply to carry. */
export const uploadFile = createServerFn({ method: "POST" })
  .validator((form: FormData) =>
    z.object({ file: z.instanceof(File) }).parse(Object.fromEntries(form)),
  )
  .handler(({ data }) =>
    withOrganization((organization, caller, organizationId) =>
      storeUpload({ organization, organizationId }, caller, data.file),
    ),
  );
