import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { delay, of } from 'rxjs';

type DemoTablePostRow = {
  id: number;
  nr: string;
  requester: string;
  requestType: string;
  submittedOn: string;
  stage: string;
  status: string;
  statusChangedOn: string;
  changedBy: string;
};

const TABLE_POST_ROWS: DemoTablePostRow[] = [
  {
    id: 1,
    nr: 'ST3-26-14-1',
    requester: 'John Parker',
    requestType: 'New request',
    submittedOn: '2026-06-02',
    stage: 'Registered',
    status: 'Submitted',
    statusChangedOn: '2026-06-02',
    changedBy: 'Anna Wells',
  },
  {
    id: 2,
    nr: 'ST3-26-14-2',
    requester: 'Rachel Jenkins',
    requestType: 'Amendment',
    submittedOn: '2026-06-03',
    stage: 'Initial check',
    status: 'In review',
    statusChangedOn: '2026-06-04',
    changedBy: 'Martin Kelly',
  },
  {
    id: 3,
    nr: 'ST3-26-14-3',
    requester: 'Thomas Fielding',
    requestType: 'Change',
    submittedOn: '2026-06-04',
    stage: 'Alignment',
    status: 'Awaiting reply',
    statusChangedOn: '2026-06-05',
    changedBy: 'Ellen Porter',
  },
  {
    id: 4,
    nr: 'ST3-26-14-4',
    requester: 'Ingrid Bell',
    requestType: 'New request',
    submittedOn: '2026-06-05',
    stage: 'Assessment',
    status: 'Approved',
    statusChangedOn: '2026-06-06',
    changedBy: 'Paul Mercer',
  },
  {
    id: 5,
    nr: 'ST3-26-14-5',
    requester: 'Derek Jones',
    requestType: 'Amendment',
    submittedOn: '2026-06-06',
    stage: 'Document review',
    status: 'Returned for changes',
    statusChangedOn: '2026-06-07',
    changedBy: 'Anna Wells',
  },
  {
    id: 6,
    nr: 'ST3-26-14-6',
    requester: 'Monica Rutledge',
    requestType: 'New request',
    submittedOn: '2026-06-07',
    stage: 'Registered',
    status: 'Submitted',
    statusChangedOn: '2026-06-07',
    changedBy: 'Martin Kelly',
  },
  {
    id: 7,
    nr: 'ST3-26-14-7',
    requester: 'Luke Vale',
    requestType: 'Change',
    submittedOn: '2026-06-08',
    stage: 'Decision',
    status: 'Approved',
    statusChangedOn: '2026-06-09',
    changedBy: 'Ellen Porter',
  },
  {
    id: 8,
    nr: 'ST3-26-14-8',
    requester: 'Simone Vance',
    requestType: 'Amendment',
    submittedOn: '2026-06-09',
    stage: 'Waiting for extra data',
    status: 'In review',
    statusChangedOn: '2026-06-10',
    changedBy: 'Paul Mercer',
  },
  {
    id: 9,
    nr: 'ST3-26-14-9',
    requester: 'Carl Norton',
    requestType: 'New request',
    submittedOn: '2026-06-10',
    stage: 'Assessment',
    status: 'Rejected',
    statusChangedOn: '2026-06-11',
    changedBy: 'Anna Wells',
  },
  {
    id: 10,
    nr: 'ST3-26-14-10',
    requester: 'Greta Paulson',
    requestType: 'Change',
    submittedOn: '2026-06-11',
    stage: 'Completion',
    status: 'Completed',
    statusChangedOn: '2026-06-12',
    changedBy: 'Martin Kelly',
  },
];

/** Records for the demo search endpoint: deliberately nested and without label/value keys,
 * the shape a real lookup service tends to return. */
