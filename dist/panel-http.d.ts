import type { IncomingMessage, ServerResponse } from 'node:http';
import { DockService } from './service.js';
import type { ConfirmationBroker } from './confirmations.js';
export declare const PANEL_PREFIX = "/plugins/dsh-doubao-work";
export declare const PANEL_ROUTES: readonly ["/state", "/settings", "/refresh", "/quota", "/quota/refresh", "/checkin", "/checkin/status", "/checkin/all", "/checkin/settings", "/confirmation", "/confirmation/answer", "/models/save", "/models/discover", "/models/test", "/work-timeouts", "/activities/clear", "/diagnostics", "/accounts/activate", "/accounts/save", "/accounts/remove", "/accounts/auto-switch", "/accounts/export", "/accounts/import-file", "/login/status", "/login/start", "/login/cancel"];
export declare function handlePanelHttp(service: DockService, req: IncomingMessage, res: ServerResponse, ownerSignal?: AbortSignal, confirmations?: ConfirmationBroker): Promise<void>;
