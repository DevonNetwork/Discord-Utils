import {
  DiscordInvitePayloadSchema,
  toInvitePreview,
  type InvitePreview,
} from '@discord-utils/shared';

const INVITE_API = 'https://discord.com/api/v10/invites';
const REVALIDATE_SECONDS = 900;

export async function fetchInvitePreview(code: string): Promise<InvitePreview | null> {
  try {
    const response = await fetch(`${INVITE_API}/${encodeURIComponent(code)}?with_counts=true`, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return null;
    const parsed = DiscordInvitePayloadSchema.safeParse(await response.json());
    return parsed.success ? toInvitePreview(parsed.data) : null;
  } catch {
    return null;
  }
}
