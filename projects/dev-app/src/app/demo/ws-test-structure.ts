import { IStructure } from '@ngxviewbuilder/runtime';

/** Demo backend (`./run-dev.ps1` in the ngxvb repo): live feed + the publish trigger. */
const WS_URL = 'ws://localhost:3100/api/ws/demo';
const PUBLISH_URL = 'http://localhost:3100/api/ws-demo/publish';

/**
 * Live regression sheet for `type: "websocket"` data sources.
 *
 * The socket opens when the source is first requested and stays open: every message
 * the server pushes has to land in the view without anyone asking for it. Open this
 * page in two windows - the button in one of them makes the server broadcast, and the
 * other window has to move on its own.
 */
export const WS_TEST_STRUCTURE: IStructure = {
  schemaVersion: 1,
  settings: {
    width: '1100',
    language: 'en',
    renderMode: 'page',
    variables: [
      // A websocket-backed variable is subscribed for the lifetime of the view
      // (RuntimeVariablesService.syncLiveDataSourceSubscriptions), so every push
      // rewrites `__variables.wsFeed` and re-runs whatever reads it.
      {
        name: 'wsFeed',
        sourceType: 'dataSource',
        source: 'wsDemoSource',
        includeInDataJson: true,
      },
    ],
  } as IStructure['settings'],
  dataSources: [
    {
      name: 'wsDemoSource',
      title: 'WebSocket - whole payload',
      type: 'websocket',
      params: {
        url: WS_URL,
        messageMode: 'replaceCurrent',
      },
    },
    {
      name: 'wsRowsSource',
      title: 'WebSocket - rows only (messagePath)',
      type: 'websocket',
      params: {
        url: WS_URL,
        messagePath: 'rows',
        messageMode: 'replaceCurrent',
      },
    },
    {
      name: 'publishSource',
      title: 'REST - ask the server to broadcast now',
      type: 'rest',
      params: {
        method: 'POST',
        url: PUBLISH_URL,
        body: '{ "label": "button" }',
      },
    },
  ],
  pages: [
    {
      name: 'pageWs',
      rows: [
        { columns: [{ elementRef: 'sectionLive' }] },
        { columns: [{ elementRef: 'tTick' }, { elementRef: 'tUpdatedAt' }] },
        { columns: [{ elementRef: 'tTrigger' }, { elementRef: 'tListeners' }] },
        { columns: [{ elementRef: 'tFirstMetric' }] },
        { columns: [{ elementRef: 'sectionTable' }] },
        { columns: [{ elementRef: 'metricsTable' }] },
        { columns: [{ elementRef: 'sectionStatus' }] },
        { columns: [{ elementRef: 'tConnected' }, { elementRef: 'tReconnects' }] },
        { columns: [{ elementRef: 'sectionTrigger' }] },
        { columns: [{ elementRef: 'publishButton' }, { elementRef: 'socketButton' }] },
      ],
    },
  ],
  elements: {
    pageWs: {
      name: 'pageWs',
      label: 'WebSocket data source test sheet',
      type: 'page',
    },
    sectionLive: {
      name: 'sectionLive',
      label: '1. Variable fed by the socket (updates every ~3s on its own)',
      type: 'pageTitle',
    },
    tTick: {
      name: 'tTick',
      label: 'wsFeed.tick - counts up with every server broadcast',
      type: 'number',
      readOnly: true,
      expression: '{wsFeed.tick}',
    },
    tUpdatedAt: {
      name: 'tUpdatedAt',
      label: 'wsFeed.updatedAt - server clock of the last message',
      type: 'text',
      readOnly: true,
      expression: '{wsFeed.updatedAt}',
    },
    tTrigger: {
      name: 'tTrigger',
      label: 'wsFeed.trigger - "timer" on its own, "button" when someone pressed it',
      type: 'text',
      readOnly: true,
      expression: '{wsFeed.trigger}',
    },
    tListeners: {
      name: 'tListeners',
      label: 'wsFeed.listeners - open sockets the server sees',
      type: 'number',
      readOnly: true,
      expression: '{wsFeed.listeners}',
    },
    tFirstMetric: {
      name: 'tFirstMetric',
      label: 'indexed read of a pushed array: wsFeed.rows[0].value',
      type: 'number',
      readOnly: true,
      expression: '{wsFeed.rows[0].value}',
    },
    sectionTable: {
      name: 'sectionTable',
      label: '2. A table bound straight to the socket (messagePath: rows)',
      type: 'pageTitle',
    },
    metricsTable: {
      name: 'metricsTable',
      label: 'metrics - the rows redraw as the server pushes them',
      type: 'table',
      dataSource: { name: 'wsRowsSource', useFor: 'value' },
      paginator: false,
      columnsConfig: [
        { key: 'metric', label: 'Metric', type: 'text' },
        { key: 'value', label: 'Value', type: 'number' },
        { key: 'updatedAt', label: 'Updated', type: 'text' },
      ],
    },
    sectionStatus: {
      name: 'sectionStatus',
      label: '3. Connection status published by the runtime (__socket.<source>)',
      type: 'pageTitle',
    },
    tConnected: {
      name: 'tConnected',
      label: 'connected - false while the server is away, true again after it returns',
      type: 'text',
      readOnly: true,
      expression: '{__socket.wsDemoSource.connected}',
    },
    tReconnects: {
      name: 'tReconnects',
      label: 'reconnects - how many times the socket came back on its own',
      type: 'number',
      readOnly: true,
      expression: '{__socket.wsDemoSource.reconnects}',
    },
    sectionTrigger: {
      name: 'sectionTrigger',
      label: '4. The signal: press here, watch the other window',
      type: 'pageTitle',
    },
    publishButton: {
      name: 'publishButton',
      label: 'Broadcast now (REST)',
      type: 'button',
      events: [
        {
          id: 'ws-publish',
          trigger: 'click',
          type: 'dataSource',
          dataSourceName: 'publishSource',
        },
      ],
    },
    // The same signal without the REST detour: pushed straight through the socket the
    // page is already listening on.
    socketButton: {
      name: 'socketButton',
      label: 'Broadcast now (socket)',
      type: 'button',
      events: [
        {
          id: 'ws-send',
          trigger: 'click',
          type: 'sendMessage',
          dataSourceName: 'wsDemoSource',
          messagePayload: '{ "action": "publish", "label": "socket-button" }',
        },
      ],
    },
  },
};
