import {messageText, type MessageId} from '../../messages/catalog';

/**
 * 관리 API 공통 전송부. 쿠키·CSRF·시간 제한·오류 형식·결과 확인·세션 종료를 여기서만 다룬다.
 * 화면과 업무별 포트는 fetch를 직접 부르지 않는다. 변경 요청은 어떤 경우에도 자동으로 다시 보내지 않는다.
 */

/** 검증에 걸린 입력 칸. path는 서버 입력 항목 이름이다. */
export interface ApiField {
  readonly path: string;
  readonly message: string;
}

/**
 * 요청 한 번의 실패. 화면에 보일 수 있는 문구만 담는다.
 * status가 0이면 서버의 판단을 받지 못한 것이다. 변경 요청이면 저장 여부도 알 수 없으므로 성공이나 실패로 단정하지 않는다.
 */
export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    /** 공통 메시지 ID. 서버가 준 코드이거나 이 전송부의 `UI.` 코드다. */
    readonly code: string,
    message: string,
    readonly fields: readonly ApiField[] = [],
    /** 서버 로그와 대조할 추적 번호. 서버가 만든 응답일 때만 있다. */
    readonly trace = ''
  ) {
    super(message);
    this.name = 'ApiFailure';
  }
  /** 칸별 안내를 한 문장으로 모은다. 칸 옆에 따로 보일 수 없는 화면에서 쓴다. */
  get summary(): string {
    const details = [...new Set(this.fields.map(f => f.message))];
    return details.length ? details.join(' ') : this.message;
  }
}

/** 경로에 값을 안전하게 끼워 넣는다. 예: route`admins/${login}/actions/${action}` */
export const route = (parts: TemplateStringsArray, ...values: readonly string[]): string =>
  parts.reduce((path, part, i) => path + encodeURIComponent(values[i - 1] ?? '') + part);

/** 로그인 이전과 로그아웃 경로. 여기서 받은 401은 입력 오류이거나 이미 끝난 세션이므로 세션 종료로 알리지 않는다. */
const ENTRANCE = /^(?:session|login|logout)(?:\/|$)/;
const READ_LIMIT = 20_000;
const CHANGE_LIMIT = 30_000;
/** 저장 이력을 대조할 시간 예산이다. 시간이 지나도 지연된 커밋이나 응답 유실을 미저장으로 단정하지 않는다. */
const CHANGE_SETTLED = 18_000;
const delay = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/** 인증 단계마다 값이 바뀌므로 보관하지 않고 요청 직전에 읽는다. */
const csrfToken = () => document.cookie.split('; ').find(c => c.startsWith('__Secure-jag-csrf='))?.split('=')[1] ?? '';

interface Reply {
  readonly status: number;
  readonly body: unknown;
}
/** 변경 요청의 부가 조건. */
export interface ChangeOptions {
  /** 저장 결과를 별도 화면에서 확인할 때 UI가 요청 전에 발급한 UUID를 공유한다. */
  readonly requestId?: string;
  /** 읽을 때 받은 변경 번호. 그사이 다른 사람이 바꿨으면 서버가 409로 거절한다. */
  readonly revision?: number;
  /** 작업 이력에 남지 않아 결과를 다시 확인할 수 없는 변경(표 설정·로그인 단계)이면 거짓이다. */
  readonly recorded?: boolean;
}

/** 관리 API 한 곳에 대한 연결. 화면 하나에서 하나만 만든다. */
export class AdminHttp {
  /** 서버가 세션이 끝났다고 답했을 때 부른다. 앱이 보호 화면과 입력을 모두 지우는 데 쓴다. */
  onSessionEnd: () => void = () => undefined;
  /** 전송부가 직접 만드는 안내 문구. 활성 공통 메시지를 읽은 뒤에는 운영자가 바꾼 문구를 쓴다. */
  text: (id: MessageId) => string = id => messageText({}, id);
  private skew = 0;
  /** 계정이 바뀐 탭에서 늦게 끝난 업무 응답을 버리기 위한 현재 세션의 쿠키 결합 값이다. */
  private binding: string | null = null;

