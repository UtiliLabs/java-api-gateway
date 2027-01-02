import type {MaintenanceImpact} from '../../../shared/api/contracts/maintenance';
import {formatTimestamp} from '../../../shared/ui/timestamp-display';

/** 확인창은 좁아서 표 대신 대상과 시각을 한 항목씩 표시한다. */
export function MaintenanceSummary({impact}:{impact:MaintenanceImpact}) {
  return <>
          <p><strong>대상</strong> {impact.preview.impact.targets.map(t=>
            [t.code,t.reference.channel,t.reference.endpoint,t.name].filter(Boolean).join(' · ')).join(', ')||'전체 Gateway'}</p>
          <p><strong>시작(KST)</strong> {formatTimestamp(impact.preview.period.start)}<br/>
            <strong>종료(KST)</strong> {formatTimestamp(impact.preview.period.end)}</p>
          <p><strong>조회 가능한 영향 거래</strong> {impact.preview.impact.trades.join(', ')||'없음'}</p>
          <p><strong>중첩 통제</strong> {impact.overlapping?'있음 · 다른 통제는 별도로 유지됩니다.':'없음'}</p>
        </>;
}
