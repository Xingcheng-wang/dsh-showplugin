/**
 * Client half of @local/dsh-cordis-composition.
 *
 * One Plugins-page tab: the whole composition as a draggable force-directed
 * plane. Rendering is a single canvas (hundreds of nodes stay smooth), while
 * React owns the toolbar, the state ribbon and the detail panel.
 *
 * Data comes from the Host half's read-only routes under /cordis/api. Live
 * updates arrive as an SSE revision signal; each revision re-reads the plane.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-cordis-composition',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useCallback, useMemo } = React

    const NS = 'cordis-composition'

    const DICTIONARIES = {
      zh: {
        tab: '运行状态',
        title: 'Cordis 组成',
        subtitle: '这些插件咬合成当前的 Harness',
        loading: '载入中…',
        refresh: '刷新',
        relayout: '重新布局',
        fit: '适配视图',
        zoomIn: '放大',
        zoomOut: '缩小',
        full: '全屏',
        exitFull: '退出全屏',
        search: '搜索插件…',
        entries: '部件',
        services: '服务',
        problems: '问题',
        linked: '有连接',
        drag: '拖拽节点 · 滚轮缩放 · 空白处平移',
        empty: '暂无数据',
        clear: '清除选择',
        requires: '依赖的服务',
        provides: '提供的服务',
        listens: '监听的事件',
        logs: '日志',
        children: '子 fiber',
        siblings: '兄弟条目',
        childEntries: '子条目',
        entryTitle: '条目',
        module: '模块',
        group: '分组',
        disabled: '已禁用',
        plugin: '插件',
        fiberTitle: 'Fiber',
        copy: '复制',
        copied: '已复制',
        timing: '运行时间',
        effects: '注册项',
        config: '配置',
        patch: 'patch 行',
        restarts: '重启',
        loads: '载入',
        sinceBoot: '启动至今',
        observedFor: '已观测',
        stateFor: '当前状态持续',
        neverObserved: '早于本观测',
        errorTitle: '错误堆栈',
        changedLabel: '变化',
        soleProvider: '唯一提供',
        soleConsumer: '唯一消费者',
        impact: '影响面',
        teardown: '上次卸载耗时',
        slowTeardown: '偏慢',
        declared: '声明未加载',
        assurance: '只统计 Cordis 托管、已登记的注册项；没登记过的外部资源无法证明已释放',
        unused: '无人使用',
        viewTable: '表',
        export: '导出',
        copyTable: '复制表格',
        cyclesLabel: '依赖环',
        colEntry: '条目',
        colState: '状态',
        colDeps: '依赖',
        colConsumers: '消费者',
        colListens: '监听',
        colWarns: '告警',
        colRestarts: '重启',
        colPackage: '包名',
        colOrigin: '来源',
        originOfficial: '官方',
        originCommunity: '社区',
        originAll: '全部',
        colorBy: '着色',
        colorState: '状态',
        colorOrigin: '来源',
        groupOverview: '概况',
        groupInterface: '接口',
        groupRegistrations: '注册项',
        groupStructure: '结构',
        groupDiagnostics: '诊断',
        groupConfig: '配置',
        configNormalized: '配置已由 schema 规范化，生效值可能与你写的不一致',
        branches: '分支',
        viewGraph: '图',
        viewMind: '导图',
        transitions: '最近状态迁移',
        noData: '无',
        consumers: '消费者',
        dispatches: '次派发',
        ok: '满足',
        missing: '缺失',
        selectHint: '点一个节点查看详情',
        server: '数据端点不可用：',
        state_active: '活跃',
        state_pending: '待就绪',
        state_failed: '失败',
        state_disabled: '已禁用',
        state_unloading: '卸载中',
        state_not_started: '未启动',
        state_unknown: '未知',
      },
      en: {
        tab: 'Runtime state',
        title: 'Cordis composition',
        subtitle: 'The plugins this Harness is assembled from',
        loading: 'Loading…',
        refresh: 'Refresh',
        relayout: 'Re-layout',
        fit: 'Fit view',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        full: 'Fullscreen',
        exitFull: 'Exit fullscreen',
        search: 'Search plugins…',
        entries: 'entries',
        services: 'services',
        problems: 'problems',
        linked: 'linked',
        drag: 'Drag nodes · scroll to zoom · drag the background to pan',
        empty: 'No data',
        clear: 'Clear selection',
        requires: 'Requires',
        provides: 'Provides',
        listens: 'Listens to',
        logs: 'Log records',
        children: 'Child fibers',
        siblings: 'Siblings',
        childEntries: 'Child entries',
        entryTitle: 'Entry',
        module: 'module',
        group: 'group',
        disabled: 'disabled',
        plugin: 'plugin',
        fiberTitle: 'Fiber',
        copy: 'Copy',
        copied: 'Copied',
        timing: 'Timing',
        effects: 'Registrations',
        config: 'Config',
        patch: 'Patch row',
        restarts: 'restarts',
        loads: 'loads',
        sinceBoot: 'since boot',
        observedFor: 'observed',
        stateFor: 'in current state',
        neverObserved: 'before this observer',
        errorTitle: 'Error stack',
        changedLabel: 'changed',
        soleProvider: 'sole provider',
        soleConsumer: 'sole consumer',
        impact: 'Blast radius',
        teardown: 'Last teardown',
        slowTeardown: 'slow',
        declared: 'declared, not loaded',
        assurance: 'Only Cordis-managed registrations are counted; external resources that were never registered cannot be proven released',
        unused: 'unused',
        viewTable: 'Table',
        export: 'Export',
        copyTable: 'Copy table',
        cyclesLabel: 'cycles',
        colEntry: 'Entry',
        colState: 'State',
        colDeps: 'Deps',
        colConsumers: 'Consumers',
        colListens: 'Listens',
        colWarns: 'Warns',
        colRestarts: 'Restarts',
        colPackage: 'Package',
        colOrigin: 'Source',
        originOfficial: 'official',
        originCommunity: 'community',
        originAll: 'all',
        colorBy: 'Color',
        colorState: 'state',
        colorOrigin: 'source',
        groupOverview: 'Overview',
        groupInterface: 'Interfaces',
        groupRegistrations: 'Registrations',
        groupStructure: 'Structure',
        groupDiagnostics: 'Diagnostics',
        groupConfig: 'Config',
        configNormalized: 'Config was normalized by its schema; the effective value may differ',
        branches: 'branches',
        viewGraph: 'Graph',
        viewMind: 'Mind map',
        transitions: 'Recent transitions',
        noData: 'none',
        consumers: 'consumers',
        dispatches: 'dispatches',
        ok: 'ok',
        missing: 'missing',
        selectHint: 'Select a node to inspect it',
        server: 'Data endpoint unavailable: ',
        state_active: 'active',
        state_pending: 'pending',
        state_failed: 'failed',
        state_disabled: 'disabled',
        state_unloading: 'unloading',
        state_not_started: 'not started',
        state_unknown: 'unknown',
      },
    }

    const FALLBACK = {
      base: '#ffffff',
      layer: '#f7f7f8',
      border: '#e3e3e6',
      strong: '#c9c9ce',
      text: '#17171a',
      dim: '#6b6b73',
      brand: '#2e7cf6',
      ok: '#2f9e44',
      warn: '#d98600',
      err: '#d64545',
      idle: '#a9a9b0',
    }

    const CSS = `
.cc-root{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;min-width:0;font-size:12px;color:var(--dsw-alias-label-primary,#17171a)}
.cc-bar{display:flex;align-items:center;gap:8px;row-gap:8px;flex-wrap:wrap;min-width:0}
.cc-head{display:flex;flex-direction:column;gap:1px;margin-right:4px}
.cc-title{font-size:14px;font-weight:600;line-height:1.2;letter-spacing:-.01em}
.cc-sub{font-size:11px;color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-pill{display:inline-flex;align-items:baseline;gap:5px;padding:2px 9px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-layer-1,#f7f7f8);font-size:11px;color:var(--dsw-alias-label-secondary,#6b6b73);white-space:nowrap;line-height:1.6}
.cc-pill b{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#17171a)}
.cc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:0 0 auto;height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-layer-1,#f7f7f8);color:var(--dsw-alias-label-primary,#17171a);font-size:11.5px;font-weight:500;line-height:1;cursor:pointer;user-select:none;white-space:nowrap;box-shadow:0 1px 2px rgba(0,0,0,.04);transition:background .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease}
.cc-btn:hover{background:var(--dsw-alias-bg-layer-2,#efeff1);border-color:var(--dsw-alias-border-l2,#c9c9ce);box-shadow:0 2px 6px rgba(0,0,0,.07)}
.cc-btn:active{background:var(--dsw-alias-bg-layer-2,#efeff1);box-shadow:none}
.cc-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:2px}
.cc-btn[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary,#2e7cf6);color:var(--dsw-alias-brand-primary,#2e7cf6)}
.cc-btn:disabled{opacity:.55;cursor:default;box-shadow:none}
.cc-btn:disabled:hover{background:var(--dsw-alias-bg-layer-1,#f7f7f8);border-color:var(--dsw-alias-border-l1,#e3e3e6);box-shadow:none}
.cc-spin{animation:cc-rotate .9s linear infinite}
@keyframes cc-rotate{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.cc-spin{animation:none}}
.cc-search{height:30px;padding:0 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-layer-1,#f7f7f8);color:var(--dsw-alias-label-primary,#17171a);font-size:11.5px;min-width:170px;outline:none;transition:border-color .16s ease,box-shadow .16s ease}
.cc-search::placeholder{color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-search:focus{border-color:var(--dsw-alias-brand-primary,#2e7cf6);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#2e7cf6) 16%,transparent)}
.cc-main{display:flex;gap:10px;flex:1;min-height:0}
.cc-card{position:relative;flex:1;min-width:0;min-height:340px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-layer-1,#f7f7f8)}
.cc-canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
.cc-canvas[data-drag="true"]{cursor:grabbing}
.cc-zoom{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;z-index:2;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:9px;overflow:hidden;background:var(--dsw-alias-bg-overlay,#fff);box-shadow:0 1px 2px rgba(0,0,0,.05),0 4px 14px rgba(0,0,0,.06)}
.cc-zbtn{width:32px;height:32px;padding:0;border:none;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:transparent;color:var(--dsw-alias-label-secondary,#6b6b73);cursor:pointer;display:grid;place-items:center;transition:background .16s ease,color .16s ease}
.cc-zbtn:last-child{border-bottom:none}
.cc-zbtn:hover{background:var(--dsw-alias-bg-layer-2,#efeff1);color:var(--dsw-alias-label-primary,#17171a)}
.cc-zbtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:-2px}
.cc-hud{position:absolute;left:10px;bottom:10px;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;max-width:calc(100% - 20px);font-size:10px;color:var(--dsw-alias-label-secondary,#6b6b73);background:color-mix(in srgb,var(--dsw-alias-bg-overlay,#fff) 86%,transparent);border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:10px;padding:4px 10px;pointer-events:none}
.cc-hud i{display:inline-flex;align-items:center;gap:4px;font-style:normal}
.cc-hud button{pointer-events:auto;display:inline-flex;align-items:center;gap:4px;padding:0;border:none;background:transparent;color:inherit;font:inherit;cursor:pointer;border-radius:4px}
.cc-hud button:hover{color:var(--dsw-alias-label-primary,#17171a)}
.cc-hud button[data-on="true"]{color:var(--dsw-alias-label-primary,#17171a);font-weight:600}
.cc-hud button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:2px}
.cc-dot{width:7px;height:7px;border-radius:50%;display:inline-block}
.cc-tip{position:absolute;z-index:3;pointer-events:none;max-width:320px;padding:5px 8px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-overlay,#fff);color:var(--dsw-alias-label-primary,#17171a);font-size:11px;line-height:1.45;box-shadow:0 6px 20px rgba(0,0,0,.12);transform:translate(-50%,-130%)}
.cc-tip code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}
.cc-tip small{display:block;color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-panel{width:372px;flex:0 0 372px;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-layer-1,#f7f7f8)}
.cc-ph{position:relative;display:flex;flex-direction:column;gap:4px;padding:11px 13px 10px 15px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6)}
.cc-accent{position:absolute;left:0;top:0;bottom:0;width:3px}
.cc-ph-top{display:flex;align-items:center;gap:8px;min-width:0}
.cc-ph-name{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#17171a);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;letter-spacing:-.01em}
.cc-ph-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;color:var(--dsw-alias-label-secondary,#6b6b73);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cc-ph-tags{display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:1px}
.cc-badge{font-size:10px;padding:1px 8px;border-radius:999px;border:1px solid currentColor;white-space:nowrap;line-height:1.8;font-weight:500}
.cc-pb{flex:1;min-height:0;overflow:auto;padding:4px 13px 14px}
.cc-block{display:flex;flex-direction:column;gap:9px}
.cc-group{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:9px;margin:16px 0 2px;padding:6px 0 4px;background:var(--dsw-alias-bg-layer-1,#f7f7f8);font-size:9.5px;font-weight:600;letter-spacing:.09em;text-transform:uppercase;color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-block:first-child .cc-group{margin-top:4px}
.cc-group::after{content:'';flex:1;height:1px;background:var(--dsw-alias-border-l1,#e3e3e6)}
.cc-sec{margin-bottom:14px}
.cc-sec:last-child{margin-bottom:0}
.cc-st{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary,#6b6b73);margin-bottom:6px;display:flex;gap:6px;align-items:baseline}
.cc-st span{letter-spacing:0;text-transform:none;font-size:10px}
.cc-row{display:flex;gap:8px;align-items:baseline;padding:4px 4px 4px 0;margin:0 -4px 0 0;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);line-height:1.5;border-radius:3px}
.cc-row:last-child{border-bottom:none}
.cc-row-tags{display:inline-flex;gap:4px;margin-left:5px;flex:0 0 auto}
.cc-row-tags .cc-tag{font-size:9.5px;padding:0 4px}
.cc-row code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;word-break:break-all}
.cc-row span{font-size:11px;color:var(--dsw-alias-label-secondary,#6b6b73);margin-left:auto;text-align:right;white-space:nowrap}
.cc-good{color:var(--dsw-alias-state-success-primary,#2f9e44)}
.cc-bad{color:var(--dsw-alias-state-error-primary,#d64545)}
.cc-muted{color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-ribbon{display:flex;flex-wrap:wrap;gap:1.5px;align-items:center;padding:0 2px 2px}
.cc-cell{width:10px;height:10px;border-radius:3px;padding:0;border:1px solid transparent;cursor:pointer;transition:box-shadow .12s ease}
.cc-cell:hover{box-shadow:0 0 0 2px var(--dsw-alias-bg-layer-1,#f7f7f8),0 0 0 3px var(--dsw-alias-label-primary,#17171a)}
.cc-cell:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:1px}
.cc-cell[data-sel="true"]{box-shadow:0 0 0 2px var(--dsw-alias-label-primary,#17171a)}
.cc-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:10px;color:var(--dsw-alias-label-secondary,#6b6b73);align-items:center}
.cc-note{margin-left:auto;font-size:10px;color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-empty{display:grid;place-items:center;height:100%;color:var(--dsw-alias-label-secondary,#6b6b73);font-size:12px}
.cc-seg{display:inline-flex;flex:0 0 auto;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1,#f7f7f8)}
.cc-segbtn{height:30px;padding:0 12px;border:none;background:transparent;color:var(--dsw-alias-label-secondary,#6b6b73);font-size:11.5px;line-height:1;cursor:pointer;transition:background .16s ease,color .16s ease}
.cc-segbtn:hover{color:var(--dsw-alias-label-primary,#17171a);background:var(--dsw-alias-bg-layer-2,#efeff1)}
.cc-segbtn[data-on="true"]{background:var(--dsw-alias-bg-overlay,#fff);color:var(--dsw-alias-label-primary,#17171a);font-weight:600;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1,#e3e3e6)}
.cc-segbtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:-2px}
.cc-rowbtn{display:flex;gap:8px;align-items:baseline;width:100%;padding:3px 0;border:none;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;line-height:1.4}
.cc-rowbtn:hover{background:var(--dsw-alias-bg-layer-2,#efeff1)}
.cc-rowbtn:last-child{border-bottom:none}
.cc-kv{display:grid;grid-template-columns:minmax(62px,auto) 1fr;gap:5px 14px;font-size:11px;line-height:1.5}
.cc-kv dt{color:var(--dsw-alias-label-secondary,#6b6b73);white-space:nowrap}
.cc-kv dd{margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--dsw-alias-label-primary,#17171a);overflow-wrap:anywhere}
.cc-copy{width:24px;height:24px;flex:0 0 auto;display:grid;place-items:center;padding:0;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:transparent;color:var(--dsw-alias-label-secondary,#6b6b73);cursor:pointer;transition:color .16s ease,background .16s ease}
.cc-copy:hover{color:var(--dsw-alias-label-primary,#17171a);background:var(--dsw-alias-bg-layer-2,#efeff1)}
.cc-copy:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:1px}
.cc-code{margin:4px 0 0;padding:6px 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#17171a);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto}
.cc-tag{font-size:10px;padding:0 5px;border-radius:4px;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);color:var(--dsw-alias-label-secondary,#6b6b73);white-space:nowrap}
.cc-wrap{flex:1;min-width:0;min-height:340px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,#e3e3e6);border-radius:12px;background:var(--dsw-alias-bg-layer-1,#f7f7f8)}
.cc-toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);background:var(--dsw-alias-bg-layer-1,#f7f7f8)}
.cc-table{width:100%;border-collapse:separate;border-spacing:0;font-size:11.5px}
.cc-table th{position:sticky;top:41px;z-index:1;background:var(--dsw-alias-bg-layer-2,#efeff1);text-align:left;font-weight:600;font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-secondary,#6b6b73);padding:7px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);white-space:nowrap;cursor:pointer;user-select:none}
.cc-table th:hover{color:var(--dsw-alias-label-primary,#17171a)}
.cc-table th[data-on="true"]{color:var(--dsw-alias-brand-primary,#2e7cf6)}
.cc-table th[data-on="true"]::after{content:' ↗';font-size:9px}
.cc-table th[data-dir="-1"]::after{content:' ↘'}
.cc-table td{padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,#e3e3e6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:360px}
.cc-table tbody tr{cursor:pointer;outline:none}
.cc-table tbody tr:hover td{background:var(--dsw-alias-bg-layer-2,#efeff1)}
.cc-table tbody tr:focus-visible td{background:var(--dsw-alias-bg-layer-2,#efeff1);box-shadow:inset 0 -2px 0 var(--dsw-alias-brand-primary,#2e7cf6)}
.cc-table tbody tr[data-sel="true"] td{background:var(--dsw-alias-bg-layer-2,#efeff1)}
.cc-table tbody tr[data-sel="true"] td:first-child{box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary,#2e7cf6)}
.cc-num{text-align:right;font-variant-numeric:tabular-nums}
.cc-pill-btn{cursor:pointer;font-family:inherit;transition:border-color .16s ease,color .16s ease}
.cc-pill-btn:hover{border-color:var(--dsw-alias-border-l2,#c9c9ce);color:var(--dsw-alias-label-primary,#17171a)}
.cc-pill-btn[data-on="true"]{border-color:var(--dsw-alias-brand-primary,#2e7cf6);color:var(--dsw-alias-brand-primary,#2e7cf6)}
.cc-pill-btn:disabled{opacity:.55;cursor:default}
.cc-pill-btn:disabled:hover{border-color:var(--dsw-alias-border-l1,#e3e3e6);color:var(--dsw-alias-label-secondary,#6b6b73)}
.cc-pill-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2e7cf6);outline-offset:2px}
.cc-err{padding:6px 10px;border-radius:7px;border:1px solid var(--dsw-alias-state-error-primary,#d64545);color:var(--dsw-alias-state-error-primary,#d64545);font-size:11px}
`

    function fallbackT(key) {
      return DICTIONARIES.en[key] ?? key
    }

    function readVar(name, fallback) {
      try {
        const value = getComputedStyle(document.body).getPropertyValue(name)
        const text = String(value || '').trim()
        return text || fallback
      } catch {
        return fallback
      }
    }

    function readPalette() {
      return {
        base: readVar('--dsw-alias-bg-base', FALLBACK.base),
        layer: readVar('--dsw-alias-bg-layer-1', FALLBACK.layer),
        border: readVar('--dsw-alias-border-l1', FALLBACK.border),
        strong: readVar('--dsw-alias-border-l2', FALLBACK.strong),
        text: readVar('--dsw-alias-label-primary', FALLBACK.text),
        dim: readVar('--dsw-alias-label-secondary', FALLBACK.dim),
        brand: readVar('--dsw-alias-brand-primary', FALLBACK.brand),
        ok: readVar('--dsw-alias-state-success-primary', FALLBACK.ok),
        warn: readVar('--dsw-alias-state-warn-primary', FALLBACK.warn),
        err: readVar('--dsw-alias-state-error-primary', FALLBACK.err),
        idle: readVar('--dsw-alias-state-idle-primary', FALLBACK.idle),
      }
    }

    function stateColor(palette, state) {
      if (state === 'active') return palette.ok
      if (state === 'pending') return palette.warn
      if (state === 'failed') return palette.err
      if (state === 'unloading') return palette.brand
      return palette.idle
    }

    // "Ships with the installation" reads as the neutral baseline; "added to
    // this profile" takes the accent, so the extras are the ones that stand out.
    function originColor(palette, origin) {
      return origin === 'community' ? palette.brand : palette.idle
    }

    function radiusOf(node) {
      const pressure = (node.consumers || 0) + (node.warns || 0) * 3
      return 3.2 + Math.min(9, Math.log2(1 + pressure) * 2.2)
    }

    function shortLabel(node) {
      if (node.kind === 'root') return 'root'
      if (node.kind === 'fiber') {
        const label = String(node.label || '')
        return label && label !== '(unnamed)' ? label.slice(0, 24) : String(node.k)
      }
      const tail = String(node.k).split(':').pop()
      return tail || String(node.k)
    }

    // Stroke-only icons: punctuation glyphs render differently on every platform.
    const ICON_PATHS = {
      plus: 'M12 5v14M5 12h14',
      minus: 'M5 12h14',
      fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
      full: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
      close: 'M6 6l12 12M18 6L6 18',
      refresh: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4',
      copy: 'M9 9h9v9H9zM6 15V6a2 2 0 0 1 2-2h9',
      check: 'M5 12l5 5L20 7',
    }

    function Icon(props) {
      const size = props.size || 14
      return h(
        'svg',
        {
          className: props.className || undefined,
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: props.weight || 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
          style: { display: 'block', flex: '0 0 auto' },
        },
        h('path', { d: ICON_PATHS[props.name] || '' }),
      )
    }

    async function getJson(path) {
      const response = await fetch(path, { cache: 'no-store', headers: { accept: 'application/json' } })
      if (!response.ok) throw new Error(`${path} → HTTP ${response.status}`)
      return await response.json()
    }

    function stateWord(t, state) {
      return t('state_' + String(state || 'unknown').replace(/\s+/g, '_'))
    }

    // ---------------------------------------------------------------- ribbon

    function Ribbon(props) {
      const cells = props.cells || []
      const filter = props.originFilter || 'all'
      const stateFilter = props.stateFilter || 'all'
      const originMode = props.colorBy === 'origin'
      const cellStyle = (cell) => {
        const paint = originMode ? originColor(props.palette, cell.origin) : stateColor(props.palette, cell.state)
        const hollow = cell.state === 'pending' || cell.state === 'not started'
        const matched = (filter === 'all' || cell.origin === filter) && (stateFilter === 'all' || cell.state === stateFilter)
        return {
          background: hollow ? `color-mix(in srgb, ${paint} 28%, transparent)` : paint,
          borderColor: cell.state === 'failed' ? props.palette.err : hollow ? paint : 'transparent',
          borderStyle: hollow ? 'dashed' : 'solid',
          opacity: (cell.state === 'disabled' ? 0.4 : 1) * (matched ? 1 : 0.2),
          boxShadow: props.changed && props.changed.has(cell.k) ? `0 0 0 2px ${props.palette.brand}` : undefined,
        }
      }
      return h(
        'div',
        { className: 'cc-ribbon' },
        cells.map((cell) =>
          h('button', {
            key: cell.k,
            type: 'button',
            className: 'cc-cell',
            'data-sel': cell.k === props.selected ? 'true' : 'false',
            title: `${cell.k}\n${stateWord(props.t, cell.state)} · ${cell.origin === 'official' ? props.t('originOfficial') : props.t('originCommunity')}${cell.consumers ? ` · ${cell.consumers} consumers` : ''}`,
            'aria-label': cell.k,
            onClick: () => props.onSelect(cell.k),
            style: cellStyle(cell),
          }),
        ),
      )
    }

    function Legend(props) {
      const states = ['active', 'pending', 'failed', 'disabled']
      return h(
        'div',
        { className: 'cc-legend' },
        states.map((state) =>
          h(
            'span',
            { key: state, style: { display: 'inline-flex', alignItems: 'center', gap: 4 } },
            h('i', {
              className: 'cc-dot',
              style: {
                background: state === 'pending' ? 'transparent' : stateColor(props.palette, state),
                border: state === 'pending' ? `1px dashed ${stateColor(props.palette, state)}` : 'none',
              },
            }),
            stateWord(props.t, state),
          ),
        ),
        h('span', { className: 'cc-note' }, props.note),
      )
    }

    // ------------------------------------------------------------ detail view

    function Section(props) {
      return h(
        'div',
        { className: 'cc-sec' },
        h(
          'div',
          { className: 'cc-st' },
          props.title,
          props.hint ? h('span', null, props.hint) : null,
          props.action ? h('span', { style: { marginLeft: 'auto' } }, props.action) : null,
        ),
        props.children,
      )
    }

    /** Clipboard write with the legacy textarea path as a fallback. */
    function writeClipboard(text) {
      const value = String(text || '')
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          return navigator.clipboard.writeText(value).catch(() => {})
        }
      } catch {
        /* fall through to the textarea path */
      }
      try {
        const area = document.createElement('textarea')
        area.value = value
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        document.execCommand('copy')
        document.body.removeChild(area)
      } catch {
        /* the text stays selectable on screen */
      }
      return Promise.resolve()
    }

    function CopyButton(props) {
      const [done, setDone] = useState(false)
      const copy = () => {
        writeClipboard(props.text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1200)
        })
      }
      return h(
        'button',
        {
          type: 'button',
          className: 'cc-copy',
          title: done ? props.t('copied') : props.t('copy'),
          'aria-label': done ? props.t('copied') : props.t('copy'),
          onClick: copy,
        },
        h(Icon, { name: done ? 'check' : 'copy', size: 12 }),
      )
    }

    function fmtAgo(ms) {
      if (!(ms >= 0)) return '—'
      const seconds = Math.floor(ms / 1000)
      if (seconds < 60) return `${seconds}s`
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return `${minutes}m`
      const hours = Math.floor(minutes / 60)
      if (hours < 48) return `${hours}h${minutes % 60}m`
      return `${Math.floor(hours / 24)}d${hours % 24}h`
    }

    /** Short durations keep the millisecond detail that fmtAgo rounds away. */
    function fmtMs(ms) {
      if (!(ms >= 0)) return '—'
      if (ms < 1000) return `${Math.round(ms)}ms`
      return `${(ms / 1000).toFixed(1)}s`
    }

    function Row(props) {
      const content = [
        h('code', { key: 'main', className: props.tone || undefined }, props.main),
        props.tags && props.tags.length
          ? h(
              'span',
              { key: 'tags', className: 'cc-row-tags' },
              props.tags.map((tag) => h('span', { key: tag, className: 'cc-tag' }, tag)),
            )
          : null,
        props.side ? h('span', { key: 'side' }, props.side) : null,
      ]
      if (!props.onClick) return h('div', { className: 'cc-row' }, content)
      return h('button', { type: 'button', className: 'cc-rowbtn', onClick: props.onClick, title: props.main }, content)
    }

    function Definition(props) {
      const rows = []
      for (const [key, value] of props.entries || []) {
        if (value === null || value === undefined || value === '') continue
        rows.push(h('dt', { key: `k${key}` }, key), h('dd', { key: `v${key}` }, String(value)))
      }
      if (!rows.length) return null
      return h('dl', { className: 'cc-kv' }, rows)
    }

    function DetailPanel(props) {
      const t = props.t
      const node = props.node
      const palette = props.palette
      if (!node || !node.k) {
        return h(
          'aside',
          { className: 'cc-panel' },
          h('div', { className: 'cc-ph' }, h('span', { className: 'cc-ph-name' }, t('title'))),
          h('div', { className: 'cc-empty', style: { padding: 24, textAlign: 'center' } }, t('selectHint')),
        )
      }

      const sections = []
      if (node.entry) {
        sections.push(
          h(
            Section,
            { key: 'entry', title: t('entryTitle') },
            h(Definition, {
              entries: [
                ['id', node.entry.id],
                [t('module'), node.entry.module],
                [t('colOrigin'), node.entry.origin === 'official' ? t('originOfficial') : t('originCommunity')],
                [t('group'), node.entry.group ? 'yes' : null],
                [t('disabled'), node.entry.disabled ? 'yes' : null],
                [t('childEntries'), node.entry.childEntries || null],
                [
                  t('impact'),
                  node.impact && node.impact.transitive
                    ? `${node.impact.transitive} (${node.impact.direct} ${t('consumers')})`
                    : null,
                ],
              ],
            }),
          ),
        )
      }
      if (node.fiber) {
        sections.push(
          h(
            Section,
            { key: 'fiber', title: t('fiberTitle') },
            h(Definition, {
              entries: [
                ['uid', `#${node.fiber.uid}`],
                [t('plugin'), node.fiber.plugin],
                ['parent', node.fiber.parentUid != null ? `#${node.fiber.parentUid}` : null],
                ['effects', node.fiber.effectCount],
              ],
            }),
            node.fiber.effects && node.fiber.effects.length
              ? h(
                  'div',
                  { className: 'cc-muted', style: { fontSize: 10.5, marginTop: 4, lineHeight: 1.7, wordBreak: 'break-all' } },
                  node.fiber.effects.join(' · '),
                )
              : null,
            node.fiber.error ? h('div', { className: 'cc-bad', style: { fontSize: 11, marginTop: 4 } }, node.fiber.error) : null,
          ),
        )
      }
      if (node.errorStack) {
        sections.push(
          h(
            Section,
            { key: 'errorStack', title: t('errorTitle'), action: h(CopyButton, { text: node.errorStack, t }) },
            h('pre', { className: 'cc-code', style: { maxHeight: 260 } }, node.errorStack),
          ),
        )
      }
      if (node.timing) {
        const timing = node.timing
        sections.push(
          h(
            Section,
            { key: 'timing', title: t('timing') },
            h(Definition, {
              entries: [
                [t('sinceBoot'), fmtAgo(timing.now - timing.bootAt)],
                [t('stateFor'), timing.stateSinceMs != null ? fmtAgo(timing.stateSinceMs) : t('neverObserved')],
                [t('loads'), timing.loads > 0 ? timing.loads : '—'],
                [t('restarts'), timing.restarts > 0 ? timing.restarts : null],
                [t('observedFor'), fmtAgo(timing.observingMs)],
                [
                  t('teardown'),
                  timing.teardownMs != null
                    ? `${fmtMs(timing.teardownMs)}${timing.teardownMs > 2000 ? ` · ${t('slowTeardown')}` : ''}`
                    : null,
                ],
              ],
            }),
            h('div', { className: 'cc-muted', style: { fontSize: 10, marginTop: 5, lineHeight: 1.6 } }, t('assurance')),
          ),
        )
      }
      if (node.effectGroups && node.effectGroups.length) {
        const total = node.effectGroups.reduce((sum, group) => sum + group.count, 0)
        sections.push(
          h(
            Section,
            { key: 'effects', title: t('effects'), hint: `${total}` },
            node.effectGroups.map((group) =>
              h(
                'div',
                { key: group.kind, style: { marginBottom: 5 } },
                h(
                  'div',
                  { style: { display: 'flex', gap: 6, alignItems: 'baseline' } },
                  h('span', { className: 'cc-tag' }, group.kind),
                  h('span', { className: 'cc-muted', style: { fontSize: 10 } }, String(group.count)),
                ),
                h(
                  'div',
                  { className: 'cc-muted', style: { fontSize: 10.5, lineHeight: 1.65, wordBreak: 'break-all', marginTop: 1 } },
                  group.labels.join(' · '),
                ),
              ),
            ),
          ),
        )
      }
      if (node.config != null) {
        const configText = JSON.stringify(node.config, null, 2)
        sections.push(
          h(
            Section,
            { key: 'config', title: t('config'), action: h(CopyButton, { text: configText, t }) },
            h('pre', { className: 'cc-code' }, configText),
            node.configNormalized
              ? h(
                  'div',
                  { className: 'cc-muted', style: { fontSize: 10.5, marginTop: 4, lineHeight: 1.6 } },
                  t('configNormalized'),
                )
              : null,
          ),
        )
      }
      if (node.patch) {
        const patchLines = [`- id: ${node.patch.id}`, `  name: ${node.patch.name}`]
        if (node.patch.inject) patchLines.push(`  inject: ${JSON.stringify(node.patch.inject)}`)
        if (node.patch.disabled) patchLines.push('  disabled: true')
        patchLines.push(`  config: ${node.patch.config == null ? '{}' : JSON.stringify(node.patch.config)}`)
        const patchText = patchLines.join('\n')
        sections.push(
          h(
            Section,
            { key: 'patch', title: t('patch'), action: h(CopyButton, { text: patchText, t }) },
            h('pre', { className: 'cc-code' }, patchText),
          ),
        )
      }
      if (node.deps && node.deps.length) {
        sections.push(
          h(
            Section,
            { key: 'deps', title: t('requires'), hint: `${node.deps.length}` },
            node.deps.map((dep) =>
              h(Row, {
                key: dep.service,
                main: dep.service,
                side: `${dep.ok ? '' : t('missing')}${dep.provider ? ' ← ' + dep.provider : ''}`.trim() || undefined,
                tone: dep.ok ? 'cc-good' : 'cc-bad',
                tags: [
                  ...(dep.declared ? [t('declared')] : []),
                  ...(dep.ok && dep.soleConsumer ? [t('soleConsumer')] : []),
                ],
              }),
            ),
          ),
        )
      }
      if (node.provides && node.provides.length) {
        sections.push(
          h(
            Section,
            { key: 'provides', title: t('provides'), hint: `${node.provides.length}` },
            node.provides.map((item) =>
              h(Row, {
                key: item.service,
                main: item.service,
                side: `${item.count} ${t('consumers')}`,
                tags: [item.sole ? t('soleProvider') : null, item.unused ? t('unused') : null].filter(Boolean),
              }),
            ),
          ),
        )
      }
      if (node.listens && node.listens.length) {
        sections.push(
          h(
            Section,
            { key: 'listens', title: t('listens'), hint: `${node.listens.length}` },
            node.listens
              .slice(0, 24)
              .map((item) =>
                h(Row, {
                  key: item.event,
                  main: item.event,
                  side: `${item.dispatches} ${t('dispatches')}${item.rate ? ` · ${item.rate}/s` : ''}`,
                }),
              ),
          ),
        )
      }
      if (node.children && node.children.length) {
        sections.push(
          h(
            Section,
            { key: 'children', title: t('children'), hint: `${node.children.length}` },
            node.children
              .slice(0, 16)
              .map((child) =>
                h(Row, {
                  key: child.k || String(child.uid),
                  main: `#${child.uid} ${child.label || ''}`.trim(),
                  side: stateWord(t, child.state) + (child.missing && child.missing.length ? ` · ${child.missing.join(', ')}` : ''),
                }),
              ),
          ),
        )
      }
      if (node.childEntries && node.childEntries.length) {
        sections.push(
          h(
            Section,
            { key: 'childEntries', title: t('childEntries'), hint: `${node.childEntries.length}` },
            node.childEntries.map((child) =>
              h(Row, {
                key: child.k,
                main: child.k,
                side: stateWord(t, child.state),
                onClick: props.onSelect ? () => props.onSelect(child.k) : undefined,
              }),
            ),
          ),
        )
      }
      if (node.siblings && node.siblings.length) {
        sections.push(
          h(
            Section,
            { key: 'siblings', title: t('siblings'), hint: `${node.siblings.length}` },
            node.siblings.map((sib) =>
              h(Row, {
                key: sib.k,
                main: sib.k,
                side: sib.label,
                onClick: props.onSelect ? () => props.onSelect(sib.k) : undefined,
              }),
            ),
          ),
        )
      }
      if (node.transitions && node.transitions.length) {
        sections.push(
          h(
            Section,
            { key: 'transitions', title: t('transitions') },
            node.transitions
              .slice(-5)
              .map((step, index) => h(Row, { key: String(index), main: `${step.from} → ${step.to}`, side: new Date(step.at).toLocaleTimeString() })),
          ),
        )
      }

      const relatedCycles = (props.cycles || []).filter((path) => Array.isArray(path) && path.includes(node.k))
      if (relatedCycles.length) {
        sections.push(
          h(
            Section,
            { key: 'cycles', title: t('cyclesLabel'), hint: `${relatedCycles.length}` },
            relatedCycles.map((path, index) => h(Row, { key: String(index), main: path.join(' → '), tone: 'cc-bad' })),
          ),
        )
      }

      const logs = node.logs || {}
      const logLine = `error ${logs.error || 0} · warn ${logs.warn || 0} · info ${logs.info || 0}`
      sections.push(
        h(
          Section,
          { key: 'logs', title: t('logs') },
          h('div', { className: 'cc-muted' }, logLine),
          logs.last
            ? h('div', { className: 'cc-muted', style: { fontSize: 10.5, marginTop: 4, lineHeight: 1.6, wordBreak: 'break-word' } },
                `[${logs.last.type}] ${logs.last.name}: ${logs.last.text}`)
            : null,
        ),
      )

      // Narrative order: what it is, what it touches, what it registered, its
      // parts, what is wrong, and how to reproduce it.
      const byKey = new Map()
      for (const section of sections) {
        if (section && section.key != null) byKey.set(String(section.key), section)
      }
      const used = new Set()
      const groupPlan = [
        { title: t('groupOverview'), keys: ['entry', 'fiber', 'timing'] },
        { title: t('groupInterface'), keys: ['deps', 'provides', 'listens'] },
        { title: t('groupRegistrations'), keys: ['effects'] },
        { title: t('groupStructure'), keys: ['children', 'childEntries', 'siblings'] },
        { title: t('groupDiagnostics'), keys: ['errorStack', 'cycles', 'logs', 'transitions'] },
        { title: t('groupConfig'), keys: ['config', 'patch'] },
      ]
      const blocks = []
      for (const group of groupPlan) {
        const items = group.keys.map((key) => byKey.get(key)).filter(Boolean)
        if (!items.length) continue
        for (const item of items) used.add(String(item.key))
        blocks.push(
          h('div', { key: group.title, className: 'cc-block' }, h('div', { className: 'cc-group' }, group.title), items),
        )
      }
      const extras = sections.filter((section) => section && !used.has(String(section.key)))
      if (extras.length) blocks.push(h('div', { key: 'extras', className: 'cc-block' }, extras))

      return h(
        'aside',
        { className: 'cc-panel' },
        h(
          'div',
          { className: 'cc-ph' },
          h('span', { className: 'cc-accent', style: { background: stateColor(palette, node.state) } }),
          h(
            'div',
            { className: 'cc-ph-top' },
            h('span', { className: 'cc-ph-name', title: node.k }, shortId(node.k)),
            h(
              'span',
              { className: 'cc-badge', style: { color: stateColor(palette, node.state) } },
              stateWord(t, node.state),
            ),
          ),
          h('div', { className: 'cc-ph-id', title: node.id || node.k }, node.id || node.k),
          h(
            'div',
            { className: 'cc-ph-tags' },
            node.origin
              ? h('span', { className: 'cc-tag' }, node.origin === 'official' ? t('originOfficial') : t('originCommunity'))
              : null,
            node.fiber && node.fiber.uid != null ? h('span', { className: 'cc-tag' }, `#${node.fiber.uid}`) : null,
            node.kind ? h('span', { className: 'cc-tag' }, node.kind) : null,
          ),
        ),
        h(
          'div',
          { className: 'cc-pb' },
          blocks.length ? blocks : h('div', { className: 'cc-muted' }, t('noData')),
        ),
      )
    }

    // ----------------------------------------------------------------- table

    const STATE_ORDER = {
      failed: 0,
      pending: 1,
      loading: 2,
      unloading: 3,
      active: 4,
      'not started': 5,
      disabled: 6,
    }

    function TableView(props) {
      const { rows, t, palette, selected, onSelect, query } = props
      const [sort, setSort] = useState({ key: 'state', dir: 1 })
      const [copied, setCopied] = useState(false)

      const needle = String(query || '').trim().toLowerCase()
      const originFilter = props.originFilter || 'all'
      const stateFilter = props.stateFilter || 'all'
      const filtered = (rows || []).filter((row) => {
        if (originFilter !== 'all' && row.origin !== originFilter) return false
        if (stateFilter !== 'all' && row.state !== stateFilter) return false
        if (!needle) return true
        return String(row.k).toLowerCase().includes(needle) || String(row.name || '').toLowerCase().includes(needle)
      })
      const deps = (row) => row.deps || [0, 0]
      const sorted = filtered.slice().sort((left, right) => {
        const dir = sort.dir
        if (sort.key === 'state') return ((STATE_ORDER[left.state] ?? 9) - (STATE_ORDER[right.state] ?? 9)) * dir
        if (sort.key === 'deps') return ((deps(left)[0] - deps(left)[1]) - (deps(right)[0] - deps(right)[1])) * dir
        if (sort.key === 'consumers') return ((left.consumers || 0) - (right.consumers || 0)) * dir
        if (sort.key === 'listens') return ((left.listens || 0) - (right.listens || 0)) * dir
        if (sort.key === 'warns') return ((left.warns || 0) - (right.warns || 0)) * dir
        if (sort.key === 'restarts') return ((left.restarts || 0) - (right.restarts || 0)) * dir
        return String(left.k).localeCompare(String(right.k)) * dir
      })

      const toggle = (key) => setSort((previous) => (previous.key === key ? { key, dir: -previous.dir } : { key, dir: 1 }))
      const head = (key, label) =>
        h(
          'th',
          {
            key,
            scope: 'col',
            'data-on': sort.key === key ? 'true' : 'false',
            'data-dir': sort.key === key && sort.dir === -1 ? '-1' : '1',
            'aria-sort': sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none',
            onClick: () => toggle(key),
          },
          label,
        )

      const toTsv = () => {
        const lines = ['entry\tstate\tdeps\tconsumers\tlistens\twarns\trestarts\tpackage']
        for (const row of sorted) {
          lines.push(
            [
              row.k,
              row.state,
              `${deps(row)[0]}/${deps(row)[1]}`,
              row.consumers || 0,
              row.listens || 0,
              row.warns || 0,
              row.restarts || 0,
              row.name || '',
            ].join('\t'),
          )
        }
        return lines.join('\n')
      }

      return h(
        'div',
        { className: 'cc-wrap' },
        h(
          'div',
          { className: 'cc-toolbar' },
          h('span', { className: 'cc-muted', style: { fontSize: 11 } }, `${sorted.length} / ${(rows || []).length}`),
          h(
            'button',
            {
              type: 'button',
              className: 'cc-btn',
              style: { marginLeft: 'auto', height: 26 },
              onClick: () =>
                writeClipboard(toTsv()).then(() => {
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1200)
                }),
            },
            h(Icon, { name: copied ? 'check' : 'copy', size: 12 }),
            copied ? t('copied') : t('copyTable'),
          ),
        ),
        h(
          'table',
          { className: 'cc-table' },
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              head('k', t('colEntry')),
              head('state', t('colState')),
              head('deps', t('colDeps')),
              head('consumers', t('colConsumers')),
              head('listens', t('colListens')),
              head('warns', t('colWarns')),
              head('restarts', t('colRestarts')),
              h('th', { key: 'origin', scope: 'col' }, t('colOrigin')),
              h('th', { key: 'package', scope: 'col' }, t('colPackage')),
            ),
          ),
          h(
            'tbody',
            null,
            sorted.map((row) =>
              h(
                'tr',
                {
                  key: row.k,
                  'data-sel': row.k === selected ? 'true' : 'false',
                  tabIndex: 0,
                  onClick: () => onSelect(row.k),
                  onKeyDown: (event) => {
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    onSelect(row.k)
                  },
                },
                h('td', { title: row.k }, row.k),
                h(
                  'td',
                  null,
                  h('span', {
                    className: 'cc-dot',
                    style: {
                      background:
                        props.colorBy === 'origin' ? originColor(palette, row.origin) : stateColor(palette, row.state),
                      marginRight: 6,
                      verticalAlign: 'middle',
                    },
                  }),
                  stateWord(t, row.state),
                ),
                h('td', { className: 'cc-num' }, `${deps(row)[0]}/${deps(row)[1]}`),
                h('td', { className: 'cc-num' }, String(row.consumers || 0)),
                h('td', { className: 'cc-num' }, String(row.listens || 0)),
                h('td', { className: 'cc-num', style: row.warns ? { color: palette.warn } : undefined }, String(row.warns || 0)),
                h('td', { className: 'cc-num', style: row.restarts ? { color: palette.warn } : undefined }, String(row.restarts || 0)),
                h(
                  'td',
                  null,
                  h(
                    'span',
                    {
                      className: 'cc-tag',
                      style:
                        row.origin === 'community'
                          ? { borderColor: palette.brand, color: palette.brand }
                          : undefined,
                    },
                    row.origin === 'official' ? t('originOfficial') : t('originCommunity'),
                  ),
                ),
                h('td', { className: 'cc-muted', title: row.name }, row.name || ''),
              ),
            ),
          ),
        ),
      )
    }

    // ------------------------------------------------------------- the plane

    const MAX_ALPHA_STEP = 2.6

    function createSimulation(nodes, edges, previous) {
      const prior = previous || new Map()
      const points = nodes.map((node, index) => {
        const old = prior.get(node.k)
        const r = radiusOf(node)
        if (old) return { k: node.k, node, r, x: old.x, y: old.y, vx: 0, vy: 0, pinned: false }
        const angle = index * 2.399963229728653
        const radius = 14 * Math.sqrt(index + 1)
        return { k: node.k, node, r, x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, vx: 0, vy: 0, pinned: false }
      })
      const index2 = new Map(points.map((point) => [point.k, point]))
      const links = []
      for (const edge of edges) {
        const a = index2.get(edge.from)
        const b = index2.get(edge.to)
        if (a && b && a !== b) links.push({ a, b, n: edge.n || 1 })
      }
      return { points, links, index: index2, alpha: 1 }
    }

    function step(sim) {
      const points = sim.points
      const count = points.length
      const alpha = Math.max(0.02, sim.alpha)

      for (let i = 0; i < count; i++) {
        const a = points[i]
        for (let j = i + 1; j < count; j++) {
          const b = points[j]
          let dx = b.x - a.x
          let dy = b.y - a.y
          let d2 = dx * dx + dy * dy
          if (d2 < 0.5) {
            dx = ((i * 31 + j * 17) % 11) - 5 || 1
            dy = ((i * 13 + j * 29) % 11) - 5 || 1
            d2 = dx * dx + dy * dy
          }
          const d = Math.sqrt(d2)
          const ux = dx / d
          const uy = dy / d
          const repel = (140 * alpha) / d
          a.vx -= ux * repel
          a.vy -= uy * repel
          b.vx += ux * repel
          b.vy += uy * repel
          const min = a.r + b.r + 5
          if (d < min) {
            const push = (min - d) * 0.35
            a.vx -= ux * push
            a.vy -= uy * push
            b.vx += ux * push
            b.vy += uy * push
          }
        }
      }

      for (const link of sim.links) {
        const { a, b } = link
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.max(0.6, Math.sqrt(dx * dx + dy * dy))
        const target = 46 + Math.log2(1 + link.n) * 12
        const force = (d - target) * 0.015 * alpha
        const ux = dx / d
        const uy = dy / d
        if (!a.pinned) {
          a.vx += ux * force
          a.vy += uy * force
        }
        if (!b.pinned) {
          b.vx -= ux * force
          b.vy -= uy * force
        }
      }

      for (const point of points) {
        if (point.pinned) {
          point.vx = 0
          point.vy = 0
          continue
        }
        const dist = Math.sqrt(point.x * point.x + point.y * point.y) || 1
        const pull = dist > 260 ? 0.014 : 0.0035
        point.vx += -point.x * pull * alpha
        point.vy += -point.y * pull * alpha
        point.vx *= 0.82
        point.vy *= 0.82
        const speed = Math.sqrt(point.vx * point.vx + point.vy * point.vy)
        if (speed > MAX_ALPHA_STEP) {
          point.x += (point.vx / speed) * MAX_ALPHA_STEP
          point.y += (point.vy / speed) * MAX_ALPHA_STEP
        } else {
          point.x += point.vx
          point.y += point.vy
        }
      }
    }

    function GraphPlane(props) {
      const t = props.t
      const palette = props.palette
      const canvasRef = useRef(null)
      const wrapRef = useRef(null)
      const simRef = useRef({ points: [], links: [], index: new Map(), alpha: 0 })
      const viewRef = useRef({ k: 1, x: 0, y: 0 })
      const dragRef = useRef(null)
      const hoverRef = useRef(null)
      const paletteRef = useRef(palette)
      const selectedRef = useRef(props.selected)
      const queryRef = useRef(props.query)
      const changedRef = useRef(props.changed)
      const originRef = useRef(props.originFilter)
      const colorByRef = useRef(props.colorBy)
      const stateRef = useRef(props.stateFilter)
      const drawRef = useRef(() => {})
      const [hovered, setHovered] = useState(null)
      const [tip, setTip] = useState(null)
      const [dragging, setDragging] = useState(false)

      // Animation is decoration here; honour the OS-level motion preference.
      const reduceMotion = useMemo(() => {
        try {
          return window.matchMedia('(prefers-reduced-motion: reduce)').matches
        } catch {
          return false
        }
      }, [])

      paletteRef.current = palette
      selectedRef.current = props.selected
      queryRef.current = props.query
      changedRef.current = props.changed
      originRef.current = props.originFilter
      colorByRef.current = props.colorBy
      stateRef.current = props.stateFilter

      const neighbourhood = useCallback((key) => {
        const set = new Set()
        if (!key) return set
        set.add(key)
        for (const link of simRef.current.links) {
          if (link.a.k === key) set.add(link.b.k)
          if (link.b.k === key) set.add(link.a.k)
        }
        return set
      }, [])

      const fit = useCallback((floor) => {
        const canvas = canvasRef.current
        const sim = simRef.current
        if (!canvas || !sim.points.length) return
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (!width || !height) return
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        for (const point of sim.points) {
          minX = Math.min(minX, point.x - point.r)
          minY = Math.min(minY, point.y - point.r)
          maxX = Math.max(maxX, point.x + point.r)
          maxY = Math.max(maxY, point.y + point.r)
        }
        const pad = 46
        const scale = Math.min(
          (width - pad * 2) / Math.max(1, maxX - minX),
          (height - pad * 2) / Math.max(1, maxY - minY),
          1.3,
        )
        // A whole-plane fit at 358 nodes collapses every dot to a pixel, so the
        // first view keeps a readable zoom and lets the reader pan outwards.
        const k = Math.max(typeof floor === 'number' ? floor : 0.1, scale)
        viewRef.current = {
          k,
          x: width / 2 - ((minX + maxX) / 2) * k,
          y: height / 2 - ((minY + maxY) / 2) * k,
        }
      }, [])

      const draw = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const dpr = window.devicePixelRatio || 1
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (!width || !height) return
        const pixelWidth = Math.round(width * dpr)
        const pixelHeight = Math.round(height * dpr)
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
          canvas.width = pixelWidth
          canvas.height = pixelHeight
        }
        const colors = paletteRef.current
        const view = viewRef.current
        const sim = simRef.current
        const selected = selectedRef.current
        const query = String(queryRef.current || '').trim().toLowerCase()

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, width, height)
        ctx.fillStyle = colors.base
        ctx.fillRect(0, 0, width, height)

        ctx.save()
        ctx.translate(view.x, view.y)
        ctx.scale(view.k, view.k)

        // dot grid for depth
        const grid = 34
        const left = -view.x / view.k
        const top = -view.y / view.k
        const right = left + width / view.k
        const bottom = top + height / view.k
        ctx.fillStyle = colors.border
        ctx.globalAlpha = 0.5
        for (let gx = Math.floor(left / grid) * grid; gx < right; gx += grid) {
          for (let gy = Math.floor(top / grid) * grid; gy < bottom; gy += grid) {
            ctx.fillRect(gx, gy, 1.1, 1.1)
          }
        }
        ctx.globalAlpha = 1

        const focusKey = hoverRef.current || selected
        const near = neighbourhood(focusKey)
        const matches = (key, label) => {
          if (!query) return true
          return String(key).toLowerCase().includes(query) || String(label || '').toLowerCase().includes(query)
        }
        const originOk = (node) => {
          const filter = originRef.current || 'all'
          if (filter === 'all') return true
          return node.origin === filter
        }
        const stateOk = (node) => {
          const filter = stateRef.current || 'all'
          if (filter === 'all') return true
          return node.state === filter
        }

        // Edges: one quiet layer, plus ONLY the selected node's own spokes.
        // Highlighting the whole two-hop closure turns the plane into a light show.
        const isSpoke = (link) =>
          focusKey !== null && focusKey !== undefined && (link.a.k === focusKey || link.b.k === focusKey)
        ctx.lineWidth = 0.9 / view.k
        ctx.strokeStyle = colors.strong
        ctx.globalAlpha = focusKey ? 0.1 : 0.17
        ctx.beginPath()
        for (const link of sim.links) {
          if (focusKey && isSpoke(link)) continue
          ctx.moveTo(link.a.x, link.a.y)
          ctx.lineTo(link.b.x, link.b.y)
        }
        ctx.stroke()

        if (focusKey) {
          ctx.globalAlpha = 0.4
          ctx.strokeStyle = colors.brand
          ctx.lineWidth = 1.1 / view.k
          ctx.beginPath()
          for (const link of sim.links) {
            if (!isSpoke(link)) continue
            ctx.moveTo(link.a.x, link.a.y)
            ctx.lineTo(link.b.x, link.b.y)
          }
          ctx.stroke()
        }
        ctx.globalAlpha = 1

        // nodes
        const originMode = colorByRef.current === 'origin'
        for (const point of sim.points) {
          const state = point.node.state
          const color = originMode ? originColor(colors, point.node.origin) : stateColor(colors, state)
          const visible = matches(point.k, point.node.label) && originOk(point.node) && stateOk(point.node)
          const inFocus = !focusKey || near.has(point.k)
          const alpha = (visible ? 1 : 0.1) * (inFocus ? 1 : 0.34)
          ctx.globalAlpha = alpha
          const screenR = point.r * view.k
          // Keep a floor on the on-screen size so a zoomed-out node is still a
          // mark rather than a speck.
          const drawRadius = Math.max(point.r, 2.4 / view.k)

          // Backdrop first: it cuts the node out of its edges without erasing
          // the state ring that is drawn on top of it.
          ctx.beginPath()
          ctx.arc(point.x, point.y, drawRadius + 1.5 / view.k, 0, Math.PI * 2)
          ctx.fillStyle = colors.base
          ctx.fill()

          if (state === 'pending' || state === 'not started') {
            // A hollow ring alone disappears at the size these are drawn: add a
            // faint fill and a solid core so "waiting" still reads as a node.
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius, 0, Math.PI * 2)
            ctx.fillStyle = color
            ctx.globalAlpha = alpha * 0.26
            ctx.fill()
            ctx.globalAlpha = alpha
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius, 0, Math.PI * 2)
            ctx.strokeStyle = color
            ctx.lineWidth = 1.5 / view.k
            if (ctx.setLineDash) ctx.setLineDash([2.6 / view.k, 2 / view.k])
            ctx.stroke()
            if (ctx.setLineDash) ctx.setLineDash([])
            ctx.beginPath()
            ctx.arc(point.x, point.y, Math.max(drawRadius * 0.4, 1.05 / view.k), 0, Math.PI * 2)
            ctx.fillStyle = color
            ctx.fill()
          } else {
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius, 0, Math.PI * 2)
            ctx.fillStyle = color
            ctx.fill()
          }

          if (state === 'failed') {
            // Outside the fill, so the background ring cannot eat it.
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius + 1.9 / view.k, 0, Math.PI * 2)
            ctx.strokeStyle = colors.err
            ctx.lineWidth = 2 / view.k
            ctx.stroke()
          }

          if (point.node.warns > 0 && screenR > 2.5) {
            ctx.beginPath()
            ctx.arc(point.x + drawRadius * 0.75, point.y - drawRadius * 0.75, Math.max(1.4, 1.8 / view.k), 0, Math.PI * 2)
            ctx.fillStyle = colors.warn
            ctx.fill()
          }
          if (point.k === selected) {
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius + 3.6 / view.k, 0, Math.PI * 2)
            ctx.strokeStyle = colors.brand
            ctx.lineWidth = 1.3 / view.k
            ctx.stroke()
          }
          // Nodes that changed state since the previous frame get a dashed halo.
          if (changedRef.current && changedRef.current.has(point.k)) {
            ctx.beginPath()
            ctx.arc(point.x, point.y, drawRadius + (point.k === selected ? 7 : 4.6) / view.k, 0, Math.PI * 2)
            ctx.strokeStyle = colors.brand
            ctx.lineWidth = 1.2 / view.k
            if (ctx.setLineDash) ctx.setLineDash([3 / view.k, 3 / view.k])
            ctx.stroke()
            if (ctx.setLineDash) ctx.setLineDash([])
          }
        }
        ctx.globalAlpha = 1

        ctx.restore()

        // Labels live in screen space: fixed size, opaque backing, no overlap.
        if (view.k >= 0.3) {
          const candidates = []
          for (const point of sim.points) {
            const node = point.node
            if (!matches(point.k, node.label) || !originOk(node) || !stateOk(node)) continue
            const inFocus = !!(focusKey && near.has(point.k))
            const isSelected = point.k === selected
            const important =
              (node.consumers || 0) >= 6 ||
              (node.warns || 0) > 0 ||
              node.state === 'failed' ||
              node.state === 'pending'
            if (!inFocus && !isSelected && !important) continue
            candidates.push({
              point,
              rank: isSelected ? 0 : point.k === hoverRef.current ? 1 : inFocus ? 2 : 3,
            })
          }
          candidates.sort(
            (left, right) =>
              left.rank - right.rank || (right.point.node.consumers || 0) - (left.point.node.consumers || 0),
          )

          const budget = view.k < 0.45 ? 26 : 72
          const placed = []
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.font = '500 11px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
          for (const candidate of candidates) {
            if (placed.length >= budget) break
            const point = candidate.point
            const sx = point.x * view.k + view.x
            const sy = point.y * view.k + view.y
            const screenR = Math.max(point.r * view.k, 2.4)
            if (sx < 44 || sx > width - 44 || sy < 12 || sy > height - 26) continue
            const text = shortLabel(point.node).slice(0, 22)
            const boxWidth = ctx.measureText(text).width + 8
            const boxHeight = 14
            const boxX = sx - boxWidth / 2
            const boxY = sy + Math.max(2, screenR) + 2
            let clash = false
            for (const other of placed) {
              if (
                boxX < other.x + other.w &&
                boxX + boxWidth > other.x &&
                boxY < other.y + other.h &&
                boxY + boxHeight > other.y
              ) {
                clash = true
                break
              }
            }
            if (clash) continue
            placed.push({ x: boxX, y: boxY, w: boxWidth, h: boxHeight })
            roundRectPath(ctx, boxX, boxY, boxWidth, boxHeight, 4)
            ctx.globalAlpha = candidate.rank <= 2 ? 0.92 : 0.8
            ctx.fillStyle = colors.base
            ctx.fill()
            ctx.globalAlpha = 1
            ctx.fillStyle =
              point.node.state === 'failed' ? colors.err : candidate.rank <= 2 ? colors.text : colors.dim
            ctx.fillText(text, sx, boxY + boxHeight / 2 + 0.5)
          }
        }
      }, [neighbourhood])

      drawRef.current = draw

      // Filters, colour mode, selection and change marks live in refs read by
      // draw(); without this the canvas keeps showing the previous picture.
      useEffect(() => {
        drawRef.current()
      }, [props.selected, props.query, props.originFilter, props.stateFilter, props.colorBy, props.changed])

      // (re)build the simulation when the plane changes
      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const previous = new Map(simRef.current.points.map((point) => [point.k, point]))
        const hadStructure = previous.size > 0
        const sim = createSimulation(props.nodes || [], props.edges || [], previous)
        const structural =
          !hadStructure ||
          sim.points.length !== previous.size ||
          sim.links.length !== simRef.current.links.length
        simRef.current = sim
        if (structural) {
          sim.alpha = 0.55
          for (let i = 0; i < 190; i++) {
            step(sim)
            sim.alpha *= 0.985
          }
          // settle in, rather than snapping into place (or not, when motion is off)
          sim.alpha = reduceMotion ? 0 : 0.14
          fit(0.55)
        }
        draw()
      }, [props.nodes, props.edges, fit, draw])

      // animation frames
      useEffect(() => {
        let raf = 0
        let last = 0
        const loop = (time) => {
          raf = requestAnimationFrame(loop)
          if (reduceMotion) return
          if (time - last < 32) return
          last = time
          const sim = simRef.current
          if (sim.alpha > 0.004) {
            step(sim)
            sim.alpha *= 0.965
            if (sim.alpha < 0.004) sim.alpha = 0
            drawRef.current()
          }
        }
        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
      }, [reduceMotion])

      // keep the canvas sized with its card
      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(() => drawRef.current())
        observer.observe(canvas)
        return () => observer.disconnect()
      }, [])

      // recentre when the caller asks for a specific plugin
      useEffect(() => {
        if (!props.centerOn) return
        const canvas = canvasRef.current
        const point = simRef.current.index.get(props.centerOn)
        if (!canvas || !point) return
        const view = viewRef.current
        const k = Math.max(view.k, 0.85)
        viewRef.current = {
          k,
          x: canvas.clientWidth / 2 - point.x * k,
          y: canvas.clientHeight / 2 - point.y * k,
        }
        drawRef.current()
      }, [props.centerOn, props.centerTick])

      // A lost pointerup (released outside the window, tab switch during a drag)
      // would leave the drag latched and make every later click feel dead.
      useEffect(() => {
        const release = () => {
          const drag = dragRef.current
          if (!drag) return
          if (drag.type === 'node') {
            const point = simRef.current.index.get(drag.k)
            if (point) point.pinned = false
          }
          dragRef.current = null
          setDragging(false)
          const canvas = canvasRef.current
          if (canvas) canvas.style.cursor = hoverRef.current ? 'pointer' : 'grab'
        }
        window.addEventListener('pointerup', release)
        window.addEventListener('pointercancel', release)
        window.addEventListener('blur', release)
        return () => {
          window.removeEventListener('pointerup', release)
          window.removeEventListener('pointercancel', release)
          window.removeEventListener('blur', release)
        }
      }, [])

      const localPoint = (event) => {
        const canvas = canvasRef.current
        const rect = canvas.getBoundingClientRect()
        return { x: event.clientX - rect.left, y: event.clientY - rect.top }
      }

      const toWorld = (local) => {
        const view = viewRef.current
        return { x: (local.x - view.x) / view.k, y: (local.y - view.y) / view.k }
      }

      const hitTest = (world) => {
        let best = null
        let bestDist = Infinity
        for (const point of simRef.current.points) {
          const dx = point.x - world.x
          const dy = point.y - world.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          const reach = point.r + 4 / viewRef.current.k
          if (dist <= reach && dist < bestDist) {
            best = point
            bestDist = dist
          }
        }
        return best
      }

      const pointerDown = (event) => {
        const canvas = canvasRef.current
        if (!canvas) return
        // Right/middle click must not start a node drag or a pan.
        if (event.button !== 0) return
        try {
          canvas.setPointerCapture(event.pointerId)
        } catch {
          /* pointer capture is best effort */
        }
        const local = localPoint(event)
        const world = toWorld(local)
        const hit = hitTest(world)
        if (hit) {
          hit.pinned = true
          dragRef.current = { type: 'node', k: hit.k, dx: hit.x - world.x, dy: hit.y - world.y, moved: 0, startX: local.x, startY: local.y }
        } else {
          dragRef.current = {
            type: 'pan',
            startX: local.x,
            startY: local.y,
            originX: viewRef.current.x,
            originY: viewRef.current.y,
            moved: 0,
          }
        }
        setDragging(true)
      }

      const pointerMove = (event) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const local = localPoint(event)
        const drag = dragRef.current
        if (!drag) {
          const hit = hitTest(toWorld(local))
          const key = hit ? hit.k : null
          if (key !== hoverRef.current) {
            hoverRef.current = key
            setHovered(key)
            canvas.style.cursor = key ? 'pointer' : 'grab'
            if (hit) {
              const rect = canvas.getBoundingClientRect()
              const view = viewRef.current
              setTip({
                x: hit.x * view.k + view.x + (rect.left - rect.left),
                y: hit.y * view.k + view.y,
                key: hit.k,
                state: hit.node.state,
                consumers: hit.node.consumers,
              })
            } else {
              setTip(null)
            }
            draw()
          }
          return
        }
        drag.moved = Math.max(drag.moved, Math.abs(local.x - drag.startX) + Math.abs(local.y - drag.startY))
        if (drag.type === 'node') {
          const point = simRef.current.index.get(drag.k)
          if (point) {
            const world = toWorld(local)
            point.x = world.x + drag.dx
            point.y = world.y + drag.dy
            simRef.current.alpha = Math.max(simRef.current.alpha, 0.1)
          }
        } else {
          viewRef.current = {
            ...viewRef.current,
            x: drag.originX + (local.x - drag.startX),
            y: drag.originY + (local.y - drag.startY),
          }
        }
        draw()
      }

      const pointerUp = (event) => {
        const canvas = canvasRef.current
        const drag = dragRef.current
        if (canvas) {
          try {
            canvas.releasePointerCapture(event.pointerId)
          } catch {
            /* already released */
          }
        }
        if (drag && drag.type === 'node' && drag.moved < 4) props.onSelect(drag.k)
        if (drag && drag.type === 'node') {
          const point = simRef.current.index.get(drag.k)
          if (point) point.pinned = false
        }
        dragRef.current = null
        setDragging(false)
        if (canvas) canvas.style.cursor = hoverRef.current ? 'pointer' : 'grab'
      }

      // A viewport change (real fullscreen, panel toggle) deserves a fresh fit.
      useEffect(() => {
        if (!props.fitTick) return
        const canvas = canvasRef.current
        if (!canvas || !canvas.clientWidth) return
        fit(0.55)
        drawRef.current()
      }, [props.fitTick, fit])

      const wheel = (event) => {
        event.preventDefault()
        const local = localPoint(event)
        const view = viewRef.current
        const factor = Math.exp(-event.deltaY * 0.0016)
        const next = Math.min(3.2, Math.max(0.16, view.k * factor))
        const worldX = (local.x - view.x) / view.k
        const worldY = (local.y - view.y) / view.k
        viewRef.current = { k: next, x: local.x - worldX * next, y: local.y - worldY * next }
        draw()
      }
      const wheelRef = useRef(null)
      wheelRef.current = wheel

      // React attaches wheel passively, so bind it natively to keep the page still.
      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return undefined
        const handler = (event) => {
          if (wheelRef.current) wheelRef.current(event)
        }
        canvas.addEventListener('wheel', handler, { passive: false })
        return () => canvas.removeEventListener('wheel', handler)
      }, [])

      const zoomBy = (factor) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const view = viewRef.current
        const next = Math.min(3.2, Math.max(0.16, view.k * factor))
        const cx = canvas.clientWidth / 2
        const cy = canvas.clientHeight / 2
        const worldX = (cx - view.x) / view.k
        const worldY = (cy - view.y) / view.k
        viewRef.current = { k: next, x: cx - worldX * next, y: cy - worldY * next }
        draw()
      }

      const relayout = () => {
        const sim = simRef.current
        for (const point of sim.points) {
          point.pinned = false
          point.vx = 0
          point.vy = 0
        }
        if (reduceMotion) {
          // No animation allowed: solve it now and show the final arrangement.
          sim.alpha = 0.55
          for (let i = 0; i < 160; i++) {
            step(sim)
            sim.alpha *= 0.985
          }
          sim.alpha = 0
        } else {
          sim.alpha = 0.75
        }
        draw()
      }

      return h(
        'div',
        { className: 'cc-card', ref: wrapRef },
        h('canvas', {
          ref: canvasRef,
          className: 'cc-canvas',
          'data-drag': dragging ? 'true' : 'false',
          onPointerDown: pointerDown,
          onPointerMove: pointerMove,
          onPointerUp: pointerUp,
          onPointerCancel: pointerUp,
          onPointerLeave: () => {
            if (!dragRef.current && hoverRef.current) {
              hoverRef.current = null
              setHovered(null)
              setTip(null)
              draw()
            }
          },
          onWheel: undefined,
          onDoubleClick: relayout,
        }),
        h(
          'div',
          { className: 'cc-zoom' },
          h(
            'button',
            {
              type: 'button',
              className: 'cc-zbtn',
              title: props.immersive ? t('exitFull') : t('full'),
              'aria-label': props.immersive ? t('exitFull') : t('full'),
              'aria-pressed': props.immersive ? 'true' : 'false',
              onClick: () => props.onFullscreen(),
            },
            h(Icon, { name: props.immersive ? 'close' : 'full' }),
          ),
          h(
            'button',
            { type: 'button', className: 'cc-zbtn', title: t('zoomIn'), 'aria-label': t('zoomIn'), onClick: () => zoomBy(1.25) },
            h(Icon, { name: 'plus' }),
          ),
          h(
            'button',
            { type: 'button', className: 'cc-zbtn', title: t('zoomOut'), 'aria-label': t('zoomOut'), onClick: () => zoomBy(0.8) },
            h(Icon, { name: 'minus' }),
          ),
          h(
            'button',
            { type: 'button', className: 'cc-zbtn', title: t('fit'), 'aria-label': t('fit'), onClick: () => { fit(0.1); draw() } },
            h(Icon, { name: 'fit' }),
          ),
        ),
        tip
          ? h(
              'div',
              { className: 'cc-tip', style: { left: tip.x, top: tip.y } },
              h('code', null, tip.key),
              h(
                'small',
                null,
                `${stateWord(t, tip.state)}${tip.consumers ? ` · ${tip.consumers} ${t('consumers')}` : ''}`,
              ),
            )
          : null,
        h(
          'div',
          { className: 'cc-hud' },
          (props.colorBy === 'origin'
            ? [
                ['official', t('originOfficial')],
                ['community', t('originCommunity')],
              ]
            : ['active', 'pending', 'failed', 'disabled'].map((state) => [state, stateWord(t, state)])
          ).map(([key, label]) => {
            const color = props.colorBy === 'origin' ? originColor(palette, key) : stateColor(palette, key)
            const hollow = props.colorBy !== 'origin' && key === 'pending'
            const on =
              props.colorBy === 'origin'
                ? (props.originFilter || 'all') === key
                : (props.stateFilter || 'all') === key
            return h(
              'button',
              {
                key,
                type: 'button',
                'data-on': on ? 'true' : 'false',
                'aria-pressed': on ? 'true' : 'false',
                title: label,
                onClick: () =>
                  props.colorBy === 'origin'
                    ? props.onToggleOrigin && props.onToggleOrigin(key)
                    : props.onToggleState && props.onToggleState(key),
              },
              h('span', {
                className: 'cc-dot',
                style: {
                  background: hollow ? `color-mix(in srgb, ${color} 30%, transparent)` : color,
                  border: hollow ? `1px dashed ${color}` : 'none',
                },
              }),
              label,
            )
          }),
          h('i', null, `${(props.nodes || []).length} nodes`),
          h('i', null, `${(props.edges || []).length} edges`),
        ),
      )
    }

    // ------------------------------------------------------------- mind map

    function shortId(id) {
      const parts = String(id).split(':')
      return parts[parts.length - 1] || String(id)
    }

    /** A selected plugin, drawn as branches of what it needs, offers and does. */
    function mindBranches(node, t) {
      const branches = []
      const add = (id, label, items) => {
        if (items.length) branches.push({ id, label, items })
      }
      add('deps', t('requires'), (node.deps || []).map((dep) => ({
        key: `dep:${dep.service}`,
        label: dep.service,
        sub: dep.ok ? dep.provider || '' : t('missing'),
        tone: dep.ok ? 'ok' : 'bad',
        nav: dep.providerK || null,
        state: dep.providerState || null,
      })))
      add('provides', t('provides'), (node.provides || []).map((item) => ({
        key: `prov:${item.service}`,
        label: item.service,
        sub: `${item.count} ${t('consumers')}`,
        nav: null,
        state: null,
      })))
      add('listens', t('listens'), (node.listens || []).map((item) => ({
        key: `ev:${item.event}`,
        label: item.event,
        sub: item.dispatches ? `${item.dispatches}` : '',
        nav: null,
        state: null,
      })))
      add('children', t('children'), (node.children || []).map((child) => ({
        key: `kid:${child.uid}`,
        label: child.label || `#${child.uid}`,
        sub: stateWord(t, child.state),
        nav: child.k || null,
        state: child.state,
      })))
      add('childEntries', t('childEntries'), (node.childEntries || []).map((child) => ({
        key: `sub:${child.k}`,
        label: shortId(child.k),
        sub: child.label,
        nav: child.k,
        state: child.state,
      })))
      add('siblings', t('siblings'), (node.siblings || []).map((sib) => ({
        key: `sib:${sib.k}`,
        label: shortId(sib.k),
        sub: sib.label,
        nav: sib.k,
        state: sib.state,
      })))
      return branches
    }

    function layoutMind(branches, collapsed) {
      const shapes = []
      const links = []
      const count = Math.max(1, branches.length)
      branches.forEach((branch, index) => {
        const angle = -Math.PI / 2 + (index / count) * Math.PI * 2
        const bx = Math.cos(angle) * 170
        const by = Math.sin(angle) * 170
        shapes.push({ type: 'branch', id: branch.id, x: bx, y: by, label: branch.label, count: branch.items.length, side: Math.cos(angle) >= 0 ? 1 : -1 })
        links.push({ x1: 0, y1: 0, x2: bx, y2: by, curve: true })
        if (collapsed.has(branch.id)) return
        const items = branch.items.slice(0, 9)
        items.forEach((item, j) => {
          const offset = items.length === 1 ? 0 : (j / (items.length - 1)) * 2 - 1
          const a = angle + offset * Math.PI * 0.33
          const r = 292 + (j % 2) * 26
          const x = Math.cos(a) * r
          const y = Math.sin(a) * r
          shapes.push({ type: 'leaf', id: item.key, x, y, side: Math.cos(a) >= 0 ? 1 : -1, item })
          links.push({ x1: bx, y1: by, x2: x, y2: y, curve: false })
        })
        if (branch.items.length > items.length) {
          const a = angle + Math.PI * 0.36
          const x = Math.cos(a) * 334
          const y = Math.sin(a) * 334
          shapes.push({ type: 'more', id: `more:${branch.id}`, x, y, side: Math.cos(a) >= 0 ? 1 : -1, label: `+${branch.items.length - items.length}` })
          links.push({ x1: bx, y1: by, x2: x, y2: y, curve: false })
        }
      })
      return { shapes, links }
    }

    function roundRectPath(ctx, x, y, width, height, radius) {
      const r = Math.min(radius, width / 2, height / 2)
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.arcTo(x + width, y, x + width, y + height, r)
      ctx.arcTo(x + width, y + height, x, y + height, r)
      ctx.arcTo(x, y + height, x, y, r)
      ctx.arcTo(x, y, x + width, y, r)
      ctx.closePath()
    }

    function MindMap(props) {
      const { node, t, palette } = props
      const canvasRef = useRef(null)
      const viewRef = useRef({ k: 1, x: 0, y: 0 })
      const shapesRef = useRef([])
      const dragRef = useRef(null)
      const hoverRef = useRef(null)
      const paletteRef = useRef(palette)
      const drawRef = useRef(() => {})
      const [collapsed, setCollapsed] = useState(() => new Set())
      const [dragging, setDragging] = useState(false)
      const [tip, setTip] = useState(null)
      paletteRef.current = palette

      const branches = useMemo(() => (node && node.k ? mindBranches(node, t) : []), [node, t])

      const fit = useCallback(() => {
        const canvas = canvasRef.current
        const shapes = shapesRef.current
        if (!canvas || !shapes.length) return
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (!width || !height) return
        let maxR = 1
        for (const shape of shapes) maxR = Math.max(maxR, Math.hypot(shape.x, shape.y))
        const k = Math.min(1.5, Math.max(0.2, Math.min(width, height) / (2 * (maxR + 110))))
        viewRef.current = { k, x: width / 2, y: height / 2 }
      }, [])

      const draw = useCallback(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const dpr = window.devicePixelRatio || 1
        const width = canvas.clientWidth
        const height = canvas.clientHeight
        if (!width || !height) return
        if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
          canvas.width = Math.round(width * dpr)
          canvas.height = Math.round(height * dpr)
        }
        const colors = paletteRef.current
        const view = viewRef.current
        const layout = layoutMind(branches, collapsed)
        shapesRef.current = layout.shapes

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        ctx.clearRect(0, 0, width, height)
        ctx.fillStyle = colors.base
        ctx.fillRect(0, 0, width, height)

        if (!branches.length) {
          ctx.fillStyle = colors.dim
          ctx.font = '12px ui-sans-serif, system-ui, sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(t('selectHint'), width / 2, height / 2)
          return
        }

        ctx.save()
        ctx.translate(view.x, view.y)
        ctx.scale(view.k, view.k)

        // links
        ctx.strokeStyle = colors.strong
        ctx.globalAlpha = 0.45
        ctx.lineWidth = 1.1 / view.k
        for (const link of layout.links) {
          ctx.beginPath()
          if (link.curve) {
            const mx = (link.x1 + link.x2) / 2
            const my = (link.y1 + link.y2) / 2
            const nx = -(link.y2 - link.y1) * 0.14
            const ny = (link.x2 - link.x1) * 0.14
            ctx.moveTo(link.x1, link.y1)
            ctx.quadraticCurveTo(mx + nx, my + ny, link.x2, link.y2)
          } else {
            ctx.moveTo(link.x1, link.y1)
            ctx.lineTo(link.x2, link.y2)
          }
          ctx.stroke()
        }
        ctx.globalAlpha = 1

        const bodyFont = (weight, size) =>
          `${weight} ${size / view.k}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`

        // centre node
        const centre = shortLabel({ k: node.k, kind: node.kind })
        ctx.font = bodyFont(600, 12)
        const centreWidth = Math.max(84, ctx.measureText(centre).width + 34)
        roundRectPath(ctx, -centreWidth / 2, -17, centreWidth, 34, 9)
        ctx.fillStyle = colors.layer
        ctx.fill()
        ctx.strokeStyle = stateColor(colors, node.state)
        ctx.lineWidth = 1.6 / view.k
        ctx.stroke()
        ctx.fillStyle = colors.text
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(centre, 0, 0)

        for (const shape of layout.shapes) {
          const isBranch = shape.type === 'branch'
          const isMore = shape.type === 'more'
          const hud = shape.item || null
          const dotColor = isBranch ? colors.brand : hud ? stateColor(colors, hud.state) : colors.idle
          const radius = isBranch ? 7 : isMore ? 4.5 : 4
          const lit = hoverRef.current === shape.id
          ctx.beginPath()
          ctx.arc(shape.x, shape.y, lit ? radius + 2 : radius, 0, Math.PI * 2)
          ctx.fillStyle = dotColor
          ctx.globalAlpha = isBranch ? 0.9 : 0.95
          ctx.fill()
          ctx.globalAlpha = 1
          if (lit) {
            ctx.strokeStyle = colors.text
            ctx.lineWidth = 1.2 / view.k
            ctx.stroke()
          }

          const label = isBranch ? `${shape.label} · ${shape.count}` : isMore ? shape.label : hud.label
          const sub = !isBranch && !isMore && hud.sub ? hud.sub : ''
          const labelFont = bodyFont(isBranch ? 600 : 400, isBranch ? 11.5 : 10.5)
          const subFont = bodyFont(400, 9)
          const tx = shape.x + shape.side * (radius + 6)

          // Opaque backing: mind-map labels sit on top of link curves.
          ctx.font = labelFont
          const labelWidth = ctx.measureText(label).width
          let subWidth = 0
          if (sub) {
            ctx.font = subFont
            subWidth = ctx.measureText(sub).width
          }
          const padX = 4
          const boxWidth = Math.max(labelWidth, subWidth) + padX * 2
          const boxHeight = sub ? 26 : 15
          const boxX = shape.side === 1 ? tx - padX : tx - boxWidth + padX
          const boxY = shape.y - (sub ? 13 : 7.5)
          roundRectPath(ctx, boxX, boxY, boxWidth, boxHeight, 4)
          ctx.fillStyle = colors.base
          ctx.globalAlpha = lit ? 0.96 : 0.86
          ctx.fill()
          ctx.globalAlpha = 1

          ctx.textAlign = shape.side === 1 ? 'left' : 'right'
          ctx.textBaseline = sub ? 'alphabetic' : 'middle'
          ctx.font = labelFont
          ctx.fillStyle = isBranch ? colors.text : hud && hud.tone === 'bad' ? colors.err : colors.text
          ctx.fillText(label, tx, sub ? shape.y - 2 : shape.y)
          if (sub) {
            ctx.font = subFont
            ctx.fillStyle = colors.dim
            ctx.fillText(sub, tx, shape.y + 10)
          }
        }

        ctx.restore()
      }, [branches, collapsed, node, t])

      drawRef.current = draw

      useEffect(() => {
        draw()
      }, [draw])

      // Fit only when the subject changes: folding a branch must not reset the zoom.
      useEffect(() => {
        if (!node || !node.k) return
        fit()
        drawRef.current()
      }, [node && node.k, fit])

      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas || typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(() => {
          fit()
          drawRef.current()
        })
        observer.observe(canvas)
        return () => observer.disconnect()
      }, [fit])

      const localPoint = (event) => {
        const rect = canvasRef.current.getBoundingClientRect()
        return { x: event.clientX - rect.left, y: event.clientY - rect.top }
      }

      const toWorld = (local) => {
        const view = viewRef.current
        return { x: (local.x - view.x) / view.k, y: (local.y - view.y) / view.k }
      }

      const hitTest = (world) => {
        let found = null
        let best = 18
        for (const shape of shapesRef.current) {
          const distance = Math.hypot(shape.x - world.x, shape.y - world.y)
          if (distance < best) {
            found = shape
            best = distance
          }
        }
        return found
      }

      const pointerDown = (event) => {
        if (event.button !== 0) return
        const canvas = canvasRef.current
        try {
          canvas.setPointerCapture(event.pointerId)
        } catch {
          /* best effort */
        }
        dragRef.current = { x: event.clientX, y: event.clientY, ox: viewRef.current.x, oy: viewRef.current.y, moved: 0 }
        setDragging(true)
      }

      const pointerMove = (event) => {
        const drag = dragRef.current
        if (!drag) {
          const shape = hitTest(toWorld(localPoint(event)))
          const id = shape ? shape.id : null
          if (id !== hoverRef.current) {
            hoverRef.current = id
            draw()
            const canvas = canvasRef.current
            if (canvas) canvas.style.cursor = shape && (shape.type === 'branch' || (shape.item && shape.item.nav)) ? 'pointer' : 'grab'
          }
          return
        }
        drag.moved = Math.max(drag.moved, Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y))
        viewRef.current = { ...viewRef.current, x: drag.ox + (event.clientX - drag.x), y: drag.oy + (event.clientY - drag.y) }
        draw()
      }

      const pointerUp = (event) => {
        const drag = dragRef.current
        dragRef.current = null
        setDragging(false)
        const canvas = canvasRef.current
        if (canvas) {
          try {
            canvas.releasePointerCapture(event.pointerId)
          } catch {
            /* already released */
          }
        }
        if (!drag || drag.moved >= 4) return
        const shape = hitTest(toWorld(localPoint(event)))
        if (!shape) return
        if (shape.type === 'branch') {
          setCollapsed((previous) => {
            const next = new Set(previous)
            if (next.has(shape.id)) next.delete(shape.id)
            else next.add(shape.id)
            return next
          })
          return
        }
        if (shape.item && shape.item.nav) props.onSelect(shape.item.nav)
      }

      const wheel = (event) => {
        event.preventDefault()
        const local = localPoint(event)
        const view = viewRef.current
        const next = Math.min(3, Math.max(0.15, view.k * Math.exp(-event.deltaY * 0.0016)))
        const wx = (local.x - view.x) / view.k
        const wy = (local.y - view.y) / view.k
        viewRef.current = { k: next, x: local.x - wx * next, y: local.y - wy * next }
        draw()
      }
      const wheelRef = useRef(null)
      wheelRef.current = wheel

      useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return undefined
        const handler = (event) => {
          if (wheelRef.current) wheelRef.current(event)
        }
        canvas.addEventListener('wheel', handler, { passive: false })
        return () => canvas.removeEventListener('wheel', handler)
      }, [])

      return h(
        'div',
        { className: 'cc-card' },
        h('canvas', {
          ref: canvasRef,
          className: 'cc-canvas',
          'data-drag': dragging ? 'true' : 'false',
          onPointerDown: pointerDown,
          onPointerMove: pointerMove,
          onPointerUp: pointerUp,
          onPointerCancel: pointerUp,
        }),
        h(
          'div',
          { className: 'cc-hud' },
          h('i', null, node ? node.k : t('selectHint')),
          h('i', null, `${branches.length} ${t('branches')}`),
        ),
      )
    }

    // ------------------------------------------------------------------ tab

    function CompositionTab(props) {
      const provided = props && props.t
      const t = typeof provided === 'function' ? provided : fallbackT
      const [palette, setPalette] = useState(readPalette)
      const [overview, setOverview] = useState(null)
      const [plane, setPlane] = useState(null)
      const [selected, setSelected] = useState(null)
      const [node, setNode] = useState(null)
      const [error, setError] = useState(null)
      const [query, setQuery] = useState('')
      const [mode, setMode] = useState('plane')
      const [origin, setOrigin] = useState('all')
      const [stateFilter, setStateFilter] = useState('all')
      const [colorBy, setColorBy] = useState('state')
      const [centerOn, setCenterOn] = useState(null)
      const [centerTick, setCenterTick] = useState(0)
      const [loading, setLoading] = useState(true)
      const [immersive, setImmersive] = useState(false)
      const [busy, setBusy] = useState(false)
      const [exported, setExported] = useState(false)
      const [fitTick, setFitTick] = useState(0)
      const rootRef = useRef(null)

      // Real fullscreen escapes every transformed/overflow-hidden ancestor; the
      // CSS overlay stays as the fallback when the API is unavailable OR when the
      // host resolves the request without actually going fullscreen.
      const realFullscreen = useRef(false)
      const toggleFullscreen = useCallback(async () => {
        const element = rootRef.current
        const api = element && typeof element.requestFullscreen === 'function'
        if (!api) {
          setImmersive((value) => !value)
          return
        }
        try {
          if (document.fullscreenElement) {
            realFullscreen.current = false
            await document.exitFullscreen()
            return
          }
          await element.requestFullscreen()
          realFullscreen.current = !!document.fullscreenElement
          if (!realFullscreen.current) setImmersive((value) => !value)
        } catch {
          realFullscreen.current = false
          setImmersive((value) => !value)
        }
      }, [])

      useEffect(() => {
        const sync = () => {
          const active = !!document.fullscreenElement
          if (active) {
            realFullscreen.current = true
            setImmersive(true)
            setFitTick((value) => value + 1)
            return
          }
          if (!realFullscreen.current) return
          realFullscreen.current = false
          setImmersive(false)
          setFitTick((value) => value + 1)
        }
        document.addEventListener('fullscreenchange', sync)
        return () => document.removeEventListener('fullscreenchange', sync)
      }, [])
      const [changed, setChanged] = useState(() => new Set())
      const rev = useRef(-1)
      const timer = useRef(null)
      const alive = useRef(true)
      const selectedRef = useRef(null)
      const nodeToken = useRef(0)
      const statesRef = useRef(null)
      const changeTimer = useRef(null)

      useEffect(() => {
        selectedRef.current = selected
      }, [selected])

      useEffect(() => {
        const refresh = () => setPalette(readPalette())
        refresh()
        window.addEventListener('focus', refresh)
        return () => window.removeEventListener('focus', refresh)
      }, [])

      useEffect(() => {
        if (!immersive) return undefined
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          if (document.fullscreenElement) {
            Promise.resolve(document.exitFullscreen()).catch(() => setImmersive(false))
            return
          }
          setImmersive(false)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [immersive])

      const load = useCallback(async (keepSelection) => {
        try {
          const key = keepSelection ? selectedRef.current : null
          const requests = [
            getJson('/cordis/api/overview'),
            getJson('/cordis/api/graph?scope=all'),
          ]
          if (key) requests.push(getJson(`/cordis/api/node?focus=${encodeURIComponent(key)}`))
          const [nextOverview, nextPlane, nextNode] = await Promise.all(requests)
          if (!alive.current) return
          rev.current = typeof nextOverview.rev === 'number' ? nextOverview.rev : -1

          // Diff against the previous frame: "what changed since I looked".
          const nextStates = new Map((nextOverview.ribbon || []).map((cell) => [cell.k, cell.state]))
          const previousStates = statesRef.current
          if (previousStates) {
            const diff = new Set()
            for (const [key, state] of nextStates) {
              if (previousStates.get(key) !== undefined && previousStates.get(key) !== state) diff.add(key)
            }
            if (diff.size) {
              setChanged(diff)
              if (changeTimer.current) clearTimeout(changeTimer.current)
              changeTimer.current = setTimeout(() => setChanged(new Set()), 9000)
            }
          }
          statesRef.current = nextStates

          setOverview(nextOverview)
          setPlane(nextPlane)
          if (key) setNode(nextNode || null)
          setError(null)
          setLoading(false)
        } catch (caught) {
          if (!alive.current) return
          setError(String((caught && caught.message) || caught))
          setLoading(false)
        }
      }, [])

      useEffect(() => {
        alive.current = true
        load(false)
        return () => {
          alive.current = false
          if (timer.current) clearTimeout(timer.current)
        }
      }, [load])

      useEffect(() => {
        let source
        try {
          source = new EventSource('/cordis/api/stream')
        } catch {
          return undefined
        }
        source.onmessage = (event) => {
          let payload
          try {
            payload = JSON.parse(event.data)
          } catch {
            return
          }
          if (!payload || typeof payload.rev !== 'number' || payload.rev === rev.current) return
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => {
            timer.current = null
            load(true)
          }, 450)
        }
        return () => {
          try {
            source.close()
          } catch {
            /* closed already */
          }
        }
      }, [load])

      const focusNode = useCallback(
        async (key, center) => {
          setSelected(key)
          if (center !== false) {
            setCenterOn(key)
            setCenterTick((value) => value + 1)
          }
          // Two fast clicks must not let the slower response win.
          const token = ++nodeToken.current
          try {
            const next = await getJson(`/cordis/api/node?focus=${encodeURIComponent(key)}`)
            if (alive.current && token === nodeToken.current) setNode(next || null)
          } catch {
            if (alive.current && token === nodeToken.current) setNode(null)
          }
        },
        [],
      )

      const refresh = useCallback(async () => {
        // A reload of identical data used to look like a dead button; the spinner
        // is the only feedback, so it must always be visible.
        setBusy(true)
        try {
          await load(true)
        } finally {
          setBusy(false)
        }
      }, [load])

      const stats = overview && overview.stats ? overview.stats : null
      const problems = (overview && overview.problems) || []
      const nodes = (plane && plane.nodes) || []
      const edges = (plane && plane.edges) || []

      const header = h(
        'div',
        { className: 'cc-bar' },
        h(
          'div',
          { className: 'cc-head' },
          h('div', { className: 'cc-title' }, t('title')),
          h('div', { className: 'cc-sub' }, t('subtitle')),
        ),
        stats
          ? [
              h('span', { key: 'entries', className: 'cc-pill' }, h('b', null, String(stats.entries)), t('entries')),
              h(
                'button',
                {
                  key: 'official',
                  type: 'button',
                  className: 'cc-pill cc-pill-btn',
                  'data-on': origin === 'official' ? 'true' : 'false',
                  'aria-pressed': origin === 'official' ? 'true' : 'false',
                  onClick: () => setOrigin((previous) => (previous === 'official' ? 'all' : 'official')),
                },
                h('b', null, String(stats.official ?? 0)),
                t('originOfficial'),
              ),
              h(
                'button',
                {
                  key: 'community',
                  type: 'button',
                  className: 'cc-pill cc-pill-btn',
                  'data-on': origin === 'community' ? 'true' : 'false',
                  'aria-pressed': origin === 'community' ? 'true' : 'false',
                  onClick: () => setOrigin((previous) => (previous === 'community' ? 'all' : 'community')),
                },
                h('b', { style: { color: palette.brand } }, String(stats.community ?? 0)),
                t('originCommunity'),
              ),
              h('span', { key: 'linked', className: 'cc-pill' }, h('b', null, String(plane ? plane.linked : 0)), t('linked')),
              h(
                'button',
                {
                  key: 'pending',
                  type: 'button',
                  className: 'cc-pill cc-pill-btn',
                  'data-on': stateFilter === 'pending' ? 'true' : 'false',
                  'aria-pressed': stateFilter === 'pending' ? 'true' : 'false',
                  disabled: !stats.pending,
                  title: t('state_pending'),
                  onClick: () => setStateFilter((previous) => (previous === 'pending' ? 'all' : 'pending')),
                },
                h('b', { style: { color: palette.warn } }, String(stats.pending)),
                stateWord(t, 'pending'),
              ),
              h(
                'button',
                {
                  key: 'failed',
                  type: 'button',
                  className: 'cc-pill cc-pill-btn',
                  'data-on': stateFilter === 'failed' ? 'true' : 'false',
                  'aria-pressed': stateFilter === 'failed' ? 'true' : 'false',
                  disabled: !stats.failed,
                  title: t('state_failed'),
                  onClick: () => setStateFilter((previous) => (previous === 'failed' ? 'all' : 'failed')),
                },
                h('b', { style: { color: stats.failed ? palette.err : palette.text } }, String(stats.failed)),
                stateWord(t, 'failed'),
              ),
              h('span', { key: 'services', className: 'cc-pill' }, h('b', null, String(stats.services)), t('services')),
              problems.length
                ? h('span', { key: 'problems', className: 'cc-pill' }, h('b', { style: { color: palette.warn } }, String(problems.length)), t('problems'))
                : null,
              changed.size
                ? h(
                    'span',
                    { key: 'changed', className: 'cc-pill' },
                    h('b', { style: { color: palette.brand } }, String(changed.size)),
                    t('changedLabel'),
                  )
                : null,
              overview && overview.cycles && overview.cycles.length
                ? h(
                    'span',
                    { key: 'cycles', className: 'cc-pill' },
                    h('b', { style: { color: palette.warn } }, String(overview.cycles.length)),
                    t('cyclesLabel'),
                  )
                : null,
            ]
          : null,
        h(
          'div',
          { className: 'cc-seg', role: 'group' },
          h(
            'button',
            {
              type: 'button',
              className: 'cc-segbtn',
              'data-on': mode === 'plane' ? 'true' : 'false',
              'aria-pressed': mode === 'plane' ? 'true' : 'false',
              onClick: () => setMode('plane'),
            },
            t('viewGraph'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'cc-segbtn',
              'data-on': mode === 'mind' ? 'true' : 'false',
              'aria-pressed': mode === 'mind' ? 'true' : 'false',
              onClick: () => {
                setMode('mind')
                if (!selectedRef.current) focusNode('include:tools', false)
              },
            },
            t('viewMind'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'cc-segbtn',
              'data-on': mode === 'table' ? 'true' : 'false',
              'aria-pressed': mode === 'table' ? 'true' : 'false',
              onClick: () => setMode('table'),
            },
            t('viewTable'),
          ),
        ),
        h('input', {
          className: 'cc-search',
          value: query,
          placeholder: t('search'),
          onChange: (event) => setQuery(event.target.value),
          onKeyDown: (event) => {
            if (event.key !== 'Enter') return
            const needle = query.trim().toLowerCase()
            if (!needle) return
            const hit = nodes.find((item) => String(item.k).toLowerCase().includes(needle) || String(item.label || '').toLowerCase().includes(needle))
            if (hit) focusNode(hit.k)
          },
        }),
        h(
          'button',
          {
            type: 'button',
            className: 'cc-btn',
            title: t('colorBy'),
            'aria-label': t('colorBy'),
            onClick: () => setColorBy((previous) => (previous === 'origin' ? 'state' : 'origin')),
          },
          `${t('colorBy')}: ${colorBy === 'origin' ? t('colorOrigin') : t('colorState')}`,
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'cc-btn',
            disabled: busy,
            'aria-busy': busy ? 'true' : 'false',
            onClick: () => refresh(),
          },
          h(Icon, { name: 'refresh', size: 13, className: busy ? 'cc-spin' : undefined }),
          t('refresh'),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'cc-btn',
            onClick: () => {
              // One pasteable artefact for an issue: what was true when I looked.
              const payload = {
                generatedAt: new Date().toISOString(),
                stats: overview ? overview.stats : null,
                problems: overview ? overview.problems : [],
                cycles: overview ? overview.cycles : [],
                entries: overview ? overview.ribbon : [],
                selected: node || null,
              }
              writeClipboard(JSON.stringify(payload, null, 2)).then(() => {
                setExported(true)
                setTimeout(() => setExported(false), 1200)
              })
            },
          },
          h(Icon, { name: exported ? 'check' : 'copy', size: 13 }),
          exported ? t('copied') : t('export'),
        ),
        selected
          ? h(
              'button',
              { type: 'button', className: 'cc-btn', onClick: () => { setSelected(null); setNode(null); setCenterOn(null) } },
              h(Icon, { name: 'close', size: 13 }),
              t('clear'),
            )
          : null,
      )

      return h(
        'div',
        {
          className: 'cc-root',
          ref: rootRef,
          style: immersive
            ? {
                position: 'fixed',
                inset: 0,
                zIndex: 2147483000,
                background: palette.base,
                padding: 14,
                minHeight: 0,
                borderRadius: 0,
              }
            : { height: '100%', minHeight: 'clamp(420px, calc(100vh - 208px), 1400px)' },
        },
        h('style', null, CSS),
        header,
        error ? h('div', { className: 'cc-err' }, t('server') + error) : null,
        h(
          'div',
          { className: 'cc-main' },
          mode === 'table'
            ? h(TableView, {
                rows: overview ? overview.ribbon : [],
                t,
                palette,
                selected,
                query,
                originFilter: origin,
                stateFilter,
                colorBy,
                onSelect: (key) => focusNode(key, false),
              })
            : mode === 'mind'
            ? h(MindMap, { node, t, palette, onSelect: (key) => focusNode(key, false) })
            : h(GraphPlane, {
            nodes,
            edges,
            selected,
            changed,
            query,
            originFilter: origin,
            stateFilter,
            colorBy,
            t,
            palette,
            centerOn,
            centerTick,
            fitTick,
            immersive,
            onFullscreen: toggleFullscreen,
            onToggleState: (next) => setStateFilter((previous) => (previous === next ? 'all' : next)),
            onToggleOrigin: (next) => setOrigin((previous) => (previous === next ? 'all' : next)),
            onSelect: (key) => focusNode(key, false),
          }),
          // Graph first: the detail rail only takes width once a node is selected.
          node && node.k
            ? h(DetailPanel, {
                node,
                t,
                palette,
                cycles: (overview && overview.cycles) || [],
                onSelect: (key) => focusNode(key, false),
              })
            : null,
        ),
        overview
          ? h(Ribbon, {
              cells: overview.ribbon,
              selected,
              changed,
              originFilter: origin,
              stateFilter,
              colorBy,
              onSelect: focusNode,
              t,
              palette,
            })
          : h('div', { className: 'cc-muted' }, loading ? t('loading') : t('empty')),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        let t = fallbackT
        if (ctx.locale && typeof ctx.locale.bind === 'function' && typeof ctx.locale.register === 'function') {
          ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'cordis-composition:dictionaries')
          const bound = ctx.locale.bind(NS)
          if (typeof bound === 'function') t = bound
        }
        ctx.slots.inject('plugins.tab', () =>
          ctx.slots.register(
            {
              name: 'plugins.tab',
              id: 'cordis-state',
              order: 10,
              label: () => t('tab'),
              locale: NS,
              inject: () => ({ t }),
            },
            CompositionTab,
          ),
        )
      },
    }
  },
})