  /** 새로 로그인하거나 기존 로그인 복원이 끝났을 때만 갱신한다. 로그인 단계에서는 보호 요청을 보내지 않는다. */
  bindSession(active: boolean) {
    this.binding = active ? csrfToken() : null;
    this.text = id => messageText({}, id);
  }

  private checkSession(expected: string | null) {
    if (expected && expected === this.binding && expected === csrfToken()) return;
    // 이전 요청이 늦게 끝났을 때 새로 로그인한 세션까지 종료하지 않는다.
    if (expected === this.binding) this.onSessionEnd();
    throw this.failed(401, 'UI.SESSION_CHANGED');
  }
  /** @param root 끝이 /인 관리 API 주소. 화면 주소(`<context>/admin/ui/`) 기준으로 정해 배포 경로가 달라도 같다 */
  constructor(private readonly root: URL = new URL('../api/v1/', document.baseURI)) {}

  /** 서버 기준 현재 시각. 이력의 기본 기간처럼 PC 시계가 틀려도 맞아야 하는 값에 쓴다. */
  now(): Date {
    return new Date(Date.now() + this.skew);
  }

  /** 조회. 실패해도 다시 보내지 않는다. */
  async get<T>(path: string, query?: URLSearchParams, signal?: AbortSignal): Promise<T> {
    const body = this.accept<T>(path, await this.request('GET', path, READ_LIMIT, {query, signal}));
    // 조회 응답에는 항상 본문이 있다. 없으면 관리 서버가 아닌 곳(인증 포털 등)이 답한 것이다.
    if (body === undefined) throw this.failed(0, 'UI.SERVER_UNREACHABLE');
    return body;
  }

