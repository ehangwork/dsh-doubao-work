/** Project list/create command payloads used by the `/im/project/*` endpoints. */
export interface DoubaoProjectSummary {
    projectId: string;
    name: string;
    conversationCount: number;
}
export interface DoubaoProjectPage {
    projects: DoubaoProjectSummary[];
    nextCursor?: string | number;
}
export declare function parseProjectList(payload: unknown): DoubaoProjectSummary[];
export declare function parseProjectPage(payload: unknown): DoubaoProjectPage;
export declare function parseCreatedProject(payload: unknown): DoubaoProjectSummary;
