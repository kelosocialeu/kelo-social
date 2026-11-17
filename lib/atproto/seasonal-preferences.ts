import { getAuthenticatedAgent } from "@/services/auth.service";

const COLLECTION = "eu.kelosocial.preferences";
const RKEY = "seasonal";

export async function getSaintNicholasPreference(): Promise<boolean | null> {
  const { agent, session } = await getAuthenticatedAgent();
  try {
    const response = await agent.api.com.atproto.repo.getRecord({
      repo: session.did,
      collection: COLLECTION,
      rkey: RKEY,
    });
    const record = response.data.value as { saintNicholasEnabled?: unknown };
    return typeof record.saintNicholasEnabled === "boolean" ? record.saintNicholasEnabled : null;
  } catch (error: any) {
    const status = error?.status ?? error?.response?.status;
    const message = String(error?.message || "");
    if (status === 404 || /RecordNotFound|Could not find record/i.test(message)) return null;
    throw error;
  }
}

export async function setSaintNicholasPreference(enabled: boolean): Promise<void> {
  const { agent, session } = await getAuthenticatedAgent();
  await agent.api.com.atproto.repo.putRecord({
    repo: session.did,
    collection: COLLECTION,
    rkey: RKEY,
    record: {
      $type: COLLECTION,
      saintNicholasEnabled: enabled,
      updatedAt: new Date().toISOString(),
    },
    validate: false,
  });
}