  /** 파일 요청은 변경 원장의 성공 기록만으로 재구성할 수 없으므로 응답 유실 시 재시도하지 않는다. */
  async workbook(path: string, query: URLSearchParams, body: unknown, fileName: string, signal?: AbortSignal) {
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const headers = {Accept: mime + ', application/json', 'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(), 'X-JAG-CSRF': csrfToken()};
    const expected = this.binding;
    const reply = await this.request('POST', path, CHANGE_LIMIT, {query, body, headers, signal, mime});
    const data = this.accept<{blob: Blob; count: number}>(path, reply);
    this.checkSession(expected);
    if (!data || signal?.aborted) throw this.failed(0, 'UI.SERVER_UNREACHABLE');
    const url = URL.createObjectURL(data.blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      return {fileName, count: data.count};
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  /**
   * 변경. 응답을 받지 못하면 저장 여부를 서버에 물어 확인한다.
   * @returns 응답 본문. 본문이 없는 응답이거나, 저장된 것은 확인했지만 본문을 받지 못했으면 undefined
   * @throws ApiFailure 거절되었거나 저장되지 않은 것이 확인된 경우. status 0이면 저장 여부를 확인하지 못했다
   */
  async send<T = void>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, options: ChangeOptions = {}): Promise<T | undefined> {
    const expected = this.binding;
    const key = options.requestId ?? crypto.randomUUID();
    const headers: Record<string, string> = {'Idempotency-Key': key, 'X-JAG-CSRF': csrfToken()};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.revision !== undefined) headers['If-Match'] = String(options.revision);
    const started = performance.now();
    try {
      return this.accept<T>(path, await this.request(method, path, CHANGE_LIMIT, {body, headers}));
    } catch (e) {
      if (!(e instanceof ApiFailure) || (e.status > 0 && e.status < 500)) throw e;
      if (options.recorded === false || ENTRANCE.test(path)) throw e.trace ? e : this.failed(0, 'UI.RESULT_UNKNOWN');
      return this.settle(key, e, started, expected);
    }
  }

  /**
   * 끝난 것을 확인하지 못한 변경이 저장됐는지 작업 이력으로 확인한다.
   * 서버가 직접 실패를 답했으면 처리가 끝난 뒤이므로 한 번만 묻고, 응답이 끊겼으면 서버 제한 시간이 지날 때까지 묻는다.
   */
  private async settle(key: string, failure: ApiFailure, started: number, expected: string | null): Promise<undefined> {
    const answered = !!failure.trace;
    for (const wait of answered ? [0] : [1000, 2000, 4000, 5000, 7000]) {
      await delay(wait);
      // 대기 중 로그인 주체가 바뀌면 새 계정으로 이전 작업을 조회하지 않는다.
      this.checkSession(expected);
      let done: boolean;
      try {
        done = (await this.get<{done: boolean}>(route`changes/${key}`)).done;
      } catch (e) {
        if (e instanceof ApiFailure && e.status === 401) throw e;
        continue;
      }
      if (done === true) return undefined;
      if (answered) throw failure;
      if (performance.now() - started >= CHANGE_SETTLED) break;
    }
    throw this.failed(0, 'UI.RESULT_UNKNOWN');
  }
  private failed(status: number, id: MessageId) {
    return new ApiFailure(status, id, this.text(id));
  }

  private async request(
    method: string,
    path: string,
    limit: number,
    {query, body, headers, signal, mime}: {mime?: string; query?: URLSearchParams; body?: unknown; headers?: Record<string, string>; signal?: AbortSignal}
  ): Promise<Reply> {
    const protectedCall = !ENTRANCE.test(path);
    const session = this.binding;
    if (protectedCall) this.checkSession(session);
    const url = new URL(path, this.root);
    // 값이 ..인 식별자가 다른 경로로 바뀌지 않게 한다.
    if (!url.href.startsWith(this.root.href)) throw new ApiFailure(404, 'API.NOT_FOUND', '대상을 찾을 수 없습니다.');
    if (query) url.search = query.toString();
    const abort = new AbortController();
    const cancel = () => abort.abort();
    signal?.addEventListener('abort', cancel, {once: true});
    if (signal?.aborted) cancel();
    const timer = setTimeout(cancel, limit);
    try {
      const response = await fetch(url, {
        method,
        headers: {Accept: 'application/json', ...headers},
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: abort.signal
      });
      const at = Date.parse(response.headers.get('Date') ?? '');
      if (Number.isFinite(at)) this.skew = at - Date.now();
      if (mime && response.ok) {
        const count = response.headers.get('X-JAG-Row-Count');
        if (response.headers.get('Content-Type')?.split(';')[0] !== mime || !count || !/^\d+$/.test(count))
          throw this.failed(0, 'UI.SERVER_UNREACHABLE');
        const blob = await response.blob();
        if (!blob.size) throw this.failed(0, 'UI.SERVER_UNREACHABLE');
        this.checkSession(session);
        return {status: response.status, body: {blob, count: Number(count)}};
      }
      const text = await response.text();
      if (protectedCall) this.checkSession(session);
      const parsed = text ? parse(text) : undefined;
      if (response.ok && text && parsed === undefined) {
        throw this.failed(0, method === 'GET' ? 'UI.SERVER_UNREACHABLE' : 'UI.RESULT_UNKNOWN');
      }
      return {status: response.status, body: parsed};
    } catch (e) {
      if (e instanceof ApiFailure) throw e;
      if (signal?.aborted) throw new DOMException('조회를 취소했습니다.', 'AbortError');
      throw this.failed(0, 'UI.SERVER_UNREACHABLE');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }

  /** 성공 본문을 돌려주거나 안전한 오류로 바꾼다. 서버 형식이 아닌 오류(중간 장비의 HTML 등)는 내용을 보이지 않는다. */
  private accept<T>(path: string, {status, body}: Reply): T | undefined {
    if (status >= 200 && status < 300) return body as T | undefined;
    if (status === 401 && !ENTRANCE.test(path)) this.onSessionEnd();
    const e = body as Partial<{code: string; message: string; fields: ApiField[]; traceId: string}> | undefined;
    if (typeof e?.code !== 'string' || typeof e.message !== 'string') throw this.failed(status, 'UI.SERVER_UNREACHABLE');
    const failure = new ApiFailure(status, e.code, e.message, Array.isArray(e.fields) ? e.fields : [], e.traceId ?? '');
    throw failure;
  }
}
const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};
