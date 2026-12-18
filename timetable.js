/* 收藏课程实时课表 — 北师大本研一体化教务系统页面内嵌版
 * 数据来源：页面自身登录态下的 /www/zy/xsxk/sc_sclb 与 /www/zy/xsxk/xk_xklist_xq
 * 注入方式：同源顶层页面展示浮动课表；子 iframe 中只挂 XHR/fetch 钩子，在收藏操作后立刻通知顶层刷新。
 */
(function () {
  'use strict';

  var IS_TOP = false;
  try { IS_TOP = (window.top === window.self); } catch (e) { IS_TOP = false; }

  // ---------------------------------------------------------------------------
  // 子 iframe：拦截收藏相关请求，请求结束后通知顶层立即同步（轮询仍然作为兜底）
  // ---------------------------------------------------------------------------
  function notifyTop() {
    try {
      if (window.top && window.top !== window.self) {
        window.top.postMessage({ __ttExt: true, type: 'api' }, '*');
      }
    } catch (e) {}
  }

  function installFrameHook() {
    if (window.__TT_FRAME_HOOK__) return;
    window.__TT_FRAME_HOOK__ = true;
    var API_RE = /\/www\/zy\/xsxk\/(sc_sckc|sc_sclb)\b/;
    try {
      var XO = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (method, url) {
        try { this.__ttUrl = String(url || ''); } catch (e) {}
        return XO.apply(this, arguments);
      };
      var XS = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function () {
        var self = this;
        try {
          if (API_RE.test(self.__ttUrl || '')) {
            self.addEventListener('loadend', function () { setTimeout(notifyTop, 25); });
          }
        } catch (e) {}
        return XS.apply(this, arguments);
      };
    } catch (e) {}
    try {
      if (typeof window.fetch === 'function') {
        var F = window.fetch;
        window.fetch = function (input, init) {
          var url = typeof input === 'string' ? input : (input && input.url) || '';
          var p = F.apply(this, arguments);
          if (API_RE.test(url)) {
            p.then(function () { setTimeout(notifyTop, 25); }, function () { setTimeout(notifyTop, 25); });
          }
          return p;
        };
      }
    } catch (e) {}
  }

  var VERSION = 3;
  if (!IS_TOP) { installFrameHook(); return; }
  if (window.__TT_TIMETABLE__) {
    var prevTt = window.__TT_TIMETABLE__;
    if (prevTt.version >= VERSION) { try { prevTt.wake(); } catch (e) {} return; }
    try { if (prevTt.state && prevTt.state.pollTimer) clearInterval(prevTt.state.pollTimer); } catch (e) {}
    try {
      var oldHost = document.getElementById('tt-fav-timetable-host');
      if (oldHost && oldHost.parentNode) oldHost.parentNode.removeChild(oldHost);
    } catch (e) {}
    try { delete window.__TT_TIMETABLE__; } catch (e) { window.__TT_TIMETABLE__ = null; }
  }

  // ---------------------------------------------------------------------------
  // 常量与工具
  // ---------------------------------------------------------------------------
  var EP = {
    list: '/www/zy/xsxk/sc_sclb',
    detail: '/www/zy/xsxk/xk_xklist_xq',
    meta: '/www/zy/xsxk/xs_xksj'
  };
  var DAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  var PERIOD_START = { 1: '08:00', 3: '10:00', 5: '13:30', 7: '15:30', 9: '18:00', 11: '19:50' };
  var PALETTE = [
    { bg: '#eaf2ff', bd: '#3b82f6', tx: '#1d4ed8' },
    { bg: '#e8f8ef', bd: '#22c55e', tx: '#166534' },
    { bg: '#f2ecff', bd: '#8b5cf6', tx: '#5b21b6' },
    { bg: '#fff3e2', bd: '#f59e0b', tx: '#92400e' },
    { bg: '#e5f7f6', bd: '#14b8a6', tx: '#115e59' },
    { bg: '#ffeef2', bd: '#f43f5e', tx: '#9f1239' },
    { bg: '#eef0ff', bd: '#6366f1', tx: '#3730a3' },
    { bg: '#f3f8e2', bd: '#84cc16', tx: '#3f6212' },
    { bg: '#e8f6ff', bd: '#0ea5e9', tx: '#075985' },
    { bg: '#fdf0e9', bd: '#f97316', tx: '#9a3412' }
  ];
  var CSS = String.raw`
:host { all: initial; }
*, *::before, *::after { box-sizing: border-box; }
.tt-root {
  position: fixed; inset: 0; z-index: 2147483000; pointer-events: none;
  font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Segoe UI", system-ui, sans-serif;
  color: #1f2a44; font-size: 13px; line-height: 1.45; text-align: left;
  -webkit-font-smoothing: antialiased;
}
.tt-root [hidden] { display: none !important; }
.tt-panel, .tt-fab, .tt-toast { pointer-events: auto; }

/* ---------- 外层面板 ---------- */
.tt-panel {
  position: absolute; top: 14px; bottom: 14px; left: 14px; width: 580px;
  max-width: calc(100vw - 28px); background: #fff; border-radius: 16px;
  box-shadow: 0 24px 64px rgba(15, 35, 85 .26), 0 4px 14px rgba(15, 35, 85 .12);
  display: flex; flex-direction: column; overflow: hidden; border: 1px solid rgba(226, 234, 247, .95);
}
.tt-root.tt-dock-right .tt-panel { left: auto; right: 14px; }
.tt-panel button, .tt-panel select { font-family: inherit; }
.tt-panel button { cursor: pointer; }

/* ---------- 头部 ---------- */
.tt-header {
  flex-shrink: 0; padding: 15px 16px 14px 18px; color: #fff;
  background:
    radial-gradient(240px 130px at 92% -20%, rgba(255, 255, 255, .18), transparent 65%),
    radial-gradient(180px 120px at 15% 130%, rgba(96, 165, 250, .38), transparent 70%),
    linear-gradient(135deg, #1c398e 0%, #2455c3 55%, #3b82f6 100%);
  display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
}
.tt-brand { display: flex; align-items: center; gap: 11px; min-width: 0; }
.tt-logo {
  width: 38px; height: 38px; border-radius: 12px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, .16); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .22);
  color: #fff;
}
.tt-logo svg { width: 22px; height: 22px; }
.tt-heading { min-width: 0; }
.tt-title-row { display: flex; align-items: center; gap: 8px; }
.tt-title { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: .5px; line-height: 1.2; white-space: nowrap; }
.tt-live {
  display: inline-flex; align-items: center; gap: 5px; padding: 2px 7px 2px 6px;
  border-radius: 999px; background: rgba(255, 255, 255, .16); color: #fff;
  font-size: 10.5px; font-weight: 500; white-space: nowrap; line-height: 1.5;
}
.tt-live i { width: 6px; height: 6px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 0 3px rgba(74, 222, 128, .22); animation: tt-pulse 1.8s infinite; }
.tt-live.tt-loading i { background: #fbbf24; box-shadow: 0 0 0 3px rgba(251, 191, 36, .22); animation: none; }
.tt-live.tt-err i { background: #fb7185; box-shadow: 0 0 0 3px rgba(251, 113, 133, .22); animation: none; }
@keyframes tt-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .55; transform: scale(.85); } }
.tt-sub { margin-top: 4px; font-size: 11px; color: rgba(255, 255, 255, .82); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 365px; }
.tt-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; margin-top: 1px; }
.tt-icon-btn {
  width: 28px; height: 28px; border-radius: 8px; border: 0; padding: 0;
  display: inline-flex; align-items: center; justify-content: center;
  background: rgba(255, 255, 255, .12); color: #fff; transition: background .15s, transform .15s;
}
.tt-icon-btn:hover { background: rgba(255, 255, 255, .26); }
.tt-icon-btn:active { transform: scale(.94); }
.tt-icon-btn svg { width: 15px; height: 15px; }
.tt-icon-btn.tt-spinning svg { animation: tt-spin .9s linear infinite; }
@keyframes tt-spin { to { transform: rotate(360deg); } }

/* ---------- 统计条 ---------- */
.tt-stats { flex-shrink: 0; display: flex; align-items: stretch; padding: 9px 10px; background: #fff; border-bottom: 1px solid #edf2f9; }
.tt-stat { flex: 1 1 0; min-width: 0; position: relative; text-align: center; padding: 2px 4px; }
.tt-stat + .tt-stat::before { content: ""; position: absolute; left: 0; top: 18%; bottom: 18%; width: 1px; background: #e8eef7; }
.tt-stat b { display: block; font-size: 21px; font-weight: 700; line-height: 1.2; color: #1c398e; letter-spacing: -.2px; }
.tt-stat span { display: block; margin-top: 2px; font-size: 10.5px; color: #7b8aa3; white-space: nowrap; }
.tt-stat.tt-stat-warn b { color: #d97706; }

/* ---------- 工具栏 ---------- */
.tt-toolbar { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #f7f9fd; border-bottom: 1px solid #e9eff8; }
.tt-tabs { display: inline-flex; align-items: center; padding: 3px; gap: 2px; background: #e9eff9; border-radius: 9px; }
.tt-tab {
  border: 0; background: transparent; color: #5c6b86; font-size: 12px; font-weight: 600;
  padding: 4px 11px; border-radius: 7px; line-height: 1.5; transition: all .15s; white-space: nowrap;
}
.tt-tab:hover { color: #1c398e; }
.tt-tab.tt-tab-active { background: #fff; color: #1c398e; box-shadow: 0 1px 4px rgba(28, 57, 142, .16); }
.tt-tab .tt-tab-count { display: inline-block; margin-left: 3px; padding: 0 5px; border-radius: 8px; background: rgba(28, 57, 142, .09); color: #1c398e; font-size: 10px; font-weight: 700; line-height: 1.5; vertical-align: 1px; }
.tt-tab:not(.tt-tab-active) .tt-tab-count { background: rgba(92, 107, 134, .12); color: #5c6b86; }
.tt-tools { display: flex; align-items: center; gap: 6px; min-width: 0; }
.tt-week-pick { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: #7b8aa3; white-space: nowrap; }
.tt-week-pick select {
  appearance: none; -webkit-appearance: none; border: 1px solid #dfe7f4; background: #fff;
  color: #334155; font-size: 11.5px; padding: 4px 21px 4px 9px; border-radius: 7px; outline: none; cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%237b8aa3' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 7px center;
}
.tt-week-pick select:focus { border-color: #93b4ee; box-shadow: 0 0 0 3px rgba(59, 130, 246, .12); }

/* ---------- 内容区 ---------- */
.tt-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 12px 12px; background: #f4f7fc; scrollbar-width: thin; scrollbar-color: #cdd9ec transparent; }
.tt-body::-webkit-scrollbar { width: 7px; height: 7px; }
.tt-body::-webkit-scrollbar-thumb { background: #cdd9ec; border-radius: 8px; }
.tt-body::-webkit-scrollbar-track { background: transparent; }

/* ---------- 课表网格 ---------- */
.tt-grid-wrap { position: relative; }
.tt-grid {
  display: grid; grid-template-columns: 38px repeat(var(--days, 5), minmax(0, 1fr));
  grid-template-rows: 32px repeat(12, 40px);
  background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; overflow: hidden;
}
.tt-corner, .tt-day-head {
  background: #f2f6fd; color: #4c5d7a; font-size: 11.5px; font-weight: 700;
  display: flex; align-items: center; justify-content: center;
  border-bottom: 1px solid #dde7f5; border-right: 1px solid #e6edf7; white-space: nowrap;
}
.tt-day-head.tt-weekend { color: #8b9ab3; }
.tt-day-head:last-child { border-right: 0; }
.tt-corner { font-size: 10.5px; font-weight: 600; color: #7b8aa3; }
.tt-period {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: #f8fafd; border-right: 1px solid #e6edf7; border-bottom: 1px solid #edf2f9;
  color: #64748b; line-height: 1.1; padding: 0 1px;
}
.tt-period .tt-pnum { font-size: 11px; font-weight: 700; }
.tt-period .tt-ptime { font-size: 7.5px; color: #9aa8bd; margin-top: 2px; letter-spacing: -.2px; }
.tt-slot { background: #fff; border-right: 1px solid #eef3fa; border-bottom: 1px solid #eff4fa; }
.tt-slot.tt-weekend { background: #fcfdff; }
.tt-period.tt-group-end, .tt-slot.tt-group-end { border-bottom: 2px solid #dce6f4; }
.tt-layer {
  position: absolute; top: 32px; left: 38px; right: 0; bottom: 0; display: grid;
  grid-template-rows: repeat(12, 40px); pointer-events: none; padding: 0 0;
}
.tt-card {
  pointer-events: auto; position: relative; margin: 2px 0; height: auto; min-width: 0;
  width: calc((100% - 5px) / var(--lanes, 1) - 1px);
  margin-left: calc(var(--lane, 0) * ((100% - 5px) / var(--lanes, 1)) + 2px);
  display: flex; flex-direction: column; align-items: flex-start; justify-content: flex-start; gap: 1px;
  padding: 4px 5px 3px 6px; border: 1px solid rgba(15, 23, 42, .06); border-left: 3px solid var(--bd, #3b82f6);
  border-radius: 7px; background: var(--bg, #eaf2ff); color: var(--tx, #1e40af);
  text-align: left; font: inherit; overflow: hidden; cursor: pointer;
  box-shadow: 0 1px 2px rgba(15, 35, 85, .06); transition: box-shadow .15s, transform .15s;
}
.tt-card:hover { box-shadow: 0 5px 14px rgba(15, 35, 85, .18); transform: translateY(-1px); z-index: 4; }
.tt-card:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.tt-card-name {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  width: 100%; font-size: 11.5px; font-weight: 700; line-height: 1.28; word-break: break-all;
}
.tt-card.tt-span3 .tt-card-name, .tt-card.tt-span4 .tt-card-name, .tt-card.tt-span2.tt-tall .tt-card-name { -webkit-line-clamp: 3; }
.tt-card-room, .tt-card-weeks { width: 100%; font-size: 9.5px; line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .88; }
.tt-card.tt-span1 .tt-card-room, .tt-card.tt-span1 .tt-card-weeks { display: none; }
.tt-card.tt-span1 .tt-card-name { -webkit-line-clamp: 1; font-size: 10.5px; }
.tt-card.tt-conflict { outline: 2px dashed #f59e0b; outline-offset: -2px; }
.tt-card.tt-new { animation: tt-pop .55s cubic-bezier(.2, .9, .3, 1.2) both; }
@keyframes tt-pop { 0% { opacity: 0; transform: scale(.9) translateY(4px); } 60% { opacity: 1; } 100% { opacity: 1; transform: none; } }
.tt-card.tt-removing { animation: tt-out .35s ease both; }
@keyframes tt-out { to { opacity: 0; transform: scale(.92); } }
.tt-empty-float {
  position: absolute; left: 38px; right: 0; top: 32px; bottom: 0; display: flex; align-items: center; justify-content: center;
  color: #8a99b3; font-size: 12px; pointer-events: none; background: rgba(255, 255, 255, .72);
}
.tt-note { background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; padding: 14px; color: #7b8aa3; font-size: 12px; text-align: center; margin-bottom: 10px; }

/* ---------- 不排时间 ---------- */
.tt-unsched { margin-top: 10px; background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; overflow: hidden; }
.tt-unsched-head { display: flex; align-items: center; gap: 6px; padding: 8px 11px 6px; border-bottom: 1px dashed #e9eff8; }
.tt-unsched-title { font-size: 11.5px; font-weight: 700; color: #4c5d7a; }
.tt-unsched-count { font-size: 10.5px; color: #1c398e; background: #eaf1ff; border-radius: 8px; padding: 0 6px; font-weight: 600; line-height: 1.6; }
.tt-unsched-hint { margin-left: auto; font-size: 10px; color: #9aa8bd; }
.tt-unsched-item { display: flex; align-items: center; gap: 8px; padding: 7px 11px; }
.tt-unsched-item + .tt-unsched-item { border-top: 1px solid #f1f5fa; }
.tt-unsched-dot { width: 4px; height: 26px; border-radius: 4px; flex-shrink: 0; }
.tt-unsched-main { min-width: 0; flex: 1 1 auto; }
.tt-unsched-name { font-size: 12px; font-weight: 700; color: #26344e; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tt-unsched-name .tt-mini-code { margin-left: 6px; font-size: 10px; font-weight: 500; color: #8a99b3; }
.tt-unsched-sub { margin-top: 1px; font-size: 10.5px; color: #7b8aa3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tt-unsched-credit { flex-shrink: 0; font-size: 10.5px; color: #64748b; background: #f5f8fd; border-radius: 7px; padding: 2px 6px; white-space: nowrap; }

/* ---------- 收藏清单 ---------- */
.tt-list { display: flex; flex-direction: column; gap: 8px; }
.tt-row {
  display: flex; gap: 9px; background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; padding: 10px 11px 10px 10px;
  transition: border-color .15s, box-shadow .15s;
}
.tt-row:hover { border-color: #c9daf7; box-shadow: 0 4px 14px rgba(28, 57, 142, .07); }
.tt-row.tt-focus { border-color: #60a5fa; box-shadow: 0 0 0 3px rgba(59, 130, 246, .14); }
.tt-row.tt-new { animation: tt-pop .5s ease both; }
.tt-swatch { width: 4px; border-radius: 4px; flex-shrink: 0; align-self: stretch; background: var(--bd, #3b82f6); }
.tt-row-main { min-width: 0; flex: 1 1 auto; }
.tt-row-title { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 6px; }
.tt-row-name { font-size: 13px; font-weight: 700; color: #1f2a44; }
.tt-code { font-size: 10px; color: #5c6b86; background: #f2f6fd; border-radius: 5px; padding: 1px 5px; }
.tt-credit { margin-left: auto; font-size: 10.5px; color: #1c398e; font-weight: 600; white-space: nowrap; }
.tt-row-meta { margin-top: 2px; font-size: 10.5px; color: #7b8aa3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tt-row-sessions { margin-top: 5px; display: flex; flex-direction: column; gap: 3px; }
.tt-row-session { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px; font-size: 10.5px; color: #475569; line-height: 1.45; }
.tt-chip { display: inline-flex; align-items: center; border-radius: 5px; padding: 0 5px; font-size: 10px; font-weight: 600; line-height: 1.6; white-space: nowrap; background: var(--bg, #eaf2ff); color: var(--tx, #1d4ed8); }
.tt-chip.tt-chip-uns { background: #fff7e8; color: #b45309; }
.tt-room { color: #64748b; overflow-wrap: anywhere; }
.tt-row-session .tt-sep { color: #c0cbdd; }
.tt-row-raw { margin-top: 4px; font-size: 10px; color: #9aa8bd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ---------- 加载 / 空状态 ---------- */
.tt-loading { background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; padding: 34px 20px; display: flex; flex-direction: column; align-items: center; gap: 10px; color: #7b8aa3; font-size: 12px; }
.tt-spinner { width: 24px; height: 24px; border-radius: 50%; border: 2.5px solid #dbe7fa; border-top-color: #2563eb; animation: tt-spin .8s linear infinite; }
.tt-skel { width: 100%; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-top: 4px; }
.tt-skel span { height: 44px; border-radius: 8px; background: linear-gradient(90deg, #f1f5fb, #e8f0fc, #f1f5fb); background-size: 200% 100%; animation: tt-shimmer 1.4s infinite linear; }
@keyframes tt-shimmer { to { background-position: -200% 0; } }
.tt-empty { background: #fff; border: 1px solid #e3ebf7; border-radius: 12px; padding: 38px 24px 34px; text-align: center; }
.tt-empty-icon { width: 56px; height: 56px; margin: 0 auto 12px; border-radius: 18px; background: #edf4ff; color: #3b82f6; display: flex; align-items: center; justify-content: center; }
.tt-empty-icon svg { width: 30px; height: 30px; }
.tt-empty-title { font-size: 14px; font-weight: 700; color: #26344e; }
.tt-empty-text { margin: 5px auto 0; max-width: 320px; font-size: 11.5px; color: #8492a8; line-height: 1.7; }
.tt-sync-hint { margin-top: 12px; display: inline-flex; align-items: center; gap: 5px; font-size: 10.5px; color: #97a5ba; }
.tt-sync-hint i { width: 5px; height: 5px; border-radius: 50%; background: #4ade80; }

/* ---------- 页脚 ---------- */
.tt-footer { flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 7px 13px; background: #fff; border-top: 1px solid #edf2f9; font-size: 10.5px; color: #8492a8; white-space: nowrap; overflow: hidden; }
.tt-foot-dot { width: 6px; height: 6px; border-radius: 50%; background: #22c55e; flex-shrink: 0; }
.tt-foot-dot.tt-foot-err { background: #f59e0b; }
.tt-foot-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.tt-foot-text.tt-foot-err { color: #b45309; }
.tt-foot-time { margin-left: auto; flex-shrink: 0; color: #a3b0c4; }

/* ---------- 最小化按钮与提示 ---------- */
.tt-fab {
  position: absolute; left: 14px; bottom: 16px; display: inline-flex; align-items: center; gap: 7px;
  padding: 10px 14px 10px 12px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, .25);
  background: linear-gradient(135deg, #1c398e, #2f62d5); color: #fff; font-size: 12.5px; font-weight: 700;
  font-family: inherit; box-shadow: 0 10px 26px rgba(20, 47, 118, .34); cursor: pointer; transition: transform .15s, box-shadow .15s;
}
.tt-fab:hover { transform: translateY(-1px); box-shadow: 0 14px 32px rgba(20, 47, 118, .4); }
.tt-fab svg { width: 16px; height: 16px; }
.tt-fab b { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: rgba(255, 255, 255, .2); font-size: 11px; }
.tt-root.tt-dock-right .tt-fab { left: auto; right: 14px; }
.tt-toast {
  position: absolute; left: 304px; bottom: 50px; transform: translateX(-50%) translateY(6px); max-width: 540px;
  background: rgba(20, 34, 66, .94); color: #fff; font-size: 12px; font-weight: 500; padding: 9px 15px;
  border-radius: 10px; box-shadow: 0 10px 28px rgba(15, 23, 42, .28); opacity: 0; pointer-events: none;
  transition: opacity .2s, transform .2s; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.tt-toast.tt-toast-show { opacity: 1; transform: translateX(-50%) translateY(0); }
.tt-root.tt-dock-right .tt-toast { left: calc(100% - 304px); }

@media (max-width: 720px) {
  .tt-panel { top: 8px; left: 8px; right: 8px; bottom: 8px; width: auto; max-width: none; border-radius: 14px; }
  .tt-root.tt-dock-right .tt-panel { left: 8px; right: 8px; }
  .tt-sub { max-width: 190px; }
  .tt-toast, .tt-root.tt-dock-right .tt-toast { left: 50% !important; }
}
`;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtClock(ts) { var d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }
  function fmtCredit(n) { n = Number(n) || 0; return (Math.round(n * 100) / 100).toString(); }
  function numSort(a, b) { return a - b; }
  function hasIntersect(a, b) {
    var i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) return true;
      if (a[i] < b[j]) i++; else j++;
    }
    return false;
  }
  function toIntList(str) {
    str = String(str == null ? '' : str).trim();
    if (!str) return [];
    var out = {}, parts = str.split(/[,，\s]+/);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p) continue;
      var m = p.match(/^(\d+)\s*[-~]\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (b < a) { var t = a; a = b; b = t; }
        for (var w = a; w <= b && w < 80; w++) out[w] = 1;
      } else {
        var n = parseInt(p, 10);
        if (!isNaN(n)) out[n] = 1;
      }
    }
    return Object.keys(out).map(Number).sort(numSort);
  }
  function parseWeeks(s) {
    s = String(s == null ? '' : s);
    var list = toIntList(s.replace(/单周|双周|周/g, ' '));
    if (/单周/.test(s)) list = list.filter(function (w) { return w % 2 === 1; });
    if (/双周/.test(s)) list = list.filter(function (w) { return w % 2 === 0; });
    return list;
  }
  function parsePeriodRange(jcxl, jc) {
    var list = toIntList(jcxl);
    if (list.length) return { start: list[0], end: list[list.length - 1] };
    var s = String(jc || '');
    var m = s.match(/(\d+)\s*[-~]\s*(\d+)/);
    if (m) return { start: parseInt(m[1], 10), end: parseInt(m[2], 10) };
    var n = parseInt(s, 10);
    if (!isNaN(n)) return { start: n, end: n };
    return null;
  }
  function extractRoom(cdmc) {
    if (!cdmc) return '';
    if (/不排地点|不排时间/.test(cdmc)) return '';
    var i = cdmc.lastIndexOf('节]');
    var after = i >= 0 ? cdmc.slice(i + 2).trim() : cdmc;
    after = after.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    return after;
  }
  function formatWeeks(weeks) {
    var a = (weeks || []).slice().sort(numSort);
    if (!a.length) return '';
    if (a.length === 1) return a[0] + '周';
    var allStep = function (step) {
      for (var i = 1; i < a.length; i++) if (a[i] - a[i - 1] !== step) return false;
      return true;
    };
    if (allStep(1)) return a[0] + '-' + a[a.length - 1] + '周';
    if (allStep(2)) return a[0] + '-' + a[a.length - 1] + (a[0] % 2 ? '单周' : '双周');
    var runs = [], start = a[0], prev = a[0];
    for (var j = 1; j < a.length; j++) {
      if (a[j] === prev + 1) prev = a[j];
      else { runs.push(start === prev ? String(start) : start + '-' + prev); start = a[j]; prev = a[j]; }
    }
    runs.push(start === prev ? String(start) : start + '-' + prev);
    return runs.join(',') + '周';
  }
  function weekText(x) { return (x && x.weekLabel) || formatWeeks(x && x.weeks); }
  function inferWeekLabel(segs, weeks) {
    if (segs && segs.length === 1 && segs[0].raw) {
      var m = String(segs[0].raw).match(/^\s*([0-9,\-]+(?:(?:单|双)?周))/);
      if (m) {
        var tok = m[1];
        var test = parseWeeks(tok);
        if (test.length === weeks.length) {
          var same = true;
          for (var i = 0; i < test.length; i++) if (test[i] !== weeks[i]) { same = false; break; }
          if (same) return tok;
        }
      }
    }
    return formatWeeks(weeks);
  }
  function classShort(c) {
    if (!c.skbjdm) return '';
    var code = c.kcdm || '';
    if (code && c.skbjdm.indexOf(code + '-') === 0) return c.skbjdm.slice(code.length + 1);
    return c.skbjdm;
  }
  function teacherText(c, list) {
    var t = (list && list.length) ? list : (c.teachers || []);
    if (!t.length) return c.teacher || '教师待定';
    if (t.length <= 2) return t.join('、');
    return t[0] + ' 等' + t.length + '位';
  }
  function sessionTitle(c, s) {
    var lines = [];
    lines.push(c.kcmc + '（' + c.kcdm + (classShort(c) ? '-' + classShort(c) : '') + '）');
    if (s.segs && s.segs.length > 1) {
      s.segs.forEach(function (seg) {
        lines.push(formatWeeks(seg.weeks) + (seg.teacher ? ' ' + seg.teacher : '') + (seg.room ? ' ' + seg.room : ''));
      });
    } else {
      lines.push('时间：' + DAY_NAMES[s.day] + ' ' + s.start + '-' + s.end + '节');
      lines.push('周次：' + weekText(s));
      lines.push('教师：' + ((s.teachers && s.teachers.length) ? s.teachers.join('、') : (c.teacher || '—')));
      lines.push('地点：' + ((s.rooms && s.rooms.length) ? s.rooms.join(' / ') : '—'));
    }
    return lines.join('\n');
  }
  function unsTitle(c, u) {
    var lines = [c.kcmc + '（' + c.kcdm + (classShort(c) ? '-' + classShort(c) : '') + '）'];
    lines.push('时间：不排时间');
    lines.push('周次：' + weekText(u));
    lines.push('教师：' + ((u.teachers && u.teachers.length) ? u.teachers.join('、') : (c.teacher || '—')));
    return lines.join('\n');
  }

  // ---------------------------------------------------------------------------
  // 状态
  // ---------------------------------------------------------------------------
  var state = {
    ctx: null, meta: null, favorites: [], detailMap: {}, prevFavMap: null,
    model: null, lastModelSig: '', loaded: false, busy: false, queued: false,
    error: '', errorText: '', lastSync: 0, tab: 'grid', week: 0,
    collapsed: false, dock: 'left', newKeys: null, focusKey: '',
    pollTimer: null, burstTimer: null, toastTimer: null, colors: {}, host: null, shadow: null
  };
  try {
    var saved = JSON.parse(localStorage.getItem('tt_fav_colors_v1') || '{}');
    if (saved && typeof saved === 'object') state.colors = saved;
  } catch (e) {}
  function saveColors() { try { localStorage.setItem('tt_fav_colors_v1', JSON.stringify(state.colors)); } catch (e) {} }
  function ensureColor(kcdm) {
    if (typeof state.colors[kcdm] === 'number') return;
    var counts = {};
    Object.keys(state.colors).forEach(function (k) {
      var idx = state.colors[k];
      if (typeof idx !== 'number') return;
      counts[idx] = (counts[idx] || 0) + 1;
    });
    var best = 0, bestCount = Infinity;
    for (var i = 0; i < PALETTE.length; i++) {
      var c = counts[i] || 0;
      if (c < bestCount) { best = i; bestCount = c; }
    }
    state.colors[kcdm] = best;
    saveColors();
  }

  // ---------------------------------------------------------------------------
  // 网络
  // ---------------------------------------------------------------------------
  function post(url, params) {
    var body = new URLSearchParams();
    Object.keys(params || {}).forEach(function (k) {
      if (params[k] !== undefined && params[k] !== null) body.append(k, String(params[k]));
    });
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      },
      body: body.toString()
    }).then(function (r) {
      return r.text().then(function (txt) {
        var j;
        try { j = JSON.parse(txt); } catch (e) {
          var err = new Error('NON_JSON'); err.kind = 'auth'; err.status = r.status; throw err;
        }
        if (!r.ok) { var err2 = new Error('HTTP ' + r.status); err2.kind = 'network'; err2.status = r.status; throw err2; }
        if (j.success === 0 || j.error === 1) {
          var err3 = new Error(j.message || '接口返回失败'); err3.kind = 'api'; err3.api = j; throw err3;
        }
        return j;
      });
    });
  }

  function readContext() {
    var pcid = '', xn = '', xqm = '';
    try {
      var usp = new URLSearchParams(location.search);
      pcid = usp.get('pcid') || ''; xn = usp.get('xn') || ''; xqm = usp.get('xqm') || '';
    } catch (e) {}
    if (!pcid || !xn || !xqm) {
      var ifr = document.querySelectorAll('iframe');
      for (var i = 0; i < ifr.length; i++) {
        try {
          var src = ifr[i].getAttribute('src') || '';
          var qi = src.indexOf('?');
          if (qi < 0) continue;
          var hp = new URLSearchParams(src.slice(qi + 1));
          if (!pcid) pcid = hp.get('pcid') || '';
          if (!xn) xn = hp.get('xn') || '';
          if (!xqm) xqm = hp.get('xqm') || '';
        } catch (e2) {}
      }
    }
    return { pcid: pcid, xn: xn, xqm: xqm, zfx: 1 };
  }

  function fetchDetail(ctx, fav) {
    return post(EP.detail, { pcid: ctx.pcid, zfx: 1, xkjd: 7, jxjhid: fav.jxjhid, xn: ctx.xn, xqm: ctx.xqm }).then(function (j) {
      var d = (j && j.data) || {};
      var kclist = Array.isArray(d.kclist) ? d.kclist : [];
      var rows = fav.skbjdm ? kclist.filter(function (k) { return k.skbjdm === fav.skbjdm; }) : [];
      if (!rows.length && Array.isArray(d.sckc)) rows = kclist.filter(function (k) { return d.sckc.indexOf(k.pkid) >= 0; });
      if (!rows.length) rows = kclist;
      return rows;
    });
  }

  // ---------------------------------------------------------------------------
  // 刷新与数据模型
  // ---------------------------------------------------------------------------
  function refresh() {
    if (state.busy) { state.queued = true; return; }
    var ctx = readContext();
    if (!ctx.pcid || !ctx.xn || !ctx.xqm) {
      state.error = 'api'; state.errorText = '无法识别当前选课批次（缺少 pcid/xn/xqm）';
      renderStatus(); return;
    }
    if (state.ctx && (state.ctx.pcid !== ctx.pcid || state.ctx.xn !== ctx.xn || state.ctx.xqm !== ctx.xqm)) {
      state.detailMap = {}; state.meta = null; state.prevFavMap = null; state.week = 0;
    }
    state.ctx = ctx;
    state.busy = true;
    var metaP;
    if (state.meta) metaP = Promise.resolve();
    else metaP = post(EP.meta, { pcid: ctx.pcid, xkjd: 7, xn: ctx.xn, xqm: ctx.xqm }).then(function (j) {
      var d = (j && j.data) || {};
      state.meta = { pcmc: d.pcmc || '', qssj: d.qssj || '', sjsj: d.sjsj || '', jdmc: d.jdmc || '' };
    }).catch(function () {});

    Promise.all([post(EP.list, { pcid: ctx.pcid, zfx: 1, xn: ctx.xn, xqm: ctx.xqm }), metaP]).then(function (results) {
      var listJ = results[0];
      var d = (listJ && listJ.data) || {};
      var rows = Array.isArray(d.jhkc) ? d.jhkc : [];
      var sck = d.sckcxq || {};
      var favs = [];
      rows.forEach(function (r) {
        var x = sck[r.jxjhid];
        if (!x) return;
        favs.push({
          jxjhid: r.jxjhid, kcdm: r.kcdm || '', kcmc: r.kcmc || '', kcid: r.kcid || '',
          credits: Number(r.zxf) || 0, hours: Number(r.zxs) || 0,
          category: r.kclbmc || '', nature: r.kcsxmc || '', exam: r.khfs || '', unit: r.kkdwmc || '',
          skbjdm: x.skbjdm || '', teacher: x.jsxm || '', cdmc: x.cdmc || ''
        });
      });
      var now = Date.now();
      var activeKeys = {};
      var needed = [];
      favs.forEach(function (f) {
        var key = f.jxjhid + '|' + f.skbjdm;
        activeKeys[key] = true;
        var hit = state.detailMap[key];
        if (!hit || (!hit.ok && now - hit.at > 8000) || (hit.ok && now - hit.at > 120000)) needed.push({ key: key, fav: f });
      });
      Object.keys(state.detailMap).forEach(function (k) { if (!activeKeys[k]) delete state.detailMap[k]; });
      return Promise.all(needed.map(function (item) {
        return fetchDetail(ctx, item.fav).then(function (entries) {
          state.detailMap[item.key] = { ok: true, at: Date.now(), entries: entries };
        }).catch(function (e) {
          state.detailMap[item.key] = { ok: false, at: Date.now(), entries: [], error: String((e && e.message) || e) };
        });
      })).then(function () { return favs; });
    }).then(function (favs) {
      var change = diffFavorites(favs);
      state.favorites = favs;
      var model = buildModel(favs);
      state.model = model;
      state.error = ''; state.errorText = '';
      state.lastSync = Date.now();
      state.loaded = true;
      state.busy = false;
      var sig = JSON.stringify(model);
      if (change.added.length || change.removed.length) {
        state.newKeys = change.addedKeys;
        setTimeout(function () { state.newKeys = null; }, 1800);
      }
      if (sig !== state.lastModelSig) {
        state.lastModelSig = sig;
        renderAll(change);
      } else {
        renderStatus();
      }
      if (state.queued) { state.queued = false; setTimeout(refresh, 30); }
    }).catch(function (err) {
      state.busy = false;
      if (err && (err.kind === 'auth' || err.name === 'TypeError')) { state.error = 'auth'; state.errorText = ''; }
      else { state.error = 'api'; state.errorText = (err && err.message) || '未知错误'; }
      renderStatus();
      if (state.queued) { state.queued = false; setTimeout(refresh, 200); }
    });
  }

  function diffFavorites(favs) {
    var map = {};
    favs.forEach(function (f) { map[f.jxjhid + '|' + f.skbjdm] = f; });
    var prev = state.prevFavMap;
    var change = { added: [], removed: [], addedKeys: {}, removedKeys: {} };
    if (prev) {
      Object.keys(map).forEach(function (k) { if (!prev[k]) { change.added.push(map[k]); change.addedKeys[k] = 1; } });
      Object.keys(prev).forEach(function (k) { if (!map[k]) { change.removed.push(prev[k]); change.removedKeys[k] = 1; } });
    }
    state.prevFavMap = map;
    return change;
  }

  function buildCourse(fav, entries) {
    ensureColor(fav.kcdm);
    var groups = {};
    var uns = {};
    var allTeachers = {};
    var list = (entries && entries.length) ? entries : [];
    if (!list.length && fav.cdmc) {
      list = [{ cdmc: fav.cdmc, jsxm: fav.teacher, zcxl: '', zc: '', zj: '', jcxl: '', jc: '', skbjdm: fav.skbjdm }];
    }
    list.forEach(function (k) {
      var cdmc = k.cdmc || '';
      var teacher = k.jsxm || fav.teacher || '';
      if (teacher) allTeachers[teacher] = 1;
      var weeks = parseWeeks(k.zcxl || k.zc);
      if (!weeks.length && /周/.test(cdmc)) weeks = parseWeeks(cdmc.split('周')[0]);
      var zj = parseInt(k.zj, 10);
      var per = parsePeriodRange(k.jcxl, k.jc);
      var noTime = !(zj >= 1 && zj <= 7) || !per || /不排时间|不排地点/.test(cdmc);
      var room = extractRoom(cdmc);
      var seg = { weeks: weeks, teacher: teacher, room: room, raw: cdmc };
      if (noTime) {
        if (!uns.u) uns.u = { weeks: {}, teachers: {}, rooms: {}, segs: [] };
        weeks.forEach(function (w) { uns.u.weeks[w] = 1; });
        if (teacher) uns.u.teachers[teacher] = 1;
        if (room) uns.u.rooms[room] = 1;
        uns.u.segs.push(seg);
        return;
      }
      var gk = zj + '|' + per.start + '-' + per.end;
      var g = groups[gk];
      if (!g) g = groups[gk] = { day: zj, start: per.start, end: per.end, weeks: {}, teachers: {}, rooms: {}, segs: [] };
      weeks.forEach(function (w) { g.weeks[w] = 1; });
      if (teacher) g.teachers[teacher] = 1;
      if (room) g.rooms[room] = 1;
      g.segs.push(seg);
    });
    var sessions = Object.keys(groups).map(function (k) {
      var g = groups[k];
      var wka = Object.keys(g.weeks).map(Number).sort(numSort);
      return {
        day: g.day, start: g.start, end: g.end,
        weeks: wka, weekLabel: inferWeekLabel(g.segs, wka),
        teachers: Object.keys(g.teachers), rooms: Object.keys(g.rooms),
        segs: g.segs, raw: g.segs.map(function (s) { return s.raw; }).filter(Boolean),
        lane: 0, lanes: 1, conflict: false
      };
    });
    var unscheduled = Object.keys(uns).map(function (k) {
      var u = uns[k];
      var wku = Object.keys(u.weeks).map(Number).sort(numSort);
      return {
        weeks: wku, weekLabel: inferWeekLabel(u.segs, wku),
        teachers: Object.keys(u.teachers), rooms: Object.keys(u.rooms), segs: u.segs
      };
    });
    var teachers = Object.keys(allTeachers);
    var colorIdx = (typeof state.colors[fav.kcdm] === 'number' ? state.colors[fav.kcdm] : 0) % PALETTE.length;
    return {
      key: fav.jxjhid + '|' + fav.skbjdm,
      jxjhid: fav.jxjhid, kcdm: fav.kcdm, kcmc: fav.kcmc, kcid: fav.kcid,
      skbjdm: fav.skbjdm || '', teacher: fav.teacher || teachers[0] || '', teachers: teachers,
      credits: fav.credits, hours: fav.hours, category: fav.category, nature: fav.nature, exam: fav.exam, unit: fav.unit,
      color: PALETTE[colorIdx], colorIdx: colorIdx,
      sessions: sessions, unscheduled: unscheduled,
      detailOk: !!(entries && entries.length), rawCdmc: fav.cdmc || ''
    };
  }

  function buildModel(favs) {
    var courses = [];
    favs.forEach(function (f) {
      var key = f.jxjhid + '|' + f.skbjdm;
      var hit = state.detailMap[key];
      var entries = (hit && hit.ok) ? hit.entries : [];
      var c = buildCourse(f, entries);
      c.detailOk = !!(hit && hit.ok);
      c.detailError = (hit && !hit.ok) ? hit.error : '';
      courses.push(c);
    });
    var flat = [];
    courses.forEach(function (c) { c.sessions.forEach(function (s) { flat.push({ c: c, s: s }); }); });
    var conflictPairs = 0, conflictKeys = {};
    for (var i = 0; i < flat.length; i++) {
      for (var j = i + 1; j < flat.length; j++) {
        var A = flat[i], B = flat[j];
        if (A.c.key === B.c.key) continue;
        if (A.s.day !== B.s.day) continue;
        if (!(A.s.start <= B.s.end && B.s.start <= A.s.end)) continue;
        if (!hasIntersect(A.s.weeks, B.s.weeks)) continue;
        conflictPairs++;
        conflictKeys[A.c.key] = 1; conflictKeys[B.c.key] = 1;
      }
    }
    var laneInfo = {};
    for (var day = 1; day <= 7; day++) {
      var items = [];
      flat.forEach(function (x, idx) { if (x.s.day === day) items.push({ idx: idx, s: x.s }); });
      items.sort(function (a, b) { return a.s.start - b.s.start || b.s.end - a.s.end; });
      var lanes = [];
      items.forEach(function (it) {
        var placed = false;
        for (var l = 0; l < lanes.length; l++) {
          var conflict = lanes[l].some(function (other) {
            return other.s.start <= it.s.end && it.s.start <= other.s.end && hasIntersect(other.s.weeks, it.s.weeks);
          });
          if (!conflict) { lanes[l].push(it); it.lane = l; placed = true; break; }
        }
        if (!placed) { lanes.push([it]); it.lane = lanes.length - 1; }
      });
      items.forEach(function (it) { laneInfo[it.idx] = { lane: it.lane, count: Math.max(1, lanes.length) }; });
    }
    flat.forEach(function (x, idx) {
      var li = laneInfo[idx];
      x.s.lane = li ? li.lane : 0;
      x.s.lanes = li ? li.count : 1;
      x.s.conflict = !!conflictKeys[x.c.key];
    });
    var unscheduled = [];
    courses.forEach(function (c) { c.unscheduled.forEach(function (u) { unscheduled.push({ c: c, u: u }); }); });
    var totalCredits = 0, scheduledCount = 0, unsCount = 0;
    courses.forEach(function (c) {
      totalCredits += c.credits;
      if (c.sessions.length) scheduledCount++;
      if (c.unscheduled.length) unsCount++;
    });
    var model = {
      courses: courses, sessions: flat, unscheduled: unscheduled,
      totalCredits: Math.round(totalCredits * 100) / 100,
      conflictPairs: conflictPairs, conflictKeys: conflictKeys,
      scheduledCount: scheduledCount, unsCount: unsCount, total: courses.length
    };
    return model;
  }

  // ---------------------------------------------------------------------------
  // 界面
  // ---------------------------------------------------------------------------
  var SVG_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 14h3M13 14h3M8 17h3"/></svg>';
  var SVG_REFRESH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.34 6.34"/><path d="M20 4v7h-7"/></svg>';
  var SVG_MIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>';
  var SVG_DOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M14 9l3 3-3 3"/></svg>';

  var SHELL = [
    '<div class="tt-root" id="tt-root">',
    '  <aside class="tt-panel" id="tt-panel" aria-label="收藏课表">',
    '    <header class="tt-header">',
    '      <div class="tt-brand">',
    '        <div class="tt-logo">' + SVG_CAL + '</div>',
    '        <div class="tt-heading">',
    '          <div class="tt-title-row"><h1 class="tt-title">收藏课表</h1><span class="tt-live tt-loading" id="tt-live"><i></i>正在同步</span></div>',
    '          <div class="tt-sub" id="tt-sub">正在读取选课信息…</div>',
    '        </div>',
    '      </div>',
    '      <div class="tt-actions">',
    '        <button type="button" class="tt-icon-btn" data-act="dock" id="tt-dock-btn" title="切换面板停靠位置（左/右）" aria-label="切换面板停靠位置">' + SVG_DOCK + '</button>',
    '        <button type="button" class="tt-icon-btn" data-act="refresh" id="tt-refresh-btn" title="立即同步收藏" aria-label="立即同步收藏">' + SVG_REFRESH + '</button>',
    '        <button type="button" class="tt-icon-btn" data-act="minimize" title="收起课表（保留后台同步）" aria-label="收起课表">' + SVG_MIN + '</button>',
    '      </div>',
    '    </header>',
    '    <div class="tt-stats" id="tt-stats"></div>',
    '    <div class="tt-toolbar">',
    '      <div class="tt-tabs" role="tablist">',
    '        <button type="button" class="tt-tab" data-act="tab" data-tab="grid" id="tt-tab-grid" role="tab">周课表</button>',
    '        <button type="button" class="tt-tab" data-act="tab" data-tab="list" id="tt-tab-list" role="tab">收藏清单<span class="tt-tab-count" id="tt-list-count">0</span></button>',
    '      </div>',
    '      <div class="tt-tools" id="tt-tools">',
    '        <label class="tt-week-pick" id="tt-week-pick">周次<select id="tt-week-select" aria-label="按教学周筛选"></select></label>',
    '      </div>',
    '    </div>',
    '    <div class="tt-body" id="tt-body"></div>',
    '    <footer class="tt-footer">',
    '      <span class="tt-foot-dot" id="tt-foot-dot"></span>',
    '      <span class="tt-foot-text" id="tt-foot-text">自动同步中，收藏/取消收藏后立即更新</span>',
    '      <span class="tt-foot-time" id="tt-foot-time"></span>',
    '    </footer>',
    '  </aside>',
    '  <button type="button" class="tt-fab" id="tt-fab" data-act="expand" hidden>' + SVG_CAL + '<span>收藏课表</span><b id="tt-fab-count">0</b></button>',
    '  <div class="tt-toast" id="tt-toast" role="status" aria-live="polite"></div>',
    '</div>'
  ].join('\n');

  function $(id) { return state.shadow ? state.shadow.getElementById(id) : null; }

  function createUi() {
    if (state.host && document.documentElement.contains(state.host)) return;
    var host = document.createElement('div');
    host.id = 'tt-fav-timetable-host';
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483000;';
    state.host = host;
    var shadow = host.attachShadow({ mode: 'open' });
    state.shadow = shadow;
    shadow.innerHTML = '<style>' + CSS + '</style>' + SHELL;
    var root = shadow.getElementById('tt-root');
    if (state.dock === 'right') root.classList.add('tt-dock-right');
    (document.documentElement || document.body).appendChild(host);
    bindUi();
    renderLoading();
    renderStatus();
  }

  function bindUi() {
    var shadow = state.shadow;
    shadow.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t) return;
      var act = t.getAttribute('data-act');
      if (act === 'minimize') setCollapsed(true);
      else if (act === 'expand') { setCollapsed(false); refresh(); }
      else if (act === 'refresh') { state.meta = null; refresh(); }
      else if (act === 'dock') toggleDock();
      else if (act === 'tab') switchTab(t.getAttribute('data-tab'));
      else if (act === 'card') focusCourse(t.getAttribute('data-key') || '');
    });
    shadow.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'tt-week-select') {
        state.week = parseInt(e.target.value, 10) || 0;
        renderBody(false);
      }
    });
    window.addEventListener('message', function (ev) {
      if (ev && ev.data && ev.data.__ttExt && ev.data.type === 'api') scheduleRefresh(60);
    });
    window.addEventListener('focus', function () { refresh(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    // 顶层点击（搜索/翻页等）后短时间加速同步，方便在弹窗确认收藏后第一时间看到结果
    document.addEventListener('click', function () { scheduleBurst(); }, true);
  }

  function scheduleRefresh(delay) {
    if (state.burstTimer) return;
    state.burstTimer = setTimeout(function () { state.burstTimer = null; refresh(); }, delay || 60);
  }
  function scheduleBurst() {
    [350, 900, 1600, 2600].forEach(function (ms) {
      setTimeout(function () { if (document.visibilityState !== 'hidden') refresh(); }, ms);
    });
  }

  function setCollapsed(collapsed) {
    state.collapsed = !!collapsed;
    var panel = $('tt-panel'), fab = $('tt-fab');
    if (panel) panel.hidden = state.collapsed;
    if (fab) fab.hidden = !state.collapsed;
    if (!state.collapsed) refresh();
  }
  function toggleDock() {
    state.dock = (state.dock === 'left') ? 'right' : 'left';
    var root = $('tt-root');
    if (root) root.classList.toggle('tt-dock-right', state.dock === 'right');
  }
  function switchTab(tab) {
    if (tab !== 'grid' && tab !== 'list') return;
    state.tab = tab;
    state.focusKey = '';
    var tg = $('tt-tab-grid'), tl = $('tt-tab-list');
    if (tg) tg.classList.toggle('tt-tab-active', tab === 'grid');
    if (tl) tl.classList.toggle('tt-tab-active', tab === 'list');
    var wp = $('tt-week-pick');
    if (wp) wp.hidden = tab !== 'grid';
    renderBody(true);
  }
  function focusCourse(key) {
    state.tab = 'list';
    state.focusKey = key;
    var tg = $('tt-tab-grid'), tl = $('tt-tab-list');
    if (tg) tg.classList.remove('tt-tab-active');
    if (tl) tl.classList.add('tt-tab-active');
    var wp = $('tt-week-pick'); if (wp) wp.hidden = true;
    renderBody(true);
    var row = state.shadow.querySelector('.tt-row.tt-focus');
    if (row && row.scrollIntoView) { try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
  }
  function renderLoading() {
    var body = $('tt-body');
    if (!body) return;
    body.innerHTML = '<div class="tt-loading"><div class="tt-spinner"></div><div>正在读取收藏课程…</div><div class="tt-skel"><span></span><span></span><span></span></div></div>';
  }
  function renderStatus() {
    var live = $('tt-live'), footText = $('tt-foot-text'), footDot = $('tt-foot-dot'), footTime = $('tt-foot-time'), rb = $('tt-refresh-btn');
    if (!live) return;
    if (state.error) {
      live.className = 'tt-live tt-err'; live.innerHTML = '<i></i>同步中断';
      if (footText) {
        footText.className = 'tt-foot-text tt-foot-err';
        footText.textContent = state.error === 'auth'
          ? '登录状态可能已过期，请刷新页面或重新登录后重试'
          : ('同步失败：' + (state.errorText || '请稍后重试'));
      }
      if (footDot) footDot.className = 'tt-foot-dot tt-foot-err';
    } else if (!state.loaded) {
      live.className = 'tt-live tt-loading'; live.innerHTML = '<i></i>正在同步';
      if (footText) { footText.className = 'tt-foot-text'; footText.textContent = '自动同步中，收藏/取消收藏后立即更新'; }
      if (footDot) footDot.className = 'tt-foot-dot';
    } else {
      live.className = 'tt-live'; live.innerHTML = '<i></i>实时同步';
      if (footText) { footText.className = 'tt-foot-text'; footText.textContent = '选择/取消收藏后课表自动更新'; }
      if (footDot) footDot.className = 'tt-foot-dot';
    }
    if (footTime) footTime.textContent = state.lastSync ? '更新于 ' + fmtClock(state.lastSync) : '';
    if (rb) rb.classList.toggle('tt-spinning', !!state.busy);
  }
  function renderHeader() {
    var sub = $('tt-sub');
    if (!sub) return;
    var meta = state.meta || {};
    var text = meta.pcmc || '收藏课程实时汇总';
    sub.textContent = text;
    sub.title = text;
  }
  function renderStats() {
    var box = $('tt-stats');
    if (!box) return;
    var m = state.model;
    if (!m) { box.innerHTML = ''; return; }
    var items = [
      { n: m.total, l: '已收藏', cls: '' },
      { n: fmtCredit(m.totalCredits), l: '总学分', cls: '' },
      { n: m.scheduledCount, l: '排入课表', cls: '' },
      { n: m.conflictPairs, l: '时间冲突', cls: m.conflictPairs ? ' tt-stat-warn' : '' }
    ];
    box.innerHTML = items.map(function (it) {
      return '<div class="tt-stat' + it.cls + '" title="' + esc(it.l) + '"><b>' + esc(it.n) + '</b><span>' + esc(it.l) + '</span></div>';
    }).join('');
  }
  function renderTabs() {
    var m = state.model, cnt = $('tt-list-count');
    if (cnt) cnt.textContent = m ? String(m.total) : '0';
    var tg = $('tt-tab-grid'), tl = $('tt-tab-list');
    if (tg) tg.classList.toggle('tt-tab-active', state.tab === 'grid');
    if (tl) tl.classList.toggle('tt-tab-active', state.tab === 'list');
    var wp = $('tt-week-pick'); if (wp) wp.hidden = state.tab !== 'grid';
    var fabCount = $('tt-fab-count'); if (fabCount && m) fabCount.textContent = String(m.total);
  }
  function renderWeekOptions() {
    var sel = $('tt-week-select');
    if (!sel) return;
    var maxWeek = 18;
    if (state.model) state.model.courses.forEach(function (c) {
      c.sessions.forEach(function (s) { s.weeks.forEach(function (w) { if (w > maxWeek) maxWeek = w; }); });
      c.unscheduled.forEach(function (u) { u.weeks.forEach(function (w) { if (w > maxWeek) maxWeek = w; }); });
    });
    var want = String(state.week || 0) + '|' + maxWeek;
    if (sel.getAttribute('data-sig') !== want) {
      var html = '<option value="0">全部周次</option>';
      for (var w = 1; w <= maxWeek; w++) html += '<option value="' + w + '">第 ' + w + ' 周</option>';
      sel.innerHTML = html;
      sel.setAttribute('data-sig', want);
    }
    sel.value = String(state.week || 0);
  }
  function renderAll(change) {
    if (!state.model) return;
    renderHeader();
    renderStats();
    renderTabs();
    renderWeekOptions();
    renderBody(false);
    renderStatus();
    if (change && (change.added.length || change.removed.length)) showToast(changeText(change));
  }
  function changeText(change) {
    var parts = [];
    function names(list) {
      return list.slice(0, 2).map(function (f) { return '「' + f.kcmc + '」'; }).join('') + (list.length > 2 ? ' 等 ' + list.length + ' 门' : '');
    }
    if (change.added.length) parts.push('新增 ' + names(change.added));
    if (change.removed.length) parts.push('移除 ' + names(change.removed));
    return '已同步 · ' + parts.join('，');
  }
  function showToast(text) {
    var el = $('tt-toast');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('tt-toast-show');
    void el.offsetWidth;
    el.classList.add('tt-toast-show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { el.classList.remove('tt-toast-show'); }, 3200);
  }

  function renderBody(resetScroll) {
    var body = $('tt-body');
    if (!body) return;
    var prevScroll = resetScroll ? 0 : body.scrollTop;
    if (!state.loaded) { renderLoading(); return; }
    var m = state.model;
    if (!m || m.total === 0) {
      body.innerHTML = emptyHtml();
      body.scrollTop = 0;
      return;
    }
    body.innerHTML = state.tab === 'grid' ? gridHtml() : listHtml();
    if (!resetScroll) body.scrollTop = prevScroll;
  }

  function emptyHtml() {
    return '<div class="tt-empty">' +
      '<div class="tt-empty-icon">' + SVG_CAL + '</div>' +
      '<div class="tt-empty-title">还没有收藏课程</div>' +
      '<div class="tt-empty-text">在左侧「选择收藏课程」中点击「选择」收藏你感兴趣的课程，这里会自动生成课表，并在每次收藏或取消时实时更新。</div>' +
      '<div class="tt-sync-hint"><i></i>自动同步已开启</div>' +
      '</div>';
  }

  function gridHtml() {
    var m = state.model, week = state.week;
    var filtered = m.sessions.filter(function (x) { return !week || x.s.weeks.indexOf(week) >= 0; });
    var hasWeekend = m.sessions.some(function (x) { return x.s.day >= 6; });
    var days = hasWeekend ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5];
    var uns = m.unscheduled.filter(function (x) { return !week || x.u.weeks.indexOf(week) >= 0; });
    var html = '';
    if (m.sessions.length === 0) {
      html += '<div class="tt-note">收藏的课程都没有安排具体上课时间，已列在下方清单中。</div>';
      return html + unscheduledHtml(uns);
    }
    var grid = '<div class="tt-grid-wrap">';
    grid += '<div class="tt-grid" style="--days:' + days.length + '">';
    grid += '<div class="tt-corner">节次</div>';
    days.forEach(function (d) { grid += '<div class="tt-day-head' + (d > 5 ? ' tt-weekend' : '') + '">' + DAY_NAMES[d] + '</div>'; });
    for (var p = 1; p <= 12; p++) {
      var endCls = (p === 4 || p === 8) ? ' tt-group-end' : '';
      grid += '<div class="tt-period' + endCls + '"><span class="tt-pnum">' + p + '</span>' + (PERIOD_START[p] ? '<span class="tt-ptime">' + PERIOD_START[p] + '</span>' : '') + '</div>';
      for (var di = 0; di < days.length; di++) {
        var d = days[di];
        grid += '<div class="tt-slot' + (d > 5 ? ' tt-weekend' : '') + endCls + '"></div>';
      }
    }
    grid += '</div>';
    // 卡片层
    grid += '<div class="tt-layer" style="grid-template-columns: repeat(' + days.length + ', minmax(0, 1fr));">';
    filtered.forEach(function (x) {
      var s = x.s, c = x.c;
      var di = days.indexOf(s.day);
      if (di < 0) return;
      var span = s.end - s.start + 1;
      var rooms = (s.rooms || []).join(' / ');
      var roomShort = rooms || '地点待定';
      var wk = weekText(s);
      var tchr = teacherText(c, s.teachers);
      var cls = 'tt-card tt-span' + span;
      if (s.conflict) cls += ' tt-conflict';
      if (state.newKeys && state.newKeys[c.key]) cls += ' tt-new';
      if (!c.detailOk) cls += ' tt-partial';
      var title = sessionTitle(c, s) + (c.detailOk ? '' : '\n（详情仍在加载，稍后自动更新）');
      grid += '<button type="button" class="' + cls + '" data-act="card" data-key="' + esc(c.key) + '"' +
        ' style="--bg:' + c.color.bg + ';--bd:' + c.color.bd + ';--tx:' + c.color.tx + ';grid-column:' + (di + 1) + ';grid-row:' + s.start + '/' + (s.end + 1) + ';--lane:' + s.lane + ';--lanes:' + s.lanes + ';"' +
        ' title="' + esc(title) + '" aria-label="' + esc(c.kcmc + ' ' + DAY_NAMES[s.day] + ' ' + s.start + '-' + s.end + '节 ' + wk) + '">' +
        '<span class="tt-card-name">' + esc(c.kcmc) + '</span>' +
        '<span class="tt-card-room">' + esc(roomShort) + '</span>' +
        '<span class="tt-card-weeks">' + esc(wk) + (tchr ? ' · ' + esc(tchr) : '') + '</span>' +
        '</button>';
    });
    grid += '</div>';
    if (!filtered.length) grid += '<div class="tt-empty-float">' + (week ? '第 ' + week + ' 周没有排课' : '暂无排课课程') + '</div>';
    grid += '</div>';
    html += grid;
    html += unscheduledHtml(uns);
    return html;
  }

  function unscheduledHtml(uns) {
    if (!uns || !uns.length) return '';
    var items = uns.map(function (x) {
      var c = x.c, u = x.u;
      var wk = weekText(u);
      var tchr = teacherText(c, u.teachers);
      var sub = [tchr, wk, '不排时间 · 不排地点'].filter(Boolean).join(' · ');
      return '<div class="tt-unsched-item" title="' + esc(unsTitle(c, u)) + '">' +
        '<span class="tt-unsched-dot" style="background:' + c.color.bd + '"></span>' +
        '<div class="tt-unsched-main">' +
        '<div class="tt-unsched-name">' + esc(c.kcmc) + '<span class="tt-mini-code">' + esc(c.kcdm) + (classShort(c) ? '-' + esc(classShort(c)) : '') + '</span></div>' +
        '<div class="tt-unsched-sub">' + esc(sub) + '</div>' +
        '</div>' +
        '<span class="tt-unsched-credit">' + esc(fmtCredit(c.credits)) + ' 学分</span>' +
        '</div>';
    }).join('');
    return '<div class="tt-unsched">' +
      '<div class="tt-unsched-head"><span class="tt-unsched-title">不排时间</span><span class="tt-unsched-count">' + uns.length + ' 门</span><span class="tt-unsched-hint">不计入周课表</span></div>' +
      '<div class="tt-unsched-items">' + items + '</div>' +
      '</div>';
  }

  function courseSortKey(c) {
    if (!c.sessions.length) return 99999;
    var best = 99999;
    c.sessions.forEach(function (s) { var k = s.day * 100 + s.start; if (k < best) best = k; });
    return best;
  }

  function listHtml() {
    var m = state.model;
    var courses = m.courses.slice().sort(function (a, b) {
      var d = courseSortKey(a) - courseSortKey(b);
      if (d) return d;
      return String(a.kcmc).localeCompare(String(b.kcmc), 'zh-Hans-CN');
    });
    var rows = courses.map(function (c) {
      var cls = 'tt-row' + (state.focusKey === c.key ? ' tt-focus' : '') + (state.newKeys && state.newKeys[c.key] ? ' tt-new' : '');
      var teachers = teacherText(c);
      var catShort = (c.category || '').split('/').pop() || '';
      var metaLine = [c.skbjdm || '班级待定', teachers, catShort].filter(Boolean).join(' · ');
      var sessionsHtml = '';
      c.sessions.forEach(function (s) {
        var rooms = (s.rooms && s.rooms.length) ? s.rooms.join(' / ') : '地点待定';
        sessionsHtml += '<div class="tt-row-session" title="' + esc(sessionTitle(c, s)) + '">' +
          '<span class="tt-chip" style="--bg:' + c.color.bg + ';--tx:' + c.color.tx + '">' + DAY_NAMES[s.day] + ' ' + s.start + '-' + s.end + '节</span>' +
          '<span>' + esc(weekText(s)) + '</span><span class="tt-sep">·</span><span class="tt-room">' + esc(rooms) + '</span>' +
          '</div>';
      });
      c.unscheduled.forEach(function (u) {
        var extra = (u.rooms && u.rooms.length) ? u.rooms.join(' / ') : '不排地点';
        sessionsHtml += '<div class="tt-row-session" title="' + esc(unsTitle(c, u)) + '">' +
          '<span class="tt-chip tt-chip-uns">不排时间</span>' +
          '<span>' + esc(weekText(u)) + '</span><span class="tt-sep">·</span><span class="tt-room">' + esc(extra) + '</span>' +
          '</div>';
      });
      var raw = (c.rawCdmc || '').trim();
      var rawHtml = '';
      return '<div class="' + cls + '" data-key="' + esc(c.key) + '" title="' + esc(c.kcmc + '（' + c.kcdm + (classShort(c) ? '-' + classShort(c) : '') + '）\n' + c.category + '\n教师：' + ((c.teachers && c.teachers.length) ? c.teachers.join('、') : (c.teacher || '—')) + '\n开课单位：' + (c.unit || '—') + '\n上课班级：' + (c.skbjdm || '—')) + '">' +
        '<span class="tt-swatch" style="--bd:' + c.color.bd + ';background:' + c.color.bd + ';"></span>' +
        '<div class="tt-row-main">' +
        '<div class="tt-row-title"><span class="tt-row-name">' + esc(c.kcmc) + '</span>' +
        '<span class="tt-code">' + esc(c.kcdm) + '</span>' +
        '<span class="tt-credit">' + esc(fmtCredit(c.credits)) + ' 学分 · ' + esc(c.hours) + ' 学时</span></div>' +
        '<div class="tt-row-meta" title="' + esc(metaLine) + '">' + esc(metaLine) + '</div>' +
        '<div class="tt-row-sessions">' + (sessionsHtml || '<div class="tt-row-session tt-room">暂无上课安排</div>') + '</div>' +
        rawHtml +
        '</div></div>';
    }).join('');
    return '<div class="tt-list">' + rows + '</div>';
  }

  // ---------------------------------------------------------------------------
  // 启动
  // ---------------------------------------------------------------------------
  function start() {
    createUi();
    window.__TT_TIMETABLE__ = {
      version: VERSION,
      refresh: function () { state.meta = null; refresh(); },
      wake: function () { setCollapsed(false); refresh(); },
      state: state
    };
    refresh();
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollTimer = setInterval(function () {
      if (document.visibilityState === 'hidden') return;
      refresh();
    }, 1000);
  }

  if (document.documentElement) start();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
