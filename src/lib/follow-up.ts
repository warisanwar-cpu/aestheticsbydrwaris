// Phrases the WhatsApp assistant uses when it promises a human will reply.
const HANDOVER = /connect you with our team|our team will get in touch/i;
const WINDOW_MS = 3 * 86_400_000;

/** True when staff should answer: media, or a promise of a human. Old messages never count. */
export const wantsFollowUp = (message: { type: string; reply: string; sentAt: Date }) =>
  (message.type !== "text" || HANDOVER.test(message.reply)) && Date.now() - message.sentAt.getTime() < WINDOW_MS;
