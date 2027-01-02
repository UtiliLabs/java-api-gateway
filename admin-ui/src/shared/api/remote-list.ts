import type {ListCondition, ListItem, ListPage, ListQuery, PagePort} from './list-query';

/**
 * 화면 하나의 서버 목록 조회. 표가 마지막으로 물은 질의를 기억해 저장 뒤 다시 읽을 때도 같은 페이지를 보이고,
 * 새로 읽을 때 앞선 요청을 취소해 늦은 응답이 화면을 되돌리지 않게 한다.
 */
export class RemoteList {
  private query?: ListQuery;
  private applied?: ListQuery;

  /** 필수 기간을 포함해 서버가 응답한 마지막 질의만 파일 요청에 사용한다. */
  get appliedQuery() { return this.applied; }
  private running?: AbortController;
  constructor(private readonly port: PagePort, private readonly screen: string) {}

  get ability() {
    return this.port.ability(this.screen);
  }
  /** 표가 알린 질의를 다음 조회에 쓴다. */
  ask(query: ListQuery) {
    this.query = query;
  }
  /**
   * 마지막 질의를 실행한다.
   * @param required 표가 모르는 필수 조건(이력의 기간)
   * @returns 표가 아직 묻지 않았거나 더 새로운 조회로 바뀌었으면 null
   */
  async read(required: readonly ListCondition[] = []): Promise<ListPage | null> {
    this.cancel();
    if (!this.query) return null;
    const own = (this.running = new AbortController());
    try {
      const query = {...this.query, conditions: [...required, ...this.query.conditions]};
      const page = await this.port.page(this.screen,query,own.signal);
      if (!own.signal.aborted) this.applied = query;
      return own.signal.aborted ? null : page;
    } catch (e) {
      if (own.signal.aborted) return null;
      throw e;
    }
  }
  find(id: string): Promise<ListItem | null> {
    return this.port.find(this.screen, id);
  }
  /** 화면을 떠날 때 진행 중인 조회를 끊는다. */
  cancel() {
    this.applied = undefined;
    this.running?.abort();
  }
}