const DEMO_CITIES = [
  ['Vilnius', 'LT', 'Lithuania', 588412],
  ['Kaunas', 'LT', 'Lithuania', 298753],
  ['Klaipeda', 'LT', 'Lithuania', 152818],
  ['Siauliai', 'LT', 'Lithuania', 107086],
  ['Panevezys', 'LT', 'Lithuania', 87048],
  ['Alytus', 'LT', 'Lithuania', 52727],
  ['Marijampole', 'LT', 'Lithuania', 36333],
  ['Mazeikiai', 'LT', 'Lithuania', 32470],
  ['Jonava', 'LT', 'Lithuania', 26423],
  ['Utena', 'LT', 'Lithuania', 25404],
  ['Kedainiai', 'LT', 'Lithuania', 23051],
  ['Telsiai', 'LT', 'Lithuania', 21499],
  ['Taurage', 'LT', 'Lithuania', 21329],
  ['Ukmerge', 'LT', 'Lithuania', 19612],
  ['Visaginas', 'LT', 'Lithuania', 17267],
  ['Plunge', 'LT', 'Lithuania', 17191],
  ['Kretinga', 'LT', 'Lithuania', 18005],
  ['Palanga', 'LT', 'Lithuania', 17601],
  ['Radviliskis', 'LT', 'Lithuania', 16045],
  ['Silute', 'LT', 'Lithuania', 15658],
  ['Riga', 'LV', 'Latvia', 605273],
  ['Daugavpils', 'LV', 'Latvia', 79120],
  ['Liepaja', 'LV', 'Latvia', 67964],
  ['Jelgava', 'LV', 'Latvia', 55336],
  ['Jurmala', 'LV', 'Latvia', 49325],
  ['Ventspils', 'LV', 'Latvia', 33906],
  ['Rezekne', 'LV', 'Latvia', 27613],
  ['Valmiera', 'LV', 'Latvia', 23050],
  ['Tallinn', 'EE', 'Estonia', 438341],
  ['Tartu', 'EE', 'Estonia', 91407],
  ['Narva', 'EE', 'Estonia', 53424],
  ['Parnu', 'EE', 'Estonia', 51410],
  ['Warsaw', 'PL', 'Poland', 1863056],
  ['Krakow', 'PL', 'Poland', 804237],
  ['Wroclaw', 'PL', 'Poland', 674132],
  ['Lodz', 'PL', 'Poland', 658444],
  ['Poznan', 'PL', 'Poland', 540146],
  ['Gdansk', 'PL', 'Poland', 486022],
  ['Szczecin', 'PL', 'Poland', 391566],
  ['Bydgoszcz', 'PL', 'Poland', 330038],
  ['Lublin', 'PL', 'Poland', 334681],
  ['Bialystok', 'PL', 'Poland', 294242],
  ['Berlin', 'DE', 'Germany', 3878100],
  ['Hamburg', 'DE', 'Germany', 1910160],
  ['Munich', 'DE', 'Germany', 1512491],
  ['Cologne', 'DE', 'Germany', 1087353],
  ['Frankfurt', 'DE', 'Germany', 773068],
  ['Stuttgart', 'DE', 'Germany', 632865],
  ['Dusseldorf', 'DE', 'Germany', 631217],
  ['Leipzig', 'DE', 'Germany', 616093],
  ['Dortmund', 'DE', 'Germany', 595471],
  ['Essen', 'DE', 'Germany', 586608],
  ['Bremen', 'DE', 'Germany', 577026],
  ['Dresden', 'DE', 'Germany', 563311],
  ['Hanover', 'DE', 'Germany', 545045],
  ['Nuremberg', 'DE', 'Germany', 526091],
  ['Paris', 'FR', 'France', 2102650],
  ['Marseille', 'FR', 'France', 873076],
  ['Lyon', 'FR', 'France', 522250],
  ['Toulouse', 'FR', 'France', 504078],
  ['Nice', 'FR', 'France', 348085],
  ['Nantes', 'FR', 'France', 323204],
  ['Montpellier', 'FR', 'France', 302454],
  ['Strasbourg', 'FR', 'France', 291313],
  ['Bordeaux', 'FR', 'France', 261804],
  ['Lille', 'FR', 'France', 236710],
  ['Madrid', 'ES', 'Spain', 3416771],
  ['Barcelona', 'ES', 'Spain', 1702547],
  ['Valencia', 'ES', 'Spain', 825948],
  ['Seville', 'ES', 'Spain', 687488],
  ['Zaragoza', 'ES', 'Spain', 686986],
  ['Malaga', 'ES', 'Spain', 591637],
  ['Murcia', 'ES', 'Spain', 470939],
  ['Palma', 'ES', 'Spain', 431521],
  ['Bilbao', 'ES', 'Spain', 347342],
  ['Alicante', 'ES', 'Spain', 358720],
  ['Rome', 'IT', 'Italy', 2748109],
  ['Milan', 'IT', 'Italy', 1349930],
  ['Naples', 'IT', 'Italy', 909048],
  ['Turin', 'IT', 'Italy', 841600],
  ['Palermo', 'IT', 'Italy', 630167],
  ['Genoa', 'IT', 'Italy', 558745],
  ['Bologna', 'IT', 'Italy', 387971],
  ['Florence', 'IT', 'Italy', 360930],
  ['Bari', 'IT', 'Italy', 316015],
  ['Catania', 'IT', 'Italy', 298762],
  ['Venice', 'IT', 'Italy', 250369],
  ['Verona', 'IT', 'Italy', 255133],
  ['Amsterdam', 'NL', 'Netherlands', 931298],
  ['Rotterdam', 'NL', 'Netherlands', 670610],
  ['The Hague', 'NL', 'Netherlands', 566221],
  ['Utrecht', 'NL', 'Netherlands', 374238],
  ['Eindhoven', 'NL', 'Netherlands', 243730],
  ['Brussels', 'BE', 'Belgium', 1235192],
  ['Antwerp', 'BE', 'Belgium', 536079],
  ['Ghent', 'BE', 'Belgium', 265086],
  ['Bruges', 'BE', 'Belgium', 119142],
  ['Vienna', 'AT', 'Austria', 2005760],
  ['Graz', 'AT', 'Austria', 298432],
  ['Linz', 'AT', 'Austria', 210165],
  ['Salzburg', 'AT', 'Austria', 157245],
  ['Prague', 'CZ', 'Czechia', 1384732],
  ['Brno', 'CZ', 'Czechia', 402739],
  ['Ostrava', 'CZ', 'Czechia', 283187],
  ['Plzen', 'CZ', 'Czechia', 185599],
  ['Stockholm', 'SE', 'Sweden', 984748],
  ['Gothenburg', 'SE', 'Sweden', 604616],
  ['Malmo', 'SE', 'Sweden', 362133],
  ['Uppsala', 'SE', 'Sweden', 242140],
  ['Oslo', 'NO', 'Norway', 717710],
  ['Bergen', 'NO', 'Norway', 291940],
  ['Trondheim', 'NO', 'Norway', 214565],
  ['Copenhagen', 'DK', 'Denmark', 660842],
  ['Aarhus', 'DK', 'Denmark', 367095],
  ['Odense', 'DK', 'Denmark', 208386],
  ['Helsinki', 'FI', 'Finland', 674500],
  ['Espoo', 'FI', 'Finland', 314024],
  ['Tampere', 'FI', 'Finland', 255050],
  ['Turku', 'FI', 'Finland', 202250],
  ['Lisbon', 'PT', 'Portugal', 548703],
  ['Porto', 'PT', 'Portugal', 248769],
  ['Braga', 'PT', 'Portugal', 193333],
  ['Dublin', 'IE', 'Ireland', 592713],
  ['Cork', 'IE', 'Ireland', 224004],
  ['Galway', 'IE', 'Ireland', 85910],
].map(([name, code, country, population], index) => ({
  id: index + 1,
  name,
  country: { code, name: country },
  population,
}));

