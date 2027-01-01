/** 정본 02 B 원천표 419·420의 읽기 전용 표본. 저장 DTO 및 실제 인가 결과로 사용하지 않는다. */
export const apiReferenceTables = [
  [
    ['거래 코드', 'Client / 시스템·채널', 'Scope', '값 추출 항목', '요청 / 응답'],
    [
      'TRX-ORD-0001',
      'CLI-SHOP-001 (SHOP/WEB) / CLI-ERP-001 (ERP/BATCH)',
      'ord.write',
      'TRANSACTION_ID 등 직접 참조',
      'JSON / JSON'
    ],
    ['TRX-ORD-0002', 'CLI-ERP-001 (ERP/BATCH)', 'ord.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-ORD-0003', 'CLI-SHOP-001 (SHOP/WEB)', 'ord.write', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-ERP-0001', 'CLI-ERP-002 (ERP/BATCH)', 'erp.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-ERP-0002', 'CLI-ERP-002 (ERP/BATCH)', 'erp.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-ERP-0003', 'CLI-ERP-002 (ERP/BATCH)', 'erp.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-PAY-0001', 'CLI-SHOP-002 (SHOP/WEB)', 'pay.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-PAY-0002', 'CLI-SHOP-002 (SHOP/WEB)', 'pay.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-PAY-0003', 'CLI-SHOP-002 (SHOP/WEB)', 'pay.write', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-INV-0001', 'CLI-ERP-003 (ERP/BATCH)', 'inv.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-INV-0002', 'CLI-ERP-003 (ERP/BATCH)', 'inv.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-CRM-0001', 'CLI-ERP-004 (ERP/BATCH)', 'crm.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-CRM-0002', 'CLI-ERP-004 (ERP/BATCH)', 'crm.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-SHP-0001', 'CLI-SHOP-003 (SHOP/WEB)', 'shp.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-SHP-0002', 'CLI-SHOP-003 (SHOP/WEB)', 'shp.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-PRD-0001', 'CLI-SHOP-004 (SHOP/WEB)', 'prd.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-PRD-0002', 'CLI-SHOP-004 (SHOP/WEB)', 'prd.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-BIL-0001', 'CLI-ERP-005 (ERP/BATCH)', 'bil.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-BIL-0002', 'CLI-ERP-005 (ERP/BATCH)', 'bil.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-NTF-0001', 'CLI-SHOP-005 (SHOP/WEB)', 'ntf.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-NTF-0002', 'CLI-SHOP-005 (SHOP/WEB)', 'ntf.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-DOC-0001', 'CLI-ERP-006 (ERP/BATCH)', 'doc.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-DOC-0002', 'CLI-ERP-006 (ERP/BATCH)', 'doc.write', 'TRANSACTION_ID 등 직접 참조', 'JSON / JSON'],
    ['TRX-DOC-0003', 'CLI-ERP-006 (ERP/BATCH)', 'doc.read', '동일 항목 · Header', 'NONE / BINARY'],
    ['TRX-WMS-0001', 'CLI-ERP-007 (ERP/BATCH)', 'wms.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-SUP-0001', 'CLI-ERP-008 (ERP/BATCH)', 'sup.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-ACC-0001', 'CLI-ERP-009 (ERP/BATCH)', 'acc.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-MKT-0001', 'CLI-ERP-010 (ERP/BATCH)', 'mkt.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-PTS-0001', 'CLI-ERP-011 (ERP/BATCH)', 'pts.read', '동일 항목 · Header', 'NONE / JSON'],
    ['TRX-CPN-0001', 'CLI-ERP-012 (ERP/BATCH)', 'cpn.read', '동일 항목 · Header', 'NONE / JSON']
  ],
  [
    ['거래 코드', '참조 정책'],
    ['TRX-ORD-0001', 'FWD-COM-001, TRF-ORD-001, TMO-COM-001, LOG-DEFAULT, VAL-ORD-001, RSP-ORD-001'],
    ['TRX-ORD-0002', 'FWD-COM-001, TRF-ORD-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-ORD-0003', 'FWD-COM-001, TRF-ORD-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-ERP-0001', 'FWD-COM-001, TRF-ERP-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-ERP-0002', 'FWD-COM-001, TRF-ERP-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-ERP-0003', 'FWD-COM-001, TRF-ERP-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-PAY-0001', 'FWD-COM-001, TRF-PAY-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-PAY-0002', 'FWD-COM-001, TRF-PAY-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-PAY-0003', 'FWD-COM-001, TRF-PAY-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-INV-0001', 'FWD-COM-001, TRF-INV-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-INV-0002', 'FWD-COM-001, TRF-INV-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-CRM-0001', 'FWD-COM-001, TRF-CRM-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-CRM-0002', 'FWD-COM-001, TRF-CRM-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-SHP-0001', 'FWD-COM-001, TRF-SHP-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-SHP-0002', 'FWD-COM-001, TRF-SHP-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-PRD-0001', 'FWD-COM-001, TRF-PRD-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-PRD-0002', 'FWD-COM-001, TRF-PRD-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-BIL-0001', 'FWD-COM-001, TRF-BIL-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-BIL-0002', 'FWD-COM-001, TRF-BIL-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-NTF-0001', 'FWD-COM-001, TRF-NTF-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-NTF-0002', 'FWD-COM-001, TRF-NTF-001, TMO-COM-001, LOG-DEFAULT, ASY-COM-001'],
    ['TRX-DOC-0001', 'FWD-COM-001, TRF-DOC-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-DOC-0002', 'FWD-COM-001, TRF-DOC-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-DOC-0003', 'FWD-COM-001, TRF-DOC-001, TMO-COM-001, LOG-DEFAULT'],
    ['TRX-WMS-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)'],
    ['TRX-SUP-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)'],
    ['TRX-ACC-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)'],
    ['TRX-MKT-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)'],
    ['TRX-PTS-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)'],
    ['TRX-CPN-0001', 'FWD-COM-001, TMO-COM-001, LOG-DEFAULT (트래픽 정책 미지정)']
  ]
];

/** 거래별 허용 Client·Scope·참조 정책(위 원천표에서 읽는다). 화면마다 따로 추정하지 않는다. */
const refRow = (table: 0 | 1, trade: string) => apiReferenceTables[table].slice(1).find(r => r[0] === trade);
export const tradeClients = (trade: string): readonly string[] => (refRow(0, trade)?.[1] || '').match(/CLI-[A-Z]+-\d{3}/g) || [];
export const tradeScope = (trade: string): string => refRow(0, trade)?.[2] || '';
export const tradePolicies = (trade: string): readonly string[] => (refRow(1, trade)?.[1] || '').match(/[A-Z]{3}-[A-Z]+(?:-\d{3})?/g) || [];
export const tradesWhere = (test: (trade: string) => boolean): readonly string[] =>
  apiReferenceTables[0].slice(1).map(r => String(r[0])).filter(test);
/** Client가 가진 Scope = 그 Client를 허용한 거래들의 Scope. [Client 관리]·토큰·인증 이력·거래 로그 상세가 같은 값을 쓴다. */
export const clientScopes = (client: string): readonly string[] => [
  ...new Set(tradesWhere(t => tradeClients(t).includes(client)).map(tradeScope).filter(Boolean))
];
