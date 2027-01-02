interface CountProps {
  label:string;value?:number|null;set:(n:number|undefined)=>void;optional?:boolean;min?:number;max?:number;
}

/** 양의 정수와 선택 한도를 구분한다. 빈칸은 0으로 변환하지 않는다. */
export function CountInput({label,value,set,optional,min=1,max=2147483647}:CountProps) {
  return <label>{label}<input type="number" min={min} max={max} required={!optional} aria-required={!optional}
    value={value??''} onChange={e=>set(e.target.value===''?undefined:e.target.valueAsNumber)}/></label>;
}