const VIEW_DOCS_PREFIX = '/demo-api/view-docs/';
const VIEW_DOCS_STORE_KEY = 'nvb-demo.server.view-docs';

/**
 * A stand-in for a real documentation endpoint: GET and PUT one JSON document per view
 * code, kept in localStorage the way a server would keep it in a table.
 */
function handleViewDocs(method: string, url: string, body: unknown) {
  const code = decodeURIComponent(url.slice(url.indexOf(VIEW_DOCS_PREFIX) + VIEW_DOCS_PREFIX.length).split('?')[0]);
  let store: Record<string, unknown> = {};
  try {
    store = JSON.parse(localStorage.getItem(VIEW_DOCS_STORE_KEY) ?? '{}') as Record<string, unknown>;
  } catch {
    store = {};
  }
  if (method === 'PUT') {
    store[code] = body;
    localStorage.setItem(VIEW_DOCS_STORE_KEY, JSON.stringify(store));
    console.info(`[demo-api] PUT view-docs/${code}`);
    return of(new HttpResponse({ status: 204 })).pipe(delay(250));
  }
  console.info(`[demo-api] GET view-docs/${code}`);
  return of(new HttpResponse({ status: 200, body: store[code] ?? null })).pipe(delay(200));
}

export const demoDataInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.url.includes(VIEW_DOCS_PREFIX)) {
    return handleViewDocs(request.method, request.url, request.body);
  }

  if (isCitySearchRequest(request.url)) {
    return handleCitySearch(request.urlWithParams);
  }

  if (!isTablePostRequest(request.url, request.method)) {
    return next(request);
  }

  const payload = asRecord(request.body);
  console.info(`[demo-api] table-post ${JSON.stringify(payload?.['extendedParams'] ?? [])}`);
  const quickSearch = readString(payload, [
    'quickSearch',
    'search',
    'searchText',
    'q',
    'term',
  ]);
  const pageSize = readNumber(payload, ['pageSize', 'size', 'limit', 'take', 'rows', 'perPage']) ?? 10;
  const page = readNumber(payload, ['page', 'pageNumber', 'pageIndex']) ?? 1;
  const offset = readNumber(payload, ['offset', 'skip', 'first']);

  let rows = [...TABLE_POST_ROWS];
  if (quickSearch) {
    const normalizedSearch = normalizeText(quickSearch);
    rows = rows.filter((row) =>
      Object.values(row).some((value) => normalizeText(value).includes(normalizedSearch)),
    );
  }

  const safePageSize = Math.max(1, Math.floor(pageSize));
  const safePage = Math.max(1, Math.floor(page));
  const start = offset !== null ? Math.max(0, Math.floor(offset)) : (safePage - 1) * safePageSize;
  const items = rows.slice(start, start + safePageSize);

  return of(
    new HttpResponse({
      status: 200,
      body: {
        items,
        total: rows.length,
        page: safePage,
        pageSize: safePageSize,
      },
    }),
  );
};

