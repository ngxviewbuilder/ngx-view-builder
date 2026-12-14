import { IStructure } from '@ngxviewbuilder/runtime';

/**
 * Live sources against the demo API (ngx-view-builder-site, proxied at /api): an event stream
 * of every order change, one order's progress as a stream, and the same changes over a
 * WebSocket. Every part moves on its own every few seconds.
 */
export const LIVE_TEST_STRUCTURE: IStructure = {
  schemaVersion: 1,
  settings: {
    width: '1100',
    language: 'en',
    renderMode: 'page',
    variables: [
      { name: 'progress', sourceType: 'dataSource', source: 'orderProgress', includeInDataJson: true },
      { name: 'wsLatest', sourceType: 'dataSource', source: 'wsOrders', includeInDataJson: true },
    ],
  } as IStructure['settings'],
  dataSources: [
    {
      name: 'orderFeed',
      title: 'Every order change (event stream, appended)',
      type: 'sse',
      params: { url: '/api/orders/events', events: 'order.updated', messageMode: 'pushValuesInArray' },
    },
    {
      name: 'orderProgress',
      title: 'Order SO-2026-0001 progress (event stream)',
      type: 'sse',
      params: { url: '/api/orders/50001/events', messageMode: 'replaceCurrent' },
    },
    {
      name: 'wsOrders',
      title: 'Order changes over a WebSocket',
      type: 'websocket',
      params: {
        url: '/api/ws/orders',
        message: '{ "type": "subscribe", "status": "" }',
        messagePath: 'order',
        messageMode: 'replaceCurrent',
      },
    },
  ],
  pages: [
    {
      name: 'pageLive',
      rows: [
        { columns: [{ elementRef: 'sectionProgress' }] },
        { columns: [{ elementRef: 'progressNumber' }, { elementRef: 'progressStatus' }, { elementRef: 'progressPercent' }] },
        { columns: [{ elementRef: 'progressConnected' }, { elementRef: 'progressReconnects' }] },
        { columns: [{ elementRef: 'sectionFeed' }] },
        { columns: [{ elementRef: 'feedTable' }] },
        { columns: [{ elementRef: 'sectionSocket' }] },
        { columns: [{ elementRef: 'wsNumber' }, { elementRef: 'wsCustomer' }, { elementRef: 'wsStatus' }] },
        { columns: [{ elementRef: 'wsConnected' }] },
      ],
    },
  ],
  elements: {
    pageLive: { name: 'pageLive', label: 'Live sources: event stream and WebSocket', type: 'page' },
    sectionProgress: { name: 'sectionProgress', label: '1. One order, as an event stream (replace)', type: 'pageTitle' },
    progressNumber: { name: 'progressNumber', label: 'Order', type: 'text', readOnly: true, expression: '{progress.number}' },
    progressStatus: { name: 'progressStatus', label: 'Status', type: 'text', readOnly: true, expression: '{progress.statusLabel}' },
    progressPercent: { name: 'progressPercent', label: 'Progress, %', type: 'number', readOnly: true, expression: '{progress.progress}' },
    progressConnected: {
      name: 'progressConnected',
      label: 'Connected',
      type: 'text',
      readOnly: true,
      expression: '{__socket.orderProgress.connected}',
    },
    progressReconnects: {
      name: 'progressReconnects',
      label: 'Reconnects',
      type: 'number',
      readOnly: true,
      expression: '{__socket.orderProgress.reconnects}',
    },
    sectionFeed: { name: 'sectionFeed', label: '2. Every change, appended as it arrives (event stream)', type: 'pageTitle' },
    feedTable: {
      name: 'feedTable',
      label: 'Order changes',
      type: 'table',
      dataSource: { name: 'orderFeed', useFor: 'value' },
      paginator: false,
      columnsConfig: [
        { key: 'number', label: 'Order', type: 'text' },
        { key: 'customerName', label: 'Customer', type: 'text' },
        { key: 'statusLabel', label: 'Status', type: 'text' },
        { key: 'progress', label: 'Progress, %', type: 'number' },
        { key: 'changedAt', label: 'Changed at', type: 'text' },
      ],
    },
    sectionSocket: { name: 'sectionSocket', label: '3. The same changes over a WebSocket (replace)', type: 'pageTitle' },
    wsNumber: { name: 'wsNumber', label: 'Order', type: 'text', readOnly: true, expression: '{wsLatest.number}' },
    wsCustomer: { name: 'wsCustomer', label: 'Customer', type: 'text', readOnly: true, expression: '{wsLatest.customerName}' },
    wsStatus: { name: 'wsStatus', label: 'Status', type: 'text', readOnly: true, expression: '{wsLatest.statusLabel}' },
    wsConnected: {
      name: 'wsConnected',
      label: 'Connected',
      type: 'text',
      readOnly: true,
      expression: '{__socket.wsOrders.connected}',
    },
  },
} as IStructure;
