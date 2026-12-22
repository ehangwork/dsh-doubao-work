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
@container dw-settings (max-width:720px){.dw-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.dw-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.dw-row{align-items:flex-start;flex-direction:column;gap:10px}.dw-model-meta{display:none}.dw-foot-actions{width:100%}.dw-foot-actions .dw-btn{flex:1}.dw-credit-head{padding:16px 14px 12px}.dw-credit-side{width:100%;justify-content:space-between;margin-left:0}.dw-credit-error{margin-left:14px;margin-right:14px}.dw-credit-windows{padding:12px 14px 14px;grid-template-columns:1fr}.dw-checkin-head{padding:15px 14px 4px}.dw-checkin-body{padding:4px 14px 13px}.dw-checkin-auto{padding:12px 14px}.dw-checkin-actions{width:100%}.dw-checkin-actions .dw-btn{flex:1}}
`

    const ACTION_LABELS = {
      'account.desktop': '同步桌面登录态',
      'account.login': '账号登录',
      'account.autoswitch': '自动切换账号',
      'models.discover': '刷新模型目录',
      'models.save': '保存模型配置',
      'desktop.sync.disk': '读取磁盘 Cookie',
      'request.error': '模型请求失败',
    }

    function transportLabel(value) {
      if (value === 'direct') return '仅直连'
      if (value === 'bridge') return '仅桥接'
      return '自动'
    }
    function transportDesc(value) {
      if (value === 'direct') return '只解密本机 Cookie 直连豆包接口，不启动、不连接豆包客户端。需要已经保存过登录元数据。'
      if (value === 'bridge') return '始终通过官方豆包客户端页面代签请求，需要客户端正在运行并开放调试端口。'
      return '推荐。已有登录元数据时直接读磁盘 Cookie 直连；缺元数据或直连失败时才回退到官方客户端桥接。'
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

    async function request(path, body, signal) {
      const method = body === undefined ? 'GET' : 'POST'
      const init = { method, credentials: 'same-origin', headers: { accept: 'application/json' } }
      if (body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(body) }
      if (signal) init.signal = signal
      let response
      try { response = await fetch(ROUTE + path, init) }
      catch (error) {
        if (error && error.name === 'AbortError') throw error
        throw new Error('无法连接插件服务，请确认「豆包工作桥」已启用后重试。')
      }
      let payload
      try { payload = await response.json() }
      catch { throw new Error(`插件接口返回了无法解析的内容（HTTP ${response.status}）`) }
      if (!response.ok || payload.ok === false) throw new Error(payload.error || payload.message || `请求失败（HTTP ${response.status}）`)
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

    function ConfirmationDock(props) {
      const sessionId = typeof props?.sessionId === 'string' ? props.sessionId : ''
      const [pending, setPending] = useState(null)
      const [busy, setBusy] = useState('')
      const [error, setError] = useState('')
      useEffect(() => {
        if (!sessionId) return undefined
        let stopped = false
        let inFlight = false
        const load = async () => {
          if (stopped || inFlight) return
          inFlight = true
          try {
            const data = await request('/confirmation?sessionId=' + encodeURIComponent(sessionId))
            if (stopped) return
            const first = Array.isArray(data.pending) && data.pending.length ? data.pending[0] : null
            setPending(first && typeof first.id === 'string' ? first : null)
          } catch {
            // Keep the current card across transient poll failures; the next poll retries.
          } finally {
            inFlight = false
          }
        }
        void load()
        const timer = setInterval(load, CONFIRMATION_POLL_MS)
        return () => { stopped = true; clearInterval(timer) }
      }, [sessionId])
      const pendingId = pending && pending.id
      useEffect(() => {
        if (!pendingId) { setBusy(''); setError('') }
      }, [pendingId])
      const answer = async (decision) => {
        if (!pending || busy) return
        setBusy(decision)
        setError('')
        try {
          await request('/confirmation/answer', { id: pending.id, decision })
          setPending(null)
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

    function ModelRow({ model }) {
      const tags = []
      if (model.id === 'image-gen') tags.push(['生图', true])
      if (model.images) tags.push(['图片', true])
      if (model.reasoning) tags.push(['思考', false])
      if (model.tools) tags.push(['工具', false])
      if (model.subscriptionRequired) tags.push(['订阅专享', false])
      if (!model.enabled) tags.push(['已停用', false])
      const context = formatWindow(model.contextWindow)
      const multiplier = typeof model.multiplier === 'string' ? model.multiplier : ''
      return h('div', { className: 'dw-model' + (model.enabled ? '' : ' off') },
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

    function CheckinCard({ state, busy, error, onCheckin, onInspect, onToggleAuto }) {
      const view = checkinView(state)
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
      const alive = useRef(true)
      const quotaSeq = useRef(0)
      const quotaPendingRef = useRef(null)
      const manualQuotaSeq = useRef(0)
      const activeAccountId = state && state.account ? state.account.id : null
      const activeAccountRef = useRef(null)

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
          if (!alive.current) return
          setState(prev => {
            if (!prev) return latest
            const previousTime = prev.quota ? Date.parse(prev.quota.updatedAt) : NaN
            const latestTime = latest.quota ? Date.parse(latest.quota.updatedAt) : NaN
            if (prev.account && latest.account && prev.account.id === latest.account.id
              && Number.isFinite(previousTime) && (!Number.isFinite(latestTime) || previousTime > latestTime)) {
              return { ...latest, quota: prev.quota }
            }
            return latest
          })
        } catch { /* keep the last known snapshot */ }
      }, [])

      useEffect(() => {
        alive.current = true
        load()
        return () => { alive.current = false }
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

      const dirty = Boolean(draft && state && (draft.transport !== state.settings.transport || draft.enableImages !== state.settings.enableImages || draft.autoRestartRunning !== state.settings.autoRestartRunning))

      const save = async () => {
        if (!draft || saving) return
        setSaving(true)
        setNotice(null)
        try {
          const data = await request('/settings', { transport: draft.transport, enableImages: draft.enableImages, autoRestartRunning: draft.autoRestartRunning })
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
        setRefreshing(true)
        setNotice(null)
        try {
          const data = await request('/refresh', {})
          if (!alive.current) return
          setState(data)
          setDraft(data.settings)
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

      if (!state || !draft) {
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
        sub: connection.directActive ? '直连生效 · 不依赖客户端进程' : `经客户端桥接 · 调试端口 ${connection.bridgePort}`,
      }
      const modelCard = {
        value: `${summary.enabledCount} / ${summary.modelCount}`,
        sub: summary.imageCount ? `${summary.imageCount} 个工作模型开启图片输入` : '图片输入当前关闭',
      }
      const syncCard = {
        value: formatTime(account && account.capturedAt),
        sub: `登录态：${loginLabel(state.loginState)}`,
      }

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
          onToggleAuto: enabled => { void toggleAutoCheckin(enabled) },
        }),
        h('div', { className: 'dw-stats' },
          h(StatCard, { label: '当前账号', value: accountCard.value, sub: accountCard.sub }),
          h(StatCard, { label: '传输方式', value: transportCard.value, sub: transportCard.sub }),
          h(StatCard, { label: '工作模型', value: modelCard.value, sub: modelCard.sub }),
          h(StatCard, { label: '最近同步', value: syncCard.value, sub: syncCard.sub }),
        ),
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
            h('div', { className: 'dw-card-title' }, '模型目录'),
            h('span', { className: 'dw-count' }, `${summary.enabledCount} 已启用 / ${summary.modelCount} 工作模型`),
          ),
          state.models && state.models.length
            ? h('div', { className: 'dw-list' }, state.models.map(model => h(ModelRow, { key: model.id, model })))
            : h('div', { className: 'dw-empty' }, '还没有模型目录，点击下方「重新同步」获取。'),
        ),
        h('section', { className: 'dw-card' },
          h('div', { className: 'dw-card-head' },
            h('div', { className: 'dw-card-title' }, '最近活动'),
            h('div', { className: 'dw-card-sub' }, '仅展示最近 12 条，用于确认同步与请求状态'),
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

    return { name: 'dsh-doubao-work-client', inject: ['slots'], apply, __test: { SettingsPage, request, formatTime, formatCredits, quotaWindowView, checkinView, selectedProviderOf, composerCreditsSnapshot, confirmationView, ConfirmationDock, transportLabel, transportDesc, MODEL_TAGS: null, CSS, ROUTE } }
  },
})