function isCitySearchRequest(url: string): boolean {
  return String(url ?? '').toLowerCase().includes('/api/demo/cities');
}

/**
 * `GET /api/demo/cities?q=vil&limit=20`: matches on any field, answers at most `limit`
 * records after a short delay, and logs every call so a debounce can be checked in the
 * console.
 */
function handleCitySearch(urlWithParams: string) {
  const url = new URL(urlWithParams, 'http://localhost');
  const query = normalizeText(url.searchParams.get('q'));
  const limit = Math.max(1, Number(url.searchParams.get('limit')) || 100);
  const matches = DEMO_CITIES.filter(
    (city) =>
      normalizeText(city.name).includes(query) ||
      normalizeText(city.country.name).includes(query) ||
      normalizeText(city.country.code).includes(query),
  );
  const items = matches.slice(0, limit);

  console.info(`[demo-api] cities q="${query}" limit=${limit} -> ${items.length}/${matches.length}`);

  return of(new HttpResponse({ status: 200, body: { data: { items, total: matches.length } } })).pipe(
    delay(250),
  );
}

function isTablePostRequest(url: string, method: string): boolean {
  const normalizedMethod = String(method ?? '').trim().toUpperCase();
  if (normalizedMethod !== 'POST' && normalizedMethod !== 'GET') {
    return false;
  }

  const normalizedUrl = String(url ?? '').trim().toLowerCase();
  return (
    normalizedUrl.endsWith('/api/demo/table-post') ||
    normalizedUrl.includes('/api/demo/table-post?') ||
    normalizedUrl.endsWith('/table-post') ||
    normalizedUrl.includes('/table-post?')
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readString(source: Record<string, unknown> | null, keys: string[]): string {
  if (!source) {
    return '';
  }
  for (const key of keys) {
    const value = String(source[key] ?? '').trim();
    if (value) {
      return value;
    }
  }
  return '';
}

function readNumber(source: Record<string, unknown> | null, keys: string[]): number | null {
  if (!source) {
    return null;
  }
  for (const key of keys) {
    const parsed = Number(source[key]);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function normalizeText(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}
