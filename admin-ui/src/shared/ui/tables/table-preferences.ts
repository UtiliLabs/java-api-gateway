export interface TablePreference {hidden:readonly string[];size:number}
/** Only presentation preferences, not queries, data, credentials, or permission decisions. */
export interface TablePreferencePort {read(key:string):TablePreference|undefined;write(key:string,value:TablePreference):void}
export interface TablePreferenceContextValue {port:TablePreferencePort;account:string;environment:string;role:string;screen:string}
export const preferenceSizes=[10,20,30,50,100];
export function tablePreferenceKey(c:TablePreferenceContextValue,screen?:string,environment?:string):string{return JSON.stringify([c.account,environment||c.environment,c.role,screen||c.screen]);}
export function decodePreference(value:unknown,columns:readonly string[],identity:number):{hidden:number[];size:number}|undefined {
 if(!value||typeof value!=='object')return undefined;const v=value as TablePreference;if(!Array.isArray(v.hidden)||v.hidden.length>128||v.hidden.some(x=>typeof x!=='string')||!preferenceSizes.includes(v.size))return undefined;return {hidden:columns.map((c,i)=>v.hidden.includes(c)&&i!==identity?i:-1).filter(i=>i>=0),size:v.size};
}
