import {xml,zip} from './package';
import {anchor,rel,schemas} from './drawing';

type Body = string|Iterable<string>;
export interface Tab {name:string; sheet:Body; chart?:Body}
const main = schemas+'spreadsheetml/2006/main';
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relationships = (refs:string[][]) => header+`<Relationships xmlns="${schemas}package/2006/relationships">`+
  refs.map(([type,target],i)=>`<Relationship Id="rId${i+1}" Type="${rel}/${type}" Target="${target}"/>`).join('')+'</Relationships>';
const mime = 'application/vnd.openxmlformats-officedocument.';
const styles = header+`<styleSheet xmlns="${main}">
<numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/><numFmt numFmtId="165" formatCode="#,##0.00"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="맑은 고딕"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF24436A"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="164" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf numFmtId="166" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** 보고용 시트와 차트를 같은 파일 안에서 연결한다. 편집용 설정 양식은 별도 계약으로 유지한다. */
export function workbook(tabs:Tab[]) {
  const files:[string,Body][] = [['_rels/.rels',relationships([['officeDocument','xl/workbook.xml']])],['xl/styles.xml',styles]];
  const types:string[][] = [['xl/workbook.xml','spreadsheetml.sheet.main'],['xl/styles.xml','spreadsheetml.styles']];
  const refs = [['styles','styles.xml']];
  let sheets = '';
  for (const [index,tab] of tabs.entries()) {
    const i = index+1;
    const path = 'worksheets/sheet'+i+'.xml';
    refs.push(['worksheet',path]);
    sheets += `<sheet name="${xml(tab.name)}" sheetId="${i}" r:id="rId${refs.length}"/>`;
    files.push(['xl/'+path,tab.sheet]);
    types.push(['xl/'+path,'spreadsheetml.worksheet']);
    if (!tab.chart) continue;
    const draw = 'drawing'+i+'.xml', graph = 'chart'+i+'.xml';
    files.push(['xl/worksheets/_rels/sheet'+i+'.xml.rels',relationships([['drawing','../drawings/'+draw]])],
      ['xl/drawings/'+draw,anchor(tab.name)],['xl/drawings/_rels/'+draw+'.rels',relationships([['chart','../charts/'+graph]])],
      ['xl/charts/'+graph,tab.chart]);
    types.push(['xl/drawings/'+draw,'drawing'],['xl/charts/'+graph,'drawingml.chart']);
  }
  files.push(['xl/workbook.xml',header+`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${sheets}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',relationships(refs)],
    ['[Content_Types].xml',header+`<Types xmlns="${schemas}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`+
      types.map(([n,t])=>`<Override PartName="/${n}" ContentType="${mime+t}+xml"/>`).join('')+'</Types>']);
  return zip(files);
}

/** 생성한 파일은 다운로드 후 브라우저 참조를 해제한다. */
export function saveReport(tabs:Tab[],fileName:string) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(workbook(tabs));
  try {
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}
