import {MessageMap, MessageId, messageText} from './catalog';
/** 활성 메시지 맵을 명시적으로 주입한다. 화면/검토 런타임에 별도 전역 상태를 만들지 않는다. */
export function Message({
  id,
  params,
  messages = {}
}: {
  id: MessageId;
  params?: Record<string, string>;
  messages?: MessageMap;
}) {
  return messageText(messages, id, params);
}
