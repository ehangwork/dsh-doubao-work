import type { IncomingMessage, ServerResponse } from 'node:http';
import { DockService } from './service.js';
export declare function readBody(req: IncomingMessage, maxBytes?: number): Promise<unknown>;
export declare function guardOrigin(req: IncomingMessage): void;
export declare function handleHttp(service: DockService, req: IncomingMessage, res: ServerResponse, ownerSignal?: AbortSignal): Promise<void>;
export declare const ROUTES: readonly ["/state", "/diagnostics", "/login/start", "/login/status", "/login/cancel", "/login/confirm", "/conversations/transfer", "/accounts/verify", "/accounts/import", "/accounts/export", "/accounts/import-file", "/quota", "/quota/refresh", "/quotas/refresh", "/checkin", "/checkin/status", "/checkin/all", "/checkin/settings", "/accounts/save", "/accounts/activate", "/accounts/auto-switch", "/accounts/remove", "/accounts/check", "/work-timeouts", "/models/save", "/models/discover", "/models/test", "/activities/clear"];
