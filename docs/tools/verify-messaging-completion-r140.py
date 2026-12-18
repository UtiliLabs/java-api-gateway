"""Executable design oracle, not a product implementation; no Kafka/RabbitMQ/DB I/O."""
from pathlib import Path
import json,itertools
A=Path(__file__).resolve().parents[1]/'artifacts';checks=[]
def ck(n,v):
 assert v,n
 checks.append(n)
# A delivered prefix is different from a consecutive integer offset interval.
def commit_candidate(offsets,safe,next_offset,owner,current,observed=True):
 if not observed or owner!=current or not offsets or len(offsets)!=len(safe) or any(a>=b for a,b in zip(offsets,offsets[1:])) or next_offset<=offsets[-1]:return None
 for offset,complete in zip(offsets,safe):
  if not complete:return offset
 return next_offset
for offsets in ([10,11,12],[10,15,21],[2**53+1,2**53+7,2**53+11]):
 for safe in itertools.product((False,True),repeat=3):
  next_offset=offsets[-1]+3
  expected=next((o for o,s in zip(offsets,safe) if not s),next_offset)
  ck(f'prefix {offsets} {safe}',commit_candidate(offsets,safe,next_offset,'E','E')==expected)
ck('stale owner cannot commit',commit_candidate([10],[True],11,'old','new') is None)
ck('unobserved position cannot advance',commit_candidate([10],[True],11,'E','E',False) is None)
ck('out of order observed input rejected',commit_candidate([10,8],[True,True],11,'E','E') is None)
ck('duplicate delivered offset rejected',commit_candidate([10,10],[True,True],11,'E','E') is None)
ck('invalid next offset rejected',commit_candidate([10],[True],10,'E','E') is None)
# Return and confirm are different observations. A correlated return takes precedence.
def publish_result(returned,confirm,correlated,ordered):
 if not correlated or not ordered:return 'UNKNOWN'
 if returned:return 'FAILED'
 if confirm=='ACK':return 'CONFIRMED'
 return 'UNKNOWN'
for confirm in ('ACK','NACK','TIMEOUT',None):
 ck(f'correlated return dominates {confirm}',publish_result(True,confirm,True,True)=='FAILED')
 ck(f'unknown correlation {confirm}',publish_result(False,confirm,False,True)=='UNKNOWN')
 ck(f'unknown event order {confirm}',publish_result(False,confirm,True,False)=='UNKNOWN')
ck('ACK without return is broker acceptance only',publish_result(False,'ACK',True,True)=='CONFIRMED')
ck('nack alone uncertain',publish_result(False,'NACK',True,True)=='UNKNOWN')
# Source completion does not imply remote lease release and never sends target again.
def source_allowed(protocol,outcome,durable,epoch,identity,authority,quarantine):
 return protocol in ('KAFKA','RABBITMQ') and durable and epoch and identity and authority and (outcome=='CONFIRMED' or (outcome=='FAILED' and quarantine=='CONFIRMED'))
for protocol,outcome in itertools.product(('HTTP','KAFKA','RABBITMQ'),('NOT_SENT','CONFIRMED','FAILED','UNKNOWN')):
 ck(f'source outcome {protocol} {outcome}',source_allowed(protocol,outcome,True,True,True,True,'NONE')==(protocol!='HTTP' and outcome=='CONFIRMED'))
for idx,label in enumerate(('durable','epoch','identity','authority')):
 args=[True]*4;args[idx]=False
 ck(f'no source completion without {label}',not source_allowed('KAFKA','CONFIRMED',*args,'NONE') and not source_allowed('RABBITMQ','CONFIRMED',*args,'NONE'))
for q in ('NONE','UNKNOWN','FAILED','CONFIRMED'):
 ck(f'quarantine {q}',source_allowed('RABBITMQ','FAILED',True,True,True,True,q)==(q=='CONFIRMED'))
result={'scope':'단계 A 독립 가정 oracle; 실제 offset/confirm/ACK, 권위 DB, 제품 실행 또는 누수 시험 아님','passed':len(checks),'checks':checks}
(A/'r140-messaging-completion-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(len(checks),'PASS')
