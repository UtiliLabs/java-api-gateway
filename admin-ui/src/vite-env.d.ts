/// <reference types="vite/client" />
/** 빌드 시 주입 가능한 공개 표시 설정. 비밀값을 넣지 않는다. */
interface ImportMetaEnv {
  readonly VITE_JAG_PURPOSE?: string;
}
