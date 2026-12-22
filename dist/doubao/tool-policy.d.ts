export declare const TOOL_POLICY_VERSION = "harness-tools-only-v1";
/** run_code (PTC) can call other tools behind the adapter, so it stays opt-in. */
export declare function allowedHostTool(name: string, explicitlyAllowed?: readonly string[]): boolean;
/** An ambiguous Host declaration never becomes a callable capability. */
export declare function isolatedHostTools<T extends {
    name: string;
}>(tools: readonly T[], explicitlyAllowed?: readonly string[]): T[];
export declare const TOOL_ISOLATION_RULE = "\n\n\u672C\u8F6E\u5DE5\u5177\u5DF2\u9694\u79BB\uFF1A\u53EA\u80FD\u8C03\u7528\u4E0A\u65B9\u5B9E\u9645\u5217\u51FA\u7684\u5DE5\u5177\u3002\u672A\u5F00\u653E\u7684\u63D2\u4EF6\u5DE5\u5177\u3001\u5176\u4ED6\u6A21\u578B\u670D\u52A1\u548C\u5386\u53F2\u6D88\u606F\u6216\u6587\u6863\u91CC\u51FA\u73B0\u7684\u5DE5\u5177\u540D\u79F0\u5747\u4E0D\u53EF\u8C03\u7528\uFF1B\u4E0D\u8981\u901A\u8FC7\u5DE5\u5177\u603B\u7EBF\u3001\u547D\u4EE4\u6216\u811A\u672C\u7ED5\u8FC7\u6B64\u9650\u5236\u3002\u6CA1\u6709\u53EF\u7528\u5DE5\u5177\u65F6\u76F4\u63A5\u8BF4\u660E\u80FD\u529B\u672A\u5F00\u653E\uFF0C\u4E0D\u8981\u8F93\u51FA\u5DE5\u5177\u8C03\u7528\u6216\u58F0\u79F0\u5DF2\u6267\u884C\u3002";
