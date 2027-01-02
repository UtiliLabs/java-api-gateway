import {dashboardPolicy} from '../src/shared/api/contracts/dashboard-policy';
import {CatalogError, type Entry} from '../src/shared/api/contracts/catalog';

/** 검토 대역도 적용될 전체 설정을 먼저 대조한다. 잘못된 조합은 저장 전에 거절한다. */
export function validateDisplayPolicy(rows: Entry[]) {
  const active = rows.filter(e => e.enabled);
  const values = new Map(active.map(e => [e.id,e.name]));
  function requireValue(id: string): string {
    const value = values.get(id);
    if (!value) throw new CatalogError('VALIDATION');
    return value;
  }
  function number(id: string, min: number, max: number) {
    const raw = requireValue(id);
    const n = Number(raw);
    if (!Number.isInteger(n) || String(n) !== raw || n < min || n > max) throw new CatalogError('VALIDATION');
    return n;
  }
  number('VALIDATION_POLICY.DEFAULT_COST',1,10_000);
  number('LIST_PAGE_POLICY.SEARCH_LIMIT',1,5);
  number('LIST_PAGE_POLICY.BELL_SECONDS',10,3600);
  number('LIST_PAGE_POLICY.BLOCK',1,20);
  const extra = number('LIST_PAGE_POLICY.TRADE_EXTRA',1,100);
  const sizes = active.filter(e => e.group === 'LIST_PAGE_SIZE').map(e => number(e.id,5,100));
  for (const key of ['DEFAULT','CHART','TRADE']) {
    const size = number('LIST_PAGE_DEFAULT.' + key,1,100);
    if (!sizes.includes(size) && !(key === 'TRADE' && size === extra)) throw new CatalogError('VALIDATION');
  }
  if (!dashboardPolicy(key => number('DASHBOARD_POLICY.'+key,1,500000)).valid) throw new CatalogError('VALIDATION');
  number('EXCEL_POLICY.LIST_ROWS',1,5000);
  number('EXCEL_POLICY.EXPORT_MIB',1,8);
  number('EXCEL_POLICY.UPLOAD_ROWS',1,5000);
  number('EXCEL_POLICY.MAX_MIB',1,5);
  number('EXCEL_POLICY.INFLATED_MIB',1,32);
  number('TRANSFER_POLICY.MAX_ITEMS',1,100);
  number('TRANSFER_POLICY.MAX_MIB',1,8);
  number('TRANSFER_POLICY.RETENTION_HOURS',1,24);
  number('TRANSFER_POLICY.PARALLEL',1,2);
  const max = number('DASHBOARD_POLICY.MAX_MINUTES',5,60);
  number('DASHBOARD_POLICY.HISTORY_MINUTES',max,1440);
  requireValue('DASHBOARD_WINDOW.M' + max);
  requireValue('DASHBOARD_WINDOW.M' + number('DASHBOARD_POLICY.DEFAULT_MINUTES',5,max));
  number('DASHBOARD_POLICY.AUTO_CHART',0,1);
  number('DASHBOARD_POLICY.AUTO_STATUS',0,1);
  number('DASHBOARD_POLICY.STATUS_SECONDS',5,3600);
  number('DASHBOARD_POLICY.REFRESH_SECONDS',5,3600);
  number('DASHBOARD_POLICY.RETENTION_MONTHS',0,99);
  number('DASHBOARD_POLICY.NEW_CHANNEL',0,1);
  number('DASHBOARD_POLICY.LEGEND_COUNT',1,6);
  number('STAT_POLICY.VIEW_ROWS',1,100);
  const days = number('STAT_POLICY.HOURLY_RETENTION',1,365);
  const limits = {
    HOUR:number('STAT_POLICY.HOUR_DAYS',1,Math.min(7,days)),
    DAY:number('STAT_POLICY.DAY_DAYS',1,93),
    MONTH:number('STAT_POLICY.MONTH_MONTHS',1,36),
    YEAR:number('STAT_POLICY.YEAR_YEARS',1,10)
  };
  for (const [group,limit] of Object.entries(limits)) {
    const key = requireValue('STAT_POLICY.' + group).toUpperCase();
    requireValue('STAT_PRESET.' + key);
    const amount = key === 'HY' || key === 'H0' ? 1 : key.startsWith('DM') ? Number(key.slice(2))*31 : Number(key.slice(1));
    if (key[0] !== group[0] || !Number.isInteger(amount) || amount < 1 || amount > limit) throw new CatalogError('VALIDATION');
  }
}
