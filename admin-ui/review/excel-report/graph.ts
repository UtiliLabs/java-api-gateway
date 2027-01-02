import {col,xml} from './package';
import {drawing} from './drawing';

/** 고정된 내부 탭 이름과 검증한 열 번호로만 엑셀 차트 범위를 만든다. */
export function* graph(name:string,title:string,start:number,count:number,
    series:{index:number;label:string;single?:boolean}[],time=false,percent=false) {
  const range = (i:number) => `'${name.replaceAll("'","''")}'!$${col(i)}$${start}:$${col(i)}$${start+count-1}`;
  const category = time ? 'c:numRef' : 'c:strRef';
  const chartType = time ? 'c:lineChart' : 'c:barChart';
  yield `<c:chartSpace xmlns:c="${drawing}chart" xmlns:a="${drawing}main"><c:lang val="ko-KR"/><c:chart>
    <c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="ko-KR" sz="1400" b="1"/><a:t>${xml(title)}</a:t></a:r></a:p></c:rich></c:tx></c:title>
    <c:plotArea><c:layout/><${chartType}>${time ? '<c:grouping val="standard"/>' : '<c:barDir val="col"/><c:grouping val="clustered"/>'}<c:varyColors val="0"/>`;
  for (const [i,s] of series.entries()) {
    yield `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${xml(s.label)}</c:v></c:tx>
      ${time ? '<c:marker><c:symbol val="'+(s.single || count===1 ? 'circle' : 'none')+'"/></c:marker>' : ''}
      <c:cat><${category}><c:f>${range(0)}</c:f></${category}></c:cat>
      <c:val><c:numRef><c:f>${range(s.index)}</c:f></c:numRef></c:val>${time ? '<c:smooth val="0"/>' : ''}</c:ser>`;
  }
  yield `<c:axId val="1"/><c:axId val="2"/></${chartType}>
    <c:catAx><c:axId val="1"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/>
    ${time?'<c:numFmt formatCode="hh:mm:ss" sourceLinked="0"/>':''}<c:tickLblPos val="low"/><c:crossAx val="2"/><c:crosses val="autoZero"/>
    <c:auto val="0"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="${Math.max(1,Math.ceil(count/8))}"/></c:catAx>
    <c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/>${percent?'<c:max val="100"/>':''}<c:min val="0"/></c:scaling>
    <c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:crossAx val="1"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>
    </c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="0"/><c:dispBlanksAs val="gap"/>
    </c:chart></c:chartSpace>`;
}
