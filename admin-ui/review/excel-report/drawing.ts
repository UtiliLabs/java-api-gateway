import {xml} from './package';
export const schemas = 'http://schemas.openxmlformats.org/';
export const rel = schemas+'officeDocument/2006/relationships';
export const drawing = schemas+'drawingml/2006/';
export const firstData = 22;
/** 차트 영역은 열 너비를 바꾸거나 대상 열 개수가 적어도 같은 크기를 유지한다. */
export function anchor(title:string) {
  return `<xdr:wsDr xmlns:xdr="${drawing}spreadsheetDrawing" xmlns:a="${drawing}main">
    <xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>2</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:ext cx="9048750" cy="3200400"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr>
    <xdr:cNvPr id="2" name="${xml(title)}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
    <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="${drawing}chart">
    <c:chart xmlns:c="${drawing}chart" xmlns:r="${rel}" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame>
    <xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`;
}
