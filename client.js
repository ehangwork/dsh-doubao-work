/* Doubao Work Bridge browser entry. React and slot services are owned by Harness. */
window.__ModuleLoader__.load({
  id: 'dsh-doubao-work',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React
    const ROUTE = '/plugins/dsh-doubao-work'
    const COMPOSER_CREDITS_REFRESH_MS = 30000
    const CONFIRMATION_POLL_MS = 1500

    const CSS = `
.dw{container:dw-settings / inline-size;--dw-bg:var(--dsw-alias-bg-base,light-dark(#fff,#1c1d21));--dw-panel:var(--dsw-alias-bg-layer-1,light-dark(#f6f7f8,#202126));--dw-row:var(--dsw-alias-bg-layer-2,light-dark(#fff,#24262c));--dw-ink:var(--dsw-alias-label-primary,light-dark(#111215,#e6e6e6));--dw-secondary:var(--dsw-alias-label-secondary,light-dark(#646971,#b6b8be));--dw-muted:var(--dsw-alias-label-tertiary,light-dark(#858a93,#999));--dw-line:var(--dsw-alias-border-l2,light-dark(#dedfe3,#36373b));--dw-divider:var(--dsw-alias-border-l1,light-dark(#ededf0,#2c2d31));--dw-accent:var(--dsw-alias-brand-primary,#5686fe);--dw-success:var(--dsw-alias-state-success-primary,light-dark(#24a950,#3fb950));--dw-warning:var(--dsw-alias-state-warning-primary,light-dark(#b25e00,#e6a23c));--dw-error:var(--dsw-alias-state-error-primary,light-dark(#dc4545,#f07272));color-scheme:light dark;color:var(--dw-ink);width:100%;max-width:880px;margin:0 auto;padding:28px 4px 44px;box-sizing:border-box;font:14px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif}
.dw *{box-sizing:border-box}
.dw-head{display:flex;align-items:center;gap:14px;margin-bottom:20px;flex-wrap:wrap}
.dw-logo{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#5686fe,#7357ff);box-shadow:0 8px 20px rgba(86,134,254,.28);flex:none}
.dw-head-copy{min-width:0;flex:1}
.dw-title{font-size:20px;font-weight:650;letter-spacing:.2px;margin:0;line-height:1.3}
.dw-sub{color:var(--dw-secondary);font-size:13px;margin-top:3px}
.dw-pill{display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:560;border:1px solid var(--dw-line);background:var(--dw-panel);color:var(--dw-secondary);white-space:nowrap;max-width:260px;overflow:hidden;text-overflow:ellipsis}
.dw-pill.ok{color:var(--dw-success);border-color:color-mix(in srgb,var(--dw-success) 35%,transparent);background:color-mix(in srgb,var(--dw-success) 9%,transparent)}
.dw-dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:none;display:inline-block}
.dw-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:16px}
.dw-stat{background:var(--dw-panel);border:1px solid var(--dw-divider);border-radius:14px;padding:13px 15px;min-width:0}
.dw-stat-label{font-size:12px;color:var(--dw-secondary);margin-bottom:6px}
.dw-stat-value{font-size:17px;font-weight:640;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw-stat-sub{font-size:12px;color:var(--dw-muted);margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw-card{background:var(--dw-panel);border:1px solid var(--dw-divider);border-radius:16px;margin-bottom:16px;overflow:hidden}
.dw-card-head{display:flex;align-items:baseline;gap:10px;padding:16px 18px 10px;flex-wrap:wrap}
.dw-card-title{font-size:15px;font-weight:640}
.dw-card-sub{font-size:12px;color:var(--dw-muted)}
.dw-count{margin-left:auto;font-size:12px;font-weight:560;color:var(--dw-accent);background:color-mix(in srgb,var(--dw-accent) 10%,transparent);padding:2px 9px;border-radius:999px}
.dw-rows{display:flex;flex-direction:column}
.dw-row{display:flex;align-items:center;gap:16px;padding:14px 18px;border-top:1px solid var(--dw-divider)}
.dw-row-main{flex:1;min-width:0}
.dw-row-title{font-size:13.5px;font-weight:580;color:var(--dw-ink)}
.dw-row-desc{font-size:12.5px;color:var(--dw-secondary);margin-top:3px;line-height:1.55}
.dw-row-ctrl{flex:none;display:flex;align-items:center}
.dw-select{font:inherit;font-size:13px;font-weight:520;color:var(--dw-ink);background:var(--dw-row);border:1px solid var(--dw-line);border-radius:9px;padding:8px 12px;min-width:150px;cursor:pointer;outline:none}
.dw-select:focus-visible{box-shadow:0 0 0 3px color-mix(in srgb,var(--dw-accent) 25%,transparent);border-color:var(--dw-accent)}
.dw-switch{position:relative;width:42px;height:24px;border-radius:999px;border:none;background:var(--dw-line);cursor:pointer;transition:background .16s ease;flex:none;padding:0}
.dw-switch::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .16s ease;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.dw-switch[aria-checked='true']{background:var(--dw-accent)}
.dw-switch[aria-checked='true']::after{transform:translateX(18px)}
.dw-switch:focus-visible{outline:2px solid var(--dw-accent);outline-offset:2px}
.dw-switch:disabled{opacity:.45;cursor:not-allowed}
.dw-credit{position:relative;background:linear-gradient(135deg,color-mix(in srgb,var(--dw-accent) 8%,var(--dw-panel)),var(--dw-panel) 58%)}
.dw-credit-head{display:flex;align-items:flex-start;gap:16px;padding:18px 18px 14px;flex-wrap:wrap}
.dw-credit-main{flex:1;min-width:210px}
.dw-credit-label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--dw-secondary);font-size:12.5px;font-weight:560}
.dw-plan{display:inline-flex;align-items:center;padding:1px 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dw-accent) 28%,transparent);background:color-mix(in srgb,var(--dw-accent) 9%,transparent);color:var(--dw-accent);font-size:11px;font-weight:600;line-height:1.6}
.dw-credit-value{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;margin-top:7px;font-size:34px;line-height:1.18;font-weight:700;letter-spacing:-.6px;font-variant-numeric:tabular-nums;color:var(--dw-ink)}
.dw-credit-value small{font-size:12px;line-height:1.5;font-weight:500;color:var(--dw-secondary);letter-spacing:0}
.dw-credit-value .dw-credit-wait{font-size:16px;font-weight:560;line-height:1.5;color:var(--dw-secondary);letter-spacing:0}
.dw-credit-meta{display:flex;align-items:center;gap:5px 14px;flex-wrap:wrap;margin-top:7px;font-size:12px;color:var(--dw-muted);font-variant-numeric:tabular-nums}
.dw-credit-expiring{color:var(--dw-warning);font-weight:560}
.dw-credit-side{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-left:auto}
.dw-live{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dw-muted);white-space:nowrap}
.dw-live-dot{width:6px;height:6px;border-radius:50%;background:var(--dw-success);box-shadow:0 0 0 3px color-mix(in srgb,var(--dw-success) 15%,transparent);flex:none}
.dw-credit-error{margin:0 18px 12px;padding:8px 11px;border-radius:9px;font-size:12px;line-height:1.55;color:var(--dw-error);border:1px solid color-mix(in srgb,var(--dw-error) 26%,transparent);background:color-mix(in srgb,var(--dw-error) 8%,transparent);word-break:break-word}
.dw-credit-windows{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;padding:14px 18px 16px;border-top:1px solid var(--dw-divider)}
.dw-credit-window{min-width:0;padding:10px 12px;border:1px solid var(--dw-divider);border-radius:11px;background:var(--dw-row)}
.dw-credit-window-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.dw-credit-window-name{min-width:0;font-size:12px;font-weight:560;color:var(--dw-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dw-credit-window-val{flex:none;font-size:12.5px;font-weight:650;color:var(--dw-ink);font-variant-numeric:tabular-nums;white-space:nowrap}
.dw-credit-window-sub{margin-top:3px;font-size:11px;line-height:1.5;color:var(--dw-muted);font-variant-numeric:tabular-nums;word-break:break-word}
.dw-meter{height:6px;margin-top:8px;border-radius:999px;background:var(--dw-line);overflow:hidden}
.dw-meter-fill{height:100%;min-width:2px;border-radius:inherit;background:linear-gradient(90deg,var(--dw-accent),color-mix(in srgb,var(--dw-accent) 62%,#9ec5ff))}
.dw-credit-empty{padding:13px 18px 16px;border-top:1px solid var(--dw-divider);font-size:12.5px;color:var(--dw-muted)}
.dw-checkin-head{display:flex;align-items:flex-start;gap:12px;padding:16px 18px 4px}
.dw-checkin-title{min-width:0;flex:1}
.dw-checkin-badge{flex:none;display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:600;border:1px solid var(--dw-line);background:var(--dw-row);color:var(--dw-secondary);white-space:nowrap}
.dw-checkin-badge.ok{color:var(--dw-success);border-color:color-mix(in srgb,var(--dw-success) 32%,transparent);background:color-mix(in srgb,var(--dw-success) 8%,transparent)}
.dw-checkin-badge.warn{color:var(--dw-warning);border-color:color-mix(in srgb,var(--dw-warning) 32%,transparent);background:color-mix(in srgb,var(--dw-warning) 8%,transparent)}
.dw-checkin-badge.error{color:var(--dw-error);border-color:color-mix(in srgb,var(--dw-error) 30%,transparent);background:color-mix(in srgb,var(--dw-error) 8%,transparent)}
.dw-checkin-body{padding:4px 18px 14px}
.dw-checkin-message{font-size:12.5px;line-height:1.65;color:var(--dw-secondary);word-break:break-word}
.dw-checkin-message[data-tone='error']{color:var(--dw-error)}
.dw-checkin-error{margin-top:9px;padding:8px 11px;border-radius:9px;font-size:12px;line-height:1.55;color:var(--dw-error);border:1px solid color-mix(in srgb,var(--dw-error) 26%,transparent);background:color-mix(in srgb,var(--dw-error) 8%,transparent);word-break:break-word}
.dw-checkin-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px}
.dw-checkin-notice{margin-top:7px;font-size:11.5px;color:var(--dw-muted);font-variant-numeric:tabular-nums}
.dw-checkin-auto{display:flex;align-items:center;gap:16px;padding:13px 18px;border-top:1px solid var(--dw-divider)}
.dw-checkin-auto-copy{min-width:0;flex:1}
.dw-checkin-auto .dw-row-desc{margin-top:2px}
.dw-card-foot{display:flex;align-items:center;gap:12px;padding:12px 18px;border-top:1px solid var(--dw-divider);flex-wrap:wrap}
.dw-foot-note{font-size:12.5px;color:var(--dw-muted);flex:1;min-width:140px}
.dw-foot-actions{display:flex;gap:8px;margin-left:auto}
.dw-btn{appearance:none;font:inherit;font-size:13px;font-weight:560;color:var(--dw-ink);background:var(--dw-row);border:1px solid var(--dw-line);border-radius:9px;padding:8px 14px;cursor:pointer;transition:opacity .15s ease,background .15s ease;white-space:nowrap}
.dw-btn:hover:not(:disabled){background:color-mix(in srgb,var(--dw-ink) 5%,var(--dw-row))}
.dw-btn.primary{background:var(--dw-accent);border-color:transparent;color:#fff}
.dw-btn.primary:hover:not(:disabled){background:var(--dw-accent);opacity:.9}
.dw-btn:disabled{opacity:.45;cursor:not-allowed}
.dw-btn:focus-visible{outline:2px solid var(--dw-accent);outline-offset:2px}
.dw-notice{padding:10px 14px;border-radius:11px;font-size:13px;margin-bottom:14px;border:1px solid transparent}
.dw-notice.ok{color:var(--dw-success);background:color-mix(in srgb,var(--dw-success) 9%,transparent);border-color:color-mix(in srgb,var(--dw-success) 25%,transparent)}
.dw-notice.error{color:var(--dw-error);background:color-mix(in srgb,var(--dw-error) 9%,transparent);border-color:color-mix(in srgb,var(--dw-error) 25%,transparent)}
.dw-list{max-height:380px;overflow:auto;border-top:1px solid var(--dw-divider)}
.dw-model{display:flex;align-items:center;gap:11px;padding:11px 18px;border-bottom:1px solid var(--dw-divider);min-width:0}
.dw-model:last-child{border-bottom:none}
.dw-model.off{opacity:.55}
.dw-status{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dw-muted);display:inline-block}
.dw-status.ok{background:var(--dw-success)}
.dw-status.err{background:var(--dw-error)}
.dw-model-main{flex:1;min-width:0}
.dw-model-name{font-size:13.5px;font-weight:560;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dw-model-id{font:11.5px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dw-muted);flex:none}
.dw-tags{display:flex;gap:5px;flex-wrap:wrap;margin-top:4px}
.dw-tag{font-size:11px;line-height:1.5;padding:0 6px;border-radius:5px;border:1px solid var(--dw-divider);color:var(--dw-secondary);background:var(--dw-bg)}
.dw-tag.on{color:var(--dw-accent);border-color:color-mix(in srgb,var(--dw-accent) 30%,transparent);background:color-mix(in srgb,var(--dw-accent) 8%,transparent)}
.dw-tag.credit{font-weight:600;color:var(--dw-ink);border-color:color-mix(in srgb,var(--dw-ink) 18%,transparent);background:color-mix(in srgb,var(--dw-ink) 5%,transparent);font-variant-numeric:tabular-nums}
.dw-model-meta{font-size:12px;color:var(--dw-muted);white-space:nowrap;flex:none}
.dw-acts{display:flex;flex-direction:column;border-top:1px solid var(--dw-divider)}
.dw-act{display:flex;align-items:flex-start;gap:10px;padding:10px 18px;border-bottom:1px solid var(--dw-divider)}
.dw-act:last-child{border-bottom:none}
.dw-act .dw-status{margin-top:6px}
.dw-act-main{flex:1;min-width:0}
.dw-act-title{font-size:13px;font-weight:540;line-height:1.5;word-break:break-word}
.dw-act-detail{font-size:12px;color:var(--dw-secondary);margin-top:2px;line-height:1.5;word-break:break-word}
.dw-act-time{font-size:12px;color:var(--dw-muted);white-space:nowrap;flex:none;padding-top:1px}
.dw-empty,.dw-hint{padding:22px 18px;text-align:center;color:var(--dw-muted);font-size:13px}
.dw-center{display:flex;flex-direction:column;align-items:center;gap:12px;padding:28px 18px}
.dw-center .dw-notice{margin:0}
.dw-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:4px}
.dw-toolbar-note{font-size:12px;color:var(--dw-muted);line-height:1.5;word-break:break-all}
.dw-btn-sm{padding:5px 10px;font-size:12px;border-radius:8px}
.dw-icon-btn{appearance:none;font:inherit;font-size:13px;font-weight:600;color:var(--dw-secondary);background:var(--dw-row);border:1px solid var(--dw-line);border-radius:8px;width:28px;height:30px;cursor:pointer;padding:0}
.dw-icon-btn:hover:not(:disabled){color:var(--dw-ink);background:color-mix(in srgb,var(--dw-ink) 5%,var(--dw-row))}
.dw-icon-btn:disabled{opacity:.4;cursor:not-allowed}
.dw-model-actions{flex:none;display:flex;align-items:center;gap:7px}
.dw-model.editing{border-bottom:none}
.dw-model-editor{padding:4px 18px 14px;border-bottom:1px solid var(--dw-divider);background:color-mix(in srgb,var(--dw-ink) 2%,transparent)}
.dw-model-editor:last-child{border-bottom:none}
.dw-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px 14px;padding-top:8px}
.dw-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;color:var(--dw-secondary)}
.dw-field-wide{grid-column:1/-1}
.dw-input{font:inherit;font-size:13px;color:var(--dw-ink);background:var(--dw-row);border:1px solid var(--dw-line);border-radius:9px;padding:8px 10px;width:100%;outline:none}
.dw-input:focus-visible,.dw-timeout-input:focus-visible{box-shadow:0 0 0 3px color-mix(in srgb,var(--dw-accent) 25%,transparent);border-color:var(--dw-accent)}
.dw-input:disabled{opacity:.55}
.dw-editor-switches{grid-column:1/-1;display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding-top:2px}
.dw-check{display:inline-flex;align-items:center;gap:8px;font-size:12.5px;color:var(--dw-secondary)}
.dw-model-meta-line{margin-top:8px;font-size:11.5px;color:var(--dw-muted);word-break:break-word}
.dw-test-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px}
.dw-test-pick{display:inline-flex;align-items:center;gap:8px;font-size:12px;color:var(--dw-secondary)}
.dw-test-pick .dw-select{min-width:130px;padding:5px 9px;font-size:12px;border-radius:8px}
.dw-test-hint{margin-top:7px;font-size:11.5px;color:var(--dw-muted);line-height:1.55}
.dw-inline-result{margin-top:8px;padding:7px 10px;border-radius:8px;font-size:12px;line-height:1.55;word-break:break-word;border:1px solid var(--dw-divider)}
.dw-inline-result.ok{color:var(--dw-success);border-color:color-mix(in srgb,var(--dw-success) 26%,transparent);background:color-mix(in srgb,var(--dw-success) 8%,transparent)}
.dw-inline-result.error{color:var(--dw-error);border-color:color-mix(in srgb,var(--dw-error) 26%,transparent);background:color-mix(in srgb,var(--dw-error) 8%,transparent)}
.dw-section-notice{margin:0 18px 12px;padding:8px 11px;border-radius:9px;font-size:12px;line-height:1.55;word-break:break-word}
.dw-section-notice.ok{color:var(--dw-success);border:1px solid color-mix(in srgb,var(--dw-success) 25%,transparent);background:color-mix(in srgb,var(--dw-success) 8%,transparent)}
.dw-section-notice.error{color:var(--dw-error);border:1px solid color-mix(in srgb,var(--dw-error) 26%,transparent);background:color-mix(in srgb,var(--dw-error) 8%,transparent)}
.dw-section-notice .dw-btn{margin-left:10px;vertical-align:middle}
.dw-timeout-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:2px 18px 14px}
.dw-timeout-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;color:var(--dw-secondary)}
.dw-timeout-input{font:inherit;font-size:13px;color:var(--dw-ink);background:var(--dw-row);border:1px solid var(--dw-line);border-radius:9px;padding:8px 10px;width:100%;outline:none;font-variant-numeric:tabular-nums}
.dw-burst-input{width:112px;text-align:right;font-variant-numeric:tabular-nums}
.dw-timeout-hint{font-size:11.5px;color:var(--dw-muted);line-height:1.45}
.dw-diag-actions{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
.dw-diag-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:2px 18px 14px}
.dw-diag-item{min-width:0;padding:10px 12px;border:1px solid var(--dw-divider);border-radius:11px;background:var(--dw-row)}
.dw-diag-label{font-size:11.5px;color:var(--dw-muted)}
.dw-diag-value{margin-top:3px;font-size:12.5px;font-weight:560;color:var(--dw-ink);word-break:break-word;line-height:1.5}
.dw-diag-sub{margin-top:2px;font-size:11.5px;color:var(--dw-secondary);word-break:break-word;line-height:1.5}
.dw-foot-actions{flex-wrap:wrap;justify-content:flex-end}
.dw-head-action{margin-left:auto}
.dw-account-pool{display:flex;align-items:center;gap:8px 16px;flex-wrap:wrap;padding:10px 18px;border-top:1px solid var(--dw-divider);font-size:12px;color:var(--dw-secondary)}
.dw-pool-item{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.dw-pool-item input{accent-color:var(--dw-accent);width:14px;height:14px;margin:0}
.dw-pool-item input:disabled{opacity:.55;cursor:not-allowed}
.dw-pool-note{color:var(--dw-muted);font-size:11.5px}
.dw-account-pool-note{padding:10px 18px;border-top:1px solid var(--dw-divider);font-size:12px;color:var(--dw-muted)}
.dw-account-list{display:flex;flex-direction:column;border-top:1px solid var(--dw-divider)}
.dw-account{display:flex;align-items:flex-start;gap:12px;padding:12px 18px;border-top:1px solid var(--dw-divider);flex-wrap:wrap}
.dw-account:first-child{border-top:none}
.dw-account.active{background:color-mix(in srgb,var(--dw-accent) 4%,transparent)}
.dw-account-main{flex:1;min-width:180px}
.dw-account-name{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13.5px;font-weight:600;word-break:break-word}
.dw-account-meta{margin-top:3px;font-size:12px;line-height:1.55;color:var(--dw-secondary);word-break:break-word}
.dw-account-actions{display:flex;align-items:center;gap:7px;flex-wrap:wrap;flex:none;max-width:100%}
.dw-account-rename{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:8px}
.dw-account-rename .dw-input{flex:1;min-width:140px}
.dw-tag.warn{color:var(--dw-warning);border-color:color-mix(in srgb,var(--dw-warning) 32%,transparent);background:color-mix(in srgb,var(--dw-warning) 8%,transparent)}
/* Inline composer readout: matches the shell's secondary composer-row text. */
.dw-composer-credits{display:inline-flex;align-items:center;align-self:stretch;min-width:0;padding:2px 6px;border-radius:6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#999);white-space:nowrap;font-variant-numeric:tabular-nums;cursor:default;user-select:none}
.dw-composer-credits[data-state='error']{opacity:.72}
/* Pending Doubao approval card shown above the composer card. */
.dw-confirm-wrap{width:100%;max-width:920px;margin:0 auto 8px;padding:12px 14px;box-sizing:border-box;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warning-primary,#d97706) 38%,transparent);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-state-warning-primary,#d97706) 7%,var(--dsw-alias-bg-layer-1,#fff));color:var(--dsw-alias-label-primary,#111);box-shadow:0 4px 16px rgba(0,0,0,.08);font:13px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif}
.dw-confirm-wrap *{box-sizing:border-box}
.dw-confirm-wrap.verification{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 7%,var(--dsw-alias-bg-layer-1,#fff))}
.dw-confirm-head{display:flex;align-items:flex-start;gap:10px;min-width:0}
.dw-confirm-icon{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;flex:none;margin-top:1px;font-size:13px;font-weight:800;line-height:1;background:var(--dsw-alias-state-warning-primary,#d97706);color:#fff}
.dw-confirm-copy{min-width:0;flex:1}
.dw-confirm-kicker{font-size:11.5px;font-weight:650;color:var(--dsw-alias-state-warning-primary,#b45309);letter-spacing:.04em}
.dw-confirm-title{font-size:14px;font-weight:650;line-height:1.5;word-break:break-word;margin-top:1px}
.dw-confirm-env{font-size:12px;color:var(--dsw-alias-label-secondary,#666);margin-top:3px}
.dw-confirm-detail{margin-top:5px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-secondary,#555);max-height:180px;overflow:auto}
.dw-confirm-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:10px}
.dw-confirm-note{font-size:11.5px;color:var(--dsw-alias-label-tertiary,#888)}
.dw-confirm-actions{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap}
.dw-confirm-btn{appearance:none;font:inherit;font-size:12.5px;font-weight:600;line-height:1.4;padding:6px 13px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.35));background:var(--dsw-alias-bg-layer-2,transparent);color:inherit;cursor:pointer;white-space:nowrap}
.dw-confirm-btn:hover:not(:disabled){background:color-mix(in srgb,currentColor 8%,transparent)}
.dw-confirm-btn.primary{background:var(--dsw-alias-brand-primary,#5686fe);border-color:transparent;color:#fff}
.dw-confirm-btn.primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary,#5686fe);opacity:.9}
.dw-confirm-btn:disabled{opacity:.5;cursor:not-allowed}
.dw-confirm-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#5686fe);outline-offset:2px}
.dw-confirm-error{margin-top:8px;padding:7px 10px;border-radius:8px;font-size:12px;line-height:1.5;color:var(--dsw-alias-state-error-primary,#dc4545);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc4545) 28%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc4545) 8%,transparent);word-break:break-word}
.dw-confirm-queue{margin-top:8px;padding:7px 10px;border-radius:8px;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary,#555);border:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#5686fe) 5%,transparent);word-break:break-word}
@container dw-settings (max-width:720px){.dw-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.dw-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.dw-row{align-items:flex-start;flex-direction:column;gap:10px}.dw-model-meta{display:none}.dw-model{flex-wrap:wrap}.dw-model-actions{flex-wrap:wrap;margin-left:auto}.dw-form-grid,.dw-timeout-grid,.dw-diag-list{grid-template-columns:1fr}.dw-foot-actions{width:100%}.dw-foot-actions .dw-btn{flex:1}.dw-credit-head{padding:16px 14px 12px}.dw-credit-side{width:100%;justify-content:space-between;margin-left:0}.dw-credit-error{margin-left:14px;margin-right:14px}.dw-credit-windows{padding:12px 14px 14px;grid-template-columns:1fr}.dw-checkin-head{padding:15px 14px 4px}.dw-checkin-body{padding:4px 14px 13px}.dw-checkin-auto{padding:12px 14px}.dw-checkin-actions{width:100%}.dw-checkin-actions .dw-btn{flex:1}}
`

    const ACTION_LABELS = {
      'account.desktop': '同步桌面登录态',
      'account.login': '账号登录',
      'account.autoswitch': '自动切换账号',
      'models.discover': '刷新模型目录',
      'models.save': '保存模型配置',
      'account.desktop.disk': '读取磁盘 Cookie',
      'request.error': '模型请求失败',
    }

    function transportLabel(value) {
      if (value === 'direct') return '仅直连'
      if (value === 'bridge') return '仅桥接'
      return '自动'
    }
    function transportDesc(value) {
      if (value === 'direct') return '只解密本机 Cookie 直连豆包接口，不启动、不连接豆包客户端。需要已经保存过登录元数据。'
      if (value === 'bridge') return '始终通过官方豆包客户端页面代签请求；客户端未运行时会尝试启动，已运行但未开放调试端口时按「自动重启」设置自动重启或先询问，并等待页面就绪。'
      return '推荐。身份、模型目录等轻请求可用已保存登录态直连；对话、上下文压缩、图片上传等重请求强制经官方客户端页面代签请求，通常需要启动或按设置重启豆包客户端并等待页面就绪。桥接不可用时重请求不会静默回退直连，会明确报错。'
    }
    const REQUEST_BURST_FIELDS = [
      { key: 'workWindowMs', label: '重请求统计窗口（毫秒）', hint: '默认 60000；只统计对话、重试等重请求，不代表上游配额。' },
      { key: 'workLimit', label: '窗口内重请求上限（次）', hint: '默认 10；窗口内达到上限后进入本地保护性冷却。' },
      { key: 'compactionWindowMs', label: '压缩统计窗口（毫秒）', hint: '默认 180000；连续压缩上下文使用单独的更严格窗口。' },
      { key: 'compactionLimit', label: '窗口内压缩上限（次）', hint: '默认 2；超过后进入本地保护性冷却。' },
      { key: 'cooldownMs', label: '触发后冷却（毫秒）', hint: '默认 120000；本地保护性冷却时长，不会自动绕过安全验证。' },
    ]
    function validateBurstDraft(burst) {
      if (!burst || typeof burst !== 'object' || Array.isArray(burst)) return '请求保护参数无效。'
      for (const field of REQUEST_BURST_FIELDS) {
        const raw = burst[field.key]
        const value = typeof raw === 'number' ? raw : (/^\d+$/.test(String(raw ?? '').trim()) ? Number(String(raw).trim()) : NaN)
        if (!Number.isSafeInteger(value) || value <= 0) return `本地请求保护参数「${field.label}」必须为正整数。`
      }
      return ''
    }
    function burstDraftPayload(burst) {
      return Object.fromEntries(REQUEST_BURST_FIELDS.map(field => [field.key, Number(String(burst?.[field.key] ?? '').trim())]))
    }
    function burstDraftDirty(draft, saved) {
      return REQUEST_BURST_FIELDS.some(field => {
        const left = String(draft?.[field.key] ?? '').trim()
        const right = String(saved?.[field.key] ?? '').trim()
        return left !== right
      })
    }
    function requestDiagnosticText(entry) {
      if (!entry || typeof entry !== 'object') return ''
      const kind = entry.kind === 'work' ? '重请求' : entry.kind === 'compaction' ? '压缩' : '轻请求'
      const transport = entry.transport === 'bridge' ? '桥接' : entry.transport === 'direct' ? '直连' : entry.transport === 'fixture' ? '测试夹具' : '未知'
      const gap = typeof entry.gapMs === 'number'
        ? `间隔 ${entry.gapMs >= 1000 ? (entry.gapMs / 1000).toFixed(2) + 's' : entry.gapMs + 'ms'}`
        : '间隔 —'
      const event = entry.event === 'cooldown' ? '本地冷却' : entry.event === 'risk' ? '风控/限流' : '已发送'
      const detail = typeof entry.detail === 'string' && entry.detail ? ` · ${entry.detail}` : ''
      const retry = typeof entry.retryAfterMs === 'number' ? ` · 冷却 ${(entry.retryAfterMs / 1000).toFixed(1)}s` : ''
      return `${formatTime(entry.at)} · ${kind} · ${transport} · ${gap} · ${event}${detail}${retry}`
    }
    function sourceLabel(source) {
      if (source === 'local') return '豆包桌面客户端登录态'
      if (source === 'manual') return '手动导入的登录态'
      if (source === 'browser') return '浏览器登录态'
      return '已保存登录态'
    }
    function loginLabel(state) {
      if (state === 'starting' || state === 'waiting') return '验证中'
      if (state === 'error') return '上次同步失败'
      if (state === 'cancelled') return '已取消'
      if (state === 'success') return '登录态已确认'
      return '待同步'
    }
    function loginStateText(state) {
      const loginState = state && state.loginState
      if (state && state.account) {
        if (loginState === 'starting' || loginState === 'waiting') return '验证中'
        if (loginState === 'error') return '上次同步失败'
        if (loginState === 'cancelled') return '已取消'
        if (loginState === 'success') return '登录态已确认'
        return '已保存登录态'
      }
      return loginLabel(loginState)
    }
    function formatTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    }
    function formatWindow(value) {
      if (!Number.isFinite(value) || value <= 0) return ''
      if (value >= 1000000) return `${Math.round(value / 100000) / 10}M`
      return `${Math.round(value / 1024)}K`
    }
    function formatCredits(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
    }
    function quotaAmount(value, unit) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return `${formatCredits(value)}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`
    }
    function quotaWindowView(item) {
      const name = typeof item.name === 'string' && item.name ? item.name : '可用额度'
      const unit = typeof item.unit === 'string' ? item.unit : ''
      const remaining = typeof item.remaining === 'number' && Number.isFinite(item.remaining) ? item.remaining : null
      const used = typeof item.used === 'number' && Number.isFinite(item.used) ? item.used : null
      const total = typeof item.total === 'number' && Number.isFinite(item.total) && item.total > 0 ? item.total : null
      const shownRemaining = remaining !== null ? remaining : total !== null && used !== null ? Math.max(0, total - used) : null
      const value = shownRemaining !== null ? `剩余 ${quotaAmount(shownRemaining, unit)}` : '暂未返回余额'
      let sub = ''
      if (unit === '%' && total !== null && used !== null) sub = `已用 ${formatCredits(used)}% / ${formatCredits(total)}%`
      else if (total !== null && used !== null) sub = `已用 ${formatCredits(used)} / ${formatCredits(total)}${unit ? ` ${unit}` : ''}`
      else if (used !== null) sub = `已用 ${quotaAmount(used, unit)}`
      else if (total !== null) sub = `总额 ${quotaAmount(total, unit)}`
      if (item.resetAt) sub = [sub, `${formatTime(item.resetAt)} 重置`].filter(Boolean).join(' · ')
      const percent = shownRemaining !== null && total !== null ? Math.max(0, Math.min(100, (shownRemaining / total) * 100)) : null
      return { name, value, sub, percent }
    }
    function checkinView(state) {
      const none = { badge: '未登录', tone: 'idle', message: '登录豆包账号后可使用每日签到。', canCheckin: false, inspect: false, primaryLabel: '立即签到', notice: '' }
      if (!state || !state.account) return none
      if (!state.checkinEnabled) return { ...none, badge: '暂不可用', message: '签到功能当前未启用。' }
      const today = state.checkinToday
      const claim = state.checkin && state.checkin.date === today ? state.checkin : null
      const observation = state.checkinCheck && state.checkinCheck.date === today ? state.checkinCheck : null
      const plan = state.checkinPlan || null
      const planState = plan && plan.state
      const retryNotice = state.autoCheckin && plan && plan.retryAt ? `自动签到最早将在北京时间 ${formatTime(plan.retryAt)} 重试。` : ''
      const signed = Boolean((claim && ['success', 'already'].includes(claim.status)) || (observation && observation.status === 'already'))
      if (signed) {
        let message = '官方活动已确认今日已签到。'
        if (claim && claim.status === 'success') {
          message = typeof claim.reward === 'number' && Number.isFinite(claim.reward)
            ? `今日签到成功，获得 ${formatCredits(claim.reward)} 积分。`
            : (claim.message || '今日签到成功。')
        } else if (observation && observation.status === 'already') {
          message = observation.message || '官方活动已确认今日已签到。'
        } else if (claim) {
          message = typeof claim.reward === 'number' && Number.isFinite(claim.reward)
            ? `今日已签到，获得 ${formatCredits(claim.reward)} 积分。`
            : (claim.message || '今日已签到，无需重复领取。')
        }
        return { badge: '今日已签', tone: 'ok', message, canCheckin: false, inspect: false, primaryLabel: '今日已签', notice: '' }
      }
      const unavailable = (claim && claim.status === 'unavailable') || (observation && observation.status === 'unavailable')
      if (unavailable) {
        return { badge: '今日无活动', tone: 'idle', message: (claim && claim.message) || (observation && observation.message) || '当前账号暂无可领取的签到活动。', canCheckin: false, inspect: false, primaryLabel: '暂无活动', notice: '' }
      }
      if (claim && claim.status === 'error') {
        const failMessage = claim.message || (plan && plan.message) || '签到未确认，请检查官方页面状态。'
        if (planState === 'retry') return { badge: '可重试', tone: 'warn', message: (plan && plan.message) || '已确认今日尚未签到，可以安全重试。', canCheckin: true, inspect: true, primaryLabel: '重试签到', notice: retryNotice }
        if (planState === 'review') return { badge: '待核对', tone: 'error', message: failMessage, canCheckin: false, inspect: true, primaryLabel: '待核对', notice: '' }
        return { badge: '需先处理', tone: 'error', message: failMessage, canCheckin: false, inspect: false, primaryLabel: '暂不可签到', notice: '' }
      }
      if (observation && observation.status === 'error') {
        return { badge: '状态未确认', tone: 'warn', message: observation.message || '读取官方签到状态失败，仍可尝试手动签到。', canCheckin: true, inspect: true, primaryLabel: '立即签到', notice: '' }
      }
      if (observation && observation.status === 'pending') {
        return { badge: '今日未签', tone: 'idle', message: observation.message || '官方活动显示今日尚未签到。', canCheckin: true, inspect: true, primaryLabel: '立即签到', notice: '' }
      }
      return { badge: '状态待核对', tone: 'idle', message: '尚未核对今日签到状态，可直接签到，或先只读核对官方活动。', canCheckin: true, inspect: true, primaryLabel: '立即签到', notice: '' }
    }
    function accountCheckinView(account, state) {
      const item = account && typeof account === 'object' ? account : {}
      return checkinView({
        ...(state || {}),
        account: account ? { id: item.id } : null,
        checkin: item.checkin || null,
        checkinCheck: item.checkinCheck || null,
        checkinPlan: item.checkinPlan || null,
      })
    }
    function checkinAllSummary(data, accounts) {
      const count = value => typeof value === 'number' && Number.isFinite(value) ? value : 0
      const succeeded = count(data && data.succeeded), failed = count(data && data.failed), skipped = count(data && data.skipped)
      const review = count(data && data.reviewCount), blocked = count(data && data.blockedCount)
      const results = data && Array.isArray(data.results) ? data.results : []
      let text = `全部签到完成：成功 ${succeeded} 个`
      if (skipped) text += `，无活动 ${skipped} 个`
      if (failed) {
        const first = results.find(item => item && item.ok === false)
        const account = first && Array.isArray(accounts) ? accounts.find(row => row && row.id === first.accountId) : null
        const label = account && account.label ? account.label : (first && first.accountId) || '未知账号'
        text += `，失败 ${failed} 个（${label}：${(first && (first.error || first.code)) || '签到失败'}）`
      }
      if (review) text += `，待核对 ${review} 个`
      if (blocked) text += `，暂不可签到 ${blocked} 个`
      return { tone: failed || review || blocked ? 'error' : 'ok', text }
    }
    function selectedProviderOf(projection) {
      const selected = projection && (projection.next || projection.lastUsed)
      return selected && typeof selected.provider === 'string' ? selected.provider : ''
    }
    function composerCreditsSnapshot(quota, error) {
      const available = quota && typeof quota.available === 'number' && Number.isFinite(quota.available) ? quota.available : null
      const valueText = available === null ? '—' : formatCredits(available)
      const parts = ['豆包工作实时积分']
      if (quota) {
        if (quota.planName) parts.push(`套餐：${quota.planName}`)
        if (available !== null) parts.push(`可用 ${formatCredits(available)} 积分`)
        if (typeof quota.expiringSoon === 'number' && Number.isFinite(quota.expiringSoon) && quota.expiringSoon > 0) {
          parts.push(`${formatCredits(quota.expiringSoon)} 积分将在 7 天内到期`)
        }
        if (quota.updatedAt) parts.push(`更新于 ${formatTime(quota.updatedAt)}`)
      } else if (!error) parts.push('正在读取积分余额…')
      if (error) parts.push(quota ? `刷新失败，显示上次余额：${error}` : `刷新失败：${error}`)
      return {
        valueText,
        title: parts.join(' · '),
        spoken: available === null ? '豆包工作积分余额暂不可用' : `豆包工作可用积分 ${formatCredits(available)}`,
      }
    }

    function createRequestError(message, status, code, payload) {
      const error = new Error(message)
      error.status = typeof status === 'number' ? status : 0
      error.code = typeof code === 'string' && code ? code : 'REQUEST_FAILED'
      if (payload !== undefined) error.payload = payload
      return error
    }
    async function request(path, body, signal) {
      const method = body === undefined ? 'GET' : 'POST'
      const init = { method, credentials: 'same-origin', headers: { accept: 'application/json' } }
      if (body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body) }
      if (signal) init.signal = signal
      let response
      try { response = await fetch(ROUTE + path, init) }
      catch (error) {
        if (error && error.name === 'AbortError') throw error
        throw createRequestError('无法连接插件服务，请确认「豆包工作桥」已启用后重试。', 0, 'NETWORK')
      }
      let payload
      try { payload = await response.json() }
      catch { throw createRequestError(`插件接口返回了无法解析的内容（HTTP ${response.status}）`, response.status, 'INVALID_RESPONSE') }
      const data = payload && typeof payload === 'object' ? payload : undefined
      if (!response.ok || !data || data.ok === false) {
        throw createRequestError(
          (data && (data.error || data.message)) || `请求失败（HTTP ${response.status}）`,
          response.status,
          (data && typeof data.code === 'string' && data.code) || (response.ok ? 'REQUEST_FAILED' : `HTTP_${response.status}`),
          data,
        )
      }
      return payload
    }

    function ComposerCredits() {
      const [quota, setQuota] = useState(null)
      const [error, setError] = useState('')
      useEffect(() => {
        let stopped = false
        let inFlight = false
        let timer = null
        const controller = new AbortController()
        const load = async () => {
          if (stopped || inFlight) return
          inFlight = true
          try {
            const data = await request('/quota', undefined, controller.signal)
            if (stopped) return
            setQuota(data.quota || null)
            setError('')
          } catch (failure) {
            if (stopped || (failure && failure.name === 'AbortError')) return
            setError(failure && failure.message ? failure.message : '积分读取失败')
          } finally {
            inFlight = false
          }
        }
        const schedule = () => {
          if (stopped) return
          timer = setTimeout(async () => {
            if (stopped) return
            if (typeof document === 'undefined' || document.visibilityState !== 'hidden') await load()
            schedule()
          }, COMPOSER_CREDITS_REFRESH_MS)
        }
        const refreshIfVisible = () => {
          if (typeof document === 'undefined' || document.visibilityState !== 'hidden') void load()
        }
        void load()
        schedule()
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', refreshIfVisible)
        if (typeof window !== 'undefined') window.addEventListener('focus', refreshIfVisible)
        return () => {
          stopped = true
          if (timer) clearTimeout(timer)
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', refreshIfVisible)
          if (typeof window !== 'undefined') window.removeEventListener('focus', refreshIfVisible)
          controller.abort()
        }
      }, [])
      const snapshot = composerCreditsSnapshot(quota, error)
      return h('span', {
        className: 'dw-composer-credits', title: snapshot.title, 'aria-label': snapshot.spoken,
        'data-state': error ? 'error' : quota ? 'ready' : 'loading',
      }, '豆包 · ', snapshot.valueText)
    }

    function ComposerCreditsGate(props) {
      const projection = props && typeof props.useProjection === 'function' ? props.useProjection('modelSelection') : undefined
      return selectedProviderOf(projection) === 'doubao' ? h(ComposerCredits) : null
    }

    function confirmationView(pending) {
      const verification = Boolean(pending) && pending.kind === 'verification'
      return {
        verification,
        aria: verification ? '豆包安全验证' : '豆包请求确认操作或授权',
        kicker: verification ? '豆包安全验证' : '豆包请求确认',
        note: verification ? '请先核对豆包官方页面；如出现安全验证，完成后再点击继续。点击后本轮会重新同步登录态并接着执行。' : '仅本次有效，不会记住授权。',
        busyLabel: verification ? '正在继续…' : '正在提交…',
      }
    }
    function confirmationQueue(pending) {
      const list = Array.isArray(pending) ? pending.filter(item => item && typeof item.id === 'string' && item.id) : []
      const first = list.length ? list[0] : null
      const rest = list.slice(1)
      if (!rest.length) return { first, count: list.length, queueNote: '' }
      const names = rest.slice(0, 3).map(item => typeof item.title === 'string' && item.title ? item.title : '豆包待确认请求')
      const more = rest.length > 3 ? ' 等' : ''
      return { first, count: list.length, queueNote: `另有 ${rest.length} 条待确认：${names.join('、')}${more}。处理当前请求后会依次显示。` }
    }
    function cloneModels(models) {
      return JSON.parse(JSON.stringify(Array.isArray(models) ? models : []))
    }
    function modelDraftFrom(state) {
      return {
        models: cloneModels(state && state.models),
        revision: state && state.modelRevision,
        accountId: state && state.account ? state.account.id : null,
      }
    }
    function modelForSave(model) {
      const integer = value => {
        if (typeof value === 'number') return value
        if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
          const parsed = Number(value.trim())
          return Number.isSafeInteger(parsed) ? parsed : value
        }
        return value
      }
      return { ...model, contextWindow: integer(model.contextWindow), maxTokens: integer(model.maxTokens) }
    }
    function moveModel(models, index, delta) {
      const next = models.slice()
      const target = index + delta
      if (index < 0 || index >= models.length || target < 0 || target >= models.length) return next
      const [moved] = next.splice(index, 1)
      next.splice(target, 0, moved)
      return next
    }
    function modelSourceText(source) {
      if (source === 'remote') return '官方目录'
      if (source === 'fallback') return '内置或补充'
      if (source === 'manual') return '手动配置'
      return '未知来源'
    }
    function modelTestCapabilities(model) {
      if (!model) return []
      if (model.id === 'image-gen') return [{ value: 'image-generation', label: '生图测试' }]
      const options = [{ value: 'text', label: '文本对话' }]
      if (model.reasoning) options.push({ value: 'reasoning', label: '思考' })
      if (model.images) options.push({ value: 'image-input', label: '图片输入' })
      return options
    }
    function defaultModelTestCapability(model) {
      const options = modelTestCapabilities(model)
      return options.length ? options[0].value : 'text'
    }
    function modelTestResultText(result) {
      if (!result || typeof result !== 'object') return '模型测试完成。'
      const ms = typeof result.latencyMs === 'number' && Number.isFinite(result.latencyMs) ? `（${Math.round(result.latencyMs)} ms）` : ''
      switch (result.capability) {
        case 'text': return `文本对话请求通过${ms}`
        case 'image-input': return `图片输入识别通过${ms}`
        case 'image-generation': {
          const count = Array.isArray(result.images) ? result.images.length : 0
          return `生图测试通过${count ? `，返回 ${count} 张图片` : ''}${ms}`
        }
        case 'reasoning': return result.reasoningVisible === true ? `思考测试通过，已收到可见思考内容${ms}` : `思考请求完成，未收到可见思考内容${ms}`
        default: return `模型测试通过${ms}`
      }
    }
    function timeoutDraftFrom(workTimeouts) {
      const source = workTimeouts || {}
      return {
        firstResponseSeconds: String(source.firstResponseSeconds ?? ''),
        idleSeconds: String(source.idleSeconds ?? ''),
        totalMinutes: String(source.totalMinutes ?? ''),
      }
    }
    function timeoutDraftDirty(draft, saved) {
      if (!draft || !saved) return false
      return ['firstResponseSeconds', 'idleSeconds', 'totalMinutes'].some(key => String(draft[key]) !== String(saved[key]))
    }
    function timeoutChangesFromDraft(draft) {
      const parse = value => {
        if (typeof value === 'number' && Number.isInteger(value)) return value
        if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
          const parsed = Number(value.trim())
          return Number.isSafeInteger(parsed) ? parsed : NaN
        }
        return NaN
      }
      return {
        firstResponseSeconds: parse(draft && draft.firstResponseSeconds),
        idleSeconds: parse(draft && draft.idleSeconds),
        totalMinutes: parse(draft && draft.totalMinutes),
      }
    }
    function validateTimeoutDraft(draft) {
      const changes = timeoutChangesFromDraft(draft)
      if (!Number.isInteger(changes.firstResponseSeconds) || changes.firstResponseSeconds < 1 || changes.firstResponseSeconds > 3600) return { ok: false, error: '首段响应超时须为 1–3600 之间的整数秒。' }
      if (!Number.isInteger(changes.idleSeconds) || changes.idleSeconds < 1 || changes.idleSeconds > 3600) return { ok: false, error: '空闲超时须为 1–3600 之间的整数秒。' }
      if (!Number.isInteger(changes.totalMinutes) || changes.totalMinutes < 1 || changes.totalMinutes > 240) return { ok: false, error: '单次任务总时限须为 1–240 之间的整数分钟。' }
      if (Math.max(changes.firstResponseSeconds, changes.idleSeconds) > changes.totalMinutes * 60) return { ok: false, error: '单次任务总时限不能短于首段响应或空闲超时。' }
      return { ok: true, changes }
    }
    function bridgeStatusLabel(code) {
      if (code === 'ready') return '签名桥连接正常'
      if (code === 'client-not-running') return '客户端未运行'
      if (code === 'debug-port-off') return '客户端未开启调试端口'
      if (code === 'port-foreign') return '调试端口被占用或页面未就绪'
      if (code === 'probe-failed') return '无法确认桥接状态'
      return code ? `未知状态（${code}）` : '尚未记录桥接检查'
    }
    function storageLabel(storage) {
      if (storage === 'local-owner-only-file-dpapi') return '仅本机账号可读（Windows DPAPI）'
      if (storage === 'local-owner-only-file-aes-gcm') return '仅本机账号可读（AES-GCM）'
      return storage ? String(storage) : '—'
    }
    function diagnosticLoginText(report) {
      const hasAccount = Boolean(report) && typeof report.accountCount === 'number' && report.accountCount > 0
      const state = report && report.loginState
      if (state === 'starting' || state === 'waiting') return '验证中'
      if (state === 'error') return '上次同步失败'
      if (state === 'cancelled') return '已取消'
      if (state === 'success') return '登录态已确认'
      return hasAccount ? '已保存登录态' : '空闲'
    }
    function diagnosticsRows(report) {
      if (!report || typeof report !== 'object') return []
      const bridge = report.bridge && typeof report.bridge === 'object' ? report.bridge : null
      const bridgeState = bridge && bridge.state && typeof bridge.state === 'object' ? bridge.state : bridge
      const bridgeText = bridgeState && bridgeState.code
        ? `${bridgeStatusLabel(bridgeState.code)}${typeof bridgeState.port === 'number' ? ` · 端口 ${bridgeState.port}` : ''}${bridge.checkedAt ? ` · ${formatTime(bridge.checkedAt)}` : ''}`
        : '尚未记录桥接检查'
      const sources = Array.isArray(report.catalogSource) ? report.catalogSource.filter(item => typeof item === 'string').join('、') : ''
      return [
        { label: '插件版本', value: [report.plugin, report.version].filter(Boolean).join(' ') || '—' },
        { label: '运行环境', value: [report.platform, report.runtime].filter(Boolean).join(' · ') || '—' },
        { label: '账号', value: `${typeof report.accountCount === 'number' ? report.accountCount : '—'} 个已保存`, sub: `登录态来源：${report.credentialSource === 'local-session' ? '本机会话' : '无'}` },
        { label: '请求调度', value: `${typeof report.pausedAccountCount === 'number' ? report.pausedAccountCount : '—'} 个暂停 · ${typeof report.coolingAccountCount === 'number' ? report.coolingAccountCount : '—'} 个冷却等待`, sub: `账号池：${typeof report.accountPoolCount === 'number' ? report.accountPoolCount : '—'} 个账号` },
        { label: '账号切换', value: report.accountSwitchSupported ? (report.autoSwitch ? '自动选择已开启' : '支持，未开启自动选择') : '当前不支持多账号切换' },
        { label: '工作模型', value: `${typeof report.enabledModelCount === 'number' ? report.enabledModelCount : '—'} / ${typeof report.modelCount === 'number' ? report.modelCount : '—'} 已启用`, sub: `目录来源：${sources || '—'}` },
        { label: '登录态', value: diagnosticLoginText(report) },
        { label: '存储保护', value: storageLabel(report.storage) },
        { label: '签名桥', value: bridgeText },
        { label: '工具执行', value: report.toolExecution === 'harness-declared-tools-only' ? '仅使用 Harness 声明的工具' : '由 Harness 管理' },
      ]
    }
    function askConfirm(message, confirmFn) {
      const ask = confirmFn || (typeof window !== 'undefined' && typeof window.confirm === 'function' ? window.confirm.bind(window) : null)
      return ask ? Boolean(ask(message)) : false
    }
    function backupFilename(date = new Date()) {
      const pad = value => String(value).padStart(2, '0')
      return `dsh-doubao-work-accounts-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}.json`
    }
    function accountRequestText(request) {
      if (!request || typeof request !== 'object') return ''
      if (request.state === 'paused') return `请求已暂停${request.code ? `（${request.code}）` : ''}`
      if (request.state === 'cooldown') return request.retryAt ? `请求冷却至 ${formatTime(request.retryAt)}` : '请求冷却中'
      return ''
    }
    function backupFileText(backup) {
      return JSON.stringify(backup, null, 2) + '\n'
    }
    function accountContextChanged(previous, next) {
      const previousId = previous && previous.account && previous.account.id ? previous.account.id : null
      const nextId = next && next.account && next.account.id ? next.account.id : null
      return !previous || previousId !== nextId
    }
    function accountSwitchWarning(accountId, activeId, unsavedModels) {
      return unsavedModels && accountId !== activeId ? '当前有未保存的模型修改，切换账号会放弃这些修改，继续吗？' : ''
    }
    function accountRemoveConfirmMessage(account, activeId, unsavedModels) {
      const extra = unsavedModels && account.id === activeId ? ' 当前有未保存的模型修改，移除当前账号会放弃这些修改。' : ''
      return `确定移除账号「${account.label}」吗？该账号的本地登录态、模型偏好和缓存数据将被清除；其他账号不受影响。${extra}`
    }
    function shouldResetModelDraft(previous, next, draft) {
      if (!draft || !Array.isArray(draft.models)) return true
      if (!previous || !next) return true
      const previousId = previous.account && previous.account.id ? previous.account.id : null
      const nextId = next.account && next.account.id ? next.account.id : null
      if (previousId !== nextId) return true
      const previousModels = Array.isArray(previous.models) ? previous.models : []
      return JSON.stringify(draft.models) === JSON.stringify(previousModels)
    }

    function ConfirmationDock(props) {
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
      const [pendingItems, setPendingItems] = useState([])
      const [busy, setBusy] = useState('')
      const [error, setError] = useState('')
      useEffect(() => {
        if (!sessionId) return undefined
        let stopped = false
        let inFlight = false
        let timer = null
        const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden'
        const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null } }
        const load = async () => {
          if (stopped || inFlight) return
          inFlight = true
          try {
            const data = await request('/confirmation?sessionId=' + encodeURIComponent(sessionId))
            if (stopped) return
            setPendingItems(Array.isArray(data.pending) ? data.pending.filter(item => item && typeof item.id === 'string' && item.id) : [])
          } catch {
            // Keep the current card across transient poll failures; the next poll retries.
          } finally {
            inFlight = false
          }
        }
        const schedule = delay => {
          clearTimer()
          if (stopped || !visible()) return
          timer = setTimeout(async () => {
            timer = null
            if (stopped || !visible()) return
            await load()
            if (!stopped) schedule(CONFIRMATION_POLL_MS)
          }, delay)
        }
        const onVisibility = () => {
          if (stopped) return
          if (visible()) schedule(0)
          else clearTimer()
        }
        setPendingItems([])
        setBusy('')
        setError('')
        void load()
        schedule(CONFIRMATION_POLL_MS)
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        return () => {
          stopped = true
          clearTimer()
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [sessionId])
      const queue = confirmationQueue(pendingItems)
      const pending = queue.first
      const pendingId = pending && pending.id
      useEffect(() => {
        // A queued request becomes the primary card after the previous answer;
        // reset the action state for every id change, not only when the queue empties.
        setBusy('')
        setError('')
      }, [pendingId])
      const answer = async (decision) => {
        if (!pending || busy) return
        setBusy(decision)
        setError('')
        try {
          await request('/confirmation/answer', { id: pending.id, decision })
          setPendingItems(prev => prev.filter(item => item.id !== pending.id))
        } catch (failure) {
          setError(failure && failure.message ? failure.message : '确认提交失败，请重试。')
          setBusy('')
        }
      }
      if (!pending) return null
      const title = typeof pending.title === 'string' && pending.title ? pending.title : '豆包请求你确认操作或授权'
      const detail = typeof pending.detail === 'string' && pending.detail ? pending.detail : ''
      const environment = typeof pending.environment === 'string' && pending.environment ? pending.environment : ''
      const allowLabel = typeof pending.allowLabel === 'string' && pending.allowLabel ? pending.allowLabel : '允许本次'
      const denyLabel = typeof pending.denyLabel === 'string' && pending.denyLabel ? pending.denyLabel : '拒绝'
      const view = confirmationView(pending)
      return h('div', { className: 'dw-confirm-wrap' + (view.verification ? ' verification' : ''), role: 'alertdialog', 'aria-label': view.aria },
        h('div', { className: 'dw-confirm-head' },
          h('div', { className: 'dw-confirm-icon', 'aria-hidden': true }, '!'),
          h('div', { className: 'dw-confirm-copy' },
            h('div', { className: 'dw-confirm-kicker' }, view.kicker),
            h('div', { className: 'dw-confirm-title' }, title),
            environment ? h('div', { className: 'dw-confirm-env' }, `操作环境：${environment}`) : null,
            detail ? h('div', { className: 'dw-confirm-detail' }, detail) : null,
          ),
        ),
        h('div', { className: 'dw-confirm-footer' },
          h('div', { className: 'dw-confirm-note' }, view.note),
          h('div', { className: 'dw-confirm-actions' },
            h('button', {
              type: 'button', className: 'dw-confirm-btn', disabled: Boolean(busy),
              onClick: () => { void answer('reject') },
            }, busy === 'reject' ? '正在提交…' : denyLabel),
            h('button', {
              type: 'button', className: 'dw-confirm-btn primary', disabled: Boolean(busy),
              onClick: () => { void answer('allow') },
            }, busy === 'allow' ? view.busyLabel : allowLabel),
          ),
        ),
        queue.count > 1 ? h('div', { className: 'dw-confirm-queue', role: 'status' }, queue.queueNote) : null,
        error ? h('div', { className: 'dw-confirm-error', role: 'alert' }, error) : null,
      )
    }

    function BrandIcon({ size = 20 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M12 3.2C6.9 3.2 3 6.55 3 10.7c0 2.16 1.08 4.08 2.82 5.42-.12.98-.5 1.9-1.18 2.7 1.6-.18 3-.68 4.06-1.46.98.25 2.1.4 3.3.4 5.1 0 9-3.35 9-7.06S17.1 3.2 12 3.2Z', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' }),
        h('circle', { cx: 8.6, cy: 10.8, r: 1.05, fill: 'currentColor' }),
        h('circle', { cx: 12.2, cy: 10.8, r: 1.05, fill: 'currentColor' }),
        h('circle', { cx: 15.8, cy: 10.8, r: 1.05, fill: 'currentColor' }),
      )
    }

    function Switch({ checked, onChange, label, disabled = false }) {
      return h('button', { type: 'button', className: 'dw-switch', role: 'switch', 'aria-checked': checked ? 'true' : 'false', 'aria-label': label, disabled, onClick: () => { if (!disabled) onChange(!checked) } })
    }

    function StatCard({ label, value, sub }) {
      return h('div', { className: 'dw-stat' },
        h('div', { className: 'dw-stat-label' }, label),
        h('div', { className: 'dw-stat-value', title: value }, value),
        h('div', { className: 'dw-stat-sub', title: sub }, sub),
      )
    }

    function Header({ state }) {
      const account = state && state.account
      const online = Boolean(account)
      const pill = !state ? '连接中' : online ? `已登录 · ${account.label}` : '未登录'
      return h('div', { className: 'dw-head' },
        h('div', { className: 'dw-logo' }, h(BrandIcon, { size: 24 })),
        h('div', { className: 'dw-head-copy' },
          h('h2', { className: 'dw-title' }, '豆包工作桥'),
          h('div', { className: 'dw-sub' }, '只提供豆包的工作模型能力 · 项目上下文与工具执行留在 Harness'),
        ),
        h('span', { className: 'dw-pill' + (online ? ' ok' : '') }, h('span', { className: 'dw-dot' }), pill),
      )
    }

    function Row({ title, desc, children }) {
      return h('div', { className: 'dw-row' },
        h('div', { className: 'dw-row-main' },
          h('div', { className: 'dw-row-title' }, title),
          h('div', { className: 'dw-row-desc' }, desc),
        ),
        h('div', { className: 'dw-row-ctrl' }, children),
      )
    }

    function ModelRow({ model, index, count, editing, dirty, busy, testResult, onToggle, onMove, onEdit, onChange, onTest }) {
      const capabilities = modelTestCapabilities(model)
      const [capability, setCapability] = useState(defaultModelTestCapability(model))
      useEffect(() => {
        if (!capabilities.some(option => option.value === capability)) setCapability(capabilities.length ? capabilities[0].value : 'text')
      }, [model.id, model.reasoning, model.images])
      const tags = []
      if (model.id === 'image-gen') tags.push(['生图', true])
      if (model.images) tags.push(['图片', true])
      if (model.reasoning) tags.push(['思考', false])
      if (model.tools) tags.push(['工具', false])
      if (model.subscriptionRequired) tags.push(['订阅专享', false])
      if (!model.enabled) tags.push(['已停用', false])
      const context = formatWindow(model.contextWindow)
      const multiplier = typeof model.multiplier === 'string' ? model.multiplier : ''
      const rowBusy = Boolean(busy)
      const testing = busy === `test:${model.id}`
      const update = patch => onChange(patch)
      const editor = editing ? h('div', { className: 'dw-model-editor' },
        h('div', { className: 'dw-form-grid' },
          h('label', { className: 'dw-field dw-field-wide' },
            h('span', null, '模型名称'),
            h('input', {
              className: 'dw-input', type: 'text', value: model.name ?? '', maxLength: 100, disabled: rowBusy,
              onChange: event => update({ name: event.target.value }),
            }),
          ),
          h('label', { className: 'dw-field' },
            h('span', null, '工作模型 Key'),
            h('input', {
              className: 'dw-input', type: 'text', value: model.modelItemKey ?? '', maxLength: 256, disabled: rowBusy,
              onChange: event => update({ modelItemKey: event.target.value }),
            }),
          ),
          h('label', { className: 'dw-field' },
            h('span', null, '上下文长度（tokens）'),
            h('input', {
              className: 'dw-input', type: 'text', inputMode: 'numeric', value: String(model.contextWindow ?? ''), disabled: rowBusy,
              onChange: event => update({ contextWindow: event.target.value }),
            }),
          ),
          h('label', { className: 'dw-field' },
            h('span', null, '输出上限（tokens）'),
            h('input', {
              className: 'dw-input', type: 'text', inputMode: 'numeric', value: String(model.maxTokens ?? ''), disabled: rowBusy,
              onChange: event => update({ maxTokens: event.target.value }),
            }),
          ),
          h('label', { className: 'dw-field' },
            h('span', null, '思考模式'),
            h('select', {
              className: 'dw-select', value: model.thinking ?? 'auto', disabled: rowBusy,
              onChange: event => update({ thinking: event.target.value }),
            },
              h('option', { value: 'auto' }, '自动'),
              h('option', { value: 'enabled' }, '开启'),
              h('option', { value: 'disabled' }, '关闭'),
            ),
          ),
          h('div', { className: 'dw-field dw-editor-switches' },
            h('div', { className: 'dw-check' },
              h('span', null, '允许图片输入'),
              h(Switch, {
                checked: Boolean(model.images), label: `${model.name} 图片输入`, disabled: rowBusy || model.id === 'image-gen',
                onChange: value => update({ images: value }),
              }),
            ),
            h('div', { className: 'dw-check' },
              h('span', null, '支持思考'),
              h(Switch, {
                checked: Boolean(model.reasoning), label: `${model.name} 支持思考`, disabled: rowBusy,
                onChange: value => update({ reasoning: value }),
              }),
            ),
            h('div', { className: 'dw-check' },
              h('span', null, '支持工具'),
              h(Switch, {
                checked: Boolean(model.tools), label: `${model.name} 支持工具`, disabled: rowBusy,
                onChange: value => update({ tools: value }),
              }),
            ),
          ),
        ),
        h('div', { className: 'dw-model-meta-line' }, `模型 ID：${model.id} · 来源：${modelSourceText(model.source)}${model.subscriptionRequired ? ' · 订阅专享' : ''}`),
        h('div', { className: 'dw-test-row' },
          h('label', { className: 'dw-test-pick' },
            h('span', null, '测试类型'),
            h('select', {
              className: 'dw-select', value: capability, disabled: rowBusy || dirty || !capabilities.length,
              'aria-label': `${model.name} 测试类型`,
              onChange: event => setCapability(event.target.value),
            }, capabilities.map(option => h('option', { key: option.value, value: option.value }, option.label))),
          ),
          h('button', {
            type: 'button', className: 'dw-btn', disabled: rowBusy || dirty || !capabilities.length,
            'aria-busy': testing, onClick: () => onTest(capability),
          }, testing ? '测试中…' : '运行测试'),
        ),
        h('div', { className: 'dw-test-hint' }, dirty
          ? '请先保存模型配置，再运行测试；测试会发起一次真实请求，可能消耗积分。'
          : '测试会发起一次真实请求，可能消耗积分。'),
        testResult && testResult.id === model.id
          ? h('div', { className: 'dw-inline-result ' + testResult.tone, role: 'status' }, testResult.text)
          : null,
      ) : null
      return h(React.Fragment, null,
        h('div', { className: 'dw-model' + (model.enabled ? '' : ' off') + (editing ? ' editing' : '') },
          h('span', { className: 'dw-status' + (model.enabled ? ' ok' : '') }),
          h('div', { className: 'dw-model-main' },
            h('div', { className: 'dw-model-name' }, model.name),
            h('div', { className: 'dw-tags' },
              multiplier ? h('span', { key: 'credit', className: 'dw-tag credit', title: '该模型的计费倍率' }, `倍率 ${multiplier}`) : null,
              tags.map(tag => h('span', { key: tag[0], className: 'dw-tag' + (tag[1] ? ' on' : '') }, tag[0])),
            ),
          ),
          model.id === 'image-gen' ? h('span', { className: 'dw-model-id' }, 'image-gen') : null,
          context ? h('span', { className: 'dw-model-meta' }, `${context} 上下文`) : null,
          h('div', { className: 'dw-model-actions' },
            h('button', {
              type: 'button', className: 'dw-icon-btn', 'aria-label': `上移 ${model.name}`, title: '上移',
              disabled: rowBusy || index === 0, onClick: () => onMove(-1),
            }, '↑'),
            h('button', {
              type: 'button', className: 'dw-icon-btn', 'aria-label': `下移 ${model.name}`, title: '下移',
              disabled: rowBusy || index === count - 1, onClick: () => onMove(1),
            }, '↓'),
            h('button', {
              type: 'button', className: 'dw-btn dw-btn-sm', 'aria-expanded': Boolean(editing),
              onClick: () => onEdit(!editing),
            }, editing ? '收起' : '编辑'),
            h(Switch, {
              checked: Boolean(model.enabled), label: `启用 ${model.name}`, disabled: rowBusy,
              onChange: value => onToggle(value),
            }),
          ),
        ),
        editor,
      )
    }

    function ActivityRow({ item }) {
      const title = item.title || ACTION_LABELS[item.action] || item.detail || item.action || '活动'
      const detail = item.title && item.detail && item.detail !== item.title ? item.detail : ''
      const who = item.accountLabel || ''
      return h('div', { className: 'dw-act' },
        h('span', { className: 'dw-status ' + (item.status === 'success' ? 'ok' : 'err') }),
        h('div', { className: 'dw-act-main' },
          h('div', { className: 'dw-act-title' }, title),
          detail || who ? h('div', { className: 'dw-act-detail' }, [who, detail].filter(Boolean).join(' · ')) : null,
        ),
        h('span', { className: 'dw-act-time' }, formatTime(item.time)),
      )
    }

    function CreditCard({ state, error, busy, refreshing, onRefresh }) {
      const quota = state.quota || null
      const windows = quota && Array.isArray(quota.windows) ? quota.windows : []
      const planName = quota && typeof quota.planName === 'string' ? quota.planName : ''
      const available = quota && typeof quota.available === 'number' && Number.isFinite(quota.available) ? quota.available : null
      const expiring = quota && typeof quota.expiringSoon === 'number' && Number.isFinite(quota.expiringSoon) && quota.expiringSoon > 0 ? quota.expiringSoon : null
      return h('section', { className: 'dw-card dw-credit', 'aria-label': '实时积分' },
        h('div', { className: 'dw-credit-head' },
          h('div', { className: 'dw-credit-main' },
            h('div', { className: 'dw-credit-label' },
              '实时积分',
              planName ? h('span', { className: 'dw-plan' }, planName) : null,
            ),
            h('div', { className: 'dw-credit-value' },
              available !== null
                ? h(React.Fragment, null,
                    h('span', { className: 'dw-credit-number' }, formatCredits(available)),
                    h('small', null, '积分可用'),
                  )
                : h('span', { className: 'dw-credit-wait' }, state.account ? '暂未获取积分' : '登录后显示积分'),
            ),
            h('div', { className: 'dw-credit-meta' },
              quota
                ? h('span', null, `更新于 ${formatTime(quota.updatedAt)}`)
                : h('span', null, state.account ? '等待从豆包读取积分余额' : '当前没有登录账号'),
              expiring !== null
                ? h('span', { className: 'dw-credit-expiring' }, `${formatCredits(expiring)} 积分将在 7 天内到期`)
                : null,
            ),
          ),
          h('div', { className: 'dw-credit-side' },
            h('span', { className: 'dw-live' }, h('span', { className: 'dw-live-dot' }), '每 30 秒自动刷新'),
            h('button', {
              type: 'button', className: 'dw-btn', disabled: Boolean(busy) || !state.account,
              'aria-busy': Boolean(refreshing), onClick: onRefresh,
            }, refreshing ? '刷新中…' : '刷新积分'),
          ),
        ),
        error ? h('div', { className: 'dw-credit-error', role: 'status' }, `积分刷新失败：${error}`) : null,
        windows.length
          ? h('div', { className: 'dw-credit-windows' }, windows.map((item, index) => {
              const view = quotaWindowView(item)
              return h('div', { key: `${view.name}-${index}`, className: 'dw-credit-window' },
                h('div', { className: 'dw-credit-window-head' },
                  h('span', { className: 'dw-credit-window-name', title: view.name }, view.name),
                  h('span', { className: 'dw-credit-window-val' }, view.value),
                ),
                view.sub ? h('div', { className: 'dw-credit-window-sub' }, view.sub) : null,
                view.percent !== null
                  ? h('div', {
                      className: 'dw-meter', role: 'progressbar', 'aria-label': `${view.name}剩余比例`,
                      'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(view.percent),
                    }, h('div', { className: 'dw-meter-fill', style: { width: `${view.percent}%` } }))
                  : null,
              )
            }))
          : h('div', { className: 'dw-credit-empty' }, quota
              ? '官方响应未返回额度明细窗口。'
              : (state.account ? '正在等待第一次积分读取结果。' : '登录豆包账号后这里会显示实时积分。')),
      )
    }

    function CheckinCard({ state, busy, error, onCheckin, onInspect, onCheckinAll, onToggleAuto }) {
      const view = checkinView(state)
      const accounts = Array.isArray(state.accounts) ? state.accounts : []
      const unavailableAction = !state.account || !state.checkinEnabled || !view.canCheckin
      const autoDisabled = !state.account || !state.checkinEnabled || Boolean(busy)
      return h('section', { className: 'dw-card dw-checkin', 'aria-label': '每日签到' },
        h('div', { className: 'dw-checkin-head' },
          h('div', { className: 'dw-checkin-title' },
            h('div', { className: 'dw-card-title' }, '每日签到'),
            h('div', { className: 'dw-card-sub' }, state.checkinToday ? `今日 ${state.checkinToday} · 按北京时间更新` : '按北京时间每日更新'),
          ),
          h('span', { className: 'dw-checkin-badge' + (view.tone === 'idle' ? '' : ` ${view.tone}`) }, view.badge),
        ),
        h('div', { className: 'dw-checkin-body' },
          h('div', { className: 'dw-checkin-message', 'data-tone': view.tone === 'error' ? 'error' : undefined, role: 'status' }, view.message),
          error ? h('div', { className: 'dw-checkin-error', role: 'alert' }, error) : null,
          view.notice ? h('div', { className: 'dw-checkin-notice' }, view.notice) : null,
          h('div', { className: 'dw-checkin-actions' },
            view.inspect ? h('button', {
              type: 'button', className: 'dw-btn', disabled: Boolean(busy), 'aria-busy': busy === 'status',
              title: '只读打开官方活动页核对今日签到，不提交领取', onClick: onInspect,
            }, busy === 'status' ? '核对中…' : '核对状态') : null,
            accounts.length > 1 ? h('button', {
              type: 'button', className: 'dw-btn', disabled: !state.checkinEnabled || Boolean(busy),
              'aria-busy': busy === 'checkin-all', onClick: onCheckinAll,
              title: `依次处理 ${accounts.length} 个已保存账号；已签到账号自动跳过，待核对或暂不可签到的账号不会重复提交`,
            }, busy === 'checkin-all' ? '全部签到中…' : `全部签到（${accounts.length}）`) : null,
            h('button', {
              type: 'button', className: 'dw-btn primary', disabled: unavailableAction || Boolean(busy),
              'aria-busy': busy === 'checkin', onClick: onCheckin,
            }, busy === 'checkin' ? '签到中…' : view.primaryLabel),
          ),
        ),
        h('div', { className: 'dw-checkin-auto' },
          h('div', { className: 'dw-checkin-auto-copy' },
            h('div', { className: 'dw-row-title' }, '每日自动签到'),
            h('div', { className: 'dw-row-desc' }, '开启后每天北京时间 09:00 起自动签到；插件启动或重新开启时会补签今日未完成的账号，已签到账号自动跳过。'),
          ),
          h(Switch, {
            checked: Boolean(state.autoCheckin), label: '每日自动签到', disabled: autoDisabled,
            onChange: onToggleAuto,
          }),
        ),
      )
    }

    function downloadBackupFile(backup, filename) {
      const url = URL.createObjectURL(new Blob([backupFileText(backup)], { type: 'application/json' }))
      try {
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        link.rel = 'noopener'
        document.body.appendChild(link)
        link.click()
        link.remove()
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    }

    function AccountsCard({ state, onState, onLoginSuccess = null, unsavedModels = false }) {
      const [busy, setBusy] = useState('')
      const [notice, setNotice] = useState(null)
      const [editingId, setEditingId] = useState(null)
      const [labelDraft, setLabelDraft] = useState('')
      const [login, setLogin] = useState(null)
      const [loginLabelDraft, setLoginLabelDraft] = useState('')
      const [loginBusy, setLoginBusy] = useState(false)
      const loginActive = Boolean(login && (login.state === 'starting' || login.state === 'waiting'))
      const alive = useRef(true)
      const fileInputRef = useRef(null)
      const loginActiveRef = useRef(false)
      const onLoginSuccessRef = useRef(null)
      onLoginSuccessRef.current = onLoginSuccess
      useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])
      useEffect(() => {
        let stopped = false
        let timer = null
        const check = async () => {
          try {
            const data = await request('/login/status')
            if (stopped || !alive.current) return
            const status = data && data.login ? data.login : data
            const wasActive = loginActiveRef.current
            const activeNow = Boolean(status && (status.state === 'starting' || status.state === 'waiting'))
            loginActiveRef.current = activeNow
            setLogin(status)
            if (activeNow) {
              timer = setTimeout(check, 1500)
            } else if (wasActive && status && status.state === 'success') {
              setLoginLabelDraft('')
              if (typeof onLoginSuccessRef.current === 'function') onLoginSuccessRef.current()
            }
          } catch {
            if (!stopped && loginActiveRef.current) timer = setTimeout(check, 3000)
          }
        }
        void check()
        return () => { stopped = true; if (timer) clearTimeout(timer) }
      }, [loginActive])
      const accounts = Array.isArray(state.accounts) ? state.accounts : []
      const activeId = state.account ? state.account.id : null
      const switchSupported = Boolean(state.accountSwitchSupported)
      const desktopSwitchSupported = Boolean(state.desktopAccountSwitchSupported)
      const autoSwitch = Boolean(state.autoSwitch)
      const poolIds = Array.isArray(state.accountPoolIds) ? state.accountPoolIds : []
      const fail = error => setNotice({ tone: 'error', text: error && error.message ? error.message : '账号操作失败，请重试。' })
      const applyState = data => {
        if (data && data.state) onState(data.state)
      }

      const activate = async (account, syncDesktop) => {
        if (busy) return
        const warning = accountSwitchWarning(account.id, activeId, unsavedModels)
        if (warning && !askConfirm(warning)) return
        if (syncDesktop) {
          if (!desktopSwitchSupported || !account.verified) return
          if (!askConfirm(`将在豆包客户端账号菜单中切换到「${account.label}」，客户端页面可能刷新。继续吗？`)) return
        }
        setBusy(`${syncDesktop ? 'sync' : 'activate'}:${account.id}`)
        setNotice(null)
        try {
          const data = await request('/accounts/activate', { id: account.id, ...(syncDesktop ? { syncDesktop: true } : {}) })
          if (!alive.current) return
          applyState(data)
          setNotice({
            tone: 'ok',
            text: syncDesktop ? `已切换到「${account.label}」并核对豆包客户端账号。` : `已将「${account.label}」设为当前账号。`,
          })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const beginRename = account => {
        if (busy) return
        setEditingId(account.id)
        setLabelDraft(account.label)
        setNotice(null)
      }

      const saveRename = async account => {
        if (busy) return
        const label = labelDraft.trim()
        if (!label) {
          setNotice({ tone: 'error', text: '账号名称不能为空。' })
          return
        }
        if (label === account.label) {
          setEditingId(null)
          return
        }
        setBusy(`rename:${account.id}`)
        setNotice(null)
        try {
          const data = await request('/accounts/save', { id: account.id, label })
          if (!alive.current) return
          applyState(data)
          setEditingId(null)
          setNotice({ tone: 'ok', text: `账号已改名为「${label}」。` })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const remove = async account => {
        if (busy) return
        if (!askConfirm(accountRemoveConfirmMessage(account, activeId, unsavedModels))) return
        setBusy(`remove:${account.id}`)
        setNotice(null)
        try {
          const data = await request('/accounts/remove', { id: account.id })
          if (!alive.current) return
          applyState(data)
          if (editingId === account.id) setEditingId(null)
          setNotice({ tone: 'ok', text: `已移除账号「${account.label}」。` })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const toggleAutoSwitch = async enabled => {
        if (busy || !switchSupported) return
        setBusy('auto')
        setNotice(null)
        try {
          const data = await request('/accounts/auto-switch', { enabled })
          if (!alive.current) return
          applyState(data)
          setNotice({ tone: 'ok', text: enabled ? '已开启自动选择账号。' : '已关闭自动选择账号。' })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const togglePool = async (account, checked) => {
        if (busy || !switchSupported) return
        const next = checked ? [...new Set([...poolIds, account.id])] : poolIds.filter(id => id !== account.id)
        if (autoSwitch && !next.length) {
          setNotice({ tone: 'error', text: '自动选择开启时至少保留一个入池账号。' })
          return
        }
        setBusy('pool')
        setNotice(null)
        try {
          const data = await request('/accounts/auto-switch', { accountIds: next })
          if (!alive.current) return
          applyState(data)
          setNotice({ tone: 'ok', text: '已更新参与自动选择的账号。' })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const exportBackup = async () => {
        if (busy || !accounts.length) return
        setBusy('export')
        setNotice(null)
        try {
          const data = await request('/accounts/export', {})
          if (!alive.current) return
          if (!data.backup) throw new Error('导出结果缺少备份内容。')
          downloadBackupFile(data.backup, backupFilename(new Date()))
          setNotice({ tone: 'ok', text: `已导出 ${accounts.length} 个账号的备份文件（含登录 Cookie，请妥善保管，不要分享）。` })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const chooseImportFile = () => {
        if (busy || !fileInputRef.current) return
        fileInputRef.current.click()
      }

      const startLogin = async () => {
        if (busy || loginBusy || loginActive) return
        if (unsavedModels && !askConfirm('当前有未保存的模型修改，添加账号并切换到新账号会放弃这些修改，继续吗？')) return
        setLoginBusy(true)
        setNotice(null)
        try {
          const label = loginLabelDraft.trim()
          const data = await request('/login/start', label ? { label } : {})
          if (!alive.current) return
          const status = data && data.login ? data.login : data
          loginActiveRef.current = Boolean(status && (status.state === 'starting' || status.state === 'waiting'))
          setLogin(status)
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setLoginBusy(false)
        }
      }

      const cancelLogin = async () => {
        if (busy || loginBusy || !loginActive) return
        setLoginBusy(true)
        setNotice(null)
        try {
          const data = await request('/login/cancel', {})
          if (!alive.current) return
          const status = data && data.login ? data.login : data
          loginActiveRef.current = Boolean(status && (status.state === 'starting' || status.state === 'waiting'))
          setLogin(status)
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setLoginBusy(false)
        }
      }

      const runAccountCheckin = async (account, kind) => {
        if (busy || !state.checkinEnabled) return
        const label = account.label || '该账号'
        setBusy(`${kind}:${account.id}`)
        setNotice(null)
        try {
          const data = kind === 'status' ? await request('/checkin/status', { id: account.id }) : await request('/checkin', { id: account.id })
          if (!alive.current) return
          applyState(data)
          if (kind === 'status') {
            const observation = data.checkinCheck || null
            if (observation && observation.status === 'error') {
              setNotice({ tone: 'error', text: `「${label}」核对失败：${observation.message || '请稍后重试。'}` })
            } else {
              let text = `「${label}」今日签到状态已更新。`
              if (data.confirmedPending) text = `「${label}」官方活动已确认今日尚未签到，可以签到或重试。`
              else if (observation && observation.status === 'already') text = `「${label}」官方活动已确认今日已签到。`
              else if (observation && observation.status === 'unavailable') text = `「${label}」当前暂无可领取的签到活动。`
              setNotice({ tone: 'ok', text })
            }
          } else {
            const status = data.checkin || null
            let text = `「${label}」签到状态已更新。`
            if (status && status.status === 'success') {
              text = typeof status.reward === 'number' && Number.isFinite(status.reward)
                ? `「${label}」签到成功，获得 ${formatCredits(status.reward)} 积分。`
                : `「${label}」签到成功。`
            } else if (status && status.status === 'already') text = `「${label}」今日已签到，无需重复领取。`
            else if (status && status.status === 'unavailable') text = `「${label}」暂无可领取的签到活动。`
            setNotice({ tone: 'ok', text })
          }
        } catch (error) {
          if (!alive.current) return
          const message = error && error.message ? error.message : (kind === 'status' ? '核对今日签到状态失败' : '签到失败')
          setNotice({ tone: 'error', text: `「${label}」${message}` })
          try {
            const latest = await request('/state')
            if (alive.current) onState(latest)
          } catch { /* keep the last known snapshot */ }
        } finally {
          if (alive.current) setBusy('')
        }
      }

      const importBackup = async event => {
        const file = event.target.files && event.target.files[0]
        event.target.value = ''
        if (!file || busy) return
        if (file.size > 2 * 1024 * 1024 + 64 * 1024) {
          setNotice({ tone: 'error', text: '备份文件超过 2 MiB 上限，请缩小或分批导入。' })
          return
        }
        let parsed
        try {
          parsed = JSON.parse(await file.text())
        } catch {
          if (alive.current) setNotice({ tone: 'error', text: '备份文件不是有效的 JSON。' })
          return
        }
        if (!alive.current) return
        const backup = parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.backup && typeof parsed.backup === 'object' ? parsed.backup : parsed
        const count = backup && Array.isArray(backup.accounts) ? backup.accounts.length : 0
        if (!count) {
          setNotice({ tone: 'error', text: '备份文件中没有可导入的账号，请确认文件格式。' })
          return
        }
        if (!askConfirm(`导入备份将逐一验证 ${count} 个账号的登录会话，并新增或更新对应账号，可能覆盖同账号已保存的登录态。继续吗？`)) return
        setBusy('import')
        setNotice(null)
        try {
          const data = await request('/accounts/import-file', { backup })
          if (!alive.current) return
          applyState(data)
          const added = typeof data.added === 'number' ? data.added : 0
          const updated = typeof data.updated === 'number' ? data.updated : 0
          const failed = typeof data.failed === 'number' ? data.failed : 0
          let text = `导入完成：新增 ${added} 个，更新 ${updated} 个${failed ? `，失败 ${failed} 个` : ''}。`
          const firstFailure = Array.isArray(data.results) ? data.results.find(item => item && item.ok === false) : null
          if (firstFailure) text += ` 首个失败：${firstFailure.label || '未命名账号'}（${firstFailure.error || firstFailure.code || '验证失败'}）`
          setNotice({ tone: failed ? 'error' : 'ok', text })
        } catch (error) {
          if (alive.current) fail(error)
        } finally {
          if (alive.current) setBusy('')
        }
      }

      return h('section', { className: 'dw-card', 'aria-label': '账号管理' },
        h('div', { className: 'dw-card-head' },
          h('div', { className: 'dw-card-title' }, '账号'),
          h('div', { className: 'dw-card-sub' }, '切换、改名、移除与备份；备份文件包含登录 Cookie，请妥善保管'),
          h('div', { className: 'dw-diag-actions' },
            h('button', {
              type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy) || !accounts.length, 'aria-busy': busy === 'export',
              onClick: () => { void exportBackup() },
            }, busy === 'export' ? '导出中…' : '导出备份'),
            h('button', {
              type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy), 'aria-busy': busy === 'import',
              onClick: chooseImportFile,
            }, busy === 'import' ? '正在验证导入…' : '导入备份'),
            h('input', {
              ref: fileInputRef, type: 'file', accept: '.json,application/json', style: { display: 'none' },
              'aria-label': '选择账号备份文件', onChange: event => { void importBackup(event) },
            }),
          ),
        ),
        notice ? h('div', { className: 'dw-section-notice ' + notice.tone, role: notice.tone === 'error' ? 'alert' : 'status' }, notice.text) : null,
        h('div', { className: 'dw-rows' },
          h('div', { className: 'dw-row' },
            h('div', { className: 'dw-row-main' },
              h('div', { className: 'dw-row-title' }, '添加账号'),
              h('div', { className: 'dw-row-desc' }, '通过独立浏览器登录豆包账号；成功后自动保存会话并设为当前账号。'),
            ),
          ),
          h('div', { className: 'dw-account-rename' },
            h('input', {
              className: 'dw-input', type: 'text', maxLength: 80, value: loginLabelDraft,
              placeholder: '账号名称（可选）', 'aria-label': '新账号名称',
              disabled: Boolean(busy) || loginBusy || loginActive,
              onChange: event => setLoginLabelDraft(event.target.value),
              onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); void startLogin() } },
            }),
            loginActive
              ? h('button', {
                  type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy) || loginBusy, 'aria-busy': loginBusy,
                  onClick: () => { void cancelLogin() },
                }, '取消登录')
              : h('button', {
                  type: 'button', className: 'dw-btn dw-btn-sm primary', disabled: Boolean(busy) || loginBusy, 'aria-busy': loginBusy,
                  onClick: () => { void startLogin() },
                }, loginBusy ? '正在打开…' : '打开登录浏览器'),
          ),
          loginActive
            ? h('div', { className: 'dw-hint', role: 'status' }, login.message || '请在打开的浏览器中完成豆包登录，登录成功后会自动保存账号。')
            : login && login.state === 'error'
              ? h('div', { className: 'dw-section-notice error', role: 'alert' }, login.message || '浏览器登录失败，请重试。')
              : login && login.state === 'success'
                ? h('div', { className: 'dw-section-notice ok', role: 'status' }, login.accountName ? `已添加账号「${login.accountName}」。` : (login.message || '豆包账号已登录并保存。'))
                : login && login.state === 'cancelled' && login.message
                  ? h('div', { className: 'dw-hint', role: 'status' }, login.message)
                  : null,
        ),
        h('div', { className: 'dw-rows' },
          h('div', { className: 'dw-row' },
            h('div', { className: 'dw-row-main' },
              h('div', { className: 'dw-row-title' }, '自动选择账号'),
              h('div', { className: 'dw-row-desc' }, switchSupported
                ? '当前账号额度不足或被限流时，自动切换到入池的备用账号。'
                : (state.accountSwitchUnsupportedReason || '当前连接不支持自动选择账号，请手动切换。')),
            ),
            h('div', { className: 'dw-row-ctrl' },
              h(Switch, {
                checked: autoSwitch, label: '自动选择账号', disabled: Boolean(busy) || !switchSupported || !accounts.length,
                onChange: value => { void toggleAutoSwitch(value) },
              }),
            ),
          ),
        ),
        switchSupported && accounts.length
          ? h('div', { className: 'dw-account-pool' }, accounts.map(account => {
              const checked = poolIds.includes(account.id)
              const lastLocked = autoSwitch && checked && poolIds.length <= 1
              return h('label', { key: account.id, className: 'dw-pool-item', title: lastLocked ? '自动选择开启时至少保留一个入池账号' : undefined },
                h('input', {
                  type: 'checkbox', checked, disabled: Boolean(busy) || lastLocked,
                  'aria-label': `账号池：${account.label}`,
                  onChange: event => { void togglePool(account, event.target.checked) },
                }),
                h('span', null, account.label),
                h('span', { className: 'dw-pool-note' }, lastLocked ? '至少保留一个' : (checked ? '参与自动选择' : '未参与')),
              )
            }))
          : (!switchSupported && accounts.length ? h('div', { className: 'dw-account-pool-note' }, '参与账号池（当前连接不可用）') : null),
        accounts.length
          ? h('div', { className: 'dw-account-list' }, accounts.map(account => {
              const isActive = account.id === activeId
              const requestText = accountRequestText(account.request)
              const editing = editingId === account.id
              const checkin = state.checkinEnabled ? accountCheckinView(account, state) : null
              return h('div', { key: account.id, className: 'dw-account' + (isActive ? ' active' : '') },
                h('div', { className: 'dw-account-main' },
                  h('div', { className: 'dw-account-name' },
                    account.label,
                    isActive ? h('span', { className: 'dw-tag on' }, '当前') : null,
                    !account.verified ? h('span', { className: 'dw-tag warn' }, '未验证身份') : null,
                    checkin ? h('span', { className: 'dw-checkin-badge' + (checkin.tone === 'idle' ? '' : ` ${checkin.tone}`), title: checkin.message }, checkin.badge) : null,
                  ),
                  h('div', { className: 'dw-account-meta' },
                    [sourceLabel(account.source), account.capturedAt ? `同步于 ${formatTime(account.capturedAt)}` : '', requestText].filter(Boolean).join(' · '),
                  ),
                  editing ? h('div', { className: 'dw-account-rename' },
                    h('input', {
                      className: 'dw-input', type: 'text', maxLength: 80, value: labelDraft, disabled: Boolean(busy),
                      'aria-label': `${account.label} 新名称`,
                      onChange: event => setLabelDraft(event.target.value),
                      onKeyDown: event => {
                        if (event.key === 'Enter') { event.preventDefault(); void saveRename(account) }
                        if (event.key === 'Escape') setEditingId(null)
                      },
                    }),
                    h('button', {
                      type: 'button', className: 'dw-btn dw-btn-sm primary', disabled: Boolean(busy) || !labelDraft.trim(),
                      onClick: () => { void saveRename(account) },
                    }, busy === `rename:${account.id}` ? '保存中…' : '保存名称'),
                    h('button', {
                      type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy),
                      onClick: () => setEditingId(null),
                    }, '取消'),
                  ) : null,
                ),
                h('div', { className: 'dw-account-actions' },
                  !isActive ? h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy), 'aria-busy': busy === `activate:${account.id}`,
                    onClick: () => { void activate(account, false) },
                  }, busy === `activate:${account.id}` ? '切换中…' : '设为当前') : null,
                  desktopSwitchSupported ? h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy) || !account.verified,
                    title: account.verified ? undefined : '缺少已验证身份，请重新登录后再同步',
                    'aria-busy': busy === `sync:${account.id}`,
                    onClick: () => { void activate(account, true) },
                  }, busy === `sync:${account.id}` ? '同步中…' : '同步到豆包') : null,
                  checkin ? h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy) || !checkin.canCheckin,
                    'aria-busy': busy === `checkin:${account.id}`, title: checkin.message,
                    onClick: () => { void runAccountCheckin(account, 'checkin') },
                  }, busy === `checkin:${account.id}` ? '签到中…' : checkin.primaryLabel) : null,
                  checkin ? h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy),
                    'aria-busy': busy === `status:${account.id}`,
                    title: '只读打开官方活动页核对今日签到，不提交领取',
                    onClick: () => { void runAccountCheckin(account, 'status') },
                  }, busy === `status:${account.id}` ? '核对中…' : '核对') : null,
                  !editing ? h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy),
                    onClick: () => beginRename(account),
                  }, '改名') : null,
                  h('button', {
                    type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(busy), 'aria-busy': busy === `remove:${account.id}`,
                    onClick: () => { void remove(account) },
                  }, busy === `remove:${account.id}` ? '移除中…' : '移除'),
                ),
              )
            }))
          : h('div', { className: 'dw-empty' }, '还没有账号。请先在豆包客户端登录并同步，或导入账号备份。'),
        h('div', { className: 'dw-card-foot' },
          h('span', { className: 'dw-foot-note' }, accounts.length
            ? `共 ${accounts.length} 个账号${activeId ? ' · 可在上方切换当前账号' : ''}`
            : '备份文件包含登录 Cookie，导入时会逐一验证会话'),
        ),
      )
    }

    function SettingsPage() {
      const [state, setState] = useState(null)
      const [draft, setDraft] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState('')
      const [notice, setNotice] = useState(null)
      const [saving, setSaving] = useState(false)
      const [refreshing, setRefreshing] = useState(false)
      const [quotaError, setQuotaError] = useState('')
      const [quotaPending, setQuotaPending] = useState(false)
      const [quotaRefreshing, setQuotaRefreshing] = useState(false)
      const [checkinAction, setCheckinAction] = useState(null)
      const [checkinError, setCheckinError] = useState('')
      const [modelDraft, setModelDraft] = useState(null)
      const [modelEditingId, setModelEditingId] = useState(null)
      const [modelBusy, setModelBusy] = useState('')
      const [modelNotice, setModelNotice] = useState(null)
      const [modelConflict, setModelConflict] = useState(false)
      const [lastModelTest, setLastModelTest] = useState(null)
      const [timeoutDraft, setTimeoutDraft] = useState(null)
      const [timeoutBusy, setTimeoutBusy] = useState(false)
      const [timeoutNotice, setTimeoutNotice] = useState(null)
      const [timeoutConflict, setTimeoutConflict] = useState(false)
      const [showDiagnostics, setShowDiagnostics] = useState(false)
      const [diagnostics, setDiagnostics] = useState(null)
      const [diagnosticsBusy, setDiagnosticsBusy] = useState(false)
      const [diagnosticsError, setDiagnosticsError] = useState('')
      const [activityBusy, setActivityBusy] = useState(false)
      const alive = useRef(true)
      const quotaSeq = useRef(0)
      const quotaPendingRef = useRef(null)
      const manualQuotaSeq = useRef(0)
      const activeAccountId = state && state.account ? state.account.id : null
      const activeAccountRef = useRef(null)
      const stateRef = useRef(null)
      const modelDraftRef = useRef(null)
      const loginRefreshTimer = useRef(null)
      stateRef.current = state
      modelDraftRef.current = modelDraft

      useEffect(() => {
        activeAccountRef.current = activeAccountId
        setQuotaError('')
      }, [activeAccountId])

      const load = useCallback(async () => {
        setLoading(true)
        setLoadError('')
        setQuotaError('')
        setCheckinError('')
        try {
          const data = await request('/state')
          if (!alive.current) return
          setState(data)
          setDraft(data.settings)
          setModelDraft(modelDraftFrom(data))
          setModelEditingId(null)
          setModelNotice(null)
          setModelConflict(false)
          setLastModelTest(null)
          setTimeoutDraft(timeoutDraftFrom(data.workTimeouts))
          setTimeoutNotice(null)
          setTimeoutConflict(false)
        } catch (error) {
          if (alive.current) setLoadError(error.message || '读取状态失败')
        } finally {
          if (alive.current) setLoading(false)
        }
      }, [])

      const refreshQuota = useCallback(async force => {
        const accountId = activeAccountRef.current
        if (!accountId || quotaPendingRef.current === accountId) return false
        quotaPendingRef.current = accountId
        const sequence = ++quotaSeq.current
        if (force) manualQuotaSeq.current = sequence
        setQuotaPending(true)
        if (force) setQuotaRefreshing(true)
        try {
          const data = await request(force ? '/quota/refresh' : '/quota', force ? {} : undefined)
          if (!alive.current || sequence !== quotaSeq.current) return false
          if (activeAccountRef.current !== accountId || data.accountId !== accountId) return false
          setQuotaError('')
          setState(prev => prev && prev.account && prev.account.id === accountId ? { ...prev, quota: data.quota || null } : prev)
          return true
        } catch (error) {
          if (!alive.current || sequence !== quotaSeq.current) return false
          if (error && error.name === 'AbortError') return false
          if (activeAccountRef.current === accountId) setQuotaError(error && error.message ? error.message : '刷新积分失败')
          return false
        } finally {
          if (manualQuotaSeq.current === sequence) {
            manualQuotaSeq.current = 0
            if (alive.current) setQuotaRefreshing(false)
          }
          if (sequence === quotaSeq.current) {
            if (quotaPendingRef.current === accountId) quotaPendingRef.current = null
            if (alive.current) setQuotaPending(false)
          }
        }
      }, [])

      const refreshSnapshot = useCallback(async () => {
        try {
          const latest = await request('/state')
          if (!alive.current) return null
          const previous = stateRef.current
          let nextState = latest
          if (previous) {
            const previousTime = previous.quota ? Date.parse(previous.quota.updatedAt) : NaN
            const latestTime = latest.quota ? Date.parse(latest.quota.updatedAt) : NaN
            if (previous.account && latest.account && previous.account.id === latest.account.id
              && Number.isFinite(previousTime) && (!Number.isFinite(latestTime) || previousTime > latestTime)) {
              nextState = { ...latest, quota: previous.quota }
            }
          }
          stateRef.current = nextState
          activeAccountRef.current = nextState.account ? nextState.account.id : null
          setState(nextState)
          const previousId = previous && previous.account ? previous.account.id : null
          const nextId = nextState.account ? nextState.account.id : null
          const modelsChanged = JSON.stringify(previous && Array.isArray(previous.models) ? previous.models : []) !== JSON.stringify(Array.isArray(nextState.models) ? nextState.models : [])
          if (shouldResetModelDraft(previous, nextState, modelDraftRef.current) && (previousId !== nextId || modelsChanged)) {
            setModelDraft(modelDraftFrom(nextState))
            setModelEditingId(null)
            setModelNotice(null)
            setModelConflict(false)
            setLastModelTest(null)
          }
          return nextState
        } catch { return null /* keep the last known snapshot */ }
      }, [])

      useEffect(() => {
        alive.current = true
        load()
        return () => {
          alive.current = false
          if (loginRefreshTimer.current) clearTimeout(loginRefreshTimer.current)
        }
      }, [load])

      useEffect(() => {
        if (!activeAccountId) return undefined
        let stopped = false
        let timer = null
        const schedule = () => {
          if (stopped) return
          timer = setTimeout(async () => {
            if (stopped) return
            if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
              await refreshQuota(false)
              if (!stopped) await refreshSnapshot()
            }
            if (!stopped) schedule()
          }, 30000)
        }
        void refreshQuota(false)
        schedule()
        const onVisibility = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'hidden') return
          void refreshQuota(false)
        }
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
        return () => {
          stopped = true
          if (timer) clearTimeout(timer)
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [activeAccountId, refreshQuota, refreshSnapshot])

      const updateDraft = patch => {
        setDraft(prev => prev ? { ...prev, ...patch } : prev)
        setNotice(null)
      }
      const updateBurst = (key, raw) => {
        setDraft(prev => prev ? { ...prev, requestBurst: { ...(prev.requestBurst ?? {}), [key]: raw } } : prev)
        setNotice(null)
      }

      const dirty = Boolean(draft && state && (draft.transport !== state.settings.transport || draft.enableImages !== state.settings.enableImages || draft.autoRestartRunning !== state.settings.autoRestartRunning || burstDraftDirty(draft.requestBurst, state.settings.requestBurst)))
      const modelsDirty = Boolean(modelDraft && state && JSON.stringify(modelDraft.models) !== JSON.stringify(Array.isArray(state.models) ? state.models : []))
      const timeoutDirty = Boolean(state && timeoutDraft && timeoutDraftDirty(timeoutDraft, state.workTimeouts))

      const save = async () => {
        if (!draft || saving) return
        setSaving(true)
        setNotice(null)
        try {
          const burstError = validateBurstDraft(draft.requestBurst)
          if (burstError) {
            setNotice({ tone: 'error', text: burstError })
            return
          }
          const data = await request('/settings', { transport: draft.transport, enableImages: draft.enableImages, autoRestartRunning: draft.autoRestartRunning, requestBurst: burstDraftPayload(draft.requestBurst) })
          if (!alive.current) return
          setState(data.state)
          setDraft(data.state.settings)
          setNotice({ tone: 'ok', text: '设置已保存并立即生效。' })
        } catch (error) {
          if (alive.current) setNotice({ tone: 'error', text: error.message || '保存设置失败' })
        } finally {
          if (alive.current) setSaving(false)
        }
      }

      const refresh = async () => {
        if (refreshing) return
        if ((dirty || modelsDirty || timeoutDirty)
          && !askConfirm('重新同步会刷新登录态、模型目录和设置，并覆盖未保存的修改，继续吗？')) return
        setRefreshing(true)
        setNotice(null)
        try {
          const data = await request('/refresh', {})
          if (!alive.current) return
          setState(data)
          setDraft(data.settings)
          setModelDraft(modelDraftFrom(data))
          setModelEditingId(null)
          setModelNotice(null)
          setModelConflict(false)
          setLastModelTest(null)
          setTimeoutDraft(timeoutDraftFrom(data.workTimeouts))
          setTimeoutNotice(null)
          setTimeoutConflict(false)
          activeAccountRef.current = data.account ? data.account.id : null
          if (data.account) void refreshQuota(false)
          setNotice({ tone: 'ok', text: '已重新同步登录态并刷新模型目录。' })
        } catch (error) {
          if (!alive.current) return
          const message = error.message || '重新同步失败'
          try {
            const latest = await request('/state')
            if (alive.current) { setState(latest); setDraft(latest.settings) }
          } catch { /* keep the last known snapshot */ }
          if (alive.current) setNotice({ tone: 'error', text: message })
        } finally {
          if (alive.current) setRefreshing(false)
        }
      }

      const checkinNow = async () => {
        if (checkinAction) return
        setCheckinAction('checkin')
        setCheckinError('')
        setNotice(null)
        try {
          const data = await request('/checkin', {})
          if (!alive.current) return
          setState(data.state)
          const status = data.checkin || (data.state && data.state.checkin)
          let text = '签到状态已更新。'
          if (status && status.status === 'success') {
            text = typeof status.reward === 'number' && Number.isFinite(status.reward)
              ? `签到成功，获得 ${formatCredits(status.reward)} 积分。`
              : '签到成功。'
          } else if (status && status.status === 'already') text = '今日已签到，无需重复领取。'
          else if (status && status.status === 'unavailable') text = '当前账号暂无可领取的签到活动。'
          setNotice({ tone: 'ok', text })
        } catch (error) {
          if (!alive.current) return
          const message = error && error.message ? error.message : '签到失败'
          try {
            const latest = await request('/state')
            if (alive.current) setState(latest)
          } catch { /* keep the last known snapshot */ }
          if (alive.current) setCheckinError(message)
        } finally {
          if (alive.current) setCheckinAction(null)
        }
      }

      const inspectCheckin = async () => {
        if (checkinAction) return
        setCheckinAction('status')
        setCheckinError('')
        setNotice(null)
        try {
          const data = await request('/checkin/status', {})
          if (!alive.current) return
          setState(data.state)
          const observation = data.state && data.state.checkinCheck
          if (observation && observation.status === 'error') {
            setCheckinError(observation.message || '核对今日签到状态失败')
          } else {
            let text = data.confirmedPending ? '官方活动已确认今日尚未签到，可以手动重试。' : '今日签到状态已更新。'
            if (observation && observation.status === 'already') text = '官方活动已确认今日已签到。'
            else if (observation && observation.status === 'unavailable') text = '当前账号暂无可领取的签到活动。'
            setNotice({ tone: 'ok', text })
          }
        } catch (error) {
          if (!alive.current) return
          setCheckinError(error && error.message ? error.message : '核对今日签到状态失败')
        } finally {
          if (alive.current) setCheckinAction(null)
        }
      }

      const checkinAllNow = async () => {
        if (checkinAction) return
        setCheckinAction('checkin-all')
        setCheckinError('')
        setNotice(null)
        try {
          const data = await request('/checkin/all', {})
          if (!alive.current) return
          if (data && data.state) applyAccountState(data.state)
          const accounts = data && data.state && Array.isArray(data.state.accounts) ? data.state.accounts : (state && Array.isArray(state.accounts) ? state.accounts : [])
          setNotice(checkinAllSummary(data, accounts))
        } catch (error) {
          if (!alive.current) return
          const message = error && error.message ? error.message : '全部签到失败'
          try {
            const latest = await request('/state')
            if (alive.current && latest) applyAccountState(latest)
          } catch { /* keep the last known snapshot */ }
          if (alive.current) setCheckinError(message)
        } finally {
          if (alive.current) setCheckinAction(null)
        }
      }

      const toggleAutoCheckin = async enabled => {
        if (checkinAction) return
        setCheckinAction('auto')
        setCheckinError('')
        setNotice(null)
        try {
          const data = await request('/checkin/settings', { enabled })
          if (!alive.current) return
          setState(data.state)
          setNotice({
            tone: 'ok',
            text: enabled
              ? '已开启每日自动签到；每天北京时间 09:00 起自动执行，状态约每 30 秒刷新。'
              : '已关闭每日自动签到。',
          })
          if (enabled) setTimeout(() => { if (alive.current) void refreshSnapshot() }, 2500)
        } catch (error) {
          if (alive.current) setCheckinError(error && error.message ? error.message : '保存自动签到开关失败')
        } finally {
          if (alive.current) setCheckinAction(null)
        }
      }

      const editModel = (id, patch) => {
        setModelDraft(prev => prev
          ? { ...prev, models: prev.models.map(model => model.id === id ? { ...model, ...patch } : model) }
          : prev)
        setLastModelTest(prev => prev && prev.id === id ? null : prev)
        setModelNotice(null)
        setModelConflict(false)
      }

      const moveModelBy = (index, delta) => {
        setModelDraft(prev => prev ? { ...prev, models: moveModel(prev.models, index, delta) } : prev)
        setModelNotice(null)
        setModelConflict(false)
      }

      const discardModelDraft = () => {
        setModelDraft(modelDraftFrom(state))
        setLastModelTest(null)
        setModelNotice(null)
        setModelConflict(false)
      }

      const saveModels = async () => {
        if (!modelDraft || modelBusy) return
        setModelBusy('save')
        setModelNotice(null)
        setModelConflict(false)
        try {
          const data = await request('/models/save', {
            models: modelDraft.models.map(modelForSave),
            expectedRevision: state.modelRevision,
            ...(state.account ? { expectedAccountId: state.account.id } : {}),
          })
          if (!alive.current) return
          setState(data.state)
          setModelDraft(modelDraftFrom(data.state))
          setModelEditingId(null)
          setLastModelTest(null)
          setModelNotice({ tone: 'ok', text: '模型配置已保存并立即生效。' })
        } catch (error) {
          if (!alive.current) return
          setModelConflict(Boolean(error && error.code === 'MODEL_CONFIG_CONFLICT'))
          setModelNotice({ tone: 'error', text: error && error.message ? error.message : '保存模型配置失败' })
        } finally {
          if (alive.current) setModelBusy('')
        }
      }

      const reloadModels = async () => {
        if (modelBusy) return
        setModelBusy('reload')
        setModelNotice(null)
        setModelConflict(false)
        try {
          const latest = await request('/state')
          if (!alive.current) return
          setState(latest)
          setModelDraft(modelDraftFrom(latest))
          setModelEditingId(null)
          setLastModelTest(null)
          setModelNotice({ tone: 'ok', text: '已加载最新模型配置。' })
        } catch (error) {
          if (!alive.current) return
          setModelNotice({ tone: 'error', text: error && error.message ? error.message : '加载最新配置失败' })
        } finally {
          if (alive.current) setModelBusy('')
        }
      }

      const discoverModels = async () => {
        if (modelBusy) return
        if (modelsDirty && !askConfirm('刷新模型目录会重新读取官方目录并覆盖未保存的模型修改，继续吗？')) return
        setModelBusy('discover')
        setModelNotice(null)
        setModelConflict(false)
        try {
          const data = await request('/models/discover', {})
          if (!alive.current) return
          const next = data.state
          if (!next) throw new Error('刷新完成但未返回最新状态。')
          setState(next)
          setModelDraft(modelDraftFrom(next))
          setLastModelTest(null)
          const count = next.summary && typeof next.summary.modelCount === 'number' ? next.summary.modelCount : null
          setModelNotice({ tone: 'ok', text: count === null ? '模型目录已刷新。' : `模型目录已刷新，共 ${count} 个工作模型。` })
        } catch (error) {
          if (!alive.current) return
          setModelNotice({ tone: 'error', text: error && error.message ? error.message : '刷新模型目录失败' })
          try {
            const latest = await request('/state')
            if (alive.current) setState(latest)
          } catch { /* keep the last known snapshot */ }
        } finally {
          if (alive.current) setModelBusy('')
        }
      }

      const testModel = async (model, capability) => {
        if (modelBusy) return
        setModelBusy(`test:${model.id}`)
        setLastModelTest(null)
        try {
          const data = await request('/models/test', { id: model.id, expectedRevision: state.modelRevision, capability })
          if (!alive.current) return
          setLastModelTest({ id: model.id, tone: 'ok', text: modelTestResultText(data) })
          void refreshSnapshot()
        } catch (error) {
          if (!alive.current) return
          setLastModelTest({ id: model.id, tone: 'error', text: error && error.message ? error.message : '模型测试失败' })
          void refreshSnapshot()
        } finally {
          if (alive.current) setModelBusy('')
        }
      }

      const editTimeout = (key, value) => {
        setTimeoutDraft(prev => prev ? { ...prev, [key]: value } : prev)
        setTimeoutNotice(null)
        setTimeoutConflict(false)
      }

      const saveTimeouts = async () => {
        if (!timeoutDraft || timeoutBusy) return
        const checked = validateTimeoutDraft(timeoutDraft)
        if (!checked.ok) {
          setTimeoutNotice({ tone: 'error', text: checked.error })
          return
        }
        setTimeoutBusy(true)
        setTimeoutNotice(null)
        setTimeoutConflict(false)
        try {
          const data = await request('/work-timeouts', { expected: state.workTimeouts, changes: checked.changes })
          if (!alive.current) return
          setState(data.state)
          setTimeoutDraft(timeoutDraftFrom(data.state.workTimeouts))
          setTimeoutNotice({ tone: 'ok', text: '工作超时设置已保存并生效。' })
        } catch (error) {
          if (!alive.current) return
          setTimeoutConflict(Boolean(error && error.code === 'WORK_TIMEOUT_CONFLICT'))
          setTimeoutNotice({ tone: 'error', text: error && error.message ? error.message : '保存工作超时设置失败' })
        } finally {
          if (alive.current) setTimeoutBusy(false)
        }
      }

      const reloadTimeouts = async () => {
        if (timeoutBusy) return
        setTimeoutBusy(true)
        setTimeoutNotice(null)
        setTimeoutConflict(false)
        try {
          const latest = await request('/state')
          if (!alive.current) return
          setState(latest)
          setTimeoutDraft(timeoutDraftFrom(latest.workTimeouts))
          setTimeoutNotice({ tone: 'ok', text: '已加载最新工作超时设置。' })
        } catch (error) {
          if (!alive.current) return
          setTimeoutNotice({ tone: 'error', text: error && error.message ? error.message : '加载最新超时设置失败' })
        } finally {
          if (alive.current) setTimeoutBusy(false)
        }
      }

      const loadDiagnostics = async () => {
        if (diagnosticsBusy) return
        setDiagnosticsBusy(true)
        setDiagnosticsError('')
        try {
          const data = await request('/diagnostics')
          if (alive.current) setDiagnostics(data.report || null)
        } catch (error) {
          if (alive.current) setDiagnosticsError(error && error.message ? error.message : '读取诊断信息失败')
        } finally {
          if (alive.current) setDiagnosticsBusy(false)
        }
      }

      const toggleDiagnostics = () => {
        if (showDiagnostics) {
          setShowDiagnostics(false)
          return
        }
        setShowDiagnostics(true)
        if (!diagnostics) void loadDiagnostics()
      }

      const clearActivities = async () => {
        if (activityBusy) return
        if (!askConfirm('确定清空最近活动记录吗？只会清除活动列表，不影响账号、模型和设置。')) return
        setActivityBusy(true)
        setNotice(null)
        try {
          const data = await request('/activities/clear', {})
          if (!alive.current) return
          setState(data.state)
          setNotice({ tone: 'ok', text: '最近活动记录已清空。' })
        } catch (error) {
          if (!alive.current) return
          setNotice({ tone: 'error', text: error && error.message ? error.message : '清空活动记录失败' })
        } finally {
          if (alive.current) setActivityBusy(false)
        }
      }

      const applyAccountState = next => {
        if (!next || typeof next !== 'object') return
        const previous = stateRef.current
        const accountChanged = accountContextChanged(previous, next)
        const resetModelDraft = shouldResetModelDraft(previous, next, modelDraftRef.current)
        stateRef.current = next
        activeAccountRef.current = next.account ? next.account.id : null
        setState(next)
        if (resetModelDraft) {
          setModelDraft(modelDraftFrom(next))
          setModelEditingId(null)
          setModelNotice(null)
          setModelConflict(false)
          setLastModelTest(null)
        }
        if (accountChanged) {
          setQuotaError('')
          setCheckinError('')
          setCheckinAction(null)
          setNotice(null)
        }
      }

      const handleLoginSuccess = useCallback(() => {
        const sync = () => {
          void refreshSnapshot().then(latest => {
            if (!alive.current || !latest) return
            if (latest.account) void refreshQuota(false)
          })
        }
        sync()
        if (loginRefreshTimer.current) clearTimeout(loginRefreshTimer.current)
        loginRefreshTimer.current = setTimeout(sync, 2500)
      }, [refreshSnapshot, refreshQuota])

      if (!state || !draft || !modelDraft || !timeoutDraft) {
        return h('div', { className: 'dw' },
          h(Header, { state: null }),
          h('div', { className: 'dw-card dw-center' },
            loading ? h('div', { className: 'dw-hint' }, '正在读取豆包工作桥状态…') :
              h(React.Fragment, null,
                h('div', { className: 'dw-notice error', role: 'alert' }, loadError || '读取状态失败'),
                h('button', { type: 'button', className: 'dw-btn', onClick: load }, '重试'),
              ),
          ),
        )
      }

      const { summary, account, connection, settings } = state
      const accountCard = account
        ? { value: account.label, sub: sourceLabel(account.source) }
        : { value: '未登录', sub: '先在豆包客户端登录一次' }
      const transportCard = {
        value: transportLabel(settings.transport),
        sub: settings.transport === 'auto'
          ? (connection.directActive ? '轻请求直连 · 重请求强制桥接' : `重请求强制桥接 · 调试端口 ${connection.bridgePort}`)
          : (connection.directActive ? '直连生效 · 不依赖客户端进程' : `经客户端桥接 · 调试端口 ${connection.bridgePort}`),
      }
      const modelCard = {
        value: `${summary.enabledCount} / ${summary.modelCount}`,
        sub: summary.imageCount ? `${summary.imageCount} 个工作模型开启图片输入` : '图片输入当前关闭',
      }
      const syncCard = {
        value: formatTime(account && account.capturedAt),
        sub: `登录态：${loginStateText(state)}`,
      }
      const timeoutFields = [
        { key: 'firstResponseSeconds', label: '首段响应超时（秒）', hint: '1–3600 秒；从提交到收到第一段模型内容。' },
        { key: 'idleSeconds', label: '空闲超时（秒）', hint: '1–3600 秒；两段模型输出之间允许的最长等待。' },
        { key: 'totalMinutes', label: '单次任务总时限（分钟）', hint: '1–240 分钟；不能短于首段响应或空闲超时。' },
      ]

      return h('div', { className: 'dw' },
        h(Header, { state }),
        notice ? h('div', { className: 'dw-notice ' + notice.tone, role: 'status' }, notice.text) : null,
        loadError ? h('div', { className: 'dw-notice error', role: 'alert' }, loadError) : null,
        h(CreditCard, {
          state, error: quotaError, busy: quotaPending, refreshing: quotaRefreshing,
          onRefresh: () => { void refreshQuota(true) },
        }),
        h(CheckinCard, {
          state, busy: checkinAction, error: checkinError,
          onCheckin: () => { void checkinNow() },
          onInspect: () => { void inspectCheckin() },
          onCheckinAll: () => { void checkinAllNow() },
          onToggleAuto: enabled => { void toggleAutoCheckin(enabled) },
        }),
        h('div', { className: 'dw-stats' },
          h(StatCard, { label: '当前账号', value: accountCard.value, sub: accountCard.sub }),
          h(StatCard, { label: '传输方式', value: transportCard.value, sub: transportCard.sub }),
          h(StatCard, { label: '工作模型', value: modelCard.value, sub: modelCard.sub }),
          h(StatCard, { label: '最近同步', value: syncCard.value, sub: syncCard.sub }),
        ),
        h(AccountsCard, { state, onState: applyAccountState, onLoginSuccess: handleLoginSuccess, unsavedModels: modelsDirty }),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '连接与设置'),
            h('div', { className: 'dw-card-sub' }, '保存后立即生效，并写入本机配置目录'),
          ),
          h('div', { className: 'dw-rows' },
            h(Row, { title: '登录态读取方式', desc: transportDesc(draft.transport) },
              h('select', { className: 'dw-select', value: draft.transport, 'aria-label': '登录态读取方式', onChange: event => updateDraft({ transport: event.target.value }) },
                h('option', { value: 'auto' }, '自动（推荐）'),
                h('option', { value: 'direct' }, '仅直连'),
                h('option', { value: 'bridge' }, '仅桥接'),
              ),
            ),
            h(Row, { title: '图片输入', desc: '让工作模型接收图片。豆包目录不返回模态标记，默认开启；个别模型不支持时请关闭。' },
              h(Switch, { checked: draft.enableImages, label: '图片输入', onChange: value => updateDraft({ enableImages: value }) }),
            ),
            h(Row, { title: '自动重启豆包客户端', desc: 'bridge 模式发现客户端已运行但未开放调试端口时，会退出并带调试端口重启；会关闭豆包现有窗口。' },
              h(Switch, { checked: draft.autoRestartRunning, label: '自动重启豆包客户端', onChange: value => updateDraft({ autoRestartRunning: value }) }),
            ),
            ...REQUEST_BURST_FIELDS.map(field => h(Row, { key: field.key, title: field.label, desc: field.hint },
              h('input', {
                className: 'dw-input dw-burst-input', type: 'text', inputMode: 'numeric',
                value: draft.requestBurst?.[field.key] ?? '', 'aria-label': field.label,
                onChange: event => updateBurst(field.key, event.target.value),
              }),
            )),
          ),
          h('div', { className: 'dw-card-foot' },
            h('span', { className: 'dw-foot-note' }, dirty ? '有未保存的修改。' : '当前设置与已保存一致。'),
            h('div', { className: 'dw-foot-actions' },
              h('button', { type: 'button', className: 'dw-btn', disabled: !dirty || saving, onClick: () => { setDraft(state.settings); setNotice(null) } }, '撤销修改'),
              h('button', { type: 'button', className: 'dw-btn primary', disabled: !dirty || saving, 'aria-busy': saving, onClick: save }, saving ? '保存中…' : '保存设置'),
            ),
          ),
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '请求保护诊断'),
            h('div', { className: 'dw-card-sub' }, '最近 20 条请求类型、传输方式、间隔与本地冷却/风控事件；不含提示词或登录凭据'),
          ),
          Array.isArray(state.requestDiagnostics) && state.requestDiagnostics.length
            ? h('div', { className: 'dw-diag-list' }, state.requestDiagnostics.map((entry, index) => h('div', { key: index, className: 'dw-diag-item' }, requestDiagnosticText(entry))))
            : h('div', { className: 'dw-hint' }, '暂无请求记录。'),
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '模型目录'),
            h('div', { className: 'dw-card-sub' }, '可编辑、排序和启停；刷新可能启动豆包客户端，测试会发起真实请求并可能消耗积分'),
            h('span', { className: 'dw-count' }, `${summary.enabledCount} 已启用 / ${summary.modelCount} 工作模型`),
          ),
          modelNotice
            ? h('div', { className: 'dw-section-notice ' + modelNotice.tone, role: modelNotice.tone === 'error' ? 'alert' : 'status' },
                modelNotice.text,
                modelNotice.tone === 'error' && modelConflict
                  ? h('button', { type: 'button', className: 'dw-btn dw-btn-sm', disabled: Boolean(modelBusy), onClick: () => { void reloadModels() } }, '重新加载最新配置')
                  : null,
              )
            : null,
          modelDraft.models.length
            ? h('div', { className: 'dw-list' }, modelDraft.models.map((model, index) => h(ModelRow, {
                key: model.id, model, index, count: modelDraft.models.length,
                editing: modelEditingId === model.id, dirty: modelsDirty, busy: modelBusy, testResult: lastModelTest,
                onToggle: value => editModel(model.id, { enabled: value }),
                onMove: delta => moveModelBy(index, delta),
                onEdit: open => setModelEditingId(open ? model.id : null),
                onChange: patch => editModel(model.id, patch),
                onTest: capability => { void testModel(model, capability) },
              })))
            : h('div', { className: 'dw-empty' }, '还没有模型目录，点击下方「刷新模型目录」或「重新同步」获取。'),
          h('div', { className: 'dw-card-foot' },
            h('span', { className: 'dw-foot-note' }, modelsDirty ? '有未保存的模型修改。' : '模型配置与已保存一致。'),
            h('div', { className: 'dw-foot-actions' },
              h('button', {
                type: 'button', className: 'dw-btn', disabled: Boolean(modelBusy), 'aria-busy': modelBusy === 'discover',
                onClick: () => { void discoverModels() },
              }, modelBusy === 'discover' ? '正在刷新模型目录…' : '刷新模型目录'),
              h('button', {
                type: 'button', className: 'dw-btn', disabled: !modelsDirty || Boolean(modelBusy),
                onClick: discardModelDraft,
              }, '撤销修改'),
              h('button', {
                type: 'button', className: 'dw-btn', disabled: Boolean(modelBusy), 'aria-busy': modelBusy === 'reload',
                onClick: () => { void reloadModels() },
              }, modelBusy === 'reload' ? '加载中…' : '重新加载'),
              h('button', {
                type: 'button', className: 'dw-btn primary', disabled: !modelsDirty || Boolean(modelBusy),
                'aria-busy': modelBusy === 'save', onClick: () => { void saveModels() },
              }, modelBusy === 'save' ? '保存中…' : '保存模型配置'),
            ),
          ),
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '工作超时'),
            h('div', { className: 'dw-card-sub' }, '限制单次请求的等待时间，保存后作用于后续请求'),
          ),
          h('div', { className: 'dw-timeout-grid' }, timeoutFields.map(field => h('label', { key: field.key, className: 'dw-timeout-field' },
            h('span', null, field.label),
            h('input', {
              className: 'dw-timeout-input', type: 'text', inputMode: 'numeric', value: timeoutDraft[field.key],
              disabled: timeoutBusy, 'aria-label': field.label,
              onChange: event => editTimeout(field.key, event.target.value),
            }),
            h('span', { className: 'dw-timeout-hint' }, field.hint),
          ))),
          timeoutNotice
            ? h('div', { className: 'dw-section-notice ' + timeoutNotice.tone, role: timeoutNotice.tone === 'error' ? 'alert' : 'status' },
                timeoutNotice.text,
                timeoutNotice.tone === 'error' && timeoutConflict
                  ? h('button', { type: 'button', className: 'dw-btn dw-btn-sm', disabled: timeoutBusy, onClick: () => { void reloadTimeouts() } }, '重新加载最新设置')
                  : null,
              )
            : null,
          h('div', { className: 'dw-card-foot' },
            h('span', { className: 'dw-foot-note' }, timeoutDirty ? '有未保存的超时修改。' : '超时设置与已保存一致。'),
            h('div', { className: 'dw-foot-actions' },
              h('button', {
                type: 'button', className: 'dw-btn', disabled: !timeoutDirty || timeoutBusy,
                onClick: () => { setTimeoutDraft(timeoutDraftFrom(state.workTimeouts)); setTimeoutNotice(null); setTimeoutConflict(false) },
              }, '撤销修改'),
              h('button', {
                type: 'button', className: 'dw-btn primary', disabled: !timeoutDirty || timeoutBusy,
                'aria-busy': timeoutBusy, onClick: () => { void saveTimeouts() },
              }, timeoutBusy ? '保存中…' : '保存超时设置'),
            ),
          ),
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '诊断与维护'),
            h('div', { className: 'dw-card-sub' }, '只显示不含 Cookie 与账号标识的运行摘要'),
            h('div', { className: 'dw-diag-actions' },
              h('button', {
                type: 'button', className: 'dw-btn dw-btn-sm', 'aria-expanded': Boolean(showDiagnostics),
                onClick: toggleDiagnostics,
              }, showDiagnostics ? '收起诊断' : '查看诊断'),
            ),
          ),
          showDiagnostics
            ? h(React.Fragment, null,
                diagnosticsError ? h('div', { className: 'dw-section-notice error', role: 'alert' }, diagnosticsError) : null,
                h('div', { className: 'dw-card-foot' },
                  h('span', { className: 'dw-foot-note' }, diagnostics ? '以下为最近一次读取的本机诊断摘要。' : '正在读取诊断信息…'),
                  h('div', { className: 'dw-foot-actions' },
                    h('button', {
                      type: 'button', className: 'dw-btn', disabled: diagnosticsBusy, 'aria-busy': diagnosticsBusy,
                      onClick: () => { void loadDiagnostics() },
                    }, diagnosticsBusy ? '读取中…' : '刷新诊断'),
                  ),
                ),
                diagnostics
                  ? h('div', { className: 'dw-diag-list', 'aria-live': 'polite' }, diagnosticsRows(diagnostics).map(row => h('div', { key: row.label, className: 'dw-diag-item' },
                      h('div', { className: 'dw-diag-label' }, row.label),
                      h('div', { className: 'dw-diag-value' }, row.value),
                      row.sub ? h('div', { className: 'dw-diag-sub' }, row.sub) : null,
                    )))
                  : null,
              )
            : null,
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '最近活动'),
            h('div', { className: 'dw-card-sub' }, '仅展示最近 12 条，用于确认同步与请求状态'),
            h('button', {
              type: 'button', className: 'dw-btn dw-btn-sm dw-head-action',
              disabled: activityBusy || !(state.activities && state.activities.length),
              'aria-busy': activityBusy, onClick: () => { void clearActivities() },
            }, activityBusy ? '清空中…' : '清空活动'),
          ),
          state.activities && state.activities.length
            ? h('div', { className: 'dw-acts' }, state.activities.map((item, index) => h(ActivityRow, { key: item.id || index, item })))
            : h('div', { className: 'dw-empty' }, '暂无活动记录。'),
        ),
        h('div', { className: 'dw-toolbar' },
          h('button', { type: 'button', className: 'dw-btn primary', disabled: refreshing, 'aria-busy': refreshing, onClick: refresh }, refreshing ? '正在重新同步…' : '重新同步登录态与模型'),
          h('span', { className: 'dw-toolbar-note' }, `会重新读取磁盘 Cookie 或客户端登录态，并刷新模型目录 · 数据目录：${state.configDir || '本机配置目录'}`),
        ),
      )
    }

    function apply(ctx) {
      ctx.effect(() => {
        const id = 'dsh-doubao-work-styles'
        let tag = document.getElementById(id)
        if (!tag) { tag = document.createElement('style'); tag.id = id; document.head.appendChild(tag) }
        tag.textContent = CSS
        return () => { tag.remove() }
      }, 'doubao-work: settings stylesheet')
      ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: 'dsh-doubao-work', order: 36, label: () => '豆包工作' }, SettingsPage))
      ctx.slots.inject('settings.section.icon', () => ctx.slots.register({ name: 'settings.section.icon', id: 'dsh-doubao-work' }, () => h(BrandIcon, { size: 18 })))
      ctx.slots.inject('conversation.input.right', () => ctx.slots.register(
        { name: 'conversation.input.right', id: 'dsh-doubao-work-composer-credits', order: 4 },
        ComposerCreditsGate,
      ))
      ctx.slots.inject('conversation.input.dock', () => ctx.slots.register(
        { name: 'conversation.input.dock', id: 'dsh-doubao-work-confirmation', order: 0 },
        ConfirmationDock,
      ))
    }

    return { name: 'dsh-doubao-work-client', inject: ['slots'], apply, __test: {
      SettingsPage, AccountsCard, request, createRequestError, loginStateText, formatTime, formatCredits, quotaWindowView, checkinView,
      accountCheckinView, checkinAllSummary,
      selectedProviderOf, composerCreditsSnapshot, confirmationView, confirmationQueue, ConfirmationDock, transportLabel, transportDesc,
      REQUEST_BURST_FIELDS, validateBurstDraft, burstDraftPayload, burstDraftDirty, requestDiagnosticText,
      cloneModels, modelDraftFrom, modelForSave, moveModel, modelSourceText, modelTestCapabilities, defaultModelTestCapability,
      modelTestResultText, timeoutDraftFrom, timeoutDraftDirty, timeoutChangesFromDraft, validateTimeoutDraft,
      bridgeStatusLabel, storageLabel, diagnosticLoginText, diagnosticsRows, askConfirm, backupFilename, accountRequestText, backupFileText,
      accountContextChanged, accountSwitchWarning, accountRemoveConfirmMessage, shouldResetModelDraft, MODEL_TAGS: null, CSS, ROUTE,
    } }
  },
})
