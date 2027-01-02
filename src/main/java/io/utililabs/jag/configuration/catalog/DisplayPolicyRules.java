package io.utililabs.jag.configuration.catalog;

import io.utililabs.jag.configuration.CodeBook.Group;
import io.utililabs.jag.configuration.SnapshotDraft;
import java.util.Map;

/** 하나의 후보 스냅샷 안에서 운영자가 바꾼 선택지·기본값·서버 자원 상한의 조합을 확인한다. */
final class DisplayPolicyRules {
    private DisplayPolicyRules() {}

    // 5분 블록 경계를 넘기지 않고 가장 긴 조회에서도 선 하나당 최대 360구간을 허용한다.
    private static boolean displaySteps(Group group) {
        int previous = 5;
        for (int minutes : new int[]{5,10,30,60,1440}) {
            String key = minutes == 1440 ? "STEP_HISTORY" : "STEP_"+minutes;
            if (!valid(group,key,previous,300)) return false;
            int step = number(group,key);
            if (step%5 != 0 || 300%step != 0 || minutes*60 > 360*step) return false;
            previous = step;
        }
        return true;
    }

    static void validate(SnapshotDraft draft, Map<String,Group> groups) {
        check(draft,groups,"LIST_PAGE_POLICY",g -> valid(g,"BLOCK",1,20)
                && valid(g,"SEARCH_LIMIT",1,5) && valid(g,"BELL_SECONDS",10,3600) && valid(g,"TRADE_EXTRA",1,100));
        check(draft,groups,"DASHBOARD_POLICY",g -> {
            var windows = groups.get("DASHBOARD_WINDOW");
            return windows!=null && valid(g,"DEFAULT_MINUTES",5,60) && valid(g,"MAX_MINUTES",5,60)
                    && valid(g,"EXPORT_MULTI_MINUTES",1,60)
                    && valid(g,"EXPORT_SINGLE_MINUTES",number(g,"EXPORT_MULTI_MINUTES"),1440)
                    && valid(g,"EXPORT_CELLS",1,500000) && displaySteps(g)
                    && valid(g,"HISTORY_MINUTES",number(g,"MAX_MINUTES"),1440)
                    && windows.active().contains("M"+g.names().get("DEFAULT_MINUTES"))
                    && windows.active().contains("M"+g.names().get("MAX_MINUTES"))
                    && number(g,"DEFAULT_MINUTES")<=number(g,"MAX_MINUTES")
                    && valid(g,"AUTO_CHART",0,1) && valid(g,"AUTO_STATUS",0,1)
                    && valid(g,"REFRESH_SECONDS",5,3600) && valid(g,"STATUS_SECONDS",5,3600) && valid(g,"LEGEND_COUNT",1,6)
                    && valid(g,"NEW_CHANNEL",0,1) && valid(g,"RETENTION_MONTHS",0,99);
        });
        check(draft,groups,"ASYNC_DEFAULTS",g -> valid(g,"JOB_TTL_MS",1000,86_400_000)
                && valid(g,"RESULT_TTL_MS",60_000,2_592_000_000L)
                && valid(g,"RETRIES",0,5) && valid(g,"BACKOFF_MS",100,60_000)
                && (number(g,"RETRIES")==0 || number(g,"BACKOFF_MS")<number(g,"JOB_TTL_MS")));
        check(draft,groups,"ALERT_DEFAULTS",g -> valid(g,"REPEAT_SECONDS",60,86400)
                && valid(g,"SUPPRESS_MINUTES",1,1440) && valid(g,"WINDOW_MINUTES",1,60)
                && g.active().containsAll(java.util.List.of("REPEAT","RECOVERY","SEVERITY"))
                && java.util.Set.of("Y","N").contains(g.names().get("REPEAT"))
                && java.util.Set.of("Y","N").contains(g.names().get("RECOVERY"))
                && groups.containsKey("ALERT_SEVERITY") && groups.get("ALERT_SEVERITY").active().contains(g.names().get("SEVERITY")));
        check(draft,groups,"TRAFFIC_POLICY",g -> valid(g,"DEFAULT_COST",1,Integer.MAX_VALUE)
                && valid(g,"SAMPLE_CALLS",1,Integer.MAX_VALUE));
        check(draft,groups,"VALIDATION_POLICY",g -> valid(g,"DEFAULT_COST",1,10_000));
        check(draft,groups,"DEPLOYMENT_POLICY",g -> valid(g,"PREPARE_SECONDS",10,600)
                && valid(g,"CONFIRM_SECONDS",15,300)
                && valid(g,"MAX_ITEMS",1,io.utililabs.jag.configuration.ConfigurationBatch.MAX_OBJECTS));
        check(draft,groups,"EXCEL_POLICY",g -> valid(g,"LIST_ROWS",1,5000)
                && valid(g,"EXPORT_MIB",1,8)
                && valid(g,"UPLOAD_ROWS",1,5000)
                && valid(g,"MAX_MIB",1,5)
                && valid(g,"INFLATED_MIB",1,32));
        check(draft,groups,"TRANSFER_POLICY",g -> valid(g,"MAX_ITEMS",1,100) && valid(g,"MAX_MIB",1,8)
                && valid(g,"RETENTION_HOURS",1,24) && valid(g,"PARALLEL",1,2));
        check(draft,groups,"STAT_POLICY",g -> {
            var presets = groups.get("STAT_PRESET");
            return presets!=null && valid(g,"VIEW_ROWS",1,100) && valid(g,"HOURLY_RETENTION",1,365)
                    && valid(g,"HOUR_DAYS",1,Math.min(number(g,"HOURLY_RETENTION"),7))
                    && valid(g,"DAY_DAYS",1,93) && valid(g,"MONTH_MONTHS",1,36) && valid(g,"YEAR_YEARS",1,10)
                    && preset(presets,g,"HOUR","H","HOUR_DAYS") && preset(presets,g,"DAY","D","DAY_DAYS")
                    && preset(presets,g,"MONTH","M","MONTH_MONTHS") && preset(presets,g,"YEAR","Y","YEAR_YEARS");
        });
    }

    private static boolean preset(Group presets,Group policy,String key,String prefix,String cap) {
        if (!policy.active().contains(key)) return false;
        String code = policy.names().get(key).toUpperCase(java.util.Locale.ROOT);
        if (!presets.active().contains(code) || !code.startsWith(prefix)) return false;
        if (code.equals("H0") || code.equals("HY")) return true;
        boolean month = code.startsWith("DM");
        String amount = code.substring(month ? 2 : 1);
        return amount.matches("[1-9][0-9]{0,2}") && Integer.parseInt(amount)*(month ? 31 : 1)<=number(policy,cap);
    }

    private static void check(SnapshotDraft draft,Map<String,Group> groups,String key,java.util.function.Predicate<Group> allowed) {
        draft.find(CatalogContributor.CODES,key).ifPresent(item -> {
            if (!groups.containsKey(key) || !allowed.test(groups.get(key))) draft.reject(item,key+" 기본값·사용 여부·허용 범위와 참조 선택지를 확인하세요.");
        });
    }

    private static int number(Group group,String key) {
        return Integer.parseInt(group.names().get(key));
    }

    private static boolean valid(Group group,String key,int min,long max) {
        // 결과 보존 30일은 정수 밀리초로 32비트를 넘는다. 개별 항목의 상한은 호출자가 정한다.
        if (!group.active().contains(key) || !group.names().get(key).matches("0|[1-9][0-9]{0,9}")) return false;
        long value=Long.parseLong(group.names().get(key));
        return value>=min && value<=max;
    }
}
