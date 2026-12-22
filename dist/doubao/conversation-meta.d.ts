import type { WorkConversation } from '../conversations.js';
/** Transport cursors only: never persist echoed messages or account credentials. */
export declare function conversationMetadata(current: WorkConversation | undefined, payload: unknown): WorkConversation | undefined;
