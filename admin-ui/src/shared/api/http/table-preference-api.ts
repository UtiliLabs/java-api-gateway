import {route, type AdminHttp} from './admin-http';
import type {Session} from '../ui-port';
import {PREFERENCE_VERSION, type TablePreference, type TablePreferencePort} from '../../ui/tables/table-preferences';

/**
 * 본인의 표 설정만 로그인 동안 메모리에 유지한다. 서버는 쿠키의 계정·환경을 사용한다.
 * 한 화면의 저장을 직렬화하고, 저장 중 여러 번 바뀌면 대기 값은 가장 최근 한 건으로 합친다.
 */
export class TablePreferenceApi implements TablePreferencePort {
  private session: Session | null = null;
  private values = new Map<string, TablePreference>();
  private queue = new Map<string, TablePreference>();

  constructor(private readonly http: AdminHttp) {}

  /** 로그인·로그아웃 경계에서 이전 사용자 값을 모두 버린다. 개인 설정 조회 실패는 화면 진입을 막지 않는다. */
  async bind(session: Session | null) {
    this.session = session;
    this.values.clear();
    this.queue = new Map();
    if (!session) return;
    try {
      const data = await this.http.get<Record<string, TablePreference>>('me/preferences');
      if (this.session !== session) return;
      for (const [key, value] of Object.entries(data)) {
        if (!this.values.has(key)) this.values.set(key, value);
      }
    } catch {
      // 조회할 수 없으면 각 표가 제품 기본 설정을 사용한다.
    }
  }

  private screen(key: string): string | undefined {
    const [user, environment, role, screen] = JSON.parse(key);
    return this.session && user === this.session.name && environment === this.session.environment &&
      role === this.session.role && typeof screen === 'string' && /^[a-z][a-z0-9-]{0,63}(:[a-z0-9-]{1,32})?$/.test(screen)
      ? screen : undefined;
  }

  /** 다른 세션 또는 다른 환경에서 만든 키는 읽지 않는다. */
  read(key: string) {
    const screen = this.screen(key);
    return screen ? this.values.get(screen) : undefined;
  }

  /** 검색 값은 저장하지 않는다. 열과 건수, 검색 항목 이름만 보낸다. */
  write(key: string, value: TablePreference) {
    const screen = this.screen(key);
    if (!screen) return;
    const next = {v: PREFERENCE_VERSION, size: value.size, order:value.order ?? [], followColumns:value.followColumns ?? false, hidden: value.hidden, conditions: value.conditions ?? []};
    this.values.set(screen, next);
    const pending = this.queue.has(screen);
    this.queue.set(screen, next);
    if (!pending) void this.flush(screen, this.queue);
  }

  private async flush(screen: string, queue: Map<string, TablePreference>) {
    while (queue === this.queue && queue.has(screen)) {
      const value = queue.get(screen);
      try {
        await this.http.send('PUT', route`me/preferences/${screen}`, value, {recorded: false});
      } catch {
        // 실패한 값을 다시 보내지 않는다. 현재 탭의 선택은 유지하고 다음 로그인에서 서버 값을 다시 읽는다.
      }
      if (queue.get(screen) === value) queue.delete(screen);
    }
  }
}
