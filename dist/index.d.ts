import z from '@deepseek-ai/schemastery';
import type { IncomingMessage, ServerResponse } from 'node:http';
export declare const name = "dsh-doubao-work";
export declare const inject: string[];
/**
 * Slimmed fork of dsh-doubao-dock@0.11.0.
 *
 * Only the Doubao Work model provider and a slim Web settings/status panel
 * survive here. There is no browser login or account pool. Sign-in state
 * comes from the already logged-in Doubao desktop client, read from disk
 * cookies (direct) or its DevTools bridge. The panel exposes single-account
 * quota and daily check-in.
 */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    enabled: z<boolean, boolean, "defined">;
    autoRestartRunning: z<boolean, boolean, "defined">;
    enableImages: z<boolean, boolean, "defined">;
    transport: z<"auto" | "direct" | "bridge", "auto" | "direct" | "bridge", "defined">;
    projectId: z<string, string, "defined">;
    projectName: z<string, string, "defined">;
    allowedPluginTools: z<string[], string[], "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    enabled: z<boolean, boolean, "defined">;
    autoRestartRunning: z<boolean, boolean, "defined">;
    enableImages: z<boolean, boolean, "defined">;
    transport: z<"auto" | "direct" | "bridge", "auto" | "direct" | "bridge", "defined">;
    projectId: z<string, string, "defined">;
    projectName: z<string, string, "defined">;
    allowedPluginTools: z<string[], string[], "defined">;
}>>, "plain">;
interface HostContext {
    fiber?: {
        entry?: {
            options?: {
                id?: string;
            };
        };
    };
    llm: {
        registerAdapter(providers: string[], adapter: unknown): () => void;
        registerConfigurableProviders(providers: unknown[]): () => void;
        registerModelDiscovery(namespace: string, discover: () => Promise<unknown[]>): () => void;
    };
    effect(callback: () => unknown, label?: string): unknown;
    get(name: string): unknown;
    emit(event: string, provider: string): unknown;
    inject?(services: string[], callback: (ctx: WebContext) => void): unknown;
}
interface HostPeer {
    readonly principal: {
        readonly kind: string;
    };
    readonly signal: AbortSignal;
}
interface WebContext {
    effect(callback: () => unknown, label?: string): unknown;
    connection: {
        admit(req: IncomingMessage): {
            peer: HostPeer;
        } | {
            rejection: 401 | 403 | 503;
        };
    };
    webServer: {
        register(route: {
            kind: 'exact';
            path: string;
            auth: 'required';
            handler: (req: IncomingMessage, res: ServerResponse, peer?: HostPeer) => void | Promise<void>;
        }): () => void;
    };
}
export declare function apply(ctx: HostContext, config?: {
    enabled?: boolean;
    autoRestartRunning?: boolean;
    enableImages?: boolean;
    transport?: 'auto' | 'direct' | 'bridge';
    projectId?: string;
    projectName?: string;
    allowedPluginTools?: string[];
}): void;
export {};
